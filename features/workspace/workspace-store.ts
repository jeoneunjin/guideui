import { create } from 'zustand'
import { code as defaultCode } from '@/mocks/workspace'
import { nextWorkspaceStatus, type WorkspaceEvent, type WorkspaceStatus } from './workspace-status'
import type { RestoredSession } from './restore-session'
import type { GuidelineSource } from '@/lib/rag/guideline-sources'
import type { A11yCheckResult } from './a11y-message'

export type { WorkspaceStatus }

export type ChatMessage = { role: 'user' | 'assistant'; content: string; sources?: GuidelineSource[] }

interface WorkspaceState {
  status: WorkspaceStatus
  dispatch: (event: WorkspaceEvent) => void
  editorCode: string
  previewCode: string
  setCode: (code: string) => void
  setEditorCode: (code: string) => void
  messages: ChatMessage[]
  addMessage: (message: ChatMessage) => void
  requestError: string | null
  setRequestError: (error: string | null) => void
  sessionId: string | null
  setSessionId: (id: string) => void
  latestVersion: number
  incrementVersion: () => number
  hydrateSession: (session: RestoredSession | null) => void
  reset: () => void
  a11yViolations: A11yCheckResult[] | null
  a11yIncomplete: A11yCheckResult[] | null
  a11yError: string | null
  setA11yResult: (violations: A11yCheckResult[], incomplete: A11yCheckResult[]) => void
  setA11yError: (message: string) => void
  resetA11yResult: () => void
  lineJumpRequest: { line: number } | null
  requestLineJump: (line: number) => void
  pendingPrompt: string | null
  setPendingPrompt: (prompt: string | null) => void
}

const INITIAL_CODE = defaultCode.join('\n')

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  status: 'idle',
  dispatch: (event) => set((s) => ({ status: nextWorkspaceStatus(s.status, event) })),
  editorCode: INITIAL_CODE,
  previewCode: INITIAL_CODE,
  setCode: (code) => set({ editorCode: code, previewCode: code }),
  setEditorCode: (code) => set({ editorCode: code }),
  messages: [],
  addMessage: (message) => set((s) => ({ messages: [...s.messages, message] })),
  requestError: null,
  setRequestError: (error) => set({ requestError: error }),
  sessionId: null,
  setSessionId: (id) => set({ sessionId: id }),
  latestVersion: 0,
  incrementVersion: () => {
    const next = get().latestVersion + 1
    set({ latestVersion: next })
    return next
  },
  hydrateSession: (session) => {
    if (!session) return
    set({
      sessionId: session.sessionId,
      messages: session.messages,
      editorCode: session.code ?? INITIAL_CODE,
      previewCode: session.code ?? INITIAL_CODE,
      latestVersion: session.latestVersion,
    })
  },
  reset: () =>
    set({
      status: 'idle',
      editorCode: INITIAL_CODE,
      previewCode: INITIAL_CODE,
      messages: [],
      requestError: null,
      sessionId: null,
      latestVersion: 0,
      a11yViolations: null,
      a11yIncomplete: null,
      a11yError: null,
      lineJumpRequest: null,
    }),
  a11yViolations: null,
  a11yIncomplete: null,
  a11yError: null,
  setA11yResult: (violations, incomplete) =>
    set({ a11yViolations: violations, a11yIncomplete: incomplete, a11yError: null }),
  setA11yError: (message) => set({ a11yViolations: null, a11yIncomplete: null, a11yError: message }),
  resetA11yResult: () => set({ a11yViolations: null, a11yIncomplete: null, a11yError: null }),
  lineJumpRequest: null,
  // 매번 새 객체를 넣어서, 같은 줄을 연달아 클릭해도 구독하는 쪽의 effect가 다시 돈다.
  requestLineJump: (line) => set({ lineJumpRequest: { line } }),
  pendingPrompt: null,
  setPendingPrompt: (prompt) => set({ pendingPrompt: prompt }),
}))
