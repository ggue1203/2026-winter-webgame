// 캠퍼스 가위바위보: 명세서 docs/r_spec.md (R01~R09)

const CHOICES = ["가위", "바위", "보"];
const BEATS = { 가위: "보", 바위: "가위", 보: "바위" }; // 왼쪽이 오른쪽을 이긴다
const MAX_ROUND = 5;
const RESULT_CLASS = { 승리: "win", 패배: "lose", 무승부: "draw" };

// ===== 상태 (r_spec.md 3장) =====
let state = "ready"; // ready → choosing → judging → review / finished
let round = 1;
let wins = 0;
let losses = 0;
let draws = 0;
let playerChoice = null;
let computerChoice = null;
let result = "";

// ===== 화면 요소 =====
const startScreen = document.querySelector("#start-screen");
const gameScreen = document.querySelector("#game-screen");
const roundText = document.querySelector("#round");
const message = document.querySelector("#message");
const startButton = document.querySelector("#start");
const nextButton = document.querySelector("#next");
const restartButton = document.querySelector("#restart");
const choiceButtons = {
  가위: document.querySelector("#scissors"),
  바위: document.querySelector("#rock"),
  보: document.querySelector("#paper"),
};

// ===== 판정 함수 (Console에서 직접 테스트 가능) =====
// R03: 9가지 규칙. 잘못된 입력이면 null
function judge(player, computer) {
  if (!CHOICES.includes(player) || !CHOICES.includes(computer)) return null;
  if (player === computer) return "무승부";
  return BEATS[player] === computer ? "승리" : "패배";
}

// R06: 최종 판정
function finalResult(winCount, lossCount) {
  if (winCount > lossCount) return "승리";
  if (winCount < lossCount) return "패배";
  return "무승부";
}

// R02: 세 가지 중 같은 확률로 하나
function randomChoice() {
  return CHOICES[Math.floor(Math.random() * CHOICES.length)];
}

// ===== 화면 갱신 =====
function render() {
  const playing = state !== "ready";
  startScreen.hidden = playing;
  gameScreen.hidden = !playing;
  roundText.hidden = !playing;
  roundText.textContent = `${round} / ${MAX_ROUND}`;

  document.querySelector("#wins").textContent = wins;
  document.querySelector("#losses").textContent = losses;
  document.querySelector("#draws").textContent = draws;
  document.querySelector("#player-choice").textContent = playerChoice ?? "?";
  document.querySelector("#computer-choice").textContent = computerChoice ?? "?";

  // 버튼 상태표 (r_spec.md 3장)
  for (const button of Object.values(choiceButtons)) {
    button.disabled = state !== "choosing";
  }
  nextButton.disabled = state !== "review";
  restartButton.disabled = state !== "finished";

  // 결과 문구와 색상
  if (state === "review") {
    message.textContent = `${result}! 다음 라운드를 눌러 주세요.`;
    message.className = RESULT_CLASS[result];
  } else if (state === "finished") {
    const final = finalResult(wins, losses);
    message.textContent = `마지막 라운드 ${result} · 최종 결과: ${final}!`;
    message.className = RESULT_CLASS[final];
  } else {
    message.textContent = "가위, 바위, 보를 선택!";
    message.className = "";
  }
}

// ===== 동작 =====
// R07 시작 / R04 재시작 공통: 모든 값을 초기화하고 1라운드 선택 대기
function resetGame() {
  document.dispatchEvent(new CustomEvent("score:reset")); // 46장: 저장 칸 닫기
  round = 1;
  wins = 0;
  losses = 0;
  draws = 0;
  playerChoice = null;
  computerChoice = null;
  result = "";
  state = "choosing";
  render();
  choiceButtons.가위.focus();
}

// R07: 시작 화면에서만
function startGame() {
  if (state !== "ready") return;
  resetGame();
}

// R04: 종료 상태에서만
function restartGame() {
  if (state !== "finished") return;
  resetGame();
}

// R01~R03, R05, R06: 선택 → 컴퓨터 선택 → 판정 → 점수 반영
function choose(choice) {
  if (state !== "choosing") return; // 중복 클릭 방지
  if (!CHOICES.includes(choice)) return; // 잘못된 입력은 무시
  state = "judging";
  playerChoice = choice;
  computerChoice = randomChoice();
  result = judge(playerChoice, computerChoice);
  if (result === "승리") wins++;
  else if (result === "패배") losses++;
  else draws++;
  state = round === MAX_ROUND ? "finished" : "review";
  render();
  if (state === "finished") {
    // 46장: 이긴 횟수(0~5)를 저장할 수 있게 알림
    document.dispatchEvent(new CustomEvent("score:ready", { detail: { score: wins, text: `${wins}승` } }));
  }
  (state === "finished" ? restartButton : nextButton).focus();
}

// R08: 결과 확인 상태(1~4라운드)에서만
function nextRound() {
  if (state !== "review") return;
  round++;
  playerChoice = null;
  computerChoice = null;
  result = "";
  state = "choosing";
  render();
  choiceButtons.가위.focus();
}

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", restartGame);
nextButton.addEventListener("click", nextRound);
for (const [choice, button] of Object.entries(choiceButtons)) {
  button.addEventListener("click", () => choose(choice));
}
render();
