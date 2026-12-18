import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkRule, checkRules, computeCompliance, SUPPORTED_RULE_IDS, type RuleResult } from './rules'

function wrap(jsx: string): string {
  return `export default function GeneratedComponent() { return (${jsx}); }`
}

interface Case {
  ruleId: string
  name: string
  jsx: string
  expected: RuleResult
  axeViolationRuleIds?: string[]
}

const CASES: Case[] = [
  // --- TKN (sample-guide/tokens.md) ---
  { ruleId: 'TKN-01', name: '임의 hex 색상 → fail', jsx: '<div className="bg-[#2563eb]">x</div>', expected: 'fail' },
  { ruleId: 'TKN-01', name: '토큰 색상 → pass', jsx: '<div className="bg-brand-600">x</div>', expected: 'pass' },
  { ruleId: 'TKN-02', name: '임의 px 간격 → fail', jsx: '<div className="p-[13px]">x</div>', expected: 'fail' },
  { ruleId: 'TKN-02', name: '스케일 간격 → pass', jsx: '<div className="p-4">x</div>', expected: 'pass' },
  { ruleId: 'TKN-03', name: '기본 rounded-md → fail', jsx: '<div className="rounded-md">x</div>', expected: 'fail' },
  { ruleId: 'TKN-03', name: '맨 rounded → fail', jsx: '<div className="rounded">x</div>', expected: 'fail' },
  { ruleId: 'TKN-03', name: '허용된 rounded-button → pass', jsx: '<div className="rounded-button">x</div>', expected: 'pass' },
  { ruleId: 'TKN-04', name: '기본 shadow-lg → fail', jsx: '<div className="shadow-lg">x</div>', expected: 'fail' },
  { ruleId: 'TKN-04', name: '허용된 shadow-card → pass', jsx: '<div className="shadow-card">x</div>', expected: 'pass' },
  { ruleId: 'TKN-05', name: '인라인 style → fail', jsx: "<div style={{ color: 'red' }}>x</div>", expected: 'fail' },
  { ruleId: 'TKN-05', name: 'style 없음 → pass', jsx: '<div className="text-fg-primary">x</div>', expected: 'pass' },
  { ruleId: 'CLR-01', name: '기본 회색 텍스트 → fail', jsx: '<p className="text-gray-500">x</p>', expected: 'fail' },
  { ruleId: 'CLR-01', name: 'fg 토큰 텍스트 → pass', jsx: '<p className="text-fg-primary">x</p>', expected: 'pass' },
  { ruleId: 'TYP-01', name: '허용 안 된 굵기 → fail', jsx: '<p className="font-semibold">x</p>', expected: 'fail' },
  { ruleId: 'TYP-01', name: '허용된 굵기 → pass', jsx: '<p className="font-bold">x</p>', expected: 'pass' },

  // --- CLR-02/03, A11Y-01 (axe: color-contrast) ---
  { ruleId: 'CLR-02', name: 'axe 데이터 없음 → na', jsx: '<p>텍스트</p>', expected: 'na' },
  { ruleId: 'CLR-02', name: 'color-contrast 위반 → fail', jsx: '<p>텍스트</p>', expected: 'fail', axeViolationRuleIds: ['color-contrast'] },
  { ruleId: 'CLR-02', name: '위반 없음 → pass', jsx: '<p>텍스트</p>', expected: 'pass', axeViolationRuleIds: [] },
  { ruleId: 'CLR-03', name: 'axe 데이터 없음 → na', jsx: '<p>텍스트</p>', expected: 'na' },
  { ruleId: 'CLR-03', name: 'color-contrast 위반 → fail', jsx: '<p>텍스트</p>', expected: 'fail', axeViolationRuleIds: ['color-contrast'] },
  { ruleId: 'A11Y-01', name: 'axe 데이터 없음 → na', jsx: '<p>텍스트</p>', expected: 'na' },
  { ruleId: 'A11Y-01', name: 'color-contrast 위반 → fail', jsx: '<p>텍스트</p>', expected: 'fail', axeViolationRuleIds: ['color-contrast'] },
  { ruleId: 'A11Y-01', name: '위반 없음 → pass', jsx: '<p>텍스트</p>', expected: 'pass', axeViolationRuleIds: [] },

  // --- TYP-03, A11Y-06 (axe: heading-order/page-has-heading-one) ---
  { ruleId: 'TYP-03', name: '헤딩 없음 → na', jsx: '<div>텍스트</div>', expected: 'na' },
  { ruleId: 'TYP-03', name: 'heading-order 위반 → fail', jsx: '<h1>제목</h1>', expected: 'fail', axeViolationRuleIds: ['heading-order'] },
  { ruleId: 'TYP-03', name: '위반 없음 → pass', jsx: '<h1>제목</h1>', expected: 'pass', axeViolationRuleIds: [] },
  { ruleId: 'A11Y-06', name: '헤딩 없음 → na', jsx: '<div>텍스트</div>', expected: 'na' },
  {
    ruleId: 'A11Y-06',
    name: 'page-has-heading-one 위반 → fail',
    jsx: '<h2>제목</h2>',
    expected: 'fail',
    axeViolationRuleIds: ['page-has-heading-one'],
  },
  { ruleId: 'A11Y-06', name: '위반 없음 → pass', jsx: '<h1>제목</h1>', expected: 'pass', axeViolationRuleIds: [] },

  // --- BTN (sample-guide/button.md) ---
  { ruleId: 'BTN-01', name: '버튼 없음 → na', jsx: '<div>버튼 없음</div>', expected: 'na' },
  { ruleId: 'BTN-01', name: '주 액션 스타일 없음 → fail', jsx: '<button className="bg-surface">취소</button>', expected: 'fail' },
  { ruleId: 'BTN-01', name: 'Button variant=primary → pass', jsx: '<Button variant="primary">저장하기</Button>', expected: 'pass' },
  { ruleId: 'BTN-02', name: '버튼 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'BTN-02', name: '네이티브 button에 rounded-button 없음 → fail', jsx: '<button className="rounded-md">저장</button>', expected: 'fail' },
  { ruleId: 'BTN-02', name: 'Button 컴포넌트 사용 → pass', jsx: '<Button>저장하기</Button>', expected: 'pass' },
  { ruleId: 'BTN-03', name: 'primary 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'BTN-03', name: 'primary 1개 → pass', jsx: '<Button variant="primary">저장하기</Button>', expected: 'pass' },
  {
    ruleId: 'BTN-03',
    name: 'primary 2개 → fail',
    jsx: '<><Button variant="primary">A</Button><Button variant="primary">B</Button></>',
    expected: 'fail',
  },
  { ruleId: 'BTN-04', name: 'disabled 없음 → na', jsx: '<button>x</button>', expected: 'na' },
  {
    ruleId: 'BTN-04',
    name: '네이티브 disabled에 필수 클래스 없음 → fail',
    jsx: '<button disabled className="opacity-50">x</button>',
    expected: 'fail',
  },
  { ruleId: 'BTN-04', name: 'Button disabled → pass(컴포넌트 자동 적용)', jsx: '<Button disabled>x</Button>', expected: 'pass' },
  { ruleId: 'BTN-06', name: 'secondary 없음 → na', jsx: '<Button variant="primary">저장하기</Button>', expected: 'na' },
  {
    ruleId: 'BTN-06',
    name: 'primary가 먼저 나옴 → fail',
    jsx: '<><Button variant="primary">저장하기</Button><Button variant="secondary">취소</Button></>',
    expected: 'fail',
  },
  {
    ruleId: 'BTN-06',
    name: 'secondary가 먼저 나옴 → pass',
    jsx: '<><Button variant="secondary">취소</Button><Button variant="primary">저장하기</Button></>',
    expected: 'pass',
  },
  { ruleId: 'BTN-07', name: '네이티브 button 없음(Button 컴포넌트만) → na', jsx: '<Button>저장하기</Button>', expected: 'na' },
  { ruleId: 'BTN-07', name: 'type 없음 → fail', jsx: '<button>저장</button>', expected: 'fail' },
  { ruleId: 'BTN-07', name: 'type 명시 → pass', jsx: '<button type="submit">저장</button>', expected: 'pass' },
  { ruleId: 'BTN-08', name: 'onClick 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'BTN-08', name: 'div에 onClick → fail', jsx: '<div onClick={handleClick}>클릭</div>', expected: 'fail' },
  { ruleId: 'BTN-08', name: 'button에 onClick → pass', jsx: '<button onClick={handleClick}>클릭</button>', expected: 'pass' },
  { ruleId: 'BTN-05', name: '버튼 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'BTN-05',
    name: 'button-name 위반 → fail',
    jsx: '<button><svg /></button>',
    expected: 'fail',
    axeViolationRuleIds: ['button-name'],
  },
  { ruleId: 'BTN-05', name: '위반 없음 → pass', jsx: '<button>저장</button>', expected: 'pass', axeViolationRuleIds: [] },

  // --- FRM (sample-guide/form.md) ---
  { ruleId: 'FRM-01', name: '필드 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'FRM-01', name: '라벨 연결 없음 → fail', jsx: '<input id="email" />', expected: 'fail' },
  { ruleId: 'FRM-01', name: '라벨로 감싸기 → pass', jsx: '<label>이메일<input /></label>', expected: 'pass' },
  {
    ruleId: 'FRM-01',
    name: 'htmlFor-id 연결 → pass',
    jsx: '<><label htmlFor="email">이메일</label><input id="email" /></>',
    expected: 'pass',
  },
  { ruleId: 'FRM-02', name: 'placeholder 없음 → na', jsx: '<input />', expected: 'na' },
  { ruleId: 'FRM-02', name: '예: 로 시작 안 함 → fail', jsx: '<input placeholder="이메일" />', expected: 'fail' },
  { ruleId: 'FRM-02', name: '예: 형식 → pass', jsx: '<input placeholder="예: you@example.com" />', expected: 'pass' },
  { ruleId: 'FRM-03', name: 'required 없음 → na', jsx: '<input />', expected: 'na' },
  {
    ruleId: 'FRM-03',
    name: '라벨에 * 없음 → fail',
    jsx: '<><input required /><label>이메일</label></>',
    expected: 'fail',
  },
  {
    ruleId: 'FRM-03',
    name: '라벨에 * 있음 → pass',
    jsx: '<><input required /><label>이메일 *</label></>',
    expected: 'pass',
  },
  { ruleId: 'FRM-04', name: 'aria-invalid 없음 → na', jsx: '<input />', expected: 'na' },
  {
    ruleId: 'FRM-04',
    name: 'aria-describedby 없음 → fail',
    jsx: '<input aria-invalid="true" className="border-line-error" />',
    expected: 'fail',
  },
  {
    ruleId: 'FRM-04',
    name: '전부 갖춤 → pass',
    jsx: '<input aria-invalid="true" className="border-line-error" aria-describedby="email-error" />',
    expected: 'pass',
  },
  { ruleId: 'FRM-05', name: '에러/도움말 텍스트 없음 → na', jsx: '<p>안내</p>', expected: 'na' },
  { ruleId: 'FRM-05', name: 'text-sm 없음 → fail', jsx: '<p className="text-fg-error">에러</p>', expected: 'fail' },
  { ruleId: 'FRM-05', name: 'text-sm 포함 → pass', jsx: '<p className="text-sm text-fg-error">에러</p>', expected: 'pass' },
  { ruleId: 'FRM-06', name: '네이티브 input 없음(Input만) → na', jsx: '<Input />', expected: 'na' },
  { ruleId: 'FRM-06', name: '필수 클래스 미달 → fail', jsx: '<input className="h-11" />', expected: 'fail' },
  {
    ruleId: 'FRM-06',
    name: '필수 클래스 전부 → pass',
    jsx: '<input className="h-11 rounded-input border-line-input" />',
    expected: 'pass',
  },
  { ruleId: 'FRM-07', name: '이메일/비번/전화 필드 없음 → na', jsx: '<input type="text" />', expected: 'na' },
  { ruleId: 'FRM-07', name: 'autoComplete 없음 → fail', jsx: '<input type="email" />', expected: 'fail' },
  { ruleId: 'FRM-07', name: 'autoComplete 지정 → pass', jsx: '<input type="email" autoComplete="email" />', expected: 'pass' },
  { ruleId: 'FRM-09', name: '체크박스 1개뿐 → na', jsx: '<input type="checkbox" />', expected: 'na' },
  {
    ruleId: 'FRM-09',
    name: 'fieldset/legend 없음 → fail',
    jsx: '<><input type="checkbox" /><input type="checkbox" /></>',
    expected: 'fail',
  },
  {
    ruleId: 'FRM-09',
    name: 'fieldset/legend로 묶음 → pass',
    jsx: '<fieldset><legend>옵션</legend><input type="checkbox" /><input type="checkbox" /></fieldset>',
    expected: 'pass',
  },

  // --- CRD (sample-guide/card.md) ---
  { ruleId: 'CRD-01', name: 'Card 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-01', name: 'Card 사용 → pass', jsx: '<Card>x</Card>', expected: 'pass' },
  { ruleId: 'CRD-02', name: 'Card 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-02', name: '임의 padding → fail', jsx: '<Card className="p-6">x</Card>', expected: 'fail' },
  { ruleId: 'CRD-02', name: 'CardHeader 사용 → pass', jsx: '<Card><CardHeader>x</CardHeader></Card>', expected: 'pass' },
  { ruleId: 'CRD-03', name: 'Card 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-03', name: '기본 그림자 → fail', jsx: '<Card className="shadow-lg">x</Card>', expected: 'fail' },
  { ruleId: 'CRD-03', name: 'hover:shadow-card만 → pass', jsx: '<Card className="hover:shadow-card">x</Card>', expected: 'pass' },
  { ruleId: 'CRD-04', name: 'onClick 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-04', name: 'div에 onClick → fail', jsx: '<div onClick={handleClick}>카드</div>', expected: 'fail' },
  { ruleId: 'CRD-04', name: 'button에 onClick → pass', jsx: '<button onClick={handleClick}>카드</button>', expected: 'pass' },
  { ruleId: 'CRD-05', name: 'Card 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-05', name: '제목 없음 → na(fail 아님, 단순 휴리스틱)', jsx: '<Card>내용만</Card>', expected: 'na' },
  { ruleId: 'CRD-05', name: 'CardTitle 사용 → pass', jsx: '<Card><CardTitle>제목</CardTitle></Card>', expected: 'pass' },
  { ruleId: 'CRD-07', name: 'Badge 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'CRD-07', name: 'Badge 사용 → pass', jsx: '<Badge>상태</Badge>', expected: 'pass' },
  { ruleId: 'CRD-06', name: '이미지 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'CRD-06',
    name: 'image-alt 위반 → fail',
    jsx: '<img src="x.png" />',
    expected: 'fail',
    axeViolationRuleIds: ['image-alt'],
  },
  { ruleId: 'CRD-06', name: '위반 없음 → pass', jsx: '<img src="x.png" alt="설명" />', expected: 'pass', axeViolationRuleIds: [] },

  // --- NAV (sample-guide/navigation.md) ---
  { ruleId: 'NAV-01', name: 'nav 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'NAV-01', name: 'nav 1개 → pass', jsx: '<nav>x</nav>', expected: 'pass' },
  {
    ruleId: 'NAV-01',
    name: '여러 nav인데 aria-label 없음 → fail',
    jsx: '<><nav>a</nav><nav>b</nav></>',
    expected: 'fail',
  },
  {
    ruleId: 'NAV-01',
    name: '여러 nav + aria-label → pass',
    jsx: '<><nav aria-label="주 메뉴">a</nav><nav aria-label="보조 메뉴">b</nav></>',
    expected: 'pass',
  },
  { ruleId: 'NAV-02', name: 'aria-current 없음 → na', jsx: '<a href="/">홈</a>', expected: 'na' },
  {
    ruleId: 'NAV-02',
    name: '현재 페이지 표시 클래스 없음 → fail',
    jsx: '<a aria-current="page" className="text-fg-primary">홈</a>',
    expected: 'fail',
  },
  {
    ruleId: 'NAV-02',
    name: '올바른 표시 → pass',
    jsx: '<a aria-current="page" className="text-fg-brand font-medium">홈</a>',
    expected: 'pass',
  },
  { ruleId: 'NAV-03', name: 'nav 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'NAV-03', name: 'ul/ol 없음 → fail', jsx: '<nav><a href="/">홈</a></nav>', expected: 'fail' },
  { ruleId: 'NAV-03', name: 'ul/li 마크업 → pass', jsx: '<nav><ul><li><a href="/">홈</a></li></ul></nav>', expected: 'pass' },
  { ruleId: 'NAV-04', name: 'nav 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'NAV-04', name: '클래스 미달 → fail', jsx: '<nav className="bg-white">x</nav>', expected: 'fail' },
  { ruleId: 'NAV-04', name: '클래스 전부 → pass', jsx: '<nav className="bg-surface border-b border-line">x</nav>', expected: 'pass' },
  { ruleId: 'NAV-05', name: '햄버거 버튼 없음 → na', jsx: '<nav>x</nav>', expected: 'na' },
  {
    ruleId: 'NAV-05',
    name: '속성 일부 누락 → fail',
    jsx: '<button aria-expanded="false">메뉴</button>',
    expected: 'fail',
  },
  {
    ruleId: 'NAV-05',
    name: '속성 전부 → pass',
    jsx: '<button aria-label="메뉴 열기" aria-expanded="false" aria-controls="mobile-menu">메뉴</button>',
    expected: 'pass',
  },
  { ruleId: 'NAV-06', name: 'nav/li 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'NAV-06',
    name: 'h-11 미만 → fail',
    jsx: '<nav><ul><li className="h-8"><a href="/">홈</a></li></ul></nav>',
    expected: 'fail',
  },
  {
    ruleId: 'NAV-06',
    name: 'h-11 이상 → pass',
    jsx: '<nav><ul><li className="h-11"><a href="/">홈</a></li></ul></nav>',
    expected: 'pass',
  },
  { ruleId: 'NAV-07', name: 'tablist 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'NAV-07',
    name: '필수 role 일부 누락 → fail',
    jsx: '<div role="tablist"><button role="tab">탭1</button></div>',
    expected: 'fail',
  },
  {
    ruleId: 'NAV-07',
    name: '전부 갖춤 → pass',
    jsx: '<div role="tablist"><button role="tab" aria-selected="true">탭1</button><div role="tabpanel">내용</div></div>',
    expected: 'pass',
  },

  // --- MDL (sample-guide/modal.md) ---
  { ruleId: 'MDL-01', name: '모달 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'MDL-01', name: '속성 일부 누락 → fail', jsx: '<div role="dialog">x</div>', expected: 'fail' },
  {
    ruleId: 'MDL-01',
    name: '전부 갖춤 → pass',
    jsx: '<div role="dialog" aria-modal="true" aria-labelledby="modal-title">x</div>',
    expected: 'pass',
  },
  { ruleId: 'MDL-02', name: '모달 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'MDL-02',
    name: '닫기 aria-label 없음 → fail',
    jsx: '<div role="dialog" aria-modal="true"><button>닫기</button></div>',
    expected: 'fail',
  },
  {
    ruleId: 'MDL-02',
    name: '닫기 aria-label 있음 → pass',
    jsx: '<div role="dialog" aria-modal="true"><button aria-label="닫기">X</button></div>',
    expected: 'pass',
  },
  { ruleId: 'MDL-03', name: '모달 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'MDL-03',
    name: '오버레이/컨테이너 클래스 미달 → fail',
    jsx: '<div role="dialog" aria-modal="true" className="bg-surface">x</div>',
    expected: 'fail',
  },
  {
    ruleId: 'MDL-03',
    name: '전부 갖춤 → pass',
    jsx: '<div className="bg-overlay"><div role="dialog" aria-modal="true" className="bg-surface rounded-modal shadow-modal">x</div></div>',
    expected: 'pass',
  },
  { ruleId: 'MDL-04', name: '모달 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'MDL-04',
    name: 'p-component 없음 → fail',
    jsx: '<div role="dialog" aria-modal="true" className="p-4">x</div>',
    expected: 'fail',
  },
  {
    ruleId: 'MDL-04',
    name: 'p-component 있음 → pass',
    jsx: '<div role="dialog" aria-modal="true" className="p-component">x</div>',
    expected: 'pass',
  },
  { ruleId: 'MDL-05', name: '모달 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'MDL-05',
    name: 'h2+클래스 없음 → fail',
    jsx: '<div role="dialog" aria-modal="true"><h3>제목</h3></div>',
    expected: 'fail',
  },
  {
    ruleId: 'MDL-05',
    name: 'h2+클래스 있음 → pass',
    jsx: '<div role="dialog" aria-modal="true"><h2 className="text-lg font-bold">제목</h2></div>',
    expected: 'pass',
  },
  { ruleId: 'MDL-06', name: 'danger 버튼 없음 → na', jsx: '<Button variant="primary">저장하기</Button>', expected: 'na' },
  { ruleId: 'MDL-06', name: '문구가 확인 → fail', jsx: '<Button variant="danger">확인</Button>', expected: 'fail' },
  { ruleId: 'MDL-06', name: '문구가 삭제하기 → pass', jsx: '<Button variant="danger">삭제하기</Button>', expected: 'pass' },

  // --- A11Y (sample-guide/accessibility.md) ---
  { ruleId: 'A11Y-02', name: '버튼 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'A11Y-02',
    name: 'button-name 위반 → fail',
    jsx: '<button><svg /></button>',
    expected: 'fail',
    axeViolationRuleIds: ['button-name'],
  },
  { ruleId: 'A11Y-02', name: '위반 없음 → pass', jsx: '<button>저장</button>', expected: 'pass', axeViolationRuleIds: [] },
  { ruleId: 'A11Y-03', name: '이미지 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  {
    ruleId: 'A11Y-03',
    name: 'image-alt 위반 → fail',
    jsx: '<img src="x.png" />',
    expected: 'fail',
    axeViolationRuleIds: ['image-alt'],
  },
  { ruleId: 'A11Y-03', name: '위반 없음 → pass', jsx: '<img src="x.png" alt="설명" />', expected: 'pass', axeViolationRuleIds: [] },
  { ruleId: 'A11Y-04', name: 'outline-none 없음 → na', jsx: '<button>x</button>', expected: 'na' },
  { ruleId: 'A11Y-04', name: 'focus-visible:ring 없음 → fail', jsx: '<button className="outline-none">x</button>', expected: 'fail' },
  {
    ruleId: 'A11Y-04',
    name: 'focus-visible:ring 있음 → pass',
    jsx: '<button className="outline-none focus-visible:ring-2">x</button>',
    expected: 'pass',
  },
  { ruleId: 'A11Y-05', name: 'tabIndex 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'A11Y-05', name: '양수 tabIndex → fail', jsx: '<div tabIndex={3}>x</div>', expected: 'fail' },
  { ruleId: 'A11Y-05', name: '0 또는 음수 tabIndex → pass', jsx: '<div tabIndex={-1}>x</div>', expected: 'pass' },
  { ruleId: 'A11Y-07', name: 'svg 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'A11Y-07', name: 'aria-hidden 없음 → fail', jsx: '<svg>x</svg>', expected: 'fail' },
  { ruleId: 'A11Y-07', name: 'aria-hidden 있음 → pass', jsx: '<svg aria-hidden="true">x</svg>', expected: 'pass' },

  // --- WRT (sample-guide/writing.md) ---
  { ruleId: 'WRT-01', name: '버튼 텍스트 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'WRT-01', name: '10자 초과 → fail', jsx: '<Button>이것은 매우 긴 버튼 문구입니다</Button>', expected: 'fail' },
  { ruleId: 'WRT-01', name: '문장부호로 끝남 → fail', jsx: '<Button>확인.</Button>', expected: 'fail' },
  { ruleId: 'WRT-01', name: '10자 이내 → pass', jsx: '<Button>저장하기</Button>', expected: 'pass' },
  { ruleId: 'WRT-02', name: '버튼 텍스트 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'WRT-02', name: '허용 패턴 아님 → fail', jsx: '<Button>완료요청</Button>', expected: 'fail' },
  { ruleId: 'WRT-02', name: '~기로 끝남 → pass', jsx: '<Button>저장하기</Button>', expected: 'pass' },
  { ruleId: 'WRT-02', name: '표준 문구 → pass', jsx: '<Button>확인</Button>', expected: 'pass' },
  { ruleId: 'WRT-03', name: 'danger 버튼 없음 → na', jsx: '<Button variant="primary">저장하기</Button>', expected: 'na' },
  { ruleId: 'WRT-03', name: '문구가 확인 → fail', jsx: '<Button variant="danger">확인</Button>', expected: 'fail' },
  { ruleId: 'WRT-03', name: '문구가 삭제하기 → pass', jsx: '<Button variant="danger">삭제하기</Button>', expected: 'pass' },
  { ruleId: 'WRT-04', name: 'placeholder 없음 → na', jsx: '<input />', expected: 'na' },
  { ruleId: 'WRT-04', name: '예: 로 시작 안 함 → fail', jsx: '<input placeholder="이메일" />', expected: 'fail' },
  { ruleId: 'WRT-04', name: '예: 형식 → pass', jsx: '<input placeholder="예: you@example.com" />', expected: 'pass' },
  { ruleId: 'WRT-05', name: '습니다로 끝남 → fail', jsx: '<p>완료되었습니다</p>', expected: 'fail' },
  { ruleId: 'WRT-05', name: '해요체 → pass', jsx: '<p>완료됐어요</p>', expected: 'pass' },
  { ruleId: 'WRT-06', name: '에러 메시지 없음 → na', jsx: '<p>안내</p>', expected: 'na' },
  {
    ruleId: 'WRT-06',
    name: '행동 요청 없음 → fail',
    jsx: '<p className="text-fg-error">이메일 형식이 올바르지 않습니다</p>',
    expected: 'fail',
  },
  {
    ruleId: 'WRT-06',
    name: '행동 요청 포함 → pass',
    jsx: '<p className="text-fg-error">이메일 형식을 확인해 주세요</p>',
    expected: 'pass',
  },
  { ruleId: 'WRT-07', name: '라벨 없음 → na', jsx: '<div>x</div>', expected: 'na' },
  { ruleId: 'WRT-07', name: '지시문 포함 → fail', jsx: '<label>이메일을 입력하세요</label>', expected: 'fail' },
  { ruleId: 'WRT-07', name: '명사형 → pass', jsx: '<label>이메일</label>', expected: 'pass' },
]

describe('checkRule (table-driven)', () => {
  it.each(CASES)('$ruleId — $name', ({ ruleId, jsx, expected, axeViolationRuleIds }) => {
    const result = checkRule(ruleId, {
      code: wrap(jsx),
      axeViolationRuleIds: axeViolationRuleIds ? new Set(axeViolationRuleIds) : undefined,
    })
    expect(result).toBe(expected)
  })
})

describe('checkRules', () => {
  it('여러 ruleId를 한 번에 채점한다', () => {
    const result = checkRules(['TKN-01', 'TKN-03'], { code: wrap('<div className="bg-[#2563eb] rounded-button">x</div>') })
    expect(result).toEqual({ 'TKN-01': 'fail', 'TKN-03': 'pass' })
  })

  it('미지원 ruleId(수동 규칙 등)는 na로 처리한다', () => {
    const result = checkRules(['BTN-09'], { code: wrap('<div>x</div>') })
    expect(result).toEqual({ 'BTN-09': 'na' })
  })
})

describe('computeCompliance', () => {
  it('pass/(pass+fail)로 준수율을 계산하고 na는 분모에서 제외한다', () => {
    expect(computeCompliance({ a: 'pass', b: 'pass', c: 'fail', d: 'na' })).toEqual({ pass: 2, fail: 1, na: 1, rate: 2 / 3 })
  })

  it('pass/fail이 모두 0이면 rate는 null이다', () => {
    expect(computeCompliance({ a: 'na' })).toEqual({ pass: 0, fail: 0, na: 1, rate: null })
  })

  it('빈 결과는 전부 0, rate는 null이다', () => {
    expect(computeCompliance({})).toEqual({ pass: 0, fail: 0, na: 0, rate: null })
  })
})

// sample-guide/README.md의 규칙 표(자동 채점 대상)와 이 파일의 CHECKERS가 어긋나면
// 실패한다 — 규칙을 추가·삭제·재분류했는데 rules.ts를 안 고치는 실수를 기계적으로
// 잡아준다(#143). 로직이 문서 내용과 의미적으로 맞는지까지는 검증 범위 밖.
describe('sample-guide/README.md와의 정합성', () => {
  it('README의 자동 채점 대상 규칙 id와 SUPPORTED_RULE_IDS가 정확히 일치한다', () => {
    const readme = readFileSync(path.join(import.meta.dirname, '..', 'sample-guide', 'README.md'), 'utf8')
    const rows = [...readme.matchAll(/^\| (\S+) \| \S+ \| .+? \| (자동: 코드 \+ axe|자동: 코드 \(키워드\)|자동: 코드|자동: axe|수동) \|$/gm)]
    expect(rows.length).toBeGreaterThan(0) // 표 파싱 자체가 깨지면(포맷 변경 등) 이 assertion으로 바로 드러남

    const automatedIdsInReadme = rows.filter(([, , kind]) => kind !== '수동').map(([, id]) => id).sort()
    expect(SUPPORTED_RULE_IDS.slice().sort()).toEqual(automatedIdsInReadme)
  })
})
