import { parse } from '@babel/parser'
import type { A11yCheckResult } from './a11y-message'

const DATA_LOC_ATTR = 'data-loc'

interface JsxOpeningElementLike {
  type: 'JSXOpeningElement'
  start: number
  end: number
  selfClosing: boolean
  loc: { start: { line: number } }
}

function isJsxOpeningElement(node: unknown): node is JsxOpeningElementLike {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as { type?: unknown }).type === 'JSXOpeningElement'
  )
}

function collectJsxOpeningElements(node: unknown, out: JsxOpeningElementLike[]): void {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectJsxOpeningElements(item, out)
    return
  }
  if (isJsxOpeningElement(node)) out.push(node)
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue
    collectJsxOpeningElements((node as Record<string, unknown>)[key], out)
  }
}

// GeneratedComponent.tsx를 Sandpack에 보내기 직전, 각 JSX 엘리먼트가 원본 코드의 몇 번째
// 줄에서 왔는지 data-loc 속성으로 심는다. axe-core가 위반 엘리먼트를 outerHTML로 돌려줄 때
// 이 속성이 같이 실려오므로, extractLineFromA11yResult가 그걸 읽어 에디터 줄 이동에 쓴다.
// 위반뿐 아니라 incomplete 항목도 같은 A11yCheckResult 셰이프라 그대로 쓸 수 있다.
// store/에디터/저장되는 code는 건드리지 않고 Sandpack에 보내는 사본에만 적용한다.
export function injectDataLoc(code: string): string {
  let ast: ReturnType<typeof parse>
  try {
    ast = parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] })
  } catch {
    return code
  }

  const elements: JsxOpeningElementLike[] = []
  collectJsxOpeningElements(ast, elements)
  if (elements.length === 0) return code

  // 오프셋이 큰 것부터 처리해야 앞쪽 삽입이 뒤쪽 오프셋을 틀어지게 하지 않는다.
  elements.sort((a, b) => b.end - a.end)

  let result = code
  for (const el of elements) {
    const insertAt = el.end - (el.selfClosing ? 2 : 1)
    const insertion = ` ${DATA_LOC_ATTR}="${el.loc.start.line}"`
    result = result.slice(0, insertAt) + insertion + result.slice(insertAt)
  }
  return result
}

export function extractLineFromA11yResult(result: A11yCheckResult): number | null {
  for (const node of result.nodes) {
    const match = node.html.match(/data-loc="(\d+)"/)
    if (match) return Number(match[1])
  }
  return null
}
