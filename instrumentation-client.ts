import * as Sentry from '@sentry/nextjs'

const isProduction = process.env.NODE_ENV === 'production'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: isProduction ? 0.1 : 1.0,
  // 정적으로 프리렌더링된 페이지(/, /eval/render)에서 100% 재현되는 Next.js
  // 16.3.8 + Turbopack 자체 버그(#160) — 화면은 완전히 정상 렌더링되고 기능
  // 영향도 없는데, 모든 페이지뷰마다 찍혀서 그대로 두면 진짜 에러를 가리는
  // 노이즈가 된다. 아키텍처(정적 생성)는 안 바꾸고 모니터링 쪽에서만 거른다
  // — Next.js 업그레이드로 패치되면 이 필터도 같이 지울 것.
  ignoreErrors: [/Minified React error #412/],
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
