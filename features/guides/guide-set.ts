export type GuideSet = { id: string; name: string }

// 실제 데이터를 못 가져올 때(로딩 중·mock 상태·e2e처럼 Supabase가 꺼진 환경) 보여줄
// 기본값 — guide_sets 테이블에 처음 만들어질 때 저장되는 이름과 같다.
export const DEFAULT_GUIDE_SET_NAME = 'Sample DS'

export async function getGuideSet(): Promise<GuideSet> {
  const res = await fetch('/api/guides/set')
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? '가이드 세트 정보를 불러오지 못했어요.')
  return body as GuideSet
}

export async function renameGuideSet(name: string): Promise<GuideSet> {
  const res = await fetch('/api/guides/set', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? '이름을 바꾸지 못했어요.')
  return body as GuideSet
}
