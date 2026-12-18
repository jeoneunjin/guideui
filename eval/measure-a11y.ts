/**
 * eval/results/raw/의 가장 최근 결과(#63)를 실제 브라우저(Playwright)에 렌더해서
 * axe-core로 진짜 접근성 위반을 측정하고, /api/fix로 고친 뒤 재측정해 전후를 비교한다.
 * 서버가 미리 떠 있어야 한다(Sandpack 렌더·/api/fix 호출 둘 다 필요):
 *
 *   npm run build && npm start   (다른 터미널)
 *   npm run eval:axe
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser, type Page } from '@playwright/test'
import { a11yMessageSchema, type A11yCheckResult } from '../features/workspace/a11y-message'
import { calculateA11yScore } from '../features/workspace/a11y-score'
import { checkRules, computeCompliance, type RuleResult } from './rules'
import type { RunRecord } from './run-eval'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RESULTS_DIR = path.join(ROOT, 'eval', 'results', 'raw')
const BASE_URL = process.env.EVAL_BASE_URL ?? 'http://localhost:3000'
const MEASURE_TIMEOUT_MS = 30_000

export interface A11yMeasurement {
  violations: A11yCheckResult[]
  incomplete: A11yCheckResult[]
  score: number
  error?: string
}

export interface FixComparison {
  before: A11yMeasurement
  after: A11yMeasurement | null // 애초에 위반 0건이면 고칠 게 없어서 null
  fixedCode: string | null
  resolvedRuleIds: string[]
}

type TurnLike = Pick<RunRecord, 'code' | 'ruleResults'>
type EnrichedTurn<T> = T & { a11y: FixComparison; ruleResults: Record<string, RuleResult>; compliance: ReturnType<typeof computeCompliance> }
export type EnrichedRecord = EnrichedTurn<Omit<RunRecord, 'followUp'>> & {
  followUp?: EnrichedTurn<NonNullable<RunRecord['followUp']>>
}

// 샌드박스(Sandpack)가 iframe 안에서 axe-core를 직접 실행하고 window.top.postMessage로
// 결과를 올려보내는 기존 메커니즘(sandbox-files.ts의 /App.tsx, #52/#53)을 그대로
// 재사용한다 — @axe-core/playwright의 AxeBuilder는 cross-origin iframe 안까지 못
// 들어가서 못 쓴다(e2e/a11y.spec.ts는 서비스 자체 화면에만 그대로 씀).
export async function measureA11y(page: Page, code: string): Promise<A11yMeasurement> {
  await page.addInitScript((injectedCode) => {
    window.__evalCode = injectedCode
    ;(window as unknown as { __a11yMessage?: unknown }).__a11yMessage = undefined
    window.addEventListener('message', (event) => {
      const type = (event.data as { type?: unknown } | null)?.type
      if (type === 'a11y-result' || type === 'a11y-error') {
        ;(window as unknown as { __a11yMessage?: unknown }).__a11yMessage = event.data
      }
    })
  }, code)

  try {
    await page.goto(`${BASE_URL}/eval/render`)
    await page.waitForFunction(() => (window as unknown as { __a11yMessage?: unknown }).__a11yMessage !== undefined, {
      timeout: MEASURE_TIMEOUT_MS,
    })
    const raw = await page.evaluate(() => (window as unknown as { __a11yMessage?: unknown }).__a11yMessage)
    const parsed = a11yMessageSchema.safeParse(raw)
    if (!parsed.success) return { violations: [], incomplete: [], score: 0, error: '잘못된 형식의 a11y 메시지' }
    if (parsed.data.type === 'a11y-error') return { violations: [], incomplete: [], score: 0, error: parsed.data.message }
    return {
      violations: parsed.data.violations,
      incomplete: parsed.data.incomplete,
      score: calculateA11yScore(parsed.data.violations),
    }
  } catch (error) {
    return { violations: [], incomplete: [], score: 0, error: error instanceof Error ? error.message : String(error) }
  }
}

async function fetchFix(code: string, violations: A11yCheckResult[]): Promise<string | null> {
  try {
    const res = await fetch(`${BASE_URL}/api/fix`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, violations }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { code?: string }
    return data.code ?? null
  } catch {
    return null
  }
}

async function measureAndCompare(page: Page, code: string): Promise<FixComparison> {
  const before = await measureA11y(page, code)
  if (before.error || before.violations.length === 0) {
    return { before, after: null, fixedCode: null, resolvedRuleIds: [] }
  }

  const fixedCode = await fetchFix(code, before.violations)
  if (!fixedCode) return { before, after: null, fixedCode: null, resolvedRuleIds: [] }

  const after = await measureA11y(page, fixedCode)
  const afterIds = new Set(after.violations.map((v) => v.id))
  const resolvedRuleIds = [...new Set(before.violations.map((v) => v.id))].filter((id) => !afterIds.has(id))
  return { before, after, fixedCode, resolvedRuleIds }
}

// #63이 이미 확정해둔 ruleId 집합(ruleResults의 키)을 그대로 재사용해서 prompts.json을
// 다시 안 읽어도 되게 한다 — 이제 axe 위반 데이터가 생겼으니 axe 의존 규칙(#62에서
// na로 비어있던 것들)을 실제로 채점한다.
function rescoreTurn<T extends TurnLike>(turn: T, a11y: FixComparison): EnrichedTurn<T> {
  const ruleIds = Object.keys(turn.ruleResults)
  const axeViolationRuleIds = new Set(a11y.before.violations.map((v) => v.id))
  const ruleResults = checkRules(ruleIds, { code: turn.code, axeViolationRuleIds })
  return { ...turn, a11y, ruleResults, compliance: computeCompliance(ruleResults) }
}

export async function enrichRecord(browser: Browser, record: RunRecord): Promise<EnrichedRecord> {
  const page = await browser.newPage()
  try {
    const { followUp, ...base } = record
    const a11y = await measureAndCompare(page, base.code)
    const enriched = rescoreTurn(base, a11y)

    if (followUp) {
      const followUpA11y = await measureAndCompare(page, followUp.code)
      return { ...enriched, followUp: rescoreTurn(followUp, followUpA11y) }
    }
    return enriched
  } finally {
    await page.close()
  }
}

async function findLatestRawFile(): Promise<string> {
  const files = (await readdir(RESULTS_DIR)).filter((f) => f.endsWith('.json') && !f.endsWith('.axe.json')).sort()
  const latest = files.at(-1)
  if (!latest) throw new Error(`${path.relative(ROOT, RESULTS_DIR)}에 결과 파일이 없어요 — 먼저 npm run eval:run을 돌리세요.`)
  return path.join(RESULTS_DIR, latest)
}

async function main() {
  const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : await findLatestRawFile()
  const records = JSON.parse(await readFile(inputPath, 'utf8')) as RunRecord[]

  console.log(`입력: ${path.relative(ROOT, inputPath)} (${records.length}개 레코드)`)
  console.log(`서버: ${BASE_URL} (npm run build && npm start로 미리 띄워뒀어야 함)`)

  const browser = await chromium.launch()
  const enriched: EnrichedRecord[] = []
  try {
    for (let i = 0; i < records.length; i++) {
      const record = records[i]
      console.log(`[${i + 1}/${records.length}] ${record.promptId} ${record.guideMode}#${record.repeat}`)
      try {
        enriched.push(await enrichRecord(browser, record))
      } catch (error) {
        console.error(`  실패: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  } finally {
    await browser.close()
  }

  const outputPath = inputPath.replace(/\.json$/, '.axe.json')
  await writeFile(outputPath, JSON.stringify(enriched, null, 2), 'utf8')
  console.log(`\n완료 — ${enriched.length}/${records.length}개 레코드 저장: ${path.relative(ROOT, outputPath)}`)
}

const isMainModule = import.meta.url === `file://${process.argv[1]}`
if (isMainModule) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
