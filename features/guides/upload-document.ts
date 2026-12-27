import { REQUEST_TIMEOUT_MS } from '@/lib/request-timeout'

export type UploadedGuideDocument = {
  id: string
  name: string
  status: 'processing'
  modified: string
}

export async function uploadGuideDocument({
  file,
  replaceDocumentId,
}: {
  file: File
  replaceDocumentId?: string
}): Promise<UploadedGuideDocument> {
  const formData = new FormData()
  formData.append('file', file)
  if (replaceDocumentId) formData.append('documentId', replaceDocumentId)

  const controller = new AbortController()
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  let res: Response
  try {
    res = await fetch('/api/guides/upload', { method: 'POST', body: formData, signal: controller.signal })
  } catch (error) {
    if (timedOut) throw new Error('업로드가 너무 오래 걸려요. 다시 시도해 주세요.')
    throw error
  } finally {
    clearTimeout(timeoutId)
  }

  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? '가이드 문서를 올리지 못했어요.')

  return body as UploadedGuideDocument
}
