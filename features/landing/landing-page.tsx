'use client'

import Link from 'next/link'
import { ArrowRight, Search } from 'lucide-react'
import { capabilities, steps } from '@/mocks/landing'

export function LandingPage() {
  return (
    <div className="min-h-screen bg-surface text-fg-primary">
      <header className="h-14 border-b border-line bg-surface">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 md:px-6">
          <Link href="/" className="text-base font-bold text-fg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">GuideUI</Link>
          <nav aria-label="외부 및 체험 메뉴" className="flex items-center gap-4">
            <a href="https://github.com/" target="_blank" rel="noreferrer" className="text-sm text-fg-secondary hover:text-fg-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">GitHub</a>
            <Link href="/workspace?prompt=로그인%20폼%20만들어줘" className="flex h-9 items-center rounded-button border border-line-input px-3 text-sm font-medium text-fg-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">바로 체험하기</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-surface-subtle px-4 py-12 md:py-16">
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
            <h1 className="text-2xl font-bold tracking-tight text-fg-primary md:text-3xl">팀 가이드대로 UI를 만들고, 접근성까지 확인해요</h1>
            <p className="max-w-2xl text-pretty text-base leading-7 text-fg-secondary">원하는 화면을 설명하면 디자인 가이드를 참고해 React 컴포넌트를 만들고, 접근성 문제를 찾아 고쳐 드려요.</p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link href="/workspace?prompt=로그인%20폼%20만들어줘" className="flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-button bg-brand-600 px-4 text-sm font-medium text-fg-inverse hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2 sm:w-auto">바로 체험하기<ArrowRight aria-hidden="true" /></Link>
              <Link href="/search" className="flex h-11 w-full items-center justify-center rounded-button border border-line-input px-4 text-sm font-medium text-fg-primary hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2 sm:w-auto">가이드 살펴보기</Link>
            </div>
          </div>
        </section>

        <section className="px-4 pt-8 pb-section md:pt-section" aria-label="제품 미리보기">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <img src="/landing/hero-workspace.jpg" alt="GuideUI 워크스페이스에서 가이드 규칙을 반영해 로그인 폼을 생성한 실제 화면" className="w-full" />
          </div>
        </section>

        <section className="px-4 py-section"><div className="mx-auto max-w-5xl"><h2 className="mb-8 text-xl font-bold">이렇게 동작해요</h2><div className="grid gap-6 md:grid-cols-4">{steps.map(({ number, title, body, image, imageAlt }, index) => <div key={number} className={`flex flex-col gap-3 border-line pt-4 md:px-5 md:pt-0 ${index > 0 ? 'border-t md:border-l md:border-t-0' : ''}`}><span className="text-sm font-bold text-fg-muted">{number}</span><h3 className="text-base font-bold">{title}</h3><p className="text-sm leading-6 text-fg-secondary">{body}</p><img src={image} alt={imageAlt} className="mt-1 rounded-card border border-line" /></div>)}</div></div></section>

        <section className="bg-surface-subtle px-4 py-12 md:py-16"><div className="mx-auto max-w-5xl"><h2 className="mb-8 text-xl font-bold">주요 기능</h2><div className="grid gap-8 md:grid-cols-3">{capabilities.map(({ icon: Icon, title, body }) => <div key={title} className="flex flex-col gap-3"><Icon aria-hidden="true" className="text-fg-brand" /><h3 className="text-base font-bold">{title}</h3><p className="text-sm leading-6 text-fg-secondary">{body}</p></div>)}</div></div></section>
      </main>

      <footer className="border-t border-line py-8"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-sm text-fg-muted md:px-6"><span>GuideUI · 프론트엔드 포트폴리오 프로젝트</span><a href="https://github.com/" target="_blank" rel="noreferrer" className="hover:text-fg-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:ring-offset-2">GitHub</a></div></footer>
    </div>
  )
}
