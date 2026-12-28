// 46장: 게임이 끝난 뒤 별명을 받아 점수를 저장하는 칸 (세 게임 공통)
// 게임 코드는 신호 두 개만 보낸다.
//   "score:ready"  저장할 점수가 생김  detail: { score, text, focus }
//   "score:reset"  저장 칸 닫기
// 이 파일을 불러오지 못해도 게임은 그대로 동작한다.
import { saveScore } from "./scores.js";

export function mountSaveBox(game) {
  const box = document.querySelector("#save-box");
  const input = document.querySelector("#nickname");
  const button = document.querySelector("#save-score");
  const status = document.querySelector("#save-status");

  let pending = null; // 저장할 기록 { score, text }
  let saved = false; // 이 기록을 이미 저장했는지

  document.addEventListener("score:ready", (e) => {
    pending = e.detail;
    saved = false;
    box.hidden = false;
    button.disabled = false;
    status.textContent = `${pending.text} 기록을 저장할 수 있어요.`;
    if (e.detail.focus) input.focus();
  });

  document.addEventListener("score:reset", () => {
    pending = null;
    box.hidden = true;
    status.textContent = "";
  });

  button.addEventListener("click", async () => {
    if (saved || !pending || button.disabled) return; // 중복 저장 방지
    button.disabled = true;
    status.textContent = "저장 중…";
    try {
      await saveScore(input.value, game, pending.score);
      saved = true;
      status.textContent = `저장했어요! (${input.value.trim()} · ${pending.text})`;
    } catch (err) {
      button.disabled = false; // 실패하면 다시 시도할 수 있게
      status.textContent = "저장 실패: " + err.message;
    }
  });

  // 별명 입력 후 Enter로도 저장
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") button.click();
  });
}
