import { describe, expect, it } from 'vitest'
import { a11yMessageSchema } from './a11y-message'

// #52 라이브 테스트에서 실제로 캡처한 axe-core 응답 모양.
const REAL_VIOLATION = {
  id: 'page-has-heading-one',
  impact: 'moderate',
  tags: ['cat.semantics', 'best-practice'],
  description: 'Ensure that the page, or at least one of its frames contains a level-one heading',
  help: 'Page should contain a level-one heading',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.13/page-has-heading-one?application=axeAPI',
  nodes: [
    {
      any: [],
      all: [{ id: 'page-has-heading-one', data: null, relatedNodes: [], impact: 'moderate', message: 'Page must have a level-one heading' }],
      none: [],
      impact: 'moderate',
      html: '<html lang="en">',
      target: ['html'],
      failureSummary: 'Fix all of the following:\n  Page must have a level-one heading',
    },
  ],
}

describe('a11yMessageSchema', () => {
  it('실제 axe-core 결과 메시지를 통과시킨다', () => {
    const result = a11yMessageSchema.safeParse({
      type: 'a11y-result',
      violations: [REAL_VIOLATION],
      incomplete: [],
    })
    expect(result.success).toBe(true)
  })

  it('실제 에러 메시지를 통과시킨다', () => {
    const result = a11yMessageSchema.safeParse({
      type: 'a11y-error',
      message: 'axe-core를 불러오지 못했어요.',
    })
    expect(result.success).toBe(true)
  })

  it('알 수 없는 extra 필드가 있어도 통과시킨다(description, tags 등)', () => {
    const result = a11yMessageSchema.safeParse({
      type: 'a11y-result',
      violations: [REAL_VIOLATION],
      incomplete: [],
      extraField: 'should be ignored',
    })
    expect(result.success).toBe(true)
  })

  it('type이 없으면 거부한다', () => {
    const result = a11yMessageSchema.safeParse({ violations: [], incomplete: [] })
    expect(result.success).toBe(false)
  })

  it('모르는 type이면 거부한다(다른 postMessage 트래픽)', () => {
    const result = a11yMessageSchema.safeParse({ type: 'some-other-message', payload: {} })
    expect(result.success).toBe(false)
  })

  it('violations가 배열이 아니면 거부한다(조작된 메시지 방어)', () => {
    const result = a11yMessageSchema.safeParse({
      type: 'a11y-result',
      violations: 'not-an-array',
      incomplete: [],
    })
    expect(result.success).toBe(false)
  })

  it('violations 항목에 필수 필드가 없으면 거부한다', () => {
    const result = a11yMessageSchema.safeParse({
      type: 'a11y-result',
      violations: [{ id: 'x' }],
      incomplete: [],
    })
    expect(result.success).toBe(false)
  })

  it('전혀 무관한 객체는 거부한다', () => {
    const result = a11yMessageSchema.safeParse({ foo: 'bar' })
    expect(result.success).toBe(false)
  })
})
