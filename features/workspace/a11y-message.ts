import { z } from 'zod'

const A11yNodeSchema = z.object({
  html: z.string(),
  target: z.array(z.string()),
  failureSummary: z.string().optional(),
})

const A11yCheckResultSchema = z.object({
  id: z.string(),
  impact: z.enum(['minor', 'moderate', 'serious', 'critical']).nullable().optional(),
  help: z.string(),
  helpUrl: z.string(),
  nodes: z.array(A11yNodeSchema),
})

export type A11yCheckResult = z.infer<typeof A11yCheckResultSchema>

const A11yResultMessageSchema = z.object({
  type: z.literal('a11y-result'),
  violations: z.array(A11yCheckResultSchema),
  incomplete: z.array(A11yCheckResultSchema),
})

const A11yErrorMessageSchema = z.object({
  type: z.literal('a11y-error'),
  message: z.string(),
})

// GeneratedComponent.tsx는 LLM이 만든, 런타임에 임의의 JS를 실행할 수 있는 코드라
// axe 러너(sandbox-files.ts의 /App.tsx)와 같은 iframe/window에서 돌 수 있는 그 코드가
// window.top.postMessage로 가짜 접근성 결과를 주입할 가능성이 있다. 타입 태그만 보고
// 바로 신뢰하지 않고 구조까지 검증한다.
export const a11yMessageSchema = z.discriminatedUnion('type', [
  A11yResultMessageSchema,
  A11yErrorMessageSchema,
])

export type A11yMessage = z.infer<typeof a11yMessageSchema>
