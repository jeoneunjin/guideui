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
- `docs/stage-history.md` — STAGE 0~9 이슈별 상세 설계 이유·발견한 버그·검증 과정(필요할 때만 읽는 참고 자료)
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
- **#67 호출 제한·비용 통제 완료**(IP 해시 일일 한도 + (IP,세션) 보조 한도,
  입력 토큰 상한, 동일 요청 캐시 — `lib/rate-limit.ts`). 의도적으로 분산 IP
  봇/VPN 로테이션은 안 막음(스코프 밖, 위협 모델은 그 파일 주석과
  `docs/stage-history.md` STAGE 10 참고).
- **Vercel에 API 키 등록 완료(2026-12-27)**: `GOOGLE_GENERATIVE_AI_API_KEY`,
  `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_*`,
  **`LLM_PROVIDER=gemini`**(이것도 같이 등록해야 함 — 안 하면 다른 키가 다 있어도
  기본값 `mock`으로 동작함, 처음 등록할 때 빠뜨렸다가 재등록함) 전부 Production+Preview에
  등록됨. 실제 `guideui.vercel.app`에서 Gemini 응답·Supabase 사용량 기록 둘 다
  직접 호출해서 확인 완료(테스트로 남긴 `usage_logs` 더미 행은 삭제함). 이제
  **Vercel 프리뷰/프로덕션도 실제 Supabase·Gemini로 동작하니, 기존처럼 "프리뷰는
  스모크 테스트만, 실동작은 로컬"로 나눠서 볼 필요 없이 프리뷰에서도 실동작 확인
  가능**.
- **#149 배포 환경 레이턴시 재측정 완료**: `eval/measure-deployed-latency.ts`(신규,
  `EVAL_BASE_URL`로 로컬/배포 전환)로 holdout 5개 기준 실측 — 로컬 ttft
  2,104ms/total 2,479ms, 배포 ttft 5,593ms/total 7,240ms(약 2.7배, 콜드
  스타트+네트워크 경로 추정, 여전히 10초 안쪽이라 데모 용도로 허용 범위).
  준수율·접근성 숫자는 코드가 안 바뀌어서 로컬 측정 그대로 최종 수치로 사용.
  상세는 `docs/stage-history.md` STAGE 10 참고.
- **후속 과제로 남은 것(우선순위 낮음, 별도 이슈로 만들 것)**:
  - 모바일 뷰포트 접근성 검사, 삭제 확인 모달류 접근성 검사(#15에서 범위 밖으로 뺌).
  - `eval/rules.ts`와 `sample-guide/README.md`의 규칙 레지스트리를 메타데이터
    수준에서 단일화하는 것(#143 논의) — sample-guide가 실제로 자주 바뀌기
    시작하기 전까진 투자 가치 낮다고 판단, 지금은 드리프트 감지 테스트(#143)로만
    방어 중.
- **알아두면 좋은 사소한 버그(안 고쳐짐)**: `app/layout.tsx`의 `viewport.colorScheme`/
  `themeColor`가 여전히 라이트/다크 둘 다 선언돼 있어서(#9에서 CSS만 라이트로
  고정함) 브라우저 UI 색상 힌트가 실제 화면과 안 맞을 수 있음.

다음 단계: STAGE 10(안정화·배포) — 키 등록부터.
