// run-eval.ts(실행 시 process.loadEnvFile + 전체 매트릭스를 돈다)와 분리해둔 순수 로직
// 모듈 — 테스트가 run-eval.ts를 import하면 그 부수효과(env 로드, 실행 시 main())까지
// 딸려오므로, 테스트 대상 로직만 여기 둔다.

// 채점 대상 = globalRuleIds ∪ 넘겨받은 ruleId 목록들(중복 제거) — prompts.json의
// scoring.compliance 공식 그대로. followUp 턴은 원 프롬프트 ruleIds도 여전히 유효하다고
// 보고 followUp.ruleIds를 더해서 호출한다(호출부 책임).
export function targetRuleIds(...ruleIdLists: string[][]): string[] {
  return Array.from(new Set(ruleIdLists.flat()))
}
