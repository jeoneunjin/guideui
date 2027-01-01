import { beforeEach, describe, expect, it, vi } from 'vitest'
import { embed } from 'ai'
import { GUIDE_QUERY_EMBEDDING_PROVIDER_OPTIONS } from '@/lib/llm'
import { searchGuideChunks } from './search'

vi.mock('ai', () => ({ embed: vi.fn() }))

const mockEmbed = vi.mocked(embed)

function supabaseStub(rpc: ReturnType<typeof vi.fn>) {
  return { rpc } as never
}

describe('searchGuideChunks', () => {
  beforeEach(() => {
    mockEmbed.mockReset()
  })

  it('질의를 임베딩해서 match_guide_chunks를 호출하고 결과를 camelCase로 매핑한다', async () => {
    mockEmbed.mockResolvedValue({ embedding: [0.1, 0.2] } as never)
    const rpc = vi.fn(() =>
      Promise.resolve({
        data: [{ id: 1, document_id: 'doc-1', document_title: 'button.md', heading_path: 'Button > 색상', content: '주 버튼은 brand-600', similarity: 0.8 }],
        error: null,
      }),
    )

    const result = await searchGuideChunks(supabaseStub(rpc), 'guide-set-1', '버튼 색상', 5, 0.5)

    expect(result).toEqual([
      { id: 1, documentId: 'doc-1', documentTitle: 'button.md', headingPath: 'Button > 색상', content: '주 버튼은 brand-600', similarity: 0.8 },
    ])
    expect(mockEmbed).toHaveBeenCalledWith(expect.objectContaining({ value: '버튼 색상', providerOptions: GUIDE_QUERY_EMBEDDING_PROVIDER_OPTIONS }))
    expect(rpc).toHaveBeenCalledWith('match_guide_chunks', {
      query_embedding: [0.1, 0.2],
      filter_guide_set_id: 'guide-set-1',
      match_count: 5,
      match_threshold: 0.5,
    })
  })

  it('matchThreshold를 안 넘기면 match_threshold 키 자체를 안 보낸다', async () => {
    mockEmbed.mockResolvedValue({ embedding: [] } as never)
    const rpc = vi.fn(() => Promise.resolve({ data: [], error: null }))

    await searchGuideChunks(supabaseStub(rpc), 'guide-set-1', '질의')

    expect(rpc).toHaveBeenCalledWith('match_guide_chunks', {
      query_embedding: [],
      filter_guide_set_id: 'guide-set-1',
      match_count: 5,
    })
  })

  it('data가 null이면 빈 배열을 반환한다', async () => {
    mockEmbed.mockResolvedValue({ embedding: [] } as never)
    const rpc = vi.fn(() => Promise.resolve({ data: null, error: null }))

    const result = await searchGuideChunks(supabaseStub(rpc), 'guide-set-1', '질의')

    expect(result).toEqual([])
  })

  it('rpc가 에러를 반환하면 throw한다', async () => {
    mockEmbed.mockResolvedValue({ embedding: [] } as never)
    const rpc = vi.fn(() => Promise.resolve({ data: null, error: new Error('rpc failed') }))

    await expect(searchGuideChunks(supabaseStub(rpc), 'guide-set-1', '질의')).rejects.toThrow('rpc failed')
  })
})
