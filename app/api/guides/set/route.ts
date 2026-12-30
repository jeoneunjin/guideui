import { NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getOrCreateDemoGuideSetId } from '@/lib/rag/demo-guide-set'
import { guideSetNameSchema } from '@/lib/schemas/guide-set'

export async function GET() {
  const supabase = createSupabaseAdminClient()
  if (!supabase) {
    return NextResponse.json({ error: '가이드 저장소가 설정돼 있지 않아요.' }, { status: 500 })
  }

  try {
    const guideSetId = await getOrCreateDemoGuideSetId(supabase)
    if (!guideSetId) {
      return NextResponse.json({ error: '가이드 저장소가 설정돼 있지 않아요.' }, { status: 500 })
    }

    const { data, error } = await supabase.from('guide_sets').select('id, name').eq('id', guideSetId).single()
    if (error) throw error

    return NextResponse.json({ id: data.id, name: data.name })
  } catch (error) {
    console.error('GET /api/guides/set 처리 실패:', error)
    Sentry.captureException(error)
    return NextResponse.json({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '요청 본문이 올바른 JSON이 아니에요.' }, { status: 400 })
  }

  const parsed = guideSetNameSchema.safeParse((body as { name?: unknown } | null)?.name)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? '이름이 올바르지 않아요.' }, { status: 400 })
  }

  const supabase = createSupabaseAdminClient()
  if (!supabase) {
    return NextResponse.json({ error: '가이드 저장소가 설정돼 있지 않아요.' }, { status: 500 })
  }

  try {
    const guideSetId = await getOrCreateDemoGuideSetId(supabase)
    if (!guideSetId) {
      return NextResponse.json({ error: '가이드 저장소가 설정돼 있지 않아요.' }, { status: 500 })
    }

    const { error } = await supabase.from('guide_sets').update({ name: parsed.data }).eq('id', guideSetId)
    if (error) throw error

    return NextResponse.json({ id: guideSetId, name: parsed.data })
  } catch (error) {
    console.error('PATCH /api/guides/set 처리 실패:', error)
    Sentry.captureException(error)
    return NextResponse.json({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' }, { status: 500 })
  }
}
