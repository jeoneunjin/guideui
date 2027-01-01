# GuideUI

디자인 가이드를 RAG로 검색해 요청한 UI를 생성하고, 접근성 위반을 자동으로
찾아 고쳐주는 AI 어시스턴트입니다. 프론트엔드 포트폴리오 프로젝트입니다.

**배포 링크**: https://guideui.vercel.app/

> Supabase 무료 티어 특성상 일정 기간 접속이 없으면 프로젝트가 자동으로
> 일시정지됩니다. 오랜만에 접속할 경우 가이드 검색·업로드·세션 저장 등
> 데이터베이스 연동 기능이 일시적으로 동작하지 않을 수 있으며, 이 경우
> 프로젝트 재개 후 다시 시도해 주세요.

## 목차

- [문제](#문제)
- [이렇게 동작해요](#이렇게-동작해요)
- [핵심 기능](#핵심-기능)
- [아키텍처](#아키텍처)
- [기술 결정 이유](#기술-결정-이유)
- [측정 결과](#측정-결과)
- [트러블슈팅](#트러블슈팅)
- [회고와 다음 개선 방향](#회고와-다음-개선-방향)
- [시작하기](#시작하기)

## 문제

팀 디자인 가이드 문서는 보통 Notion이나 PDF로 따로 존재합니다. 실제로 코드를
짤 때는 거의 펼쳐보지 않습니다. 그 결과 이런 일이 반복됩니다.

- 버튼 색상·간격·네이밍 같은 규칙이 화면마다 조금씩 달라집니다.
- 접근성은 배포 직전에야, 혹은 문제가 된 뒤에야 부랴부랴 확인합니다.

GuideUI는 **"요청 → 가이드 검색 → 생성 → 접근성 검사 → 자동 수정"**을 한
흐름으로 묶어서, 가이드를 안 펼쳐봐도 가이드를 따른 코드가 나오게 하는 것을
목표로 합니다.

## 이렇게 동작해요

![GuideUI 워크스페이스에서 가이드 규칙을 반영해 로그인 폼을 생성한 실제 화면](public/landing/hero-workspace.png)

| 01. 설명하기 | 02. 가이드 찾기 |
|---|---|
| ![요청 입력란에 "로그인 폼 만들어줘"라고 적는 모습](public/landing/step-01-describe.png) | ![생성 답변에 참고한 가이드 [G1][G2][G3] 출처가 표시된 모습](public/landing/step-02-guideline.png) |

| 03. 생성하기 | 04. 검사하고 고치기 |
|---|---|
| ![가이드 규칙을 반영해 생성된 React 코드](public/landing/step-03-generate.png) | ![접근성 검사에서 위반을 찾아 수정하기 버튼으로 고치는 모습](public/landing/step-04-fix.png) |

워크스페이스 말고도 두 화면이 더 있습니다.

**가이드 관리(`/guides`)** — 팀 가이드 문서(Markdown)를 업로드하면 헤딩
기준으로 청크로 나눠 저장하고, 문서별로 청크·규칙 개수와 처리 상태를
보여줍니다. 가이드 세트 이름도 여기서 직접 바꿀 수 있습니다.

![가이드 관리 화면 — 업로드된 문서 목록과 처리 상태](docs/design/04-guides.png)

**가이드 검색(`/search`)** — 워크스페이스에서 코드를 생성하지 않고도,
"주 버튼 색상은 어떻게 해야 하나요?" 같은 질문을 던지면 관련 가이드
청크를 찾아 답변과 함께 출처·유사도를 보여줍니다.

![가이드 검색 화면 — 질문에 대한 답변과 관련 가이드 청크·유사도](docs/design/03-search.png)

## 핵심 기능

- **가이드 기반 생성** — 업로드한 디자인 가이드 문서를 pgvector로 검색해
  관련 규칙만 골라 시스템 프롬프트에 주입하고, 어떤 규칙을 참고했는지
  `[G1]` 형태로 출처를 남깁니다. (`lib/rag/search.ts`, `lib/generate-prompt.ts`)
- **대화로 다듬기** — "에러 상태도 추가해 줘"처럼 이어서 요청하면 현재
  코드를 기준으로 수정하고, 버전별로 비교할 수 있습니다. 응답은 토큰
  단위로 스트리밍되고, 마크다운 펜스 경계를 안전하게 잘라내는 파서가
  텍스트 설명과 코드 블록을 실시간으로 분리합니다. (`lib/code/extract-partial-code.ts`,
  `features/workspace/version-list.ts`)
- **접근성 자동 검사·수정** — 생성된 코드를 실제 브라우저(Sandpack iframe)에
  렌더링한 뒤 axe-core로 WCAG 위반을 검사하고, 위반이 있으면 AI가 고친 뒤
  재검사해서 전후 점수를 비교합니다. (`features/workspace/a11y-score.ts`,
  `app/api/fix/route.ts`)

## 아키텍처

```mermaid
flowchart TD
    User[사용자] -->|"로그인 폼 만들어줘"| Chat["/api/chat"]
    Chat -->|질의 임베딩| RAG["가이드 검색\n(Supabase + pgvector)"]
    RAG -->|관련 청크 N개| Chat
    Chat -->|"시스템 프롬프트 + 청크"| Gemini["Gemini (스트리밍)"]
    Gemini -->|텍스트 + 코드 스트림| Editor["에디터 / 채팅 패널"]
    Editor -->|생성된 코드| Sandpack["Sandpack\n(cross-origin iframe)"]
    Sandpack -->|axe-core 실행| Axe["접근성 검사"]
    Axe -->|postMessage| Store["workspace-store"]
    Store -->|위반 있음| Fix["/api/fix"]
    Fix -->|수정된 코드| Sandpack
```

코드 생성과 접근성 검사는 서로 다른 신뢰 경계에서 돈다는 점이 이 아키텍처의
핵심입니다 — `GeneratedComponent`는 LLM이 만든, 같은 iframe 안에서 임의 JS를
실행할 수 있는 코드라서, 그 안에서 돌아가는 axe-core 결과를 부모 페이지가
받을 때 구조까지 검증합니다(자세한 내용은 [트러블슈팅 02](docs/troubleshooting/02-a11y-sandbox-iframe.md)).

## 기술 결정 이유

**왜 Sandpack인가** — LLM이 만든 임의의 React 코드를 서버에 별도 샌드박스를
두지 않고 브라우저에서 바로 실행·렌더해야 했습니다. Sandpack은 번들링과
실시간 미리보기를 브라우저 안에서 해결해 주고, 덤으로 cross-origin iframe
이라는 보안 경계도 따라옵니다(다른 샌드박스였다면 직접 만들어야 했을
부분).

**왜 pgvector인가** — 세션·가이드 문서·청크를 이미 Supabase(Postgres)에
저장하고 있어서, 별도 벡터 DB 서비스를 추가하는 대신 같은 데이터베이스
안에서 벡터 검색까지 끝내는 쪽을 택했습니다. 가이드 문서가 수십 개 수준인
이 프로젝트 규모에서는 운영 부담을 늘리지 않는 쪽이 더 합리적이라고
판단했습니다.

**왜 HTTP 스트리밍인가** — 생성에 수 초가 걸리는데, 완성된 응답을 통으로
기다리게 하기보다 토큰이 오는 대로 화면에 보여주는 쪽이 체감 지연을 크게
줄입니다. 대신 스트림 중간에서 마크다운 코드 펜스(` ``` `)가 끊길 수 있다는
문제가 생겨서, 버퍼에 일부러 몇 글자를 남겨두고 펜스가 완전히 도착했는지
확인한 뒤에만 내보내는 파서를 따로 만들었습니다.

## 측정 결과

튜닝 프롬프트 20개로 가이드 주입 off/on을 비교하고, top-k(주입하는 청크
개수)를 조정한 뒤 holdout 5개로 과적합 여부까지 확인했습니다.

| 측정 | 조건 | 준수율 |
|---|---|---|
| 튜닝 20개 | off | 68.4% |
| 튜닝 20개 | on, top-k=3 | 82.9% |
| **holdout 5개(최종)** | **on, top-k=3** | **79.5%** |

2027-01-01에 STAGE 10~11 변경 이후 같은 설정으로 재검증한 결과도 ±2%p
이내로 동일하게 유지됨을 확인했습니다. 측정 방법의 한계(컴포넌트 자동
사용 휴리스틱이 수치를 부풀릴 수 있다는 점 등)를 포함한 전체 리포트는
[`eval/results/README.md`](eval/results/README.md)에 있습니다.

## 트러블슈팅

기술적으로 흥미로운 것보다 실제로 어떤 판단을 했는지가 드러나는 글들만
추렸습니다.

- [RAG top-k 튜닝 — "느려졌다"는 측정값을 믿지 않기로 한 이유](docs/troubleshooting/01-rag-topk-tuning.md)
- [접근성 검사 파이프라인 — 신뢰할 수 없는 iframe에서 온 메시지를 검증하고, 다시 빠르게 맞추기](docs/troubleshooting/02-a11y-sandbox-iframe.md)
- ["프레임워크 버그인 것 같아요"에 두 번 제동을 건 이유](docs/troubleshooting/03-react-412-scope-decision.md)
- [CSS로 숨겼는데 왜 아직 거기 있지? — 모바일 패널 레이아웃](docs/troubleshooting/04-mobile-panel-layout.md)

## 회고와 다음 개선 방향

**잘된 것** — AI 코딩 도구(Claude Code)와 페어 프로그래밍하듯 작업하면서도,
결론을 그대로 받아들이지 않고 측정·재현·교차 검증으로 직접 확인하는 습관을
끝까지 유지했습니다. eval 파이프라인을 만들어 "가이드 주입이 실제로
효과가 있는가"를 숫자로 확인했고, STAGE 10~11 작업 이후에도 그 숫자가
여전히 유효한지 재검증했습니다. 테스트 커버리지도 "전체 100%"가 아니라
"과거에 실제로 버그가 났던 경로가 비어있는가"를 기준으로 점검해서, 진짜
위험한 공백(예: 과거 프로덕션 버그가 난 적 있는 `getGenerationModel()`의
누락된 테스트)을 찾아 메웠습니다.

**알려진 한계**
- 가이드 세트가 항상 1개뿐입니다(멀티 테넌시 없음) — 팀마다 다른 가이드를
  동시에 운영하려면 별도 설계가 필요합니다.
- 커스텀 도메인이 없습니다(Vercel 기본 도메인으로 배포).
- Next.js 16.3.8 + Turbopack 조합의 프레임워크 자체 버그로 추정되는 콘솔
  노이즈가 하나 있습니다(화면 영향 없음, [트러블슈팅 03](docs/troubleshooting/03-react-412-scope-decision.md)
  참고).

**다음에 한다면** — 여러 가이드 세트를 만들고 전환하는 기능, 실제 사용자
인증이 붙은 팀 단위 운영, 코드 생성 규칙 판정(`eval/rules.ts`)을 선언적
데이터로 어디까지 단순화할 수 있는지를 더 보고 싶습니다.

## 시작하기

```bash
git clone https://github.com/jeoneunjin/guideui.git
cd guideui
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`은 전부 선택 값입니다 — 아무것도 안 채워도 `LLM_PROVIDER=mock`
기본값으로 고정 응답을 내는 생성 흐름을 바로 체험할 수 있습니다.

| 변수 | 없으면 어떻게 되는가 |
|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | 실제 Gemini 대신 고정된 mock 응답 사용 |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | 사용량 로그 기록 생략 |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 익명 로그인·세션 저장 생략 |
| `NEXT_PUBLIC_SENTRY_DSN` | 에러 모니터링 비활성화 |

기술 스택: Next.js(App Router)·TypeScript·Tailwind·shadcn/ui·Zustand·
TanStack Query·Vercel AI SDK·Supabase(Postgres + pgvector)·Sandpack·
Monaco·axe-core·Vitest·Playwright.
