import { tailwindExtend } from '@/sample-guide/tokens'
import { SANDBOX_COMPONENT_FILES } from './sandbox-components'

// Sandpack은 코드가 바뀔 때마다 항상 iframe을 완전히 새로 마운트하지는 않는다 — 변경
// 폭이 작으면 바뀐 모듈(GeneratedComponent)만 Fast-Refresh 식으로 갈아끼우고 App은
// 그대로 유지한다. App.tsx는 매번 똑같은 고정 템플릿 문자열이라 그 자체만으로는 "코드가
// 바뀌었는지" 알 수 없으므로, code의 해시를 템플릿에 상수로 박아 넣어 useEffect 의존성으로
// 쓴다 — App.tsx 파일 내용이 실제로 달라지고(상수 값이 바뀜) 그 값이 의존성 배열에서
// 바뀌었으니, Sandpack이 완전 리마운트를 하든 Fast-Refresh만 하든 React가 effect를
// 확실히 다시 실행한다.
function hashCode(value: string): string {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0
  }
  return hash.toString(36)
}

export function buildSandboxFiles(code: string): Record<string, string> {
  const codeVersion = hashCode(code)
  return {
    ...SANDBOX_COMPONENT_FILES,
    '/App.tsx': `import { useEffect } from 'react'
import GeneratedComponent from './GeneratedComponent'

// axe-core 버전은 @axe-core/playwright(e2e/a11y.spec.ts)와 맞춤 — 서비스 자체 화면 검사와
// 생성 컴포넌트 검사가 같은 규칙 세트를 쓰게 하기 위함.
const AXE_SCRIPT_SRC = 'https://cdn.jsdelivr.net/npm/axe-core@4.13.0/axe.min.js'
const CODE_VERSION = ${JSON.stringify(codeVersion)}

export default function App() {
  useEffect(() => {
    let cancelled = false

    function loadAxe() {
      if (window.axe) return Promise.resolve()
      return new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = AXE_SCRIPT_SRC
        script.onload = () => resolve(undefined)
        script.onerror = () => reject(new Error('axe-core를 불러오지 못했어요.'))
        document.head.appendChild(script)
      })
    }

    // Tailwind CDN이 MutationObserver로 새 클래스를 비동기로 재처리하므로, 마운트
    // 직후 바로 검사하면 색상 대비처럼 계산된 스타일에 의존하는 규칙이 아직 반영
    // 안 된 상태를 볼 수 있다. 다음 페인트가 끝난 뒤로 미룬다.
    function nextPaint() {
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))))
    }

    // 코드가 바뀔 때마다 Sandpack이 매번 새 iframe/window를 만드는 게 아니라 같은
    // 문서 안에서 모듈만 갈아끼우는 경우가 있어서, window.axe가 이전 마운트의 실행과
    // 함께 재사용될 수 있다. 이전 run()이 아직 안 끝났는데 새로 run()을 부르면
    // axe-core가 예외를 던지므로, 이전 실행(있다면)이 끝난 뒤에 이어서 실행하도록
    // window에 프로미스 체인을 걸어 직렬화한다.
    function runAxeSerialized() {
      const previous = window.__axeRunPromise || Promise.resolve()
      const next = previous.catch(() => {}).then(() => window.axe.run())
      window.__axeRunPromise = next
      return next
    }

    loadAxe()
      .then(nextPaint)
      .then(runAxeSerialized)
      .then((results) => {
        if (cancelled) return
        window.top.postMessage(
          { type: 'a11y-result', violations: results.violations, incomplete: results.incomplete },
          '*',
        )
      })
      .catch((error) => {
        if (cancelled) return
        const message = error instanceof Error ? error.message : '접근성 검사에 실패했어요.'
        // axe-core는 동시 실행을 허용하지 않아 "already running"을 던진다 — 직렬화
        // (runAxeSerialized)로 대부분 막지만, 혹시 겹치더라도 이건 다른 실행이 이미
        // 진행 중이라는 뜻이라 그 실행이 곧 진짜 결과를 보낼 것이다. 가짜 실패로
        // 보고하지 않고 조용히 넘긴다.
        if (message.includes('already running')) return
        window.top.postMessage({ type: 'a11y-error', message }, '*')
      })

    return () => {
      cancelled = true
    }
  }, [CODE_VERSION])

  return (
    <main className="p-6">
      <GeneratedComponent />
    </main>
  )
}`,
    '/GeneratedComponent.tsx': code,
  }
}

const TAILWIND_CONFIG_SCRIPT = `window.tailwind=window.tailwind||{};tailwind.config=${JSON.stringify({ theme: { extend: tailwindExtend } })};`

export function buildSandboxOptions() {
  return {
    externalResources: [
      'https://cdn.tailwindcss.com',
      `data:text/javascript,${encodeURIComponent(TAILWIND_CONFIG_SCRIPT)}`,
    ],
  }
}
