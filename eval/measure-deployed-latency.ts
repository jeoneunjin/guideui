/**
 * STAGE 10 — Vercel에 실제 키를 등록한 뒤, 로컬과 배포 환경의 생성 TTFT·전체 응답
 * 시간이 얼마나 다른지(콜드 스타트·네트워크 경로 차이) 작은 규모로 재확인한다.
 *
 * eval/run-eval.ts는 Gemini를 코드 안에서 직접 호출해서 배포 주소를 안 거치므로
 * 이 비교엔 못 쓴다 — 이 스크립트는 실제 사용자처럼 /api/chat에 HTTP로 요청을 보내고
 * 스트림의 첫 바이트가 올 때까지(ttft)·스트림이 끝날 때까지(total) 걸린 시간을 잰다.
 * 같은 스크립트를 EVAL_BASE_URL만 바꿔서 로컬·배포 양쪽에 돌리면 측정 방식이
 * 동일해서 비교가 의미 있어진다. holdout 5개만 써서 API 호출을 최소화한다.
 *
 *   npm run build && npm start                       (로컬 기준, 다른 터미널)
 *   LLM_PROVIDER=gemini npx tsx eval/measure-deployed-latency.ts
 *   EVAL_BASE_URL=https://guideui.vercel.app npx tsx eval/measure-deployed-latency.ts
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { filterPromptsBySplit, type PromptEntry } from './eval-utils'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE_URL = process.env.EVAL_BASE_URL ?? 'http://localhost:3000'

async function timedChatRequest(prompt: string): Promise<{ ttftMs: number; totalMs: number }> {
  const startedAt = Date.now()
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: prompt }] }),
  })
  if (!res.ok || !res.body) throw new Error(`요청 실패: ${res.status} ${await res.text().catch(() => '')}`)

  const reader = res.body.getReader()
  let ttftMs: number | null = null
  while (true) {
    const { done } = await reader.read()
    if (ttftMs === null) ttftMs = Date.now() - startedAt
    if (done) break
  }
  return { ttftMs: ttftMs ?? Date.now() - startedAt, totalMs: Date.now() - startedAt }
}

async function main() {
  const raw = JSON.parse(await readFile(path.join(ROOT, 'eval', 'prompts.json'), 'utf8')) as { prompts: PromptEntry[] }
  const holdout = filterPromptsBySplit(raw.prompts, 'holdout')

  console.log(`서버: ${BASE_URL} (holdout ${holdout.length}개)`)
  const results: { id: string; ttftMs: number; totalMs: number }[] = []
  for (const p of holdout) {
    try {
      const { ttftMs, totalMs } = await timedChatRequest(p.prompt)
      console.log(`${p.id}: ttft=${ttftMs}ms total=${totalMs}ms`)
      results.push({ id: p.id, ttftMs, totalMs })
    } catch (error) {
      console.error(`${p.id}: 실패 — ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  if (results.length === 0) return
  const avg = (key: 'ttftMs' | 'totalMs') => Math.round(results.reduce((sum, r) => sum + r[key], 0) / results.length)
  console.log(`\n평균(n=${results.length}) ttft=${avg('ttftMs')}ms total=${avg('totalMs')}ms`)
}

const isMainModule = import.meta.url === `file://${process.argv[1]}`
if (isMainModule) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
