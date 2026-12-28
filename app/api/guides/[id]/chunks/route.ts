import { NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { extractRuleIds } from '@/lib/rag/rule-ids'

export async function GET(_req: Request, ctx: RouteContext<'/api/guides/[id]/chunks'>) {
  const { id } = await ctx.params

  const supabase = createSupabaseAdminClient()
  if (!supabase) {
    return NextResponse.json({ error: '가이드 저장소가 설정돼 있지 않아요.' }, { status: 500 })
  }

  try {
    const { data: chunks, error } = await supabase
      .from('guide_chunks')
      .select('id, heading_path, content, token_count')
      .eq('document_id', id)
      .order('id', { ascending: true })
    if (error) throw error

    const result = chunks.map((chunk) => ({
      id: chunk.id,
      path: chunk.heading_path || '본문',
      content: chunk.content,
      tokenCount: chunk.token_count,
      rules: extractRuleIds(chunk.content as string),
    }))

    return NextResponse.json(result)
  } catch (error) {
    console.error('GET /api/guides/[id]/chunks 처리 실패:', error)
    Sentry.captureException(error)
    return NextResponse.json({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}
