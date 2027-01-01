import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { findDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import { GET } from './route'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))
vi.mock('@/lib/rag/demo-guide-set', () => ({ findDemoGuideSetId: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)
const mockFindDemoGuideSetId = vi.mocked(findDemoGuideSetId)

function supabaseStub({
  documents,
  documentsError,
  chunks,
  chunksError,
}: {
  documents: { id: string; title: string; status: string; created_at: string }[]
  documentsError?: Error
  chunks?: { document_id: string; content: string }[]
  chunksError?: Error
}) {
  const from = vi.fn((table: string) => {
    if (table === 'guide_documents') {
      const order = vi.fn(() => Promise.resolve({ data: documentsError ? null : documents, error: documentsError ?? null }))
      const eq = vi.fn(() => ({ order }))
      const select = vi.fn(() => ({ eq }))
      return { select }
    }
    if (table === 'guide_chunks') {
      const inFn = vi.fn(() => Promise.resolve({ data: chunksError ? null : (chunks ?? []), error: chunksError ?? null }))
      const select = vi.fn(() => ({ in: inFn }))
      return { select }
    }
    throw new Error(`unexpected table: ${table}`)
  })
  return { from } as never
}

describe('GET /api/guides', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
    mockFindDemoGuideSetId.mockReset()
  })

  it('가이드 세트가 없으면 빈 배열을 반환한다', async () => {
    mockFindDemoGuideSetId.mockResolvedValue(null)
    mockCreateSupabaseAdminClient.mockReturnValue(supabaseStub({ documents: [] }))

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it('문서가 0개면 빈 배열을 반환한다(청크 조회는 건너뛴다)', async () => {
    mockFindDemoGuideSetId.mockResolvedValue('guide-set-1')
    mockCreateSupabaseAdminClient.mockReturnValue(supabaseStub({ documents: [] }))

    const res = await GET()

    expect(await res.json()).toEqual([])
  })

  it('문서별 청크 개수·규칙 id(중복 제거)를 계산해 반환한다', async () => {
    mockFindDemoGuideSetId.mockResolvedValue('guide-set-1')
    mockCreateSupabaseAdminClient.mockReturnValue(
      supabaseStub({
        documents: [
          { id: 'doc-1', title: 'button.md', status: 'ready', created_at: '2027-01-01T00:00:00Z' },
          { id: 'doc-2', title: 'card.md', status: 'processing', created_at: '2027-01-02T00:00:00Z' },
        ],
        chunks: [
          { document_id: 'doc-1', content: '주 버튼은 BTN-01을 따릅니다.' },
          { document_id: 'doc-1', content: '색상은 BTN-01, CLR-02를 참고하세요.' },
        ],
      }),
    )

    const res = await GET()

    expect(await res.json()).toEqual([
      { id: 'doc-1', name: 'button.md', status: 'ready', chunks: 2, rules: 2, modified: '2027-01-01T00:00:00Z' },
      { id: 'doc-2', name: 'card.md', status: 'processing', chunks: null, rules: null, modified: '2027-01-02T00:00:00Z' },
    ])
  })

  it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockFindDemoGuideSetId.mockResolvedValue('guide-set-1')
    const order = vi.fn(() => Promise.resolve({ data: null, error: new Error('relation "guide_documents" does not exist') }))
    const eq = vi.fn(() => ({ order }))
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await GET()

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
    expect(consoleErrorSpy).toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })
})
