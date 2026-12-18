'use client'

import { useEffect, useMemo, useState } from 'react'
import { SandpackProvider, SandpackPreview } from '@codesandbox/sandpack-react'
import { buildSandboxFiles, buildSandboxOptions, hashCode } from '@/features/workspace/sandbox-files'

declare global {
  interface Window {
    // eval/measure-a11y.ts가 Playwright의 page.addInitScript로 미리 심어둔다.
    __evalCode?: string
  }
}

// eval/measure-a11y.ts(#64)가 Playwright로 여는 전용 렌더 페이지. Preview(features/
// workspace/preview.tsx)와 달리 store·채팅·버전 저장 등 아무 책임도 없이, 주어진
// 코드를 Sandpack에 그대로 띄우기만 한다 — axe 실행과 postMessage는 sandbox-files.ts의
// /App.tsx 템플릿에 이미 내장돼 있어서(#52) 여기선 손댈 게 없다.
export function EvalRender() {
  const [code, setCode] = useState<string | null>(null)

  useEffect(() => {
    setCode(window.__evalCode ?? '')
  }, [])

  const files = useMemo(() => buildSandboxFiles(code ?? ''), [code])
  const options = useMemo(() => buildSandboxOptions(), [])

  if (code === null) return null

  return (
    <SandpackProvider key={hashCode(code)} template="react-ts" files={files} options={options} style={{ height: '100vh' }}>
      <SandpackPreview showOpenInCodeSandbox={false} showRefreshButton={false} />
    </SandpackProvider>
  )
}
