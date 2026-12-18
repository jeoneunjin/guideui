import type { ModeStats, PoolResult, ReportData } from './report-data'

function pct(rate: number | null): string {
  return rate === null ? 'N/A' : `${(rate * 100).toFixed(1)}%`
}

function num(value: number | null, digits = 1): string {
  return value === null ? 'N/A' : value.toFixed(digits)
}

function ms(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')}ms`
}

function complianceRow(label: string, stats: ModeStats): string {
  const c = stats.compliance
  return `| ${label} | ${c.pass} | ${c.fail} | ${c.na} | ${pct(c.rate)} | ${stats.recordCount} |`
}

function categoryTable(off: Record<string, PoolResult>, on: Record<string, PoolResult>): string {
  const categories = Array.from(new Set([...Object.keys(off), ...Object.keys(on)])).sort()
  const rows = categories.map((cat) => {
    const o = off[cat] ?? { pass: 0, fail: 0, na: 0, rate: null }
    const n = on[cat] ?? { pass: 0, fail: 0, na: 0, rate: null }
    return `| ${cat} | ${o.pass}/${o.fail}/${o.na} (${pct(o.rate)}) | ${n.pass}/${n.fail}/${n.na} (${pct(n.rate)}) |`
  })
  return ['| 카테고리 | off (pass/fail/na, 준수율) | on (pass/fail/na, 준수율) |', '|---|---|---|', ...rows].join('\n')
}

function a11yRow(label: string, stats: ModeStats): string {
  const fixRate =
    stats.fixOutcomes.attempted === 0 ? 'N/A' : pct(stats.fixOutcomes.succeeded / stats.fixOutcomes.attempted)
  return (
    `| ${label} | ${num(stats.avgScoreBefore, 0)} | ${num(stats.avgScoreAfter, 0)} | ` +
    `${num(stats.avgViolationsBefore, 2)} | ${num(stats.avgViolationsAfter, 2)} | ` +
    `${stats.fixOutcomes.succeeded}/${stats.fixOutcomes.attempted} (${fixRate}) |`
  )
}

function latencyRow(label: string, stats: ModeStats): string {
  return (
    `| ${label} | ${ms(stats.avgTtftMs)} | ${ms(stats.avgRealTtftMs)} | ` +
    `${ms(stats.avgTotalMs)} | ${ms(stats.avgRealTotalMs)} | ${Math.round(stats.avgTokens).toLocaleString('ko-KR')} |`
  )
}

export function formatReportMarkdown(data: ReportData, meta: { generatedAt: string; sourceFile: string }): string {
  const sections: string[] = []

  sections.push(`# GuideUI 평가 결과

생성: ${meta.generatedAt} · 원본 데이터: \`${meta.sourceFile}\``)

  sections.push(`## 요약 — 가이드 준수율 (off/on)

| 모드 | pass | fail | na | 준수율 | 레코드 수 |
|---|---|---|---|---|---|
${complianceRow('가이드 꺼짐 (off)', data.off)}
${complianceRow('가이드 켜짐 (on)', data.on)}

> ⚠️ 이 차이의 일부는 측정 방식(컴포넌트 사용 시 자동 pass 처리하는 휴리스틱)이
> 가이드 문서가 직접 가르치는 패턴과 겹쳐서 생기는 것일 수 있다 — 아래 카테고리별
> 분해로 차이의 출처를 같이 확인할 것(측정 방법과 한계 참고).`)

  sections.push(`## 카테고리별 분해

규칙 id 접두사(TKN/CLR/TYP/BTN/FRM/CRD/NAV/MDL/A11Y/WRT) 기준. "컴포넌트 사용"과
밀접한 카테고리(BTN/FRM/CRD)에서 유독 차이가 크다면, 그 차이는 위 경고처럼 휴리스틱
보너스의 영향을 의심해 볼 것.

${categoryTable(data.off.byCategory, data.on.byCategory)}`)

  sections.push(`## 접근성 — 수정 전후 비교

| 모드 | 평균 점수(전) | 평균 점수(후) | 평균 위반(전) | 평균 위반(후) | 자동 수정 성공 |
|---|---|---|---|---|---|
${a11yRow('가이드 꺼짐 (off)', data.off)}
${a11yRow('가이드 켜짐 (on)', data.on)}

- 평균 점수·위반 건수는 실제 렌더·axe 측정이 성공한 레코드만 대상(측정 자체가 실패한
  레코드는 제외).
- "자동 수정 성공"은 위반이 1건 이상이었던 레코드 중 수정 후 위반이 0건이 된 비율
  (부분 개선은 "실패"로 집계 — 위반 건수 평균 전/후로 부분 개선 폭을 따로 확인할 것).`)

  sections.push(`## 지연시간·비용

| 모드 | TTFT(생성 전용) | TTFT(체감) | 전체 시간(생성 전용) | 전체 시간(체감) | 평균 토큰 |
|---|---|---|---|---|---|
${latencyRow('가이드 꺼짐 (off)', data.off)}
${latencyRow('가이드 켜짐 (on)', data.on)}

- "생성 전용"은 생성 API 호출(streamText) 자체만 잰 시간. "체감"은 가이드 검색(RAG)
  지연을 더한, 실제 사용자가 기다리는 시간에 가까운 값.`)

  if (data.followUp.off || data.followUp.on) {
    const rows = [
      data.followUp.off ? complianceRow('가이드 꺼짐 (off)', data.followUp.off) : null,
      data.followUp.on ? complianceRow('가이드 켜짐 (on)', data.followUp.on) : null,
    ].filter((r): r is string => r !== null)
    sections.push(`## 대화형 수정(followUp) 준수율

표본이 작다(프롬프트 ${data.followUp.sampleSize}개) — 참고용으로만 볼 것.

| 모드 | pass | fail | na | 준수율 | 레코드 수 |
|---|---|---|---|---|---|
${rows.join('\n')}`)
  }

  sections.push(`## 측정 방법과 한계

${data.limitations.map((l) => `- ${l}`).join('\n')}`)

  return sections.join('\n\n') + '\n'
}
