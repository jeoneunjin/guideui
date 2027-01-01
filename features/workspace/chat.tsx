'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Send, Square } from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { extractCode } from '@/lib/code/extract-code'
import { extractPartialCode } from '@/lib/code/extract-partial-code'
import { decodeGuidelineSources, GUIDELINE_SOURCES_HEADER, type GuidelineSource } from '@/lib/rag/guideline-sources'
import { useGuidePreferenceStore } from '@/lib/guide-preference-store'
import { REQUEST_TIMEOUT_MS } from '@/lib/request-timeout'
import { useWorkspaceStore, type ChatMessage } from './workspace-store'
import { useEnsureSession } from './use-ensure-session'
import { useSaveMessage, useSaveVersion } from './use-session-mutations'
import { versionListQueryKey } from './use-version-list'

const QUICK_PROMPTS = ['회원가입 폼', '상품 카드', '삭제 확인 모달']
const EDITOR_THROTTLE_MS = 100
const MESSAGES_SCROLL_BOTTOM_THRESHOLD_PX = 32

const MARKDOWN_COMPONENTS: Components = {
  ul: (props) => <ul className="list-disc pl-5" {...props} />,
  ol: (props) => <ol className="list-decimal pl-5" {...props} />,
  a: (props) => <a className="text-fg-brand underline underline-offset-4" target="_blank" rel="noopener noreferrer" {...props} />,
  code: (props) => <code className="bg-surface-muted px-1 font-mono text-xs" {...props} />,
}

// 인용 발췌문도 가이드 원문 마크다운 그대로라, 렌더링 없이 보여주면 #, **, | 같은 문법
// 문자가 그대로 노출된다(search-page.tsx/guides-page.tsx 청크 보기와 동일한 이유).
const EXCERPT_MARKDOWN_COMPONENTS: Components = {
  p: (props) => <p className="leading-relaxed" {...props} />,
  ul: (props) => <ul className="list-disc pl-5" {...props} />,
  ol: (props) => <ol className="list-decimal pl-5" {...props} />,
  code: (props) => <code className="bg-surface-muted px-1 font-mono text-xs" {...props} />,
  pre: (props) => <pre className="overflow-x-auto bg-surface-muted p-2 font-mono text-xs" {...props} />,
  table: (props) => <Table {...props} />,
  thead: (props) => <TableHeader {...props} />,
  tbody: (props) => <TableBody {...props} />,
  tr: (props) => <TableRow {...props} />,
  th: (props) => <TableHead {...props} />,
  td: (props) => <TableCell {...props} />,
}

export function Chat({ initialPrompt }: { initialPrompt?: string }) {
  const requestId = useId()
  const messages = useWorkspaceStore((s) => s.messages)
  const addMessage = useWorkspaceStore((s) => s.addMessage)
  const editorCode = useWorkspaceStore((s) => s.editorCode)
  const setCode = useWorkspaceStore((s) => s.setCode)
  const setEditorCode = useWorkspaceStore((s) => s.setEditorCode)
  const sessionId = useWorkspaceStore((s) => s.sessionId)
  const status = useWorkspaceStore((s) => s.status)
  const dispatch = useWorkspaceStore((s) => s.dispatch)
  const requestError = useWorkspaceStore((s) => s.requestError)
  const setRequestError = useWorkspaceStore((s) => s.setRequestError)
  const incrementVersion = useWorkspaceStore((s) => s.incrementVersion)
  const guideEnabled = useGuidePreferenceStore((s) => s.guideEnabled)
  const { ensureSessionId } = useEnsureSession()
  const saveMessage = useSaveMessage()
  const saveVersion = useSaveVersion()
  const queryClient = useQueryClient()
  const [requestText, setRequestText] = useState(initialPrompt ?? '')
  const [streamingText, setStreamingText] = useState('')
  const [openSource, setOpenSource] = useState<GuidelineSource | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const isPinnedToBottomRef = useRef(true)
  const isLoading = status === 'streaming'
  // 전송 차단은 'fixing'도 포함해서 자동 수정이 진행되는 동안 새 채팅 요청이 그 결과를
  // 덮어쓰는 경합을 막는다 — 단 스트리밍 전용 UI(말풍선·중단 버튼)는 isLoading 그대로 둬서
  // fixing 중에 "코드를 생성하고 있어요" 같은 틀린 문구나 아무 효과 없는 중단 버튼이 뜨지 않게 한다.
  const isBusy = status === 'streaming' || status === 'fixing'

  function handleMessagesScroll() {
    const el = messagesContainerRef.current
    if (!el) return
    isPinnedToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < MESSAGES_SCROLL_BOTTOM_THRESHOLD_PX
  }

  useEffect(() => {
    const el = messagesContainerRef.current
    if (el && isPinnedToBottomRef.current) el.scrollTop = el.scrollHeight
  }, [messages, streamingText])

  useEffect(() => {
    if (!isLoading) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') handleAbort()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isLoading])

  async function persistUserMessage(content: string) {
    try {
      const sessionId = await ensureSessionId()
      if (!sessionId) return
      await saveMessage.mutateAsync({ sessionId, role: 'user', content })
    } catch (error) {
      console.error('메시지 저장 실패:', error)
    }
  }

  async function persistAssistantTurn(content: string, code: string, sources?: GuidelineSource[]) {
    try {
      const sessionId = await ensureSessionId()
      if (!sessionId) return
      const messageId = await saveMessage.mutateAsync({ sessionId, role: 'assistant', content, sources })
      await saveVersion.mutateAsync({
        sessionId,
        version: incrementVersion(),
        code,
        kind: 'generate',
        sourceMessageId: messageId,
      })
      queryClient.invalidateQueries({ queryKey: versionListQueryKey(sessionId) })
    } catch (error) {
      console.error('버전 저장 실패:', error)
    }
  }

  async function performRequest(messagesToSend: ChatMessage[]) {
    setRequestError(null)
    const codeBeforeStream = editorCode
    dispatch('start')
    setStreamingText('')
    const controller = new AbortController()
    abortControllerRef.current = controller
    let timedOut = false
    const timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, REQUEST_TIMEOUT_MS)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionId ? { 'X-Session-Id': sessionId } : {}),
        },
        body: JSON.stringify({ messages: messagesToSend, currentCode: codeBeforeStream, guideEnabled }),
        signal: controller.signal,
      })
      if (!res.ok) {
        const data = await res.json()
        setRequestError(typeof data.error === 'string' ? data.error : '요청을 처리하지 못했어요.')
        dispatch('fail')
        return
      }
      const sources = decodeGuidelineSources(res.headers.get(GUIDELINE_SOURCES_HEADER))
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let fullText = ''
      let lastEditorUpdate = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        fullText += decoder.decode(value, { stream: true })
        const fenceIndex = fullText.indexOf('```')
        setStreamingText(fenceIndex === -1 ? fullText : fullText.slice(0, fenceIndex))
        const partialCode = extractPartialCode(fullText)
        if (partialCode !== null) {
          const now = Date.now()
          if (now - lastEditorUpdate >= EDITOR_THROTTLE_MS) {
            setEditorCode(partialCode)
            lastEditorUpdate = now
          }
        }
      }
      const fenceIndex = fullText.indexOf('```')
      const explanation = (fenceIndex === -1 ? fullText : fullText.slice(0, fenceIndex)).trim()
      const content = explanation || fullText
      const code = extractCode(fullText)
      addMessage({ role: 'assistant', content, sources })
      setCode(code)
      dispatch('finish')
      persistAssistantTurn(content, code, sources)
    } catch {
      setCode(codeBeforeStream)
      if (timedOut) {
        setRequestError('응답이 너무 오래 걸려요. 다시 시도해 주세요.')
        dispatch('fail')
      } else if (controller.signal.aborted) {
        dispatch('abort')
      } else {
        setRequestError('응답을 받지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.')
        dispatch('fail')
      }
    } finally {
      clearTimeout(timeoutId)
      setStreamingText('')
      abortControllerRef.current = null
    }
  }

  function handleSend(content: string) {
    const trimmed = content.trim()
    if (!trimmed || isBusy) return
    setRequestText('')
    const next = [...messages, { role: 'user' as const, content: trimmed }]
    addMessage({ role: 'user', content: trimmed })
    persistUserMessage(trimmed)
    performRequest(next)
  }

  function handleRetry() {
    performRequest(messages)
  }

  function handleAbort() {
    abortControllerRef.current?.abort()
  }

  return <aside aria-label="채팅" className="flex h-full min-h-0 flex-col bg-surface p-4"><div ref={messagesContainerRef} onScroll={handleMessagesScroll} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"><div className="flex flex-col gap-4 text-sm">{messages.length===0?<p className="text-fg-muted">만들고 싶은 UI를 설명해 주세요. 적용 중인 가이드에 맞춰 코드를 만들어요.</p>:messages.map((m,i)=><div key={i} className={cn('max-w-[90%] border border-line bg-surface p-3',m.role==='user'?'ml-auto':'max-w-[95%]')}>{m.role==='assistant'?<ReactMarkdown components={MARKDOWN_COMPONENTS}>{m.content}</ReactMarkdown>:m.content}{m.role==='assistant'&&m.sources&&m.sources.length>0&&<div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><span className="text-fg-muted">참고한 가이드</span>{m.sources.map(s=><button key={s.id} type="button" onClick={()=>setOpenSource(s)} className="rounded-full border border-line px-2 py-1 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus">[{s.id}] {s.headingPath}</button>)}</div>}</div>)}{isLoading&&<div aria-live="polite" className="max-w-[95%] border border-line bg-surface p-3"><ReactMarkdown components={MARKDOWN_COMPONENTS}>{streamingText||'코드를 생성하고 있어요.'}</ReactMarkdown><span className="ml-1 animate-pulse">▍</span></div>}{requestError&&<div role="alert" className="border border-line bg-surface p-3 text-danger-700">{requestError}<Button variant="secondary" size="sm" className="mt-2" onClick={handleRetry}>다시 시도하기</Button></div>}{status==='aborted'&&<div aria-live="polite" className="max-w-[95%] border border-line bg-surface p-3">생성을 중단했어요.<Button variant="secondary" size="sm" className="mt-2" onClick={handleRetry}>다시 생성하기</Button></div>}</div></div><div className="flex flex-wrap gap-2 py-3">{QUICK_PROMPTS.map(x=><Button key={x} variant="ghost" size="sm" disabled={isBusy} onClick={()=>handleSend(`${x} 만들어줘`)}>{x}</Button>)}</div><form onSubmit={(e)=>{e.preventDefault();handleSend(requestText)}} className="border-t border-line pt-3"><label htmlFor={requestId} className="mb-2 block text-sm font-medium">요청 입력</label><textarea id={requestId} value={requestText} onChange={(e)=>setRequestText(e.target.value)} onKeyDown={(e)=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();handleSend(requestText)}}} placeholder="예: 이메일 입력이 있는 뉴스레터 구독 폼" className="min-h-20 w-full resize-none rounded-input border border-line-input bg-surface px-3 py-2 text-sm" /><div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-fg-muted">{isLoading?'Esc로 중단하기':'Ctrl + Enter로 보내기'}</span><Button type={isLoading?'button':'submit'} onClick={isLoading?handleAbort:undefined} disabled={!isLoading&&(isBusy||!requestText.trim())}>{isLoading?<><Square data-icon="inline-start"/>중단하기</>:<><Send data-icon="inline-start"/>보내기</>}</Button></div></form><Dialog open={!!openSource} onOpenChange={(open)=>!open&&setOpenSource(null)}><DialogContent><DialogHeader><DialogTitle>참고한 가이드</DialogTitle></DialogHeader><p className="text-sm text-fg-muted">{openSource?.documentTitle} · {openSource?.headingPath}</p><div className="mt-2 flex flex-col gap-2 text-sm text-fg-secondary">{openSource&&<ReactMarkdown remarkPlugins={[remarkGfm]} components={EXCERPT_MARKDOWN_COMPONENTS}>{openSource.excerpt}</ReactMarkdown>}</div></DialogContent></Dialog></aside>
}
