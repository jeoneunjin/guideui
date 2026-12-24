import { describe, expect, it } from 'vitest'
import { targetRuleIds, filterPromptsBySplit, parseCliArgs, type PromptEntry } from './eval-utils'

function makePrompt(overrides: Partial<PromptEntry> = {}): PromptEntry {
  return { id: 'p1', group: 'form', split: 'tuning', prompt: 'x', ruleIds: [], ...overrides }
}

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

describe('filterPromptsBySplit', () => {
  it('split이 일치하는 프롬프트만 남긴다', () => {
    const prompts = [makePrompt({ id: 'a', split: 'tuning' }), makePrompt({ id: 'b', split: 'holdout' })]
    expect(filterPromptsBySplit(prompts, 'tuning').map((p) => p.id)).toEqual(['a'])
    expect(filterPromptsBySplit(prompts, 'holdout').map((p) => p.id)).toEqual(['b'])
  })

  it('일치하는 게 없으면 빈 배열을 반환한다', () => {
    expect(filterPromptsBySplit([makePrompt({ split: 'tuning' })], 'holdout')).toEqual([])
  })
})

describe('parseCliArgs', () => {
  it('플래그가 없으면 빈 옵션을 반환한다', () => {
    expect(parseCliArgs([])).toEqual({})
  })

  it('--split=holdout을 파싱한다', () => {
    expect(parseCliArgs(['--split=holdout'])).toEqual({ split: 'holdout' })
  })

  it('잘못된 split 값은 무시한다', () => {
    expect(parseCliArgs(['--split=invalid'])).toEqual({})
  })

  it('--modes=on처럼 단일 모드를 파싱한다', () => {
    expect(parseCliArgs(['--modes=on'])).toEqual({ modes: ['on'] })
  })

  it('--modes=off,on처럼 콤마로 여러 모드를 파싱한다', () => {
    expect(parseCliArgs(['--modes=off,on'])).toEqual({ modes: ['off', 'on'] })
  })

  it('--repeats=1을 정수로 파싱한다', () => {
    expect(parseCliArgs(['--repeats=1'])).toEqual({ repeats: 1 })
  })

  it('0 이하이거나 정수가 아닌 --repeats는 무시한다', () => {
    expect(parseCliArgs(['--repeats=0'])).toEqual({})
    expect(parseCliArgs(['--repeats=abc'])).toEqual({})
    expect(parseCliArgs(['--repeats=1.5'])).toEqual({})
  })

  it('--matchCounts=3처럼 단일 값을 파싱한다', () => {
    expect(parseCliArgs(['--matchCounts=3'])).toEqual({ matchCounts: [3] })
  })

  it('--matchCounts=3,5처럼 콤마로 여러 값을 파싱한다', () => {
    expect(parseCliArgs(['--matchCounts=3,5'])).toEqual({ matchCounts: [3, 5] })
  })

  it('0 이하이거나 숫자가 아닌 matchCounts 항목은 걸러낸다', () => {
    expect(parseCliArgs(['--matchCounts=3,0,abc,5'])).toEqual({ matchCounts: [3, 5] })
  })

  it('여러 플래그를 동시에 파싱한다', () => {
    expect(parseCliArgs(['--split=holdout', '--modes=on', '--repeats=1', '--matchCounts=3,5'])).toEqual({
      split: 'holdout',
      modes: ['on'],
      repeats: 1,
      matchCounts: [3, 5],
    })
  })
})
