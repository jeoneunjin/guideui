import * as Sentry from '@sentry/nextjs'

const isProduction = process.env.NODE_ENV === 'production'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: isProduction ? 0.1 : 1.0,
  integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
  // 트레이싱을 켜면 Vercel AI SDK 호출이 자동 추적되는데, 기본값은 프롬프트·응답
  // 내용까지 같이 기록한다 — 사용자 입력·문서 내용 로깅을 최소화하기로 한 STAGE 10
  // 보안 원칙(#70)과 충돌해서 꺼둔다.
  dataCollection: { genAI: { inputs: false, outputs: false } },
  _experiments: { agentSetupComplete: true },
})
