import { beforeEach, describe, expect, it, vi } from 'vitest'
import { streamText } from 'ai'
import { after } from 'next/server'
import { recordAttempt, finalizeUsage } from '@/lib/usage-log'
import { checkRateLimit } from '@/lib/rate-limit'
import { getCached, setCached } from '@/lib/request-cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { findDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import { searchGuideChunks, GUIDELINE_INJECTION_MATCH_THRESHOLD, GUIDELINE_INJECTION_MATCH_COUNT } from '@/lib/rag/search'
import { POST } from './route'

vi.mock('ai', () => ({ streamText: vi.fn() }))
vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>()
  return { ...actual, after: vi.fn((cb: () => void) => cb()) }
})
vi.mock('@/lib/usage-log', () => ({
  recordAttempt: vi.fn(),
  finalizeUsage: vi.fn(),
  getClientIp: vi.fn(() => null),
  hashIp: vi.fn((ip: string) => `hashed-${ip}`),
}))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn() }))
vi.mock('@/lib/request-cache', () => ({
  buildCacheKey: vi.fn(() => 'cache-key'),
  getCached: vi.fn(),
  setCached: vi.fn(),
}))
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))
vi.mock('@/lib/rag/demo-guide-set', () => ({ findDemoGuideSetId: vi.fn() }))
vi.mock('@/lib/rag/search', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rag/search')>()
  return { ...actual, searchGuideChunks: vi.fn() }
})

const mockStreamText = vi.mocked(streamText)
const mockAfter = vi.mocked(after)
const mockRecordAttempt = vi.mocked(recordAttempt)
const mockFinalizeUsage = vi.mocked(finalizeUsage)
const mockCheckRateLimit = vi.mocked(checkRateLimit)
const mockGetCached = vi.mocked(getCached)
const mockSetCached = vi.mocked(setCached)
const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)
const mockFindDemoGuideSetId = vi.mocked(findDemoGuideSetId)
const mockSearchGuideChunks = vi.mocked(searchGuideChunks)

function mockResponseOnce(text: string) {
  mockStreamText.mockReturnValueOnce({
    textStream: (async function* () {
      yield text
    })(),
    usage: Promise.resolve({ inputTokens: 10, outputTokens: 20 }),
  } as never)
}

function request(body: unknown) {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

const VALID_CODE = `\`\`\`tsx
import { Button } from './components/ui/button'

export default function GeneratedComponent() {
  return <Button>확인</Button>
}
\`\`\``

const INVALID_CODE = `\`\`\`tsx
import { Icon } from 'lucide-react'

export default function GeneratedComponent() {
  return <Icon />
}
\`\`\``

describe('POST /api/chat', () => {
  beforeEach(() => {
    mockStreamText.mockReset()
    mockAfter.mockClear()
    mockRecordAttempt.mockReset().mockResolvedValue('attempt-1')
    mockFinalizeUsage.mockReset().mockResolvedValue(undefined)
    mockCheckRateLimit.mockReset().mockResolvedValue({ allowed: true })
    mockGetCached.mockReset().mockReturnValue(null)
    mockSetCached.mockReset()
    mockCreateSupabaseAdminClient.mockReset()
    mockFindDemoGuideSetId.mockReset()
    mockSearchGuideChunks.mockReset()
  })

  it('1차 응답이 화이트리스트를 지키면 재생성 없이 그대로 스트리밍 반환한다', async () => {
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
    // Supabase 키가 없는 테스트 환경이라 가이드 검색이 빈 배열로 폴백해야 함(#47/#48).
    expect(res.headers.get('X-Guideline-Sources')).toBe(Buffer.from('[]', 'utf-8').toString('base64'))
    expect(await res.text()).toBe(VALID_CODE)
    expect(mockStreamText).toHaveBeenCalledTimes(1)
    expect(mockAfter).toHaveBeenCalledTimes(1)
    expect(mockFinalizeUsage).toHaveBeenCalledWith('attempt-1', expect.objectContaining({ tokens: 30 }))
    expect(mockSetCached).toHaveBeenCalledWith('cache-key', expect.objectContaining({ text: VALID_CODE }))
  })

  it('1차는 위반, 2차는 통과하면 한 번만 재생성하고 2차 응답을 스트리밍 반환한다', async () => {
    mockResponseOnce(INVALID_CODE)
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

    expect(res.status).toBe(200)
    expect(await res.text()).toBe(VALID_CODE)
    expect(mockStreamText).toHaveBeenCalledTimes(2)
    // 1차·2차 모두 실제 토큰을 쓰므로 합산돼야 함(30 + 30)
    expect(mockFinalizeUsage).toHaveBeenCalledWith('attempt-1', expect.objectContaining({ tokens: 60 }))
  })

  it('1차·2차 모두 위반하면 422와 사유를 반환한다', async () => {
    mockResponseOnce(INVALID_CODE)
    mockResponseOnce(INVALID_CODE)

    const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({
      error: '허용되지 않은 코드가 반복 생성됐어요. 다시 시도해 주세요.',
      reason: 'disallowed-import',
    })
    expect(mockStreamText).toHaveBeenCalledTimes(2)
    expect(mockFinalizeUsage).toHaveBeenCalledWith('attempt-1', expect.objectContaining({ tokens: 60 }))
  })

  it('메시지가 10개보다 많으면 최근 10개만 모델에 보낸다', async () => {
    mockResponseOnce(VALID_CODE)

    const messages = Array.from({ length: 14 }, (_, i) => ({
      role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `메시지 ${i}`,
    }))

    await POST(request({ messages }))

    const sentMessages = mockStreamText.mock.calls[0][0].messages
    expect(sentMessages).toHaveLength(10)
    expect(sentMessages).toEqual(messages.slice(-10))
  })

  describe('호출 제한·캐시·입력 상한 (#67)', () => {
    it('캐시 히트면 모델을 부르지 않고 캐시된 응답을 즉시 반환한다', async () => {
      mockGetCached.mockReturnValue({ text: VALID_CODE, guidelineSources: [] })

      const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

      expect(res.status).toBe(200)
      expect(await res.text()).toBe(VALID_CODE)
      expect(mockStreamText).not.toHaveBeenCalled()
      expect(mockCheckRateLimit).not.toHaveBeenCalled()
      expect(mockRecordAttempt).not.toHaveBeenCalled()
    })

    it('호출 제한에 걸리면 429와 안내 메시지를 반환하고 모델을 부르지 않는다', async () => {
      mockCheckRateLimit.mockResolvedValue({ allowed: false, message: '오늘 사용 가능한 횟수를 다 썼어요. 내일 다시 시도해 주세요.' })

      const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

      expect(res.status).toBe(429)
      expect(await res.json()).toEqual({ error: '오늘 사용 가능한 횟수를 다 썼어요. 내일 다시 시도해 주세요.' })
      expect(mockStreamText).not.toHaveBeenCalled()
    })

    it('입력이 너무 길면 413을 반환하고 모델을 부르지 않는다', async () => {
      const hugeCode = 'a'.repeat(100_000)

      const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }], currentCode: hugeCode }))

      expect(res.status).toBe(413)
      expect(mockStreamText).not.toHaveBeenCalled()
      expect(mockCheckRateLimit).toHaveBeenCalled()
    })

    it('X-Session-Id 헤더를 checkRateLimit·recordAttempt에 그대로 전달한다', async () => {
      mockResponseOnce(VALID_CODE)
      const req = new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'X-Session-Id': 'session-1' },
        body: JSON.stringify({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }),
      })

      await POST(req)

      expect(mockCheckRateLimit).toHaveBeenCalledWith(expect.anything(), '/api/chat', 'session-1')
      expect(mockRecordAttempt).toHaveBeenCalledWith(expect.anything(), '/api/chat', 'session-1')
    })

    it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockStreamText.mockImplementationOnce(() => {
        throw new Error('ECONNREFUSED: internal gemini sdk detail')
      })

      const res = await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
      expect(consoleErrorSpy).toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })

  describe('guideEnabled 토글', () => {
    it('guideEnabled: false면 가이드 검색 자체를 시도하지 않는다', async () => {
      mockCreateSupabaseAdminClient.mockReturnValue({} as never)
      mockFindDemoGuideSetId.mockResolvedValue(null)
      mockResponseOnce(VALID_CODE)

      await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }], guideEnabled: false }))

      expect(mockFindDemoGuideSetId).not.toHaveBeenCalled()
    })

    it('guideEnabled: true(또는 생략)면 가이드 검색을 시도한다', async () => {
      mockCreateSupabaseAdminClient.mockReturnValue({} as never)
      mockFindDemoGuideSetId.mockResolvedValue(null)
      mockResponseOnce(VALID_CODE)

      await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

      expect(mockFindDemoGuideSetId).toHaveBeenCalledTimes(1)
    })

    it('검색할 때 느슨한 GUIDELINE_INJECTION_MATCH_THRESHOLD를 넘긴다', async () => {
      mockCreateSupabaseAdminClient.mockReturnValue({} as never)
      mockFindDemoGuideSetId.mockResolvedValue('guide-set-1')
      mockSearchGuideChunks.mockResolvedValue([])
      mockResponseOnce(VALID_CODE)

      await POST(request({ messages: [{ role: 'user', content: '버튼 만들어줘' }] }))

      expect(mockSearchGuideChunks).toHaveBeenCalledWith(
        {},
        'guide-set-1',
        '버튼 만들어줘',
        GUIDELINE_INJECTION_MATCH_COUNT,
        GUIDELINE_INJECTION_MATCH_THRESHOLD,
      )
    })
  })
})
