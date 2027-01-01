import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { DELETE } from './route'

vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))

const mockCreateSupabaseAdminClient = vi.mocked(createSupabaseAdminClient)

function ctx(id: string) {
  return { params: Promise.resolve({ id }) }
}

function supabaseStub({
  doc,
  deleteError,
  removeError,
}: {
  doc: { storage_path: string } | null
  deleteError?: Error
  removeError?: Error
}) {
  const maybeSingle = vi.fn(() => Promise.resolve({ data: doc, error: null }))
  const selectEq = vi.fn(() => ({ maybeSingle }))
  const select = vi.fn(() => ({ eq: selectEq }))

  const deleteEq = vi.fn(() => Promise.resolve({ error: deleteError ?? null }))
  const del = vi.fn(() => ({ eq: deleteEq }))

  const from = vi.fn(() => ({ select, delete: del }))

  const remove = vi.fn(() => Promise.resolve({ error: removeError ?? null }))
  const storageFrom = vi.fn(() => ({ remove }))

  return { stub: { from, storage: { from: storageFrom } } as never, remove, deleteEq }
}

describe('DELETE /api/guides/[id]', () => {
  beforeEach(() => {
    mockCreateSupabaseAdminClient.mockReset()
  })

  it('문서를 찾을 수 없으면 404를 반환한다', async () => {
    const { stub } = supabaseStub({ doc: null })
    mockCreateSupabaseAdminClient.mockReturnValue(stub)

    const res = await DELETE(new Request('http://localhost/api/guides/doc-1', { method: 'DELETE' }), ctx('doc-1') as never)

    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: '삭제할 문서를 찾을 수 없어요.' })
  })

  it('문서 행을 지우고 스토리지 객체도 같이 지운 뒤 id를 반환한다', async () => {
    const { stub, remove, deleteEq } = supabaseStub({ doc: { storage_path: 'guide-set-1/doc-1.md' } })
    mockCreateSupabaseAdminClient.mockReturnValue(stub)

    const res = await DELETE(new Request('http://localhost/api/guides/doc-1', { method: 'DELETE' }), ctx('doc-1') as never)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'doc-1' })
    expect(deleteEq).toHaveBeenCalledWith('id', 'doc-1')
    expect(remove).toHaveBeenCalledWith(['guide-set-1/doc-1.md'])
  })

  it('스토리지 삭제가 실패해도(이미 지워졌거나 등) 요청 자체는 성공으로 끝난다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { stub } = supabaseStub({ doc: { storage_path: 'guide-set-1/doc-1.md' }, removeError: new Error('not found') })
    mockCreateSupabaseAdminClient.mockReturnValue(stub)

    const res = await DELETE(new Request('http://localhost/api/guides/doc-1', { method: 'DELETE' }), ctx('doc-1') as never)

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'doc-1' })
    expect(consoleErrorSpy).toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })

  it('예상 못 한 예외가 터지면 내부 메시지 대신 고정 문구로 500을 반환한다', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: new Error('connection timed out') }))
    const eq = vi.fn(() => ({ maybeSingle }))
    const select = vi.fn(() => ({ eq }))
    const from = vi.fn(() => ({ select }))
    mockCreateSupabaseAdminClient.mockReturnValue({ from } as never)

    const res = await DELETE(new Request('http://localhost/api/guides/doc-1', { method: 'DELETE' }), ctx('doc-1') as never)

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' })
    expect(consoleErrorSpy).toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })
})
