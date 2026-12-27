// Monaco(script-src)가 cdn.jsdelivr.net에서 직접 받아오고, Sandpack 미리보기는
// *.codesandbox.io iframe으로 뜨고(그 안의 cdn.jsdelivr.net·cdn.tailwindcss.com은
// iframe 자신의 문서에 적용되는 거라 여기 CSP와 무관), 브라우저가 Supabase에 직접
// 접속한다(#35~39) — 값을 바꾸기 전에 실제 네트워크 요청을 확인하고 정했다(#70).
//
// nonce가 필요한 이유: Next.js(App Router)가 하이드레이션에 쓰는 인라인
// <script>를 자체적으로 삽입하는데, script-src에 'unsafe-inline'을 넣는 대신
// 매 요청마다 임의의 nonce를 발급해 그 인라인 스크립트만 허용한다. Next는 요청의
// Content-Security-Policy 헤더에서 nonce를 직접 읽어가므로(node_modules/next/
// dist/server/app-render/get-script-nonce-from-header.js), 응답뿐 아니라
// 요청 헤더에도 같은 값으로 CSP를 심어줘야 한다 — 응답에만 걸면 Next가 자기
// 스크립트에 nonce를 못 붙여서 하이드레이션 자체가 깨진다(직접 겪음).
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function buildContentSecurityPolicy(nonce: string): string {
  // 개발 모드의 React는 콜스택 재구성 등 디버깅 기능에 eval()을 쓴다(공식적으로 프로덕션
  // 모드에선 절대 안 씀) — 로컬 개발 경험만을 위해 운영 정책 자체를 느슨하게 두지 않고,
  // 이 조건으로만 한정해서 켠다.
  const devOnly = process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : ''
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${devOnly} https://cdn.jsdelivr.net`,
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
    "worker-src 'self' blob:",
    "frame-src 'self' https://*.codesandbox.io",
    "connect-src 'self' https://*.supabase.co https://cdn.jsdelivr.net",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "frame-ancestors 'none'",
  ].join('; ')
}
