import type { A11yCheckResult } from './a11y-message'

// axe-core엔 공식 점수 공식이 없어서(Lighthouse도 자체 가중치를 쓰는 식) 심각도별
// 감점 폭을 합리적인 값으로 고정한다. impact가 없는 항목(axe가 드물게 null을 줄 때)은
// minor와 동일하게 취급한다.
const SEVERITY_DEDUCTION: Record<string, number> = {
  critical: 15,
  serious: 10,
  moderate: 5,
  minor: 2,
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 3,
  serious: 2,
  moderate: 1,
  minor: 0,
}

export const A11Y_IMPACT_LABEL: Record<string, string> = {
  critical: '심각',
  serious: '경고',
  moderate: '보통',
  minor: '낮음',
}

export const A11Y_IMPACT_UNKNOWN_LABEL = '분류 안 됨'

export function getA11yImpactLabel(impact: A11yCheckResult['impact']): string {
  if (!impact) return A11Y_IMPACT_UNKNOWN_LABEL
  return A11Y_IMPACT_LABEL[impact] ?? A11Y_IMPACT_UNKNOWN_LABEL
}

export function calculateA11yScore(violations: A11yCheckResult[]): number {
  const deduction = violations.reduce(
    (sum, v) => sum + (SEVERITY_DEDUCTION[v.impact ?? 'minor'] ?? SEVERITY_DEDUCTION.minor),
    0,
  )
  return Math.max(0, 100 - deduction)
}

export function sortByA11ySeverity(violations: A11yCheckResult[]): A11yCheckResult[] {
  return [...violations].sort((a, b) => {
    const orderA = SEVERITY_ORDER[a.impact ?? ''] ?? -1
    const orderB = SEVERITY_ORDER[b.impact ?? ''] ?? -1
    return orderB - orderA
  })
}
