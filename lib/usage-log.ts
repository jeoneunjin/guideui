import { createHash } from 'node:crypto'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export function hashIp(ip: string) {
  return createHash('sha256').update(ip).digest('hex')
}

export function getClientIp(req: Request): string | null {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
}

// 호출 제한(#67)의 경쟁 조건을 막으려고 모델 호출 "전"에 동기적으로 행을 만들어둔다 —
// 이 insert가 끝나야 바로 다음 요청의 한도 COUNT 쿼리에 반영되기 때문.
// tokens/ttft_ms는 모델 호출이 끝난 뒤 finalizeUsage가 채운다.
export async function recordAttempt(
  req: Request,
  endpoint: '/api/chat' | '/api/fix',
  sessionId: string | null,
): Promise<string | null> {
  const supabase = createSupabaseAdminClient()
  if (!supabase) return null
  const ip = getClientIp(req)
  try {
    const { data, error } = await supabase
      .from('usage_logs')
      .insert({ session_id: sessionId, ip_hash: ip ? hashIp(ip) : null, endpoint, tokens: 0, ttft_ms: 0 })
      .select('id')
      .single()
    if (error) throw error
    return data.id as string
  } catch (error) {
    console.error('usage_logs 기록 실패:', error)
    return null
  }
}

export async function finalizeUsage(id: string | null, { ttftMs, tokens }: { ttftMs: number; tokens: number }): Promise<void> {
  if (!id) return
  const supabase = createSupabaseAdminClient()
  if (!supabase) return
  try {
    const { error } = await supabase.from('usage_logs').update({ tokens, ttft_ms: ttftMs }).eq('id', id)
    if (error) throw error
  } catch (error) {
    console.error('usage_logs 갱신 실패:', error)
  }
}
