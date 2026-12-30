# 삭제 확인 모달 닫기(X) 버튼 위치 수정 (#164)

| Before | After |
|---|---|
| ![](before.png) | ![](after.png) |

`features/guides/guides-page.tsx`의 삭제 확인 `Dialog`는 shadcn 기본 닫기
버튼을 끄고(`showCloseButton={false}`, #71에서 중복 방지 목적) 커스텀 X
버튼을 직접 그리는데, 이 버튼의 오프셋이 `right-4 top-4`로 돼 있어 shadcn
기본 닫기 버튼의 `top-2 right-2`보다 더 안쪽으로 들어가 있었다. 그 결과
제목 텍스트 줄과 나란하지 않고 설명 텍스트 쪽으로 처져 보였다 — 오프셋을
`top-2 right-2`로 맞춰 제목과 같은 높이에 정렬되도록 수정했다.
