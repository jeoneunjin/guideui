-- #51: 실측(관련 질의 0.666~0.808, 무관 질의 0.504~0.596, 겹침 없음)을 근거로 기본값을
-- 0.3(사실상 거의 아무것도 못 거름)에서 "생성 주입용(느슨한)" 값으로 교체한다. 애플리케이션
-- 코드는 이제 용도별로 다른 값(lib/rag/search.ts의 GUIDELINE_INJECTION_MATCH_THRESHOLD /
-- GUIDE_SEARCH_MATCH_THRESHOLD)을 명시적으로 넘기므로 이 기본값은 향후 직접 호출(관리
-- 스크립트 등 threshold를 안 넘기는 경우)을 위한 안전망일 뿐이다.
create or replace function match_guide_chunks(
  query_embedding vector(768),
  filter_guide_set_id uuid,
  match_count int default 5,
  match_threshold float default 0.5
)
returns table (
  id bigint,
  document_id uuid,
  document_title text,
  heading_path text,
  content text,
  similarity float
)
language sql stable
as $$
  select
    gc.id,
    gc.document_id,
    gd.title as document_title,
    gc.heading_path,
    gc.content,
    1 - (gc.embedding <=> query_embedding) as similarity
  from guide_chunks gc
  join guide_documents gd on gd.id = gc.document_id
  where gd.guide_set_id = filter_guide_set_id
    and gd.status = 'ready'
    and 1 - (gc.embedding <=> query_embedding) > match_threshold
  order by gc.embedding <=> query_embedding
  limit match_count;
$$;
