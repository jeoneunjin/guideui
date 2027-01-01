# GuideUI STAGE별 진행 이력 (상세)

CLAUDE.md의 "현재 상태"가 너무 길어져서(1000줄+, 매 대화마다 전체 로드됨) 분리한
상세 이력 파일이다. STAGE별로 완료된 이슈의 설계 이유·발견한 버그·검증 과정을
그대로 보존한다 — "왜 이렇게 했는지" 궁금할 때 여기서 찾는다. 지금 당장 알아야
할 활성 규칙·후속 과제는 CLAUDE.md "현재 상태"에 요약돼 있다.

### STAGE 0·1 · 초기 세팅 완료

- STAGE 0·STAGE 1 완료. STAGE 1 마일스톤 닫힘 (이슈 13개 전부: #7, #8, #9, #10, #11, #12, #13, #14, #15, #16, #17, #80, #82).
- 완료(간단 요약, 자세한 배경은 git log/PR 참고):
  - #7 v0 목업 가져오기, #8 폴더 구조 정리(features/*, mocks/), #17 Vercel 배포 연결 — 이미 돼 있던 걸 확인만 하고 닫음.
  - #80 v0 원본 타입 에러 5개 수정 + `next.config`의 `ignoreBuildErrors` 제거.
  - #9 디자인 토큰 단일 소스화 — `sample-guide/tokens.ts`/`lib/app-tokens.ts`가 소스,
    `npm run tokens:sync`가 `globals.css` 생성. shadcn 변수를 Sample DS 토큰에 연결,
    다크 모드 자동전환 블록 제거(라이트 전용 고정). Pretendard 폰트 실제 로딩은 후속 이슈 #82로 분리.
  - #10 화면 상태 props화 — `lib/dev-state.ts`의 `resolveDevState()`로 `?state=`가
    `next dev`에서만 동작하고 빌드된 환경(Vercel 포함)에서는 무시됨.
  - #13 Zustand `workspaceStore` 뼈대 — `features/workspace/workspace-store.ts`,
    status 유니온(idle/streaming/rendering/checking/fixing/done/error/aborted) 정의.
    기존 화면의 로컬 state는 아직 안 건드림(실제 로직 붙을 때 연결 예정).
  - #14 Provider 구성 — `components/layout/providers.tsx`에 TanStack Query
    `QueryClientProvider`, `app/layout.tsx`에 연결. devtools는 실제 쿼리 생기면 추가.
  - #11 env Zod 검증 — `lib/env.ts`가 `LLM_PROVIDER`(mock/gemini/anthropic, 기본값 mock)와
    `GOOGLE_GENERATIVE_AI_API_KEY`(gemini일 때만 필수) 검증. `.env.example` 추가.
    anthropic용 키는 아직 안 씀(변수명도 안 정해짐)이라 검증 대상 아님. 아직 이 값을 실제로
    쓰는 코드가 없어서 어디서도 import 안 함 — STAGE 4 생성 로직 붙을 때 연결.
  - #12 Supabase 프로젝트 생성 및 초기 마이그레이션 — `supabase` CLI를 devDependency로 추가,
    `supabase/migrations/`에 기획서 5.4절 스키마(vector 확장 + 7개 테이블: sessions, messages,
    component_versions, guide_sets, guide_documents, guide_chunks, usage_logs)를 작성해 실제
    Supabase 프로젝트(project ref `gbjxtcyvsuxorrykzwhc`)에 `supabase db push`로 적용함.
    `guide_chunks.embedding`은 `vector(768)`(Gemini `text-embedding-004` 기준, 모델 바뀌면 전체
    재임베딩 필요). `lib/supabase/client.ts`나 `lib/env.ts`의 Supabase 키 검증, RLS 정책,
    `match_guide_chunks` 함수는 아직 안 만듦 — 실제로 이 DB를 쓰는 코드가 생기는 STAGE 4/5에서
    같이 연결 예정.
  - #15 접근성 기준선 테스트 — `playwright.config.ts` + `e2e/a11y.spec.ts`가 랜딩·워크스페이스(5개 상태)·
    검색(6개 상태)·가이드 관리(3개 상태) 총 15개 화면×상태 조합을 WCAG 2.2 AA 태그로만 axe 검사(위반 0건).
    `?state=`가 `next dev`에서만 동작해서 Playwright의 `webServer`도 `next dev`를 띄움 — 빌드된
    환경 대상 테스트가 아님. `.github/workflows/a11y.yml`이 PR·main 푸시마다 실행. 검사 중 실제
    위반 5건(코드 패널 대비, 스위치 접근 가능한 이름, 리사이즈 핸들 aria-valuenow, 인용 링크 구분 수단)을
    찾아 같이 고침. 데스크톱 뷰포트만, 클릭으로 여는 다이얼로그는 범위 밖(후속 과제로 남김).
  - #16 디자인 기록 정리 — `docs/design/`에 랜딩·워크스페이스(done)·가이드 검색(result)·
    가이드 관리(default) 4개 화면 스크린샷, `scripts/capture-design-screenshots.mjs` +
    `npm run design:screenshots`로 재생성 가능. `docs/v0-prompts.md`는 그대로 둠(이미 있던 문서).
  - #82 Pretendard·JetBrains Mono 웹폰트 실제 로딩 — `lib/fonts.ts`에서 `next/font/local`(pretendard
    npm 패키지) + `next/font/google`(JetBrains Mono)로 셀프호스팅, `<html>`에 CSS 변수로 주입.
    `app/globals.css`의 `AUTO-GENERATED` 블록은 그대로 두고 그 아래에 `--font-sans`/`--font-mono`를
    재선언해서 next/font 변수를 우선 사용하게 함(같은 `@theme` 규칙 안에서 나중 선언이 이기는 특성 이용).
    `tokens.ts`/`sync-tokens.mjs`는 안 건드림.
- 후속 과제로 남은 것(별도 이슈로 만들 것): 모바일 뷰포트 접근성 검사, 클릭으로 여는 다이얼로그
  (참고한 가이드/삭제 확인) 접근성 검사 — #15에서 의도적으로 범위 밖으로 뺐음. "참고한 가이드" 다이얼로그
  자체는 #102에서 UI까지 제거했으니(아래 참고) 이 항목은 실질적으로 삭제 확인 모달류만 남음.
- 알아두면 좋은 것: `app/layout.tsx`의 `viewport.colorScheme`/`themeColor`가 여전히
  라이트/다크 둘 다 선언돼 있어서(#9에서 CSS만 라이트로 고정함) 브라우저 UI 색상 힌트가
  실제 화면과 안 맞을 수 있음 — 아직 안 고쳐짐, 필요해지면 별도 이슈로.

### STAGE 2 · 생성 코어·미리보기 완료 (이슈 10개: #18~#26, #102)
비스트리밍으로 "프롬프트 → 코드 → 렌더" 전체 루프가 실제로 동작한다(목업 아님). 완료 기준
(렌더 에러 없음, 허용 안 된 import 차단)을 실제 Gemini 모델로 검증 완료(#26).
- #18 `/api/chat` 비스트리밍 — `generateText` + `lib/generate-prompt.ts`의 시스템 프롬프트.
  `<guidelines></guidelines>`는 아직 빈 블록(RAG 주입은 #47).
- #19 `extractCode` — 응답에서 첫 번째 \`\`\`tsx 펜스만 추출(`lib/code/extract-code.ts`).
- #20·#21 Sandpack 미리보기 — `features/workspace/sandbox-files.ts`(Tailwind CDN + 토큰 config 주입),
  `features/workspace/sandbox-components.ts`(Button/Input/Label/Card/Badge 5종 가상 파일, 샌드박스
  안에선 외부 npm 패키지 못 씀). dev 모드에서만 React StrictMode 이중 마운트 때문에 Sandpack이 멈춰
  보이는 알려진 제약 있음(프로덕션 빌드·Vercel은 영향 없음) — Sandpack 관련 확인은 `npm run build &&
  npm start`로 하는 습관 들일 것.
- #22 import 화이트리스트 검증 — `lib/code/validate-imports.ts`(@babel/parser로 AST 파싱) + `/api/chat`에서
  위반 시 1회 자동 재생성, 그래도 안 되면 422.
  화이트리스트는 `lib/code/allowed-imports.ts`에 상수로 분리(시스템 프롬프트 문구와 같은 소스 공유).
- #23 미리보기 에러 UI — `useSandpack()`으로 컴파일/런타임 에러 직접 감지해서 커스텀 UI(Sandpack 기본
  오버레이 끔). Sandpack이 일부 JSX 문법 오류를 TypeError로 한 번 더 감싸서 내보내는 경우가 있어
  `error.title==='SyntaxError'`만으론 부족, `error.message` 포함 여부도 같이 봄.
- #24 Monaco 에디터 연결 — `features/workspace/editor.tsx`. `language="typescript"` + `path`를 `.tsx`로
  줘야 구문 강조와 JSX 파싱이 둘 다 됨(`language="typescriptreact"`는 Monarch 문법 자체가 없어서 구문
  강조가 깨짐 — 한 번 겪은 실수). Sandpack `files` prop은 `code`에 반응하게 둬야 함 —
  `sandpack.updateFile()`로 최적화하려 했다가 provider가 `status==='idle'`로 떨어진 뒤엔 그 호출이
  조용히 무시되는 버그를 만들었음(실사용자가 "미리보기 반영 안 됨"으로 리포트해서 발견, #102 때 되돌림).
- #25 코드 복사·다운로드 — `navigator.clipboard.writeText` + `Blob`+`<a download>`. 자동화 브라우저
  환경에선 클립보드 쓰기 권한이 막혀서 복사 기능은 사람이 직접 확인해야 했음(표준 API라 실브라우저는 문제없음).
- #26 Gemini 최소 연결 + 20개 프롬프트 실점검 — 위 "LLM 비용 결정" 참고. 결과: 20/20 출력 형식·import
  화이트리스트 준수, `generate-prompt.ts` 변경 불필요. 단, 가이드 규칙이 아직 주입 안 돼서 생성 결과에
  `bg-gray-50` 같은 임의 Tailwind 색상이 섞여 나옴 — RAG 붙는 #47에서 재확인 예정(메모리에 기록해둠).
- #102(계획 중 발견한 공백, #24에서 분리) chat.tsx → `/api/chat` 실제 연결 — `workspace-store.ts`에
  `messages`/`addMessage` 추가(모바일/데스크톱 두 `<Chat/>` 인스턴스가 항상 동시에 마운트돼 있어서 로컬
  state로는 안 됨, 전부 store로). "참고한 가이드" 인용 칩/다이얼로그는 제거(실제 RAG 인용 데이터 없어서
  가짜로 안 만듦, RAG 붙으면 다시 만들 것). `chat.tsx`의 textarea `id`가 두 인스턴스에 하드코딩 중복돼
  있던 실제 a11y 버그를 발견해서 `useId()`로 고침.
### STAGE 3 · 채팅 UI·스트리밍 완료 (이슈 8개: #27~#34)
- #27 `/api/chat` 스트리밍 전환 — `generateText` → `streamText` + `abortSignal: req.signal`.
  단, 모델 토큰을 그대로 클라이언트에 중계하진 않음: #22의 import 화이트리스트 검증이 완성된
  텍스트가 있어야 판단 가능해서, 서버가 `streamText`를 끝까지 소비해 검증까지 마친 "최종 확정
  텍스트"를 서버가 직접 청크로 잘라 지연을 주며 흘려보내는 합성 스트림으로 응답함(모델 토큰
  실시간 중계는 아니지만 클라이언트는 타이핑되듯 점진적으로 봄). `chat.tsx`는 `AbortController` +
  `res.body.getReader()`로 교체, "중단하기" 버튼이 이제 실제로 동작함.
- #28 `extractPartialCode`(`lib/code/extract-partial-code.ts`) — 스트림이 아직 안 끝난 상태에서
  "지금까지 나온 코드"를 안전하게 뽑아내는 순수 함수. `extractCode`(#19, 완성된 응답 전용, 펜스
  없으면 전체 텍스트를 코드로 간주하는 폴백 있음)와 역할 분리 — 스트림 중간엔 "아직 설명 문장을
  쓰는 중"일 수도 있어서 그 폴백 가정이 틀림. 이 PR에서는 순수 함수 + 단위 테스트만, 실제 UI
  연결은 #30에서.
- #29 스트리밍 상태 머신 — `features/workspace/workspace-status.ts`에 `WorkspaceStatus`/
  `WorkspaceEvent` 타입과 전환표 `nextWorkspaceStatus(current, event)`. 지금 실제로 동작하는
  흐름만 전환표에 넣음: `idle --start--> streaming --{finish,fail,abort}--> {done,error,aborted}
  --start--> streaming`. `rendering`/`checking`/`fixing`은 아직 어떤 코드도 전이시키지 않아서
  전환 규칙 추측해서 안 만듦(STAGE 7·8에서 해당 기능 붙을 때 추가 예정). `workspace-store.ts`의
  `setStatus(status)` raw setter를 `dispatch(event)`로 교체, `chat.tsx`도 전부 `dispatch` 사용.
- #30 editorCode/previewCode 분리 + 에디터 반영 스로틀 — `workspace-store.ts`의 단일 `code`
  필드를 `editorCode`(스트리밍 중 실시간 반영 전용, `setEditorCode`)/`previewCode`(수동 편집·
  스트림 완료·중단 시에만 `setCode`로 함께 갱신)로 분리. `chat.tsx`가 스트리밍 루프에서 매 청크마다
  `extractPartialCode`로 100ms 스로틀(`EDITOR_THROTTLE_MS`) 반영해 에디터가 응답 완료 전에도
  점진적으로 채워짐. 프리뷰는 Sandpack 재마운트 비용과 미완성 코드 컴파일 에러 깜빡임을 피하려고
  스트리밍 중엔 그대로 placeholder 유지, 완료 시점에만 갱신(타이밍 변경 없음). 중단/에러 시엔
  요청 시작 시점 스냅샷(`codeBeforeStream`)으로 복귀.
  **실제 버그 발견·수정**: `@monaco-editor/react`의 `onChange`가 `streaming` 중 `setEditorCode`로
  인한 프로그래밍 방식 `value` 변경에도 호출됨(`onChange={streaming?undefined:handleChange}`
  조건만으론 안 걸러짐) — `editor.tsx`의 수동 편집 디바운스(300ms)가 이 phantom 호출로 계속
  리셋되다가, 스트림이 끝나 올바른 최종 코드가 반영된 지 ~300ms 뒤에 마지막 디바운스 타이머가
  뒤늦게 발동해서 스트리밍 도중의 미완성 코드로 최종 코드를 덮어쓰는 레이스였음. `handleChange`
  맨 위에 `streamingRef`(매 렌더 직접 동기화되는 ref) 가드를 추가해 해결(자세한 내용은 메모리
  `project_monaco_onchange_fires_on_programmatic_value` 참고). 머지 전 자체 체크리스트 검증
  중에 발견 — 프리뷰 확인 전에 먼저 잡아서 고친 뒤 보고함.
- #31 중단·재생성 — 중단 시 "생성을 중단했어요." 배너 + "다시 생성하기" 버튼 추가(v0 디자인에도
  이 상태는 애초에 없었음). `requestError`를 `chat.tsx` 로컬 상태에서 스토어로 이동(모바일/
  데스크톱 두 `<Chat/>` 인스턴스가 항상 동시에 마운트되는 구조라 로컬 상태로는 한쪽에서만
  보였음). 테스트 중 Monaco 색상 대비 버그 2건도 같이 발견해 고침(기존 글 참고).
- #32 대화형 수정 — "현재 코드 컨텍스트"는 #18에서 이미 돼 있었음(시스템 프롬프트의
  `CURRENT CODE` 블록). "최근 N턴"이 비어 있던 부분이라, `/api/chat`에서 모델 호출 직전에만
  `messages.slice(-10)`으로 자름(화면에 보이는 대화 기록은 안 자름 — 모델 호출 비용 문제와
  UI 표시는 분리된 문제).
- #33 채팅 UX — 어시스턴트 말풍선 `react-markdown` 렌더링, 메시지 자동 스크롤(사용자가 위로
  스크롤 중이면 안 끌어내림), 스트리밍 중 Esc로 중단, 예시 칩 로딩 중 비활성화. 테스트 중
  **실제 레이아웃 버그**도 발견해 고침: `components/layout/app-shell.tsx`의 최상위 wrapper가
  `min-h-screen`이라 메시지가 많이 쌓이면 채팅 패널이 콘텐츠 크기만큼 계속 늘어나며 내부
  스크롤이 아예 발동 안 하고 입력창이 화면 밖으로 밀려났음 — `h-screen` + `main`에
  `overflow-y-auto`로 수정.
- #34 TTFT·usage_logs 기록 — `usage_logs` 테이블(#12에서 생성, 지금까지 미사용)에 처음으로
  실제 연결. `lib/usage-log.ts`가 Supabase에 기록하는데 `SUPABASE_URL`/
  `SUPABASE_SERVICE_ROLE_KEY`가 없으면 조용히 스킵(`LLM_PROVIDER=mock` 기본값과 같은 원칙).
  `/api/chat`의 `callModel`을 `streamText(...).text` 한 번에 기다리던 방식에서 `textStream`
  순회로 바꿔 TTFT(모델이 첫 토큰을 내기까지 걸린 시간, 서버 내부 관점)를 실제로 측정.
  응답 블로킹 없이 기록하려고 Next.js 16의 `after()`(`next/server`) 사용. 로컬에서 실제
  Supabase 프로젝트(`gbjxtcyvsuxorrykzwhc`)에 연결해서 행이 정상 insert되는 것까지 확인함
  (`ip_hash`가 해시로 들어가는 것도 확인). **후속 과제**: Vercel에는 아직 이 두 환경변수가
  안 등록돼 있어서 배포된 사이트(프리뷰·프로덕션)에서는 여전히 스킵됨 — STAGE 10(안정화·배포)
  때, 또는 더 빨리 STAGE 9(평가·성과 측정)에서 `eval/prompts.json` 돌릴 때 실제 데이터를
  쌓고 싶으면 그때 Vercel 프로젝트 Settings → Environment Variables에 추가할 것.
- STAGE 3 마일스톤 이슈 8개(#27~#34) 전부 완료. 다음은 STAGE 4(세션 저장·버전 히스토리).
- **보안 규칙 — 해제됨(#39에서 RLS 적용 완료)**: `sessions`/`messages`/`component_versions`에
  RLS가 전혀 없던 동안(#36 계획 중 발견) `NEXT_PUBLIC_SUPABASE_URL`/
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 Vercel에 등록하지 않는다는 규칙을 뒀었는데, #39에서
  실제 소유권 기반 RLS 정책을 적용하고 다른 유저 데이터가 막히는 것까지 직접 검증해서 이제
  해제됨. **다만 `NEXT_PUBLIC_SUPABASE_*`를 Vercel에 실제로 등록하는 건 이 메모가 "허용"이지
  "완료"가 아니다** — 등록 자체는 별도 배포 단계에서 할 것(STAGE 10, 또는 더 일찍 데모가
  필요해지면 그때). 등록 전에 `guide_sets`/`guide_documents`/`guide_chunks`/`usage_logs`는
  RLS는 켜져 있지만 정책이 비어있어서(#39에서 의도적으로 미룸, "guide_* 테이블 범위" 참고)
  anon key로는 전부 차단된 상태라는 것도 같이 알아둘 것(STAGE 5/6에서 정책 추가 전까지는
  그 테이블들 관련 기능이 실제로 안 열림). (`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`는
  서버 전용·RLS 무관, #34 노트 참고.)

### STAGE 4 · 세션 저장·버전 히스토리 완료 (이슈 5개: #35~#39)
- #35 인증 방식 적용(Supabase 익명 로그인) — Next.js 16의 `proxy.ts`(옛 `middleware.ts`) +
  `lib/supabase/middleware.ts`의 `updateAnonymousSession()`이 요청마다 세션을 확인하고
  없으면 `signInAnonymously()`로 익명 유저를 발급, 쿠키(`sb-<ref>-auth-token`)로 세션을
  유지한다. `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` 미설정 시 조용히
  스킵. `lib/supabase/client.ts`(브라우저 클라이언트 팩토리)도 같이 만들었지만 이 PR에서는
  호출부 없음(#36에서 연결). 실제 Supabase 프로젝트로 로컬 검증: 쿠키 생성, `is_anonymous:
  true` 유저 생성, 같은 쿠키 재요청 시 세션 재사용(새 유저 안 생김), 쿠키 없는 새 요청 시
  별도 유저 생성까지 전부 확인. 검증 중 `signInAnonymously()`가 실패해도 throw 안 하고
  `{ error }`만 반환하는 걸 놓쳐서 에러가 조용히 삼켜지던 버그를 발견해 같이 고침.
- #36 세션·메시지·버전 저장(TanStack Query mutation) — 채팅 메시지와 생성된 코드를
  `sessions`/`messages`/`component_versions`에 저장, 새로고침 시 유저의 가장 최근 세션을
  복원한다. 복원은 Server Component(`app/workspace/page.tsx` → `features/workspace/
  restore-session.ts`의 `getLatestSession()`)에서, 저장은 클라이언트 TanStack Query
  mutation(`features/workspace/session-persistence.ts` + `use-session-mutations.ts`)에서
  브라우저가 `lib/supabase/client.ts`로 직접 insert — 새 API 라우트 없이 PostgREST를 그대로
  씀(#35에서 깔아둔 인프라가 처음 실사용됨). 세션 모델은 "유저당 가장 최근 세션 1개"로
  단순화(세션 목록/전환 UI, `/workspace/[id]` 동적 라우트는 STAGE 4 어느 이슈에도 없어서
  범위 밖). 버전 번호는 DB 자동증가가 아니라 `workspace-store.latestVersion`이 클라이언트
  에서 추적(`component_versions`에 `(session_id, version)` unique 제약이 없어서 복원 쿼리는
  `version desc`+`created_at desc` 2차 정렬로 동률을 깸). 수동 Monaco 편집은 버전으로
  저장 안 함(디바운스 자동저장은 범위 밖, 새로고침하면 마지막 AI 생성본으로 돌아감 — 알려진
  제약으로 남겨둠). 실제 발견한 함정: `sessions.user_id`가 디폴트로 안 채워져서
  `createSession`에서 `auth.getUser()`로 받은 id를 명시적으로 넣어야 함(안 그러면 복원
  쿼리가 조용히 빈 결과 반환). anon/publishable key로 insert·select 자체는 추가 GRANT 없이
  Supabase 기본 권한으로 전부 됨(실제 검증함). 실제 Supabase로 브라우저 E2E 검증: 메시지
  전송 → DB row 생성 → 새로고침 → 메시지+코드 복원 → 메시지 추가 → 버전 2로 복원 → env
  미설정 시 복원 없이 기본 목업으로 스킵, 채팅은 정상 동작까지 전부 확인. 머지 전 CI에서
  기존 e2e 중단 테스트(#31에서 만든 것)가 CI 전용 환경(워커 2개, 느린 CPU)에서만 실패하는
  걸 발견 — 300ms 고정 지연 뒤 응답을 한 번에 fulfill하는 구조라 "중단하기" 버튼이 활성화된
  시간이 딱 300ms뿐이었던 레이스였음, 응답을 테스트가 중단 버튼을 누를 때까지 영원히 멈춰
  두는 방식으로 고쳐서 레이스 자체를 제거함(#36 범위 밖이지만 머지 전제조건이라 같이 고침).
- #37 버전 목록 및 되돌리기 — `editor.tsx`의 "버전" 탭 하드코딩 더미 리스트를 실제
  `component_versions` 데이터로 교체. `features/workspace/version-list.ts`(순수 쿼리 함수)
  + `use-version-list.ts`(TanStack Query `useQuery` 래퍼 — 이 저장소 첫 `useQuery`
  사용례, #36까지는 mutation만 있었음)로 조회. "되돌리기"는 옛 버전 코드를
  `kind: 'manual'`로 새 버전에 append하는 방식(히스토리를 덮어쓰지 않음, git revert와
  같은 원칙) — `saveVersion`(#36에서 만든 mutation)을 그대로 재사용해서 새 persistence
  함수가 따로 필요 없었음. 현재 버전(목록 맨 위)엔 되돌리기 버튼을 안 보여주고, 스트리밍·
  저장 중엔 비활성화. 헤더의 "v3 · AI 수정" 하드코딩은 `v{latestVersion}`로 단순화(각
  행에 이미 kind가 표시되니 헤더까지 정확히 맞추려고 별도 상태 추가하는 건 과설계로 판단).
  상대 시간 포맷 유틸(`lib/format-relative-time.ts`, "N분/시간/일 전")도 이 PR에서 신규.
  실제 Supabase로 검증하던 중 버그 2개 발견해 같이 고침: (1) `chat.tsx`가 채팅으로 새
  버전을 저장한 뒤 버전 목록 쿼리 캐시를 무효화 안 해서, 새로고침 전까진 "버전" 탭에
  새 버전이 안 보이던 문제 — `queryClient.invalidateQueries` 추가. (2)
  `playwright.config.ts`의 `test:a11y` `webServer`가 로컬 `.env.local`의 실제 Supabase
  키를 그대로 상속해서, 로컬에서 접근성 테스트를 돌릴 때마다 운영 DB에 빈 테스트 세션이
  계속 쌓이고 있었음(CI는 해당 env var 자체가 없어서 영향 없었음, 로컬 전용 문제) —
  `env -u`로 지워도 Next.js가 `.env.local`에서 다시 채워 넣어서 안 먹히는 걸 확인하고,
  존재하지 않는 주소로 덮어써서 테스트 중엔 항상 네트워크 실패로 조용히 스킵되게 고침.
  이 버그로 그동안 쌓인 빈 테스트 세션 10개(메시지·버전 0개)는 실제 데이터(메시지 있는
  세션 4개)만 남기고 직접 정리해서 지움.
- #38 Diff 탭(Monaco DiffEditor) — `editor.tsx`의 "Diff" 탭 하드코딩 더미를 실제
  `DiffEditor`로 교체. 두 개의 버전 선택 드롭다운("이전 버전"/"이후 버전")으로 임의의
  두 버전을 비교, 기본값은 최신 버전과 그 바로 전 버전(`getDefaultDiffVersions`,
  `version-list.ts`). `#37`의 `useVersionList`가 이미 각 버전의 `code`까지 가져오고
  있어서 새 쿼리 없이 재사용.
  **Monaco 콘솔 에러를 세 번의 시도 끝에 구조적으로 해결함(과정을 기록해둠 — 비슷한 류의
  버그를 또 만나면 참고)**: Diff 탭을 열 때 `Could not find source file:
  'inmemory://model/N'`(Uncaught in promise, 기능엔 영향 없음) 에러 발견.
  1차: 모델 재사용 옵션/고정 경로 — 효과 없음.
  2차: Diff 탭 진입/이탈 시에만 TS 진단을 껐다 켜는 `useEffect` — 진입 시 에러는 막았지만
  복원 시점이 모델 dispose와 같은 커밋 주기에 걸려서 "코드" 탭으로 돌아올 때 같은 에러가
  다시 남(증상을 옮기기만 함, 실제 재현 테스트로 발견).
  3차(최종): 탭 패널 구조를 "하나의 div가 내용을 swap"에서 "세 개의 상시 존재하는 패널
  div, `hidden` 속성으로 토글"로 재설계해서 `DiffEditor`가 탭 전환으로 더 이상
  언마운트되지 않게 함(부수적으로 비활성 탭의 `aria-controls`가 DOM에 없는 대상을
  가리키던 기존 버그도 같이 고쳐짐). 그런데도 세션당 최초 1~2회는 에러가 남아서(모델
  최초 생성-TS 워커 등록 사이에도 같은 레이스가 있었음), `getTypeScriptWorker()` 대기 +
  추가 지연 같은 타이밍 기반 우회도 검토했지만 이 프로젝트가 이미 두 번(#31, #36) 겪은
  "고정 지연으로 레이스를 땜질했다가 느린 환경에서 다시 깨진" 패턴을 반복하는 거라 기각,
  `handleBeforeMount`에서 TS 진단(`noSemanticValidation` 등)을 아예 꺼서 진단 요청 자체가
  안 나가게 함 — 타이밍과 무관하게 결정적으로 막힘. 생성된 코드의 컴파일 에러는 Sandpack이
  별도로 보여주고 있어서 Monaco 자체 타입 체크(빨간 밑줄)를 잃는 손해는 작다고 판단.
  코드→Diff→버전→Diff→코드 8번 전환(10초 대기 포함)으로 에러 0건 확인.
- #39 RLS 정책 설정 — `sessions`(`user_id not null` + `auth.users` FK 추가, 본인만
  `auth.uid() = user_id`로 CRUD), `messages`/`component_versions`(자체 소유자 컬럼이
  없어서 `sessions` 소유권을 `exists` 서브쿼리로 경유 — #36/#37이 쓰는 "본인 세션"
  조건과 동일해서 코드 변경 없이 그대로 호환)에 실제 RLS 정책 적용. `guide_sets`/
  `guide_documents`/`guide_chunks`/`usage_logs`는 **RLS만 켜고 정책은 안 만듦**(정책
  0개 = anon/authenticated 전부 차단, service_role은 영향 없음) — STAGE 5/6 전까지
  쓰는 코드가 없어서(실제 0건 확인) `is_demo`/`owner_id` 기반 정책을 추측해서 미리
  설계하지 않기로 결정(사용자와 상의 후, 과설계 방지). `supabase db push`로 실제
  프로젝트에 적용 후 Node 스크립트로 검증: 유저 A가 만든 세션을 유저 B(별도 익명
  로그인)가 조회하면 빈 결과, insert 시도는 `42501`(RLS 위반)로 차단됨 확인(#36 때
  "다른 유저 세션이 그대로 읽힌다"고 확인했던 것과 정반대 결과). 유저 A 자신의 접근과
  service role 접근은 영향 없음도 확인. `/workspace`에서 #36~#38 기능(세션 복원, 메시지
  저장, 버전 목록, 되돌리기, Diff 비교) 전부 RLS 적용 후에도 회귀 없이 동작 확인.
- **STAGE 4 마일스톤 이슈 5개(#35~#39) 전부 완료.**

### STAGE 5 · RAG 가이드 인제스트 (이슈 6개: #40~#45, 진행 중)
- #41 마크다운 청킹 함수 및 단위 테스트 — `lib/rag/chunk.ts`의 `chunkMarkdown(markdown)`이
  마크다운을 `{ headingPath, content, tokenCount }[]`로 변환. DB·API 의존 없는 순수 함수라
  이 이슈 하나로 완결, 후속 이슈(#42 임베딩 생성)가 이 출력을 그대로 `guide_chunks`에 저장하면
  되는 형태로 설계. 파이프라인: frontmatter 제거 → 헤딩(`#`/`##`/`###`, 코드 펜스 안은 제외)
  기준 1차 분할 → 80토큰 미만 섹션은 다음 섹션과 병합 → 800토큰 초과 섹션은 문단 단위로
  650토큰 근처까지 그리디 패킹 + 75토큰 겹침으로 재분할. 헤딩 경로는 레벨별 스택을 `' > '`로
  join하되 **뒤 헤딩이 앞 헤딩으로 이미 시작하면 앞 걸 버리는 dedup 규칙**을 넣음 —
  `sample-guide/*.md`가 전부 "## {컴포넌트} > {항목}" 식으로 헤딩 자체에 상위 이름을 반복해서
  적는 컨벤션이라(`button.md`: H1 `Button` 밑에 H2 `Button > Variant 선택 기준`), 이 규칙 없이
  단순 join하면 `Button > Button > Variant 선택 기준`처럼 중복됨. 이 dedup은 "뒤가 앞으로
  시작하는" 경우에만 동작해서, H1·H2 이름이 다르게 축약된 경우(`tokens.md`: H1
  `Design Tokens` vs H2 `Tokens > 토큰 사용 원칙`)는 중복 제거가 안 되고
  `Design Tokens > Tokens > 토큰 사용 원칙 > 규칙`처럼 그대로 합쳐짐 — 틀린 게 아니라 두
  헤딩 문자열이 진짜 다르므로 분간 불가능한 경우라 의도적으로 허용(과설계 방지, 테스트에도
  이 동작 그대로 기대값으로 박아둠). 토큰 수는 Gemini 토크나이저 의존성을 새로 추가하지 않고
  한글 글자 `/1.5` + 기타 문자 `/4` 근사치(`estimateTokenCount`)로 계산 — 기획서도 500~800을
  "약"이라고 명시해서 근사치로 충분하다고 판단. 이슈 체크리스트엔 "병합"이 없었지만 기획서
  7.5절 같은 항목(청킹 전략)에 포함돼 있어서 같이 구현(안 하면 `tokens.md`의 짧은
  `### 규칙` 서브섹션이 의미 없는 1~2줄 청크로 단독 저장됨). 테스트 8개(`lib/rag/chunk.test.ts`):
  헤딩 없는 문서, 코드 블록 혼합, 긴 섹션 재분할+겹침, H1→H2 dedup, H2→H3 중첩, 짧은 섹션
  병합, frontmatter 제거, 실제 `sample-guide/button.md` 통합 테스트.
- #40 가이드 업로드 UI 및 파일 검증 — `/guides`의 장식용 업로드 영역(드래그앤드롭 핸들러
  없음, `onChange`만 있던 상태)을 실제로 연결. `lib/schemas/guide-upload.ts`의
  `guideFileSchema`(`.md` 확장자·빈 파일 아님·1MB 이하)를 클라이언트(`guides-page.tsx`의
  `handleFiles`, 실패 시 네트워크 요청 자체를 안 보냄)와 서버(`app/api/guides/upload/route.ts`,
  신뢰 경계이므로 반드시 재검증)가 같은 소스로 import. `.md`만 허용하는 이유: `chunkMarkdown`
  (#41)이 마크다운 헤딩 문법에 의존하는 구조라 PDF·docx는 "검증 조건 추가"가 아니라 "별도
  파서 신설"이 되는 다른 크기의 작업 — 기획서 STAGE 5 범위에도 `.md`만 명시돼 있었음.
  **설계상 중요한 전제**: `guide_sets`/`guide_documents`는 #39에서 RLS만 켜고 정책을 안
  만들어서 anon key로 select/insert가 전부 막혀있음 — STAGE 4가 썼던 "브라우저가 직접
  Supabase insert" 패턴을 못 씀. 그래서 서버 API 라우트가 `lib/supabase/admin.ts`(신규,
  `lib/usage-log.ts`가 쓰던 인라인 service-role 클라이언트 생성을 뽑아서 공유화)로 Storage
  업로드와 DB insert를 전담 — RLS 정책을 전혀 새로 설계할 필요가 없어짐(storage.objects도
  같은 이유로 정책 없이 버킷만 비공개로 생성, `supabase/migrations/
  20261017095751_guide_storage_bucket.sql`). 업로드 라우트는 데모 guide_set을
  find-or-create로 처리해서 #45(시드 스크립트)가 아직 없어도 이 이슈 혼자 테스트 가능하게
  설계. 이 이슈는 "업로드 → Storage 저장 → `status: processing` 행 생성"까지만 — 청킹 실행·
  임베딩·`status: ready/failed` 전환은 #42, 문서 목록 실제 조회·polling·재업로드는 #43
  범위라 `docList`는 여전히 mock 8개로 시작하고 업로드 성공 시에만 로컬에 추가(세션 저장 때
  #36=쓰기 먼저, #37=읽기 나중이었던 것과 같은 분리). 실제 Supabase로 검증: 정상 업로드 →
  목록에 "처리 중" 즉시 추가, `.txt`/1MB 초과 파일 거부 확인, `guide_documents` 행·Storage
  객체 실제 생성 확인(검증 후 정리). Vercel 프리뷰(Supabase 키 미등록 상태)에서는 업로드 시도
  시 "가이드 저장소가 설정돼 있지 않아요"로 크래시 없이 처리되는 것까지 확인.
- #42 임베딩 생성·저장 및 처리 상태 관리 — `app/api/guides/upload/route.ts`가 응답 직전
  `after(() => processGuideDocument(documentId))`로 백그라운드 처리를 건다(#34의
  `logUsage`와 같은 fire-and-forget 패턴). `lib/rag/process-document.ts`(신규)의
  `processGuideDocument(documentId)`가 Storage에서 원본 재다운로드 → `chunkMarkdown`(#41)
  → `embedMany`로 배치 임베딩 → `guide_chunks` insert → `status: ready`, 어느 단계든
  실패하면 `status: failed`(에러 메시지 컬럼은 없음, UI가 이미 고정 문구를 보여주고 있어서
  추가 안 함). 임베딩 입력 텍스트는 `headingPath + content`를 합친 것(검색 문맥 보존,
  #41 설계와 동일 이유)이지만 `guide_chunks.content`엔 본문만 저장(#44 청크 미리보기가
  헤딩 중복 없이 깔끔하게 보이도록). `lib/llm.ts`에 `getGenerationModel()`과 같은 모양의
  `getEmbeddingModel()`을 추가(mock/gemini 분기) — mock은 텍스트를 시드로 쓰는 LCG로
  결정적 768차원 가짜 벡터를 반환해서 API 키 없이도 파이프라인 전체(끝까지 `status: ready`로
  떨어지는 것까지)를 테스트할 수 있게 함. **계획 중 실제 라이브 호출로 발견한 문제**:
  `guide_chunks.embedding vector(768)` 컬럼 주석이 가리키던 `text-embedding-004` 모델이
  단종됨(`models/text-embedding-004 is not found ... or is not supported for
  embedContent`) — `ListModels`로 확인한 실제 사용 가능 모델은 `gemini-embedding-001`/`-2`/
  `-2-preview`뿐이라 `gemini-embedding-001`로 교체. 이 모델 기본 출력은 3072차원이지만
  `embed`/`embedMany` 호출 시 `providerOptions: { google: { outputDimensionality: 768,
  taskType: 'RETRIEVAL_DOCUMENT' } }`를 주면 정확히 768차원으로 받을 수 있어서(라이브 확인)
  DB 컬럼은 안 바꾸고 호출 옵션(`lib/llm.ts`의 `GUIDE_EMBEDDING_PROVIDER_OPTIONS`, 호출부가
  재사용하도록 export)과 마이그레이션 주석만 정정(`-- gemini-embedding-001 기준...`).
  `outputDimensionality`/`taskType`은 `.embeddingModel(modelId)` 생성 시점엔 못 주고
  호출 시점 providerOptions로만 가능(라이브 확인) — 검색 질의 임베딩은 `taskType:
  RETRIEVAL_QUERY`를 써야 함(비대칭 임베딩), STAGE 6에서 연결 예정. 실제 Supabase +
  실제 Gemini API로 end-to-end 검증: `LLM_PROVIDER=gemini`/`mock` 각각 업로드 →
  `status: ready` + `guide_chunks`에 768차원 임베딩 확인, 청크 0개 되는 문서(frontmatter만
  있는 경우)는 `status: failed`로 떨어지는 것까지 확인(검증 후 테스트 데이터 정리).
- #43 문서 목록 상태 polling 및 재업로드 — `app/api/guides/route.ts`(GET)가 데모 guide_set의
  문서 목록 + 청크 개수 + 규칙 개수(정규식 추출, 신규 `lib/rag/rule-ids.ts`)를 반환하도록
  만들어서 STAGE 5 내내 남아있던 mock `docList` 8개를 제거. `features/guides/
  use-guide-documents.ts`의 `useGuideDocuments`가 **처리 중(`status: processing`)인 문서가
  하나라도 있을 때만** 2초 간격으로 polling하고 전부 끝나면 자동 정지(불필요한 요청 방지).
  `app/api/guides/[id]/route.ts`(DELETE)로 삭제 버튼을 실제 삭제에 연결 — `guide_chunks`는
  `on delete cascade`로 같이 삭제, Storage 원본도 같이 제거. 원래 체크리스트엔 없었지만,
  로컬 상태만 지우는 식으로 하면 다음 polling에서 서버 데이터가 그대로 다시 나타나는 회귀가
  실제 테스트 중 발견돼서 이 이슈 범위에 포함(작아서 같은 PR, 커밋은 분리). 재업로드(실패한
  문서 다시 올리기)는 업로드 라우트(`app/api/guides/upload/route.ts`)가 `documentId`를
  FormData로 같이 받으면 "교체" 경로로 분기 — 기존 청크를 지우고 같은 storage_path에 upsert,
  status를 다시 `processing`으로 돌려 `processGuideDocument`(#42)를 재실행, 같은 document id를
  유지해서 행이 늘어나지 않음. `guides-page.tsx`의 `?state=`는 명시적으로 줬을 때만 mock을
  쓰고 그 외엔 전부 실제 데이터(#10의 dev-state 패턴 유지). 실제 Supabase + 실제 Gemini
  API로 end-to-end 검증: 업로드 → polling으로 ready 전환 후 자동 정지, 삭제 → 새로고침해도
  안 돌아옴, 실패 문서 재업로드 → 같은 document id로 상태·청크만 교체(중복 없음) 확인.
- #44 청크 미리보기 시트 — `guides-page.tsx`의 "청크 보기" Sheet가 문서와 무관하게 항상
  `mocks/guides.ts`의 하드코딩된 `chunkRows` 3개만 보여주던 걸 실제 `guide_chunks` 데이터로
  연결. 신규 `app/api/guides/[id]/chunks/route.ts`(GET)가 `guide_chunks`를 `id` 오름차순
  (= `process-document.ts`가 단일 insert로 넣은 원본 문서 순서, 별도 순서 컬럼 추가 안 함)으로
  조회해서 `{ id, path(heading_path, 빈 값이면 '본문'), content, tokenCount, rules }` 반환.
  `rules`는 저장 안 하고 `extractRuleIds`(#43)를 청크 단위로 그때그때 재계산. 응답엔
  `embedding` 컬럼 제외(768차원 벡터를 UI가 안 써서 payload만 커짐). `features/guides/
  list-chunks.ts`(fetch 래퍼) + `use-guide-chunks.ts`(TanStack Query, Sheet 열렸을 때만
  `enabled`) 신규. `guides-page.tsx`는 mock 상태(`?state=`)일 땐 기존 `chunkRows` 유지,
  실제 상태일 땐 새 훅 사용 — 두 경로를 같은 모양(`{key,path,tokens,rules,lines}`)으로
  매핑해 Sheet JSX 자체는 분기 없이 하나만 유지. 실제 Supabase로 `sample-guide/button.md`를
  임시 업로드해 브라우저에서 직접 검증(청크 7개·규칙 9개 `BTN-01~09`까지 정확히 표시,
  검증 후 테스트 문서 삭제), mock 상태 회귀 없음도 확인. **머지 전 발견**: 이 PR의 Vercel
  프리뷰에서는 `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`가 Vercel에 미등록이라(#34 노트와
  동일 원인) `/api/guides`가 500을 내는데, 화면은 에러 문구 없이 "아직 올린 가이드가 없어요."
  빈 상태로 조용히 떨어짐(#40이 의도한 "크래시 없이 처리" 패턴이 목록 조회에도 적용된
  결과) — 버그로 보고 고치진 않았지만, Vercel 프리뷰에서는 이런 이유로 실데이터 기능
  검증이 원천적으로 안 된다는 걸 기록해둠. 실제 기능 검증은 로컬 + 실제 Supabase로만 가능.
- #45 샘플 가이드 시드 스크립트 — `scripts/seed-sample-guides.ts`(신규)가 `sample-guide/*.md`
  (README.md 제외, 디렉터리에서 동적으로 읽음 — 하드코딩된 파일 목록 없음)를 데모 guide_set에
  순서대로 업로드·청킹·임베딩까지 처리. 새 로직을 짜지 않고 `app/api/guides/upload/route.ts`가
  쓰는 `getOrCreateDemoGuideSetId`(#43)·`processGuideDocument`(#42)·`guideFileSchema`(#40)를
  그대로 재사용. 이미 같은 제목의 문서가 데모 set에 있으면 건너뛰는 멱등 방식으로 결정(사용자와
  상의, "항상 전체 재생성"은 기각 — 실수로 여러 번 돌려도 기존 데이터를 안 건드리는 쪽을 택함).
  Gemini 임베딩 API 레이트리밋 우려로 8개 문서를 `Promise.all`이 아니라 **순차** 처리, 한 문서
  실패가 나머지를 막지 않게 파일 단위로 에러 격리. `process.loadEnvFile('.env.local')`로 독립
  실행 가능하게 했는데, `lib/env.ts`가 모듈 import 시점에 Zod로 `process.env`를 검증해서
  **`loadEnvFile` 이후 동적 `import()`로 lib 모듈을 가져와야** 함(일반 top-level import는
  ESM 호이스팅 때문에 `loadEnvFile`보다 먼저 실행돼서 막힘). `tsx`를 devDependency로 추가,
  `npm run guides:seed`로 실행 — tsx가 `tsconfig.json`의 `@/*` 경로 별칭을 추가 설정 없이
  resolve하는 것까지 실제로 확인함. **실제 발견한 함정**: 로컬 `.env.local`이 실제로는
  `LLM_PROVIDER=mock`이라 첫 실행이 가짜 임베딩으로 들어감 — 이건 테스트 데이터가 아니라
  서비스가 실제로 쓸 데모 데이터라 즉시 지우고 `LLM_PROVIDER=gemini npm run guides:seed`(셸
  export가 `.env.local` 값보다 우선하는 것 먼저 확인하고 진행)로 재시드. 최종적으로 실제
  Supabase + 실제 Gemini API로 8개 전부 `ready` 생성, 재실행 시 8개 전부 "건너뜀"(멱등) 확인,
  `/guides` 화면에서 청크·규칙 개수까지 실제 값으로 뜨는 것까지 브라우저로 확인.
- **STAGE 5 마일스톤 이슈 6개(#40~#45) 전부 완료.** 마일스톤 자체는 사용자 요청으로 아직
  열어둠(나중에 직접 닫기로 함).

### STAGE 6 · RAG 생성 연결·가이드 검색 (이슈 6개: #46~#51, 진행 중)
- #46 match_guide_chunks 함수와 검색 모듈 — `supabase/migrations/
  20261110084132_match_guide_chunks.sql`의 `match_guide_chunks` SQL 함수(pgvector 코사인
  유사도, 기존 `hnsw` 인덱스를 그대로 탐)와 이를 호출하는 `lib/rag/search.ts`의
  `searchGuideChunks(supabase, guideSetId, query, matchCount)`. `guide_set_id`로 필터링하고
  `guide_documents.status = 'ready'`인 문서의 청크만 대상으로 함(processing/failed 문서
  청크가 검색에 섞이는 걸 막는 안전장치). `security definer` 아님 — `guide_chunks`는 #39에서
  RLS만 켜고 정책을 안 만든 상태라 anon/authenticated는 애초에 못 보고, 호출하는 쪽(`/api/chat`,
  향후 검색 API)이 전부 서버 라우트에서 `createSupabaseAdminClient()`(service-role)를 쓰는
  기존 패턴을 그대로 따르면 돼서 새 RLS 정책이나 definer 권한이 필요 없었음. 질의 임베딩은
  `lib/llm.ts`에 새로 추가한 `GUIDE_QUERY_EMBEDDING_PROVIDER_OPTIONS`(`taskType:
  RETRIEVAL_QUERY`)로 요청 — #42에서 문서 저장용(`RETRIEVAL_DOCUMENT`)을 쓸 때부터 "검색
  질의는 추후 RETRIEVAL_QUERY, STAGE 6에서"라고 남겨뒀던 주석을 실제로 채움(비대칭 임베딩,
  같은 taskType을 재사용하는 것보다 검색 품질이 더 좋음). `match_threshold`는 함수 파라미터로
  노출만 해두고 느슨한 기본값(0.3)만 둠 — 정교한 튜닝은 별도 이슈(#51)에서, 그때 함수나
  TS 모듈을 재설계할 필요 없이 값만 조정하면 되게. 프롬프트 주입(#47)·검색 API/UI(#50)는
  의도적으로 범위 밖에 둠. **실제 발견한 함정**: 구현 중 `supabase db push`가 연결 타임아웃으로
  실패 — 실제 Supabase 프로젝트가 무료 티어 자동 정지(INACTIVE) 상태였음, CLI엔 재시작 명령이
  없어서 대시보드에서 사용자가 직접 "Restore project"로 복구(로그인 폼에 비밀번호가
  자동완성돼 있었지만 실제 계정 인증이라 직접 안 눌렀음 — 사용자에게 요청). 복구 후 마이그레이션
  적용 성공. 라이브 검증(임시 스크립트, 커밋 안 함): 관련 질의("버튼 색상이 뭐예요?")는
  `tokens.md`/`button.md` 청크가 유사도 0.72~0.75로, 무관한 질의("환불 정책이 뭐예요?")는
  유사도 ~0.54로 뚜렷하게 낮게 나와 의미적으로 맞는 순위가 나오는 것까지 확인(이 수치는 #51
  임계값 튜닝의 실측 참고자료로 남겨둠). `vector` 파라미터를 `number[]`로 그대로 `.rpc()`에
  넘겼을 때 직렬화 문제가 생길까 우려했는데 추가 처리 없이 바로 동작함.
- #47 생성 프롬프트에 가이드 주입 + 문서 내 지시문 무시 처리 — `app/api/chat/route.ts`에
  `fetchGuidelines(query)` 추가, 사용자의 **최신 메시지**(`recentMessages.at(-1)!.content`)로
  `searchGuideChunks`(#46)를 호출해 `lib/generate-prompt.ts`의 빈 `<guidelines></guidelines>`
  블록(#18 때부터 플레이스홀더로 남아있던 자리, STAGE 2 노트 참고)을 실제로 채움. 1차 생성이
  실패해 재생성할 때도 같은 검색 결과를 재사용(같은 요청이라 재검색 불필요). `formatGuidelines()`가
  각 청크를 `[G1] 문서명 — 헤딩경로\n본문` 형태로 번호 매겨 넣는데, 이 `G1/G2...` 번호 체계는
  STAGE 2 때 이미 써둔 "[G1][G3] 인용하라" 출력 지시문·`mocks/search.ts`의 검색 화면 목업과
  맞춘 것(#48 출처 칩이 나중에 같은 번호 체계로 파싱할 수 있게). `createSupabaseAdminClient()`가
  null이거나 데모 guide_set이 없거나 검색이 예외를 던지면 전부 빈 배열로 폴백해 `/api/chat`
  자체는 항상 성공(기존 `app/api/chat/route.test.ts` 94개 테스트가 수정 없이 그대로 통과한 게
  이 폴백이 실제로 작동한다는 증거). **보안**: `/guides`에서 누구나 `.md`를 업로드할 수 있어서
  (#40) `<guidelines>` 안 내용은 신뢰 안 된 텍스트 — 기존 "지시문 무시하라" 소프트 방어에 더해,
  문서 내용에 리터럴 `</guidelines>`가 섞여 있으면 태그가 조기에 닫혀 그 뒤 텍스트가 시스템
  영역처럼 보이는 탈출 수법을 문자열 치환(`sanitizeGuidelineContent`)으로 막음. "가이드 적용"
  토글(`app-shell.tsx`의 `guideEnabled`, 지금은 로컬 `useState`로만 존재)은 의도적으로 손대지
  않음(#49), 이번 PR은 토글과 무관하게 항상 주입. 실제 Supabase + 실제 Gemini로 라이브 검증:
  "저장 버튼 하나 만들어줘" → `[G1][G2][G3]` 인용 + 실제 button.md 규칙(`variant="primary"`,
  `type="submit"`, `justify-end gap-inline`)이 그대로 반영된 코드 생성 확인, "일반적인 카드
  하나 만들어줘"도 card.md 반영 확인. `LLM_PROVIDER=mock`(기본값) 경로도 에러 없이 정상 동작
  확인(메모리 `feedback_test_default_provider_path` 습관 유지).
- #48 출처 전달(응답 헤더)과 출처 칩·원문 모달 — #47이 서버에서 계산한 `guidelines`(어떤
  청크를 썼는지)를 클라이언트가 볼 수 있게 연결. 사실 이 UI는 STAGE 2(#102)에서 v0 원본에
  있던 "참고한 가이드" 칩/다이얼로그를 "RAG 붙으면 다시 만들 것"이라며 일부러 지웠던 자리라,
  그때 지워진 원본 코드를 git show로 찾아서 같은 모양(칩 여러 개 + 클릭하면 원문 다이얼로그)을
  실제 데이터로 재현. `lib/rag/guideline-sources.ts`(신규)의 `toGuidelineSources()`가
  검색 결과를 `G1,G2...` 번호 + 240자 발췌로 변환(프롬프트 주입용 `formatGuidelines`와는
  별개 — 전체 본문 대신 발췌만), `app/api/chat/route.ts`가 `X-Guideline-Sources` 응답
  헤더로 실어 보냄. 한글 비중이 높은 텍스트라 `encodeURIComponent`(바이트당 최대 9배
  증가) 대신 **base64**(약 1.33배)로 인코딩 — 실측으로 헤더 크기 3.3KB 확인(안전한 수준).
  `chat.tsx`가 헤더를 읽어 어시스턴트 메시지 아래에 "참고한 가이드" 칩을 그리고 클릭하면
  다이얼로그로 발췌를 보여줌. 인라인 `[G1]` 텍스트를 클릭 가능한 링크로 파싱하진 않음 —
  그건 `/search` 화면(`search-page.tsx`의 `Citation` 컴포넌트, #50 몫) 패턴이고, 채팅 쪽
  원본 v0 디자인도 설명 문장은 텍스트 그대로 두고 별도 칩 목록만 인터랙티브했음. `messages.
  sources jsonb`(#12 스키마부터 있었는데 지금까지 미사용이던 컬럼)에 저장·복원까지 연결해서
  새로고침해도 칩이 안 사라짐(새 마이그레이션 없이 기존 `saveMessage`/`getLatestSession`에
  필드만 추가). 단위 테스트(`guideline-sources.test.ts` 신규 + `route.test.ts`/
  `session-persistence.test.ts` 보강) 102개 전부 통과, 실제 Supabase + 실제 Gemini로
  라이브 검증: 칩 5개 정상 표시, 클릭 시 실제 button.md 발췌 표시, 새로고침해도 칩 유지
  확인. `LLM_PROVIDER=mock`(기본값)도 헤더가 빈 배열로 정상 반환되는 것 확인.
- #49 가이드 적용 토글 연결 — `components/layout/app-shell.tsx`의 "가이드 적용" 스위치
  (`guideEnabled`)가 v0 목업 때부터 로컬 `useState`로만 존재해 꺼도 아무 효과가 없던 걸
  실제로 `/api/chat`의 검색·주입 on/off에 연결. `lib/guide-preference-store.ts`(신규,
  전역 Zustand 스토어)로 상태를 옮김 — `AppShell`(레이아웃)과 `Chat`(workspace feature)이
  서로 다른 레이어라 한쪽이 다른 쪽 스토어에 의존하면 안 돼서(폴더 컨벤션상 `components/
  layout/`은 특정 feature에 의존 금지), 중립적인 `lib/`에 단일 목적 스토어를 새로 둠(기존
  `workspace-store.ts`에 억지로 안 끼워 넣음). `chat.tsx`가 `/api/chat` 요청 바디에
  `guideEnabled`를 실어 보내고, 서버는 `false`면 `fetchGuidelines` 호출 자체를 건너뜀
  (#47의 "Supabase 키 없을 때 빈 배열 폴백"과 달리 임베딩 생성+DB 조회 자체를 생략해서
  지연·비용도 같이 줄어듦). 출처 칩(#48)은 `sources`가 비면 이미 자동으로 안 뜨므로 추가
  UI 분기 불필요. "적용할 가이드: Sample DS" 드롭다운(가이드 세트 선택)은 범위 밖으로
  안 건드림 — guide_set이 데모 하나뿐이라 아직 선택지 자체가 무의미. 테스트: `createSupabase
  AdminClient`/`findDemoGuideSetId`를 모킹해서 `guideEnabled: false`면 `findDemoGuideSetId`가
  호출 안 되고 `true`/생략이면 호출되는 걸 검증하는 테스트 2개 신규(104개 전부 통과). 실제
  Supabase + 실제 Gemini로 라이브 검증: 토글 끄고 요청 → 응답 헤더가 `[]`의 base64(`W10=`)로
  나오고 칩 안 뜸, 생성 코드도 button.md 규칙을 덜 따르는 더 일반적인 결과로 확인. 토글
  다시 켜고 요청 → card.md 칩 5개 정상 복원 확인(on/off 비교 — STAGE 6 마일스톤 완료 기준의
  핵심 포인트).
- **STAGE 6 마일스톤 완료 기준("가이드 적용 on/off 비교 시 규칙 반영 차이가 보이고, 출처
  칩으로 근거를 확인할 수 있다")이 #47~#49로 전부 실제 동작하는 것까지 확인됨.**
- #50 가이드 검색 화면 (청크 목록 + 요약 스트리밍) — `/search`를 v0 목업에서 실제 검색·답변
  흐름으로 연결. `app/api/guides/search/route.ts`(신규)가 `searchGuideChunks`(#46)로 관련
  청크를 찾고, 코드 검증이 필요 없는 평문 답변이라 `/api/chat`(#27, AST 검증 때문에 합성
  스트림)과 달리 `streamText().textStream`을 `TextEncoderStream`으로 바로 파이프해 진짜
  토큰 단위 실시간 스트리밍을 함. 검색 결과 0개 → 모델 호출 없이 결정적으로 고정된
  no-result 응답(할루시네이션 방지), Supabase/guide_set 문제 → 500 에러로 구분 —
  `Content-Type`(application/json vs text/plain)으로 클라이언트가 두 경우를 가름.
  `lib/search-prompt.ts`(신규)는 `generate-prompt.ts`에서 export한 `formatGuidelines`를
  재사용(번호 매기기·프롬프트 인젝션 방어를 코드 생성용과 공유). `GuidelineSource`(#48)에
  `similarity` 필드 추가(관련 가이드 패널 유사도 바 표시용). `search-page.tsx`는
  `guides-page.tsx`(#44)가 쓴 `isMockState` 패턴 재사용 — `?state=` 데모 6종
  (`e2e/a11y.spec.ts`가 검사 중)은 그대로 보존, 실제 데이터 경로를 병렬로 추가. 인용
  `[G1]` 파싱·관련 가이드 패널 매핑은 mock/실제 공통 구조로 통일. **실제 발견한 버그**:
  `SearchPage`의 기존 `initialState = 'initial'` 기본값이 mock state 이름과 겹쳐서,
  `?state=` 없이 일반 접속해도 전부 mock 경로로 빠지고 있었음 — 기본값 제거로 수정,
  a11y 테스트(16개)로 회귀 없음 재확인. 실제 Supabase + 실제 Gemini로 라이브 검증:
  관련 질문 → 실시간 스트리밍 답변 + 실제 인용·유사도(0.81, 0.77 등) + 인용 클릭 시
  해당 카드로 스크롤 확인. 완전히 무관한 질문("환불 정책", "오늘 날씨")도 임계값(0.3)이
  느슨해 결과가 나오는 것 확인 — no-result 트리거 자체는 유닛 테스트로 검증됐고, 임계값을
  실제로 의미 있게 만드는 건 #51에서.
- #51 검색 결과 없음 처리 및 유사도 임계값 튜닝 — `match_guide_chunks`(#46)의 느슨한 기본값
  (0.3)이 사실상 아무것도 못 걸러서(#50에서 "오늘 날씨가 어떤가요?" 같은 완전 무관한 질문도
  결과가 나오는 걸 발견) 실제 Supabase + 실제 Gemini로 관련 질의 5개·무관 질의 5개(각 상위
  5개 결과, 총 25개씩)의 원시 유사도를 측정. 관련 질의는 전부 0.666~0.808, 무관 질의는
  전부 0.504~0.596으로 겹치는 구간 없이 깔끔하게 갈림 — 단, 이건 문서 8개짜리 좁은 주제
  범위에서 나온 결과라 규칙이 훨씬 방대해지면 이 폭이 좁아지거나 겹칠 수 있다는 것도 같이
  기록해둠(실측 샘플 크기·다양성의 한계, 나중에 규모가 커지면 샘플을 늘리고 극값 대신
  분위수 기반으로, `eval/prompts.json`처럼 holdout 검증까지 가야 함).

  같은 `match_guide_chunks`를 `/api/chat`(생성 주입)과 `/api/guides/search`(직접 답변)
  두 곳이 쓰는데 틀렸을 때 손해 방향이 반대라서(생성은 가이드를 놓치면 RAG 효과 자체가
  사라지는 손해가 크고 잘못 주입해도 프롬프트가 알아서 거르니 손해가 작아 recall 우선,
  검색은 무관한 내용으로 그럴듯하게 답변하면 손해가 크고 결과 없음은 다시 검색하면 그만이라
  precision 우선) 임계값을 하나가 아니라 둘로 분리: `GUIDELINE_INJECTION_MATCH_THRESHOLD
  = 0.5`(생성용, 관련 질의 범위보다 충분히 낮게), `GUIDE_SEARCH_MATCH_THRESHOLD = 0.65`
  (검색용, 두 클러스터 사이 빈 구간 한가운데). `lib/rag/search.ts`의 `searchGuideChunks`에
  `matchThreshold` 파라미터 추가, SQL 함수 기본값도 0.3→0.5로 교체(향후 threshold 안
  넘기는 직접 호출 안전망). 두 라우트 테스트에 실제로 올바른 임계값 상수를 넘기는지 검증하는
  어서션 추가. 실제 Supabase + 실제 Gemini로 라이브 검증: #50 때 뚫렸던 무관 질의 3개
  전부 결과 없음으로 정상 차단, 관련 질의는 여전히 정상 답변, `/api/chat` 생성 경로도
  회귀 없이 가이드 5개 정상 주입 확인.

- **STAGE 6 · RAG 생성 연결·가이드 검색 마일스톤 이슈 6개(#46~#51) 전부 완료, 마일스톤
  CLOSED.**

### STAGE 7 · 접근성 자동 검사 (이슈 5개: #52~#56, 진행 중)
`/workspace`의 "접근성 검사" 패널(`features/workspace/preview.tsx`)은 지금까지 `fixed`
prop 하나로 92점/100점 두 상태만 흉내 내는 완전한 v0 목업이었고, axe-core는 프로젝트
전체에서 `e2e/a11y.spec.ts`(GuideUI 서비스 자체 화면 검사, #15)에만 쓰이고 있어서 "AI가
생성한 컴포넌트"를 검사하는 기능은 이번 STAGE에서 처음 실제로 연결됨.
- #52 샌드박스 a11y 러너 (axe-core) + postMessage — Sandpack 가상 파일 `/App.tsx`의
  `useEffect` 안에서 axe-core(4.13.0, `@axe-core/playwright`와 버전 맞춤 — 서비스 자체
  화면 검사와 생성 컴포넌트 검사가 같은 규칙 세트를 쓰게)를 CDN `<script>` 태그로 직접
  로드하고(`onload` 콜백으로 로드 완료 명시 확인), 다음 페인트(double `requestAnimationFrame`)가
  끝난 뒤 `axe.run()`을 실행해 결과(`violations`/`incomplete`)를 `window.top.postMessage`로
  부모 창에 전달. `externalResources`(Tailwind CDN처럼 로드 순서 안 가리는 것)가 아니라
  `/App.tsx` 자체에 넣은 이유는 React 마운트 완료가 보장된 `useEffect`를 기준점으로 삼기
  위함. double rAF를 쓴 이유는 Tailwind CDN이 MutationObserver로 새 클래스를 비동기
  재처리해서, 마운트 직후 바로 검사하면 색상 대비처럼 계산된 스타일에 의존하는 규칙이
  아직 반영 안 된 상태를 볼 위험이 있어서(`setTimeout` 고정 지연은 #31/#36에서 이미 두 번
  레이스를 만들었던 패턴이라 피함). **실제 라이브 테스트로 발견한 버그**: Sandpack이 코드
  변경마다 매번 새 iframe/window를 만드는 게 아니라 같은 문서 안에서 모듈만 갈아끼우는
  경우가 있어서 `window.axe`가 이전 마운트의 실행과 공유되고, 이전 `axe.run()`이 끝나기
  전에 새 실행이 시작되면 axe-core가 `"Axe is already running"` 예외를 던짐 — `window`에
  프로미스 체인을 걸어 이전 실행 완료 후 이어서 실행하도록 직렬화(`runAxeSerialized`)하고,
  그래도 겹치는 경우를 대비해 해당 메시지는 "다른 실행이 진짜 결과를 곧 보낼 것"이라는
  뜻이라 가짜 실패로 보고하지 않고 무시하도록 방어 처리. 수신 측(#53)이 아직 없어서
  브라우저 콘솔에 직접 리스너를 등록해 검증: 실제 위반(`page-has-heading-one`, h1 없음)이
  axe-core 표준 형식 그대로 postMessage로 도착하는 것, 연속 3회 생성 요청에도 에러 없이
  결과만 오는 것(동시성 수정 검증) 확인. 테스트는 `npm run build && npm start`(프로덕션
  빌드)로 진행 — dev 모드는 StrictMode 이중 마운트로 Sandpack 미리보기가 멈춰 보이는
  알려진 제약(#20/#21 노트) 때문.
- #53 부모 창 결과 수신 + Zod 검증 — #52가 샌드박스에서 postMessage로 보내는 axe 결과를
  `/workspace`가 실제로 받아서 검증하고 store에 저장. `GeneratedComponent.tsx`는 LLM이
  만든, axe 러너와 같은 iframe/window에서 런타임에 임의의 JS를 실행할 수 있는 코드라
  가짜 `a11y-result`를 postMessage로 직접 주입할 수 있다는 걸 고려해, 타입 태그만 보고
  신뢰하지 않고 구조까지 `z.discriminatedUnion`으로 검증(#22 AST 검증·#47 프롬프트
  인젝션 방어와 같은 "신뢰 경계에서는 검증한다" 원칙의 연장). `features/workspace/
  a11y-message.ts`(신규)는 axe-core 전체 타입을 그대로 안 쓰고(전이 의존성일 뿐 직접
  의존성 아님) 실제 쓸 필드(`id`, `impact`, `help`, `helpUrl`,
  `nodes[].{html,target,failureSummary}`)만 최소로 정의. 리스너(`use-a11y-result-listener.ts`)는
  Preview 안이 아니라 `Workspace` 컴포넌트에 한 번만 건다 — 모바일/데스크톱 레이아웃에
  따라 Preview 인스턴스가 0~2개 동시에 존재할 수 있어서(`workspace.tsx`), Preview 내부에
  걸면 같은 메시지가 중복 처리된다. `preview.tsx`가 `previewCode` 변경 시
  `resetA11yResult()`를 호출해 이전 코드의 검사 결과가 새 코드의 결과인 것처럼 잠깐
  남아있는 걸 막고, 에러가 오면 이전 위반 목록도 같이 비워서(결과 없음 + 에러가 오래된
  결과를 최신으로 보여주는 것보다 정직함) 스테일 데이터를 방지. 실제 Supabase + 실제
  Gemini로 프로덕션 빌드 라이브 검증: 생성 요청 후 스토어에 실제 axe 결과가 정확한
  스키마 형태로 채워지는 것, 코드가 바뀔 때 이전 결과가 지워지고 새 결과로 교체되는 것,
  조작된 메시지(`violations`가 문자열)를 postMessage로 직접 보내도 스토어가 전혀 안
  바뀌는 것(Zod 검증이 실제로 막음), 무관한 메시지는 조용히 무시되는 것, `a11y-error`가
  오면 이전 위반 목록도 같이 비워지는 것까지 확인(테스트용 `window.__store` 노출은
  검증 후 되돌려서 커밋 안 함).
- #54 접근성 패널 및 점수 계산 (PR #133) — `preview.tsx`의 "접근성 검사" 패널을 `fixed` prop
  기반 v0 목업에서 #53이 store에 채워둔 `a11yViolations`/`a11yIncomplete`/`a11yError` 실제
  데이터로 교체. 점수는 `features/workspace/a11y-score.ts`(신규)의 `calculateA11yScore`가
  심각도별 가중치(critical 15/serious 10/moderate 5/minor 2)만큼 100점에서 감점(0점 바닥),
  위반 목록은 `sortByA11ySeverity`로 심각도 내림차순 정렬 후 배지(한국어 라벨) + `help` 텍스트로
  나열. 토큰에 danger/warning/success 3단계뿐이라 위반은 전부 danger 톤, "확인 필요"
  개수만 warning 톤 텍스트로 요약 줄에 표시(개별 나열은 #56). **패널 상태(검사 중/에러/결과)는
  `workspace-status.ts` 상태 머신이 아니라 store의 a11y 데이터 null 여부로 직접 판단**하도록
  설계 변경 — 애초 계획엔 `checking` 상태 전환까지 포함했는데, 최초 idle 마운트 시 자동 검사나
  수동 "다시 검사하기" 둘 다 채팅의 start/finish 흐름과 무관해서 상태 머신 이벤트가 없는
  케이스라 데이터 null 여부가 더 정확하고 간단했음(실사용처 없는 상태 전환을 미리 만드는 과설계
  회피). 기능이 없는 "수정하기"(STAGE 8) 버튼은 제거(#102와 같은 원칙).

  **PR 리뷰 중 실제 수동 편집 테스트로 버그 2건 발견, 같은 뿌리 원인**: Sandpack은 코드가
  바뀔 때마다 항상 iframe을 완전히 새로 마운트하지 않고, 변경 폭이 작으면 `GeneratedComponent`
  모듈만 Fast-Refresh로 갈아끼우고 `/App.tsx`(및 그 `useEffect([])`)는 그대로 유지한다.
  (1) 에디터에서 텍스트만 살짝 고쳐도 패널이 "검사 중이에요..."에서 영원히 안 멈췄음 —
  `App`이 리마운트 안 되니 axe 실행 `useEffect([])`가 다시 안 돎. 1차로는 `code`의 해시를
  `/App.tsx` 템플릿에 상수로 박아 `useEffect` 의존성으로 쓰는 방법(`CODE_VERSION`)을 시도해
  해결 확인(로컬에서 `window.addEventListener('message', ...)`로 직접 postMessage 도착 검증).
  (2) 사용자가 h3→h2처럼 여는/닫는 태그를 각각 수정하다 `<h3>...</h2>` 같은 찰나의 불일치가
  300ms 디바운스에 걸려 실제 컴파일 에러가 났는데, 그 뒤 완전히 고쳐도 에러 패널이 안
  풀리고 "다시 시도하기"(`useSandpackShell().restart()`, Node 프로세스 재시작용이라 이 정적
  번들러 템플릿엔 안 맞음)도 효과 없음 — Sandpack이 에러 난 모듈을 Fast-Refresh만으로 정상
  상태로 복구 못 하는 경우였음. (1)의 `CODE_VERSION` 땜질은 이 문제엔 안 통해서(우리 커스텀
  `useEffect`가 아니라 Sandpack 자체 내부 에러 상태라 디펜던시 배열로 못 건드림), 더 근본적인
  수정으로 **둘 다** 해결: `SandpackProvider`의 `key`를 `code` 해시로 지정해서 코드가 바뀔
  때마다 React가 SandpackProvider 전체를 확실히 언마운트·재마운트하게 만듦(React 표준 key
  시맨틱이라 Sandpack 내부 동작에 기대지 않음) — 이 방식이 axe 재실행도 당연히 보장하므로
  (1)의 `CODE_VERSION` 트릭은 제거(중복 메커니즘 정리). 에러 패널 "다시 시도하기"도
  `restart()` 대신 부모의 key 리마운트를 재사용하도록 교체. 로컬에서 `<h3>...안내</h2>`로
  의도적 불일치를 만들어 컴파일 에러 재현 → 닫는 태그까지 고침 → 클릭 없이 자동으로 정상
  렌더+점수 복구까지 직접 확인.

  **위 수정이 낳은 UX 트레이드오프도 같은 PR 리뷰 중 논의해서 바로 해결**: 코드가 바뀔
  때마다 곧바로 완전 리마운트하면 정확성은 맞아도, 사용자가 타이핑하다 짧게만 멈춰도(단어
  사이 등) 매번 번들러가 처음부터 다시 돌아 미리보기가 깜빡이는 문제가 생김(사용자가 직접
  타이핑해보며 지적). "수정 중인 코드까지 매번 재확정할 필요가 있는가"를 상의했고,
  VSCode 언어 서버 진단·Lighthouse/axe 패널 등 실무 도구들도 키 입력마다가 아니라 멈췄을
  때만(또는 수동 트리거) 재계산한다는 선례에 따라 "검사 결과는 eventually-consistent해도
  된다"고 결론. `files`(미리보기 자체)는 `code`에 즉시 반응해서 타이핑마다 Fast-Refresh로
  바로 갱신되게 두고, `key`에 쓰는 `codeKey`만 별도 1.2초 디바운스(`debouncedCode`)를 거치게
  분리 — 미리보기는 부드럽게 즉시 바뀌고, 접근성 재검사·에러 복구가 걸린 완전 리마운트만
  타이핑이 잠깐 멈춘 뒤로 미뤄짐. `resetA11yResult()`는 그대로 `code` 변경 즉시 실행돼서
  "검사 중"으로 정직하게 바뀌는 타이밍은 안 늦춰짐(스테일 결과를 최신인 것처럼 보여주지
  않음). 로컬에서 연속 수정으로 미리보기는 매번 즉시 반영(깜빡임 없음)되고 접근성 재검사는
  멈춘 뒤에만 확정되는 것 확인.
- #55 data-loc 주입과 위반 → 코드 줄 이동 (PR #134) — axe 결과엔 CSS 셀렉터(`nodes[].target`)와
  outerHTML(`nodes[].html`)만 있고 실제 코드 줄 번호가 없어서 #54 때 미뤄뒀던 "N번째 줄 보기"
  클릭 기능을 연결. `features/workspace/inject-data-loc.ts`(신규)의 `injectDataLoc`이 생성된
  코드를 Sandpack에 보내기 직전에만 `@babel/parser`(새 의존성 추가 없이 `lib/code/validate-
  imports.ts`와 같은 패턴으로 이미 설치된 것 재사용)로 파싱해서 모든 `JSXOpeningElement`의
  여는 태그 끝에 `data-loc="줄번호"`를 문자열 스플라이스로 끼워 넣는다 — `@babel/traverse`/
  `generator`로 AST를 재직렬화하는 대신, 파서가 주는 문자 오프셋(`start`/`end`)에 직접
  끼워 넣는 방식이라 포맷이 안 틀어지고 의존성도 안 늘어남(오프셋 큰 것부터 처리해서 삽입이
  서로 안 틀어지게 함). TypeScript가 JSX의 `data-*` 속성은 타입 체크 자체를 스킵하는 내장
  예외가 있어서, `Button`/`Card` 같은 커스텀 컴포넌트(`sandbox-components.ts`)에 끼워 넣어도
  타입 에러 없이 `{...props}`로 최종 DOM까지 그대로 전달됨(실제 확인함). 이 변환은
  `/GeneratedComponent.tsx`에만 적용되고 store·에디터·저장 버전엔 안 섞여 들어감. 타이핑
  중 일시적 문법 에러는 파싱이 실패하므로 원본 코드로 조용히 폴백해서 Sandpack 자체 컴파일
  에러 오버레이가 평소처럼 뜨게 둠(#54에서 고친 버그들의 회귀 테스트도 겸함). `preview.tsx`의
  위반 카드가 `extractLineFromViolation`(axe `node.html`에서 `data-loc` 정규식 추출)으로
  줄 번호를 찾아 있으면 버튼 표시, `<html>` 같은 코드 밖 엘리먼트를 가리키는 위반(예:
  `page-has-heading-one`)은 버튼 자체가 안 뜨는 게 맞음. 클릭 동작은 `workspace-store.ts`의
  `lineJumpRequest`/`requestLineJump`를 경유해서 `Preview`가 `Editor`나 모바일 탭 상태를
  몰라도 되게 분리 — `editor.tsx`는 코드 탭이 이미 열려 있으면 즉시 `revealLineInCenter`,
  Diff/버전 탭을 보다가 막 코드 탭으로 전환돼 Monaco가 방금 마운트된 경우는 `onMount`
  콜백에서 처리(두 경로 다 실제로 재현해서 확인). `workspace.tsx`는 같은 필드를 구독해
  모바일 레이아웃의 "미리보기" 탭을 보던 중이면 "코드" 탭으로 같이 전환. 로컬 + Vercel
  프리뷰 양쪽에서 이미지 `alt` 누락 위반을 직접 만들어 라이브 검증: 버튼 유무 구분, 코드
  탭·버전 탭 양쪽에서 클릭 시 정확한 줄로 이동 확인.
- #56 확인 필요(incomplete) 항목 분리 표시 (PR #135) — 지금까지 "확인 필요 N건"이 요약
  줄 숫자로만 표시되고 개별 항목은 안 보여줬다. axe-core의 incomplete는 "위반 확정은
  아니지만 자동으로 판단 못 해서 사람이 확인해야 하는 항목"이라 위반과 의미가 달라서,
  위반 목록과 시각적으로 분리된 별도 섹션("확인이 필요해요")으로 나열하도록 변경.
  `preview.tsx`의 `ViolationCard`를 `A11yResultCard`(`badgeTone`/`badgeLabel`을 props로
  받음)로 일반화 — 위반은 기존처럼 danger 톤+심각도 라벨, incomplete는 warning 톤+고정
  "확인 필요" 라벨(심각도가 아니라 "자동 판단 불가"라는 다른 의미라 impact를 그대로
  보여주면 확정된 위반처럼 오해할 수 있어서). `inject-data-loc.ts`의
  `extractLineFromViolation`은 이름과 달리 `A11yCheckResult` 아무거나 받는 범용 함수라
  `extractLineFromA11yResult`로 리네임만 하고 로직은 그대로 재사용 — #55가 만든 줄 이동
  인프라(`lineJumpRequest`/`requestLineJump`, `editor.tsx`/`workspace.tsx`의 수신 로직)를
  전혀 안 건드림. incomplete가 0건이면 섹션 자체를 안 그려서 "확인할 게 없다"는 의미를
  자연스럽게 전달(빈 상태 문구 별도로 안 만듦).

  **검증 중 자동화 타이핑 신뢰성 문제를 다시 겪음**: incomplete를 실제로 재현하려면
  axe가 "판단 불가"로 보는 상황(배경이 이미지라 명암비를 계산 못 하는 경우)을 만들어야
  했는데, 로컬에서는 `backgroundImage` 스타일을 가진 엘리먼트를 깔끔하게 타이핑해 성공적으로
  재현(분리된 섹션·warning 배지·줄 이동 링크까지 전부 확인). 그런데 Vercel 프리뷰에서 같은
  검증을 반복하려 하자 "picsum"→"pisum", "color"→"olor"처럼 특정 지점에서 글자가 누락되는
  현상이 여러 번 재현돼 자동화로는 깔끔한 재검증을 포기 — 사용자에게 똑같은 코드 스니펫을
  직접 타이핑(혹은 붙여넣기)해서 확인해달라고 요청했고, 사용자가 직접 확인해 정상 동작 확인.
  (참고: Monaco 자동화 타이핑 한계는 `project_monaco_tsx_highlighting_limitation` 메모리와
  별개로, 이번처럼 빠른 연속 타이핑 중 특정 지점에서 글자가 누락되는 사례가 이 세션에서
  여러 번 재현됨 — 중요한 재현 검증은 사람이 직접 하는 쪽이 더 믿을 만함.)
- **STAGE 7 · 접근성 자동 검사 마일스톤 이슈 5개(#52~#56) 전부 완료.** 목표("생성된
  컴포넌트를 렌더 직후 자동 검사한다")와 완료 기준("위반이 심각도별로 표시되고, 클릭하면
  에디터 해당 줄로 이동한다")이 전부 실제로 동작하는 것까지 확인됨. 마일스톤 CLOSED.

### STAGE 8 · AI 자동 수정 (이슈 5개: #57~#61, 진행 중)
목표: 검사 결과로 AI가 고치고 다시 검사해 개선을 증명한다.
- #57 `/api/fix` 구현 + 수정 프롬프트 (PR #136) — 접근성 패널의 위반 목록을 AI에게 보내
  고친 코드를 받아오는 "수정하기" 버튼 연결. #54에서 "아직 기능 없음"이라 뺐던 자리를
  채움 — 전후 비교 카드(#58), 수정 반복 제한(#59), 개별 위반 선택(#60), 이미지 alt
  비전 모델(#61)은 각각 다음 이슈 몫이라 이번엔 위반 전체를 한 번에 고치는 가장 단순한
  경로만 구현. `lib/fix-prompt.ts`(신규)의 `buildFixSystemPrompt`는 `generate-prompt.ts`와
  같은 출력 포맷(설명+단일 tsx 블록)을 써서 `extractCode`/`validateImports`를 그대로
  재사용 — 위반의 대표 `node.html`엔 #55가 심어둔 `data-loc="N"`이 이미 포함돼 있어서
  별도 줄 번호 추출 없이도 모델이 위치를 참고함. "관련 없는 부분은 바꾸지 말라"를 명시해
  최소 변경 유도(#58의 전후 비교가 의미 있으려면 diff가 작아야 함). `app/api/fix/route.ts`
  (신규)는 `/api/chat`과 같은 생성 파이프라인(모델·import 화이트리스트 검증+1회 재시도)을
  재사용하되 스트리밍은 안 씀(채팅 말풍선이 아닌 백그라운드 동작이라 `generateText`로
  한 번에 처리가 더 단순) — 가이드(RAG)·확인 필요(incomplete) 항목도 안 보냄(#56 원칙).
  `workspace-status.ts`의 STAGE 7 때부터 있던 `fixing` 플레이스홀더에 전환표 연결
  (`startFix`/`finishFix`/`failFix`), `idle`/`done`/`error`/`aborted` 네 상태 전부에서
  시작 가능(a11yViolations가 이 네 상태 전부에서 채워질 수 있어서 — #54 설계상 접근성
  검사가 status와 무관하게 돎). `chat.tsx`의 전송 차단은 `fixing`도 포함하도록 넓히되
  (수정 중 채팅이 결과를 덮어쓰는 경합 방지), 스트리밍 전용 UI(말풍선·중단 버튼)는
  `streaming`만 보도록 분리 — 처음엔 `isLoading` 하나로 합치려다 "수정 중에 '코드를
  생성하고 있어요' 같은 틀린 문구와 아무 효과 없는 중단 버튼이 뜨는" 부작용을 발견해서
  `isBusy`(전송 차단용)/`isLoading`(스트리밍 UI용)으로 분리. `preview.tsx`의 `handleFix`는
  성공 시 `setCode`로 기존 #54/#55 리마운트+재검사 파이프라인이 자동으로 다시 돌게
  하고(별도 재검사 구현 불필요), `kind:'fix'`로 버전 저장(`component_versions.kind`가
  #36/#37부터 이미 지원해서 새 마이그레이션 불필요). 로컬에서 실제 이미지 alt 누락+heading
  위반 컴포넌트로 end-to-end 검증: `LLM_PROVIDER=mock`(에러 없이 끝까지 돌고 버전
  저장까지 확인, mock은 고정 응답이라 실제 개선 확인 불가)과 `LLM_PROVIDER=gemini`(실제로
  80점·위반 2건 → **100점·위반 0건**, `h1`/`alt` 추가하고 나머지 코드는 그대로 유지, 위반
  0건이 되자 "수정하기" 버튼 자동으로 사라짐) 둘 다 확인. **Vercel 프리뷰 검증 중 발견**:
  Supabase 키뿐 아니라 `GOOGLE_GENERATIVE_AI_API_KEY`도 Vercel에 미등록이라 프리뷰는
  항상 `LLM_PROVIDER=mock`으로 동작 — 사용자가 "수정하기 눌렀더니 기존 코드가 몽땅
  mock 고정 응답("안내"/"예시 콘텐츠" 카드)으로 바뀐다"고 리포트해서, 이게 `/api/chat`도
  #26부터 똑같이 가진 mock의 원래 동작(입력과 무관하게 항상 같은 응답)이지 이번 PR의
  새 버그가 아니라는 걸 설명함 — RAG/생성 관련 PR들의 기존 제약("Vercel 프리뷰는 스모크
  테스트만, 실동작 검증은 로컬 + 실제 키로")이 `/api/fix`에도 그대로 적용된다는 걸 이번에
  명시적으로 재확인한 셈. 버전 탭에 새 항목이 안 보이는 것도 같은 이유(Supabase 키 없어서
  세션 자체가 안 만들어짐)로 정상.
- #58 자동 재검사 및 전후 비교 카드 (PR #137) — "수정하기" 후 패널이 조용히 새 점수로만
  바뀌던 걸 전후 비교 카드로 채움. v0 목업에 원래 있던 "92점→100점 · 위반 1건→0건 ·
  해결: heading-order" 자리를 실제 데이터로 되살림(#54 때 데이터 없어서 뺐던 자리).
  "자동 재검사" 자체는 #54/#55 파이프라인이 `setCode(fixedCode)` 한 번으로 이미 공짜로
  수행 — 새로 구현한 게 없음. 마일스톤 완료 기준의 "diff로 설명할 수 있다"도 #38의
  Diff 탭이 이미 임의의 두 버전을 비교할 수 있어서 추가 작업 불필요.

  핵심 문제는 "전"과 "후" 수치를 아는 시점이 다르다는 것 — "전"은 `/api/fix` 호출
  직전에 알 수 있지만 "후"는 `setCode` 이후 #54의 디바운스+리마운트+axe 재실행을 거쳐
  비동기로 나중에 도착한다. `pendingFixRef`에 "전" 수치를 담아뒀다가, `a11yViolations`/
  `a11yError`가 다시 채워지는 시점(재검사 완료)을 감지하는 이펙트에서 비교를 완성하고
  버전을 저장 — #57에서 `setCode` 직후 바로 하던 저장을 이 시점으로 옮김(정확한
  `a11yScore`를 같이 저장하기 위해). `dispatch('finishFix')`도 재검사가 끝난 뒤로
  미뤄서 "수정하고 있어요" 로딩이 재검사까지 포함해서 끝나게 함(버튼이 먼저 풀렸다가
  몇 초 뒤 점수가 바뀌는 것보다 자연스러움). 재검사 자체가 실패(`a11y-error`)해도
  영원히 멈추지 않도록 그 경우도 `finishFix`로 풂. `isFixUpdateRef`로 "다음 code
  변경이 수정 때문인지"를 구분해서, 채팅 재생성·수동 편집처럼 수정과 무관한 code
  변경이 일어나면 보여주던 비교 카드를 자동으로 지움.

  `session-persistence.ts`의 `saveVersion`에 `a11yScore` 파라미터 추가해
  `component_versions.a11y_score`(#12 스키마 때부터 있었는데 지금까지 비어있던 컬럼)에
  기록 — `version-list.ts`는 이미 이 컬럼을 읽고 있고 `editor.tsx`의 버전 탭도 이미
  "· 접근성 {score}점" 표시를 준비해뒀어서(#37) 저장만 하면 화면에 바로 나타남, 추가
  UI 변경 불필요. `generate`/`manual` 버전의 `a11y_score`는 이번에 안 건드림(채팅 생성
  흐름까지 건드리는 건 더 큰 결정이라 범위 밖). 해결된 규칙은 `A11yCheckResult.id`(axe
  규칙 id)를 그대로 나열(v0 목업과 동일, 친화적 이름 매핑은 과설계).

  로컬에서 `LLM_PROVIDER=gemini`로 end-to-end 검증: 이미지 alt 누락 위반 생성(85점·
  위반 1건) → 수정하기 → "85점 → 100점 · 위반 1건 → 0건 · 해결: image-alt" 카드 정확히
  표시, 버전 탭에 "v23 · 수정 · 접근성 100점" 표시(#37부터 죽어있던 UI가 처음 살아나는
  순간), 수정 후 수동 편집하면 비교 카드가 자동으로 사라지는 것(`isFixUpdateRef` 가드)
  까지 확인.
- #59 수정 반복 제한(최대 2회)과 수동 확인 안내 (PR #138) — "수정하기"를 몇 번이든 누를
  수 있던 걸 최대 2회로 제한. 레이아웃 구조 변경이 필요하거나 디자인 의도가 모호한 위반은
  AI가 반복해도 안 고쳐질 수 있어서, 무한히 눌러보게 두는 대신 일정 횟수 뒤엔 "자동
  수정으로 모두 해결하지 못했어요. 남은 위반은 직접 확인해 주세요."로 안내. #58이 이미
  만든 생명주기(`fixComparison`/`isFixUpdateRef` — 코드 변경이 수정 때문인지, 채팅
  재생성·수동 편집 때문인지 구분)를 그대로 재사용해서 `fixAttempts` 카운터도 같은 지점에서
  리셋(새 생성/편집은 "새로운 문제"라 시도 횟수를 다시 줌). `handleFix` 호출 시마다
  (성공/실패 무관) 카운트 — 실패도 봐주면 네트워크 문제로 무한 재시도가 가능해지는 구멍이
  생기기 때문. `preview.tsx` 로컬 state로 충분(전역 스토어에 넣을 이유 없음, 과설계 방지).
  "다시 검사하기"는 그대로 둠(수정이 아니라 단순 재검사라 반복 제한과 무관).

  로컬에서 `LLM_PROVIDER=mock`으로 검증 — 실제 Gemini는 지금까지 테스트한 위반을 전부
  한 번에 고쳐버려서 "AI가 반복해도 못 고치는 상황"을 자연스럽게 재현하기 어려웠는데,
  mock은 입력과 무관하게 항상 같은 고정 응답을 반환해서 이 시나리오를 결정적으로
  재현하기에 오히려 적합했음(테스트 전략의 뜻밖의 활용). 1차 시도(95점·위반 1건 잔존)
  후에도 버튼 유지, 2차 시도 후(안 고쳐짐) 버튼이 안내 문구로 교체, 수동 편집 시 카운트
  리셋되어 버튼 재등장까지 확인. **Vercel 프리뷰 테스트 중 발견(우리 코드와 무관)**:
  Vercel에 로그인한 상태로 프리뷰를 보면 Vercel이 자동으로 주입하는 "Vercel Toolbar"
  (댓글/피드백 위젯)가 "c" 키를 전역 단축키(댓글 모드 열기)로 쓰는데, 이게 Monaco
  에디터에 포커스가 있어도 키 입력을 가로채서 "c"가 아예 안 써지는 현상을 발견 —
  프로젝트 의존성에 그런 패키지가 없는 것까지 확인해서 Vercel 플랫폼 자체의 동작임을
  확인함, 로그인 안 한 일반 방문자는 영향 없음.
- #60 개별 위반 선택 수정 (PR #139) — "수정하기"가 `a11yViolations` 전체를 그대로
  `/api/fix`에 보내던 걸, 체크박스로 고를 것만 골라 보내게 함. 레이아웃이 의도한 거라
  자동 수정이 오히려 깨뜨릴 것 같은 위반은 지금 안 고치고 남겨두고 싶을 때를 위한 것.
  axe 위반엔 인스턴스 단위 안정적 ID가 없어서(`id`는 규칙 id일 뿐, 같은 규칙이 여러
  엘리먼트에서 반복될 수 있음) `sortedViolations` 배열의 인덱스로 선택 상태를 추적 —
  같은 검사 결과 스냅샷 안에서만 유효하므로, `a11yViolations` 참조가 바뀔 때마다(재검사·
  수정·재생성 등) 선택을 전체 선택으로 리셋. 기본값이 전체 선택이라 아무것도 안 건드리면
  #57~#59까지의 "항상 전체를 고친다" 동작과 그대로 호환됨. #58의 전후 비교는 그대로 전체
  위반 기준으로 유지(일부만 선택해서 고쳐도 화면에 중요한 건 전체 접근성 상태가 어떻게
  바뀌었는가라서) — `/api/fix` 요청 바디만 선택된 것으로 필터링하고 `pendingFixRef`에
  담는 "전" 수치는 전체 `a11yViolations` 기준 그대로 둠(#58 로직 안 건드림).
  `A11yResultCard`에 선택적 `selectable` prop 추가 — 위반 카드 호출 쪽만 넘기고 확인
  필요 카드 쪽은 안 넘겨서(#56/#57에서 이미 "AI가 임의로 고치면 안 되는 항목"으로 정리)
  체크박스 자체가 안 뜨게 함. 체크박스는 카드 전체를 label로 감싸지 않고 `aria-label`을
  직접 달아 독립 컨트롤로 둠(안 그러면 같은 카드 안의 "N번째 줄 보기" 버튼이 label 안에
  중첩돼 클릭이 꼬일 수 있음). 선택 0개면 "수정하기"를 숨기지 않고 비활성화.

  로컬에서 `LLM_PROVIDER=gemini`로 end-to-end 검증: 서로 다른 두 위반(이미지 alt 누락
  + heading-one)에서 heading-one만 체크 해제 → "수정하기" → "80점 → 95점 · 위반 2건 →
  1건 · 해결: image-alt"로 선택한 것만 고쳐지고 해제한 건 그대로 남는 것 확인, 수정 후
  새 검사 결과에서 체크박스가 다시 전체 선택으로 리셋되는 것까지 확인. Vercel 프리뷰
  (mock 경로)에서도 체크박스 표시·기본 체크·전부 해제 시 버튼 비활성화·확인 필요 카드엔
  체크박스 없음까지 전부 확인.
- #61 이미지 alt 후보 제안(비전 모델) (PR #140) — `/api/fix`가 `image-alt` 위반을 고칠 때
  텍스트 전용 LLM이 주변 코드·문구만 보고 alt를 추측하던 걸("예시 이미지"류, 실측으로
  확인했던 문제), 실제 fetch 가능한 이미지가 있으면 비전 모델이 직접 보고 쓰게 보강.
  계획 단계에서 사용자가 "이 작업의 필요성이 뭐냐"고 먼저 물어서 정직하게 짚은 전제:
  `generate-prompt.ts`의 "외부 이미지 금지" 생성 규칙 때문에 서비스가 만드는 코드에
  실제 분석 가능한 이미지가 있는 경우는 드물다 — 그래서 생성 단계는 안 건드리고, **실제
  fetch 가능한 이미지가 있을 때만 비전 적용, 없으면 기존 텍스트 추론으로 폴백**하는
  선택적 보강으로 범위를 좁힘(사용자 확인 후 진행).

  신규 `lib/safe-image-fetch.ts`의 `fetchImageSafely`가 핵심 — AI가 생성한 코드에 박힌
  URL을 서버가 그대로 fetch하는 건 새로운 SSRF 신뢰 경계라(#22/#47/#53과 같은 원칙),
  https만 허용·`node:dns`로 실제 리졸브된 IP가 사설/예약 대역이면 차단(호스트명이 아니라
  IP 기준이라 DNS 리바인딩도 막힘)·5초 타임아웃·`image/*` content-type 필수·5MB 용량
  상한(헤더+실제 읽은 바이트 둘 다). 실패하면 어떤 단계든 예외 없이 `null`만 반환해서
  호출부가 기존 텍스트 추론으로 조용히 폴백하게 설계(검증 실패가 전체 수정 요청을
  깨뜨리면 안 됨). `lib/fix-prompt.ts`의 `extractImageSrcCandidates`가 `image-alt`
  위반 노드에서 `src` 후보를 뽑고, `formatViolation`은 `image-alt`에 한해 예외적으로
  모든 노드를 나열(같은 규칙이어도 노드마다 다른 이미지라 각자 다른 alt가 필요해서 —
  다른 규칙은 기존처럼 대표 노드 1개만). `app/api/fix/route.ts`가 요청당 최대 3개
  (`MAX_VISION_IMAGES`)까지 fetch해서 성공한 것만 멀티모달 메시지(AI SDK v7의 `FilePart`,
  `data: Uint8Array` — deprecated된 `ImagePart` 아님)로 첨부, 0개면 기존처럼 순수 문자열
  그대로라 흔한 경우엔 동작·출력 전혀 안 바뀜.

  **처음 라이브 검증 때 설계 허점을 발견해 머지 전에 보강함**: picsum.photos 같은 실제
  URL로 테스트했더니 비전이 전혀 안 먹혀서 확인해보니, 최초 설계(`redirect:'error'`로
  리다이렉트 전부 차단)가 "리다이렉트 타겟까지 재검증하는 복잡도 대신 아예 막는다"는
  단순화였는데, 흔히 쓰이는 플레이스홀더 이미지 서비스가 전부 실제 이미지로 302
  리다이렉트하는 구조라 이 흔한 실사용 패턴이 통째로 막히는 걸 발견(사용자가 "결론적으로
  실사용 땐 null로 떨어지는 거 아니냐"고 짚어서 같이 확인). `redirect:'manual'`로 바꿔
  직접 한 홉씩 따라가면서, **최초 URL만 검사하고 리다이렉트 타겟을 안 보면 우회로가
  생기므로** 매 목적지에 똑같은 안전 검사(https·사설망 차단)를 다시 적용하도록 수정
  (최대 3홉 제한, 무한 루프 방지).

  실제 Gemini로 라이브 검증: 실제 picsum.photos URL(302 리다이렉트)로 테스트해 리다이렉트를
  안전하게 따라간 뒤 진짜 이미지 내용(안개 낀 숲, 도시 야경 이중 노출 등)을 정확히
  묘사하는 alt가 나오는 것을 이미지를 직접 다운받아 대조까지 확인. 가짜 경로(`x.png`)와
  직접 사설 IP(`169.254.169.254`)는 에러 없이 텍스트 추론으로 폴백(실제 내부망 접근
  시도 없음 확인), `LLM_PROVIDER=mock`(기본값)도 회귀 없이 기존 `MOCK_RESPONSE` 그대로
  반환 확인. 단위 테스트 182개 전부 통과(`safe-image-fetch.test.ts` 신규, 리다이렉트
  추적·차단 케이스 포함).
- **STAGE 8 · AI 자동 수정 마일스톤 이슈 5개(#57~#61) 전부 완료.** 목표("검사 결과로
  AI가 고치고 다시 검사해 개선을 증명한다")가 실제로 동작하는 것까지 확인됨.

### STAGE 9 · 평가·성과 측정 완료 (이슈 5개: #62~#66)
`NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`를 Vercel에 등록하는 건 이제
안전하지만(위 "보안 규칙" 참고) STAGE 10(배포 단계)까지 미루기로 사용자와 다시 확인함 —
그 전까지 RAG·생성 관련 PR들의 Vercel 프리뷰는 빌드·콘솔 에러 확인용 스모크 테스트로만
쓰고, 실동작 검증은 계속 로컬 + 실제 Supabase·Gemini로 함.
- #62 eval/rules.ts 규칙 채점 함수(pass/fail/na) — `sample-guide/README.md`의 67개 규칙
  중 자동 채점 가능한 60개(수동 7개 `CLR-04/TYP-02/BTN-09/FRM-08/MDL-07/A11Y-08/A11Y-09`
  제외: 코드 46+키워드 1+코드·axe 콤보 4+axe 전용 9)를 생성 코드 문자열만 보고 판정하는
  순수 함수. `@babel/parser`로 1회 파싱해 JSX를 평탄화하는 `collectJsxElements`(새 의존성
  없음, `lib/code/validate-imports.ts`/`features/workspace/inject-data-loc.ts`와 같은
  plain object walk 패턴). **컴포넌트 자동 적용 인식**: `sandbox-components.ts` 확인 결과
  `Button`/`Input`/`Card`/`Badge` 가상 컴포넌트가 가이드 클래스를 자체 적용하고 있어서,
  해당 컴포넌트를 쓰면 그 몫은 신뢰하고 pass, 네이티브 태그 직접 쓸 때만 리터럴 클래스
  검사(BTN-02/04/07, FRM-06, CRD-01/02/03/07). axe 전용 9개(`CLR-02/03, TYP-03, BTN-05,
  CRD-06, A11Y-01/02/03/06`)는 `axeViolationRuleIds`를 선택적으로 받는 인터페이스만
  만들고 실제 axe 실행은 #64로 미룸(데이터 없으면 na). "코드+axe" 콤보 4개(`FRM-01,
  NAV-01, MDL-01, A11Y-05`)는 검토 결과 코드만으로 완전 판정 가능해서 axe 없이도 완결
  구현(axe는 #64의 보조 교차검증용). "어떤 버튼이 '그' 주 액션인지"처럼 정적 코드로
  100% 가릴 수 없는 규칙(BTN-01/03/06)은 전체 파일 단위 단순 휴리스틱으로 처리하기로
  사용자와 상의해 결정(정밀도보다 구현 부담을 낮추는 쪽, 내부 측정 도구라는 전제).
  `eval/rules.test.ts`에 60개 규칙 전부 pass/fail/na 픽스처(179개) + `checkRules`/
  `computeCompliance` 테스트, `sample-guide/button.md`의 실제 예시 코드(버튼 배치·아이콘
  버튼·로딩 상태)로도 교차 검증.

  **머지 후 의도적으로 남겨둔 정밀도 한계(사용자에게 공유하고 "일단 두고 #63 실측 후
  재검토"로 합의함)**: (1) 동적 속성값(`disabled={isLoading}`, `aria-invalid={hasError}`
  등 변수·함수호출)은 리터럴이 아니라서 "그 속성 자체가 없는 것"처럼 na로 빠짐 — 실제
  위반이어도 안 잡힘, 준수율이 실제보다 높게 나올 수 있음. (2) `tabIndex={fn()}`처럼 값이
  안 보이는 경우 "불확실하면 fail 대신 pass"로 처리(선의 디폴트). (3) `textOf()`가 태그를
  정규식(`<[^>]*>`)으로 벗기는 방식이라, 속성값 안에 리터럴 `>`가 있으면(예: `aria-label="5
  > 3"`) 그 지점에서 태그가 끝난 걸로 착각해 텍스트가 깨짐(실제로 재현 확인, 이 사례에선
  운 좋게 최종 판정은 안 바뀜). (4) BTN-06/FRM-09/MDL-03/04처럼 "파일 전체에서 패턴이
  한 번이라도 있나"만 보는 규칙은 버튼 묶음이 여러 개일 때 한쪽만 틀려도 못 잡음(실제로
  2묶음 중 2번째만 순서 틀린 케이스로 재현, pass 오판 확인). (5) "컴포넌트 쓰면 신뢰"
  설계가 `<Badge className="rounded-md">`처럼 className으로 기본 스타일을 덮어쓰는
  경우까지는 못 잡음(재현 확인). 전부 "단순 휴리스틱" 방침에서 비롯된 알려진 트레이드오프.
- #143(곁다리 발견, #62 작업 리뷰 중 사용자와 논의해 분리) sample-guide 규칙 표와
  `eval/rules.ts` 정합성 자동 검증 — 둘이 서로 독립된 소스(마크다운 vs TypeScript)라
  규칙이 나중에 추가·삭제·재분류돼도 `eval/rules.ts`가 자동으로 안 따라가는 구조적
  위험을 사용자와 논의 중 짚음. 규칙 로직 자체를 마크다운에서 기계적으로 생성할 수는
  없지만(의미 해석이 필요해 사람이 번역해야 함), "존재 여부가 어긋났다"는 가장 흔한
  실수는 `eval/rules.ts`의 `SUPPORTED_RULE_IDS`(CHECKERS 키 목록) export +
  `eval/rules.test.ts`의 README 표 파싱·비교 테스트로 기계적으로 잡아냄
  (`tokens.ts`/`globals.css`를 `tokens:sync`·`tokens:check`로 지키는 것과 같은
  원칙(#9)을, 기계적 생성이 안 되는 경우엔 "로직은 수동, 정합성 검증은 자동"으로
  적용). `sample-guide/README.md`의 "문서 수정 시" 섹션에도 유지보수 규칙 명시.
  `CHECKERS`에서 항목 하나를 임시로 지워 테스트가 즉시 실패하는 것(diff 포함),
  되돌리면 통과하는 것까지 실제로 확인.

  **후속 과제로 남겨둔 것(우선순위 낮음, 지금 당장 구현 안 함)**: #143은 "존재 여부
  어긋남"만 잡고, sample-guide와 eval/rules.ts라는 두 소스가 분리돼 있다는 근본 구조는
  그대로다. 실제 운영 환경(브랜드 변경·접근성 기준 강화 등으로 규칙이 불규칙하게나마
  자주 바뀌는 상황)을 가정하면, 규칙 id·설명·문서 위치·자동/수동 분류 같은
  **메타데이터만** 구조화된 데이터 한 곳(예: `eval/rule-registry.ts`)으로 단일화하고
  `sample-guide/README.md` 표와 `eval/rules.ts`의 `SUPPORTED_RULE_IDS`를 둘 다 거기서
  파생시키는 중간 단계를 고려할 수 있음 — 단, **평가 로직(pass/fail 판정 자체)까지
  선언적 데이터로 표현하는 건 기각**: BTN-03(개수 세기)·BTN-06(순서 비교)·FRM-01
  (엘리먼트 간 교차 참조)·CRD-05(조건부 분기) 같은 규칙은 `{type, value}` 식 선언적
  스키마로 못 담고, 억지로 담으려면 미니 DSL을 새로 설계해야 해서 "TS 함수의 버그"가
  "DSL 인터프리터의 버그"로 자리만 옮기는 꼴 — 번역이 필요하다는 근본 문제(규칙 설명→
  판정 로직)는 안 없어짐. sample-guide가 지금은 off/on 비교 실험을 위해 의도적으로
  고정해둔 벤치마크라 변경 압력이 없어서, 이 리팩터는 실제로 규칙을 자주 고쳐야 하는
  상황이 닥치기 전까지는 투자 가치가 낮다고 판단(사용자와 합의).
- #63 run-eval.ts(가이드 off/on × 3회) — `eval/prompts.json`의 tuning 20개 프롬프트를
  가이드 주입 off/on × 3회 반복으로 실제 생성 API에 호출해 코드를 수집하고 #62의
  `eval/rules.ts`로 채점하는 `eval/run-eval.ts`. `app/api/chat/route.ts`와 같은
  생성·재시도·TTFT 측정 패턴을 독립적으로 재구현(스크립트가 라이브 라우트에 의존하면
  안 됨 — `scripts/seed-sample-guides.ts`가 분리된 이유와 동일). 채점 대상 ruleId는
  `globalRuleIds ∪ 프롬프트 ruleIds`(중복 제거, `prompts.json`의 `scoring.compliance`
  공식 그대로) — axe 데이터가 아직 없어서(#64 범위) axe 전용/콤보 규칙은 전부 `na`로
  집계됨(#62 설계대로). **followUp(대화형 수정 요청)이 정의된 4개 프롬프트**(`form-01,
  layout-01, card-01, modal-02`)는 1차 생성 결과를 CURRENT CODE로 넘겨 2턴째까지
  돌리고 `globalRuleIds∪prompt.ruleIds∪followUp.ruleIds`로 추가 채점 —
  `prompts.json` 자체의 `scoring.followUp` 설명을 그대로 구현하기로 사용자와 상의해
  이번 이슈에 포함(API 호출이 최대 144회로 늘지만 데이터셋이 이미 의도한 사용법).
  같은 질의 텍스트는 임베딩이 결정적이라 `(prompt, guideMode)` 조합당 가이드 검색을
  한 번만 하고 3회 반복에 재사용(API 호출 절약). 레코드 단위 에러 격리(한 건 실패가
  전체 배치를 안 막음), CLI 옵션(반복 횟수 등)은 지금 실사용처가 없어서 안 만듦.

  **구현 중 발견·수정한 버그**: 처음엔 CLI `main()`을 모듈 최상단에서 무조건 호출했는데,
  그러면 `run-eval.test.ts`가 순수 함수 하나(`targetRuleIds`)만 테스트하려고 import해도
  전체 매트릭스(최대 144회 실제 LLM 호출)가 부수효과로 실행돼버리는 문제가 있었음 —
  순수 로직을 `eval/eval-utils.ts`로 분리하고, `main()` 호출은
  `import.meta.url === file://${process.argv[1]}`로 "직접 실행될 때만" 돌게 가드.
  재사용 가능한 `runEval(): Promise<RunRecord[]>`를 export해서 #65/#66이 import해서
  재사용 가능(실행과 파일 저장을 분리).

  실제 Gemini + 실제 Supabase로 축소 라이브 검증(2개 프롬프트 × off/on, followUp
  포함): off 준수율 0.67/0.69, on 준수율 0.78/0.94로 가이드 적용 시 일관되게 더
  높게 나옴(#47~49 때 확인했던 방향과 일치). followUp 2턴째도 정상 기록, TTFT·
  토큰 수집 확인. `LLM_PROVIDER=mock` 경로도 에러 없이 끝까지 도는 것 확인(경고
  문구만 출력). **전체 20개×off/on×3회 풀 배치는 이번 이슈에서는 안 돌림** — 결과를
  소비할 곳(#65 리포트 포맷팅)이 아직 없어서, 의미 있는 시점(#65 이후 또는 필요할 때
  `LLM_PROVIDER=gemini npm run eval:run`)에 돌리기로 사용자와 합의.

  **측정 신뢰도에 대한 논의(사용자와 깊게 다룸, #65 설계에 반영할 것)**: "준수율"
  하나의 절대 숫자는 #62의 휴리스틱 한계 때문에 과신하면 안 되지만, off/on에
  "똑같이" 적용되는 오차라 **상대 비교(방향성)는 상대적으로 믿을 만하다**고 결론.
  리포트(#65)는 단일 퍼센트보다 **pass/fail/na 원시 개수를 메인으로, 퍼센트는
  보조로, 카테고리별 분해 + 측정 한계 각주**를 포함하는 형태로 가기로 방향만 정함
  (구체적 마크다운 포맷은 #65에서 확정). sample-guide가 "고정된 절대 규칙"이
  아니라 "버전 고정된 비교용 벤치마크"라는 성격도 명확히 함 — 실험 비교의 공정성을
  위해 의도적으로 frozen, 다만 sample-guide와 `eval/rules.ts`가 서로 다른 소스라
  변경 시 수동 동기화가 필요하다는 구조적 한계는 #143으로 별도 분리해 처리.
- #64 Playwright + axe 위반 측정 및 수정 전후 비교 — #63이 모은 코드(axe 전용/콤보
  규칙이 전부 `na`였던 상태)를 실제 브라우저에 렌더해서 진짜 axe 위반을 측정하고,
  `/api/fix`로 고친 뒤 재측정해 전후를 비교하는 `eval/measure-a11y.ts`.

  **기획서 원문 대비 설계 수정**: 기획서는 "Playwright + @axe-core/playwright로
  측정"이라고만 적혀 있었는데, 실제로는 Sandpack 샌드박스가 **cross-origin iframe**이라
  `AxeBuilder`가 iframe 안(진짜 `GeneratedComponent`가 있는 곳)까지 못 들어간다
  (같은 출처 정책) — 그래서 STAGE 7(#52/#53)에서 이미 만들어둔 자체 메커니즘(샌드박스
  `/App.tsx`가 iframe 안에서 axe-core를 직접 실행하고 `window.top.postMessage`로
  결과를 올려보내는 방식)을 Playwright가 수신하는 쪽으로 설계를 조정함.
  `@axe-core/playwright`는 그대로 `e2e/a11y.spec.ts`(서비스 자체 화면 검사)에만 씀.

  `features/eval/eval-render.tsx` + `app/eval/render/page.tsx`(신규): Playwright
  전용 렌더 페이지. `window.__evalCode`를 읽어 `sandbox-files.ts`의
  `buildSandboxFiles`/`buildSandboxOptions`(이미 있는 순수 함수)로 Sandpack만
  띄움 — store·채팅·버전 저장 등 `Preview`의 다른 책임 없음. `eval/measure-a11y.ts`가
  `page.addInitScript`로 코드 주입 + postMessage 수신, 받은 값은
  `features/workspace/a11y-message.ts`의 `a11yMessageSchema`로 검증(신뢰 못 하는
  iframe 콘텐츠를 구조까지 검증한다는 기존 원칙 재사용). 위반이 있으면 실제 axe
  violation 객체를 그대로 `/api/fix`에 전달(`ViolationSchema`와 구조가 이미 같아서
  변형 불필요) → 재측정 → `resolvedRuleIds` 계산. #63이 확정해둔 ruleId 집합
  (`ruleResults`의 키)을 그대로 재사용해 `checkRules`를 axe 데이터와 함께 다시
  호출 — `na`였던 axe 의존 규칙이 실제 pass/fail로 채워짐. 개별 위반 선택(#60)·수정
  반복(#59)은 eval 맥락에선 재현 안 함(항상 전체 한 번에 고침, 1회 시도만). 서버를
  스크립트가 직접 띄우고 내리진 않음 — `npm run build && npm start`로 미리 띄워둔
  걸 전제(Sandpack 확인은 이 방식이라는 팀 습관 그대로 따름).

  실제 라이브 검증(크래프트한 스모크 테스트 레코드로 진행 — #63 전체 배치는 여전히
  안 돌린 상태라 실제 수집 데이터 대신 수동으로 몇 개 만들어 검증): 이미지 alt
  누락+h1 없음 코드 → 실제 위반 2건(80점) 측정 → `/api/fix` → 위반 0건(100점) 해결,
  `ruleResults`의 A11Y-03/CRD-06이 `na`→`fail`로 정확히 재채점됨. 위반 0건 코드는
  fix 호출 자체를 생략(`after: null`)하는 것, followUp 턴도 독립적으로 측정·수정·
  재채점되는 것, `LLM_PROVIDER=mock` 경로도 에러 없이 도는 것까지 확인.

  **이번에 다룬 보안 질문(사용자와 논의)**: axe-core를 GeneratedComponent와 같은
  iframe 안에서 실행하는 게 안전한지 질문이 나와서 짚었음 — iframe 경계는 "그
  iframe과 바깥 페이지 사이"만 가르지, iframe **안에서** 신뢰 코드(axe-core,
  `/App.tsx`)와 비신뢰 코드(LLM 생성 GeneratedComponent)끼리는 격리가 없음. 그래서
  이론적으로 GeneratedComponent가 `window.axe.run`을 조작하거나 가짜
  `a11y-result` postMessage를 보내 자기 점수를 속일 수 있음(받는 쪽은 Zod로
  "모양"만 검증, "진짜 axe가 만들었는지"는 검증 불가). **그래도 지금 당장 안 고치기로
  판단한 이유**: 피해 범위가 "자기 자신의 접근성 점수를 자기가 속이는 것"에 그치고
  (다른 사용자·서버·DB에 영향 없음), eval 쪽은 프롬프트가 고정된 `eval/prompts.json`
  20개뿐이라 공격 시나리오 자체가 성립 안 함 — STAGE 7(#52/#53)에서 Sandpack으로
  LLM 코드를 미리보기하기로 한 순간부터 이미 받아들인 구조적 트레이드오프로 재확인.
- #65 평가 결과 마크다운 리포트 자동 출력 — `eval/results/raw/*.axe.json`(#63·#64
  출력)을 집계해 README/자소서에 그대로 넣을 수 있는 마크다운으로 뽑는
  `eval/generate-report.ts`(+ 순수 집계 `eval/report-data.ts`, 포맷 `eval/report-
  markdown.ts`). 계획 단계에서 지표를 하나씩 사용자와 정밀 검토해서 각주로 못 덮는
  문제 두 개를 찾아 같이 고침:
  1. **TTFT·전체 시간 측정 구멍(별도 커밋으로 `eval/run-eval.ts` 수정)** — #63이
     가이드 검색(RAG)을 (프롬프트, 모드)당 1회만 하고 3회 반복에 재사용하게
     만들면서, 그 검색이 생성 호출 시작 전에 끝나 있어 `ttftMs`/`totalMs`에 검색
     지연이 전혀 안 들어가 있었음 — off/on 체감 지연 차이가 실제보다 작게 측정되는
     버그였음. `ragSearchMs`를 별도로 측정·저장해서 "생성 전용"과 "실사용자 체감"
     두 버전을 리포트에서 모두 보여주게 고침.
  2. **자동 수정 성공률 집계 버그** — #64의 `a11y.after===null`이 "애초에 위반 0건"
     / "before 측정 자체 실패" / "위반은 있었는데 /api/fix 호출 실패" 세 가지를
     구분 없이 담고 있었음. 저장된 필드(`before.error`, `before.violations.length`,
     `after`)만으로 집계 단계에서 세 경우를 정확히 재구성(단위 테스트로 전부 검증).

  **가이드 준수율(off/on) 차이의 신뢰도를 다시 낮춰 잡음**: #62의 "컴포넌트 쓰면
  자동 pass" 휴리스틱(BTN-02/04/07, FRM-06, CRD-01/02/07)이 가이드 문서가 직접
  가르치는 패턴과 겹쳐서, off/on 차이의 일부가 "진짜 접근성 향상"이 아니라 "휴리스틱
  보너스"일 수 있다는 걸 사용자와 논의해 재확인(STAGE 9 초반엔 "중립적인 오차라
  상대 비교는 믿을 만하다"고 결론 냈었는데, 더 깊이 따져보니 과한 결론이었음). 그래서
  헤드라인 표 바로 옆에 경고를 붙이고, 카테고리별(규칙 id 접두사) 분해를 "차이가
  어디서 오는지 보여주는 핵심 증거"로 승격. 지표 이름도 "생성 성공률"로 뭉뚱그리던
  걸 "코드 검증 통과율"(`validationSucceeded`)/"실제 렌더 성공률"(`a11y.before.
  error==null`)로 분리, 접근성 점수가 axe-core 공식이 아니라 자체 가중치라는 것과
  axe-core가 WCAG 위반의 일부만 자동 탐지한다는 것도 "측정 방법과 한계"에 명시.

  준수율·카테고리 분해는 레코드별 비율의 평균이 아니라 전체 판정 건수를 풀링해서
  계산(표본 작은 레코드가 왜곡 안 되게). `eval/report-data.test.ts` 13개로 준수율
  풀링·카테고리 분해·자동 수정 성공률 3-way 분기 전부·생성 전용 vs 체감 지연·
  followUp 집계·빈 입력까지 검증. 손으로 만든 픽스처(검증 실패·측정 실패·수정 성공·
  부분 개선·followUp 전부 포함)로 `npm run eval:report` 실행해 생성된 마크다운의
  모든 숫자가 입력과 정확히 일치하는 것까지 직접 대조 확인.

  **후속 과제로 남겨둔 것(STAGE 10에서 진행)**: 지금 모든 측정은 로컬 프로덕션
  빌드(`npm run build && npm start`) + 실제 Gemini·Supabase 기준이고, Vercel
  배포본은 API 키가 아직 없어서(위 "보안 규칙"·STAGE 10 메모 참고) 측정 대상이 아님.
  사용자와 논의 결과: **가이드 준수율·접근성 위반 전후 비교는 애플리케이션 로직
  자체를 재는 거라 로컬 측정으로 최종 수치를 써도 무방**하지만, **TTFT·전체 응답
  시간은 Vercel 콜드 스타트·엣지→Gemini/Supabase 네트워크 경로가 실제 방문자 체감과
  달라질 수 있어서**, STAGE 10에서 Vercel에 키 연결을 끝낸 뒤 `eval/measure-a11y.ts`의
  `EVAL_BASE_URL`을 배포 주소로 바꿔 **지연시간 지표만** 재측정하기로 함(준수율·
  접근성 숫자는 코드가 안 바뀌면 재측정 불필요). 다만 배포 환경에 20개×off/on×3회
  풀 배치를 통째로 돌리면 콜드 스타트로 더 느리게 나올 수 있고 Vercel 함수 실행
  제한·실트래픽 분석에 영향을 줄 수 있어서, 그때는 소규모로만 재확인하는 쪽으로.
- #66 개선 1사이클(top-k 조정) 실측 + holdout 최종 검증 — #62~#65로 만든 측정
  파이프라인을 실제로 돌려서 STAGE 9를 완성한 이슈. 인프라로 `eval/run-eval.ts`에
  `split`(tuning/holdout)·`modes`·`repeats` 옵션을 추가(기본값은 기존 동작과 동일,
  `filterPromptsBySplit`/`parseCliArgs`는 `eval/eval-utils.ts`로 — `targetRuleIds`와
  같은 이유로 테스트가 `run-eval.ts`를 직접 import 안 하게).

  **실험 경과(시행착오 그대로 기록)**: (1) 베이스라인(tuning 20개, off/on, 144회
  호출) 측정 결과 on 모드 TTFT가 off 대비 7배 느림(가이드 청크 5개 주입 → 토큰
  841→2,279) — top-k를 줄여 준수율이 얼마나 유지되는지 보기로 함. (2) top-k=3으로
  바꿔 재측정했더니 TTFT가 **오히려 더** 느리게 나와서 당황했는데, 사용자가 "베이스
  라인과 다른 시간대에 측정해서 그런 거 아니냐"고 정확히 짚어서 Gemini 무료 티어
  API 자체의 시간대별 지연 변동 때문이었을 가능성이 크다는 걸 알게 됨 — **이 두
  측정 결과는 작업 중 `rm -rf eval/results`로 실수로 삭제됨**(스모크 테스트
  정리하려다 통째로 지움, git에 커밋 안 된 상태라 복구 불가 — 사용자에게 바로
  알리고 사과, 다행히 재측정으로 대체 가능해 큰 손해는 아니었음. 이후 `rm -rf`
  쓸 때 실제 측정 데이터가 섞여 있는지 먼저 확인하는 습관 추가).

  (3) `eval/run-eval.ts`에 `matchCounts` **인터리빙** 옵션을 추가해 off/on(top-k=3)/
  on(top-k=5)을 같은 repeat 안에서 번갈아 호출하도록 재설계(시간대별 API 변동이
  조건 간 비교를 왜곡하지 않게 — `RunRecord`에 `guideMatchCount` 필드 추가, CLI는
  `--matchCounts=3,5`). 재측정 결과(216회 호출): 준수율 off 68.4% / on(k=3) 82.9% /
  on(k=5) 83.8% — k=3↔k=5 차이는 0.9%p뿐. 토큰은 k=3 평균 1,792개 vs k=5 평균
  2,285개로 k=3이 22% 절감. **TTFT는 인터리빙으로도 k=3이 k=5보다 오히려 느리게
  나와서, 신호보다 노이즈가 크다고 판단해 "지연시간 개선 여부는 판단 불가"로
  정직하게 결론**(거짓으로 "빨라졌다"고 안 하기로 함). 준수율 손실 미미 + 토큰
  22% 절감만을 근거로 top-k=3을 최종 채택(`lib/rag/search.ts`의
  `GUIDELINE_INJECTION_MATCH_COUNT=3`, `app/api/chat/route.ts`에도 적용 — 실제
  프로덕션 동작이 바뀜).

  (4) **holdout 5개**(튜닝에 전혀 안 쓴 프롬프트, on 모드, top-k=3 확정값)로 최종
  검증: 준수율 79.5%, 튜닝 결과(82.9%)와 큰 차이 없음 — top-k=3 결정이 튜닝
  세트에 과적합된 게 아니라는 근거 확보(#66/STAGE 9의 핵심 목적).

  실제 측정 데이터(raw json·axe json)와 리포트(md)를 `eval/results/`에 전부
  커밋(사용자 확인 후 — 이번엔 실수로 안 날리려고 미리 물어봄). `eval/results/
  README.md`에 파일 안내와 최종 결론 표를 정리. holdout의 A11Y 카테고리가
  48.4%로 유독 낮게 나온 건 표본이 5개 프롬프트뿐이라 "지켜볼 지점"으로만 기록(
  통계적 확정 아님).

- **STAGE 9 · 평가·성과 측정 마일스톤 이슈 5개(#62~#66) 전부 완료, 마일스톤
  CLOSED.** 완료 기준("README에 그대로 넣을 수 있는 측정 결과 표")이 `eval/results/
  README.md`로 충족됨. 다음은 STAGE 10(안정화·배포) — 그때 할 일로 이미 기록해둔
  것: (a) Vercel에 `NEXT_PUBLIC_SUPABASE_*`/`GOOGLE_GENERATIVE_AI_API_KEY`/
  `SUPABASE_SERVICE_ROLE_KEY` 등록, (b) 등록 후 `EVAL_BASE_URL`을 배포 주소로

### STAGE 10 · 안정화·배포 (진행 중, 이슈: #67~)

- **#67 호출 제한 및 비용 통제 완료.** Vercel에 Supabase/Gemini 키를 등록하는
  순간부터 공개 URL이 무제한 비용 노출면이 되므로, 키 등록(STAGE 10의 다른
  할 일)보다 반드시 먼저 끝내기로 사용자와 합의한 이슈 — PDF 기획서의 "호출
  제한 없이는 절대 공개하지 않는다" 경고와 직결.

  **스코프 결정**: IP 해시를 1차(실질적) 방어선으로 쓰고(봇은 보통 같은 IP를
  반복 사용), 같은 공유망 여러 사용자가 한 묶음으로 차단되는 걸 완화하는
  보조 장치로 (IP,클라이언트 세션) 조합 한도를 하나 더 둠 — 세션 id는
  프론트엔드가 보내는 값이라 스푸핑 가능해서 보안 경계가 아니라 공정성
  보조일 뿐이고, 새 서버 인증 플로우를 만들지 않고 기존 `sessions.id`(#35에서
  이미 만든 테이블)를 `X-Session-Id` 헤더로 그대로 재사용함. 일일 한도는
  생성 30회/수정 15회(IP 단독), 생성 15회/수정 8회((IP,세션) 조합) — 포트폴리오
  데모 트래픽 기준 넉넉하게 잡되 세션 조합은 IP 단독의 절반 수준으로 둬서 한
  세션이 IP 전체 할당량을 독식하지 못하게 함. **의도적으로 안 막는 범위**:
  여러 IP로 분산된 봇(프록시풀/VPN 로테이션)과 한 사람이 쿠키 삭제+IP 변경을
  동시에 반복하는 경우 — 막으려면 CAPTCHA/WAF/IP 평판 DB가 필요한데
  포트폴리오 규모엔 과한 투자라 판단(`lib/rate-limit.ts` 상단 주석에도 같은
  위협 모델을 남겨둠).

  **설계 중 찾은 버그**: 기존 `logUsage`는 응답을 다 보낸 "후"(`after()`)에
  비동기로 사용량을 기록했는데, 이러면 같은 IP에서 거의 동시에 여러 요청이
  올 때 먼저 온 요청들의 기록이 DB에 쓰이기 전에 나중 요청들도 "아직 한도
  안 넘었다"고 통과해버리는 경쟁 조건이 있었음(비용 통제가 목적인 기능인데
  방식과 무관하게 고쳐야 할 결함). `recordAttempt`(한도 체크 통과 직후, 모델
  호출 **전** 동기 insert) + `finalizeUsage`(모델 호출 후 `after()`로 비동기
  update)로 쪼개서 해결 — 이 insert가 끝나야 다음 요청의 COUNT 쿼리에 바로
  반영되므로 닫힘.

  **실제로 확인한 것(로컬 + 실제 Supabase/Gemini)**: 단위 테스트(419개) 통과
  만으론 "한도 초과 시 실제로 429가 뜨는가"를 증명할 수 없어서, `lib/rate-limit.ts`의
  `perIp`를 일시적으로 2로 낮추고 실제 dev 서버·실제 Supabase에 대고 직접
  확인함 — (1) 같은 요청 바디로 두 번 호출 시 `usage_logs`에 행이 한 번만
  쌓이는 걸 확인해 동일 요청 캐시가 실제로 모델 호출을 건너뛰었다는 걸
  증명(mock 모델은 입력과 무관하게 항상 같은 텍스트를 반환해서 응답 비교만
  으론 캐시 작동 여부를 알 수 없었고, DB에 직접 질의해서 확인). (2) 서로 다른
  내용으로 3번 호출해 1번째는 200, 2·3번째는 429 + "오늘 사용 가능한 횟수를
  다 썼어요. 내일 다시 시도해 주세요."를 실제로 확인. (3) `/api/fix`에 가짜
  `X-Session-Id`(존재하지 않는 UUID)를 보냈더니 `sessions` 테이블 FK 제약
  위반으로 insert가 실패 → 콘솔에 에러 로그 남기고 통과(fail-open)하는 걸
  확인 — 설계대로지만 "유효하지 않은 세션 id가 오면 그 요청의 사용량 기록이
  조용히 스킵된다"는 실제 동작을 직접 봐둠. (4) 헤더를 뺀 정상 요청은
  `/api/fix`도 `usage_logs`에 정상 기록됨을 확인. (5) 100,000자 더미 입력으로
  `/api/chat`·`/api/fix` 둘 다 413이 뜨는 것도 확인. (6) `LLM_PROVIDER=gemini`
  실제 호출로 `tokens`·`ttft_ms`가 mock(둘 다 0 — mock 모델 자체가 실제 토큰을
  세지 않음, 기존부터 그랬던 특성이라 회귀 아님)과 다르게 진짜 값(예: tokens
  1660, ttft_ms 589)으로 기록되는 것도 확인. 검증 끝나고 한도는 30으로
  되돌리고, 테스트 중 쌓인 더미 `usage_logs` 행은 전부 삭제해 실제 비용
  통계를 오염시키지 않게 정리함.

- **#149 배포 환경 TTFT·응답시간 재측정 완료.** #67로 Vercel에 실제 키를 등록한
  뒤, 로컬과 배포 환경의 생성 지연시간이 얼마나 다른지(콜드 스타트·네트워크
  경로 차이) 확인한 이슈. 준수율·접근성 숫자는 코드가 안 바뀌었으니 로컬 측정
  그대로 최종 수치로 쓰고, 이 이슈는 레이턴시만 다룸.

  **막힌 지점**: `eval/run-eval.ts`는 Gemini를 코드 안에서 직접 호출해서(#63
  설계) 배포 주소를 전혀 안 거친다 — `EVAL_BASE_URL`을 배포 주소로 바꿔도 생성
  TTFT는 재측정이 안 됨(이 env var는 `eval/measure-a11y.ts`의 `/eval/render`·
  `/api/fix` 호출에서만 쓰임). 그래서 실제 사용자처럼 `/api/chat`에 HTTP로
  요청을 보내고 스트림 첫 바이트(ttft)·완료(total) 시간을 재는 작은 스크립트
  `eval/measure-deployed-latency.ts`를 새로 추가 — `EVAL_BASE_URL`만 바꿔서
  로컬·배포 양쪽에 동일한 방식으로 돌릴 수 있게 함(측정 방식이 같아야 비교가
  의미 있음). 비용 최소화를 위해 holdout 5개 프롬프트만 1회씩 사용.

  **측정 결과**(둘 다 `LLM_PROVIDER=gemini`, holdout 5개 평균): 로컬(프로덕션
  빌드, `npm run build && npm start`) ttft 2,104ms / total 2,479ms. 배포
  (`guideui.vercel.app`) ttft 5,593ms / total 7,240ms — 약 2.7배. 콜드 스타트 +
  Vercel 서버리스 함수 → Gemini API 간 네트워크 경로가 로컬 환경보다 느린 것으로
  추정(함수 리전과 Gemini API 엔드포인트 간 거리 차이일 가능성이 큼 — 정확한
  원인 분리는 안 함, 포트폴리오 데모 규모에서 자원 대비 투자 가치가 낮다고 판단).
  사용자 체감상 느려진 건 맞지만 여전히 10초 안쪽이라 데모 용도로는 허용 범위로
  봄.

- **#68 데모 모드(샘플 가이드, 비로그인 체험) 완료.** 탐색해보니 요구사항
  대부분이 이미 돼 있었다 — 비로그인 체험(#35 익명 세션 자동 발급), 샘플
  가이드 적용(`is_demo=true` "Sample DS" 세트가 이미 실제 Supabase에 8문서·
  59청크로 시딩돼 있고 `/api/chat`이 항상 자동으로 찾아 씀), 예시 프롬프트
  노출(`QUICK_PROMPTS`). 실제로 끊겨 있던 건 **진입 경로**뿐이었다 — 랜딩
  "바로 체험하기"가 `/?prompt=로그인%20폼%20만들어줘`를 가리키는데
  `app/page.tsx`가 이 쿼리파라미터를 전혀 안 읽어서 그냥 랜딩 페이지로
  되돌아갈 뿐이었음.

  처음엔 `/workspace?prompt=...`로 들어오면 예시 프롬프트를 **자동 전송**
  하도록 짰는데, 사용자가 "방문자가 뭘 만들고 싶은지와 무관하게 무조건 로그인
  폼을 생성해버리는 건 주제넘은 선택 아니냐"고 짚어서 — 자동 전송 대신
  **요청 입력창에 미리 채워두기만** 하도록 다시 설계함(보낼지·지우고 다른 걸
  적을지는 방문자가 직접 정함). 이 변경 덕분에 구현도 더 단순해졌다 — 전역
  store에 `pendingPrompt` 상태를 두고 두 `Chat` 인스턴스(모바일/데스크톱 동시
  마운트) 간 "먼저 읽은 쪽만 소비" 레이스를 처리하던 코드를 전부 걷어내고,
  `workspace.tsx`가 `initialPrompt`를 `Chat`에 그냥 prop으로 내려 입력창
  초기값으로만 쓰게 바꿈(두 인스턴스가 같은 초기값을 각자 보여주기만 하면
  되니 레이스 자체가 없음).

  곁다리로 발견해 같이 고친 버그 2개: (1) `AppShell`의 "워크스페이스" 내비가
  `/`(랜딩)를 가리키고 있어서 워크스페이스 안에 있는 사용자가 그 탭을 누르면
  랜딩으로 튕겨나감 → `/workspace`로 수정. (2) `/guides`가 실제 Supabase
  조회 끝나기 전엔 빈 상태도 문서 목록도 안 떠서 "로딩 중"과 "문서 없음"이
  똑같이 빈 화면으로 보였음(사용자가 Vercel 프리뷰에서 이걸 "가이드가
  없다"로 오해함) → 로딩 스피너 추가 + "Sample DS는 GuideUI가 기본으로
  제공하는 예시 가이드"라는 설명 문구 추가.

- **#69 에러 UX 정리(네트워크·타임아웃·형식·한도·서버) 완료.** PDF가 요구하는
  다섯 범주를 다시 점검해보니 **셋은 이미 잘 돼 있었다**: 호출 한도 초과(#67의
  429 메시지가 기존 non-ok 응답 표시 경로를 그대로 탐), 형식 오류(허용 안 된
  import를 쓰면 서버가 이미 1회 자동 재생성 후 그래도 안 되면 422 — #18~#26
  때부터 있던 로직), 네트워크(`fetch` 예외를 잡아서 메시지를 보여주는 catch가
  이미 있었음). **실제로 비어있던 두 가지만 채움**:
  - **타임아웃이 아예 없었다.** STAGE 9 측정 중 Gemini 무료 티어 혼잡으로
    35초 가까이 걸린 사례를 실제로 겪었는데도, `chat.tsx`/`preview.tsx`/가이드
    업로드 어디에도 타임아웃이 없어서 서버가 응답 없이 멈추면 사용자는
    스피너만 무한히 보게 되는 구조였다(수동 "중단하기" 말고는 빠져나올 방법이
    없고, 처음 온 사람은 그 버튼의 존재조차 모를 수 있음). `lib/safe-image-
    fetch.ts`(#61)에 이미 있던 `AbortController`+`setTimeout` 타임아웃 패턴을
    그대로 가져와 `REQUEST_TIMEOUT_MS=45_000`(무료 티어 혼잡 시 실측 최대
    지연보다 넉넉하게)으로 세 곳에 적용, 사용자 중단과 타임아웃을 구분해
    각각 다른 메시지를 보여줌.
  - **서버 에러(500)가 내부 예외 메시지를 그대로 노출하고 있었다.**
    `/api/chat`·`/api/fix`·`/api/guides/upload`의 catch가 전부
    `error.message`를 그대로 응답에 실어서 Gemini SDK의 원시 에러 문자열
    같은 내부 구현 디테일이 사용자에게 보일 수 있었음 — 서버 콘솔에 로깅하고
    클라이언트엔 고정된 친절한 문구만 보내도록 교체(#70 보안 점검이 다룰
    "불필요한 정보 노출 최소화"와 결이 같아 같이 정리).

  검증: 500 메시지 정제는 유닛 테스트로(모델 호출이 내부 메시지 담긴 에러를
  던지도록 mock), 타임아웃은 `REQUEST_TIMEOUT_MS`를 2초로 잠깐 낮추고
  `window.fetch`를 가로채 응답을 영원히 지연시켜서 생성·수정 둘 다 타임아웃
  메시지가 정확히 뜨는 것까지 브라우저로 직접 확인 후 45초로 원복.

- **#70 보안 점검(키, 업로드 제한, 보안 헤더) 완료.** PDF 네 가지 요구사항 중
  셋은 코드를 추적해서 확인만 하고 끝냄: API 키 서버 전용 사용(`lib/env.ts`를
  import하는 파일을 전부 추적해 `'use client'` 컴포넌트가 닿는 경로가 없음을
  직접 확인), 업로드 크기·형식 제한(`guideFileSchema`가 이미 클라이언트·서버
  양쪽에서 1MB·`.md` 검증 중), 사용자 입력·문서 내용 로깅 최소화(서버
  `console.error` 전부를 grep해서 고정 문자열+`error` 객체뿐임을 확인). 실제로
  비어있던 건 보안 헤더뿐이라 이게 이 이슈의 전부였다.

  **CSP를 짜기 전에 실제 네트워크 요청부터 찍어봄**: `@monaco-editor/react`는
  로더 설정을 커스터마이징한 적이 없어서 기본값대로 **최상위 페이지에서 직접**
  `cdn.jsdelivr.net`에서 Monaco 번들을 받아온다(`script-src`에 빠지면 에디터
  자체가 안 뜸). Sandpack 미리보기는 **크로스오리진 iframe**
  (`https://2-19-8-sandpack.codesandbox.io`, 버전 따라 서브도메인 바뀜 →
  `*.codesandbox.io`로 허용)으로 따로 뜨는데, 그 iframe 안에서 쓰는
  `cdn.jsdelivr.net`(axe-core)·`cdn.tailwindcss.com`(Tailwind CDN)은 **iframe
  자신의 문서**에 적용되는 거라 우리 쪽 CSP와 무관(동일 출처 정책상 자식
  iframe 문서에 부모 CSP가 안 걸림) — `frame-src`만 그 출처를 허용하면 됨.
  브라우저가 Supabase에 직접 접속(#35~39)하므로 `connect-src`에도 필요.

  **계획대로 Report-Only → 위반 확인 → enforce 전환**을 했는데도 한 번에
  안 끝남: Report-Only 단계에선 실제로 아무것도 안 막으니 당연히 콘솔에
  위반이 하나도 안 떴고(허위 안전 신호), **enforce로 바꾼 순간** Monaco
  에디터가 "Loading..."에서 영원히 멈추고 콘솔에 "Expected a request ID to
  be defined for the document via self.__next_r. This is a bug in Next.js."
  라는 엉뚱해 보이는 에러가 떴다. 여러 겹의 디버깅(수동으로 같은 스크립트
  URL을 직접 주입해보니 CSP 자체는 안 막고 있었음, 프로덕션 빌드로도
  재현됨, 심지어 방치된 중복 dev 서버 프로세스 때문에 한 번은 엉뚱한 포트를
  디버깅하기도 함) 끝에 원인을 찾음: Next.js(App Router)는 자기 하이드레이션
  인라인 `<script>`의 nonce를 **응답이 아니라 "요청" 헤더**의
  `Content-Security-Policy`에서 직접 읽는다(`node_modules/next/dist/server/
  app-render/get-script-nonce-from-header.js`로 직접 확인) — `next.config.mjs`의
  정적 `headers()`는 응답 헤더만 건드리니 요청 쪽엔 CSP가 전혀 없었고, 그래서
  nonce 추출이 매번 실패해 Next 자신의 하이드레이션 스크립트가 아예 안 돎.
  `script-src`에 `'unsafe-inline'`을 넣는 손쉬운 우회 대신, `proxy.ts`
  (미들웨어)에서 매 요청 `crypto.getRandomValues`로 nonce를 만들어 **요청과
  응답 양쪽에 같은 값으로** CSP를 싣는 방식(`lib/csp.ts`)으로 제대로
  고쳤다 — Next 공식 문서가 권장하는 패턴 그대로. 덤으로 발견한 사실: 개발
  모드의 React는 콜스택 재구성 같은 디버깅 기능에 `eval()`을 쓰는데(공식
  문서상 프로덕션에선 절대 안 씀) `NODE_ENV !== 'production'`일 때만
  `'unsafe-eval'`을 넣어 운영 정책 자체는 그대로 유지하면서 로컬 개발 경험만
  깨끗하게 만들었다.

  검증: Report-Only/enforce 전환 양쪽 다 실제 생성·Monaco 에디터·Sandpack
  미리보기·접근성 검사·수정하기·가이드 업로드·검색까지 브라우저로 직접
  돌면서 콘솔에 CSP 위반이 없는지 확인했고, `npm run dev`(개발)·`npm run
  build && npm start`(프로덕션) 둘 다에서 재확인함(프로덕션에
  `'unsafe-eval'`이 안 들어가는 것도 직접 헤더로 확인).

- **#71 GuideUI 자체 접근성 점검(키보드, aria-live, Lighthouse) 완료.**
  "생성된 코드의 접근성을 검사해주는 서비스"답게 서비스 자신의 UI도 STAGE
  7~8을 거치며 이미 꽤 꼼꼼히 챙겨져 있었다 — `e2e/a11y.spec.ts`가 랜딩·
  워크스페이스(스트리밍/완료/수정됨 등 전 상태)·검색·가이드 관리 전 페이지·
  전 상태를 axe-core(WCAG 2.0/2.1/2.2 AA)로 이미 위반 0건 강제 중. 그래서
  이번 이슈는 axe-core가 못 잡는 세 가지만 찾아서 메우는 작업이었다.

  **코드로 미리 찾은 두 가지**: (1) 프로젝트 전체에서 `outline-none`을 쓰는
  파일 9개를 전수 조사했더니 `components/ui/dialog.tsx`의 `DialogContent`
  **하나만** 짝이 되는 `focus-visible:ring`이 없었다(CLAUDE.md 코드 규칙
  위반). 방어적으로 고쳤지만, 실제로 열어서 키보드로 확인해보니 **체감
  버그는 아니었다** — Base UI 다이얼로그가 열릴 때 포커스를 패널이 아니라
  내부의 첫 포커스 가능한 버튼(취소/닫기)으로 주고, 그 버튼엔 이미 ring이
  있어서 실사용에선 문제가 없었음. "코드 규칙을 지키는 것"과 "실제 버그를
  고치는 것"이 항상 같은 게 아니라는 걸 확인한 사례. (2)
  `features/workspace/chat.tsx`의 스트리밍 메시지 영역에 `aria-live`가
  빠져있었다 — 바로 옆 'aborted' 상태 div, 그리고 같은 패턴을 쓰는
  `features/guides/search-page.tsx`는 이미 하고 있었는데 거기만 비일관.
  `features/workspace/preview.tsx`의 "수정하기"/"수정하고 있어요..."
  버튼도 `features/workspace/editor.tsx`의 복사 버튼과 같은 `aria-live`
  패턴으로 맞춤.

  **디버깅하며 체감한 것**: 마우스로 클릭해서 연 다이얼로그의 포커스
  버튼엔 포커스 링이 안 보였는데, 처음엔 "내가 고친 게 효과가 없나?"
  싶었다 — 알고 보니 `:focus-visible`은 브라우저가 "마지막 입력이
  키보드였는지"를 보고 판단해서, **마우스로 트리거한 뒤 프로그램적으로
  옮겨진 포커스는 의도적으로 안 보여주는 게 정상 동작**이었다. 같은 걸
  키보드(Tab+Enter)로 열었더니 그제서야 또렷한 링이 보였다 — "키보드만으로
  접근성 확인"이라는 이번 이슈의 요구사항을 글자 그대로, 실제로 마우스를
  한 번도 안 쓰고 확인해야 하는 이유를 코드가 아니라 직접 체험으로
  알게 됨.

  **스트리밍 aria-live 검증**: mock 응답은 너무 빨리 끝나서 (`window.fetch`
  를 가로채) 응답을 10초 지연시킨 뒤에야 `aria-live="polite"` 영역에 실제로
  "코드를 생성하고 있어요." 텍스트가 들어있는 걸 DOM으로 확인할 수 있었음
  (처음 1~2초짜리 지연으로는 라운드트립 지연 자체에 다 먹혀서 이미 완료된
  상태만 보였음).

  **Lighthouse 접근성 점수**: 프로덕션 빌드(`npm run build && npm start`)
  상태에서 `npx lighthouse <url> --only-categories=accessibility --chrome-flags="--headless"`
  로 네 페이지 모두 측정 — `/`, `/workspace`, `/guides`, `/search` 전부
  **100점(실패한 audit 0개)**.

  검증: `npx playwright test e2e/a11y.spec.ts`(기존 16개 전부 그대로 통과,
  회귀 없음), 브라우저로 키보드만 써서 핵심 루프(랜딩 진입 → 프롬프트
  입력·Ctrl+Enter 전송 → 접근성 체크박스 Space → 수정하기 Enter) 전체 조작,
  Lighthouse 4개 페이지 측정.

  **배포 환경 재검증 + 곁다리로 발견한 버그 1건.** 사용자 요청으로 실제
  Vercel 프리뷰에서도 다이얼로그 포커스 링을 키보드(Tab+Enter)로 다시
  확인 — 로컬과 동일하게 정상 동작. 그 과정에서 `features/guides/
  guides-page.tsx`의 문서 삭제 확인 다이얼로그를 열어보니 우측 상단에
  닫기(X) 버튼이 **두 개** 겹쳐 있는 걸 발견했다 — `DialogContent`가
  `showCloseButton` 기본값 `true`로 자기 X 버튼을 하나 그리는데, 이
  다이얼로그는 그 위에 자기 X 버튼을 수동으로 하나 더 추가해놓고 있었다
  (`showCloseButton={false}`를 안 넘겨서 생긴 누락). `showCloseButton=
  {false}`로 기본 버튼을 꺼서 하나만 남기고, `npx playwright test
  e2e/a11y.spec.ts`로 회귀 없음을 재확인한 뒤 같은 PR에 포함.

- **첫 방문 시 목업 코드/미리보기 사전 노출 버그 수정** (#155, #71 배포
  검증 중 사용자가 직접 발견). `workspace-store.ts`의 `editorCode`/
  `previewCode` 초기값이 `mocks/workspace.ts`의 로그인 폼 목업 코드로
  고정돼 있어서, 세션이 전혀 없는(생성 요청을 한 번도 안 보낸) 첫
  방문에도 Editor '코드' 탭과 Preview가 그 목업을 이미 생성된 것처럼
  보여주고 있었다 — 접근성 검사 패널도 그 목업을 실제 axe-core로 검사해
  점수까지 보여줬다. #68에서 데모 모드 자동 전송은 막았지만, 코드/
  미리보기 영역의 이 사전 채움은 그때 범위에서 빠졌던 부분.

  초기값을 빈 문자열로 바꾸고(`mocks/workspace.ts`는 삭제), Editor/
  Preview 양쪽에 코드가 없을 때(`streaming`이 아닐 때) "아직 생성된
  코드가 없어요" 빈 상태를 추가했다. Diff/버전 탭은 이미 `sessionId`
  기준으로 빈 상태 처리가 돼 있어서 영향 없었다 — 다만 그 김에 Diff 탭
  빈 상태 문구에 패딩이 없어서(버전 탭엔 `p-4`가 있는데 Diff 탭엔 없음)
  같은 문구인데 여백이 다르게 보이던 것도 같이 맞췄다. 복사하기/
  다운로드하기 버튼도 코드 없을 때 비활성화.

  검증: `npx tsc --noEmit`, `npm run test:unit`(426개 전부 통과 — 기존
  테스트가 `useWorkspaceStore.getState().editorCode`를 가져와 동적으로
  비교하는 방식이라 목업 내용 자체엔 의존하지 않아서 수정 없이 그대로
  통과함), `npm run build`. 브라우저로 직접: `document.cookie`를 지워
  Supabase 익명 인증을 초기화한 뒤 완전히 새 방문 상태를 재현해서 Editor/
  Preview/접근성 검사가 전부 빈 상태로 뜨는 것과 Diff/버전 탭 패딩이
  같아진 것을 확인했고, 그 상태에서 실제로 "로그인 폼 만들어줘"를 보내
  정상적으로 코드가 생성·반영되는 것도 확인함.

- **가이드 검색 화면 UX 버그 묶음** (#157, PR #158 — STAGE 10 공식 할일은
  아니고 사용자가 직접 써보다 발견한 것들, 간단히만 기록). 인용([G1] 등)
  클릭 시 해당 카드로 스크롤만 되고 포커스 링이 `:focus-visible`(마우스
  트리거라 안 보임) 특성 때문에 "여기다"라는 표시가 전혀 없던 것 — 입력
  방식과 무관한 별도 하이라이트(`activeChunkId` + `bg-brand-50`) 추가.
  답변 하단 단일 "원문 보기" 버튼이 `onClick` 자체가 없어 죽어있던
  것(v0 기획엔 있었지만 #50에서 연결 안 하고 넘어감) — 어느 문서를 열지
  모호한 문제까지 같이 풀기 위해 단일 버튼 대신 각 청크 카드의 "원문에서
  보기"(전엔 자기 자신으로 스크롤하는 죽은 기능)를 그 카드 자신의 문서로
  연결(`GuidelineSource`에 `documentId` 추가, `/guides?doc=<id>`로 이동해
  `guides-page.tsx`의 기존 청크 Sheet 자동 오픈). 청크 원문·발췌문이
  마크다운 원본 그대로 노출돼 가독성이 나빴던 것도 `react-markdown` +
  `remark-gfm`(표 지원)으로 실제 렌더링하게 바꿈(표는 기존
  `components/ui/table.tsx` 재사용, 긴 코드 블록은 `overflow-x-auto`로
  카드 밖 넘침 방지). 곁다리로 "이 규칙으로 만들기" 링크가 `/?prompt=...`
  (랜딩 페이지, prompt 안 읽음)로 가서 완전히 죽어있던 것도 `/workspace?
  prompt=...`로 고침. 검증: `npx playwright test e2e/a11y.spec.ts`
  회귀 없음, 실제 Gemini 검색으로 여러 문서가 섞인 인용에서도 각 카드가
  정확한 자기 문서를 여는 것까지 라이브 확인.

### STAGE 10 · 안정화·배포 완료 (#67~#72)
- #72 Sentry 에러 모니터링 연결(PR #159). 서버·엣지(middleware)·브라우저
  3곳 전부 연결. Next 16이 Turbopack 기본에 15.3부터 생긴
  `instrumentation-client.ts` 컨벤션을 쓰는데, AGENTS.md가 경고하는
  "학습 데이터와 다를 수 있다"는 점 때문에 직접 설치 없이 `npm pack`으로
  `@sentry/nextjs` tarball만 받아 동봉된 `SETUP_CHECKLIST.md`(Sentry가
  SDK와 같이 유지하는 공식 최신 가이드)를 읽고 설정함 — 오래된
  `sentry.client.config.ts` 패턴으로 잘못 짤 뻔한 걸 피함. 패키지
  버전(11.29.0)의 peerDependencies가 `next: ^16.0.0-0`을 명시하는 것도
  미리 확인. 트레이싱을 켜면 Vercel AI SDK 호출이 자동 추적되는데 기본적
  으로 프롬프트·응답까지 기록돼서, STAGE 10 보안 원칙(#70, 사용자 입력·
  문서 내용 로깅 최소화)과 맞춰 `dataCollection.genAI.{inputs,outputs}:
  false`로 꺼둠. 소스맵 업로드(org/project/authToken 필요)·Session
  Replay는 과설계 방지로 일부러 생략(나중에 쉽게 추가 가능). 커스텀
  도메인은 사용자가 소유한 도메인이 없어서 이번 STAGE 범위에서 제외.

  곁다리로 발견: 가이드 관리 라우트 네 곳(GET /api/guides, POST
  /api/guides/search, DELETE /api/guides/[id], GET /api/guides/[id]/
  chunks)이 #69 범위에서 빠져서 `error instanceof Error ? error.message :
  ...`를 그대로 클라이언트 응답에 노출하고 있었던 것 — #69와 같은 패턴
  (일반 메시지 + console.error + 이번에 추가한 Sentry.captureException)
  으로 맞추고 각각 "예상 못 한 예외 → 고정 문구" 검증 테스트 추가(세
  라우트는 테스트 파일이 아예 없어서 새로 만듦).

  검증: `npx tsc --noEmit`, `npm run test:unit`(430개), `npm run build`
  (Turbopack + `withSentryConfig` 정상 빌드 확인 — 소스맵 생략이라
  "No auth token" 경고만 뜨고 정상 종료), `npx playwright test
  e2e/a11y.spec.ts`(16개). 실제 DSN 받아서 로컬·Vercel 배포본 양쪽에서
  의도적으로 에러(존재하지 않는 UUID로 DELETE)를 내서 서버 로그에 상세
  메시지가 남고 Sentry 대시보드에 그 이슈가 실제로 뜨는 것까지 라이브
  확인.

  **배포 환경 검증 중 발견한 별도 버그**: 프로덕션 빌드(로컬 `npm start`,
  Vercel 배포 둘 다)에서 랜딩 페이지 로드 시 콘솔에 "Minified React
  error #412"가 찍힘(#70 CSP 디버깅 때 본 것과 같은 에러 번호라 처음엔
  이번 PR이 뭔가 깨뜨렸나 의심함). `main`으로 체크아웃해서 Sentry 코드를
  전부 뺀 채로 로컬 프로덕션 빌드를 돌려도 동일하게 재현되는 것을 확인해
  **이번 PR과 무관한 기존 버그**임을 확정 — 화면은 완전히 정상 렌더링
  되고(기능상 체감 문제 없음), `react.dev/errors/412`와 facebook/react의
  `codes.json` 둘 다 조회를 시도했지만 신뢰할 수 있는 디코딩 결과를 못
  얻어서 정확한 원인은 아직 모름. #160으로 분리해서 별도 조사 예정.

  **STAGE 10(안정화·배포) 마일스톤 완료 기준("처음 방문한 사람이 설명
  없이 1분 안에 생성 → 검사 → 자동 수정까지 체험할 수 있고, 과금 폭주
  위험이 통제되어 있다")이 #67~#72로 전부 충족됨.**

### STAGE 11 들어가기 전 품질 점검

- **#162 모바일 뷰포트 접근성 검사** — #15(접근성 기준선 테스트)에서
  "데스크톱 뷰포트만, 클릭으로 여는 다이얼로그는 범위 밖"이라고 의도적
  으로 좁혀서 시작한 뒤 한 번도 안 채워졌던 후속 과제. 포트폴리오
  마무리 전 품질 점검 중 사용자가 먼저 처리하자고 해서 진행.

  **자동 검사 커버리지 추가**: `playwright.config.ts`에
  `devices['Pixel 7']` 프로젝트 추가 — `devices['iPhone 14']`는
  `defaultBrowserType`이 webkit이라 CI(`.github/workflows/a11y.yml`,
  chromium만 설치)에 바이너리를 더 설치해야 해서 제외. 좁은 뷰포트에서
  반응형 레이아웃(Tailwind `lg:` 분기점)이 접근성 문제를 만드는지가
  궁금한 거라 브라우저 엔진 차이는 중요하지 않다고 판단, Pixel 7(412px,
  chromium 엔진)로 충분. 기존 `e2e/a11y.spec.ts`의 상태별 axe 스캔
  16개가 전혀 수정 없이 모바일 프로젝트에서도 자동으로 같이 돎
  (16→32). 실제 상호작용 테스트 3개(전송 성공/중단/실패)는
  `.locator('aside[aria-label="채팅"]').last()`로 데스크톱 채팅
  인스턴스를 집는 선택자라, 모바일 뷰포트에서는 DOM 순서상 마지막
  인스턴스가 오히려 CSS로 숨겨진 데스크톱 쪽이라 타임아웃 나서
  `test.skip(testInfo.project.name !== 'chromium', ...)`로 데스크톱
  전용 유지.

  **처음으로 모바일에서 axe를 돌려서 실제 발견한 위반**: `chat.tsx`의
  메시지 목록, `preview.tsx`의 미리보기 섹션 둘 다 `overflow-y-auto`
  스크롤 영역인데, 내용이 짧아서 포커스 가능한 자식이 하나도 없는
  상태에선 `scrollable-region-focusable`("키보드로 스크롤할 방법이
  없음") 위반이었다 — 데스크톱은 패널이 넉넉히 커서 안 생기던 문제가
  모바일의 좁은 세로 공간에서만 드러남. 두 곳 다 `tabIndex={0}` +
  `focus-visible:ring`으로 해결.

  **axe로는 안 잡히는 순수 시각적 버그도 직접 스크린샷으로 발견**(사용자가
  "#71 때 닫기 버튼 두 개 겹쳤던 것처럼 치명적인 UI 문제도 같이 봐달라"고
  요청해서 `npx playwright screenshot --viewport-size=412,915`로 주요
  화면·상태를 다 찍어서 직접 훑어봄). 두 가지 발견:
  1. 랜딩 페이지 "제품 미리보기" 데모 블록이 `min-w-[920px]` 고정 폭 +
     부모 `overflow-hidden`이라 모바일에서 내용이 그냥 잘림(스크롤도
     안 됨) — 이건 범위 밖으로 남겨둠(STAGE 11 진행하며 필요하면 별도
     처리).
  2. **워크스페이스 화면에서 데스크톱 3분할 레이아웃이 모바일에서도 그대로
     렌더링되는 심각한 버그.** 처음엔 `?state=done` 같은 mock 쿼리로
     테스트했는데 Monaco 네트워크 요청이 0건으로 나와서 "별거 아닌가?"
     싶었지만, 이게 오히려 테스트 방법 자체가 틀렸던 것(mock 쿼리는
     `#155`에서 이미 고친 "코드 없으면 빈 상태" 로직 때문에 애초에
     코드가 없어 Editor가 마운트 자체를 안 함). **실제로 데스크톱에서
     코드를 생성한 뒤 같은 세션으로 모바일 재방문**해서 다시 확인하니
     Monaco 요청 15건 + `.monaco-editor` 엘리먼트 실존 확인 — 화면에
     안 보여도 리소스는 그대로 쓰고 있었다.

     **근본 원인**: `react-resizable-panels`의 `PanelGroup`이 루트
     엘리먼트에 인라인 `style="display:flex"`를 직접 주입한다 — 인라인
     스타일은 어떤 CSS 클래스보다도 우선이라, Tailwind의
     `hidden lg:flex`로는 모바일 폭에서 이걸 절대 못 숨긴다(#70 CSP
     때 nonce 문제와는 다른 종류지만, "클래스로 안 되는 걸 억지로
     클래스로 해결하려 하면 안 된다"는 교훈은 비슷함). 그 결과 채팅·
     코드·미리보기를 담은 데스크톱 3분할 전체가 모바일 탭 UI 아래에
     그대로 깔려 짓눌린 채 렌더링되고 있었다(글자가 한 글자씩 쪼개지는
     수준). 사용자가 직접 좁힌 브라우저 창으로 재현해서 "채팅 영역이
     왜 또 있냐"고 지적한 것도 같은 버그(3분할 전체가 중복되니 채팅도
     당연히 중복).

     고치는 방법을 두 번 바꿨다: 처음엔 "바깥에 평범한 div 하나로
     감싸서 그 div만 숨기면 인라인 스타일과 안 싸워도 된다"는 순수
     CSS 방법을 제안했는데, 그러면 숨겨지긴 해도 Editor/Preview가
     계속 마운트돼 있어서 모바일에서 Monaco·Sandpack을 쓰지도 않을
     거면서 계속 로드하는 문제가 남는다는 걸 사용자가 짚어서, 최종적
     으로는 `lib/use-media-query.ts`(간단한 `matchMedia` 훅)로
     데스크톱 폭(`>=1024px`)에서만 `ResizablePanelGroup` 자체를
     마운트하도록 바꿨다 — 모바일 전용 탭 UI(채팅/코드/미리보기)는
     그대로라 기능 손실 없음, 모바일에서 Monaco 요청이 15건 → 0건으로
     확인. 알려진 트레이드오프: 클라이언트 전용 훅이라 실제 데스크톱
     방문자도 `useEffect`가 한 번 돌 때까지(한 프레임 이내) 3분할이
     안 보이는 아주 짧은 지연이 있을 수 있음 — 흔한 패턴이라 과설계
     방지 차원에서 받아들임.

     전후 스크린샷은 `docs/design/mobile-panel-bug-162/`에 남겨둠.

  검증: `npx tsc --noEmit`, `npm run test:unit`(430개),
  `npm run build`, `npx playwright test e2e/a11y.spec.ts`(29 passed,
  3 skipped). 실제 코드가 있는 세션으로 데스크톱(정상 렌더링 스크린샷)·
  모바일(유령 레이아웃 사라짐, 채팅/코드 탭 둘 다 정상)을 전부 라이브로
  재확인.

- **#160/#161 React #412 조사 마무리 + Sentry 연결(#72)** — PR #159로
  Sentry(서버·엣지·브라우저) 연결 중 4개 라우트가 내부 에러 메시지를
  그대로 노출하던 것도 같이 발견해 고침. 배포 검증 중 정적 페이지
  로드 시 "Minified React error #412"가 콘솔에 찍히는 걸 발견해 별도
  이슈(#160)로 분리 — 버전 고정 `codes.json`으로 에러 코드를 정확히
  디코딩하고, 개발/프로덕션·라우트 종류·최근 변경 되돌리기로 재현
  조건을 좁혀가며 조사했지만 완전한 근본 원인(웹팩/Next 자체 버그
  추정, vercel/next.js#97337·#93890과 조건 일치)까지는 확정하지 못함.
  사용자가 "더 조사할 가치가 있는지" 직접 물어봐서 비용 대비 효과가
  낮다고 같이 판단 → `instrumentation-client.ts`의 `ignoreErrors`로
  Sentry 노이즈만 필터링(#161)하고 아키텍처는 안 건드리기로 결정.
  조사 방법론(에러 코드 디코딩, RSC 페이로드 완전성 검증 기법 등)은
  범용으로 정리해 `docs/troubleshooting-nextjs.md`에 남김.

- **커스텀 팀 가이드 업로드 검증 + 가이드 삭제 플로우 버그 2건(#164)** —
  지금까지 전부 Sample DS로만 생성을 테스트해봤는데, 사용자가 "실제
  팀이 자기 가이드 문서를 올렸을 때도 서비스가 실질적으로 도움이
  되는가"를 직접 확인하고 싶어 해서, Sample DS 8개를 전부 지우고(
  `npm run guides:seed`로 언제든 복구 가능 — 이 안전망이 있어서
  삭제를 진행하기로 함) 서로 다른 세 기업 페르소나(금융기업·글로벌
  SaaS·공공기관)의 가이드를 하나씩 업로드하며 같은 생성 프롬프트로
  검증했다. 세 페르소나는 일부러 서로 정면으로 충돌하는 규칙으로
  설계함(짙은 남색 vs 인디고 vs 정부 파랑, 합쇼체 vs 영어 vs
  공문서체, `h-12`+ vs `h-10` 알약형 등) — 그래야 "가이드를 제대로
  따라갔는지"를 결과물만 보고 바로 판별할 수 있어서.

  세 번 다 업로드한 가이드의 구체적 규칙이 생성 코드에 그대로
  반영됐다(색상 값·버튼 치수·어조·접근성 디테일까지, AI 답변도
  실제 업로드한 청크를 [G1][G2][G3]로 정확히 인용). 부수적으로 두 가지를
  발견: (1) Sandpack 미리보기 샌드박스의 Tailwind 설정에 커스텀
  팔레트(`navy`)가 등록 안 돼 있어서, 코드 자체는 `bg-navy-800`로
  정확한데 미리보기 화면엔 일반 파란색으로 보이는 미리보기 전용 표시
  한계가 있음(코드 패널에서 직접 확인하면 정확함 — 수정하지 않고
  기록만 해둠, 영향 적음). (2) 글로벌 SaaS 페르소나가 요청한
  `zinc-400`/`zinc-950` 다크 배색 조합이 axe 접근성 검사에서 실제
  명도 대비 위반(접근성 85점)으로 잡힘 — "가이드를 충실히 따른
  코드"에서도 실제 문제를 검출한다는 걸 보여준 사례. 전체 과정과
  전후 스크린샷은 `docs/design/custom-guide-persona-test/README.md`.

  이 테스트를 진행하며 사용자가 지켜보다가 두 가지 UI 버그를 직접
  발견해서 같은 이슈(#164)로 묶어 수정:
  1. 문서 삭제 직후 목록이 바로 안 바뀌고 잠깐 그대로 보임 — 실제
     삭제(DELETE)는 항상 즉시 성공하는데, 클라이언트가 DELETE 응답
     후에야 목록 GET을 순차로 보내는 구조라 그 왕복 시간만큼 화면이
     밀린 것(데이터 유실은 아니었음). `queryClient.setQueryData`로
     캐시를 낙관적으로 먼저 지우고 실패 시에만 스냅샷으로 되돌리는
     방식으로 수정.
  2. 삭제 확인 모달의 커스텀 닫기(X) 버튼이 제목이 아니라 설명 쪽으로
     처져 보임 — `showCloseButton={false}`로 shadcn 기본 닫기
     버튼을 끄고(#71 중복 방지) 직접 그린 버튼인데, 오프셋이
     `right-4 top-4`로 shadcn 기본값(`top-2 right-2`)과 달라서
     생긴 어긋남. 오프셋을 맞춰서 해결. 전후 스크린샷은
     `docs/design/delete-dialog-close-button-fix/README.md`.

  검증 후 테스트에 쓴 세 가이드 문서를 삭제하고 `npm run guides:seed`로
  Sample DS 8개를 복구. `npx tsc --noEmit`·`npm run build` 통과,
  Vercel 프리뷰는 사용자가 직접 확인하지 않기로 하고 머지 진행.

- **#166 가이드 세트 이름 하드코딩 제거 + 이름 변경 기능** — 위 커스텀
  가이드 업로드 테스트를 하던 중 사용자가 헤더 드롭다운이 "Sample DS"로
  하드코딩돼 있는 걸 직접 지적("최소한 사용자가 새로 올리면 이게 이름이
  달라야 헷갈리지 않잖아")해서 별도 이슈로 분리해 진행.

  찾아보니 하드코딩이 한 군데가 아니라 세 군데였다(헤더 드롭다운,
  `/guides` 헤더, `/search`의 "청크 N개 참고" 문구) — `guide_sets.name`
  컬럼은 이미 존재하는데 생성 시 한 번 `'Sample DS'`로 저장되고 그 뒤로
  는 전혀 안 읽히고 있었다. `GET/PATCH /api/guides/set` 엔드포인트를
  새로 추가해 세 곳 다 실제 값을 읽게 바꾸고, `/guides`에 인라인 이름
  변경 UI(연필 아이콘 클릭 → 입력 → Enter/Escape)를 추가했다.

  **구현 중 발견한 사실**: Base UI의 `<Select.Value />`는 `children`
  렌더 함수를 안 주면 선택된 아이템의 라벨이 아니라 내부 `value`
  문자열을 그대로 보여준다 — 그래서 이번 작업 전에도 드롭다운을 열면
  "가이드: Sample DS"가 보였지만, **닫혀 있는 트리거엔 항상 "sample"만
  보이고 있었다**(라벨 텍스트만 바꿔선 안 고쳐지는 걸 뒤늦게 알아챔).
  `<SelectValue>{() => `가이드: ${guideSetName}`}</SelectValue>`처럼
  렌더 함수를 넘기는 방식으로 고침.

  **UX 반복**: 처음엔 이름 옆에 `variant="ghost"`의 작은 연필 아이콘만
  붙였는데, 사용자가 "무의식적으로 보면 의도성이 안 느껴진다 — 용도를
  모르겠다"고 피드백 — 이름 텍스트와 연필 아이콘을 하나의 `<button>`
  으로 묶어서 hover 배경(`hover:bg-surface-subtle`)이 생기게 하고,
  아이콘 색도 회색에서 `text-fg-brand`로 바꿔 "편집 가능한 요소"라는
  게 더 분명히 드러나게 수정. 같은 리뷰 중 삭제 확인 모달의 X 버튼이
  제목과 4px 어긋나 있는 것도 추가로 발견해(`top-2`는 제목 중심과 안
  맞음 — 버튼이 40px 정사각형인데 제목은 16px 한 줄이라 top만 맞추면
  중심끼리는 안 맞는 구조) `top-1`로 재조정, DOM `getBoundingClientRect()`
  로 중심 좌표가 정확히 일치하는지(377px = 377px) 확인.

  작업 끝나고 사용자가 "드롭다운 자체가 의미 없다"고 다시 지적 —
  가이드 세트가 항상 1개뿐이라 실제로 고를 옵션이 없는데 드롭다운
  모양을 하고 있는 게 오해를 준다는 것. 읽기 전용 배지로 바꾸는 게
  낫겠다는 데 합의했지만, 이번 PR 범위에는 안 넣고 후속 과제로 남김.

  검증: `npx tsc --noEmit`, `npm run test:unit`(435개, 신규 라우트
  테스트 5개 포함), `npm run build`, 브라우저로 직접 이름 변경 →
  헤더·검색 페이지 양쪽 다 즉시 반영되는지 확인.

- **#168 헤더 가이드 드롭다운 → 읽기 전용 표시** — #166 마무리 직후
  사용자가 "드롭다운이 사실 의미 없는 거 아니냐"고 다시 지적해서 바로
  이어서 진행. 계획 단계에서 조사해보니 `components/ui/select.tsx`
  프리미티브가 코드베이스 전체에서 `app-shell.tsx` 한 곳에서만 쓰이고
  있었고, e2e·유닛 테스트 어디에도 이 Select의 동작(`aria-label="적용할
  가이드"`, combobox 역할 등)을 직접 참조하는 테스트가 없어서 제거
  리스크가 낮다고 판단 — 계획대로 `Select`/`SelectContent`/`SelectItem`/
  `SelectTrigger`/`SelectValue`를 걷어내고 테두리만 남긴 정적 텍스트
  배지("가이드: {이름}")로 교체, 화살표·hover/focus 스타일은 빼서 클릭해도
  아무 일 없는 순수 표시라는 게 드러나게 했다. 이름 변경은 그대로
  `/guides` 인라인 편집으로만 가능 — 헤더는 "뭐가 적용 중인지 보여주기"만
  담당하도록 역할을 명확히 나눴다.

  검증 중 `npx playwright test e2e/a11y.spec.ts`에서 `/workspace 실제
  전송 성공`(chromium) 1건이 실패했는데, 단독 재실행·전체 재실행 둘 다
  통과해서 병렬 실행 중 타이밍 문제로 인한 일시적 플레이크로 판단(이
  변경이 건드린 적 없는 workspace 채팅 기능이라 인과관계도 없음).

  검증: `npx tsc --noEmit`, `npm run test:unit`(435개), `npm run build`,
  `npx playwright test e2e/a11y.spec.ts`(29 passed, 3 skipped — 재실행
  후 회귀 없음 확인), 브라우저로 배지 클릭 시 아무 반응 없는지 직접 확인.

- **STAGE 9 eval 재검증(2027-01-01) + #170/#172** — "기능 구현은 끝났으니
  포트폴리오 품질을 어떻게 올릴지" 논의에서 나온 후속 작업들. 사용자가
  예전에 짚었던 4개 우선순위(모바일 a11y·eval 재검증·낯선 사람 신뢰성
  점검·테스트 커버리지 전수 확인) 중 "eval 재검증"부터 진행.

  **eval 재검증**: 튜닝 20개·holdout 5개를 top-k=3(현재 설정 그대로)로
  다시 돌려서 2026-12-24 측정치와 비교(`eval/results/README.md` "재검증"
  섹션에 표 있음) — 전부 ±2%p 이내로 유지, STAGE 10~11 사이 변경들이
  RAG·생성 경로에 실질적 영향을 안 줬다는 근거. 돌리기 직전에 진짜 버그를
  하나 발견했다: #164 작업 끝나고 `npm run guides:seed`를 `LLM_PROVIDER`
  지정 없이 돌려서 Sample DS 8개가 가짜(mock) 임베딩으로 복구돼 있었다 —
  실제 검색("주 버튼 색상은...")이 전부 `noResult`로 나와서 발견. 이 스크립트는
  `.env.local` 기본값(mock)을 그대로 따라가므로, 실제 임베딩이 필요하면
  `LLM_PROVIDER=gemini npm run guides:seed`로 **명시적으로** 돌려야 한다는
  걸 다시 확인(한 번 빠뜨렸던 적 있다고 CLAUDE.md에 이미 적혀 있었는데
  똑같은 종류의 실수를 또 한 것 — "기본값이 mock"이라는 사실 자체를
  계속 까먹기 쉬운 지점으로 보임).

  **#172 랜딩 페이지 실제 스크린샷 교체**: "제품 미리보기" 섹션이 손으로
  짠 HTML 목업이라 실제 화면과 어긋나 있던 것(고정 텍스트 "접근성 점수
  92점", 모바일에서 잘리는 고정폭 `min-w-[920px]` — #162 후속 과제)을
  실제 생성 결과 스크린샷으로 교체. 처음엔 회사들이 실제로 랜딩에 손으로
  짠 목업을 쓰는지 실제 스크린샷을 쓰는지 사용자가 먼저 물어봐서, Stripe·
  Linear·Vercel류 개발자 대상 SaaS는 거의 다 실제 스크린샷을 쓴다는
  점(신뢰감이 목적)과 "목업도 결국 사람이 손으로 동기화해야 해서 똑같이
  어긋나는 문제가 생긴다"는 점을 근거로 실제 스크린샷 쪽을 추천, 승인받고
  진행. "이렇게 동작해요" 4단계에는 전체 화면이 아니라 **그 동작이 실제로
  드러나는 부분만 타이트하게 크롭**한 이미지를 넣어달라는 요청이 있었음
  (hero는 전체 3분할 화면 그대로, 4단계 이미지만 해당 영역 근접 크롭 —
  이 구분을 사용자가 두 번 확인까지 했음). 이미지는 `next/image` 대신
  `public/landing/`에 plain PNG + `<img>`로(코드베이스에 `next/image`
  쓰는 곳이 전혀 없었고, 나중에 화면 바뀌면 같은 파일명으로 덮어쓰기만
  하면 되는 가장 단순한 형태를 원해서).

  캡처 중 두 가지를 배웠다. (1) `?state=` mock 쿼리는 #155에서 이미
  "가짜 생성 완료 화면" 자체를 없애서, 지금은 실제로 생성해야만 코드·
  미리보기·인용이 보인다 — 그래서 스크린샷은 전부 실제 생성(로컬
  dev, `LLM_PROVIDER=gemini`, "로그인 폼 만들어줘")으로 찍어야 했다.
  (2) 처음 hero 이미지를 dev 서버(`npm run dev`)에서 찍었더니 화면
  좌하단에 원형 배지가 찍혀 있었는데, 처음엔 Claude-in-Chrome 확장
  프로그램의 오버레이로 착각해서 크롭으로 피해갔다 — 그런데 이후
  Playwright로 **확장 프로그램이 전혀 없는 깨끗한 브라우저**로 다시
  찍었는데도 똑같이 나타나서, 실은 **Next.js 자체의 개발자 도구 배지**
  (dev 모드 전용, 프로덕션 빌드엔 없음)였다는 걸 알게 됨(사용자가
  "vercel menu 동그라미"라고 정확히 짚어줌). `npm run build && npm start`로
  프로덕션 서버를 띄워서(포트 충돌 피하려고 `PORT=3001`) 다시 찍으니
  깨끗하게 나왔다 — **랜딩 페이지용 스크린샷은 항상 프로덕션 빌드로
  찍어야 한다**는 게 이번에 확실해진 교훈. 4단계 크롭 이미지들은 크롭
  범위가 원래 그 배지 위치를 안 건드려서 영향 없었음.

  검증: `npx tsc --noEmit`, `npm run test:unit`(435개), `npm run build`,
  `npx playwright test e2e/a11y.spec.ts`(29 passed, 3 skipped), Playwright
  CLI로 데스크톱(1920x1080)·모바일(412x915) 양쪽 실제 뷰포트 확인(브라우저
  확장의 `resize_window`는 실제 렌더에 반영 안 되는 걸 이전에도 확인했어서
  — #162 때와 같은 이유로 — Playwright로 직접 확인).

- **"낯선 사람 신뢰성 점검"(#174) + #176 테스트 커버리지 전수 확인** —
  "기능 구현 끝났으니 포트폴리오 품질을 어떻게 올릴지" 논의에서 나왔던
  원래 우선순위 목록(모바일 a11y·eval 재검증·낯선 사람 신뢰성 점검·테스트
  커버리지)의 마지막 두 항목. "낯선 사람 신뢰성 점검"이 정확히 뭘 뜻하는지
  사용자가 먼저 물어봐서, "사전 지식 전혀 없는 방문자가 처음 봤을 때 믿을
  만하다고 느끼는지"로 정의하고 구체적으로 README·커밋 히스토리부터 보기로
  함(나머지 항목 — 콘솔 에러, 예상 밖 조작 내성, 콘텐츠 정직성 — 은 이미
  이번 세션의 다른 작업들로 상당 부분 커버됐다고 판단).

  **README/커밋 히스토리 점검**: 저장소에 README.md가 아예 없었고 GitHub
  저장소 설명도 자동 생성된 일반 문구뿐이었다 — README는 분량이 커서
  STAGE 11(포트폴리오화)로 명시적으로 미루고, 저장소 설명만 실제 핵심
  가치를 설명하는 문구로 바로 교체(`gh repo edit`, PR 불필요한 설정 변경).
  커밋 히스토리는 136개 중 133개가 `종류: 설명 (#이슈)` 컨벤션을 끝까지
  지켜서 추가 조치 없음. 점검 중 부수적으로 `package.json`의 `name`이
  v0 임포트 기본값 "my-project"로, `packageManager`도 실제 안 쓰는
  `pnpm@12.3.4`로 남아있던 걸 발견해 고침(#174) — 코드를 들여다보는
  사람이 "이름도 안 바꾼 미완성 프로젝트"처럼 볼 수 있는 디테일이었음.

  **#176 테스트 커버리지 전수 확인**: `@vitest/coverage-v8`를 이 프로젝트에서
  처음 설치해서 실제 수치로 측정(그전까진 "테스트가 있다/없다"만 보고
  실제 빈 곳의 크기는 몰랐음) — 전체 88.47%였지만 파일별 편차가 컸다.
  가장 눈에 띈 건 `lib/llm.ts` 안에서 `getEmbeddingModel()`은 꼼꼼히
  테스트돼 있는데 `getGenerationModel()`은 테스트가 0%였던 것 — 그런데
  이 함수가 바로 예전에 **Vercel 프리뷰에서 실제로 doStream 분리 누락
  버그가 났던 바로 그 함수**다(세션 메모리에 "mock needs doStream
  separate from doGenerate"로 기록돼 있던 교훈). 같은 파일 안에서도
  "한 번 버그 났던 경로"와 "안 났던 경로" 사이에 테스트 투자가
  비대칭적으로 쏠려 있었던 셈 — coverage 도구로 측정해보기 전엔 이
  비대칭 자체를 몰랐다는 게 이번 점검의 핵심 소득. `generateText`/
  `streamText`(실제 앱 코드와 eval 스크립트가 쓰는 것과 같은 `ai` SDK
  함수)로 doGenerate·doStream 양쪽 경로를 각각 명시적으로 검증하는
  테스트를 추가.

  그 외: `lib/rag/search.ts`(RAG 검색 핵심 함수, 테스트 0%)에 조건부
  `matchThreshold` 전달·결과 camelCase 매핑·rpc 에러 처리 테스트 추가.
  `app/api/guides/route.ts`·`[id]/route.ts`는 #72 때 "내부 에러 메시지
  안 새나가게" 케이스만 테스트해뒀던 걸 정상 동작(문서별 청크/규칙 개수
  계산, 삭제 시 스토리지도 같이 정리 — 스토리지 삭제가 실패해도 요청
  자체는 성공 처리되는 베스트에포트 설계 포함)까지 확장. `workspace-
  store.ts`는 a11yViolations/a11yIncomplete와 a11yError가 서로 배타적
  이어야 하는 불변식(한쪽을 설정하면 다른 쪽은 항상 지워짐)을 테스트로
  고정.

  **의도적으로 범위 밖에 둔 것**: `guides/[id]/chunks`·`guides/search`·
  `guides/set` 라우트(70~85%)는 이미 "심각한 공백"이 아니라고 판단해
  이번엔 안 건드림 — 목표가 전체 100%가 아니라 "위험한 공백 메우기"였기
  때문. `lib/env.ts`·`lib/supabase/middleware.ts`(50~65%)도 같은 이유로
  제외.

  검증: `npx tsc --noEmit`, `npm run test:unit`(451개, 기존 435+신규 16),
  `npm run build`, `npm run test:coverage`로 수치 개선 확인(88.47%→91.67%
  statements, 81.84%→84.85% branch). PR 생성 중 GitHub API 쪽 일시적
  네트워크 오류(connection reset)가 한 번 있었는데 재시도로 해결 — 이쪽
  작업과는 무관한 일시적 문제였음.