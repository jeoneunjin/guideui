import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generateText } from 'ai'
import { fetchImageSafely } from '@/lib/safe-image-fetch'
import { POST } from './route'

vi.mock('ai', () => ({ generateText: vi.fn() }))
vi.mock('@/lib/safe-image-fetch', () => ({ fetchImageSafely: vi.fn() }))

const mockGenerateText = vi.mocked(generateText)
const mockFetchImageSafely = vi.mocked(fetchImageSafely)

function mockResponseOnce(text: string) {
  mockGenerateText.mockResolvedValueOnce({ text } as never)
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
    mockFetchImageSafely.mockReset()
    mockFetchImageSafely.mockResolvedValue(null)
  })

  it('1차 응답이 화이트리스트를 지키면 재생성 없이 코드를 반환한다', async () => {
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ code: expect.stringContaining('<Button>확인</Button>') })
    expect(mockGenerateText).toHaveBeenCalledTimes(1)
  })

  it('1차는 위반, 2차는 통과하면 한 번만 재생성하고 2차 응답을 반환한다', async () => {
    mockResponseOnce(INVALID_CODE)
    mockResponseOnce(VALID_CODE)

    const res = await POST(request({ code: 'export default function X() {}', violations: [VIOLATION] }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ code: expect.stringContaining('<Button>확인</Button>') })
    expect(mockGenerateText).toHaveBeenCalledTimes(2)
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
})
