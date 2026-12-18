/**
 * eval/results/raw/의 가장 최근 axe 보강 결과(#64 출력, *.axe.json)를 읽어 집계하고
 * eval/results/에 마크다운 리포트로 저장한다.
 *
 *   npm run eval:report
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { aggregateReport } from './report-data'
import { formatReportMarkdown } from './report-markdown'
import type { EnrichedRecord } from './measure-a11y'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAW_DIR = path.join(ROOT, 'eval', 'results', 'raw')
const RESULTS_DIR = path.join(ROOT, 'eval', 'results')

async function findLatestAxeFile(): Promise<string> {
  const files = (await readdir(RAW_DIR)).filter((f) => f.endsWith('.axe.json')).sort()
  const latest = files.at(-1)
  if (!latest) throw new Error(`${path.relative(ROOT, RAW_DIR)}에 .axe.json 결과가 없어요 — 먼저 npm run eval:axe를 돌리세요.`)
  return path.join(RAW_DIR, latest)
}

export async function generateReport(inputPath?: string): Promise<{ markdown: string; outPath: string }> {
  const resolvedInput = inputPath ?? (await findLatestAxeFile())
  const records = JSON.parse(await readFile(resolvedInput, 'utf8')) as EnrichedRecord[]

  const data = aggregateReport(records)
  const markdown = formatReportMarkdown(data, {
    generatedAt: new Date().toISOString(),
    sourceFile: path.relative(ROOT, resolvedInput),
  })

  const basename = path.basename(resolvedInput).replace(/\.axe\.json$/, '')
  const outPath = path.join(RESULTS_DIR, `${basename}.md`)
  await mkdir(RESULTS_DIR, { recursive: true })
  await writeFile(outPath, markdown, 'utf8')

  return { markdown, outPath }
}

async function main() {
  const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : undefined
  const { outPath } = await generateReport(inputPath)
  console.log(`리포트 저장: ${path.relative(ROOT, outPath)}`)
}

const isMainModule = import.meta.url === `file://${process.argv[1]}`
if (isMainModule) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
