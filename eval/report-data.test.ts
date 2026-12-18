import { describe, expect, it } from 'vitest'
import { aggregateReport } from './report-data'
import type { EnrichedRecord } from './measure-a11y'

function makeRecord(overrides: Partial<EnrichedRecord> = {}): EnrichedRecord {
  return {
    promptId: 'p1',
    group: 'form',
    guideMode: 'off',
    repeat: 1,
    code: 'x',
    validationSucceeded: true,
    ruleResults: { 'BTN-01': 'pass' },
    compliance: { pass: 1, fail: 0, na: 0, rate: 1 },
    ttftMs: 100,
    totalMs: 1000,
    tokens: 50,
    ragSearchMs: 0,
    a11y: {
      before: { violations: [], incomplete: [], score: 100 },
      after: null,
      fixedCode: null,
      resolvedRuleIds: [],
    },
    ...overrides,
  }
}

describe('aggregateReport — 준수율 풀링', () => {
  it('여러 레코드의 ruleResults를 전부 합쳐 하나의 pass/fail/na로 낸다', () => {
    const records = [
      makeRecord({ ruleResults: { 'BTN-01': 'pass', 'FRM-01': 'fail' } }),
      makeRecord({ ruleResults: { 'BTN-01': 'pass', 'FRM-01': 'na' } }),
    ]
    const data = aggregateReport(records)
    expect(data.off.compliance).toEqual({ pass: 2, fail: 1, na: 1, rate: 2 / 3 })
  })

  it('off/on을 분리해서 집계한다', () => {
    const records = [
      makeRecord({ guideMode: 'off', ruleResults: { 'BTN-01': 'fail' } }),
      makeRecord({ guideMode: 'on', ruleResults: { 'BTN-01': 'pass' } }),
    ]
    const data = aggregateReport(records)
    expect(data.off.compliance.rate).toBe(0)
    expect(data.on.compliance.rate).toBe(1)
  })

  it('규칙 id 접두사로 카테고리별 분해한다', () => {
    const records = [makeRecord({ ruleResults: { 'BTN-01': 'pass', 'BTN-02': 'fail', 'FRM-01': 'pass' } })]
    const data = aggregateReport(records)
    expect(data.off.byCategory.BTN).toEqual({ pass: 1, fail: 1, na: 0, rate: 0.5 })
    expect(data.off.byCategory.FRM).toEqual({ pass: 1, fail: 0, na: 0, rate: 1 })
  })
})

describe('aggregateReport — 자동 수정 성공률 3-way 분기', () => {
  it('애초에 위반 0건이면 "수정 시도"에서 제외한다', () => {
    const records = [makeRecord({ a11y: { before: { violations: [], incomplete: [], score: 100 }, after: null, fixedCode: null, resolvedRuleIds: [] } })]
    const data = aggregateReport(records)
    expect(data.off.fixOutcomes).toEqual({ attempted: 0, succeeded: 0, failed: 0 })
  })

  it('before 측정 자체가 실패하면 "수정 시도"에서 제외하고 렌더 성공률에서도 빠진다', () => {
    const records = [
      makeRecord({
        a11y: { before: { violations: [], incomplete: [], score: 0, error: '타임아웃' }, after: null, fixedCode: null, resolvedRuleIds: [] },
      }),
    ]
    const data = aggregateReport(records)
    expect(data.off.fixOutcomes).toEqual({ attempted: 0, succeeded: 0, failed: 0 })
    expect(data.off.renderSuccessRate).toBe(0)
    expect(data.off.avgScoreBefore).toBeNull()
  })

  it('위반이 있었는데 fix API 호출 자체가 실패(after: null)하면 "시도 후 실패"로 집계한다', () => {
    const records = [
      makeRecord({
        a11y: {
          before: { violations: [{ id: 'image-alt', impact: 'critical', help: 'x', helpUrl: 'x', nodes: [] }], incomplete: [], score: 85 },
          after: null,
          fixedCode: null,
          resolvedRuleIds: [],
        },
      }),
    ]
    const data = aggregateReport(records)
    expect(data.off.fixOutcomes).toEqual({ attempted: 1, succeeded: 0, failed: 1 })
  })

  it('위반이 0건으로 해결되면 "시도 후 성공"으로 집계한다', () => {
    const records = [
      makeRecord({
        a11y: {
          before: { violations: [{ id: 'image-alt', impact: 'critical', help: 'x', helpUrl: 'x', nodes: [] }], incomplete: [], score: 85 },
          after: { violations: [], incomplete: [], score: 100 },
          fixedCode: 'fixed',
          resolvedRuleIds: ['image-alt'],
        },
      }),
    ]
    const data = aggregateReport(records)
    expect(data.off.fixOutcomes).toEqual({ attempted: 1, succeeded: 1, failed: 0 })
    expect(data.off.avgScoreAfter).toBe(100)
  })

  it('수정했지만 위반이 남아있으면 "시도 후 실패"로 집계한다(부분 개선 포함)', () => {
    const records = [
      makeRecord({
        a11y: {
          before: {
            violations: [
              { id: 'image-alt', impact: 'critical', help: 'x', helpUrl: 'x', nodes: [] },
              { id: 'page-has-heading-one', impact: 'moderate', help: 'x', helpUrl: 'x', nodes: [] },
            ],
            incomplete: [],
            score: 75,
          },
          after: { violations: [{ id: 'page-has-heading-one', impact: 'moderate', help: 'x', helpUrl: 'x', nodes: [] }], incomplete: [], score: 90 },
          fixedCode: 'fixed',
          resolvedRuleIds: ['image-alt'],
        },
      }),
    ]
    const data = aggregateReport(records)
    expect(data.off.fixOutcomes).toEqual({ attempted: 1, succeeded: 0, failed: 1 })
    expect(data.off.avgViolationsBefore).toBe(2)
    expect(data.off.avgViolationsAfter).toBe(1)
  })
})

describe('aggregateReport — 지연시간(생성 전용 vs 체감)', () => {
  it('avgRealTtftMs/avgRealTotalMs는 ragSearchMs를 더한 값이다', () => {
    const records = [makeRecord({ guideMode: 'on', ttftMs: 500, totalMs: 2000, ragSearchMs: 300 })]
    const data = aggregateReport(records)
    expect(data.on.avgTtftMs).toBe(500)
    expect(data.on.avgRealTtftMs).toBe(800)
    expect(data.on.avgTotalMs).toBe(2000)
    expect(data.on.avgRealTotalMs).toBe(2300)
  })

  it('off 모드는 ragSearchMs가 0이라 생성 전용과 체감이 같다', () => {
    const records = [makeRecord({ guideMode: 'off', ttftMs: 400, ragSearchMs: 0 })]
    const data = aggregateReport(records)
    expect(data.off.avgTtftMs).toBe(data.off.avgRealTtftMs)
  })
})

describe('aggregateReport — followUp', () => {
  it('followUp이 없는 레코드만 있으면 off/on 둘 다 null이다', () => {
    const data = aggregateReport([makeRecord()])
    expect(data.followUp.off).toBeNull()
    expect(data.followUp.on).toBeNull()
    expect(data.followUp.sampleSize).toBe(0)
  })

  it('followUp이 있으면 별도로 집계하고 프롬프트 수를 샘플 크기로 기록한다', () => {
    const followUpTurn = {
      code: 'y',
      validationSucceeded: true,
      ruleResults: { 'FRM-01': 'pass' as const },
      compliance: { pass: 1, fail: 0, na: 0, rate: 1 },
      ttftMs: 100,
      totalMs: 1000,
      tokens: 50,
      ragSearchMs: 0,
      a11y: { before: { violations: [], incomplete: [], score: 100 }, after: null, fixedCode: null, resolvedRuleIds: [] },
    }
    const records = [makeRecord({ promptId: 'form-01', followUp: followUpTurn }), makeRecord({ promptId: 'form-01', repeat: 2, followUp: followUpTurn })]
    const data = aggregateReport(records)
    expect(data.followUp.off).not.toBeNull()
    expect(data.followUp.off?.recordCount).toBe(2)
    expect(data.followUp.sampleSize).toBe(1) // 같은 프롬프트(form-01)라 1개
  })
})

describe('aggregateReport — 빈 입력', () => {
  it('레코드가 없으면 전부 0/null로 떨어진다', () => {
    const data = aggregateReport([])
    expect(data.off.compliance).toEqual({ pass: 0, fail: 0, na: 0, rate: null })
    expect(data.off.codeValidationRate).toBe(0)
    expect(data.off.avgScoreBefore).toBeNull()
  })
})
