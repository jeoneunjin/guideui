import { chromium, devices } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const isMobile = process.argv.includes('--mobile')
const BASE_URL = 'http://localhost:3000'
const OUT_DIR = fileURLToPath(new URL(isMobile ? '../docs/design/mobile/' : '../docs/design/', import.meta.url))

const targets = [
  { file: '01-landing.png', url: '/' },
  { file: '02-workspace.png', url: '/workspace?state=done' },
  { file: '03-search.png', url: '/search?state=result' },
  { file: '04-guides.png', url: '/guides?state=default' },
]

await mkdir(OUT_DIR, { recursive: true })

const browser = await chromium.launch()
// Pixel 7 — 모바일 뷰포트 접근성 검사(#162)에서 쓴 것과 같은 프리셋(chromium
// 엔진이라 CI·로컬 둘 다 추가 바이너리 없이 그대로 재사용 가능).
const page = await browser.newPage(isMobile ? devices['Pixel 7'] : { viewport: { width: 1280, height: 800 } })

for (const { file, url } of targets) {
  await page.goto(`${BASE_URL}${url}`)
  await page.waitForLoadState('networkidle')
  await page.screenshot({ path: path.join(OUT_DIR, file), fullPage: true })
  console.log(`saved ${file}`)
}

await browser.close()
