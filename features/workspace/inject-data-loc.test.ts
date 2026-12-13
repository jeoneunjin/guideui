import { parse } from '@babel/parser'
import { describe, expect, it } from 'vitest'
import type { A11yCheckResult } from './a11y-message'
import { extractLineFromA11yResult, injectDataLoc } from './inject-data-loc'

function parsesOk(code: string) {
  expect(() => parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] })).not.toThrow()
}

function violation(htmls: string[]): A11yCheckResult {
  return {
    id: 'x',
    impact: 'minor',
    help: 'help',
    helpUrl: 'https://example.com',
    nodes: htmls.map((html) => ({ html, target: [] })),
  }
}

describe('injectDataLoc', () => {
  it('단순 엘리먼트에 올바른 줄 번호로 data-loc을 삽입한다', () => {
    const code = `export default function X() {\n  return <div className="a">hi</div>\n}`
    const result = injectDataLoc(code)
    expect(result).toContain('<div className="a" data-loc="2">')
    parsesOk(result)
  })

  it('self-closing 엘리먼트(공백 있음)를 올바르게 처리한다', () => {
    const code = `export default function X() {\n  return <input type="text" />\n}`
    const result = injectDataLoc(code)
    expect(result).toMatch(/<input type="text"\s+data-loc="2"\/>/)
    parsesOk(result)
  })

  it('self-closing 엘리먼트(공백 없음)를 올바르게 처리한다', () => {
    const code = `export default function X() {\n  return <input type="text"/>\n}`
    const result = injectDataLoc(code)
    expect(result).toContain('<input type="text" data-loc="2"/>')
    parsesOk(result)
  })

  it('중첩된 여러 엘리먼트에 전부 주입한다', () => {
    const code = [
      'export default function X() {',
      '  return (',
      '    <div>',
      '      <span>a</span>',
      '      <button>b</button>',
      '    </div>',
      '  )',
      '}',
    ].join('\n')
    const result = injectDataLoc(code)
    expect(result).toContain('<div data-loc="3">')
    expect(result).toContain('<span data-loc="4">')
    expect(result).toContain('<button data-loc="5">')
    parsesOk(result)
  })

  it('같은 줄에 여러 엘리먼트가 있으면 같은 줄 번호를 받는다', () => {
    const code = `export default function X() {\n  return <div><span>a</span></div>\n}`
    const result = injectDataLoc(code)
    expect(result).toContain('<div data-loc="2">')
    expect(result).toContain('<span data-loc="2">')
  })

  it('Fragment는 에러 없이 그대로 통과한다(속성을 못 다니까 data-loc도 안 붙음)', () => {
    const code = `export default function X() {\n  return <>\n    <div>a</div>\n  </>\n}`
    const result = injectDataLoc(code)
    expect(result).toContain('<div data-loc="3">')
    expect(() => injectDataLoc(code)).not.toThrow()
  })

  it('문법 에러가 있으면 원본 코드를 그대로 반환한다', () => {
    const broken = `export default function X() { return <div>unclosed }`
    expect(injectDataLoc(broken)).toBe(broken)
  })
})

describe('extractLineFromA11yResult', () => {
  it('data-loc이 있는 노드에서 줄 번호를 추출한다', () => {
    const v = violation(['<div data-loc="7" class="a">x</div>'])
    expect(extractLineFromA11yResult(v)).toBe(7)
  })

  it('data-loc이 없으면 null을 반환한다', () => {
    const v = violation(['<html lang="en">'])
    expect(extractLineFromA11yResult(v)).toBeNull()
  })

  it('여러 노드 중 data-loc이 있는 첫 노드를 찾는다', () => {
    const v = violation(['<html lang="en">', '<p data-loc="12">x</p>'])
    expect(extractLineFromA11yResult(v)).toBe(12)
  })
})
