# 보안 관련 작업 기록

GuideUI에서 보안과 관련해 실제로 조사하고 결정한 내용을 이슈별로 자세히
남겨두는 문서다. `docs/stage-history.md`에도 요약이 있지만, 거긴 전체
STAGE를 압축해서 적는 곳이라 디테일이 많이 빠진다 — 여긴 나중에 다시 읽을
걸 염두에 두고 "왜 이렇게 했는지"·"뭘 헤맸는지"까지 그대로 남긴다.

## #70 보안 점검 (2026-12-27)

### PDF가 요구한 네 가지와 실제 상태

STAGE 10 계획서 원문: "API 키는 서버에서만 사용, 업로드 크기·형식 제한,
사용자 입력·문서 내용 로깅 최소화, 보안 헤더 점검."

#### 1. API 키는 서버에서만 사용 — 이미 돼 있었음

`lib/env.ts`(서버 전용 환경 변수를 모아두는 모듈, `GOOGLE_GENERATIVE_AI_API_KEY`·
`SUPABASE_SERVICE_ROLE_KEY` 등을 담음)를 import하는 파일을 전부 추적했다:

```
lib/env.ts
├─ lib/llm.ts                 → app/api/chat, app/api/fix, app/api/guides/search,
│                                lib/rag/search.ts, lib/rag/process-document.ts
│                                (전부 API 라우트 또는 서버 전용 RAG 모듈)
├─ lib/supabase/admin.ts       → API 라우트들, lib/rate-limit.ts, lib/usage-log.ts,
│                                lib/rag/* (전부 서버 전용)
├─ lib/supabase/middleware.ts  → proxy.ts (Next.js 미들웨어, 서버에서만 실행)
└─ lib/supabase/server.ts      → features/workspace/restore-session.ts
                                  (Server Component인 app/workspace/page.tsx가 호출)
```

`'use client'` 컴포넌트가 이 체인에 닿는 곳이 하나도 없다. 즉 클라이언트
번들에 서버 전용 키가 섞여 들어갈 길이 구조적으로 없다(폴더 구조상
`lib/`가 전부 서버 전용이라는 암묵적 규칙을 실제로 지키고 있는지 직접
검증한 것).

`NEXT_PUBLIC_*` 키(Supabase anon/publishable 키)는 애초에 브라우저에
노출되도록 설계된 값이라 해당 사항 없음 — 이건 비밀로 숨기는 게 아니라
**RLS(Row Level Security)**로 막는 구조고, #39에서 이미 RLS 정책을 적용해둠
(#67에서도 같은 얘기를 다룸 — Vercel에 anon 키를 등록해도 안전한 이유).

#### 2. 업로드 크기·형식 제한 — 이미 돼 있었음

`lib/schemas/guide-upload.ts`의 `guideFileSchema`:
```ts
export const GUIDE_FILE_MAX_BYTES = 1 * 1024 * 1024
export const guideFileSchema = z
  .instanceof(File)
  .refine((f) => f.name.toLowerCase().endsWith('.md'), '...')
  .refine((f) => f.size > 0, '...')
  .refine((f) => f.size <= GUIDE_FILE_MAX_BYTES, '...')
```
클라이언트(`features/guides/guides-page.tsx`)와 서버(`app/api/guides/upload/
route.ts`) 양쪽에서 같은 스키마로 검증한다 — 클라이언트 검증만 믿고 서버를
안 막아두는 흔한 실수가 없었다.

(참고로 알아둔 한계: Next.js App Router의 route handler는 `formData()`로
본문을 다 읽은 "다음에" 우리 zod 검증이 도니까, 1MB보다 훨씬 큰 파일이
와도 일단 메모리에는 올라간 뒤 거절된다. Vercel 플랫폼 자체의 요청 본문
크기 상한이 더 상위에서 막아주긴 하지만, 스트리밍 중간에 끊는 방식은
아니다. 이 프로젝트 규모에선 투자 대비 가치가 낮다고 보고 그대로 둠.)

#### 3. 사용자 입력·문서 내용 로깅 최소화 — 이미 돼 있었음

서버 쪽 `console.error` 호출을 전부 grep해서 확인(`app/`, `lib/`,
`features/` 전체):
```
app/api/chat/route.ts:       console.error('가이드 검색 실패:', error)
app/api/chat/route.ts:       console.error('POST /api/chat 처리 실패:', error)
app/api/guides/[id]/route.ts: console.error(`Storage 객체 삭제 실패 (...)：`, removeError)
app/api/guides/upload/route.ts: console.error('POST /api/guides/upload 처리 실패:', error)
app/api/fix/route.ts:        console.error('POST /api/fix 처리 실패:', error)
lib/usage-log.ts:            console.error('usage_logs 기록 실패:', error)
lib/rate-limit.ts:           console.error('호출 제한 확인 실패:', error)
lib/rag/process-document.ts: console.error(`가이드 문서 처리 실패 (...)：`, error)
features/workspace/restore-session.ts: console.error('세션 복원 실패:', error)
...
```
전부 "고정 문자열 + `error` 객체"뿐이고, `messages`(채팅 내용)·
`currentCode`(생성된 코드)·`violations`(접근성 위반 상세)·업로드 파일
내용을 직접 로깅하는 곳은 없었다. (단 `error` 객체 자체가 외부 SDK에서
온 경우, 그 SDK가 내부적으로 요청 일부를 에러 메시지에 담을 가능성까지
완전히 배제하진 못함 — 이건 우리가 직접 통제할 수 없는 영역이라 "최소화"
수준에서 받아들임.)

#### 4. 보안 헤더 — 여기만 실제로 비어있었음

`next.config.mjs`에 `headers()` 자체가 없었다(`images: { unoptimized: true }`
설정 하나뿐). #70의 실질적인 작업은 이거 하나였다.

### 보안 헤더 설계

#### 정적 헤더 (next.config.mjs)

| 헤더 | 값 | 이유 |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | 브라우저가 Content-Type을 무시하고 파일을 다르게 해석(MIME 스니핑)하는 걸 막음 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 다른 사이트로 이동할 때 전체 URL(쿼리 포함)이 아니라 출처만 보내서 정보 유출 줄임 |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | 이 서비스가 안 쓰는 브라우저 기능(카메라·마이크·위치)을 명시적으로 차단 |
| `X-Frame-Options` | `DENY` | 우리 사이트가 **남의** 페이지에 iframe으로 끼워지는 걸 차단(클릭재킹 방어) — Sandpack을 우리가 iframe으로 "쓰는" 것과는 반대 방향이라 충돌 없음 |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | HTTPS 강제(브라우저가 이후 접속을 HTTP로 다운그레이드 안 하게) |

#### CSP(Content-Security-Policy) — 왜 따로 다뤘는지

이 서비스는 **CSP를 잘못 걸면 핵심 기능(코드 생성·미리보기)이 조용히
망가질 수 있는 구조**라서, 값을 짜기 전에 먼저 실제 네트워크 요청을
브라우저로 직접 찍어봤다:

1. **Monaco 에디터**(`@monaco-editor/react`)는 로더 설정을 커스터마이징한
   적이 없어서, 기본값대로 **최상위 페이지에서 직접** `cdn.jsdelivr.net`에서
   Monaco 번들(`monaco-editor@0.55.1`)을 받아온다. `document.querySelectorAll
   ('script')`로 직접 확인함. `script-src`에 이 도메인이 없으면 에디터
   자체가 영원히 "Loading..." 상태로 멈춘다. Monaco의 TypeScript 워커는
   `blob:` URL로 뜬다 — `worker-src blob:` 필요.
2. **Sandpack 미리보기**는 우리 페이지 안이 아니라 **별도 출처의 iframe**
   으로 뜬다 — `document.querySelectorAll('iframe')`으로 실제 `src`를
   확인하니 `https://2-19-8-sandpack.codesandbox.io/`였다(버전에 따라
   서브도메인이 바뀌므로 `https://*.codesandbox.io`로 허용). 그 iframe
   "안에서" 쓰는 `cdn.jsdelivr.net`(axe-core 로드용)·`cdn.tailwindcss.com`
   (Tailwind CDN)은 **iframe 자신의 문서**에 적용되는 CSP 대상이라 우리
   쪽 최상위 페이지 CSP와는 아예 무관하다 — 브라우저의 동일 출처 정책상
   부모 페이지의 CSP가 자식(크로스오리진) iframe 문서 안까지 못 미친다.
   이걸 미리 확인 안 했으면 "분명 iframe 안 거까지 다 허용했는데 왜
   안전한데도 안 되지?" 하면서 불필요하게 CSP를 느슨하게 만들 뻔했다.
3. **Supabase**: 브라우저가 세션/메시지/버전 저장을 위해 Supabase
   프로젝트에 직접 접속한다(#35~39) — `connect-src`에 `https://*.supabase.co`
   필요.
4. **폰트**(`lib/fonts.ts`): `next/font/local`·`next/font/google` 둘 다
   빌드 타임에 자체 호스팅되므로 외부 font-src 불필요.

### 진짜 트러블슈팅 — Report-Only에 속아서 enforce 전까지 못 잡은 버그

원래 계획은 안전하게 **Report-Only(실제로 막지는 않고 위반만 기록)로 먼저
걸어서 콘솔에 위반이 없는지 확인한 뒤 enforce로 전환**하는 거였다. 실제로
그렇게 했는데도 문제를 놓쳤다.

1. **Report-Only 단계**: 랜딩, 워크스페이스(생성·Monaco 에디터·Sandpack
   미리보기·접근성 검사·수정하기), 가이드 업로드, 검색까지 브라우저로 전부
   돌았는데 콘솔에 CSP 위반이 **단 하나도** 없었다. 안전하다고 판단하고
   `Content-Security-Policy-Report-Only` → `Content-Security-Policy`로
   전환.
2. **enforce로 바꾸자마자** Monaco 에디터가 "Loading..."에서 영원히
   멈췄다. 당연히 "방금까지 멀쩡했는데?"라고 생각했다 — 그런데
   **Report-Only는 애초에 아무것도 안 막으니, 거기서 위반이 없었다는
   건 "enforce해도 안전하다"는 증거가 전혀 못 된다.** 뭔가 막혔어도
   Report-Only에선 그냥 통과되고 콘솔에 경고만 뜨는데, 그 경고조차 못
   봤다면 그건 "안 막혔다"가 아니라 "내가 못 찾았다"일 수 있다는 걸
   이번에 체감함.
3. **1차 가설**: script-src에 jsdelivr이 빠졌나? → 아니었다, 이미 포함돼
   있었음.
4. **진짜 네트워크 요청까지 확인**: `read_network_requests`로 jsdelivr
   요청 자체가 아예 안 나가는 걸 확인(CSP가 막으면 브라우저가 네트워크
   계층까지 가기 전에 차단해서 요청 자체가 안 잡힘). 그런데 **똑같은
   스크립트 URL을 수동으로(`document.createElement('script')` +
   `appendChild`) 직접 주입해보니 정상적으로 로드됐다** — 즉 CSP가
   jsdelivr 자체를 막는 게 아니었다는 뜻. Monaco 라이브러리 자신의 로딩
   코드가 어째서인지 그 지점까지 도달을 못 하고 있다는 신호였다.
5. **해프닝**: 디버깅 중 `pkill`로 dev 서버를 죽였다고 생각했는데 실제로는
   안 죽어서, 포트 3000에 **오래된 프로세스가 계속 떠 있는 채로** 새
   서버가 포트 3001로 뜬 적이 있었다. 한동안 브라우저는 여전히 3000을
   보고 있어서 "방금 고친 설정이 반영이 안 된 것처럼" 보이는 혼란을
   겪음 — `ps aux`로 직접 확인하고 `pkill -9`로 확실히 정리한 뒤 재시도.
6. **프로덕션 빌드(`npm run build && npm start`)로도 재현**: dev 모드
   전용(HMR 등) 이슈가 아니라는 걸 확정. 이땐 콘솔에 "Minified React
   error #412"가 떴다 — `react.dev/errors/412`를 찾아봤는데 404(React
   버전별로 에러 코드 매핑이 다른 듯, 이 경로로는 정확한 메시지를 못
   얻음).
7. **dev 모드에서 결정적 단서 발견**: "InvariantError: Expected a
   request ID to be defined for the document via self.__next_r. This is
   a bug in Next.js."라는, Next.js 자신이 "이건 Next 버그"라고 자인하는
   에러. `self.__next_r`이라는 이름에서 "Next가 요청과 관련된 뭔가를
   읽으려다 실패했다"는 감을 잡음.
8. **Next.js 소스 직접 읽기**: `node_modules/next/dist/server/app-render/
   get-script-nonce-from-header.js`를 열어보니, Next가 `script-src`
   디렉티브에서 `'nonce-...'` 패턴을 파싱해 자기 하이드레이션 스크립트에
   쓸 nonce를 추출하는 코드가 있었다. 이걸 호출하는 `app-render.js`를
   보니 결정적으로:
   ```js
   const csp = headers['content-security-policy'] || headers['content-security-policy-report-only']
   ```
   여기서 `headers`는 **들어온 요청(request)의 헤더**였다. 즉 Next는
   자기 스크립트의 nonce를 **응답이 아니라 요청 헤더**에서 읽는다. 그런데
   `next.config.mjs`의 `headers()` 설정은 **응답 헤더만** 건드리는
   메커니즘이라, 요청 쪽엔 CSP 자체가 전혀 없었다 — nonce 추출이 매번
   실패하고, Next 자신의 하이드레이션 부트스트랩이 깨지면서 다른 모든 게
   연쇄적으로 안 돈 것(Monaco 로더가 아예 실행 기회조차 못 받았던 것).
9. **해결**: `script-src`에 `'unsafe-inline'`을 넣어서 손쉽게 우회하지
   않고(그러면 CSP가 스크립트 인젝션 방어 효과를 거의 다 잃음), Next
   공식 문서가 권장하는 패턴대로 `proxy.ts`(미들웨어)에서 매 요청마다
   `crypto.getRandomValues`로 nonce를 만들어 **요청 헤더와 응답 헤더
   양쪽에 같은 값으로** CSP를 실었다(`lib/csp.ts`). `next.config.mjs`의
   정적 `headers()`에선 CSP를 빼고 나머지 다섯 개만 남김(걔들은 요청마다
   달라질 필요가 없어서 정적이어도 됨).
10. **덤으로 발견**: 개발 모드의 React는 콜스택 재구성 같은 디버깅
    기능에 `eval()`을 쓴다(콘솔에 직접 뜨는 경고 문구로 확인: "React will
    never use eval() in production mode"). `NODE_ENV !== 'production'`
    조건으로만 `'unsafe-eval'`을 넣어서, 운영 정책 자체는 그대로 두고
    로컬 개발 경험(Next.js devtools의 "1 Issue" 경고)만 깨끗하게 만듦.

### 최종 CSP

```
default-src 'self';
script-src 'self' 'nonce-${nonce}' [dev에서만 'unsafe-eval'] https://cdn.jsdelivr.net;
style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net;
worker-src 'self' blob:;
frame-src 'self' https://*.codesandbox.io;
connect-src 'self' https://*.supabase.co https://cdn.jsdelivr.net;
img-src 'self' data: blob:;
font-src 'self' data:;
frame-ancestors 'none';
```

(`style-src`에만 `'unsafe-inline'`을 그대로 둔 이유: Tailwind·Monaco가
인라인 스타일을 흔히 주입하는데, 스타일 인라인 허용은 스크립트 인라인
허용보다 보안 영향이 훨씬 작다 — 스타일만으로는 임의 코드 실행이 안 됨.
nonce 체계를 스타일에까지 똑같이 적용하는 건 이 프로젝트 규모 대비
과한 투자라고 판단.)

### 검증 방법

- Report-Only → (콘솔 확인, 다만 이번 경험상 이것만으론 불충분하다는 걸
  알게 됨) → enforce 전환 → **enforce 상태에서 다시 한번** 전체 흐름
  (생성·에디터·미리보기·접근성 검사·수정하기·업로드·검색)을 브라우저로
  직접 돌며 콘솔 위반 확인.
- `npm run dev`(개발)·`npm run build && npm start`(프로덕션) 둘 다에서
  재확인 — 프로덕션 CSP엔 `'unsafe-eval'`이 안 들어가는 것도 응답 헤더로
  직접 확인.
- `lib/csp.test.ts`: nonce가 매번 다른지, 필요한 출처가 다 허용됐는지,
  `NODE_ENV`에 따라 `unsafe-eval` 포함 여부가 정확히 갈리는지 유닛 테스트.
- 실제 Vercel 프리뷰 배포에서도 같은 흐름을 한 번 더 확인(로컬과 배포
  환경의 미들웨어 동작이 같은지 최종 확인).

### 앞으로 참고할 점

- **CSP를 다시 손볼 땐 `next.config.mjs`가 아니라 `proxy.ts`/`lib/csp.ts`
  에서** — `next.config.mjs`의 정적 `headers()`로 CSP를 되돌리면 nonce가
  요청 헤더에 안 실려서 똑같은 문제가 재발한다(CLAUDE.md에도 이 경고를
  남겨둠).
- **Report-Only 테스트가 "위반 없음"을 보여줘도 enforce 전환 후 반드시
  다시 한번 실제로 돌려봐야 한다** — Report-Only는 "막혔으면 알려주는"
  도구지 "안 막혔다"를 보장하는 도구가 아니다(이번처럼 애초에 전혀 다른
  경로로 깨지는 경우, 위반 리포트 자체가 안 뜰 수 있다는 걸 이번에 처음
  겪음 — 정확히는 Next의 하이드레이션이 "조용히" 실패하는 종류의 문제라
  전형적인 "리소스 차단" CSP 위반 로그 패턴과 다르게 나타났다).
- **dev 모드에서만 재현되는 척하는 버그도 반드시 프로덕션 빌드로 재현
  확인** — 이번엔 둘 다에서 재현됐지만, 만약 dev에서만 재현되고 prod는
  멀쩡했다면 HMR/eval 관련 이슈로 오판할 뻔했다.
- (참고) 이 디버깅 과정 자체가 STAGE 11 "트러블슈팅 글 3개" 후보로 쓸 만큼
  구체적인 스토리다 — 원인 규명까지의 삽질 순서, Next.js 소스를 직접 읽어서
  해결한 과정이 "기술적 도전" 글감으로 괜찮아 보임.
