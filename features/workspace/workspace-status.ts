/**
 * 워크스페이스 생성 파이프라인의 진행 상태.
 * 가이드 검색 → 생성 → 접근성 검사 → 자동 수정 루프를 표현한다.
 *
 * v0 목업의 임시 상태 이름과 매핑:
 *   empty              → idle      (요청 전)
 *   streaming          → streaming (코드 생성 중)
 *   done, fixed        → done      (생성/수정 완료 — 접근성 점수 차이는 status가 아니라 별도 데이터로 표현)
 *   error              → error
 * 목업에는 없고 이번에 새로 추가된 상태:
 *   rendering — Sandpack이 생성된 코드를 렌더링하는 중 (STAGE 7에서 실제로 쓰기 시작함, 전환표 아직 없음)
 *   checking  — axe-core로 접근성 검사하는 중 (STAGE 7, 전환표 아직 없음 — preview.tsx는
 *               상태 머신이 아니라 a11y 데이터 null 여부로 직접 판단하기로 함, #54 참고)
 *   fixing    — AI가 위반 사항을 자동 수정하는 중 (STAGE 8, #57에서 전환표 연결)
 *   aborted   — 스트리밍 중 사용자가 중단함
 */
export type WorkspaceStatus =
  | 'idle'
  | 'streaming'
  | 'rendering'
  | 'checking'
  | 'fixing'
  | 'done'
  | 'error'
  | 'aborted'

export type WorkspaceEvent = 'start' | 'finish' | 'fail' | 'abort' | 'startFix' | 'finishFix' | 'failFix'

// 접근성 검사는 status와 무관하게 코드가 바뀔 때마다 자동으로 돈다(#54) — idle/error/
// aborted 상태에서도 a11yViolations가 채워져 있을 수 있어서(최초 idle 마운트 시 기본
// 코드 자동 검사, 생성 실패 후 이전 코드로 복원되며 재검사된 경우 등), startFix도 start와
// 똑같이 네 상태 전부에서 허용한다.
const TRANSITIONS: Partial<Record<WorkspaceStatus, Partial<Record<WorkspaceEvent, WorkspaceStatus>>>> = {
  idle: { start: 'streaming', startFix: 'fixing' },
  streaming: { finish: 'done', fail: 'error', abort: 'aborted' },
  done: { start: 'streaming', startFix: 'fixing' },
  error: { start: 'streaming', startFix: 'fixing' },
  aborted: { start: 'streaming', startFix: 'fixing' },
  fixing: { start: 'streaming', finishFix: 'done', failFix: 'error' },
}

export function nextWorkspaceStatus(current: WorkspaceStatus, event: WorkspaceEvent): WorkspaceStatus {
  return TRANSITIONS[current]?.[event] ?? current
}
