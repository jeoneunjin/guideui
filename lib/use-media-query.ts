'use client'

import { useEffect, useState } from 'react'

// 서버 렌더링 시점엔 window가 없어서 항상 false로 시작한다 — 실제 데스크톱
// 방문자도 클라이언트에서 useEffect가 한 번 돌 때까지는 false로 평가되지만,
// 그 지연은 한 번의 렌더 틱 정도라 체감되지 않는다(흔히 쓰이는 패턴).
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false)

  useEffect(() => {
    const mql = window.matchMedia(query)
    setMatches(mql.matches)
    const handler = (event: MediaQueryListEvent) => setMatches(event.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [query])

  return matches
}
