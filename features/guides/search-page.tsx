'use client'

import { FormEvent, useRef, useState } from 'react'
import Link from 'next/link'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowRight, Search } from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/features/landing/page-header'
import { chunks, examples } from '@/mocks/search'
import { decodeGuidelineSources, GUIDELINE_SOURCES_HEADER, type GuidelineSource } from '@/lib/rag/guideline-sources'
import { DEFAULT_GUIDE_SET_NAME } from './guide-set'
import { useGuideSet } from './use-guide-set'

// 청크 발췌문도 원문과 마찬가지로 마크다운 원본이라, 렌더링 없이 보여주면 #, **, | 같은
// 문법 문자가 그대로 노출된다(guides-page.tsx 청크 보기와 동일한 이유로 추가).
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

type SearchState = 'initial' | 'loading' | 'streaming' | 'no-result' | 'error' | 'result'
const MOCK_STATES: SearchState[] = ['initial', 'loading', 'streaming', 'no-result', 'error', 'result']
type DisplayChunk = { id: string; path: string; document: string; similarity: string; excerpt: string; documentId: string | null }

export function SearchPage({ initialState }: { initialState?: string }) {
  const isMockState = MOCK_STATES.includes(initialState as SearchState)
  const normalized = isMockState ? (initialState as SearchState) : 'initial'
  const [state, setState] = useState<SearchState>(normalized)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [sources, setSources] = useState<GuidelineSource[]>([])
  const [activeChunkId, setActiveChunkId] = useState<string | null>(null)
  const chunkRefs = useRef<Record<string, HTMLElement | null>>({})
  const isResultsVisible = state !== 'initial'
  const guideSetQuery = useGuideSet()
  const guideSetName = guideSetQuery.data?.name ?? DEFAULT_GUIDE_SET_NAME

  const displayChunks: DisplayChunk[] = isMockState
    ? chunks.map((c) => ({ id: c.id, path: c.path, document: c.document, similarity: c.similarity, excerpt: c.excerpt, documentId: null }))
    : sources.map((s) => ({ id: s.id, path: s.headingPath, document: s.documentTitle, similarity: s.similarity.toFixed(2), excerpt: s.excerpt, documentId: s.documentId }))

  async function performSearch(q: string) {
    setState('loading')
    setAnswer('')
    setSources([])
    try {
      const res = await fetch('/api/guides/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      })
      if (!res.ok) {
        setState('error')
        return
      }
      const contentType = res.headers.get('Content-Type') ?? ''
      if (contentType.includes('application/json')) {
        setState('no-result')
        return
      }
      setSources(decodeGuidelineSources(res.headers.get(GUIDELINE_SOURCES_HEADER)))
      setState('streaming')
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let text = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        text += decoder.decode(value, { stream: true })
        setAnswer(text)
      }
      setState('result')
    } catch {
      setState('error')
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim()) return
    if (isMockState) {
      setState('result')
      return
    }
    performSearch(question.trim())
  }

  function showExample(example: string) {
    setQuestion(example)
    if (isMockState) {
      setState('result')
      return
    }
    performSearch(example)
  }

  function focusChunk(id: string) {
    chunkRefs.current[id]?.focus()
    // 포커스 링은 :focus-visible 특성상 마우스로 트리거된 이동에선 안 보이므로
    // (브라우저가 "마지막 입력이 키보드였는지"로 판단), 입력 방식과 무관하게
    // "여기로 이동했다"가 항상 보이도록 별도 배경 하이라이트를 둔다.
    setActiveChunkId(id)
  }

  function renderAnswer() {
    return answer.split(/(\[G\d+\])/g).map((part, i) => {
      const match = part.match(/^\[(G\d+)\]$/)
      if (!match) return part ? <span key={i}>{part}</span> : null
      return <Citation key={i} id={match[1]} onFocus={() => focusChunk(match[1])} />
    })
  }

  return <AppShell activeNav="가이드 검색">
    <div data-state={state}
 className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
      <PageHeader title="가이드 검색" description="팀 디자인 가이드에서 규칙을 찾아 요약해 드려요." />
      <section aria-labelledby="question-title" className="flex flex-col gap-4"><form onSubmit={submit} className="flex flex-col gap-3 md:flex-row md:items-end"><div className="flex min-w-0 flex-1 flex-col gap-2"><label htmlFor="guide-question" className="text-sm font-medium">질문</label><Input id="guide-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="예: 주 버튼은 어떤 색을 써야 하나요?" className="h-12 rounded-input border-line-input" /></div><Button type="submit" className="h-12 bg-brand-600 text-fg-inverse hover:bg-brand-600"><Search aria-hidden="true" data-icon="inline-start" />검색하기</Button></form><div className="flex flex-wrap items-center gap-2"><span id="question-title" className="text-sm text-fg-muted">최근 검색</span>{examples.slice(0, 3).map((example) => <Button key={example} type="button" size="sm" variant="ghost" onClick={() => showExample(example)}>{example}</Button>)}</div></section>
      {!isResultsVisible && <section aria-labelledby="examples-title" className="flex flex-col gap-3 border-t border-line pt-6"><h2 id="examples-title" className="text-base font-bold">이렇게 물어보세요</h2><div className="flex flex-col items-start gap-2">{examples.map((example) => <button key={example} type="button" onClick={() => showExample(example)} className="text-left text-sm text-fg-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">{example}</button>)}</div></section>}
      {state === 'loading' ? <LoadingResults /> : <div aria-live="polite" aria-busy={false} className={cn('grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]', !isResultsVisible && 'hidden')}><section aria-labelledby="answer-title" className="flex min-w-0 max-w-2xl flex-col gap-5"><div className="flex flex-col gap-1"><h2 id="answer-title" className="text-xl font-bold">답변</h2><p className="text-sm text-fg-muted">{guideSetName} · 청크 {displayChunks.length}개 참고</p></div>{state === 'initial' ? <div className="flex flex-col gap-4 border border-line p-4"><p className="text-base leading-relaxed">검색어를 입력하면 가이드에서 관련 내용을 찾아드려요.</p><p className="text-sm text-fg-secondary">위 질문 입력란에 궁금한 내용을 적어보세요.</p></div> : state === 'error' ? <div role="alert" className="flex flex-col gap-4 border border-line p-4"><div className="flex flex-col gap-1"><p className="text-sm font-medium text-fg-primary">가이드 검색에 실패했어요.</p><p className="text-sm text-fg-secondary">검색 서버가 응답하지 않는 것이 원인이에요. 잠시 후 다시 시도해 주세요.</p></div><Button type="button" variant="secondary" size="default" className="w-fit" onClick={isMockState ? () => setState('result') : () => performSearch(question)}>다시 시도하기</Button></div> : state === 'no-result' ? <div className="flex flex-col gap-4 border border-line p-4"><p className="text-base leading-relaxed">가이드에서 관련 내용을 찾지 못했어요. 다른 표현으로 검색하거나 문서가 올라와 있는지 확인해 주세요.</p><Link href="/guides" className="flex h-9 w-fit items-center rounded-button border border-line-input px-3 text-sm font-medium text-fg-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">가이드 관리로 가기</Link></div> : <><p className="max-w-[70ch] text-base leading-relaxed">{isMockState ? (state === 'streaming' ? <>주 액션 버튼은 배경에 brand-600, 글자에 fg-inverse를 써요 <Citation id="G1" onFocus={() => focusChunk('G1')} />. 한 영역에는 주 버튼을 하나만 두고, 보조 버튼은 왼쪽<span aria-hidden="true" className="ml-1 inline-block h-5 w-0.5 animate-pulse bg-brand-600 motion-reduce:animate-none" /></> : <>주 액션 버튼은 배경에 brand-600, 글자에 fg-inverse를 써요 <Citation id="G1" onFocus={() => focusChunk('G1')} />. 한 영역에는 주 버튼을 하나만 두고, 보조 버튼은 왼쪽, 주 버튼은 오른쪽에 배치해요 <Citation id="G2" onFocus={() => focusChunk('G2')} />. 비활성 상태는 disabled 속성과 50% 투명도로 표시해요 <Citation id="G3" onFocus={() => focusChunk('G3')} />.</>) : <>{renderAnswer()}{state === 'streaming' && <span aria-hidden="true" className="ml-1 inline-block h-5 w-0.5 animate-pulse bg-brand-600 motion-reduce:animate-none" />}</>}</p><div className="flex flex-wrap gap-2"><Link href={`/workspace?prompt=${encodeURIComponent(question)}`} className="flex h-11 items-center rounded-button bg-brand-600 px-4 text-sm font-medium text-fg-inverse hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">이 규칙으로 만들기</Link></div></>}</section><aside aria-label="관련 가이드" className="flex min-w-0 flex-col gap-3"><h2 className="text-base font-bold">관련 가이드</h2><div className="flex flex-col">{displayChunks.map((chunk) => <article key={chunk.id} id={chunk.id} tabIndex={-1} ref={(node) => { chunkRefs.current[chunk.id] = node }} className={cn('flex scroll-mt-20 flex-col gap-3 border-t border-line px-4 py-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus', chunk.id === activeChunkId && 'bg-brand-50')}><div className="flex items-start justify-between gap-3"><div className="flex flex-col gap-1"><span className="w-fit rounded-full border border-line px-2 py-0.5 text-xs font-medium">{chunk.id}</span><h3 className="text-sm font-bold">{chunk.path}</h3><span className="text-sm text-fg-muted">{chunk.document}</span></div><span className="shrink-0 whitespace-nowrap text-sm text-fg-secondary">유사도 {chunk.similarity}</span></div><div aria-hidden="true" className="h-1 w-full bg-surface-muted"><div className="h-1 bg-brand-600" style={{ width: `${Number(chunk.similarity) * 100}%` }} /></div><div className="flex flex-col gap-2 text-sm text-fg-secondary"><ReactMarkdown remarkPlugins={[remarkGfm]} components={EXCERPT_MARKDOWN_COMPONENTS}>{chunk.excerpt}</ReactMarkdown></div>{chunk.documentId ? <Link href={`/guides?doc=${chunk.documentId}`} className="w-fit text-sm text-fg-brand underline-offset-4 hover:underline">원문에서 보기</Link> : <span className="w-fit text-sm text-fg-muted">원문에서 보기</span>}</article>)}</div></aside></div>}
    </div>
  </AppShell>
}

function Citation({ id, onFocus }: { id: string; onFocus: () => void }) { return <a href={`#${id}`} onClick={(event) => { event.preventDefault(); onFocus() }} className="text-fg-brand underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus" aria-label={`${id} 관련 가이드로 이동`}>[{id}]</a> }

function LoadingResults() { return <div aria-busy="true" className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]"><section className="flex max-w-2xl flex-col gap-5"><div className="flex flex-col gap-2"><div className="h-7 w-20 animate-pulse motion-reduce:animate-none border border-line bg-surface" /><div className="h-4 w-40 animate-pulse motion-reduce:animate-none border border-line bg-surface" /></div><div className="flex flex-col gap-3"><div className="h-5 w-full animate-pulse motion-reduce:animate-none border border-line bg-surface" /><div className="h-5 w-5/6 animate-pulse motion-reduce:animate-none border border-line bg-surface" /><div className="h-5 w-2/3 animate-pulse motion-reduce:animate-none border border-line bg-surface" /></div></section><aside aria-label="관련 가이드" className="flex flex-col gap-4"><div className="h-5 w-28 animate-pulse motion-reduce:animate-none border border-line bg-surface" />{[1, 2, 3].map((item) => <div key={item} className="flex flex-col gap-3 border-t border-line bg-surface py-4"><div className="h-4 w-32 animate-pulse motion-reduce:animate-none border border-line bg-surface" /><div className="h-4 w-full animate-pulse motion-reduce:animate-none border border-line bg-surface" /><div className="h-4 w-3/4 animate-pulse motion-reduce:animate-none border border-line bg-surface" /></div>)}</aside></div>}
