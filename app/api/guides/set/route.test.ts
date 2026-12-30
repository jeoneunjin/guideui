import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getOrCreateDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import { GET, PATCH } from './route'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))
vi.mock('@/lib/rag/demo-guide-set', () => ({ getOrCreateDemoGuideSetId: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)
const mockGetOrCreateDemoGuideSetId = vi.mocked(getOrCreateDemoGuideSetId)

describe('GET /api/guides/set', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
    mockGetOrCreateDemoGuideSetId.mockReset()
  })

  it('가이드 세트의 id/name을 반환한다', async () => {
    mockGetOrCreateDemoGuideSetId.mockResolvedValue('set-1')
    const single = vi.fn(() => Promise.resolve({ data: { id: 'set-1', name: 'Sample DS' }, error: null }))
    const eq = vi.fn(() => ({ single }))
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'set-1', name: 'Sample DS' })
  })

  it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockGetOrCreateDemoGuideSetId.mockResolvedValue('set-1')
    const single = vi.fn(() => Promise.resolve({ data: null, error: new Error('connection timed out') }))
    const eq = vi.fn(() => ({ single }))
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await GET()

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
    consoleErrorSpy.mockRestore()
  })
})

describe('PATCH /api/guides/set', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
    mockGetOrCreateDemoGuideSetId.mockReset()
  })

  it('빈 이름은 400으로 거절한다', async () => {
    const res = await PATCH(new Request('http://localhost/api/guides/set', { method: 'PATCH', body: JSON.stringify({ name: '  ' }) }))

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: '이름을 입력해 주세요.' })
    expect(mockGetOrCreateDemoGuideSetId).not.toHaveBeenCalled()
  })

  it('이름을 공백 제거 후 저장한다', async () => {
    mockGetOrCreateDemoGuideSetId.mockResolvedValue('set-1')
    const update = vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: null })) }))
    const from = vi.fn(() => ({ update }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await PATCH(new Request('http://localhost/api/guides/set', { method: 'PATCH', body: JSON.stringify({ name: '  금융권 가이드  ' }) }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'set-1', name: '금융권 가이드' })
    expect(update).toHaveBeenCalledWith({ name: '금융권 가이드' })
  })

  it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockGetOrCreateDemoGuideSetId.mockResolvedValue('set-1')
    const update = vi.fn(() => ({ eq: vi.fn(() => Promise.resolve({ error: new Error('connection timed out') })) }))
    const from = vi.fn(() => ({ update }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await PATCH(new Request('http://localhost/api/guides/set', { method: 'PATCH', body: JSON.stringify({ name: '금융권 가이드' }) }))

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
    consoleErrorSpy.mockRestore()
  })
})
