import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { checkRateLimit, DAILY_LIMITS } from './rate-limit'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)

function queryBuilder(result: { count?: number; error?: unknown }) {
  const builder: Record<string, unknown> & PromiseLike<typeof result> = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    then: (onFulfilled: (value: typeof result) => unknown) => Promise.resolve(result).then(onFulfilled),
  } as never
  return builder
}

function request(ip?: string) {
  const headers = new Headers()
  if (ip) headers.set('x-forwarded-for', ip)
  return new Request('http://localhost/api/chat', { headers })
}

describe('checkRateLimit', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
  })

  it('Supabase가 설정되지 않았으면 통과시킨다', async () => {
    mockCreateSupabaseAdminClient.mockReturnValue(null)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/chat', null)

    expect(result).toEqual({ allowed: true })
  })

  it('IP를 알 수 없으면 통과시킨다', async () => {
    mockCreateSupabaseAdminClient.mockReturnValue({} as never)

    const result = await checkRateLimit(request(), '/api/chat', null)

    expect(result).toEqual({ allowed: true })
  })

  it('IP 단독 한도 미만이면 통과시킨다', async () => {
    const mockFrom = vi.fn(() => queryBuilder({ count: DAILY_LIMITS['/api/chat'].perIp - 1, error: null }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/chat', null)

    expect(result).toEqual({ allowed: true })
  })

  it('IP 단독 한도를 넘으면 차단한다', async () => {
    const mockFrom = vi.fn(() => queryBuilder({ count: DAILY_LIMITS['/api/chat'].perIp, error: null }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/chat', null)

    expect(result.allowed).toBe(false)
  })

  it('IP 한도는 안 넘었지만 (IP,세션) 조합 한도를 넘으면 차단한다', async () => {
    const mockFrom = vi
      .fn()
      .mockReturnValueOnce(queryBuilder({ count: 1, error: null }))
      .mockReturnValueOnce(queryBuilder({ count: DAILY_LIMITS['/api/chat'].perIpSession, error: null }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/chat', 'session-1')

    expect(result.allowed).toBe(false)
  })

  it('sessionId가 없으면 세션 조합 쿼리를 하지 않는다', async () => {
    const mockFrom = vi.fn(() => queryBuilder({ count: 1, error: null }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    await checkRateLimit(request('1.2.3.4'), '/api/chat', null)

    expect(mockFrom).toHaveBeenCalledTimes(1)
  })

  it('쿼리가 실패해도 예외를 던지지 않고 통과시킨다', async () => {
    const mockFrom = vi.fn(() => queryBuilder({ error: new Error('network error') }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/chat', null)

    expect(result).toEqual({ allowed: true })
  })

  it('/api/fix는 /api/chat과 별도 한도를 쓴다', async () => {
    const mockFrom = vi.fn(() => queryBuilder({ count: DAILY_LIMITS['/api/fix'].perIp, error: null }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from: mockFrom } as never)

    const result = await checkRateLimit(request('1.2.3.4'), '/api/fix', null)

    expect(result.allowed).toBe(false)
    expect(mockFrom).toHaveBeenCalledWith('usage_logs')
  })
})
