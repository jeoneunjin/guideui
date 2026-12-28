import { NextResponse, after } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { streamText } from 'ai'
import { z } from 'zod'
import { getGenerationModel } from '@/lib/llm'
import { buildGenerateSystemPrompt } from '@/lib/generate-prompt'
import { extractCode } from '@/lib/code/extract-code'
import { validateImports } from '@/lib/code/validate-imports'
import { ALLOWED_IMPORT_SOURCES } from '@/lib/code/allowed-imports'
import { recordAttempt, finalizeUsage, getClientIp, hashIp } from '@/lib/usage-log'
import { checkRateLimit } from '@/lib/rate-limit'
import { buildCacheKey, getCached, setCached } from '@/lib/request-cache'
import { estimateTokenCount } from '@/lib/rag/chunk'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { findDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import {
  searchGuideChunks,
  GUIDELINE_INJECTION_MATCH_THRESHOLD,
  GUIDELINE_INJECTION_MATCH_COUNT,
  type GuideSearchResult,
} from '@/lib/rag/search'
import { toGuidelineSources, GUIDELINE_SOURCES_HEADER, type GuidelineSource } from '@/lib/rag/guideline-sources'

const MAX_HISTORY_MESSAGES = 10 // 최근 5턴(사용자+어시스턴트) 정도만 모델에 보냄
const MAX_INPUT_TOKENS = 12000 // 비용 통제(#67) — 모델 호출 전에 끊어서 API 비용이 안 듦

type CachedChatResponse = { text: string; guidelineSources: GuidelineSource[] }

function toChunkedStream(text: string, signal: AbortSignal): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const CHUNK_SIZE = 24
  const DELAY_MS = 20
  return new ReadableStream({
    async start(controller) {
      for (let i = 0; i < text.length; i += CHUNK_SIZE) {
        if (signal.aborted) break
        controller.enqueue(encoder.encode(text.slice(i, i + CHUNK_SIZE)))
        await new Promise((resolve) => setTimeout(resolve, DELAY_MS))
      }
      controller.close()
    },
  })
}

function toChatResponse({ text, guidelineSources }: CachedChatResponse, signal: AbortSignal): Response {
  return new Response(toChunkedStream(text, signal), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      [GUIDELINE_SOURCES_HEADER]: Buffer.from(JSON.stringify(guidelineSources), 'utf-8').toString('base64'),
    },
  })
}

async function fetchGuidelines(query: string): Promise<GuideSearchResult[]> {
  try {
    const supabase = createSupabaseAdminClient()
    if (!supabase) return []
    const guideSetId = await findDemoGuideSetId(supabase)
    if (!guideSetId) return []
    return await searchGuideChunks(supabase, guideSetId, query, GUIDELINE_INJECTION_MATCH_COUNT, GUIDELINE_INJECTION_MATCH_THRESHOLD)
  } catch (error) {
    console.error('가이드 검색 실패:', error)
    Sentry.captureException(error)
    return []
  }
}

const ChatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1),
      }),
    )
    .min(1),
  currentCode: z.string().optional(),
  guideEnabled: z.boolean().default(true),
})

export async function POST(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '요청 본문이 올바른 JSON이 아니에요.' }, { status: 400 })
  }

  const parsed = ChatRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { messages, currentCode, guideEnabled } = parsed.data
  const sessionId = req.headers.get('x-session-id')
  const ip = getClientIp(req)
  const ipHash = ip ? hashIp(ip) : null

  const cacheKey = buildCacheKey(ipHash, '/api/chat', body)
  const cached = getCached<CachedChatResponse>(cacheKey)
  if (cached) return toChatResponse(cached, req.signal)

  const rateLimitResult = await checkRateLimit(req, '/api/chat', sessionId)
  if (!rateLimitResult.allowed) {
    return NextResponse.json({ error: rateLimitResult.message }, { status: 429 })
  }

  const recentMessages = messages.slice(-MAX_HISTORY_MESSAGES)
  const inputTokens = estimateTokenCount(recentMessages.map((m) => m.content).join('\n') + (currentCode ?? ''))
  if (inputTokens > MAX_INPUT_TOKENS) {
    return NextResponse.json({ error: '요청이 너무 길어요. 코드를 줄이거나 새 대화로 시작해 주세요.' }, { status: 413 })
  }

  const attemptId = await recordAttempt(req, '/api/chat', sessionId)

  try {
    const guidelines = guideEnabled ? await fetchGuidelines(recentMessages.at(-1)!.content) : []
    const guidelineSources = toGuidelineSources(guidelines)
    async function callModel(extra: { role: 'assistant' | 'user'; content: string }[] = []) {
      const result = streamText({
        model: getGenerationModel(),
        system: buildGenerateSystemPrompt({ currentCode, guidelines }),
        messages: [...recentMessages, ...extra],
        abortSignal: req.signal,
      })
      const startedAt = Date.now()
      let ttftMs = 0
      let text = ''
      for await (const delta of result.textStream) {
        if (text === '') ttftMs = Date.now() - startedAt
        text += delta
      }
      const usage = await result.usage
      const tokens = (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)
      return { text, ttftMs, tokens }
    }

    let { text, ttftMs, tokens: totalTokens } = await callModel()
    let result = validateImports(extractCode(text))

    if (!result.valid) {
      const feedback =
        result.reason === 'disallowed-import'
          ? `방금 생성한 코드가 허용되지 않은 import를 사용했어요: ${result.disallowed.join(', ')}. ${ALLOWED_IMPORT_SOURCES.join(', ')} 중에서만 import해서 다시 생성해 주세요.`
          : '방금 생성한 코드에 문법 오류가 있어요. 다시 생성해 주세요.'
      const retry = await callModel([
        { role: 'assistant', content: text },
        { role: 'user', content: feedback },
      ])
      text = retry.text
      totalTokens += retry.tokens
      result = validateImports(extractCode(text))
    }

    if (!result.valid) {
      after(() => finalizeUsage(attemptId, { ttftMs, tokens: totalTokens }))
      return NextResponse.json(
        { error: '허용되지 않은 코드가 반복 생성됐어요. 다시 시도해 주세요.', reason: result.reason },
        { status: 422 },
      )
    }

    after(() => finalizeUsage(attemptId, { ttftMs, tokens: totalTokens }))
    setCached(cacheKey, { text, guidelineSources })
    return toChatResponse({ text, guidelineSources }, req.signal)
  } catch (error) {
    if (req.signal.aborted) {
      return new Response(null, { status: 204 })
    }
    console.error('POST /api/chat 처리 실패:', error)
    Sentry.captureException(error)
    return NextResponse.json({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}
