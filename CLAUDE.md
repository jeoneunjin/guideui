@AGENTS.md
# GuideUI — 프로젝트 맥락 (Claude Code용)

## 대화 방식
- 한국어, 편한 반말로 대화한다.
- 사용자는 git/터미널 흐름에 아직 익숙하지 않다. 이슈를 시작하거나 커밋·PR을 만들 때는 실행할 명령과 각 명령이 하는 일을 짧게 설명한다.
- 파일을 크게 바꾸기 전에는 계획을 먼저 보여주고 확인을 받는다.

## 서비스 요약
GuideUI는 팀 디자인 가이드 문서를 RAG로 검색해, 채팅으로 요청한 UI를 그 가이드에 맞는 React 컴포넌트로 생성하고,
결과물의 접근성을 axe-core로 검사한 뒤 AI로 자동 수정하는 서비스다. 프론트엔드 취업 포트폴리오 프로젝트.
핵심 루프: 가이드 검색 → 생성(스트리밍) → 접근성 검사 → 자동 수정.

## 주요 문서 위치
- `docs/GuideUI_기획_및_구현계획서.pdf` — 전체 기획, 아키텍처, STAGE 0~11 구현 계획 (기준 문서)
- `docs/stage-history.md` — STAGE 0~10 이슈별 상세 설계 이유·발견한 버그·검증 과정(필요할 때만 읽는 참고 자료)
- `docs/security.md` — 보안 관련 이슈(#70 등)의 상세 기록(조사 과정·트러블슈팅까지) — 사용자가 보안 쪽에 관심 있어서 따로 자세히 남겨두는 문서, stage-history.md보다 훨씬 디테일함
- `docs/v0-prompts.md` — v0 화면 생성 프롬프트와 수정 이력
- `sample-guide/` — 샘플 디자인 가이드 8종 + `tokens.ts`. 규칙마다 ID(TKN-01, BTN-03 …)가 있고 README에 전체 목록이 있다.
- `eval/prompts.json` — 평가용 프롬프트 25개 (tuning 20 + holdout 5). holdout은 튜닝에 쓰지 않는다.
- GitHub 이슈/마일스톤 — STAGE별 할 일. `gh issue list --milestone "..."`로 확인.

## 기술 스택
Next.js (App Router) · TypeScript · Tailwind · shadcn/ui · Zustand(UI 상태) · TanStack Query(서버 상태) · Zod ·
Vercel AI SDK · Supabase(Postgres + pgvector) · Sandpack(미리보기) · Monaco(에디터) · axe-core · Vitest · Playwright.
패키지 매니저는 npm (package-lock.json). 배포는 Vercel, PR마다 프리뷰 배포.

## LLM 비용 결정
- 유료 API는 쓰지 않는다. `LLM_PROVIDER=mock | gemini | anthropic` 환경 변수로 제공자를 바꿀 수 있게 설계한다.
- 기본값은 여전히 `mock`. STAGE 2(#26)에서 `lib/llm.ts`에 Gemini **생성** 분기만 예외적으로 먼저 연결함
  (튜닝 프롬프트를 실제로 돌려봐야 했던 이슈라 사용자와 상의 후 최소로 당겨옴) — `@ai-sdk/google`,
  모델은 `gemini-3.1-flash-lite`(무료 티어, 응답 3~5초대; `gemini-3.8-flash`는 이 글 작성 시점엔 수요
  폭주로 60~100초씩 걸려서 실사용에 안 맞았음 — 모델 가용성은 계속 바뀌니 막히면 다시 확인). 임베딩
  연결은 아직 없음, STAGE 5(#42)에서.
- 키는 `.env.local`의 `GOOGLE_GENERATIVE_AI_API_KEY`.
- pgvector 컬럼 차원은 실제 임베딩 모델 차원에 맞춘다. HNSW 인덱스는 2000차원 이하여야 한다.

## 코드 규칙
- 서비스 UI도 Sample DS를 따른다: 토큰 클래스만 사용(`text-fg-*`, `bg-surface`, `rounded-button` 등),
  임의 hex/px 값 금지, `rounded-md`/`shadow-lg` 같은 기본 클래스 금지.
- UI 문구는 해요체. 버튼 문구는 공백 포함 10자 이내.
- 접근성: 모든 input은 보이는 label 연결, 아이콘 전용 버튼은 aria-label, outline-none 쓰면 focus-visible:ring 필수.
- 폴더 구조:
  - `app/` 라우트만 (page.tsx는 searchParams 읽고 feature 조립)
  - `components/ui/` shadcn 기본 컴포넌트 (경로 변경 금지)
  - `components/layout/` 여러 화면이 공유하는 틀 (app-shell 등)
  - `features/{landing,workspace,a11y,guides}/` (chat/editor/preview는 `features/workspace/` 하위 파일)
  - `mocks/` 화면별 목업 데이터
  - `lib/` 공통 유틸
- 디자인 토큰 소스는 `sample-guide/tokens.ts`(Sample DS 스펙, RAG·eval 채점 기준)와
  `lib/app-tokens.ts`(GuideUI 서비스 전용, 예: code-bg/fg) 두 개다. 값을 바꾸면
  `npm run tokens:sync`로 `app/globals.css`를 재생성하고, 커밋 전 `npm run tokens:check`로
  어긋남이 없는지 확인한다. `globals.css`의 `AUTO-GENERATED` 블록은 직접 손으로 고치지 않는다.

## 작업 흐름 (이슈 1개 = 브랜치 1개 = PR 1개)
요약만 적는다. 실제로 브랜치 만들기/PR 올리기/머지하기를 진행할 때는 `.claude/skills/ship/SKILL.md`
절차(잔실수 방지 포함: next-env.d.ts 되돌리기, squash 머지 후 `git branch -D` 등)를 따른다.
1. `git switch main && git pull` → `git switch -c 종류/이슈번호-설명` (종류: feat, refactor, chore, test, docs, fix)
2. 작업 → 커밋 → `git push -u origin 브랜치` → `gh pr create` (`Closes #번호` 또는 부분 완료면 `Refs #번호`)
3. Vercel 프리뷰를 사용자가 확인할 때까지 머지하지 않는다 → 확인되면 `gh pr merge --squash --delete-branch` → 로컬 정리
- 한 PR에서 파일 이동과 코드 수정을 섞지 않는다.
- 커밋 전 `npx tsc --noEmit`, `npm run build` 확인.

## 현재 상태 (여기부터 이어서)

**이 섹션 관리 원칙**: CLAUDE.md는 매 대화마다 전체가 그대로 로드되는 파일이라,
여기 적힌 분량이 모든 작업의 기본 비용이 된다. STAGE를 거치며 "현재 상태"가
1099줄까지 불어난 적이 있어서(사용자가 직접 지적, 2026-12) 그때 완료된 상세
이력을 `docs/stage-history.md`로 옮기고 여기엔 요약만 남겼다. **앞으로도 이
섹션이 다시 300~400줄을 넘기기 시작하면, 완료된 STAGE의 상세 서술(버그 발견
과정·설계 이유 등)은 `docs/stage-history.md`에 이어 붙이고, 여기엔 "지금 당장
알아야 할 것"(활성 제약·다음 할 일·미해결 버그)만 남긴다** — 이슈별 디테일
자체를 지우는 게 아니라 "항상 로드할 필요는 없는 곳"으로 옮기는 것뿐이다.
이슈별 상세 설계 이유·발견한 버그·검증 과정은 `docs/stage-history.md` 참고 —
"왜 이렇게 했는지" 궁금할 때만 거기서 찾는다(매 대화마다 자동으로 로드되는
파일이 아니라 필요할 때 직접 읽는 파일).

**지금 당장 알아야 할 것**:
- **STAGE 10(안정화·배포) 완료(#67~#72, 마일스톤 완료 기준 충족)**: 호출 제한·비용 통제(#67,
  `lib/rate-limit.ts`), Vercel API 키 등록 완료(`LLM_PROVIDER=gemini`도 꼭
  같이 등록해야 함 — 안 하면 다른 키가 있어도 `mock`으로 동작, 한 번
  빠뜨렸던 적 있음) + 배포 환경 레이턴시 재측정(#149, 배포가 로컬보다 약
  2.7배 느리지만 10초 안쪽), 데모 모드 진입 흐름(#68, 랜딩 "바로 체험하기"→
  `/workspace` 입력창에 예시 프롬프트 미리 채우기, 자동 전송은 안 함), 에러
  UX 타임아웃·서버 에러 메시지 정제(#69), 보안 헤더(#70, nonce 기반 CSP —
  `proxy.ts`에서 매 요청 생성, `lib/csp.ts`), GuideUI 자체 접근성 점검(#71,
  axe-core는 이미 STAGE 7~8부터 e2e로 검증 중이었고 dialog 포커스 링·
  스트리밍 aria-live 보완 + Lighthouse 네 페이지 전부 100점 확인).
  **이제 Vercel 프리뷰/프로덕션도 실제 Supabase·Gemini로 동작하니 프리뷰에서도
  실동작 확인 가능.** Sentry 에러 모니터링(#72)도 연결 완료 — DSN은
  `.env.local`/Vercel 환경 변수의 `NEXT_PUBLIC_SENTRY_DSN`(없으면 조용히
  비활성화), 소스맵 업로드는 일부러 생략해둠(org는 `eunjin-rd`, project는
  `guideui` — 나중에 `SENTRY_AUTH_TOKEN`만 받으면 추가 가능). 커스텀
  도메인은 사용자가 소유한 도메인이 없어서 이번엔 범위 밖. 상세 설계
  이유·검증 과정은 `docs/stage-history.md` STAGE 10 참고.
- **#71/#157/#72 배포 검증 중 발견한 버그들도 같이 처리 완료**: 문서 삭제
  확인 다이얼로그 닫기(X) 버튼 중복(#71), 세션 없는 첫 방문에도 Editor/
  Preview가 로그인 폼 목업을 이미 생성된 것처럼 보여주던 것(#155), 가이드
  검색 화면의 인용 이동 시 표시 없음·"원문 보기" 죽은 버튼·청크 원문이
  마크다운 그대로 노출되던 것(#157), 가이드 관리 라우트 4곳이 서버 내부
  에러 메시지를 그대로 노출하던 것(#72 작업 중 발견). 전부
  `docs/stage-history.md` STAGE 10에 각 항목 상세 기록.
- **#160(정적 페이지 React #412) 조사 종결**: 버전 고정 `codes.json`으로
  에러 코드를 디코딩하고 재현 조건을 좁혀봤지만 완전한 근본 원인은
  확정 못 함(웹팩/Next 자체 버그로 추정). 사용자와 상의 후 추가 조사는
  비용 대비 이득이 낮다고 판단, `instrumentation-client.ts`의
  `ignoreErrors`로 Sentry 노이즈만 필터링하는 것으로 마무리(#161 머지
  완료). 화면 자체는 항상 정상 렌더링이었어서 기능상 영향 없음.
- **CSP 바꿀 때 주의**: `script-src`에 `'unsafe-inline'` 없이 nonce만으로
  걸려 있어서, Next.js 자체 하이드레이션 스크립트가 `proxy.ts`가 "요청"
  헤더에 심어주는 nonce에 의존한다 — `next.config.mjs`의 정적 `headers()`로
  CSP를 되돌리면(응답 헤더만 건드림) 에디터가 "Loading..."에서 멈추는 식으로
  조용히 깨진다. CSP를 고칠 땐 항상 `proxy.ts`/`lib/csp.ts` 쪽에서.
- **#162 모바일 뷰포트 접근성 검사 완료**: 자동 axe 스캔을 모바일
  프로젝트(Pixel 7)에도 추가(16→32개), 모바일에서만 드러나는
  `scrollable-region-focusable` 위반 2건 수정, 그리고 **axe로는 안 잡히는
  순수 레이아웃 버그**(워크스페이스 모바일 폭에서 데스크톱 3분할 전체가
  `react-resizable-panels`의 인라인 스타일 때문에 숨겨지지 않고 같이
  렌더링되던 것 — 안 보여도 Monaco가 계속 로드되고 있었음)를 스크린샷으로
  직접 찾아서 `lib/use-media-query.ts`로 고침. 전후 스크린샷은
  `docs/design/mobile-panel-bug-162/`, 상세 조사 과정은
  `docs/stage-history.md` 참고.
- **후속 과제로 남은 것(우선순위 낮음, 별도 이슈로 만들 것)**:
  - 삭제 확인 모달류 접근성 검사(#15에서 범위 밖으로 뺌, 모바일 쪽은 #162로 완료).
  - 랜딩 페이지 "제품 미리보기" 데모 블록이 모바일 폭에서 고정 너비(`min-w-[920px]`) +
    `overflow-hidden`이라 내용이 잘림(#162 조사 중 발견, 이번엔 범위 밖으로 둠).
  - `eval/rules.ts`와 `sample-guide/README.md`의 규칙 레지스트리를 메타데이터
    수준에서 단일화하는 것(#143 논의) — sample-guide가 실제로 자주 바뀌기
    시작하기 전까진 투자 가치 낮다고 판단, 지금은 드리프트 감지 테스트(#143)로만
    방어 중.
- **알아두면 좋은 사소한 버그(안 고쳐짐)**: `app/layout.tsx`의 `viewport.colorScheme`/
  `themeColor`가 여전히 라이트/다크 둘 다 선언돼 있어서(#9에서 CSS만 라이트로
  고정함) 브라우저 UI 색상 힌트가 실제 화면과 안 맞을 수 있음.
- **커스텀 팀 가이드 업로드 검증 완료(#164) + 가이드 삭제 플로우 버그 2건 수정**:
  Sample DS 8개를 지우고(`npm run guides:seed`로 복구) 금융기업·글로벌
  SaaS·공공기관 세 페르소나 가이드를 차례로 업로드해 생성 결과가 실제로
  각 가이드의 구체적 규칙(색상·치수·어조·접근성 디테일)을 반영하는지
  확인 — 전부 반영됨. 테스트 중 발견한 UI 버그 2건(삭제 직후 목록 갱신
  지연, 삭제 확인 모달 닫기 버튼 위치 어긋남)도 같이 수정, 머지 완료.
  전후 스크린샷·상세 과정은 `docs/stage-history.md` STAGE 11 품질 점검
  참고.
- **#166 가이드 세트 이름 하드코딩 제거 + 이름 변경 기능 완료**: 헤더
  드롭다운·`/guides` 헤더·`/search` "청크 N개 참고" 문구 세 곳 모두
  하드코딩된 "Sample DS" 대신 `GET/PATCH /api/guides/set`로 실제
  `guide_sets.name`을 가져와 표시하도록 바꾸고, `/guides`에 인라인
  이름 변경(이름+연필 아이콘을 hover 배경 있는 버튼 하나로 묶음, 아이콘
  색은 `fg-brand`)을 추가. 이름이 기본값이 아니면 "예시 가이드" 설명
  문구도 뺌. 덤으로 Base UI Select의 `Value`가 children 렌더 함수
  없이는 아이템 라벨이 아니라 내부 value 문자열을 그대로 보여준다는 것도
  발견해 같이 고침(닫힌 드롭다운에 계속 "sample"만 보이던 문제). 삭제
  확인 모달 X 버튼도 제목과 4px 어긋나 있던 걸 더 정밀하게 재조정.
  PR #167 머지 완료.
- **#168 헤더 가이드 드롭다운 → 읽기 전용 표시 완료**: 가이드 세트가
  항상 1개뿐이라 고를 수 있는 다른 옵션이 없는데 드롭다운 모양(테두리+
  화살표+클릭하면 열리는 메뉴)을 하고 있어 "여러 개 중 선택 가능"처럼
  보이던 것(사용자가 직접 지적)을 고침. `app-shell.tsx`의 `Select` 계열
  컴포넌트를 걷어내고 정적 텍스트 배지("가이드: {이름}")로 교체 — 클릭해도
  아무 반응 없음. 이름 변경은 그대로 `/guides` 페이지 인라인 편집으로만
  가능. 진짜 여러 가이드 세트를 만들고 전환하는 기능(세트 생성·삭제·전환
  UI, DB 다대다 구조)은 그 자체로 큰 작업이라 필요해지기 전까진 범위 밖으로
  둠. PR #169 머지 완료.

- **STAGE 9 eval 재검증 완료**: STAGE 10~11 변경이 RAG·생성 경로에 영향
  없었는지 top-k=3(현재 설정)로 튜닝 20개·holdout 5개 재측정 — 2026-12-24
  측정치와 ±2%p 이내로 그대로 유지(`eval/results/README.md` "재검증" 섹션).
  재검증 전 Sample DS가 `LLM_PROVIDER` 지정 없이 `guides:seed`를 돌려서
  가짜 임베딩으로 복구돼 있던 것도 발견해 고침 — **`npm run guides:seed`는
  항상 `LLM_PROVIDER=gemini`를 명시해야 함**(안 하면 조용히 mock 임베딩).
- **#170 가이드 삭제 아이콘 색상**, **#172 랜딩 페이지 제품 미리보기를
  실제 스크린샷으로 교체** 완료: "제품 미리보기"의 손으로 짠 HTML 목업
  (모바일에서 잘리던 고정폭 `min-w-[920px]` 포함, #162 후속 과제)을 실제
  생성 결과 스크린샷으로, "이렇게 동작해요" 4단계에도 각 동작이 보이는
  근접 크롭 스크린샷을 추가(`public/landing/`, plain `<img>` — 나중에
  같은 파일명으로 덮어쓰면 교체됨). **스크린샷은 꼭 프로덕션 빌드
  (`npm run build && npm start`)로 찍을 것** — dev 모드로 찍으면 화면
  좌하단에 Next.js 개발자 도구 배지가 그대로 찍힘(실제로 한 번 이렇게
  찍었다가 사용자가 지적해서 다시 찍음). PR #171·#173 머지 완료.
- **"낯선 사람 신뢰성 점검" 완료**: 사전 지식 없는 방문자가 처음 봤을 때
  신뢰가 가는지 점검. 커밋 히스토리는 점검 결과 매우 깨끗함(136개 중 133개가
  `종류: 설명 (#이슈)` 컨벤션 일관 준수, "wip" 류 메시지 없음, 시크릿 유출
  이력 없음, `.gitignore` 정상) — 추가 조치 불필요. **README.md는 저장소에
  아예 없음** — 이건 작성량이 커서 STAGE 11(포트폴리오화)에서 진행하기로
  하고 이번 범위에서는 제외. 점검 중 발견한 사소한 것들은 바로 고침:
  - **#174 완료**: `package.json`의 `name`이 v0 임포트 기본값 "my-project"로,
    `packageManager`도 실제 안 쓰는 `pnpm@12.3.4`로 남아있던 것 — 각각
    "guideui"로 수정·필드 제거.
  - GitHub 저장소 설명이 자동 생성된 일반적인 문구("AI-powered developer
    guide UI")였던 것을 실제 핵심 가치를 설명하는 문구로 교체(PR 없이
    바로 반영되는 설정이라 `gh repo edit`으로 직접 처리).
- **#176 테스트 커버리지 전수 확인 완료**(원래 우선순위 목록의 마지막 항목):
  `@vitest/coverage-v8`를 처음 설치해 전체 측정 — 88.47%→91.67%(statements),
  81.84%→84.85%(branch)로 개선. 비어 있던 핵심 로직 위주로 보강:
  - `lib/rag/search.ts`(RAG 검색 핵심 함수) 0%→100%
  - `lib/llm.ts`의 `getGenerationModel()` 0%→대부분 — **과거 실제로
    doStream 누락 버그가 났던 함수인데 지금까지 테스트가 없었음**
    (`getEmbeddingModel()`만 테스트돼 있었음, 비대칭을 뒤늦게 발견)
  - `app/api/guides/route.ts`(36%→93%)·`[id]/route.ts`(47%→90%) — #72
    때 "내부 에러 미노출" 케이스만 테스트해뒀던 걸 정상 동작(목록 조회·
    삭제+스토리지 정리)까지 확장
  - `workspace-store.ts`의 a11y 결과/에러 상호 배타 불변식 테스트 추가
  - `npm run test:coverage` 스크립트 추가. 나머지 중간 수준 커버리지
    라우트(`guides/[id]/chunks`·`guides/search`·`guides/set`, 70~85%)는
    심각한 공백이 아니라고 판단해 이번 범위에서 의도적으로 제외 — 전체
    100%가 목표가 아니라 "위험한 공백 메우기"가 목표였음. PR #177 머지 완료.

STAGE 10은 완료, 그 전 품질 점검 단계(#162~#176)도 모두 마무리.

**STAGE 11(포트폴리오화) 진행 중** — 마일스톤 이슈 #73(README)·#74(데모 영상)·
#75(트러블슈팅, 완료)·#76(PPT·자소서), 실행 순서는 의존성 고려해 재배치함
(README는 트러블슈팅 글·데모 영상을 끼워 넣는 구조라 뒤로 미룸):
1. **GitHub 저장소 정리 완료**: `.env.example`은 이미 `lib/env.ts`와 1:1로
   일치해서 손댈 것 없었음. STAGE 10 마일스톤(7/7 완료) 닫음, 이미 결론
   난 채 방치돼 있던 이슈 #160(React #412)에 결론 요약 댓글 달고 닫음
   (#174도 이 점검 중 발견해 완료).
2. **#75 트러블슈팅 글 4편 작성 완료**(`docs/troubleshooting/`): 원래 계획된
   3개 주제(스트림 파서·iframe 통신·청킹 튜닝) 대신 "내 판단·선택이
   핵심이었는가"를 기준으로 재선정 — RAG top-k 튜닝, 접근성 검사 파이프라인
   (iframe 신뢰 경계), React #412 조사 범위 결정(AI 결론에 제동 건 것),
   모바일 패널 레이아웃(CSS vs JS 조건부 렌더링). 스트림 파서는 구현
   위주라 "판단" 드러나는 지점이 적어서 제외.
3. **#74 데모 영상 건너뛰기로 결정**(이슈 closed, not planned) — README를
   정적 스크린샷 위주로 구성하는 쪽으로 대체.
4. **다음**: #73 README → #76 PPT·자소서 순.
