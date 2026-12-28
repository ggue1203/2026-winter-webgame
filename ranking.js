// 47장: 게임별 TOP 5 랭킹
import { topScores } from "./lib/scores.js";

const game = document.querySelector("#game");
const list = document.querySelector("#list");
const status = document.querySelector("#status");

// 게임마다 점수의 뜻이 달라서 단위를 붙여 보여 준다
const UNIT = {
  rps: (n) => `${n}승`,
  tetris: (n) => `${n}점`,
  blackjack: (n) => `연승 ${n}회`,
};

let request = 0; // 게임을 빠르게 바꿨을 때 늦게 도착한 예전 결과를 버리기 위한 번호

async function load() {
  const id = ++request;
  const selected = game.value;
  list.replaceChildren();
  status.textContent = "불러오는 중…";
  try {
    const rows = await topScores(selected);
    if (id !== request) return; // 그사이 다른 게임을 골랐으면 무시
    for (const row of rows) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      const score = document.createElement("span");
      name.className = "name";
      score.className = "score";
      name.textContent = row.nickname; // 별명은 textContent로 넣어 HTML로 해석되지 않게
      score.textContent = UNIT[selected](row.score);
      li.append(name, score);
      list.append(li);
    }
    status.textContent = rows.length ? "" : "아직 기록이 없어요.";
  } catch (e) {
    if (id === request) status.textContent = "조회 실패: " + e.message;
  }
}

game.addEventListener("change", load);
document.querySelector("#refresh").addEventListener("click", load);
load();
