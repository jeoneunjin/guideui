/**
 * eval/prompts.json의 프롬프트를 가이드 주입 off/on × N회 반복으로 돌려
 * eval/rules.ts로 채점하고, 원시 결과를 eval/results/raw/에 저장한다.
 *
 * LLM_PROVIDER=gemini npm run eval:run
 * LLM_PROVIDER=gemini npm run eval:run -- --split=holdout --modes=on
 * LLM_PROVIDER=gemini npm run eval:run -- --modes=on --matchCounts=3,5
 *
 * --split=tuning|holdout (기본 tuning), --modes=off,on(기본) 또는 off|on 단독,
 * --repeats=N(기본 3), --matchCounts=3,5(기본 lib/rag/search.ts의
 * GUIDELINE_INJECTION_MATCH_COUNT 하나 — 여러 개를 주면 같은 repeat 안에서 번갈아
 * 호출해 시간대별 API 지연 변동과 top-k 효과를 분리해서 비교할 수 있다).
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
import {
  targetRuleIds,
  filterPromptsBySplit,
  parseCliArgs,
  type GuideMode,
  type PromptEntry,
  type RunEvalOptions,
} from './eval-utils'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RESULTS_DIR = path.join(ROOT, 'eval', 'results', 'raw')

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
  // mode==='on'일 때만 의미 있음 — 어떤 top-k로 가이드를 검색했는지(#66, matchCounts
  // 옵션으로 여러 값을 비교할 때 구분용).
  guideMatchCount?: number
}

// 지정한 split(기본 tuning)의 프롬프트 전부 × modes(기본 off/on) × repeats(기본 3회)
// (+followUp 2턴) 매트릭스를 돌려 원시 결과를 반환한다. 파일 저장은 안 함(CLI의
// main()이 담당) — #65/#66이 이 함수를 그대로 import해서 재사용할 수 있게 "실행"과
// "저장"을 분리. holdout 측정(#66)은 튜닝 목적이 아니라 "튜닝된 시스템이 처음 보는
// 프롬프트에도 통하는가"를 보는 거라 보통 modes:['on']만으로 돌린다.
export async function runEval(options: RunEvalOptions = {}): Promise<RunRecord[]> {
  const split = options.split ?? 'tuning'
  const modes = options.modes ?? ['off', 'on']
  const REPEATS = options.repeats ?? 3
  const { streamText } = await import('ai')
  const { getGenerationModel } = await import('../lib/llm')
  const { buildGenerateSystemPrompt } = await import('../lib/generate-prompt')
  const { extractCode } = await import('../lib/code/extract-code')
  const { validateImports } = await import('../lib/code/validate-imports')
  const { ALLOWED_IMPORT_SOURCES } = await import('../lib/code/allowed-imports')
  const { createSupabaseAdminClient } = await import('../lib/supabase/admin')
  const { findDemoGuideSetId } = await import('../lib/rag/demo-guide-set')
  const { searchGuideChunks, GUIDELINE_INJECTION_MATCH_THRESHOLD, GUIDELINE_INJECTION_MATCH_COUNT } = await import(
    '../lib/rag/search'
  )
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

  async function fetchGuidelines(query: string, matchCount: number): Promise<GuideSearchResult[]> {
    try {
      const supabase = createSupabaseAdminClient()
      if (!supabase) return []
      const guideSetId = await findDemoGuideSetId(supabase)
      if (!guideSetId) return []
      return await searchGuideChunks(supabase, guideSetId, query, matchCount, GUIDELINE_INJECTION_MATCH_THRESHOLD)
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
  const prompts = filterPromptsBySplit(data.prompts, split)

  // on 모드에서 쓸 top-k 후보들 — 여러 개면 같은 repeat 안에서 번갈아 호출해서, 외부
  // LLM API의 시간대별 지연 변동이 두 값 사이의 비교를 왜곡하지 않게 한다(#66 — 베이스
  //라인과 top-k=3 재측정을 서로 다른 시간대에 따로 돌렸다가 "줄였더니 오히려 느려짐"
  // 처럼 보이는 결과를 겪고 나서 추가함 — 실제로는 시간대별 API 혼잡도 차이였을
  // 가능성이 큼, 조건을 interleave해야 공정한 비교가 됨).
  const matchCounts = options.matchCounts ?? [GUIDELINE_INJECTION_MATCH_COUNT]
  const total = prompts.length * REPEATS * modes.reduce((sum, mode) => sum + (mode === 'on' ? matchCounts.length : 1), 0)
  let done = 0
  const records: RunRecord[] = []

  for (const prompt of prompts) {
    for (const mode of modes) {
      const matchCountsForMode = mode === 'on' ? matchCounts : [undefined]

      // (prompt, mode, matchCount) 조합당 한 번만 검색해서 반복에 재사용한다(API 호출
      // 절약). 검색에 걸린 시간(ragSearchMs)은 재사용 대상인 결과와 별개로 매 repeat
      // 레코드에 그대로 기록한다 — 실제 사용자는 매번 이만큼 기다리는 게 맞기 때문.
      const guidelineCache = new Map<number | undefined, { guidelines: GuideSearchResult[]; ragSearchMs: number }>()
      const followUpGuidelineCache = new Map<number | undefined, { guidelines: GuideSearchResult[]; ragSearchMs: number }>()
      for (const mc of matchCountsForMode) {
        if (mode !== 'on' || mc === undefined) {
          guidelineCache.set(mc, { guidelines: [], ragSearchMs: 0 })
          followUpGuidelineCache.set(mc, { guidelines: [], ragSearchMs: 0 })
          continue
        }
        const { result: guidelines, ms: ragSearchMs } = await timed(() => fetchGuidelines(prompt.prompt, mc))
        guidelineCache.set(mc, { guidelines, ragSearchMs })
        if (prompt.followUp) {
          const { result: followUpGuidelines, ms: followUpRagSearchMs } = await timed(() =>
            fetchGuidelines(prompt.followUp!.prompt, mc),
          )
          followUpGuidelineCache.set(mc, { guidelines: followUpGuidelines, ragSearchMs: followUpRagSearchMs })
        } else {
          followUpGuidelineCache.set(mc, { guidelines: [], ragSearchMs: 0 })
        }
      }

      for (let repeat = 1; repeat <= REPEATS; repeat++) {
        // matchCount가 여러 개면 같은 repeat 안에서 번갈아 호출한다 — 조건 A/B가 시간상
        // 바로 붙어 있어야 공정한 비교가 된다.
        for (const mc of matchCountsForMode) {
          done++
          const label = mc !== undefined ? `${mode}(k=${mc})` : mode
          console.log(`[${done}/${total}] ${prompt.id} ${label}#${repeat}`)

          try {
            const { guidelines, ragSearchMs } = guidelineCache.get(mc)!
            const system = buildGenerateSystemPrompt({ guidelines })
            const turn = await runTurn(system, prompt.prompt, targetRuleIds(globalRuleIds, prompt.ruleIds), ragSearchMs)

            const record: RunRecord = {
              promptId: prompt.id,
              group: prompt.group,
              guideMode: mode,
              repeat,
              guideMatchCount: mc,
              ...turn,
            }

            if (prompt.followUp) {
              const { guidelines: followUpGuidelines, ragSearchMs: followUpRagSearchMs } = followUpGuidelineCache.get(mc)!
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
  }

  console.log(`\n완료 — ${records.length}/${total}개 레코드 생성`)
  return records
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2))
  const records = await runEval(options)
  await mkdir(RESULTS_DIR, { recursive: true })
  const splitSuffix = options.split === 'holdout' ? '-holdout' : ''
  const filename = `${new Date().toISOString().replace(/[:.]/g, '-')}${splitSuffix}.json`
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
