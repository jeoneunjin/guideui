import { describe, expect, it } from 'vitest'
import type { A11yCheckResult } from './a11y-message'
import { calculateA11yScore, getA11yImpactLabel, sortByA11ySeverity } from './a11y-score'

function violation(impact: A11yCheckResult['impact']): A11yCheckResult {
  return { id: 'x', impact, help: 'help', helpUrl: 'https://example.com', nodes: [] }
}

describe('calculateA11yScore', () => {
  it('위반이 없으면 100점', () => {
    expect(calculateA11yScore([])).toBe(100)
  })

  it('critical 1개면 85점', () => {
    expect(calculateA11yScore([violation('critical')])).toBe(85)
  })

  it('심각도별 가중치를 합산해서 감점한다', () => {
    const violations = [violation('critical'), violation('serious'), violation('moderate'), violation('minor')]
    // 15 + 10 + 5 + 2 = 32
    expect(calculateA11yScore(violations)).toBe(68)
  })

  it('impact가 null/undefined면 minor와 동일하게 2점 감점한다', () => {
    expect(calculateA11yScore([violation(null)])).toBe(98)
  })

  it('감점 총합이 100을 넘어도 0점 아래로 내려가지 않는다', () => {
    const violations = Array.from({ length: 10 }, () => violation('critical'))
    expect(calculateA11yScore(violations)).toBe(0)
  })
})

describe('sortByA11ySeverity', () => {
  it('critical > serious > moderate > minor 순으로 정렬한다', () => {
    const violations = [violation('minor'), violation('critical'), violation('moderate'), violation('serious')]
    expect(sortByA11ySeverity(violations).map((v) => v.impact)).toEqual([
      'critical',
      'serious',
      'moderate',
      'minor',
    ])
  })

  it('원본 배열을 변경하지 않는다', () => {
    const violations = [violation('minor'), violation('critical')]
    sortByA11ySeverity(violations)
    expect(violations.map((v) => v.impact)).toEqual(['minor', 'critical'])
  })
})

describe('getA11yImpactLabel', () => {
  it('impact별 한국어 라벨을 반환한다', () => {
    expect(getA11yImpactLabel('critical')).toBe('심각')
    expect(getA11yImpactLabel('serious')).toBe('경고')
    expect(getA11yImpactLabel('moderate')).toBe('보통')
    expect(getA11yImpactLabel('minor')).toBe('낮음')
  })

  it('impact가 null/undefined면 "분류 안 됨"을 반환한다', () => {
    expect(getA11yImpactLabel(null)).toBe('분류 안 됨')
    expect(getA11yImpactLabel(undefined)).toBe('분류 안 됨')
  })
})
