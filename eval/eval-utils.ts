// run-eval.ts(실행 시 process.loadEnvFile + 전체 매트릭스를 돈다)와 분리해둔 순수 로직
// 모듈 — 테스트가 run-eval.ts를 import하면 그 부수효과(env 로드, 실행 시 main())까지
// 딸려오므로, 테스트 대상 로직만 여기 둔다.

// 채점 대상 = globalRuleIds ∪ 넘겨받은 ruleId 목록들(중복 제거) — prompts.json의
// scoring.compliance 공식 그대로. followUp 턴은 원 프롬프트 ruleIds도 여전히 유효하다고
// 보고 followUp.ruleIds를 더해서 호출한다(호출부 책임).
export function targetRuleIds(...ruleIdLists: string[][]): string[] {
  return Array.from(new Set(ruleIdLists.flat()))
}

export type GuideMode = 'off' | 'on'
export type PromptSplit = 'tuning' | 'holdout'

export interface RunEvalOptions {
  split?: PromptSplit
  modes?: GuideMode[]
  repeats?: number
  // on 모드에서 가이드 주입 시 쓸 top-k 후보들. 여러 개를 주면 같은 (prompt, repeat)
  // 안에서 번갈아(interleave) 호출해서, 외부 LLM API의 시간대별 지연 변동이 두 값
  // 사이의 비교를 왜곡하지 않게 한다(#66 — 베이스라인과 top-k=3 재측정을 다른 시간대에
  // 따로 돌렸더니 TTFT가 오히려 느려져서 "줄였더니 느려졌다"처럼 보였는데, 실제로는
  // Gemini 무료 티어 자체의 시간대별 혼잡도 차이였을 가능성이 커 발견한 문제).
  // 기본값은 lib/rag/search.ts의 GUIDELINE_INJECTION_MATCH_COUNT 하나뿐(기존 동작과 동일).
  matchCounts?: number[]
}

interface PromptFollowUp {
  prompt: string
  requirements: string[]
  ruleIds: string[]
}

export interface PromptEntry {
  id: string
  group: string
  split: PromptSplit
  prompt: string
  ruleIds: string[]
  followUp?: PromptFollowUp
}

export function filterPromptsBySplit(prompts: PromptEntry[], split: PromptSplit): PromptEntry[] {
  return prompts.filter((p) => p.split === split)
}

// "--split=holdout --modes=on --repeats=1" 같은 플래그를 최소한으로 파싱한다 — 새
// CLI 라이브러리 없이 직접 처리(과설계 방지, 플래그가 3개뿐).
export function parseCliArgs(argv: string[]): RunEvalOptions {
  const options: RunEvalOptions = {}
  for (const arg of argv) {
    const [key, value] = arg.replace(/^--/, '').split('=')
    if (key === 'split' && (value === 'tuning' || value === 'holdout')) options.split = value
    if (key === 'modes' && value) {
      const modes = value.split(',').filter((m): m is GuideMode => m === 'off' || m === 'on')
      if (modes.length > 0) options.modes = modes
    }
    if (key === 'repeats' && value) {
      const n = Number(value)
      if (Number.isInteger(n) && n > 0) options.repeats = n
    }
    if (key === 'matchCounts' && value) {
      const counts = value
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
      if (counts.length > 0) options.matchCounts = counts
    }
  }
  return options
}
