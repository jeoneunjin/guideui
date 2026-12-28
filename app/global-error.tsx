'use client'

import { useEffect } from 'react'
import * as Sentry from '@sentry/nextjs'
import { pretendard } from '@/lib/fonts'
import './globals.css'

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="ko" className={pretendard.variable}>
      <body className="flex min-h-screen items-center justify-center bg-surface antialiased">
        <div className="flex max-w-sm flex-col items-center gap-3 p-4 text-center">
          <h1 className="text-lg font-bold text-fg-primary">문제가 생겼어요</h1>
          <p className="text-sm text-fg-secondary">예상하지 못한 오류가 발생했어요. 다시 시도해 주세요.</p>
          <button
            type="button"
            onClick={reset}
            className="mt-2 h-10 rounded-button bg-brand-600 px-4 text-sm font-medium text-fg-inverse hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2"
          >
            다시 시도하기
          </button>
        </div>
      </body>
    </html>
  )
}
