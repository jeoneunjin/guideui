import { describe, expect, it } from 'vitest'
import { targetRuleIds } from './eval-utils'

describe('targetRuleIds', () => {
  it('여러 ruleId 목록을 합치고 중복을 제거한다', () => {
    expect(targetRuleIds(['A', 'B'], ['B', 'C'])).toEqual(['A', 'B', 'C'])
  })

  it('목록이 하나뿐이어도 그대로 반환한다', () => {
    expect(targetRuleIds(['A', 'B'])).toEqual(['A', 'B'])
  })

  it('빈 목록들만 넘기면 빈 배열을 반환한다', () => {
    expect(targetRuleIds([], [])).toEqual([])
  })

  it('세 개 이상의 목록(global+prompt+followUp)도 합친다', () => {
    expect(targetRuleIds(['A'], ['B'], ['A', 'C'])).toEqual(['A', 'B', 'C'])
  })
})
