import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function queryBuilder(result: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {
    insert: vi.fn(() => builder),
    select: vi.fn(() => builder),
    update: vi.fn(() => builder),
    eq: vi.fn(() => Promise.resolve(result)),
    single: vi.fn(() => Promise.resolve(result)),
  }
  return builder
}

const mockFrom = vi.fn()
const mockCreateClient = vi.fn(() => ({ from: mockFrom }))

vi.mock('@supabase/supabase-js', () => ({ createClient: mockCreateClient }))

function request(ip?: string) {
  const headers = new Headers()
  if (ip) headers.set('x-forwarded-for', ip)
  return new Request('http://localhost/api/chat', { headers })
}

describe('getClientIp', () => {
  it('x-forwarded-for의 첫 값을 가져온다', async () => {
    const { getClientIp } = await import('./usage-log')
    expect(getClientIp(request('1.2.3.4, 5.6.7.8'))).toBe('1.2.3.4')
  })

  it('헤더가 없으면 null을 반환한다', async () => {
    const { getClientIp } = await import('./usage-log')
    expect(getClientIp(request())).toBeNull()
  })
})

describe('hashIp', () => {
  it('같은 IP는 같은 해시, 원본 문자열은 노출하지 않는다', async () => {
    const { hashIp } = await import('./usage-log')
    const hash = hashIp('1.2.3.4')
    expect(hash).toBe(hashIp('1.2.3.4'))
    expect(hash).not.toBe('1.2.3.4')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('recordAttempt / finalizeUsage', () => {
  beforeEach(() => {
    mockFrom.mockReset()
    mockCreateClient.mockClear()
  })

  afterEach(() => {
    vi.resetModules()
  })

  it('SUPABASE_URL·KEY가 없으면 recordAttempt는 null을 반환하고 insert하지 않는다', async () => {
    vi.doMock('@/lib/env', () => ({ env: {} }))
    const { recordAttempt } = await import('./usage-log')

    const id = await recordAttempt(request('1.2.3.4'), '/api/chat', null)

    expect(id).toBeNull()
    expect(mockCreateClient).not.toHaveBeenCalled()
  })

  it('설정돼 있으면 ip를 해시해서 insert하고 생성된 id를 반환한다', async () => {
    vi.doMock('@/lib/env', () => ({
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' },
    }))
    const builder = queryBuilder({ data: { id: 'row-1' }, error: null })
    mockFrom.mockReturnValue(builder)
    const { recordAttempt } = await import('./usage-log')

    const id = await recordAttempt(request('1.2.3.4'), '/api/chat', 'session-1')

    expect(id).toBe('row-1')
    expect(mockFrom).toHaveBeenCalledWith('usage_logs')
    const payload = (builder.insert as ReturnType<typeof vi.fn>).mock.calls[0][0]
    expect(payload).toMatchObject({ session_id: 'session-1', endpoint: '/api/chat', tokens: 0, ttft_ms: 0 })
    expect(payload.ip_hash).not.toBe('1.2.3.4')
    expect(payload.ip_hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('insert가 실패해도 예외를 던지지 않고 null을 반환한다', async () => {
    vi.doMock('@/lib/env', () => ({
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' },
    }))
    mockFrom.mockReturnValue(queryBuilder({ error: new Error('network error') }))
    const { recordAttempt } = await import('./usage-log')

    await expect(recordAttempt(request('1.2.3.4'), '/api/chat', null)).resolves.toBeNull()
  })

  it('id가 null이면 finalizeUsage는 아무 것도 하지 않는다', async () => {
    vi.doMock('@/lib/env', () => ({
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' },
    }))
    const { finalizeUsage } = await import('./usage-log')

    await finalizeUsage(null, { ttftMs: 100, tokens: 10 })

    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('id가 있으면 tokens/ttft_ms를 업데이트한다', async () => {
    vi.doMock('@/lib/env', () => ({
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' },
    }))
    const builder = queryBuilder({ error: null })
    mockFrom.mockReturnValue(builder)
    const { finalizeUsage } = await import('./usage-log')

    await finalizeUsage('row-1', { ttftMs: 500, tokens: 30 })

    expect(builder.update).toHaveBeenCalledWith({ tokens: 30, ttft_ms: 500 })
    expect(builder.eq).toHaveBeenCalledWith('id', 'row-1')
  })

  it('update가 실패해도 예외를 던지지 않는다', async () => {
    vi.doMock('@/lib/env', () => ({
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' },
    }))
    mockFrom.mockReturnValue(queryBuilder({ error: new Error('network error') }))
    const { finalizeUsage } = await import('./usage-log')

    await expect(finalizeUsage('row-1', { ttftMs: 500, tokens: 30 })).resolves.toBeUndefined()
  })
})
