import { NextResponse } from 'next/server'
import { generateText, type UserContent } from 'ai'
import { z } from 'zod'
import { getGenerationModel } from '@/lib/llm'
import { buildFixSystemPrompt, extractImageSrcCandidates } from '@/lib/fix-prompt'
import { fetchImageSafely } from '@/lib/safe-image-fetch'
import { extractCode } from '@/lib/code/extract-code'
import { validateImports } from '@/lib/code/validate-imports'
import { ALLOWED_IMPORT_SOURCES } from '@/lib/code/allowed-imports'

// 지연시간·payload 크기가 무한정 늘어나지 않게 요청당 비전 분석 이미지 개수를 제한한다.
const MAX_VISION_IMAGES = 3

const ViolationNodeSchema = z.object({
  html: z.string(),
  target: z.array(z.string()),
  failureSummary: z.string().optional(),
})

const ViolationSchema = z.object({
  id: z.string(),
  impact: z.enum(['minor', 'moderate', 'serious', 'critical']).nullable().optional(),
  help: z.string(),
  helpUrl: z.string(),
  nodes: z.array(ViolationNodeSchema),
})

const FixRequestSchema = z.object({
  code: z.string().min(1),
  violations: z.array(ViolationSchema).min(1),
})

export async function POST(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '요청 본문이 올바른 JSON이 아니에요.' }, { status: 400 })
  }

  const parsed = FixRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { code, violations } = parsed.data

  // image-alt 위반에서 실제 fetch 가능한 이미지가 있으면 비전 모델이 직접 보고 alt를
  // 쓰게 한다(#61) — 안전 검증(SSRF 방어)은 fetchImageSafely가 전담, 실패하면 null이라
  // 기존 텍스트 추론 경로로 조용히 폴백한다.
  const imageCandidates = violations.flatMap(extractImageSrcCandidates).slice(0, MAX_VISION_IMAGES)
  const fetchedImages = (
    await Promise.all(
      imageCandidates.map(async (candidate) => ({ src: candidate.src, image: await fetchImageSafely(candidate.src) })),
    )
  ).filter(
    (result): result is { src: string; image: { data: Uint8Array; mediaType: string } } => result.image !== null,
  )

  const initialUserContent: UserContent =
    fetchedImages.length === 0
      ? '위 위반을 전부 고쳐주세요.'
      : [
          { type: 'text', text: '위 위반을 전부 고쳐주세요. 아래 첨부 이미지를 참고해 alt를 작성하세요.' },
          ...fetchedImages.flatMap((fetched, index) => [
            { type: 'text' as const, text: `이미지 ${index + 1}:` },
            { type: 'file' as const, mediaType: fetched.image.mediaType, data: fetched.image.data },
          ]),
        ]

  try {
    async function callModel(extra: { role: 'assistant' | 'user'; content: string }[] = []) {
      const result = await generateText({
        model: getGenerationModel(),
        system: buildFixSystemPrompt({ code, violations }),
        messages: [{ role: 'user', content: initialUserContent }, ...extra],
        abortSignal: req.signal,
      })
      return result.text
    }

    let text = await callModel()
    let result = validateImports(extractCode(text))

    if (!result.valid) {
      const feedback =
        result.reason === 'disallowed-import'
          ? `방금 생성한 코드가 허용되지 않은 import를 사용했어요: ${result.disallowed.join(', ')}. ${ALLOWED_IMPORT_SOURCES.join(', ')} 중에서만 import해서 다시 수정해 주세요.`
          : '방금 생성한 코드에 문법 오류가 있어요. 다시 수정해 주세요.'
      text = await callModel([
        { role: 'assistant', content: text },
        { role: 'user', content: feedback },
      ])
      result = validateImports(extractCode(text))
    }

    if (!result.valid) {
      return NextResponse.json(
        { error: '허용되지 않은 코드가 반복 생성됐어요. 다시 시도해 주세요.', reason: result.reason },
        { status: 422 },
      )
    }

    return NextResponse.json({ code: extractCode(text) })
  } catch (error) {
    if (req.signal.aborted) {
      return new Response(null, { status: 204 })
    }
    const message = error instanceof Error ? error.message : '알 수 없는 오류가 발생했어요.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
