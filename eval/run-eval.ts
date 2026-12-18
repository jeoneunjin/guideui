/**
 * eval/prompts.json의 tuning 20개 프롬프트를 가이드 주입 off/on × 3회 반복으로 돌려
 * eval/rules.ts로 채점하고, 원시 결과를 eval/results/raw/에 저장한다.
 *
 * LLM_PROVIDER=gemini npm run eval:run
 */
try {
  process.loadEnvFile('.env.local')
} catch {
  // .env.local이 없으면(CI 등) 이미 설정된 process.env를 그대로 쓴다.
}

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { GuideSearchResult } from '../lib/rag/search'
import type { RuleResult } from './rules'
import { targetRuleIds } from './eval-utils'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RESULTS_DIR = path.join(ROOT, 'eval', 'results', 'raw')

type GuideMode = 'off' | 'on'

interface PromptFollowUp {
  prompt: string
  requirements: string[]
  ruleIds: string[]
}

interface PromptEntry {
  id: string
  group: string
  split: 'tuning' | 'holdout'
  prompt: string
  ruleIds: string[]
  followUp?: PromptFollowUp
}

interface TurnResult {
  code: string
  validationSucceeded: boolean
  validationReason?: 'parse-error' | 'disallowed-import'
  ruleResults: Record<string, RuleResult>
  compliance: { pass: number; fail: number; na: number; rate: number | null }
  // 생성 호출(streamText) 자체만 잰 시간 — 가이드 검색(ragSearchMs)은 별도로 분리해서
  // 기록한다. 검색을 (prompt, guideMode)당 1회만 하고 3회 반복에 재사용하다 보니 생성
  // 호출 "시작 전"에 검색이 끝나 있어서, 이 값만으론 실제 사용자가 체감하는 전체
  // 지연시간(검색+생성)을 못 보여준다 — #65가 ragSearchMs를 더해 체감 지연을 따로 낸다.
  ttftMs: number
  totalMs: number
  tokens: number
  ragSearchMs: number
}

export interface RunRecord extends TurnResult {
  promptId: string
  group: string
  guideMode: GuideMode
  repeat: number
  followUp?: TurnResult
}

// tuning 20개 × (off/on) × 3회(+followUp 2턴) 전체 매트릭스를 돌려 원시 결과를 반환한다.
// 파일 저장은 안 함(CLI의 main()이 담당) — #65/#66이 이 함수를 그대로 import해서
// 재사용할 수 있게 "실행"과 "저장"을 분리.
export async function runEval(): Promise<RunRecord[]> {
  const { streamText } = await import('ai')
  const { getGenerationModel } = await import('../lib/llm')
  const { buildGenerateSystemPrompt } = await import('../lib/generate-prompt')
  const { extractCode } = await import('../lib/code/extract-code')
  const { validateImports } = await import('../lib/code/validate-imports')
  const { ALLOWED_IMPORT_SOURCES } = await import('../lib/code/allowed-imports')
  const { createSupabaseAdminClient } = await import('../lib/supabase/admin')
  const { findDemoGuideSetId } = await import('../lib/rag/demo-guide-set')
  const { searchGuideChunks, GUIDELINE_INJECTION_MATCH_THRESHOLD } = await import('../lib/rag/search')
  const { checkRules, computeCompliance } = await import('./rules')
  const { env } = await import('../lib/env')

  if (env.LLM_PROVIDER === 'mock') {
    console.warn('LLM_PROVIDER=mock이라 항상 같은 고정 응답이 나와요. 실제 준수율 비교를 보려면 LLM_PROVIDER=gemini로 돌리세요.')
  }

  async function timed<T>(fn: () => Promise<T>): Promise<{ result: T; ms: number }> {
    const start = Date.now()
    const result = await fn()
    return { result, ms: Date.now() - start }
  }

  async function fetchGuidelines(query: string): Promise<GuideSearchResult[]> {
    try {
      const supabase = createSupabaseAdminClient()
      if (!supabase) return []
      const guideSetId = await findDemoGuideSetId(supabase)
      if (!guideSetId) return []
      return await searchGuideChunks(supabase, guideSetId, query, 5, GUIDELINE_INJECTION_MATCH_THRESHOLD)
    } catch (error) {
      console.error('가이드 검색 실패:', error)
      return []
    }
  }

  async function callModel(system: string, messages: { role: 'user' | 'assistant'; content: string }[]) {
    const result = streamText({ model: getGenerationModel(), system, messages })
    const startedAt = Date.now()
    let ttftMs = 0
    let text = ''
    for await (const delta of result.textStream) {
      if (text === '') ttftMs = Date.now() - startedAt
      text += delta
    }
    const usage = await result.usage
    const tokens = (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)
    return { text, ttftMs, tokens }
  }

  async function generateWithRetry(
    system: string,
    userMessage: string,
  ): Promise<Omit<TurnResult, 'ruleResults' | 'compliance' | 'ragSearchMs'>> {
    const overallStart = Date.now()
    let { text, ttftMs, tokens } = await callModel(system, [{ role: 'user', content: userMessage }])

    let result = validateImports(extractCode(text))
    if (!result.valid) {
      const feedback =
        result.reason === 'disallowed-import'
          ? `방금 생성한 코드가 허용되지 않은 import를 사용했어요: ${result.disallowed.join(', ')}. ${ALLOWED_IMPORT_SOURCES.join(', ')} 중에서만 import해서 다시 생성해 주세요.`
          : '방금 생성한 코드에 문법 오류가 있어요. 다시 생성해 주세요.'
      const retry = await callModel(system, [
        { role: 'user', content: userMessage },
        { role: 'assistant', content: text },
        { role: 'user', content: feedback },
      ])
      text = retry.text
      tokens += retry.tokens
      result = validateImports(extractCode(text))
    }

    return {
      code: extractCode(text),
      validationSucceeded: result.valid,
      validationReason: result.valid ? undefined : result.reason,
      ttftMs,
      totalMs: Date.now() - overallStart,
      tokens,
    }
  }

  async function runTurn(system: string, userMessage: string, ruleIds: string[], ragSearchMs: number): Promise<TurnResult> {
    const turn = await generateWithRetry(system, userMessage)
    const ruleResults = checkRules(ruleIds, { code: turn.code })
    return { ...turn, ruleResults, compliance: computeCompliance(ruleResults), ragSearchMs }
  }

  const raw = await readFile(path.join(ROOT, 'eval', 'prompts.json'), 'utf8')
  const data = JSON.parse(raw) as { scoring: { globalRuleIds: string[] }; prompts: PromptEntry[] }
  const globalRuleIds = data.scoring.globalRuleIds
  const tuningPrompts = data.prompts.filter((p) => p.split === 'tuning')
  const modes: GuideMode[] = ['off', 'on']
  const REPEATS = 3

  const total = tuningPrompts.length * modes.length * REPEATS
  let done = 0
  const records: RunRecord[] = []

  for (const prompt of tuningPrompts) {
    for (const mode of modes) {
      // 같은 질의 텍스트는 임베딩이 결정적이라 매 repeat마다 다시 검색할 이유가 없다 —
      // (prompt, mode) 조합당 한 번만 검색해서 3회 반복에 재사용한다(API 호출 절약).
      // 검색에 걸린 시간(ragSearchMs)은 재사용 대상인 결과와 별개로 매 repeat 레코드에
      // 그대로 기록한다 — 실제 사용자는 매번 이만큼 기다리는 게 맞기 때문.
      const { result: guidelines, ms: ragSearchMs } =
        mode === 'on' ? await timed(() => fetchGuidelines(prompt.prompt)) : { result: [], ms: 0 }
      const { result: followUpGuidelines, ms: followUpRagSearchMs } =
        prompt.followUp && mode === 'on' ? await timed(() => fetchGuidelines(prompt.followUp!.prompt)) : { result: [], ms: 0 }

      for (let repeat = 1; repeat <= REPEATS; repeat++) {
        done++
        console.log(`[${done}/${total}] ${prompt.id} ${mode}#${repeat}`)

        try {
          const system = buildGenerateSystemPrompt({ guidelines })
          const turn = await runTurn(system, prompt.prompt, targetRuleIds(globalRuleIds, prompt.ruleIds), ragSearchMs)

          const record: RunRecord = {
            promptId: prompt.id,
            group: prompt.group,
            guideMode: mode,
            repeat,
            ...turn,
          }

          if (prompt.followUp) {
            const followUpSystem = buildGenerateSystemPrompt({ currentCode: turn.code, guidelines: followUpGuidelines })
            record.followUp = await runTurn(
              followUpSystem,
              prompt.followUp.prompt,
              targetRuleIds(globalRuleIds, prompt.ruleIds, prompt.followUp.ruleIds),
              followUpRagSearchMs,
            )
          }

          records.push(record)
        } catch (error) {
          console.error(`  실패: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
  }

  console.log(`\n완료 — ${records.length}/${total}개 레코드 생성`)
  return records
}

async function main() {
  const records = await runEval()
  await mkdir(RESULTS_DIR, { recursive: true })
  const filename = `${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  const outPath = path.join(RESULTS_DIR, filename)
  await writeFile(outPath, JSON.stringify(records, null, 2), 'utf8')
  console.log(`저장: ${path.relative(ROOT, outPath)}`)
}

// tsx eval/run-eval.ts로 직접 실행했을 때만 돈다 — runEval/targetRuleIds를 다른 모듈이
// import만 할 때는(예: 테스트, #65/#66) 전체 매트릭스가 돌지 않아야 한다.
const isMainModule = import.meta.url === `file://${process.argv[1]}`
if (isMainModule) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
