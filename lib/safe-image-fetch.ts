import { lookup } from 'node:dns/promises'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const FETCH_TIMEOUT_MS = 5000

// 10/8, 172.16/12, 192.168/16, 127/8, 169.254/16(링크 로컬·클라우드 메타데이터),
// 0.0.0.0/8. 호스트명이 아니라 실제 리졸브된 IP를 검사해야 DNS 리바인딩을 막을 수 있다.
function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true
  const [a, b] = parts
  if (a === 10) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 0) return true
  return false
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase()
  if (normalized === '::1') return true
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true // fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9')) return true // fe80::/10
  if (normalized.startsWith('fea') || normalized.startsWith('feb')) return true
  if (normalized.startsWith('::ffff:')) return isPrivateOrReservedIpv4(normalized.slice(7))
  return false
}

export function isPrivateOrReservedIp(ip: string, family: number): boolean {
  return family === 6 ? isPrivateOrReservedIpv6(ip) : isPrivateOrReservedIpv4(ip)
}

// AI가 생성한 코드에 박힌 URL을 서버가 그대로 fetch하는 건 SSRF 위험이라, 신뢰
// 경계로 보고 안전장치를 둔다(#22/#47/#53과 같은 원칙). 검증 실패 시 예외를 던지지
// 않고 항상 null을 반환 — 호출부가 기존 텍스트 추론 경로로 조용히 폴백하게 한다.
export async function fetchImageSafely(rawUrl: string): Promise<{ data: Uint8Array; mediaType: string } | null> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null

  let addresses: { address: string; family: number }[]
  try {
    addresses = await lookup(url.hostname, { all: true })
  } catch {
    return null
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateOrReservedIp(a.address, a.family))) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { redirect: 'error', signal: controller.signal })
    if (!res.ok || !res.body) return null

    const contentType = res.headers.get('content-type')
    if (!contentType || !contentType.startsWith('image/')) return null

    const contentLength = res.headers.get('content-length')
    if (contentLength && Number(contentLength) > MAX_IMAGE_BYTES) return null

    const chunks: Uint8Array[] = []
    let total = 0
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel()
        return null
      }
      chunks.push(value)
    }

    const data = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      data.set(chunk, offset)
      offset += chunk.byteLength
    }
    return { data, mediaType: contentType }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}
