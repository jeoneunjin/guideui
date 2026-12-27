import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateText } from 'ai'
import { after } from 'next/server'
import { fetchImageSafely } from '@/lib/safe-image-fetch'
import { recordAttempt, finalizeUsage } from '@/lib/usage-log'
import { checkRateLimit } from '@/lib/rate-limit'
import { getCached, setCached } from '@/lib/request-cache'
import { POST } from './route'

vi.mock('ai', () => ({ generateText: vi.fn() }))
vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>()
  return { ...actual, after: vi.fn((cb: () => void) => cb()) }
})
vi.mock('@/lib/safe-image-fetch', () => ({ fetchImageSafely: vi.fn() }))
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

const mockGenerateText = vi.mocked(generateText)
const mockAfter = vi.mocked(after)
const mockFetchImageSafely = vi.mocked(fetchImageSafely)
const mockRecordAttempt = vi.mocked(recordAttempt)
const mockFinalizeUsage = vi.mocked(finalizeUsage)
const mockCheckRateLimit = vi.mocked(checkRateLimit)
const mockGetCached = vi.mocked(getCached)
const mockSetCached = vi.mocked(setCached)

function mockResponseOnce(text: string) {
  mockGenerateText.mockResolvedValueOnce({ text, usage: { inputTokens: 10, outputTokens: 20 } } as never)
}

function request(body: unknown) {
  return new Request('http://localhost/api/fix', {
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

const VIOLATION = {
  id: 'image-alt',
  impact: 'critical' as const,
  help: 'Images must have alternative text',
  helpUrl: 'https://dequeuniversity.com/rules/axe/4.13/image-alt',
  nodes: [{ html: '<img src="x.png" data-loc="9"/>', target: ['img'] }],
}

describe('POST /api/fix', () => {
  beforeEach(() => {
    mockGenerateText.mockReset()
    mockAfter.mockClear()
    mockFetchImageSafely.mockReset()
    mockFetchImageSafely.mockResolvedValue(null)
    mockRecordAttempt.mockReset().mockResolvedValue('attempt-1')
    mockFinalizeUsage.mockReset().mockResolvedValue(undefined)
    mockCheckRateLimit.mockReset().mockResolvedValue({ allowed: true })
    mockGetCached.mockReset().mockReturnValue(null)
    mockSetCached.mockReset()
  })

  it('1차 응답이 화이트리스트를 지키면 재생성 없이 코드를 반환한다', async () => {
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ code: expect.stringContaining('<Button>확인</Button>') })
    expect(mockGenerateText).toHaveBeenCalledTimes(1)
    expect(mockFinalizeUsage).toHaveBeenCalledWith('attempt-1', expect.objectContaining({ tokens: 30 }))
  })

  it('1차는 위반, 2차는 통과하면 한 번만 재생성하고 2차 응답을 반환한다', async () => {
    mockResponseOnce(INVALID_CODE)
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ code: expect.stringContaining('<Button>확인</Button>') })
    expect(mockGenerateText).toHaveBeenCalledTimes(2)
    expect(mockFinalizeUsage).toHaveBeenCalledWith('attempt-1', expect.objectContaining({ tokens: 60 }))
  })

  it('1차·2차 모두 위반하면 422와 사유를 반환한다', async () => {
    mockResponseOnce(INVALID_CODE)
    mockResponseOnce(INVALID_CODE)

    const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({
      error: '허용되지 않은 코드가 반복 생성됐어요. 다시 시도해 주세요.',
      reason: 'disallowed-import',
    })
    expect(mockGenerateText).toHaveBeenCalledTimes(2)
  })

  it('violations가 빈 배열이면 400을 반환한다', async () => {
    const res = await POST(request({ code: 'export default function X() {}', violations: [] }))
    expect(res.status).toBe(400)
  })

  it('code가 비어있으면 400을 반환한다', async () => {
    const res = await POST(request({ code: '', violations: [VIOLATION] }))
    expect(res.status).toBe(400)
  })

  it('요청 본문이 JSON이 아니면 400을 반환한다', async () => {
    const res = await POST(new Request('http://localhost/api/fix', { method: 'POST', body: 'not json' }))
    expect(res.status).toBe(400)
  })

  it('이미지 fetch가 실패(null)하면 기존처럼 문자열 content만 보낸다', async () => {
    mockResponseOnce(VALID_CODE)

    await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(mockFetchImageSafely).toHaveBeenCalledWith('x.png')
    const firstCall = mockGenerateText.mock.calls[0][0]
    expect(firstCall.messages?.[0]).toEqual({ role: 'user', content: '위 위반을 전부 고쳐주세요.' })
  })

  it('이미지 fetch가 성공하면 messages에 file 파트가 포함된다', async () => {
    const imageData = new Uint8Array([1, 2, 3])
    mockFetchImageSafely.mockResolvedValue({ data: imageData, mediaType: 'image/png' })
    mockResponseOnce(VALID_CODE)

    await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    const firstCall = mockGenerateText.mock.calls[0][0]
    const content = firstCall.messages?.[0]?.content
    expect(Array.isArray(content)).toBe(true)
    expect(content).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'file', mediaType: 'image/png', data: imageData })]),
    )
  })

  describe('호출 제한·캐시·입력 상한 (#67)', () => {
    it('캐시 히트면 모델을 부르지 않고 캐시된 코드를 즉시 반환한다', async () => {
      mockGetCached.mockReturnValue(VALID_CODE)

      const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ code: VALID_CODE })
      expect(mockGenerateText).not.toHaveBeenCalled()
      expect(mockCheckRateLimit).not.toHaveBeenCalled()
    })

    it('호출 제한에 걸리면 429와 안내 메시지를 반환한다', async () => {
      mockCheckRateLimit.mockResolvedValue({ allowed: false, message: '오늘 사용 가능한 횟수를 다 썼어요. 내일 다시 시도해 주세요.' })

      const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

      expect(res.status).toBe(429)
      expect(mockGenerateText).not.toHaveBeenCalled()
    })

    it('입력이 너무 길면 413을 반환한다', async () => {
      const hugeCode = 'a'.repeat(100_000)

      const res = await POST(request({ code: hugeCode, violations: [VIOLATION] }))

      expect(res.status).toBe(413)
      expect(mockGenerateText).not.toHaveBeenCalled()
    })

    it('X-Session-Id 헤더를 checkRateLimit·recordAttempt에 그대로 전달한다', async () => {
      mockResponseOnce(VALID_CODE)
      const req = new Request('http://localhost/api/fix', {
        method: 'POST',
        headers: { 'X-Session-Id': 'session-1' },
        body: JSON.stringify({ code: 'export default function X() {}', violations: [VIOLATION] }),
      })

      await POST(req)

      expect(mockCheckRateLimit).toHaveBeenCalledWith(expect.anything(), '/api/fix', 'session-1')
      expect(mockRecordAttempt).toHaveBeenCalledWith(expect.anything(), '/api/fix', 'session-1')
    })

    it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockGenerateText.mockImplementationOnce(() => {
        throw new Error('ECONNREFUSED: internal gemini sdk detail')
      })

      const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
      expect(consoleErrorSpy).toHaveBeenCalled()
      consoleErrorSpy.mockRestore()
    })
  })
})
