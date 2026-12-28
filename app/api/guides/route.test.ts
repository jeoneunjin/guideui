import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { findDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import { GET } from './route'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))
vi.mock('@/lib/rag/demo-guide-set', () => ({ findDemoGuideSetId: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)
const mockFindDemoGuideSetId = vi.mocked(findDemoGuideSetId)

describe('GET /api/guides', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
    mockFindDemoGuideSetId.mockReset()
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
