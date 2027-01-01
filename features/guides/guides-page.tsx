'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { AlertCircle, Check, ChevronRight, FileText, Loader2, Pencil, Trash2, Upload, X } from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { formatRelativeTime } from '@/lib/format-relative-time'
import { guideFileSchema } from '@/lib/schemas/guide-upload'
import { PageHeader } from '@/features/landing/page-header'
import { chunkRows, documents, type Doc, type DocStatus } from '@/mocks/guides'
import { useDeleteGuideDocument, useUploadGuideDocument } from './use-guide-mutations'
import { guideDocumentsQueryKey, useGuideDocuments } from './use-guide-documents'
import type { GuideDocumentListItem } from './list-documents'
import { useGuideChunks } from './use-guide-chunks'
import { DEFAULT_GUIDE_SET_NAME } from './guide-set'
import { useGuideSet, useRenameGuideSet } from './use-guide-set'

// 청크 원문은 마크다운 원본 그대로라, 렌더링 없이 그대로 보여주면 #, **, | 같은 문법
// 문자가 그대로 노출돼 가독성이 나쁘다 — 실제로 적용된 모습으로 보여준다. 표(TKN-01 규칙
// 표 등)는 GFM 확장이라 remark-gfm 없이는 그냥 줄글로 뭉개져서 보여서 같이 추가함.
const CHUNK_MARKDOWN_COMPONENTS: Components = {
  h1: (props) => <h4 className="text-sm font-bold" {...props} />,
  h2: (props) => <h4 className="text-sm font-bold" {...props} />,
  h3: (props) => <h4 className="text-sm font-bold" {...props} />,
  p: (props) => <p className="leading-relaxed" {...props} />,
  ul: (props) => <ul className="list-disc pl-5" {...props} />,
  ol: (props) => <ol className="list-decimal pl-5" {...props} />,
  code: (props) => <code className="bg-surface-muted px-1 font-mono text-xs" {...props} />,
  pre: (props) => <pre className="overflow-x-auto bg-surface-muted p-2 font-mono text-xs" {...props} />,
  a: (props) => <a className="text-fg-brand underline underline-offset-4" target="_blank" rel="noopener noreferrer" {...props} />,
  table: (props) => <Table {...props} />,
  thead: (props) => <TableHeader {...props} />,
  tbody: (props) => <TableBody {...props} />,
  tr: (props) => <TableRow {...props} />,
  th: (props) => <TableHead {...props} />,
  td: (props) => <TableCell {...props} />,
}

function StatusBadge({ status }: { status: DocStatus }) {
  if (status === 'done') return <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-1 text-sm text-success-700"><Check aria-hidden="true" className="size-4" />처리 완료</span>
  if (status === 'processing') return <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-1 text-sm text-fg-secondary"><Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />처리 중</span>
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-1 text-sm text-danger-700"><AlertCircle aria-hidden="true" className="size-4" />실패</span>
}

export function GuidesPage({ state: requestedState, initialDocId }: { state?: string; initialDocId?: string }) {
  // ?state=가 세 값 중 하나로 명시된 경우에만 mock(a11y 테스트·데모 미리보기용), 그 외(운영,
  // 또는 ?state= 없는 로컬 접속)엔 실제 데이터를 쓴다.
  const isMockState = requestedState === 'empty' || requestedState === 'uploading' || requestedState === 'default'
  const mockState = isMockState ? requestedState : 'default'

  const router = useRouter()
  const [selectedChunk, setSelectedChunk] = useState<Doc | null>(null)
  const [deleteDoc, setDeleteDoc] = useState<Doc | null>(null)
  const [liveMessage, setLiveMessage] = useState('')
  const [docList, setDocList] = useState(documents)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [retryTarget, setRetryTarget] = useState<Doc | null>(null)
  const [isEditingName, setIsEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const queryClient = useQueryClient()
  const documentsQuery = useGuideDocuments(!isMockState)
  const uploadMutation = useUploadGuideDocument()
  const deleteMutation = useDeleteGuideDocument()
  const guideSetQuery = useGuideSet()
  const renameMutation = useRenameGuideSet()
  const guideSetName = guideSetQuery.data?.name ?? DEFAULT_GUIDE_SET_NAME

  function startEditingName() {
    setNameDraft(guideSetName)
    setIsEditingName(true)
  }

  async function saveName() {
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === guideSetName) {
      setIsEditingName(false)
      return
    }
    try {
      await renameMutation.mutateAsync(trimmed)
      setLiveMessage(`가이드 세트 이름을 "${trimmed}"(으)로 바꿨어요.`)
      setIsEditingName(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : '이름을 바꾸지 못했어요.'
      setLiveMessage(message)
    }
  }

  const realDocs: Doc[] = useMemo(
    () =>
      (documentsQuery.data ?? []).map((doc) => ({
        id: doc.id,
        name: doc.name,
        status: doc.status === 'ready' ? 'done' : doc.status,
        chunks: doc.chunks ?? undefined,
        rules: doc.rules ?? undefined,
        modified: formatRelativeTime(doc.modified),
      })),
    [documentsQuery.data],
  )

  // 검색 화면의 "원문 보기"에서 ?doc=<문서 id>로 들어온 경우, 문서 목록이 로드되는 대로
  // 그 문서의 청크 보기 Sheet를 자동으로 연다. ref로 한 번만 열리게 막아서, 사용자가 Sheet를
  // 닫은 뒤 쿼리가 아직 남아있어도(뒤로가기 등) 다시 멋대로 열리지 않게 한다.
  const hasAutoOpenedDocRef = useRef(false)
  useEffect(() => {
    if (hasAutoOpenedDocRef.current || isMockState || !initialDocId) return
    const match = realDocs.find((doc) => doc.id === initialDocId)
    if (!match) return
    hasAutoOpenedDocRef.current = true
    setSelectedChunk(match)
  }, [initialDocId, isMockState, realDocs])

  const activeDocs = isMockState ? (mockState === 'empty' ? [] : docList) : realDocs
  const uploading = isMockState && mockState === 'uploading'
  const showEmptyState = isMockState ? mockState === 'empty' : !documentsQuery.isLoading && realDocs.length === 0
  const showLoadingState = !isMockState && documentsQuery.isLoading

  const chunksQuery = useGuideChunks(!isMockState && selectedChunk ? selectedChunk.id : null)
  const chunkPreviewRows = useMemo(() => {
    if (isMockState) {
      return chunkRows.map((chunk) => ({ key: chunk.path, path: chunk.path, tokens: chunk.tokens, rules: chunk.rules, content: chunk.text.join('\n\n') }))
    }
    return (chunksQuery.data ?? []).map((chunk) => ({
      key: chunk.id,
      path: chunk.path,
      tokens: chunk.tokenCount,
      rules: chunk.rules,
      content: chunk.content,
    }))
  }, [isMockState, chunksQuery.data])

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return

    const currentRetryTarget = retryTarget
    setRetryTarget(null)
    let retryApplied = false

    for (const file of Array.from(files)) {
      const parsed = guideFileSchema.safeParse(file)
      if (!parsed.success) {
        setLiveMessage(`${file.name}: ${parsed.error.issues[0]?.message ?? '올릴 수 없는 파일이에요.'}`)
        continue
      }

      const replaceDocumentId = !retryApplied && currentRetryTarget ? currentRetryTarget.id : undefined
      if (replaceDocumentId) retryApplied = true

      try {
        const uploaded = await uploadMutation.mutateAsync({ file, replaceDocumentId })
        if (isMockState) {
          setDocList((current) => [
            ...current,
            { id: uploaded.id, name: uploaded.name, status: 'processing', modified: formatRelativeTime(uploaded.modified) },
          ])
        } else {
          queryClient.invalidateQueries({ queryKey: guideDocumentsQueryKey() })
        }
        setLiveMessage(`${uploaded.name}을 올렸어요. 처리 중이에요.`)
      } catch (error) {
        const message = error instanceof Error ? error.message : '가이드 문서를 올리지 못했어요.'
        setLiveMessage(`${file.name}: ${message}`)
      }
    }
  }

  async function handleDelete() {
    if (!deleteDoc) return
    const target = deleteDoc
    setDeleteDoc(null)

    if (isMockState) {
      setDocList((current) => current.filter((doc) => doc.name !== target.name))
      setLiveMessage(`${target.name}을 삭제했어요.`)
      return
    }

    // DELETE 응답 이후 목록 GET까지 순차로 왕복하면 그사이 화면이 삭제 전 상태로
    // 남아있어 "삭제했는데 그대로 보인다"는 오해를 준다 — 캐시를 바로 지워서 체감
    // 지연을 없애고, 실패하면 스냅샷으로 되돌린다.
    const previousDocs = queryClient.getQueryData<GuideDocumentListItem[]>(guideDocumentsQueryKey())
    queryClient.setQueryData<GuideDocumentListItem[]>(guideDocumentsQueryKey(), (current) =>
      current?.filter((doc) => doc.id !== target.id)
    )

    try {
      await deleteMutation.mutateAsync(target.id)
      setLiveMessage(`${target.name}을 삭제했어요.`)
    } catch (error) {
      queryClient.setQueryData(guideDocumentsQueryKey(), previousDocs)
      const message = error instanceof Error ? error.message : '삭제하지 못했어요.'
      setLiveMessage(`${target.name}: ${message}`)
    } finally {
      queryClient.invalidateQueries({ queryKey: guideDocumentsQueryKey() })
    }
  }

  return <AppShell activeNav="가이드 관리">
    <div data-state={mockState}
 className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8">
      <PageHeader title="가이드 관리" description={guideSetName === DEFAULT_GUIDE_SET_NAME ? '컴포넌트를 생성할 때 참고할 디자인 가이드 문서를 관리해요. 지금 보이는 Sample DS는 GuideUI가 기본으로 제공하는 예시 가이드예요.' : '컴포넌트를 생성할 때 참고할 디자인 가이드 문서를 관리해요.'} actions={<><div className="flex items-center gap-2 text-sm text-fg-secondary">{isEditingName ? <><Input autoFocus value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveName(); if (e.key === 'Escape') setIsEditingName(false) }} aria-label="가이드 세트 이름" className="h-8 w-40" /><Button type="button" size="icon-sm" variant="ghost" aria-label="이름 저장" onClick={saveName}><Check aria-hidden="true" /></Button><Button type="button" size="icon-sm" variant="ghost" aria-label="이름 편집 취소" onClick={() => setIsEditingName(false)}><X aria-hidden="true" /></Button></> : <><button type="button" onClick={startEditingName} aria-label={`가이드 세트 이름 편집, 현재 이름 ${guideSetName}`} className="flex items-center gap-1.5 rounded-button px-2 py-1 -mx-2 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"><span className="font-medium text-fg-primary">{guideSetName}</span><Pencil aria-hidden="true" className="size-3.5 text-fg-brand" /></button><span>· 문서 {activeDocs.length}개</span></>}</div><Button type="button" className="bg-brand-600 text-fg-inverse hover:bg-brand-600/90" onClick={() => fileRef.current?.click()}><Upload aria-hidden="true" data-icon="inline-start" />문서 올리기</Button></>} />

      <section aria-labelledby="upload-title" className="flex flex-col gap-3"><h2 id="upload-title" className="sr-only">가이드 문서 올리기</h2><label
        htmlFor="guide-file"
        onDragOver={(event) => { event.preventDefault(); setIsDraggingOver(true) }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setIsDraggingOver(false)
          handleFiles(event.dataTransfer.files)
        }}
        className={cn(
          'group flex min-h-36 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-line-input bg-surface px-4 text-center focus-within:ring-2 focus-within:ring-line-focus focus-within:ring-offset-2 peer-focus-visible:ring-2 peer-focus-visible:ring-line-focus peer-focus-visible:ring-offset-2',
          isDraggingOver && 'border-brand-600 bg-brand-50',
        )}
      ><FileText aria-hidden="true" className="size-6 text-fg-muted" /><span className="text-base font-medium">Markdown(.md) 파일을 끌어다 놓거나 선택해 주세요</span><span className="text-sm text-fg-muted">파일당 1MB 이하 · 헤딩(#, ##) 기준으로 나눠 저장해요</span><input ref={fileRef} id="guide-file" type="file" accept=".md,text/markdown" multiple className="peer sr-only" onChange={(event) => handleFiles(event.target.files)} /></label></section>

      {showLoadingState && <section className="flex items-center gap-2 border border-line bg-surface p-6 text-sm text-fg-secondary" aria-live="polite"><Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />문서를 불러오고 있어요.</section>}

      {showEmptyState && <section className="flex flex-col gap-3 border border-line bg-surface p-6" aria-labelledby="empty-title"><h2 id="empty-title" className="text-base font-bold">아직 올린 가이드가 없어요.</h2><p className="text-sm text-fg-secondary">샘플 가이드로 먼저 체험해 보거나 팀 문서를 올려 주세요.</p><Button type="button" variant="outline" className="w-fit" onClick={() => router.push('/workspace')}>샘플 불러오기</Button></section>}

      {activeDocs.length > 0 && <section className="overflow-hidden rounded-card border border-line bg-surface" aria-labelledby="documents-title"><div className="flex items-center justify-between border-b border-line px-4 py-4"><h2 id="documents-title" className="text-base font-bold">문서 {activeDocs.length}개</h2><div aria-live="polite" className="text-sm text-fg-secondary">{liveMessage}</div></div>{uploading && <div className="flex items-center gap-3 border-b border-line px-4 py-3"><Progress aria-label="업로드 진행률" value={64} className="max-w-xs" /><span className="text-sm text-fg-secondary">업로드 중 64%</span></div>}
        <Table className="hidden md:table"><TableHeader><TableRow><TableHead>문서</TableHead><TableHead>상태</TableHead><TableHead>청크</TableHead><TableHead>규칙</TableHead><TableHead>마지막 수정</TableHead><TableHead><span className="sr-only">작업</span></TableHead></TableRow></TableHeader><TableBody>{activeDocs.map((doc) => <DocumentRow key={doc.id} doc={doc} onChunk={() => setSelectedChunk(doc)} onRetry={() => { setRetryTarget(doc); fileRef.current?.click() }} onDelete={() => setDeleteDoc(doc)} />)}</TableBody></Table>
        <div className="flex flex-col divide-y divide-line md:hidden">{activeDocs.map((doc) => <DocumentCard key={doc.id} doc={doc} onChunk={() => setSelectedChunk(doc)} onRetry={() => { setRetryTarget(doc); fileRef.current?.click() }} onDelete={() => setDeleteDoc(doc)} />)}</div>
      </section>}
    </div>

    <Sheet open={Boolean(selectedChunk)} onOpenChange={(open) => !open && setSelectedChunk(null)}><SheetContent side="right" className="w-full overflow-y-auto bg-surface sm:max-w-lg"><SheetHeader><SheetTitle>{selectedChunk?.name} 청크 {selectedChunk?.chunks}개</SheetTitle></SheetHeader><div className="flex flex-col gap-4 p-4">
      {!isMockState && chunksQuery.isLoading && <p className="text-sm text-fg-secondary">불러오는 중이에요.</p>}
      {!isMockState && chunksQuery.isError && <p className="text-sm text-danger-700">청크를 불러오지 못했어요.</p>}
      {chunkPreviewRows.map((chunk) => <article key={chunk.key} className="flex flex-col gap-3 border border-line p-4"><div className="flex items-start justify-between gap-4"><h3 className="text-sm font-bold">{chunk.path}</h3><span className="shrink-0 text-sm text-fg-muted">{chunk.tokens} 토큰</span></div><div className="flex flex-wrap gap-1">{chunk.rules.map((rule) => <span key={rule} className="rounded-full border border-line px-2 py-0.5 text-xs font-medium text-fg-secondary">{rule}</span>)}</div><div className="flex flex-col gap-2 text-sm text-fg-secondary"><ReactMarkdown remarkPlugins={[remarkGfm]} components={CHUNK_MARKDOWN_COMPONENTS}>{chunk.content}</ReactMarkdown></div></article>)}
    </div></SheetContent></Sheet>
    <Dialog open={Boolean(deleteDoc)} onOpenChange={(open) => !open && setDeleteDoc(null)}><DialogContent role="dialog" aria-modal="true" aria-labelledby="delete-title" showCloseButton={false}><DialogHeader><DialogTitle id="delete-title">{deleteDoc?.name}를 삭제할까요?</DialogTitle><DialogDescription>삭제하면 이 문서의 청크가 모두 지워지고, 이후 생성에 반영되지 않아요.</DialogDescription></DialogHeader><DialogFooter><Button type="button" variant="outline" onClick={() => setDeleteDoc(null)}>취소</Button><Button type="button" variant="destructive" onClick={handleDelete}>삭제하기</Button></DialogFooter><button type="button" aria-label="닫기" onClick={() => setDeleteDoc(null)} className="absolute right-2 top-1 rounded-button p-2 text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"><X aria-hidden="true" /></button></DialogContent></Dialog>
  </AppShell>
}

function DocumentRow({ doc, onChunk, onRetry, onDelete }: { doc: Doc; onChunk: () => void; onRetry: () => void; onDelete: () => void }) {
  return <TableRow><TableCell className="font-medium">{doc.name}</TableCell><TableCell><div className="flex flex-col gap-1"><StatusBadge status={doc.status} />{doc.status === 'failed' && <span className="max-w-xs text-sm text-danger-700">파일을 읽지 못했어요. 인코딩을 UTF-8로 바꿔 다시 올려 주세요.</span>}</div></TableCell><TableCell>{doc.chunks ? `청크 ${doc.chunks}개` : '—'}</TableCell><TableCell>{doc.rules ? `규칙 ${doc.rules}개` : '—'}</TableCell><TableCell className="text-sm text-fg-secondary">{doc.modified}</TableCell><TableCell><RowActions doc={doc} onChunk={onChunk} onRetry={onRetry} onDelete={onDelete} /></TableCell></TableRow>
}
function DocumentCard({ doc, onChunk, onRetry, onDelete }: { doc: Doc; onChunk: () => void; onRetry: () => void; onDelete: () => void }) { return <article className="flex flex-col gap-4 p-4"><div className="flex items-start justify-between gap-3"><div className="flex flex-col gap-2"><h3 className="font-medium">{doc.name}</h3><StatusBadge status={doc.status} /></div><span className="text-sm text-fg-secondary">{doc.modified}</span></div><div className="flex gap-4 text-sm text-fg-secondary"><span>{doc.chunks ? `청크 ${doc.chunks}개` : '청크 —'}</span><span>{doc.rules ? `규칙 ${doc.rules}개` : '규칙 —'}</span></div>{doc.status === 'failed' && <p className="text-sm text-danger-700">파일을 읽지 못했어요. 인코딩을 UTF-8로 바꿔 다시 올려 주세요.</p>}<RowActions doc={doc} onChunk={onChunk} onRetry={onRetry} onDelete={onDelete} /></article> }
function RowActions({ doc, onChunk, onRetry, onDelete }: { doc: Doc; onChunk: () => void; onRetry: () => void; onDelete: () => void }) { return <div className="flex items-center gap-2"><Button type="button" size={doc.status === 'failed' ? 'default' : 'sm'} variant={doc.status === 'failed' ? 'secondary' : 'ghost'} disabled={doc.status === 'processing'} onClick={doc.status === 'failed' ? onRetry : onChunk}>{doc.status === 'failed' ? '다시 올리기' : '청크 보기'}</Button><Button type="button" size="sm" variant="ghost" aria-label={`${doc.name} 삭제`} onClick={onDelete}><Trash2 aria-hidden="true" data-icon="inline-start" className="text-fg-brand" /></Button></div> }

export type { Doc }
