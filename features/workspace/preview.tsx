'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { SandpackProvider, SandpackPreview, useSandpack } from '@codesandbox/sandpack-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buildSandboxFiles, buildSandboxOptions, hashCode } from './sandbox-files'
import { useWorkspaceStore } from './workspace-store'
import { calculateA11yScore, getA11yImpactLabel, sortByA11ySeverity } from './a11y-score'
import { extractLineFromA11yResult } from './inject-data-loc'
import { useEnsureSession } from './use-ensure-session'
import { useSaveVersion } from './use-session-mutations'
import { versionListQueryKey } from './use-version-list'
import type { A11yCheckResult } from './a11y-message'
import { REQUEST_TIMEOUT_MS } from '@/lib/request-timeout'

// 수동 편집으로 SandpackProvider를 리마운트하기까지 기다리는 시간. editor.tsx의 300ms
// 반영 디바운스보다 더 길게 잡아서, 타이핑 중 짧은 멈춤마다 매번 리마운트되는 걸 줄인다.
const REMOUNT_DEBOUNCE_MS = 1200

// 같은 위반 세트를 AI가 반복해도 못 고치는 경우(레이아웃 구조 변경이 필요하거나 디자인
// 의도가 모호한 위반 등), 사용자가 "수정하기"를 무한히 눌러보게 두지 않고 일정 횟수
// 뒤엔 직접 확인하도록 안내한다.
const MAX_FIX_ATTEMPTS = 2

function PreviewContent({ onRetry }: { onRetry: () => void }) {
  const { sandpack } = useSandpack()
  const error = sandpack.error

  if (error) {
    const isCompileError = error.title === 'SyntaxError' || error.message.includes('SyntaxError')
    return (
      <div role="alert" className="flex h-full flex-col gap-2 overflow-y-auto border border-line bg-surface p-3 text-sm">
        <span className="w-fit rounded-full border border-line px-2 py-1 text-xs text-danger-700">
          {isCompileError ? '컴파일 에러' : '런타임 에러'}
        </span>
        <p className="text-danger-700">{error.message}</p>
        {error.path && (
          <p className="text-fg-secondary">
            {error.path}
            {error.line ? `:${error.line}` : ''}
          </p>
        )}
        {/* useSandpackShell().restart()는 Node 프로세스 재시작용 API라 이 정적 번들러
            템플릿에서는 에러 상태를 못 풀어주는 경우가 있다(한 번 파싱 에러가 난 모듈을
            Fast-Refresh로 복구 못 하는 Sandpack 내부 동작). 부모의 key 리마운트를 그대로
            재사용해서 확실하게 복구한다. */}
        <Button variant="secondary" size="sm" className="mt-2 w-fit" onClick={onRetry}>
          다시 시도하기
        </Button>
      </div>
    )
  }

  return <SandpackPreview showOpenInCodeSandbox={false} showSandpackErrorOverlay={false} style={{ height: '100%' }} />
}

function A11yResultCard({
  result,
  badgeTone,
  badgeLabel,
  onJumpToLine,
  selectable,
}: {
  result: A11yCheckResult
  badgeTone: 'danger' | 'warning'
  badgeLabel: string
  onJumpToLine: (line: number) => void
  selectable?: { checked: boolean; onToggle: () => void }
}) {
  const line = extractLineFromA11yResult(result)
  return (
    <div className="border border-line bg-surface p-3 text-sm">
      {selectable && (
        <input
          type="checkbox"
          className="mr-2 align-middle"
          checked={selectable.checked}
          onChange={selectable.onToggle}
          aria-label={`${badgeLabel} — ${result.help} 수정 대상에 포함`}
        />
      )}
      <span
        className={cn(
          'mr-2 rounded-full border border-line px-2 py-1 text-xs',
          badgeTone === 'danger' ? 'text-danger-700' : 'text-warning-700',
        )}
      >
        {badgeLabel}
      </span>
      {result.help}
      {line !== null && (
        <button type="button" className="ml-2 text-fg-brand underline" onClick={() => onJumpToLine(line)}>
          {line}번째 줄 보기
        </button>
      )}
    </div>
  )
}

type FixComparison = {
  scoreBefore: number
  scoreAfter: number
  violationsBefore: number
  violationsAfter: number
  resolvedRuleIds: string[]
}

function FixComparisonCard({ comparison }: { comparison: FixComparison }) {
  return (
    <div className="border border-line bg-surface p-3 text-sm">
      {comparison.scoreBefore}점 → {comparison.scoreAfter}점 · 위반 {comparison.violationsBefore}건 →{' '}
      {comparison.violationsAfter}건
      {comparison.resolvedRuleIds.length > 0 && <> · 해결: {comparison.resolvedRuleIds.join(', ')}</>}
    </div>
  )
}

export function Preview({ streaming }: { streaming: boolean }) {
  const code = useWorkspaceStore((s) => s.previewCode)
  const a11yViolations = useWorkspaceStore((s) => s.a11yViolations)
  const a11yIncomplete = useWorkspaceStore((s) => s.a11yIncomplete)
  const a11yError = useWorkspaceStore((s) => s.a11yError)
  const resetA11yResult = useWorkspaceStore((s) => s.resetA11yResult)
  const requestLineJump = useWorkspaceStore((s) => s.requestLineJump)
  const setCode = useWorkspaceStore((s) => s.setCode)
  const incrementVersion = useWorkspaceStore((s) => s.incrementVersion)
  const sessionId = useWorkspaceStore((s) => s.sessionId)
  const status = useWorkspaceStore((s) => s.status)
  const dispatch = useWorkspaceStore((s) => s.dispatch)
  const { ensureSessionId } = useEnsureSession()
  const saveVersion = useSaveVersion()
  const queryClient = useQueryClient()
  const [fixError, setFixError] = useState<string | null>(null)
  const [fixComparison, setFixComparison] = useState<FixComparison | null>(null)
  const [fixAttempts, setFixAttempts] = useState(0)
  // sortedViolations 배열의 인덱스 기준 — axe 위반엔 인스턴스 단위 안정적 ID가 없어서
  // 같은 검사 결과 스냅샷 안에서만 유효한 인덱스로 선택 상태를 추적한다.
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set())
  // "전" 수치는 /api/fix 호출 직전에 알 수 있지만 "후" 수치는 setCode 이후 #54/#55의
  // 디바운스+리마운트+axe 재실행을 거쳐 비동기로 나중에 도착한다 — 그 사이를 ref에 담아둔다.
  const pendingFixRef = useRef<{
    scoreBefore: number
    violationsBefore: number
    beforeRuleIds: string[]
    code: string
  } | null>(null)
  // 다음 code 변경이 수정(setCode) 때문인지, 채팅 재생성·수동 편집 때문인지 구분하는 플래그.
  const isFixUpdateRef = useRef(false)
  const [recheckKey, setRecheckKey] = useState(0)
  const hasCode = code.trim().length > 0
  const files = useMemo(() => buildSandboxFiles(code), [code])
  const options = useMemo(() => buildSandboxOptions(), [])
  // 코드가 바뀌면 이전 결과를 지운다 — 안 그러면 새 코드가 화면에 뜬 뒤에도 이전
  // 코드를 검사한 결과가 "지금 코드의 결과"인 것처럼 잠깐 남아있게 된다. files는 바로
  // 위에서 code에 즉시 반응하므로 미리보기 자체는 타이핑할 때마다 Fast-Refresh로 부드럽게
  // 갱신된다 — "검사 중"으로 바뀌는 시점도 그와 맞춰 즉시, 정직하게 표시한다.
  useEffect(() => {
    resetA11yResult()
    // 수정이 아닌 다른 경로로 코드가 바뀌면(채팅 재생성·수동 편집) 보여주던 전후 비교
    // 카드는 더 이상 유효하지 않고, 수정 반복 횟수도 "새로운 문제"로 다시 줘야 한다.
    if (!isFixUpdateRef.current) {
      setFixComparison(null)
      setFixAttempts(0)
    }
    isFixUpdateRef.current = false
  }, [code, resetA11yResult])

  // a11yViolations/a11yError가 다시 채워지는 순간(= 수정 후 자동 재검사 완료)을 감지해서
  // 전후 비교를 완성하고 버전을 저장한다. 재검사 자체가 실패(a11yError)해도 "수정하고
  // 있어요" 상태에 영원히 멈추지 않도록 그 경우도 finishFix로 풀어준다.
  useEffect(() => {
    const pending = pendingFixRef.current
    if (!pending) return
    if (a11yViolations === null && a11yError === null) return // 아직 검사 중
    pendingFixRef.current = null
    if (a11yViolations !== null) {
      const afterIds = new Set(a11yViolations.map((v) => v.id))
      const scoreAfter = calculateA11yScore(a11yViolations)
      setFixComparison({
        scoreBefore: pending.scoreBefore,
        scoreAfter,
        violationsBefore: pending.violationsBefore,
        violationsAfter: a11yViolations.length,
        resolvedRuleIds: pending.beforeRuleIds.filter((id) => !afterIds.has(id)),
      })
      ;(async () => {
        const sessionId = await ensureSessionId()
        if (!sessionId) return
        await saveVersion.mutateAsync({
          sessionId,
          version: incrementVersion(),
          code: pending.code,
          kind: 'fix',
          sourceMessageId: null,
          a11yScore: scoreAfter,
        })
        queryClient.invalidateQueries({ queryKey: versionListQueryKey(sessionId) })
      })()
    }
    dispatch('finishFix')
  }, [a11yViolations, a11yError])

  // 새 검사 결과(재검사·수정·재생성 등)가 도착할 때마다 선택을 "전체 선택"으로 리셋한다
  // — 이전 스냅샷의 인덱스를 재사용하면 완전히 다른 위반을 가리킬 수 있고, 기본값을
  // 전체 선택으로 두면 지금까지의 "항상 전체를 고친다" 동작과도 그대로 호환된다.
  useEffect(() => {
    if (!a11yViolations) return
    setSelectedIndices(new Set(a11yViolations.map((_, i) => i)))
  }, [a11yViolations])

  // SandpackProvider를 완전히 새로 마운트시키는 key(접근성 재검사·컴파일 에러 복구가
  // 걸려있음)는 code 변경에 바로 반응하지 않고 따로 디바운스한다 — 그렇게 안 하면 타이핑
  // 중 멈출 때마다(단어 사이 등) 매번 번들러가 처음부터 다시 돌면서 미리보기가 깜빡이고,
  // "아직 수정 중"인 코드까지 매번 재확정하게 된다. 미리보기 자체(files)는 위에서 이미
  // 즉시 갱신되니, 결과 확정만 타이핑이 잠깐 멈춘 뒤로 미뤄도 손해가 없다.
  const [debouncedCode, setDebouncedCode] = useState(code)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCode(code), REMOUNT_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [code])
  const codeKey = useMemo(() => hashCode(debouncedCode), [debouncedCode])

  function toggleSelected(index: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  function handleRecheck() {
    resetA11yResult()
    // codeKey가 안 바뀌어도(코드는 그대로인데 수동으로 재검사하고 싶은 경우) 강제로
    // 리마운트되도록 별도 카운터를 같이 key에 섞는다.
    setRecheckKey((k) => k + 1)
  }

  async function handleFix() {
    if (!a11yViolations || a11yViolations.length === 0) return
    // renderA11yPanel()과 같은 순서로 정렬해야 selectedIndices의 인덱스가 맞는다.
    const selectedViolations = sortByA11ySeverity(a11yViolations).filter((_, i) => selectedIndices.has(i))
    if (selectedViolations.length === 0) return
    setFixError(null)
    dispatch('startFix')
    // 성공/실패와 무관하게 "한 번 시도했다"는 사실 자체를 센다 — 실패도 똑같이 "효과
    // 없었던 시도"라 봐주면 네트워크 문제로 무한 재시도가 가능해지는 구멍이 생긴다.
    setFixAttempts((n) => n + 1)
    const controller = new AbortController()
    let timedOut = false
    const timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS)
    try {
      const res = await fetch('/api/fix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ code, violations: selectedViolations }),
        signal: controller.signal,
      })
      if (!res.ok) {
        const data = await res.json()
        setFixError(typeof data.error === 'string' ? data.error : '수정을 완료하지 못했어요.')
        dispatch('failFix')
        return
      }
      const { code: fixedCode } = await res.json()
      pendingFixRef.current = {
        scoreBefore: calculateA11yScore(a11yViolations),
        violationsBefore: a11yViolations.length,
        beforeRuleIds: [...new Set(a11yViolations.map((v) => v.id))],
        code: fixedCode,
      }
      // setCode가 editorCode/previewCode를 같이 갱신하면서 #54/#55의 리마운트+재검사
      // 파이프라인이 알아서 다시 돈다 — 그 결과(위 pendingFixRef를 보는 이펙트)가
      // 전후 비교 완성·버전 저장·finishFix를 전부 처리한다.
      isFixUpdateRef.current = true
      setCode(fixedCode)
    } catch {
      if (timedOut) {
        setFixError('수정 응답이 너무 오래 걸려요. 다시 시도해 주세요.')
      } else {
        setFixError('수정 요청을 보내지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.')
      }
      dispatch('failFix')
    } finally {
      clearTimeout(timeoutId)
    }
  }

  function renderA11yPanel() {
    if (streaming) {
      return <p className="text-sm text-fg-secondary">코드 생성이 끝나면 검사 결과가 표시돼요</p>
    }
    if (!hasCode) {
      return <p className="text-sm text-fg-secondary">코드를 생성하면 접근성 검사 결과가 표시돼요</p>
    }
    if (a11yError) {
      return (
        <>
          <p role="alert" className="text-sm text-danger-700">검사를 완료하지 못했어요: {a11yError}</p>
          <Button variant="ghost" onClick={handleRecheck}>다시 검사하기</Button>
        </>
      )
    }
    if (a11yViolations === null) {
      return <p aria-live="polite" className="text-sm text-fg-secondary">접근성 검사 중이에요...</p>
    }
    const incompleteCount = a11yIncomplete?.length ?? 0
    const score = calculateA11yScore(a11yViolations)
    const sortedViolations = sortByA11ySeverity(a11yViolations)
    const sortedIncomplete = a11yIncomplete ? sortByA11ySeverity(a11yIncomplete) : []
    return (
      <>
        {fixComparison && <FixComparisonCard comparison={fixComparison} />}
        <p aria-live="polite" className="text-sm">
          접근성 점수 {score}점 · 위반 {a11yViolations.length}건
          {incompleteCount > 0 && <span className="text-warning-700"> · 확인 필요 {incompleteCount}건</span>}
        </p>
        {sortedViolations.length === 0 ? (
          <p className="text-sm text-fg-secondary">위반이 없어요.</p>
        ) : (
          sortedViolations.map((v, i) => (
            <A11yResultCard
              key={`${v.id}-${i}`}
              result={v}
              badgeTone="danger"
              badgeLabel={getA11yImpactLabel(v.impact)}
              onJumpToLine={requestLineJump}
              selectable={{ checked: selectedIndices.has(i), onToggle: () => toggleSelected(i) }}
            />
          ))
        )}
        {sortedIncomplete.length > 0 && (
          <>
            <p className="text-sm font-medium">확인이 필요해요</p>
            {sortedIncomplete.map((r, i) => (
              <A11yResultCard key={`${r.id}-${i}`} result={r} badgeTone="warning" badgeLabel="확인 필요" onJumpToLine={requestLineJump} />
            ))}
          </>
        )}
        {fixError && <p role="alert" className="text-sm text-danger-700">{fixError}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {sortedViolations.length > 0 &&
            (fixAttempts < MAX_FIX_ATTEMPTS ? (
              <Button aria-live="polite" disabled={status === 'fixing' || selectedIndices.size === 0} onClick={handleFix}>
                {status === 'fixing' ? '수정하고 있어요...' : '수정하기'}
              </Button>
            ) : (
              <p className="text-sm text-fg-secondary">
                자동 수정으로 모두 해결하지 못했어요. 남은 위반은 직접 확인해 주세요.
              </p>
            ))}
          <Button variant="ghost" className="w-fit" disabled={status === 'fixing'} onClick={handleRecheck}>
            다시 검사하기
          </Button>
        </div>
      </>
    )
  }

  return (
    <section aria-label="미리보기" tabIndex={0} className="h-full min-w-0 overflow-y-auto bg-surface p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus">
      <h2 className="mb-3 text-base font-bold">미리보기</h2>
      <div className="border border-line bg-surface p-4">
        {streaming ? (
          <p className="text-sm text-fg-secondary">코드 생성이 끝나면 미리보기가 표시돼요</p>
        ) : !hasCode ? (
          <p className="text-sm text-fg-secondary">아직 생성된 코드가 없어요. 왼쪽 채팅에서 요청을 보내 보세요.</p>
        ) : (
          <SandpackProvider
            key={`${codeKey}:${recheckKey}`}
            template="react-ts"
            files={files}
            options={options}
            style={{ height: 440 }}
          >
            <PreviewContent onRetry={handleRecheck} />
          </SandpackProvider>
        )}
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <h2 className="text-base font-bold">접근성 검사</h2>
        {renderA11yPanel()}
      </div>
    </section>
  )
}
