'use client'

import { useEffect, useMemo, useState } from 'react'
import { SandpackProvider, SandpackPreview, useSandpack, useSandpackShell } from '@codesandbox/sandpack-react'
import { Button } from '@/components/ui/button'
import { buildSandboxFiles, buildSandboxOptions } from './sandbox-files'
import { useWorkspaceStore } from './workspace-store'
import { calculateA11yScore, getA11yImpactLabel, sortByA11ySeverity } from './a11y-score'
import type { A11yCheckResult } from './a11y-message'

function PreviewContent() {
  const { sandpack } = useSandpack()
  const { restart } = useSandpackShell()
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
        <Button variant="secondary" size="sm" className="mt-2 w-fit" onClick={() => restart()}>
          다시 시도하기
        </Button>
      </div>
    )
  }

  return <SandpackPreview showOpenInCodeSandbox={false} showSandpackErrorOverlay={false} style={{ height: '100%' }} />
}

function ViolationCard({ violation }: { violation: A11yCheckResult }) {
  return (
    <div className="border border-line bg-surface p-3 text-sm">
      <span className="mr-2 rounded-full border border-line px-2 py-1 text-xs text-danger-700">
        {getA11yImpactLabel(violation.impact)}
      </span>
      {violation.help}
    </div>
  )
}

export function Preview({ streaming }: { streaming: boolean }) {
  const code = useWorkspaceStore((s) => s.previewCode)
  const a11yViolations = useWorkspaceStore((s) => s.a11yViolations)
  const a11yIncomplete = useWorkspaceStore((s) => s.a11yIncomplete)
  const a11yError = useWorkspaceStore((s) => s.a11yError)
  const resetA11yResult = useWorkspaceStore((s) => s.resetA11yResult)
  const [recheckKey, setRecheckKey] = useState(0)
  const files = useMemo(() => buildSandboxFiles(code), [code])
  const options = useMemo(() => buildSandboxOptions(), [])
  // 코드가 바뀌면 이전 결과를 지운다 — 안 그러면 새 코드가 화면에 뜬 뒤에도 이전
  // 코드를 검사한 결과가 "지금 코드의 결과"인 것처럼 잠깐 남아있게 된다.
  useEffect(() => {
    resetA11yResult()
  }, [code, resetA11yResult])

  function handleRecheck() {
    resetA11yResult()
    // SandpackProvider를 key로 리마운트해서 /App.tsx의 axe 실행을 처음부터 다시 태운다.
    // useSandpackShell().restart()는 SandpackProvider 내부 컨텍스트라 이 패널(바깥 영역)에선 못 쓴다.
    setRecheckKey((k) => k + 1)
  }

  function renderA11yPanel() {
    if (streaming) {
      return <p className="text-sm text-fg-secondary">코드 생성이 끝나면 검사 결과가 표시돼요</p>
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
    return (
      <>
        <p aria-live="polite" className="text-sm">
          접근성 점수 {score}점 · 위반 {a11yViolations.length}건
          {incompleteCount > 0 && <span className="text-warning-700"> · 확인 필요 {incompleteCount}건</span>}
        </p>
        {sortedViolations.length === 0 ? (
          <p className="text-sm text-fg-secondary">위반이 없어요.</p>
        ) : (
          sortedViolations.map((v, i) => <ViolationCard key={`${v.id}-${i}`} violation={v} />)
        )}
        <Button variant="ghost" className="w-fit" onClick={handleRecheck}>다시 검사하기</Button>
      </>
    )
  }

  return (
    <section aria-label="미리보기" className="h-full min-w-0 overflow-y-auto bg-surface p-4">
      <h2 className="mb-3 text-base font-bold">미리보기</h2>
      <div className="border border-line bg-surface p-4">
        {streaming ? (
          <p className="text-sm text-fg-secondary">코드 생성이 끝나면 미리보기가 표시돼요</p>
        ) : (
          <SandpackProvider key={recheckKey} template="react-ts" files={files} options={options} style={{ height: 440 }}>
            <PreviewContent />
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
