'use client'

import { useEffect, useRef, useState } from 'react'
import { AppShell } from '@/components/layout/app-shell'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { cn } from '@/lib/utils'
import { useMediaQuery } from '@/lib/use-media-query'
import { Chat } from '@/features/workspace/chat'
import { Editor } from '@/features/workspace/editor'
import { Preview } from '@/features/workspace/preview'
import { useWorkspaceStore } from '@/features/workspace/workspace-store'
import { useA11yResultListener } from '@/features/workspace/use-a11y-result-listener'
import type { RestoredSession } from '@/features/workspace/restore-session'

export function Workspace({
  initialState = 'done',
  initialSession = null,
  initialPrompt,
}: {
  initialState?: string
  initialSession?: RestoredSession | null
  initialPrompt?: string
}) {
  const hydrateSession = useWorkspaceStore((s) => s.hydrateSession)
  useA11yResultListener()
  const hasHydratedRef = useRef(false)
  if (!hasHydratedRef.current) {
    hasHydratedRef.current = true
    hydrateSession(initialSession)
  }
  // 복원된 세션이 있으면(재방문자) 쿼리파라미터로 들어온 예시 프롬프트는 무시한다 —
  // 이미 진행 중인 대화가 있는데 엉뚱한 예시가 입력창에 끼어들면 안 되므로. 자동
  // 전송은 하지 않고 요청 입력창의 초기값으로만 채워서, 보낼지 말지는 방문자가
  // 직접 정하게 한다.
  const demoPrompt = initialSession ? undefined : initialPrompt
  const state = ['streaming', 'done', 'fixed'].includes(initialState) ? initialState : 'done'
  const [tab, setTab] = useState<'코드'|'Diff'|'버전'>('코드')
  const [mobileTab, setMobileTab] = useState<'채팅'|'코드'|'미리보기'>('채팅')
  // react-resizable-panels가 PanelGroup 루트에 인라인 style="display:flex"를 직접
  // 박아넣어서(#162), Tailwind의 hidden/lg:flex 클래스로는 모바일 폭에서 숨길 수 없다
  // — 인라인 스타일은 항상 클래스보다 우선한다. CSS로 못 이기니 아예 좁은 폭에서는
  // 데스크톱 3분할(채팅·코드·미리보기 전부) 자체를 마운트하지 않는다.
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const status = useWorkspaceStore((s) => s.status)
  const lineJumpRequest = useWorkspaceStore((s) => s.lineJumpRequest)
  const streaming = state === 'streaming' || status === 'streaming'
  // 모바일 레이아웃에서 "미리보기" 탭의 위반 카드를 클릭해 줄 이동을 요청하면, 코드가
  // 있는 "코드" 탭으로 같이 전환해준다(Editor의 실제 스크롤·커서 이동은 Editor 자신이 같은
  // lineJumpRequest를 구독해서 처리).
  useEffect(() => {
    if (lineJumpRequest) setMobileTab('코드')
  }, [lineJumpRequest])
  return <AppShell activeNav="워크스페이스"><div data-state={state} className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden"><div className="flex border-b border-line bg-surface lg:hidden" role="tablist" aria-label="워크스페이스 보기">{(['채팅','코드','미리보기'] as const).map((x)=><button type="button" key={x} role="tab" aria-selected={mobileTab===x} aria-controls={`mobile-panel-${x}`} onClick={()=>setMobileTab(x)} className={cn('flex-1 py-3 text-sm',mobileTab===x?'border-b-2 border-brand-600 font-medium text-fg-brand':'text-fg-secondary')}>{x}</button>)}</div><div id={`mobile-panel-${mobileTab}`} role="tabpanel" aria-label={`${mobileTab} 패널`} className="min-h-0 min-w-0 flex-1 overflow-hidden lg:hidden">{mobileTab==='채팅'?<Chat initialPrompt={demoPrompt}/>:mobileTab==='코드'?<Editor {...{tab,setTab,streaming}}/>:<Preview streaming={streaming}/>}</div>{isDesktop && <ResizablePanelGroup orientation="horizontal" className="min-h-0 min-w-0 flex-1 overflow-hidden"><ResizablePanel defaultSize="20.3%" minSize="20%" className="min-w-0"><Chat initialPrompt={demoPrompt}/></ResizablePanel><ResizableHandle/><ResizablePanel defaultSize="55.4%" minSize="42%" className="min-w-0"><Editor {...{tab,setTab,streaming}}/></ResizablePanel><ResizableHandle/><ResizablePanel defaultSize="24.3%" minSize="24%" className="min-w-0"><Preview streaming={streaming}/></ResizablePanel></ResizablePanelGroup>}</div></AppShell>
}
