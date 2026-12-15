import { NextResponse } from 'next/server'
import { generateText } from 'ai'
import { z } from 'zod'
import { getGenerationModel } from '@/lib/llm'
import { buildFixSystemPrompt } from '@/lib/fix-prompt'
import { extractCode } from '@/lib/code/extract-code'
import { validateImports } from '@/lib/code/validate-imports'
import { ALLOWED_IMPORT_SOURCES } from '@/lib/code/allowed-imports'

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
  try {
    async function callModel(extra: { role: 'assistant' | 'user'; content: string }[] = []) {
      const result = await generateText({
        model: getGenerationModel(),
        system: buildFixSystemPrompt({ code, violations }),
        messages: [{ role: 'user', content: '위 위반을 전부 고쳐주세요.' }, ...extra],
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
