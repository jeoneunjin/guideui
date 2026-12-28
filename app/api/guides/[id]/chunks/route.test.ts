import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { GET } from './route'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)

function ctx(id: string) {
  return { params: Promise.resolve({ id }) }
}

describe('GET /api/guides/[id]/chunks', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
  })

  it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const order = vi.fn(() => Promise.resolve({ data: null, error: new Error('permission denied for table guide_chunks') }))
    const eq = vi.fn(() => ({ order }))
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await GET(new Request('http://localhost/api/guides/doc-1/chunks'), ctx('doc-1') as never)

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
    expect(consoleErrorSpy).toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })
})
