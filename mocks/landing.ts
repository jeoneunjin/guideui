import { Accessibility, Braces, MessageSquareText } from 'lucide-react'

export const steps = [
  { number: '01', title: '설명하기', body: '만들고 싶은 화면을 문장으로 적어요.', image: '/landing/step-01-describe.png', imageAlt: '요청 입력란에 "로그인 폼 만들어줘"라고 적는 모습' },
  { number: '02', title: '가이드 찾기', body: '관련된 디자인 규칙을 가이드 문서에서 찾아요.', image: '/landing/step-02-guideline.png', imageAlt: '생성 답변에 참고한 가이드 [G1][G2][G3] 출처가 표시된 모습' },
  { number: '03', title: '생성하기', body: '규칙을 반영한 코드가 실시간으로 작성돼요.', image: '/landing/step-03-generate.png', imageAlt: '가이드 규칙을 반영해 생성된 React 코드' },
  { number: '04', title: '검사하고 고치기', body: '접근성 위반을 찾아 AI가 고치고 다시 검사해요.', image: '/landing/step-04-fix.png', imageAlt: '접근성 검사에서 위반을 찾아 수정하기 버튼으로 고치는 모습' },
]

export const capabilities = [
  { icon: Braces, title: '가이드 기반 생성', body: '업로드한 디자인 가이드의 토큰과 규칙을 따라 코드를 만들어요. 어떤 규칙을 참고했는지 출처도 보여 줘요.' },
  { icon: MessageSquareText, title: '대화로 다듬기', body: "'에러 상태도 추가해 줘'처럼 이어서 요청하고, 버전별 변경 내용을 비교할 수 있어요." },
  { icon: Accessibility, title: '접근성 자동 검사', body: 'axe-core로 WCAG 기준 위반을 찾고, AI 수정 전후 점수를 비교해요.' },
]
