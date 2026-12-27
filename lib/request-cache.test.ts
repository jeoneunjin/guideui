import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCacheKey, getCached, setCached } from './request-cache'

describe('request-cache', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('같은 ip/endpoint/payload면 같은 키를 만든다', () => {
    const key1 = buildCacheKey('hash-1', '/api/chat', { a: 1 })
    const key2 = buildCacheKey('hash-1', '/api/chat', { a: 1 })
    expect(key1).toBe(key2)
  })

  it('payload가 다르면 다른 키를 만든다', () => {
    const key1 = buildCacheKey('hash-1', '/api/chat', { a: 1 })
    const key2 = buildCacheKey('hash-1', '/api/chat', { a: 2 })
    expect(key1).not.toBe(key2)
  })

  it('저장 직후엔 조회된다', () => {
    const key = buildCacheKey('hash-1', '/api/chat', { a: 1 })
    setCached(key, 'hello')
    expect(getCached(key)).toBe('hello')
  })

  it('없는 키는 null을 반환한다', () => {
    expect(getCached('no-such-key')).toBeNull()
  })

  it('TTL이 지나면 null을 반환하고 항목을 지운다', () => {
    const key = buildCacheKey('hash-1', '/api/chat', { a: 1 })
    setCached(key, 'hello')
    vi.advanceTimersByTime(20_000)
    expect(getCached(key)).toBeNull()
    expect(getCached(key)).toBeNull()
  })
})
