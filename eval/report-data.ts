import type { RuleResult } from './rules'
import type { EnrichedRecord, FixComparison } from './measure-a11y'

export interface PoolResult {
  pass: number
  fail: number
  na: number
  rate: number | null
}

export interface ModeStats {
  compliance: PoolResult
  byCategory: Record<string, PoolResult>
  codeValidationRate: number
  renderSuccessRate: number
  avgScoreBefore: number | null
  avgScoreAfter: number | null
  avgViolationsBefore: number | null
  avgViolationsAfter: number | null
  fixOutcomes: { attempted: number; succeeded: number; failed: number }
  avgTtftMs: number
  avgTotalMs: number
  avgRagSearchMs: number
  avgRealTtftMs: number
  avgRealTotalMs: number
  avgTokens: number
  recordCount: number
}

export interface ReportData {
  off: ModeStats
  on: ModeStats
  followUp: { off: ModeStats | null; on: ModeStats | null; sampleSize: number }
  limitations: string[]
}

// eval/rules.ts의 checkRules가 이미 확정해둔 ruleId 집합(ruleResults의 키)을 그대로
// 쓰는 레코드/턴 공통 형태 — EnrichedRecord와 그 followUp 둘 다 구조적으로 이 모양을
// 만족한다.
interface TurnLike {
  validationSucceeded: boolean
  ruleResults: Record<string, RuleResult>
  ttftMs: number
  totalMs: number
  tokens: number
  ragSearchMs: number
  a11y: FixComparison
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, v) => sum + v, 0) / values.length
}

function tally(results: RuleResult[]): PoolResult {
  let pass = 0
  let fail = 0
  let na = 0
  for (const r of results) {
    if (r === 'pass') pass++
    else if (r === 'fail') fail++
    else na++
  }
  const denom = pass + fail
  return { pass, fail, na, rate: denom === 0 ? null : pass / denom }
}

// 레코드별 비율의 평균이 아니라, 모든 레코드의 판정 건수를 전부 합친 뒤 하나의
// pass/(pass+fail)을 낸다 — 표본이 작은 레코드가 큰 레코드와 같은 가중치로 비율을
// 왜곡하는 걸 피한다("원시 개수 우선" 방침).
function poolRuleResults(ruleResultsList: Record<string, RuleResult>[]): PoolResult {
  return tally(ruleResultsList.flatMap((rr) => Object.values(rr)))
}

// 규칙 id 접두사(TKN/BTN/FRM/...)를 카테고리로 써서 같은 방식으로 풀링한다 — "차이가
// 어디서 오는지"를 보여주는 핵심 증거(컴포넌트 사용 관련 카테고리 vs 그 외).
function poolByCategory(ruleResultsList: Record<string, RuleResult>[]): Record<string, PoolResult> {
  const byCategory: Record<string, RuleResult[]> = {}
  for (const rr of ruleResultsList) {
    for (const [ruleId, result] of Object.entries(rr)) {
      const category = ruleId.split('-')[0]
      ;(byCategory[category] ??= []).push(result)
    }
  }
  const out: Record<string, PoolResult> = {}
  for (const [category, results] of Object.entries(byCategory)) out[category] = tally(results)
  return out
}

function computeModeStats(turns: TurnLike[]): ModeStats {
  const n = turns.length
  const measuredOk = turns.filter((t) => !t.a11y.before.error)
  // 위반이 있었던(= 고칠 게 있었던) 레코드만 "수정 시도"로 본다. 애초에 깨끗했거나
  // before 측정 자체가 실패한 레코드는 분모에서 제외 — a11y.after===null이 "수정
  // 불필요"/"측정 실패"/"수정 시도했지만 API 실패" 세 경우를 구분 없이 담고 있어서
  // (#64), 여기서 before.error·before.violations.length·after 셋을 직접 조합해
  // 재구성한다.
  const attempted = measuredOk.filter((t) => t.a11y.before.violations.length > 0)
  const withAfter = attempted.filter((t) => t.a11y.after !== null)
  const succeeded = withAfter.filter((t) => t.a11y.after!.violations.length === 0).length

  return {
    compliance: poolRuleResults(turns.map((t) => t.ruleResults)),
    byCategory: poolByCategory(turns.map((t) => t.ruleResults)),
    codeValidationRate: n === 0 ? 0 : turns.filter((t) => t.validationSucceeded).length / n,
    renderSuccessRate: n === 0 ? 0 : measuredOk.length / n,
    avgScoreBefore: measuredOk.length ? average(measuredOk.map((t) => t.a11y.before.score)) : null,
    avgScoreAfter: withAfter.length ? average(withAfter.map((t) => t.a11y.after!.score)) : null,
    avgViolationsBefore: measuredOk.length ? average(measuredOk.map((t) => t.a11y.before.violations.length)) : null,
    avgViolationsAfter: withAfter.length ? average(withAfter.map((t) => t.a11y.after!.violations.length)) : null,
    fixOutcomes: { attempted: attempted.length, succeeded, failed: attempted.length - succeeded },
    avgTtftMs: average(turns.map((t) => t.ttftMs)),
    avgTotalMs: average(turns.map((t) => t.totalMs)),
    avgRagSearchMs: average(turns.map((t) => t.ragSearchMs)),
    avgRealTtftMs: average(turns.map((t) => t.ttftMs)) + average(turns.map((t) => t.ragSearchMs)),
    avgRealTotalMs: average(turns.map((t) => t.totalMs)) + average(turns.map((t) => t.ragSearchMs)),
    avgTokens: average(turns.map((t) => t.tokens)),
    recordCount: n,
  }
}

const LIMITATIONS: string[] = [
  '가이드 준수율(off/on) 차이의 일부는 "컴포넌트를 쓰면 자동 pass 처리"하는 단순 휴리스틱(BTN-02/04/07, FRM-06, CRD-01/02/07 등, eval/rules.ts)이 가이드 문서가 직접 가르치는 패턴과 겹쳐서 생기는 것일 수 있다 — 중립적인 측정 오차가 아니라 측정 방식과 가이드 적용 여부가 얽혀 있는 한계다. 아래 카테고리별 분해 표로 차이의 출처를 같이 확인할 것.',
  '접근성 점수(0~100)는 axe-core 공식이 아니라 자체 가중치(critical -15, serious -10, moderate -5, minor -2)로 계산한 상대 지표다 — 같은 코드의 전/후 비교용이지 절대적인 품질 등급이 아니다.',
  'axe-core는 WCAG 위반의 일부만 자동으로 탐지한다(업계에 알려진 한계) — 위반 0건이 완전한 접근성을 보장하지 않는다.',
  '"실제 렌더 성공률"은 진짜 코드 버그로 실패한 것과 Playwright/CDN 쪽 일시적 인프라 문제로 실패한 것을 구분하지 못한다.',
  'TTFT·전체 시간은 "생성 호출만(생성 전용)"과 "가이드 검색을 포함한 체감 지연(실사용자 체감)" 두 값을 같이 보여준다 — 가이드 검색은 (프롬프트, 모드)당 1회만 측정해 3회 반복에 재사용한 값이라 매 반복의 실측치는 아니다.',
]

export function aggregateReport(records: EnrichedRecord[]): ReportData {
  const offRecords = records.filter((r) => r.guideMode === 'off')
  const onRecords = records.filter((r) => r.guideMode === 'on')

  const followUpOff = offRecords.flatMap((r) => (r.followUp ? [r.followUp] : []))
  const followUpOn = onRecords.flatMap((r) => (r.followUp ? [r.followUp] : []))
  const followUpPromptIds = new Set(records.filter((r) => r.followUp).map((r) => r.promptId))

  return {
    off: computeModeStats(offRecords),
    on: computeModeStats(onRecords),
    followUp: {
      off: followUpOff.length ? computeModeStats(followUpOff) : null,
      on: followUpOn.length ? computeModeStats(followUpOn) : null,
      sampleSize: followUpPromptIds.size,
    },
    limitations: LIMITATIONS,
  }
}
