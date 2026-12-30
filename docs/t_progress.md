# 테트리스 — 진행 기록 (Progress)

## 진행 내역

| 날짜 | 작업 내용 | 변경 파일 | 테스트 결과 / 다음 작업 |
|---|---|---|---|
| 2026-12-22 | 21장: 게임 규칙, 데이터 구조, 조작, 충돌·줄 삭제·게임 오버 조건으로 기획서 작성 | docs/t_plan.md | - / 기능 명세서 작성 |
| 2026-12-22 | 기능 명세서 작성 (T01~T14, 상태 설계, UI, 테스트 체크리스트) | docs/t_spec.md | - / 22장 Canvas 화면과 블록 데이터 구현 |
| 2026-12-24 | 22장: Canvas 화면, 보드 배열, 블록 7종, 그리기. 교재 로직 그대로 두고 줄 나눔·주석 추가. 첫 블록도 무작위로 생성 | games/tetris/index.html, style.css, script.js | 아래 25장 테스트에 포함 / 23장 |
| 2026-12-24 | 23장: 충돌 검사(collide), 이동(move), 단순 회전(rotate), 방향키 조작 | games/tetris/script.js | 아래 25장 테스트에 포함 / 24장 |
| 2026-12-24 | 24장: 바닥 고정, 줄 삭제, 점수·레벨·하강 속도, 자동 하강 타이머. 점수 표시는 처음부터 "점수 0 / 레벨 1" | games/tetris/script.js | 아래 25장 테스트에 포함 / 25장 |
| 2026-12-24 | 25장: 게임 오버 후 조작 차단, 재시작(타이머 정리), 모바일 버튼(left·right·down·rotate, move·rotate 재사용) | games/tetris/index.html, style.css, script.js | 명세서 테스트 T01~T13 27개 통과 (Node.js 가짜 DOM·타이머: 벽·바닥·고정 블록 충돌, 회전 취소, 고정, 1·2줄 삭제, 레벨 2 속도, 게임 오버, 재시작 3번 연타 시 타이머 1개, 방향키·버튼). 360px·1024px 화면 캡처로 보드·버튼 잘림 없음 확인 / 가위바위보 Step 3 |
| 2026-12-24 | 34장: 공통 홈 링크(← 오락실 홈) 추가 | games/tetris/index.html, style.css | 링크 경로 일치, 360px 화면에서 표시 확인 / 35장 반응형 점검 완료 |
| 2026-12-24 | 36장: localStorage 최고 점수(saveBest). 시작할 때 불러오고 줄 삭제로 점수가 오른 직후 저장, "점수 N / 레벨 M / 최고 B"로 표시. 점수 계산은 그대로, 저장 실패 시에도 게임 계속 | games/tetris/script.js, index.html, docs/t_plan.md, docs/t_spec.md | 34개 통과 (기존 27 + 36장 7: saveBest(100)→100·saveBest(50)→100, 저장된 300 표시, 400점 경신 시 화면·저장소 갱신, 재시작 후 유지, 저장 차단·localStorage 없음에서도 정상). 실제 Chrome에서 저장된 777을 읽어 표시 확인 / 37장 |
| 2026-12-28 | 46장: 게임 종료 후 별명 입력·기록 저장 (게임 오버 시점 점수). 공통 `lib/scores.js`(saveScore·topScores), `lib/save-box.js`·`.css` 사용. 게임 코드는 그대로 두고 신호(score:ready, score:reset)만 추가 | games/tetris/index.html, script.js, style.css | headless Chrome 검사 통과 (게임 오버 → 저장 칸·300점 안내, 빈 별명 거부, 재시작 시 닫힘, CDN 차단 시에도 게임 진행). anon으로 잘못된 점수·수정·삭제 시도 모두 거부 확인. 실제 저장은 사용자가 직접 확인 예정 / 47장 TOP 5 랭킹 |
| 2026-12-30 | 팝 테마 적용: 코발트 파랑 배경·장식, 크림색 게임기 틀(.console/.screen), 스티커 버튼, 픽셀 글꼴(갈무리). 캔버스를 게임기 화면 안에, 조작 버튼을 스티커 버튼으로. 블록 7종에 서로 다른 색. 게임 JS는 그대로 (예외: 블록 색 — spawn에서 piece.color, 고정 시 색 번호 저장, draw에서 COLORS[v]) | games/tetris/index.html, style.css, script.js, docs/t_plan.md, docs/t_spec.md | 블록 색 검사 6개(고정 칸 색 번호, 캔버스 색, 색이 섞인 줄 삭제, 360px 보드 폭 ≥ 220px) 통과, 저장 흐름 5개 통과 / - |

## 테스트 메모

- headless Chrome은 창 너비를 약 500px 아래로 줄이지 못한다. 360px 확인은 360px 너비 iframe 안에 페이지를 넣어 캡처했다.

## 오류 및 수정

| 날짜 | 증상 | 원인 | 수정 내용 |
|---|---|---|---|
