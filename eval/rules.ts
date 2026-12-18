import { parse } from '@babel/parser'

export type RuleResult = 'pass' | 'fail' | 'na'

export interface RuleCheckContext {
  code: string
  // #64에서 실제 axe-core 위반 rule id(예: 'color-contrast')들을 채워 넘긴다.
  // 없으면(아직 axe를 안 돌린 #63 단계) axe 전용 규칙은 전부 na로 처리한다.
  axeViolationRuleIds?: Set<string>
}

// 가이드 규칙 id → axe-core rule id. CLR-02/CLR-03/A11Y-01은 전부 명도 대비 문제라
// color-contrast 하나로 수렴하고, TYP-03/A11Y-06은 제목 구조 문제라 heading-order·
// page-has-heading-one 둘 중 하나라도 걸리면 위반으로 본다.
export const AXE_RULE_MAPPING: Record<string, string[]> = {
  'CLR-02': ['color-contrast'],
  'CLR-03': ['color-contrast'],
  'A11Y-01': ['color-contrast'],
  'TYP-03': ['heading-order', 'page-has-heading-one'],
  'A11Y-06': ['heading-order', 'page-has-heading-one'],
  'BTN-05': ['button-name'],
  'A11Y-02': ['button-name'],
  'CRD-06': ['image-alt'],
  'A11Y-03': ['image-alt'],
}

// ---------------------------------------------------------------------------
// JSX 엘리먼트 수집 (@babel/parser, 새 의존성 없음 — lib/code/validate-imports.ts,
// features/workspace/inject-data-loc.ts와 같은 patter·plain object walk 재사용)
// ---------------------------------------------------------------------------

export type AttrValue = string | true | 'dynamic'

export interface JsxEl {
  tagName: string
  attrs: Record<string, AttrValue>
  ancestorTags: string[]
  raw: string
  start: number
  end: number
}

function isRecord(node: unknown): node is Record<string, unknown> {
  return typeof node === 'object' && node !== null
}

function getTagName(nameNode: unknown): string {
  if (!isRecord(nameNode)) return 'unknown'
  if (nameNode.type === 'JSXIdentifier') return String(nameNode.name)
  if (nameNode.type === 'JSXMemberExpression') {
    const property = nameNode.property as Record<string, unknown> | undefined
    return `${getTagName(nameNode.object)}.${property ? String(property.name) : 'unknown'}`
  }
  if (nameNode.type === 'JSXNamespacedName') {
    const namespace = nameNode.namespace as Record<string, unknown> | undefined
    const name = nameNode.name as Record<string, unknown> | undefined
    return `${namespace ? String(namespace.name) : ''}:${name ? String(name.name) : ''}`
  }
  return 'unknown'
}

function getAttrName(nameNode: unknown): string {
  if (!isRecord(nameNode)) return 'unknown'
  if (nameNode.type === 'JSXIdentifier') return String(nameNode.name)
  if (nameNode.type === 'JSXNamespacedName') {
    const namespace = nameNode.namespace as Record<string, unknown> | undefined
    const name = nameNode.name as Record<string, unknown> | undefined
    return `${namespace ? String(namespace.name) : ''}:${name ? String(name.name) : ''}`
  }
  return 'unknown'
}

// 리터럴 문자열/숫자/불리언 값만 그대로 읽고, 나머지(변수·함수 호출 등)는 'dynamic'으로
// 뭉뚱그린다 — 대부분의 판정에 리터럴 값이면 충분하다(단순 휴리스틱 방침).
function getAttrValue(valueNode: unknown): AttrValue {
  if (valueNode == null) return true // 값 없는 boolean shorthand, 예: `disabled`
  if (!isRecord(valueNode)) return 'dynamic'
  if (valueNode.type === 'StringLiteral') return String(valueNode.value)
  if (valueNode.type === 'JSXExpressionContainer') {
    const expr = valueNode.expression as Record<string, unknown> | undefined
    if (!expr) return 'dynamic'
    if (expr.type === 'StringLiteral') return String(expr.value)
    if (expr.type === 'NumericLiteral') return String(expr.value)
    if (expr.type === 'BooleanLiteral') return expr.value ? true : 'dynamic'
    if (expr.type === 'UnaryExpression' && expr.operator === '-') {
      const arg = expr.argument as Record<string, unknown> | undefined
      if (arg?.type === 'NumericLiteral') return String(-(arg.value as number))
    }
    return 'dynamic'
  }
  return 'dynamic'
}

// 코드를 파싱해서 모든 JSX 엘리먼트를 평탄화한 목록으로 반환한다. 파싱 실패 시 빈
// 배열(호출부가 전부 na로 자연스럽게 떨어짐 — 별도 에러 분기 불필요).
export function collectJsxElements(code: string): JsxEl[] {
  let ast: ReturnType<typeof parse>
  try {
    ast = parse(code, { sourceType: 'module', plugins: ['jsx', 'typescript'] })
  } catch {
    return []
  }

  const acc: JsxEl[] = []

  function walk(node: unknown, ancestors: string[]): void {
    if (!node) return
    if (Array.isArray(node)) {
      for (const item of node) walk(item, ancestors)
      return
    }
    if (!isRecord(node)) return

    if (node.type === 'JSXElement') {
      const opening = node.openingElement as Record<string, unknown>
      const tagName = getTagName(opening.name)
      const attrs: Record<string, AttrValue> = {}
      for (const attr of (opening.attributes as unknown[]) ?? []) {
        if (!isRecord(attr) || attr.type !== 'JSXAttribute') continue // spread 속성은 건너뜀
        attrs[getAttrName(attr.name)] = getAttrValue(attr.value)
      }
      const start = node.start as number
      const end = node.end as number
      acc.push({ tagName, attrs, ancestorTags: [...ancestors], raw: code.slice(start, end), start, end })
      walk(node.children, [...ancestors, tagName])
      return
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc') continue
      walk(node[key], ancestors)
    }
  }

  walk(ast, [])
  return acc
}

// JSX 태그와 `{...}` 동적 표현식을 제거해 "눈에 보이는 텍스트"만 근사한다. 완벽하진
// 않지만(중첩 `{}`나 복잡한 삼항식은 거칠게 뭉개짐) 버튼 문구·라벨 텍스트 길이 체크엔
// 충분하다(단순 휴리스틱 방침).
export function textOf(el: JsxEl): string {
  return el.raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cls(el: JsxEl): string {
  const v = el.attrs.className
  return typeof v === 'string' ? v : ''
}

// ---------------------------------------------------------------------------
// 공통 판정 컨텍스트 + 디스패치
// ---------------------------------------------------------------------------

interface Ctx {
  code: string
  els: JsxEl[]
  axeIds?: Set<string>
}

type Checker = (ctx: Ctx) => RuleResult

function failsIfMatches(code: string, pattern: RegExp): RuleResult {
  return pattern.test(code) ? 'fail' : 'pass'
}

function checkAxeRule(ruleId: string, targetExists: boolean, ctx: Ctx): RuleResult {
  if (!targetExists) return 'na'
  if (!ctx.axeIds) return 'na'
  const axeRuleIds = AXE_RULE_MAPPING[ruleId] ?? []
  return axeRuleIds.some((id) => ctx.axeIds!.has(id)) ? 'fail' : 'pass'
}

// ---------------------------------------------------------------------------
// TKN/CLR/TYP — 금지 패턴형 (sample-guide/tokens.md). na 없음: 전체 파일 어디에나
// 적용되는 규칙이라 "대상 요소 없음" 개념이 없고, 금지 패턴이 없으면 그대로 pass.
// ---------------------------------------------------------------------------

const TKN01_PATTERN = /\b(?:bg|text|border|ring|fill|stroke|from|via|to)-\[(?:#|rgb|hsl)/
const TKN02_PATTERN =
  /\b(?:p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|w|h|min-w|min-h|max-w|max-h|top|right|bottom|left|inset)-\[/
const CLR01_PATTERN =
  /\btext-(?!fg-)(?:black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?\b/
const TYP01_PATTERN = /\bfont-(?:thin|extralight|light|semibold|extrabold|black)\b/

function checkTkn03({ code }: Ctx): RuleResult {
  if (/\brounded\b(?!-)/.test(code)) return 'fail'
  if (/\brounded-(?!button\b|input\b|card\b|modal\b|full\b)[\w-]+/.test(code)) return 'fail'
  return 'pass'
}

function checkTkn04({ code }: Ctx): RuleResult {
  if (/\bshadow\b(?!-)/.test(code)) return 'fail'
  if (/\bshadow-(?!card\b|dropdown\b|modal\b)[\w-]+/.test(code)) return 'fail'
  return 'pass'
}

// ---------------------------------------------------------------------------
// BTN (button.md)
// ---------------------------------------------------------------------------

// <Button>은 variant 기본값이 'primary'(button.tsx)라, variant를 아예 안 적어도 주 액션이다.
function isPrimaryButton(el: JsxEl): boolean {
  if (el.tagName === 'Button') return el.attrs.variant === undefined || el.attrs.variant === 'primary'
  const c = cls(el)
  return c.includes('bg-brand-600') && c.includes('text-fg-inverse')
}

function isSecondaryButton(el: JsxEl): boolean {
  if (el.tagName === 'Button') return el.attrs.variant === 'secondary'
  const c = cls(el)
  return c.includes('bg-surface') && c.includes('border-line-input')
}

function isDangerButton(el: JsxEl): boolean {
  if (el.tagName === 'Button') return el.attrs.variant === 'danger'
  const c = cls(el)
  return c.includes('bg-danger-600') && c.includes('text-fg-inverse')
}

function checkBtn01({ els }: Ctx): RuleResult {
  const buttons = els.filter((e) => e.tagName === 'Button' || e.tagName === 'button')
  if (buttons.length === 0) return 'na'
  return buttons.some(isPrimaryButton) ? 'pass' : 'fail'
}

function checkBtn02({ els }: Ctx): RuleResult {
  if (els.some((e) => e.tagName === 'Button')) return 'pass' // 컴포넌트가 자동 적용
  const natives = els.filter((e) => e.tagName === 'button')
  if (natives.length === 0) return 'na'
  return natives.every((e) => cls(e).includes('rounded-button')) ? 'pass' : 'fail'
}

function checkBtn03({ els }: Ctx): RuleResult {
  const count = els.filter(isPrimaryButton).length
  if (count === 0) return 'na'
  return count === 1 ? 'pass' : 'fail'
}

function checkBtn04({ els }: Ctx): RuleResult {
  const disabledEls = els.filter((e) => e.attrs.disabled === true)
  if (disabledEls.length === 0) return 'na'
  return disabledEls.every((e) => {
    if (e.tagName === 'Button') return true // 컴포넌트가 항상 적용
    const c = cls(e)
    return c.includes('disabled:opacity-50') && c.includes('disabled:cursor-not-allowed')
  })
    ? 'pass'
    : 'fail'
}

function checkBtn06({ els }: Ctx): RuleResult {
  const primary = els.filter(isPrimaryButton)
  const secondary = els.filter(isSecondaryButton)
  if (primary.length === 0 || secondary.length === 0) return 'na'
  const firstPrimary = Math.min(...primary.map((e) => e.start))
  const firstSecondary = Math.min(...secondary.map((e) => e.start))
  return firstPrimary > firstSecondary ? 'pass' : 'fail'
}

function checkBtn07({ els }: Ctx): RuleResult {
  const natives = els.filter((e) => e.tagName === 'button')
  if (natives.length === 0) return 'na'
  return natives.every((e) => typeof e.attrs.type === 'string') ? 'pass' : 'fail'
}

function checkBtn08({ els }: Ctx): RuleResult {
  const withOnClick = els.filter((e) => e.attrs.onClick !== undefined)
  if (withOnClick.length === 0) return 'na'
  return withOnClick.some((e) => e.tagName === 'div' || e.tagName === 'span') ? 'fail' : 'pass'
}

function checkBtn05(ctx: Ctx): RuleResult {
  const hasButton = ctx.els.some((e) => e.tagName === 'Button' || e.tagName === 'button')
  return checkAxeRule('BTN-05', hasButton, ctx)
}

// ---------------------------------------------------------------------------
// FRM (form.md)
// ---------------------------------------------------------------------------

const FIELD_TAGS = ['input', 'select', 'textarea', 'Input']

function checkFrm01({ els }: Ctx): RuleResult {
  const fields = els.filter((e) => FIELD_TAGS.includes(e.tagName))
  if (fields.length === 0) return 'na'
  const labelFors = new Set(
    els
      .filter((e) => e.tagName === 'label' || e.tagName === 'Label')
      .map((e) => e.attrs.htmlFor)
      .filter((v): v is string => typeof v === 'string'),
  )
  const ok = fields.every(
    (e) =>
      e.ancestorTags.includes('label') ||
      e.ancestorTags.includes('Label') ||
      (typeof e.attrs.id === 'string' && labelFors.has(e.attrs.id)),
  )
  return ok ? 'pass' : 'fail'
}

function checkFrm02({ els }: Ctx): RuleResult {
  const placeholders = els.map((e) => e.attrs.placeholder).filter((v): v is string => typeof v === 'string')
  if (placeholders.length === 0) return 'na'
  return placeholders.every((p) => p.startsWith('예:')) ? 'pass' : 'fail'
}

function checkFrm03({ els }: Ctx): RuleResult {
  const requiredCount = els.filter((e) => e.attrs.required === true).length
  if (requiredCount === 0) return 'na'
  const hasAsteriskLabel = els.some(
    (e) => (e.tagName === 'label' || e.tagName === 'Label') && (e.attrs.required === true || textOf(e).includes('*')),
  )
  return hasAsteriskLabel ? 'pass' : 'fail'
}

function checkFrm04({ els }: Ctx): RuleResult {
  const invalidEls = els.filter(
    (e) => e.attrs['aria-invalid'] === 'true' || e.attrs['aria-invalid'] === true || (e.tagName === 'Input' && e.attrs.error === true),
  )
  if (invalidEls.length === 0) return 'na'
  return invalidEls.every((e) => {
    const hasDescribedBy = e.attrs['aria-describedby'] !== undefined
    if (e.tagName === 'Input') return hasDescribedBy
    return hasDescribedBy && cls(e).includes('border-line-error')
  })
    ? 'pass'
    : 'fail'
}

function checkFrm05({ els }: Ctx): RuleResult {
  const relevant = els.filter((e) => cls(e).includes('text-fg-error') || cls(e).includes('text-fg-muted'))
  if (relevant.length === 0) return 'na'
  return relevant.every((e) => cls(e).includes('text-sm')) ? 'pass' : 'fail'
}

function checkFrm06({ els }: Ctx): RuleResult {
  const natives = els.filter((e) => ['input', 'textarea', 'select'].includes(e.tagName))
  if (natives.length === 0) return 'na'
  return natives.every((e) => {
    const c = cls(e)
    return c.includes('h-11') && c.includes('rounded-input') && (c.includes('border-line-input') || c.includes('border-line-error'))
  })
    ? 'pass'
    : 'fail'
}

function checkFrm07({ els }: Ctx): RuleResult {
  const targets = els.filter(
    (e) => ['input', 'Input'].includes(e.tagName) && ['email', 'password', 'tel'].includes(e.attrs.type as string),
  )
  if (targets.length === 0) return 'na'
  return targets.every((e) => e.attrs.autoComplete !== undefined) ? 'pass' : 'fail'
}

function checkFrm09({ els }: Ctx): RuleResult {
  const count = els.filter(
    (e) => ['input', 'Input'].includes(e.tagName) && (e.attrs.type === 'checkbox' || e.attrs.type === 'radio'),
  ).length
  if (count < 2) return 'na'
  const hasFieldset = els.some((e) => e.tagName === 'fieldset')
  const hasLegend = els.some((e) => e.tagName === 'legend')
  return hasFieldset && hasLegend ? 'pass' : 'fail'
}

// ---------------------------------------------------------------------------
// CRD (card.md)
// ---------------------------------------------------------------------------

function checkCrd01({ els }: Ctx): RuleResult {
  return els.some((e) => e.tagName === 'Card') ? 'pass' : 'na'
}

function checkCrd02({ els }: Ctx): RuleResult {
  const cards = els.filter((e) => e.tagName === 'Card')
  if (cards.length === 0) return 'na'
  return cards.every((card) => {
    if (/CardHeader|CardContent/.test(card.raw)) return true
    if (/\b(?:p|px|py|pt|pr|pb|pl)-component\b/.test(card.raw)) return true
    return !/\b(?:p|px|py|pt|pr|pb|pl)-(?!component\b)\S+/.test(card.raw)
  })
    ? 'pass'
    : 'fail'
}

function checkCrd03({ els }: Ctx): RuleResult {
  const cards = els.filter((e) => e.tagName === 'Card')
  if (cards.length === 0) return 'na'
  return cards.every((card) => !/(?<!hover:)shadow-\S+/.test(card.raw)) ? 'pass' : 'fail'
}

function checkCrd04({ els }: Ctx): RuleResult {
  const withOnClick = els.filter((e) => e.attrs.onClick !== undefined)
  if (withOnClick.length === 0) return 'na'
  return withOnClick.some((e) => e.tagName === 'div' || e.tagName === 'article') ? 'fail' : 'pass'
}

function checkCrd05({ els }: Ctx): RuleResult {
  const cards = els.filter((e) => e.tagName === 'Card')
  if (cards.length === 0) return 'na'
  if (els.some((e) => e.tagName === 'CardTitle')) return 'pass'
  const headingOk = els.some((e) => ['h2', 'h3'].includes(e.tagName) && cls(e).includes('text-lg') && cls(e).includes('font-bold'))
  return headingOk ? 'pass' : 'na' // 제목 없는 카드도 있을 수 있어 fail 대신 na(단순 휴리스틱)
}

function checkCrd07({ els }: Ctx): RuleResult {
  return els.some((e) => e.tagName === 'Badge') ? 'pass' : 'na'
}

function checkCrd06(ctx: Ctx): RuleResult {
  const hasImg = ctx.els.some((e) => e.tagName === 'img')
  return checkAxeRule('CRD-06', hasImg, ctx)
}

// ---------------------------------------------------------------------------
// NAV (navigation.md)
// ---------------------------------------------------------------------------

function checkNav01({ els }: Ctx): RuleResult {
  const navs = els.filter((e) => e.tagName === 'nav')
  if (navs.length === 0) return 'na'
  if (navs.length === 1) return 'pass'
  return navs.every((n) => n.attrs['aria-label'] !== undefined) ? 'pass' : 'fail'
}

function checkNav02({ els }: Ctx): RuleResult {
  const current = els.filter((e) => e.attrs['aria-current'] === 'page')
  if (current.length === 0) return 'na'
  return current.every((e) => cls(e).includes('text-fg-brand') && cls(e).includes('font-medium')) ? 'pass' : 'fail'
}

function checkNav03({ els }: Ctx): RuleResult {
  const navs = els.filter((e) => e.tagName === 'nav')
  if (navs.length === 0) return 'na'
  return navs.every((n) => /<ul[\s>]|<ol[\s>]/.test(n.raw)) ? 'pass' : 'fail'
}

function checkNav04({ els }: Ctx): RuleResult {
  const navs = els.filter((e) => e.tagName === 'nav')
  if (navs.length === 0) return 'na'
  return navs.every((n) => cls(n).includes('bg-surface') && cls(n).includes('border-b') && cls(n).includes('border-line'))
    ? 'pass'
    : 'fail'
}

function checkNav05({ els }: Ctx): RuleResult {
  const hamburgers = els.filter((e) => (e.tagName === 'button' || e.tagName === 'Button') && e.attrs['aria-expanded'] !== undefined)
  if (hamburgers.length === 0) return 'na'
  return hamburgers.every(
    (e) => e.attrs['aria-label'] !== undefined && e.attrs['aria-expanded'] !== undefined && e.attrs['aria-controls'] !== undefined,
  )
    ? 'pass'
    : 'fail'
}

function checkNav06({ els }: Ctx): RuleResult {
  const navs = els.filter((e) => e.tagName === 'nav')
  const lis = els.filter((e) => e.tagName === 'li')
  if (navs.length === 0 || lis.length === 0) return 'na'
  return navs.some((n) => n.raw.includes('h-11')) ? 'pass' : 'fail'
}

function checkNav07({ els }: Ctx): RuleResult {
  const hasTablist = els.some((e) => e.attrs.role === 'tablist')
  if (!hasTablist) return 'na'
  const hasTab = els.some((e) => e.attrs.role === 'tab')
  const hasTabpanel = els.some((e) => e.attrs.role === 'tabpanel')
  const hasAriaSelected = els.some((e) => e.attrs['aria-selected'] !== undefined)
  return hasTab && hasTabpanel && hasAriaSelected ? 'pass' : 'fail'
}

// ---------------------------------------------------------------------------
// MDL (modal.md)
// ---------------------------------------------------------------------------

function modalMarkerExists(els: JsxEl[]): boolean {
  return els.some((e) => e.attrs.role === 'dialog' || e.attrs.role === 'alertdialog' || e.attrs['aria-modal'] !== undefined)
}

function checkMdl01({ els }: Ctx): RuleResult {
  const candidates = els.filter((e) => e.attrs.role === 'dialog' || e.attrs.role === 'alertdialog' || e.attrs['aria-modal'] !== undefined)
  if (candidates.length === 0) return 'na'
  return candidates.some(
    (e) =>
      (e.attrs.role === 'dialog' || e.attrs.role === 'alertdialog') &&
      (e.attrs['aria-modal'] === 'true' || e.attrs['aria-modal'] === true) &&
      e.attrs['aria-labelledby'] !== undefined,
  )
    ? 'pass'
    : 'fail'
}

function checkMdl02({ code, els }: Ctx): RuleResult {
  if (!modalMarkerExists(els)) return 'na'
  return /aria-label=["']닫기["']/.test(code) ? 'pass' : 'fail'
}

function checkMdl03({ code, els }: Ctx): RuleResult {
  if (!modalMarkerExists(els)) return 'na'
  const hasOverlay = code.includes('bg-overlay')
  const hasContainer = code.includes('bg-surface') && code.includes('rounded-modal') && code.includes('shadow-modal')
  return hasOverlay && hasContainer ? 'pass' : 'fail'
}

function checkMdl04({ code, els }: Ctx): RuleResult {
  if (!modalMarkerExists(els)) return 'na'
  return code.includes('p-component') ? 'pass' : 'fail'
}

function checkMdl05({ els }: Ctx): RuleResult {
  if (!modalMarkerExists(els)) return 'na'
  return els.some((e) => e.tagName === 'h2' && cls(e).includes('text-lg') && cls(e).includes('font-bold')) ? 'pass' : 'fail'
}

function checkMdl06({ els }: Ctx): RuleResult {
  const dangers = els.filter(isDangerButton)
  if (dangers.length === 0) return 'na'
  return dangers.every((e) => textOf(e) !== '확인') ? 'pass' : 'fail'
}

// ---------------------------------------------------------------------------
// A11Y (accessibility.md)
// ---------------------------------------------------------------------------

function checkA11y04({ els }: Ctx): RuleResult {
  const withOutline = els.filter((e) => cls(e).includes('outline-none'))
  if (withOutline.length === 0) return 'na'
  return withOutline.every((e) => cls(e).includes('focus-visible:ring')) ? 'pass' : 'fail'
}

function checkA11y05({ els }: Ctx): RuleResult {
  const withTabIndex = els.filter((e) => e.attrs.tabIndex !== undefined)
  if (withTabIndex.length === 0) return 'na'
  return withTabIndex.every((e) => {
    const v = e.attrs.tabIndex
    if (typeof v !== 'string') return true // 'dynamic'·값 없는 케이스는 판단 보류(통과 취급)
    const n = Number(v)
    return Number.isNaN(n) || n <= 0
  })
    ? 'pass'
    : 'fail'
}

function checkA11y07({ els }: Ctx): RuleResult {
  const svgs = els.filter((e) => e.tagName === 'svg')
  if (svgs.length === 0) return 'na'
  return svgs.every((e) => e.attrs['aria-hidden'] === 'true' || e.attrs['aria-hidden'] === true) ? 'pass' : 'fail'
}

function checkA11y01(ctx: Ctx): RuleResult {
  return checkAxeRule('A11Y-01', true, ctx) // 명도 대비는 텍스트가 있으면 항상 적용 대상
}

function checkA11y02(ctx: Ctx): RuleResult {
  const hasButton = ctx.els.some((e) => e.tagName === 'Button' || e.tagName === 'button')
  return checkAxeRule('A11Y-02', hasButton, ctx)
}

function checkA11y03(ctx: Ctx): RuleResult {
  const hasImg = ctx.els.some((e) => e.tagName === 'img')
  return checkAxeRule('A11Y-03', hasImg, ctx)
}

function checkA11y06(ctx: Ctx): RuleResult {
  const hasHeading = ctx.els.some((e) => /^h[1-6]$/.test(e.tagName))
  return checkAxeRule('A11Y-06', hasHeading, ctx)
}

// ---------------------------------------------------------------------------
// WRT (writing.md)
// ---------------------------------------------------------------------------

const STANDARD_BUTTON_PHRASES = new Set(['확인', '취소', '닫기', '다음', '이전', '완료', '로그인', '로그아웃', '회원가입'])

function buttonTexts(els: JsxEl[]): string[] {
  return els
    .filter((e) => e.tagName === 'Button' || e.tagName === 'button')
    .map(textOf)
    .filter((t) => t.length > 0)
}

function checkWrt01({ els }: Ctx): RuleResult {
  const texts = buttonTexts(els)
  if (texts.length === 0) return 'na'
  return texts.every((t) => t.length <= 10 && !/[.!?,;:]$/.test(t)) ? 'pass' : 'fail'
}

function checkWrt02({ els }: Ctx): RuleResult {
  const texts = buttonTexts(els)
  if (texts.length === 0) return 'na'
  return texts.every((t) => STANDARD_BUTTON_PHRASES.has(t) || /기$/.test(t) || /중$/.test(t)) ? 'pass' : 'fail'
}

function checkWrt03({ els }: Ctx): RuleResult {
  const dangers = els.filter(isDangerButton)
  if (dangers.length === 0) return 'na'
  const forbidden = new Set(['확인', '예', 'OK'])
  return dangers.every((e) => !forbidden.has(textOf(e))) ? 'pass' : 'fail'
}

function checkWrt05({ code }: Ctx): RuleResult {
  return /습니다|십시오/.test(code) ? 'fail' : 'pass'
}

function checkWrt06({ els }: Ctx): RuleResult {
  const messages = els
    .filter((e) => cls(e).includes('text-fg-error'))
    .map(textOf)
    .filter((t) => t.length > 2) // Label의 필수 표시 `*` 한 글자는 제외
  if (messages.length === 0) return 'na'
  return messages.every((t) => /해\s*주세요$/.test(t)) ? 'pass' : 'fail'
}

function checkWrt07({ els }: Ctx): RuleResult {
  const labels = els.filter((e) => e.tagName === 'label' || e.tagName === 'Label')
  if (labels.length === 0) return 'na'
  const forbidden = ['입력하세요', '선택하세요', '눌러주세요', '입력해 주세요', '선택해 주세요']
  return labels.every((e) => !forbidden.some((f) => textOf(e).includes(f))) ? 'pass' : 'fail'
}

function checkTyp03(ctx: Ctx): RuleResult {
  const hasHeading = ctx.els.some((e) => /^h[1-6]$/.test(e.tagName))
  return checkAxeRule('TYP-03', hasHeading, ctx)
}

function checkClr02(ctx: Ctx): RuleResult {
  return checkAxeRule('CLR-02', true, ctx)
}

function checkClr03(ctx: Ctx): RuleResult {
  return checkAxeRule('CLR-03', true, ctx)
}

// ---------------------------------------------------------------------------
// 디스패치 테이블 + 공개 API
// ---------------------------------------------------------------------------

const CHECKERS: Record<string, Checker> = {
  'TKN-01': ({ code }) => failsIfMatches(code, TKN01_PATTERN),
  'TKN-02': ({ code }) => failsIfMatches(code, TKN02_PATTERN),
  'TKN-03': checkTkn03,
  'TKN-04': checkTkn04,
  'TKN-05': ({ els }) => (els.some((e) => e.attrs.style !== undefined) ? 'fail' : 'pass'),
  'CLR-01': ({ code }) => failsIfMatches(code, CLR01_PATTERN),
  'CLR-02': checkClr02,
  'CLR-03': checkClr03,
  'TYP-01': ({ code }) => failsIfMatches(code, TYP01_PATTERN),
  'TYP-03': checkTyp03,
  'BTN-01': checkBtn01,
  'BTN-02': checkBtn02,
  'BTN-03': checkBtn03,
  'BTN-04': checkBtn04,
  'BTN-05': checkBtn05,
  'BTN-06': checkBtn06,
  'BTN-07': checkBtn07,
  'BTN-08': checkBtn08,
  'FRM-01': checkFrm01,
  'FRM-02': checkFrm02,
  'FRM-03': checkFrm03,
  'FRM-04': checkFrm04,
  'FRM-05': checkFrm05,
  'FRM-06': checkFrm06,
  'FRM-07': checkFrm07,
  'FRM-09': checkFrm09,
  'CRD-01': checkCrd01,
  'CRD-02': checkCrd02,
  'CRD-03': checkCrd03,
  'CRD-04': checkCrd04,
  'CRD-05': checkCrd05,
  'CRD-06': checkCrd06,
  'CRD-07': checkCrd07,
  'NAV-01': checkNav01,
  'NAV-02': checkNav02,
  'NAV-03': checkNav03,
  'NAV-04': checkNav04,
  'NAV-05': checkNav05,
  'NAV-06': checkNav06,
  'NAV-07': checkNav07,
  'MDL-01': checkMdl01,
  'MDL-02': checkMdl02,
  'MDL-03': checkMdl03,
  'MDL-04': checkMdl04,
  'MDL-05': checkMdl05,
  'MDL-06': checkMdl06,
  'A11Y-01': checkA11y01,
  'A11Y-02': checkA11y02,
  'A11Y-03': checkA11y03,
  'A11Y-04': checkA11y04,
  'A11Y-05': checkA11y05,
  'A11Y-06': checkA11y06,
  'A11Y-07': checkA11y07,
  'WRT-01': checkWrt01,
  'WRT-02': checkWrt02,
  'WRT-03': checkWrt03,
  'WRT-04': checkFrm02, // form.md/writing.md가 같은 규칙을 중복 정의 — 로직도 동일 재사용
  'WRT-05': checkWrt05,
  'WRT-06': checkWrt06,
  'WRT-07': checkWrt07,
}

// sample-guide/README.md의 규칙 표와 이 파일이 어긋나지 않는지 테스트에서 확인할 때
// 쓴다(eval/rules.test.ts) — README에서 "자동"으로 분류된 규칙 id와 이 목록이 항상
// 정확히 일치해야 한다. 규칙을 추가·삭제·재분류했으면 CHECKERS도 같이 고칠 것.
export const SUPPORTED_RULE_IDS: string[] = Object.keys(CHECKERS)

function runChecker(ruleId: string, ctx: Ctx): RuleResult {
  const checker = CHECKERS[ruleId]
  return checker ? checker(ctx) : 'na' // 미지원 id(수동 규칙 포함)는 na로 안전하게 처리
}

export function checkRule(ruleId: string, ctx: RuleCheckContext): RuleResult {
  const els = collectJsxElements(ctx.code)
  return runChecker(ruleId, { code: ctx.code, els, axeIds: ctx.axeViolationRuleIds })
}

export function checkRules(ruleIds: string[], ctx: RuleCheckContext): Record<string, RuleResult> {
  const els = collectJsxElements(ctx.code)
  const out: Record<string, RuleResult> = {}
  for (const id of ruleIds) out[id] = runChecker(id, { code: ctx.code, els, axeIds: ctx.axeViolationRuleIds })
  return out
}

export function computeCompliance(results: Record<string, RuleResult>): {
  pass: number
  fail: number
  na: number
  rate: number | null
} {
  let pass = 0
  let fail = 0
  let na = 0
  for (const r of Object.values(results)) {
    if (r === 'pass') pass++
    else if (r === 'fail') fail++
    else na++
  }
  const denom = pass + fail
  return { pass, fail, na, rate: denom === 0 ? null : pass / denom }
}
