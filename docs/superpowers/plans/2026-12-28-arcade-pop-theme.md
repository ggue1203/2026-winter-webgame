# 아케이드 오락실 팝 테마 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈·랭킹·대기방·세 게임을 코발트 파랑 + 크림색 게임기 틀 + 픽셀 글꼴 + 스티커 장식의 하나의 오락실 테마로 통일한다.

**Architecture:** 공통 `theme/theme.css`(색 변수, 글꼴, 배경 장식, 부품 클래스)를 모든 화면이 가장 먼저 불러오고, 화면별 CSS는 그 위에 필요한 것만 덧붙인다. 게임은 바깥을 감싸는 `.console` 틀만 HTML에 추가하고 JS는 건드리지 않는다(테트리스 블록 색만 예외). 검증은 저장소 밖 검사 페이지(headless Chrome)로 한다.

**Tech Stack:** HTML, CSS, SVG. 글꼴 Galmuri11-Bold(OFL). 검사는 headless Chrome + Python.

**Spec:** `docs/superpowers/specs/2026-12-28-arcade-pop-theme-design.md`

## Global Constraints

- 외부 CSS 라이브러리·빌드 없음. 글꼴 파일은 저장소 안 `theme/fonts/`.
- 바꾸지 않는 파일: `lib/*.js`, `ranking.js`, `lobby.js`, `games/rps/script.js`, `games/blackjack/script.js`. `games/tetris/script.js`는 블록 색 부분만.
- JS가 쓰는 id·구조는 그대로. 바깥 감싸기 요소만 추가.
- 색 변수(시작값): `--blue #2f62d8`, `--ink #1d1a2e`, `--cream #f5ecd8`, `--cream-dark #dccfb2`, `--yellow #ffd23f`, `--pink #ff5fa2`, `--orange #ff8a3d`, `--green #3ddc84`, `--red #ff4d4d`, `--mint #5ce1e6`.
- 글꼴: 제목·버튼·점수판·라벨은 `"Galmuri11", system-ui`, 긴 문장·입력 칸은 `system-ui`.
- 버튼 최소 높이 44px, 포커스는 3px `--yellow` 바깥선 + `--ink` 안쪽선, 글자 대비 4.5:1 이상(큰 글씨 3:1), `prefers-reduced-motion: reduce`면 애니메이션 없음.
- 360·768·1024px에서 가로 스크롤 없음.
- 제외 화면: `profile.html`, `about.html`, `connection.html`.
- 커밋은 사용자 최종 확인 뒤 한 번 (Task 8).
- 검사 페이지는 저장소 밖 `scratchpad/site/`(저장소를 `web-arcade`로 심볼릭 링크)에서 `python3 -m http.server 8001`로 띄운다. 기존 검사: `harness3.html`(세 게임 저장 흐름 23개), `rank.html`(랭킹 7개), `lobby-test.html`(대기방 6개, `slow_server.py`로 실제 시간 실행).

## Review Focus

1. **`[hidden]` 무력화**: 테마가 `.btn`, `section` 등에 `display`를 주면 `hidden` 속성이 풀려 숨겨야 할 저장 칸·시작 화면이 보인다. → Task 1 `theme.css`에 `[hidden]{display:none !important}`, Task 3·6·7에서 기존 검사로 숨김 확인
2. **픽셀 글꼴에 없는 글자**: 제목 등 눈에 띄는 곳에서 한 글자만 다른 글꼴로 보인다. → Task 1 글자 확인 단계
3. **파란 배경 위 글자와 장식이 겹침**: 장식 위 흰 글자가 안 읽힌다. → Task 1 `.on-blue` 글자에 `--ink` 그림자, Task 4·8 캡처 확인
4. **360px에서 테트리스 캔버스가 너무 작아짐**: 틀 여백 때문에 보드가 손가락으로 보기 어려워진다. → Task 7에서 360px 캔버스 표시 폭 ≥ 220px 확인
5. **크림·녹색 배경에서 포커스가 안 보임**: → Task 1 검사에서 버튼·링크·입력 칸의 포커스 바깥선 색이 `--yellow`이고 안쪽선이 있는지 확인

---

### Task 1: 테마 기반 (`theme/`)

**Files:**
- Create: `theme/theme.css`, `theme/decor.svg`, `theme/fonts/Galmuri11-Bold.woff2`, `theme/fonts/OFL.txt`
- Test: `scratchpad/site/theme-check.html` (저장소 밖)

**Interfaces:**
- Produces (클래스·변수, 이후 모든 Task가 사용):
  - 변수: Global Constraints의 10색 + `--font-pixel: "Galmuri11", system-ui, sans-serif`
  - `body` 기본: `--blue` 배경 + `url(decor.svg)` 반복, 글자 흰색 `system-ui`
  - `.on-blue`(파란 배경 위 글자, `--ink` 그림자), `.pixel-title`, `.tagline`(깜빡임 애니메이션 `blink`), `.btn`, `.btn-pink`, `.btn-ghost`, `.panel`, `.console`, `.console-label`, `.screen`, `.home-chip`, `.field`(입력 칸)
  - `[hidden]{display:none !important}`, 공통 포커스 규칙, `@media (prefers-reduced-motion: reduce)`

- [ ] **Step 1: 검사 페이지 작성** — `theme-check.html`: `/web-arcade/theme/theme.css`를 불러오고 `.pixel-title`, `.tagline`, `.btn`, `.btn-pink`, `.btn-ghost`, `.panel` 안 글자, `.console` > `.screen`, `.field`, `.home-chip`을 하나씩 배치. 확인 항목:
  - `document.fonts.check('16px Galmuri11')` → true
  - 대비 4.5 이상: `.btn` 글자/배경, `.btn-pink` 글자/배경, `.panel` 글자/`--cream`, `.on-blue` 흰 글자/`--blue`, `.field` 글자/배경 (계산식: WCAG 상대 휘도)
  - `.btn` 높이 ≥ 44px, `.field` 높이 ≥ 44px
  - `.btn`, `.home-chip`, `.field`에 포커스를 줬을 때 `outline-color`가 `--yellow` 값, `box-shadow`에 `--ink` 포함
  - `hidden` 속성을 준 `.btn`이 `display: none`
  - `.tagline`의 `animation-name`이 `blink` (일반 실행), `none` (`--force-prefers-reduced-motion`으로 실행)
- [ ] **Step 2: 실행해서 실패 확인** — Run: headless Chrome `--dump-dom http://127.0.0.1:8001/theme-check.html` / Expected: theme.css가 없어 FAIL
- [ ] **Step 3: 글꼴 받기** — jsDelivr `galmuri@2.40.3/dist/Galmuri11-Bold.woff2`, `dist/LICENSE.txt` → `theme/fonts/Galmuri11-Bold.woff2`, `theme/fonts/OFL.txt`
- [ ] **Step 4: 글자 확인** — 6개 화면 HTML(`index.html`, `ranking.html`, `lobby.html`, `games/*/index.html`)과 `lib/save-box.js`의 한글·영문 글자를 모아 글꼴 cmap에 있는지 검사(scratchpad 가상환경의 fontTools). 빠진 글자 목록 출력. 제목·버튼에 쓰는 글자가 빠졌으면 `Galmuri11.woff2`로 바꾼다
- [ ] **Step 5: `theme/theme.css`, `theme/decor.svg` 작성** — 6.4·6.6 그대로. `decor.svg`는 600×600, 별 4~5·반짝이 3~4·꼬불이 3·색종이 6~8, `pointer-events` 영향 없음(배경 이미지). 360px 이하 `background-size: 360px`
- [ ] **Step 6: 실행해서 통과 확인** — Run: Step 2 명령 + `--force-prefers-reduced-motion` 한 번 더 / Expected: 전부 PASS

---

### Task 2: 홈 (`index.html`, `arcade.css`)

**Files:** Modify: `index.html`, `arcade.css`

**Interfaces:** Consumes Task 1 클래스. Produces: 없음

- [ ] **Step 1:** `index.html` head에 `theme/theme.css`를 `arcade.css` 앞에 추가. 헤더를 `.pixel-title`("아케이드 오락실") + `.tagline`("INSERT COIN & PRESS START!")로, 게임 카드 3개를 작은 `.console` 카드(안에 `.screen` + 아이콘, 이름, 설명, "▶ PLAY")로, 랭킹·대기방 링크를 `.btn`·`.btn-pink`로. 카드 `href` 3개, `ranking.html`, `lobby.html` 링크는 그대로
- [ ] **Step 2:** `arcade.css`는 홈 전용 배치(카드 grid, 카드 안 화면 색: rps·tetris `#0f172a`, blackjack `#164e43`)만 남기고 나머지 제거
- [ ] **Step 3: 확인** — 360·768·1024px 가로 스크롤 없음, 링크 5개(`games/rps/index.html`, `games/tetris/index.html`, `games/blackjack/index.html`, `ranking.html`, `lobby.html`) 존재, 캡처 360·1024

---

### Task 3: 카드 21 (`games/blackjack/`)

**Files:** Modify: `games/blackjack/index.html`, `games/blackjack/style.css`

- [ ] **Step 1:** head에 `../../theme/theme.css`를 가장 먼저. "← 오락실 홈"을 `.home-chip`으로. `<main>` 내용을 `.console` > `.console-label`("카드 21") + `.screen`(녹색 테이블: 딜러·플레이어·결과·연승) + 버튼 줄(Hit·Stand·새 게임에 `.btn`, 새 게임은 `.btn-pink`) + 저장 칸으로 감싼다. 모든 id 그대로
- [ ] **Step 2:** `style.css`: 화면 안 녹색 펠트(`#164e43`), 카드는 흰색 + 3px `--ink` 테두리 + 그림자, 빨간 무늬 유지. 기존 기본 버튼 규칙 제거
- [ ] **Step 3: 확인** — `harness3.html`의 블랙잭 11개 PASS, 360·768·1024 가로 스크롤 없음, 캡처 360·1024

---

### Task 4: 시안 확인 (사용자)

- [ ] **Step 1:** 홈·카드 21의 360·1024 캡처를 사용자에게 보여 주고 색·글꼴·장식·틀에 대한 반응을 받는다. **여기서 멈추고 답을 기다린다** (설계 8장의 시안 단계).
- [ ] **Step 2:** 반응을 `theme.css`·`decor.svg`에 반영하고 Task 1 검사와 Task 3 검사를 다시 통과시킨다. 반영 내용은 ledger에 기록

---

### Task 5: 랭킹·대기방 (`ranking.html`, `lobby.html`)

**Files:** Modify: `ranking.html`, `lobby.html` (안쪽 `<style>` 블록을 테마 클래스로 대체)

- [ ] **Step 1:** 두 화면에 `theme/theme.css`, `.home-chip`, 제목 `.pixel-title`(작게), 내용 `.panel`, 버튼 `.btn`(대기방 퇴장은 `.btn-ghost`), 입력·선택 상자 `.field`. 랭킹 `li:nth-child(1..3)::marker`를 금 `#ffd23f`·은 `#c7ccd6`·동 `#e0995e` 굵게
- [ ] **Step 2: 확인** — `rank.html` 7개 PASS, `lobby-test.html` 6개 PASS(`slow_server.py`로 실제 시간), 가로 스크롤 없음, 캡처

---

### Task 6: 가위바위보 (`games/rps/`)

**Files:** Modify: `games/rps/index.html`, `games/rps/style.css`

- [ ] **Step 1:** 테마 불러오기, `.home-chip`, `.board`를 `.console` + `.console-label` + `.screen` 구조로 감싸기. 선택 버튼 글자를 `✌️ 가위`, `✊ 바위`, `✋ 보`로(id 그대로). 버튼 `.btn`, 재시작 `.btn-pink`
- [ ] **Step 2:** `style.css`는 화면 안(점수판·대결 카드·결과 색)만 남기고 버튼·배경 규칙은 테마로
- [ ] **Step 3: 확인** — `harness3.html`의 가위바위보 7개 PASS(시작 화면·게임 화면 `hidden` 전환 포함), 가로 스크롤 없음, 캡처

---

### Task 7: 테트리스 (`games/tetris/`, 블록 색)

**Files:** Modify: `games/tetris/index.html`, `games/tetris/style.css`, `games/tetris/script.js`
- Test: `scratchpad/site/tetris-color.html`

**Interfaces:** `script.js` 안에서만: `COLORS: string[]`(길이 8, 0번은 빈칸이라 사용 안 함, 1~7번은 `shapes` 순서 I O T L J S Z의 색), `piece.color: number`(1~7), 보드 칸 값 = 0 또는 1~7, `cell(x, y, color)`

- [ ] **Step 1: 실패하는 검사 작성** — `tetris-color.html`: iframe에서 `piece`를 O 블록으로 바꾸고 바닥까지 `tick()`. 확인: 고정된 칸 값이 `shapes.indexOf(piece.shape)+1`(O면 2), 다른 블록 두 개를 고정하면 서로 다른 값, 맨 아래 줄을 서로 다른 값으로 꽉 채운 뒤 `clearLines()` → 줄 삭제·점수 100, 캔버스 해당 칸 픽셀 색이 `COLORS[값]`
- [ ] **Step 2: 실행해서 실패 확인** — Expected: 고정 칸 값이 1이라 FAIL
- [ ] **Step 3: `script.js` 수정** — `spawn()`에서 `piece.color` 지정, 고정할 때 `board[..] = piece.color`, `draw()`에서 보드 칸은 `COLORS[v]`, 현재 블록은 `COLORS[piece.color]`. 색: I `#5ce1e6`, O `#ffd23f`, T `#b57cff`, L `#ff8a3d`, J `#2f62d8`, S `#3ddc84`, Z `#ff4d4d`
- [ ] **Step 4:** HTML·CSS: 테마 불러오기, `.home-chip`, `.console` + `.console-label` + `.screen`(캔버스), 조작 버튼 `.btn`, 재시작 `.btn-pink`
- [ ] **Step 5: 확인** — `tetris-color.html` PASS, `harness3.html` 테트리스 5개 PASS, 360px에서 캔버스 표시 폭 ≥ 220px, 가로 스크롤 없음, 캡처

---

### Task 8: 저장 칸·최종 검증·기록·커밋

**Files:** Modify: `lib/save-box.css`, `docs/arcade-plan.md`, `docs/*_progress.md`

- [ ] **Step 1:** `lib/save-box.css`: 입력 칸은 `.field`와 같은 모양, 버튼은 `.btn`과 같은 모양(HTML에 클래스 추가 없이 `.save-box input`, `.save-box button` 선택자로)
- [ ] **Step 2: 전체 검증** — Task 1 검사(일반·움직임 줄이기), `harness3.html` 23개, `rank.html` 7개, `lobby-test.html` 6개, `tetris-color.html`, 6화면 × 360·768·1024 가로 스크롤 0, 6화면 × 360·1024 캡처
- [ ] **Step 3:** 진행 기록 작성 (arcade-plan, 세 게임 progress)
- [ ] **Step 4:** 캡처를 사용자에게 보여 주고 확인받은 뒤 커밋·push
