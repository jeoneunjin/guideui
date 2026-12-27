import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildContentSecurityPolicy, generateNonce } from './csp'

describe('generateNonce', () => {
  it('매번 다른 base64 문자열을 만든다', () => {
    const a = generateNonce()
    const b = generateNonce()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/)
  })
})

describe('buildContentSecurityPolicy', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('script-src에 주어진 nonce를 싣는다', () => {
    const csp = buildContentSecurityPolicy('test-nonce')
    expect(csp).toContain("'nonce-test-nonce'")
  })

  it('Monaco·Sandpack·Supabase에 필요한 출처를 허용한다', () => {
    const csp = buildContentSecurityPolicy('n')
    expect(csp).toContain('https://cdn.jsdelivr.net')
    expect(csp).toContain('https://*.codesandbox.io')
    expect(csp).toContain('https://*.supabase.co')
    expect(csp).toContain('blob:')
  })

  it('프로덕션에서는 unsafe-eval을 넣지 않는다', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const csp = buildContentSecurityPolicy('n')
    expect(csp).not.toContain('unsafe-eval')
  })

  it('프로덕션이 아니면 React 디버깅용 unsafe-eval을 넣는다', () => {
    vi.stubEnv('NODE_ENV', 'development')
    const csp = buildContentSecurityPolicy('n')
    expect(csp).toContain('unsafe-eval')
  })
})
