import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lookup } from 'node:dns/promises'
import { fetchImageSafely, isPrivateOrReservedIp } from './safe-image-fetch'

vi.mock('node:dns/promises', () => ({ lookup: vi.fn() }))

const mockLookup = vi.mocked(lookup)

function imageResponse({
  body,
  contentType = 'image/png',
  contentLength,
  ok = true,
  status = 200,
}: {
  body?: Uint8Array
  contentType?: string | null
  contentLength?: string
  ok?: boolean
  status?: number
}) {
  const bytes = body ?? new Uint8Array([1, 2, 3])
  const headers = new Map<string, string>()
  if (contentType) headers.set('content-type', contentType)
  if (contentLength) headers.set('content-length', contentLength)
  return {
    ok,
    status,
    headers: { get: (k: string) => headers.get(k) ?? null },
    body: {
      getReader: () => {
        let done = false
        return {
          read: async () => {
            if (done) return { done: true, value: undefined }
            done = true
            return { done: false, value: bytes }
          },
          cancel: async () => {},
        }
      },
    },
  }
}

function redirectResponse(location: string | null, status = 302) {
  const headers = new Map<string, string>()
  if (location) headers.set('location', location)
  return { ok: false, status, headers: { get: (k: string) => headers.get(k) ?? null }, body: null }
}

describe('isPrivateOrReservedIp', () => {
  it('사설/예약 IPv4 대역을 막는다', () => {
    expect(isPrivateOrReservedIp('10.0.0.1', 4)).toBe(true)
    expect(isPrivateOrReservedIp('172.16.0.1', 4)).toBe(true)
    expect(isPrivateOrReservedIp('192.168.1.1', 4)).toBe(true)
    expect(isPrivateOrReservedIp('127.0.0.1', 4)).toBe(true)
    expect(isPrivateOrReservedIp('169.254.169.254', 4)).toBe(true)
  })

  it('공인 IPv4는 통과시킨다', () => {
    expect(isPrivateOrReservedIp('8.8.8.8', 4)).toBe(false)
  })

  it('사설/예약 IPv6 대역을 막는다', () => {
    expect(isPrivateOrReservedIp('::1', 6)).toBe(true)
    expect(isPrivateOrReservedIp('fc00::1', 6)).toBe(true)
    expect(isPrivateOrReservedIp('fe80::1', 6)).toBe(true)
  })
})

describe('fetchImageSafely', () => {
  beforeEach(() => {
    mockLookup.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('https가 아니면 거부한다', async () => {
    expect(await fetchImageSafely('http://example.com/x.png')).toBeNull()
    expect(mockLookup).not.toHaveBeenCalled()
  })

  it('URL 파싱에 실패하면 거부한다', async () => {
    expect(await fetchImageSafely('not a url')).toBeNull()
  })

  it('사설 IP로 리졸브되면 fetch 자체를 안 하고 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '127.0.0.1', family: 4 }] as never)
    const fetchMock = vi.mocked(fetch)

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('content-type이 image가 아니면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValue(imageResponse({ contentType: 'text/html' }) as never)

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
  })

  it('content-length 헤더가 상한을 넘으면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValue(imageResponse({ contentLength: String(10 * 1024 * 1024) }) as never)

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
  })

  it('실제 읽은 바이트가 상한을 넘으면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    const big = new Uint8Array(6 * 1024 * 1024)
    vi.mocked(fetch).mockResolvedValue(imageResponse({ body: big }) as never)

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
  })

  it('응답이 ok가 아니면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValue(imageResponse({ ok: false }) as never)

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
  })

  it('정상 케이스는 데이터와 mediaType을 반환한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    const bytes = new Uint8Array([9, 9, 9])
    vi.mocked(fetch).mockResolvedValue(imageResponse({ body: bytes, contentType: 'image/jpeg' }) as never)

    const result = await fetchImageSafely('https://example.com/x.jpg')

    expect(result).toEqual({ data: bytes, mediaType: 'image/jpeg' })
    expect(vi.mocked(fetch)).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ redirect: 'manual' }),
    )
  })

  it('fetch가 예외를 던지면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockRejectedValue(new Error('network error'))

    expect(await fetchImageSafely('https://example.com/x.png')).toBeNull()
  })

  it('안전한 리다이렉트는 목적지를 다시 검사한 뒤 따라가서 이미지를 가져온다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    const bytes = new Uint8Array([7, 7, 7])
    vi.mocked(fetch)
      .mockResolvedValueOnce(redirectResponse('https://cdn.example.com/real.jpg') as never)
      .mockResolvedValueOnce(imageResponse({ body: bytes, contentType: 'image/jpeg' }) as never)

    const result = await fetchImageSafely('https://example.com/placeholder')

    expect(result).toEqual({ data: bytes, mediaType: 'image/jpeg' })
    expect(mockLookup).toHaveBeenCalledWith('example.com', { all: true })
    expect(mockLookup).toHaveBeenCalledWith('cdn.example.com', { all: true })
  })

  it('리다이렉트 목적지가 사설 IP면 따라가지 않고 거부한다', async () => {
    mockLookup
      .mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }] as never)
      .mockResolvedValueOnce([{ address: '169.254.169.254', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValueOnce(redirectResponse('https://internal.example.com/x.png') as never)

    expect(await fetchImageSafely('https://example.com/placeholder')).toBeNull()
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
  })

  it('리다이렉트 응답에 location이 없으면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValueOnce(redirectResponse(null) as never)

    expect(await fetchImageSafely('https://example.com/placeholder')).toBeNull()
  })

  it('리다이렉트 홉 수가 상한을 넘으면 거부한다', async () => {
    mockLookup.mockResolvedValue([{ address: '8.8.8.8', family: 4 }] as never)
    vi.mocked(fetch).mockResolvedValue(redirectResponse('https://example.com/next') as never)

    expect(await fetchImageSafely('https://example.com/start')).toBeNull()
  })
})
