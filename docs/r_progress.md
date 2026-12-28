# 캠퍼스 가위바위보 — 진행 기록 (Progress)

## 진행 내역

| 날짜 | 작업 내용 | 변경 파일 | 테스트 결과 / 다음 작업 |
|---|---|---|---|
| 2026-12-22 | 보충 실습 준비: 교재 수정본 기획서·명세서를 docs에 배치 | docs/r_plan.md, docs/r_spec.md | - / Step 1 기획서 검토 |
| 2026-12-22 | Step 1: 기획서 검토. 모호한 점 4가지 확인, 개발 환경 표기 수정 (Antigravity IDE, Gemini → Claude Code) | docs/r_plan.md | 5번째 판정 후 결과 표시는 명세서 기준, 진행 중 재시작 불가는 유지, 홈 링크는 34장에서 처리 / Step 2 명세서 검토 |
| 2026-12-22 | Step 2: 명세서 검토 후 3가지 반영 (R03 잘못된 입력 null 처리, ready 상태에서 시작 영역만 표시, R09 포커스 이동) | docs/r_spec.md | 판정·최종 결과는 독립 함수로 만들어 Console에서 테스트 예정 / Step 3 UI·UX 설계 |
| 2026-12-24 | Step 3~4: 명세서의 화면 흐름(ready → choosing → review/finished)과 버튼 상태표, 와이어프레임 확인. 수정 대상은 games/rps 3개 파일로 한정 | - | 다른 게임 파일 변경 없음 / Step 5 |
| 2026-12-24 | Step 5: HTML 화면 뼈대 (시작 화면, 제목·라운드, 점수판, 대결 카드, 결과 문구 aria-live, 선택 버튼 3개, 다음 라운드·재시작) | games/rps/index.html | 아래 Step 8에 포함 / Step 6 |
| 2026-12-24 | Step 6: 디자인 시스템 색상, 버튼 44px·모서리 12px, 비활성·포커스 스타일, 768px 이상 PC 배치, 보드 최대 폭 800px | games/rps/style.css | 360px·1024px 화면 캡처로 와이어프레임과 일치 확인 / Step 7 |
| 2026-12-24 | Step 7: 상태 관리(state), R01~R08 구현. 판정 judge, 최종 판정 finalResult 독립 함수. 시작·다음·판정·재시작 후 포커스 이동(R09) | games/rps/script.js | 아래 Step 8 / Step 8 |
| 2026-12-24 | Step 8: 명세서 테스트 체크리스트 실행 | - | 31개 통과 (Node.js 가짜 DOM, 컴퓨터 선택은 테스트 안에서만 고정): 시작 1/5·0점, 선택 표시, 3회 연타 시 1회 반영, 9가지 조합, 잘못된 값 무시, 판정 후 자동 이동 없음, 다음 연타 1회 증가, 진행 중 재시작 불가, 3승2패/1승4패/2승2패1무/5무 최종 판정, 종료 후 조작 무시, 재시작 초기화, 60회 컴퓨터 선택 세 값 모두 등장, 포커스 이동. 실제 키보드 Tab·Enter 조작과 412·768px 확인은 35장에서 / 31장 오락실 통합 |
| 2026-12-24 | 34장: 공통 홈 링크(← 오락실 홈) 추가 | games/rps/index.html, style.css | 링크 경로 일치, 360px 화면에서 표시 확인 / 35장 반응형 점검 완료 |
| 2026-12-28 | 46장: 게임 종료 후 별명 입력·기록 저장 (이긴 횟수 0~5). 공통 `lib/scores.js`(saveScore·topScores), `lib/save-box.js`·`.css` 사용. 게임 코드는 그대로 두고 신호(score:ready, score:reset)만 추가 | games/rps/index.html, script.js, docs/r_plan.md, docs/r_spec.md | headless Chrome 검사 통과 (1~4라운드 숨김, 3승1패1무 → 3승 안내, 포커스 재시작 유지, 재시작 시 닫힘). anon으로 잘못된 점수·수정·삭제 시도 모두 거부 확인. 실제 저장은 사용자가 직접 확인 예정 / 47장 TOP 5 랭킹 |

## 오류 및 수정

| 날짜 | 증상 | 원인 | 수정 내용 |
|---|---|---|---|
