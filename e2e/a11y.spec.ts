import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

const targets: { path: string; states: (string | null)[] }[] = [
  { path: '/', states: [null] },
  { path: '/workspace', states: ['streaming', 'done', 'fixed'] },
  { path: '/search', states: ['initial', 'loading', 'streaming', 'no-result', 'error', 'result'] },
  { path: '/guides', states: ['empty', 'uploading', 'default'] },
]

for (const { path, states } of targets) {
  for (const state of states) {
    const url = state ? `${path}?state=${state}` : path
    test(`a11y violations: ${url}`, async ({ page }) => {
      await page.goto(url)
      // react-resizable-panels sets aria-valuenow on separators after an initial layout
      // effect, not on first paint — wait for it so axe doesn't race a transient state.
      await page.waitForFunction(() => document.querySelectorAll('[role="separator"]:not([aria-valuenow])').length === 0)
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
      expect(results.violations).toEqual([])
    })
  }
}

test('a11y violations: /workspace 실제 전송 성공', async ({ page }, testInfo) => {
  // 모바일 뷰포트에서는 아래 .last()가 숨겨진 데스크톱 인스턴스를 가리켜서 타임아웃 난다(#162)
  // — 반응형 레이아웃 전환 자체는 상태별 axe 스캔이 이미 모바일 프로젝트에서도 검사하므로,
  // 이 테스트는 "채팅 기능 자체가 동작하는가"만 데스크톱에서 검증한다.
  test.skip(testInfo.project.name !== 'chromium', '데스크톱 전용 채팅 인스턴스 선택자 사용')
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/plain; charset=utf-8',
      body: '버튼을 만들었어요. [G1]\n\n```tsx\nexport default function GeneratedComponent() {\n  return <button type="button">확인</button>\n}\n```',
    }),
  )
  await page.goto('/workspace')
  await page.waitForFunction(() => document.querySelectorAll('[role="separator"]:not([aria-valuenow])').length === 0)
  // 채팅 패널은 모바일 탭용/데스크톱 패널용으로 두 번 마운트돼 있어서(반응형 CSS로만 하나를 숨김)
  // getByLabel이 모호해진다 — 데스크톱(마지막에 렌더되는) 인스턴스로 범위를 좁힌다.
  const chat = page.locator('aside[aria-label="채팅"]').last()
  await chat.getByLabel('요청 입력').fill('버튼 만들어줘')
  await chat.getByRole('button', { name: '보내기' }).click()
  await expect(chat.getByText('버튼을 만들었어요.')).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(results.violations).toEqual([])
})

test('a11y violations: /workspace 실제 전송 중단', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', '데스크톱 전용 채팅 인스턴스 선택자 사용')
  // 응답을 "짧게 지연"시키는 대신 테스트가 중단 버튼을 누를 때까지 영원히 멈춰 둔다.
  // CPU가 제한된 CI 환경(워커 수가 적음)에서는 고정된 지연(예: 300ms) 동안 중단 버튼을
  // 못 찾고 재시도하다가 시간이 다 지나버려 이미 응답이 끝나버리는 레이스가 있었다 —
  // 응답을 결코 끝내지 않으면 "중단하기" 버튼이 비활성화될 일 자체가 없어진다.
  // 실제로는 클릭 직후 클라이언트가 fetch 자체를 abort하므로 이 응답은 끝까지 안 가도 된다.
  await page.route('**/api/chat', () => new Promise(() => {}))
  await page.goto('/workspace')
  await page.waitForFunction(() => document.querySelectorAll('[role="separator"]:not([aria-valuenow])').length === 0)
  const chat = page.locator('aside[aria-label="채팅"]').last()
  await chat.getByLabel('요청 입력').fill('버튼 만들어줘')
  await chat.getByRole('button', { name: '보내기' }).click()
  await chat.getByRole('button', { name: '중단하기' }).click()
  await expect(chat.getByText('생성을 중단했어요.')).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(results.violations).toEqual([])
})

test('a11y violations: /workspace 실제 전송 실패', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', '데스크톱 전용 채팅 인스턴스 선택자 사용')
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: '알 수 없는 오류가 발생했어요.' }),
    }),
  )
  await page.goto('/workspace')
  await page.waitForFunction(() => document.querySelectorAll('[role="separator"]:not([aria-valuenow])').length === 0)
  const chat = page.locator('aside[aria-label="채팅"]').last()
  await chat.getByLabel('요청 입력').fill('버튼 만들어줘')
  await chat.getByRole('button', { name: '보내기' }).click()
  await expect(chat.getByRole('alert')).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()
  expect(results.violations).toEqual([])
})
