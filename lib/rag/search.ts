import { embed } from 'ai'
import type { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { GUIDE_QUERY_EMBEDDING_PROVIDER_OPTIONS, getEmbeddingModel } from '@/lib/llm'

export type GuideSearchResult = {
  id: number
  documentId: string
  documentTitle: string
  headingPath: string
  content: string
  similarity: number
}

// #51에서 실제 Supabase + Gemini로 관련 질의 5개·무관 질의 5개를 match_threshold=0으로
// 측정한 결과(원시 유사도): 관련 질의는 전부 0.666~0.808, 무관 질의는 전부 0.504~0.596으로
// 겹치는 구간 없이 깔끔하게 갈렸다. 이 두 값을 그대로 쓰지 않고 용도별로 다르게 잡는 이유는
// "틀렸을 때 손해가 어느 쪽이 더 큰가"가 반대이기 때문:
// - 생성(코드 주입, /api/chat): 관련 가이드를 놓치면(false negative) RAG 효과 자체가
//   사라져서 손해가 크고, 약하게 관련된 가이드를 하나 더 주입해도(false positive) 프롬프트가
//   "관련 있을 때만 인용하라"고 지시해서 손해가 작다 → 느슨하게(recall 우선).
// - 검색(직접 답변, /api/guides/search): 무관한 내용으로 그럴듯하게 답변하면(false positive)
//   사용자에게 틀린 정보를 자신 있게 주는 꼴이라 손해가 크고, "결과 없음"이 뜨는 건(false
//   negative) 다시 검색하면 그만이라 손해가 작다 → 엄격하게(precision 우선).
export const GUIDELINE_INJECTION_MATCH_THRESHOLD = 0.5
export const GUIDE_SEARCH_MATCH_THRESHOLD = 0.65

// #66 개선 1사이클: 베이스라인 실측(eval/results/)에서 가이드 주입(on) 모드의 TTFT가
// off 대비 7배 이상 느려지는 것을 발견 — 청크 5개를 통째로 시스템 프롬프트에 넣다
// 보니 입력 토큰이 커진 탓(841→2,279 토큰). top-k를 줄여서 지연시간 대비 준수율이
// 얼마나 유지되는지 측정하기 위해 5 → 3으로 낮춤.
export const GUIDELINE_INJECTION_MATCH_COUNT = 3

// match_guide_chunks(supabase/migrations/20261110084132_match_guide_chunks.sql)를 호출해
// 질의와 가장 유사한 청크를 찾는다. service-role 클라이언트로만 호출(guide_chunks는 RLS로
// anon/authenticated 접근이 막혀있음, #39 참고) — 호출부가 guideSetId를 넘겨야 하고
// (데모 세트는 lib/rag/demo-guide-set.ts의 findDemoGuideSetId로 구한다).
export async function searchGuideChunks(
  supabase: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  guideSetId: string,
  query: string,
  matchCount = 5,
  matchThreshold?: number,
): Promise<GuideSearchResult[]> {
  const { embedding } = await embed({
    model: getEmbeddingModel(),
    value: query,
    providerOptions: GUIDE_QUERY_EMBEDDING_PROVIDER_OPTIONS,
  })

  const { data, error } = await supabase.rpc('match_guide_chunks', {
    query_embedding: embedding,
    filter_guide_set_id: guideSetId,
    match_count: matchCount,
    ...(matchThreshold !== undefined ? { match_threshold: matchThreshold } : {}),
  })
  if (error) throw error

  type MatchGuideChunksRow = {
    id: number
    document_id: string
    document_title: string
    heading_path: string
    content: string
    similarity: number
  }

  return ((data ?? []) as MatchGuideChunksRow[]).map((row) => ({
    id: row.id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    headingPath: row.heading_path,
    content: row.content,
    similarity: row.similarity,
  }))
}
