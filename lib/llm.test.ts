import { afterEach, describe, expect, it, vi } from 'vitest'
import { embed, generateText, streamText } from 'ai'

describe('getEmbeddingModel', () => {
  afterEach(() => {
    vi.resetModules()
    vi.doUnmock('@/lib/env')
  })

  it('mock일 때 768차원 벡터를 반환한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'mock' } }))
    const { getEmbeddingModel } = await import('./llm')

    const { embedding } = await embed({ model: getEmbeddingModel(), value: '버튼 규칙' })

    expect(embedding).toHaveLength(768)
  })

  it('mock일 때 같은 텍스트는 같은 벡터를 반환한다(결정적)', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'mock' } }))
    const { getEmbeddingModel } = await import('./llm')
    const model = getEmbeddingModel()

    const first = await embed({ model, value: '버튼 규칙' })
    const second = await embed({ model, value: '버튼 규칙' })

    expect(first.embedding).toEqual(second.embedding)
  })

  it('mock일 때 다른 텍스트는 다른 벡터를 반환한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'mock' } }))
    const { getEmbeddingModel } = await import('./llm')
    const model = getEmbeddingModel()

    const a = await embed({ model, value: '버튼 규칙' })
    const b = await embed({ model, value: '카드 규칙' })

    expect(a.embedding).not.toEqual(b.embedding)
  })

  it('mock/gemini가 아닌 provider는 throw한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'anthropic' } }))
    const { getEmbeddingModel } = await import('./llm')

    expect(() => getEmbeddingModel()).toThrow('아직 구현되지 않았어요')
  })
})

// mock 경로는 doGenerate·doStream을 각각 별도로 구현하고 있어서, 하나만 테스트하면
// 다른 쪽이 깨진 걸 놓친다 — 실제로 Vercel 프리뷰에서 doStream 누락을 늦게 발견한 적이
// 있어서(STAGE 2), 둘 다 명시적으로 검증한다.
describe('getGenerationModel', () => {
  afterEach(() => {
    vi.resetModules()
    vi.doUnmock('@/lib/env')
  })

  it('mock일 때 generateText(doGenerate)가 고정 응답을 반환한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'mock' } }))
    const { getGenerationModel } = await import('./llm')

    const { text } = await generateText({ model: getGenerationModel(), prompt: '버튼 만들어줘' })

    expect(text).toContain('GeneratedComponent')
  })

  it('mock일 때 streamText(doStream)도 같은 응답을 스트리밍한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'mock' } }))
    const { getGenerationModel } = await import('./llm')

    const result = streamText({ model: getGenerationModel(), prompt: '버튼 만들어줘' })
    let text = ''
    for await (const delta of result.textStream) text += delta

    expect(text).toContain('GeneratedComponent')
  })

  it('mock/gemini가 아닌 provider는 throw한다', async () => {
    vi.doMock('@/lib/env', () => ({ env: { LLM_PROVIDER: 'anthropic' } }))
    const { getGenerationModel } = await import('./llm')

    expect(() => getGenerationModel()).toThrow('아직 구현되지 않았어요')
  })
})
