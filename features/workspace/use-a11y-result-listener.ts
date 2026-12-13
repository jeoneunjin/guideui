'use client'

import { useEffect } from 'react'
import { a11yMessageSchema } from './a11y-message'
import { useWorkspaceStore } from './workspace-store'

// Workspace 컴포넌트에 한 번만 건다 — 모바일/데스크톱 레이아웃에 따라 Preview 인스턴스가
// 0~2개 동시에 존재할 수 있어서(workspace.tsx), Preview 내부에 걸면 같은 메시지가 인스턴스
// 수만큼 중복 처리된다.
export function useA11yResultListener() {
  const setA11yResult = useWorkspaceStore((s) => s.setA11yResult)
  const setA11yError = useWorkspaceStore((s) => s.setA11yError)

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      const parsed = a11yMessageSchema.safeParse(event.data)
      if (!parsed.success) return
      if (parsed.data.type === 'a11y-result') {
        setA11yResult(parsed.data.violations, parsed.data.incomplete)
      } else {
        setA11yError(parsed.data.message)
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [setA11yResult, setA11yError])
}
