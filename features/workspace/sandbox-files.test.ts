import { describe, expect, it } from 'vitest'
import { buildSandboxFiles } from './sandbox-files'

describe('buildSandboxFiles', () => {
  it('코드가 바뀌면 /App.tsx에 박힌 CODE_VERSION도 달라진다', () => {
    const a = buildSandboxFiles('export default function X() { return <div>a</div> }')
    const b = buildSandboxFiles('export default function X() { return <div>b</div> }')
    const versionOf = (files: Record<string, string>) => files['/App.tsx'].match(/CODE_VERSION = "(.+?)"/)?.[1]
    expect(versionOf(a)).toBeDefined()
    expect(versionOf(a)).not.toBe(versionOf(b))
  })

  it('같은 코드면 CODE_VERSION도 같다', () => {
    const code = 'export default function X() { return <div>same</div> }'
    const a = buildSandboxFiles(code)
    const b = buildSandboxFiles(code)
    expect(a['/App.tsx']).toBe(b['/App.tsx'])
  })

  it('/GeneratedComponent.tsx에는 원본 코드를 그대로 담는다', () => {
    const code = 'export default function X() { return <div>raw</div> }'
    const files = buildSandboxFiles(code)
    expect(files['/GeneratedComponent.tsx']).toBe(code)
  })

  it("/App.tsx의 axe useEffect 의존성 배열이 CODE_VERSION을 포함한다", () => {
    const files = buildSandboxFiles('export default function X() { return <div/> }')
    expect(files['/App.tsx']).toContain('}, [CODE_VERSION])')
  })
})
