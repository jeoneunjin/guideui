import { describe, expect, it } from 'vitest'
import { buildSandboxFiles, hashCode } from './sandbox-files'

describe('hashCode', () => {
  it('다른 문자열이면 다른 해시를 낸다', () => {
    expect(hashCode('a')).not.toBe(hashCode('b'))
  })

  it('같은 문자열이면 같은 해시를 낸다', () => {
    expect(hashCode('같은 코드')).toBe(hashCode('같은 코드'))
  })
})

describe('buildSandboxFiles', () => {
  it('/GeneratedComponent.tsx에는 data-loc이 주입된 코드를 담는다', () => {
    const code = 'export default function X() { return <div>raw</div> }'
    const files = buildSandboxFiles(code)
    expect(files['/GeneratedComponent.tsx']).toContain('raw')
    expect(files['/GeneratedComponent.tsx']).toContain('data-loc=')
  })

  it('/App.tsx에 axe-core 실행 로직을 포함한다', () => {
    const files = buildSandboxFiles('export default function X() { return <div/> }')
    expect(files['/App.tsx']).toContain('axe.run')
    expect(files['/App.tsx']).toContain("import GeneratedComponent from './GeneratedComponent'")
  })
})
