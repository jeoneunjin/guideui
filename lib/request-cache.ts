import { createHash } from 'node:crypto'

// 더블클릭/네트워크 재시도 등으로 똑같은 요청이 짧은 시간 안에 중복되는 걸 줄여서
// 불필요한 모델 호출 비용을 아낀다. Vercel 서버리스 인스턴스마다 메모리가 따로라
// 인스턴스 간 공유는 안 되는 "최선 노력" 수준의 캐시 — 엄격한 중복 차단 보장은
// 아니고, 그 정도 보장이 필요한 기능이 아니다(#67 계획의 "의도적으로 다루지 않는
// 범위" 참고).
const TTL_MS = 15_000

const store = new Map<string, { value: unknown; expiresAt: number }>()

export function buildCacheKey(ipHash: string | null, endpoint: string, payload: unknown): string {
  const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  return `${ipHash ?? 'anon'}:${endpoint}:${hash}`
}

export function getCached<T>(key: string): T | null {
  const entry = store.get(key)
  if (!entry) return null
  if (entry.expiresAt < Date.now()) {
    store.delete(key)
    return null
  }
  return entry.value as T
}

export function setCached(key: string, value: unknown): void {
  store.set(key, { value, expiresAt: Date.now() + TTL_MS })
}
