/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        // Content-Security-Policy는 요청마다 nonce가 달라야 해서 여기서 고정값으로
        // 못 두고 proxy.ts(미들웨어)에서 매 요청 생성한다 — Next.js가 자기 하이드레이션
        // 인라인 스크립트의 nonce를 "요청" 헤더에서 읽어가기 때문(#70).
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
    ]
  },
}

export default nextConfig
