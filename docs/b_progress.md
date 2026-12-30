# 카드 21 (교육용 블랙잭) — 진행 기록 (Progress)

## 진행 내역

| 날짜 | 작업 내용 | 변경 파일 | 테스트 결과 / 다음 작업 |
|---|---|---|---|
| 2026-12-22 | 26장: 게임 규칙과 개발 시나리오로 기획서 작성 | docs/b_plan.md | - / 기능 명세서 작성 |
| 2026-12-22 | 기능 명세서 작성 (B01~B10, 상태 설계, UI, 테스트 체크리스트) | docs/b_spec.md | - / 27장 덱 생성·셔플·합계 구현 |
| 2026-12-22 | 27장: 덱 생성(makeDeck), Fisher–Yates 셔플(shuffle), 합계 계산(total) 구현. 교재 로직 그대로 두고 줄 나눔과 주석만 추가 | games/blackjack/script.js | B01·B02 52장·고유 52장 통과, B03 A+K=21, A+A+9=21, A+A=12, K+Q+2=22, A+6=17 통과 (Node.js로 실행) / 28장 HTML·CSS 화면 |
| 2026-12-24 | 28장: 화면(index.html)과 디자인(style.css). 버튼 최소 높이 44px, 비활성 버튼 흐리게 표시 추가 | games/blackjack/index.html, style.css | 412px·1024px 화면 캡처로 카드·버튼 배치 확인 / 29장 |
| 2026-12-24 | 29장: Hit·Stand·딜러 17 규칙·승패 판정. 판정은 judge 함수로 분리, 종료 시 포커스를 새 게임 버튼으로 이동 | games/blackjack/script.js | 아래 30장 테스트에 포함 / 30장 |
| 2026-12-24 | 30장: 플레이어 합계 항상 표시, 딜러 합계는 종료 후에만 표시 (h2 안에 player-total, dealer-total 추가) | games/blackjack/index.html, script.js, docs/b_spec.md | 명세서 테스트 B04~B10 24개 통과 (Node.js 가짜 DOM으로 버스트, 딜러 16/17/A+6, 동점, 딜러 버스트, 종료 후 조작, 진행 중 새 게임 확인). 화면 크기별 확인과 실제 키보드 조작은 35장에서 / 테트리스 22장 |
| 2026-12-24 | 34장: 공통 홈 링크(← 오락실 홈) 추가 | games/blackjack/index.html, style.css | 링크 경로 일치, 360px 화면에서 표시 확인 / 35장 반응형 점검 완료 |
| 2026-12-28 | 46장: 게임 종료 후 별명 입력·기록 저장 (연승 기록). 공통 `lib/scores.js`(saveScore·topScores), `lib/save-box.js`·`.css` 사용. 게임 코드는 그대로 두고 신호(score:ready, score:reset)만 추가 | games/blackjack/index.html, script.js, docs/b_plan.md, docs/b_spec.md | headless Chrome 검사 통과 (승리 +1, 무승부 유지, 패배·버스트·진행 중 새 게임에서 연승 종료와 저장 안내, 연승 0 패배는 안내 없음). anon으로 잘못된 점수·수정·삭제 시도 모두 거부 확인. 실제 저장은 사용자가 직접 확인 예정 / 47장 TOP 5 랭킹 |
| 2026-12-30 | 팝 테마 적용: 코발트 파랑 배경·장식, 크림색 게임기 틀(.console/.screen), 스티커 버튼, 픽셀 글꼴(갈무리). 녹색 카드 테이블을 게임기 화면으로, Hit·Stand·새 게임을 스티커 버튼으로. 게임 JS는 그대로 | games/blackjack/index.html, style.css | 화면 검사 통과, 연승·저장 흐름 11개 통과 / - |

## 오류 및 수정

| 날짜 | 증상 | 원인 | 수정 내용 |
|---|---|---|---|
