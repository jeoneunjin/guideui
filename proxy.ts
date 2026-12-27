import type { NextRequest } from 'next/server'
import { updateAnonymousSession } from '@/lib/supabase/middleware'
import { buildContentSecurityPolicy, generateNonce } from '@/lib/csp'

export async function proxy(request: NextRequest) {
  // Next.js는 자기 하이드레이션 인라인 스크립트에 쓸 nonce를 "요청" 헤더의
  // Content-Security-Policy에서 직접 읽는다(node_modules/next/dist/server/
  // app-render/app-render.js) — 응답 헤더에만 실으면 하이드레이션이 깨진다.
  const nonce = generateNonce()
  const csp = buildContentSecurityPolicy(nonce)
  request.headers.set('Content-Security-Policy', csp)

  const response = await updateAnonymousSession(request)
  response.headers.set('Content-Security-Policy', csp)
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
