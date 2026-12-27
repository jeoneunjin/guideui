import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getClientIp, hashIp } from '@/lib/usage-log'

// 위협 모델(#67): 이 서비스는 로그인 없이 공개되는 포트폴리오 데모라 "봇이 공개 API를
// 무제한으로 두드리는 것"을 막는 게 목적이고, "모든 어뷰징을 완벽히 차단"하는 게
// 목적이 아니다. 그래서 IP 해시를 1차(실질적) 방어선으로 쓰고, 클라이언트가 보내는
// 세션 id는 같은 공유망(사내망 등)의 여러 사용자가 한 묶음으로 차단되는 걸 완화하는
// 보조 장치로만 쓴다(세션 id는 쿠키 삭제로 쉽게 새로 받을 수 있어 그 자체로는 약한
// 방어 — 그래서 IP 단독 한도보다 더 느슨하게 잡지 않는다). 의도적으로 안 막는 것:
// 여러 IP로 분산된 봇(프록시풀/VPN 로테이션)과, 한 사람이 쿠키 삭제+IP 변경을 동시에
// 반복하는 경우 — 막으려면 CAPTCHA/WAF/IP 평판 DB가 필요한데 이 프로젝트 규모엔 과함.
export const DAILY_LIMITS = {
  '/api/chat': { perIp: 30, perIpSession: 15 },
  '/api/fix': { perIp: 15, perIpSession: 8 },
} as const

export type RateLimitEndpoint = keyof typeof DAILY_LIMITS

export type RateLimitResult = { allowed: true } | { allowed: false; message: string }

function todayStartIso(): string {
  const date = new Date()
  date.setUTCHours(0, 0, 0, 0)
  return date.toISOString()
}

export async function checkRateLimit(req: Request, endpoint: RateLimitEndpoint, sessionId: string | null): Promise<RateLimitResult> {
  const supabase = createSupabaseAdminClient()
  const ip = getClientIp(req)
  // 인프라 미설정(로컬 개발 등)이거나 IP를 알 수 없으면 통과시킨다 — 비용 통제 대상은
  // 실제 배포 환경이라 로컬에서 막을 이유가 없고, usage-log.ts와 같은 관례다.
  if (!supabase || !ip) return { allowed: true }

  const ipHash = hashIp(ip)
  const limits = DAILY_LIMITS[endpoint]
  const since = todayStartIso()

  try {
    const { count: ipCount, error: ipError } = await supabase
      .from('usage_logs')
      .select('*', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .eq('endpoint', endpoint)
      .gte('created_at', since)
    if (ipError) throw ipError
    if ((ipCount ?? 0) >= limits.perIp) {
      return { allowed: false, message: '오늘 사용 가능한 횟수를 다 썼어요. 내일 다시 시도해 주세요.' }
    }

    if (sessionId) {
      const { count: sessionCount, error: sessionError } = await supabase
        .from('usage_logs')
        .select('*', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .eq('session_id', sessionId)
        .eq('endpoint', endpoint)
        .gte('created_at', since)
      if (sessionError) throw sessionError
      if ((sessionCount ?? 0) >= limits.perIpSession) {
        return { allowed: false, message: '오늘 이 브라우저에서 사용 가능한 횟수를 다 썼어요. 내일 다시 시도해 주세요.' }
      }
    }

    return { allowed: true }
  } catch (error) {
    console.error('호출 제한 확인 실패:', error)
    return { allowed: true }
  }
}
