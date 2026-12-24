// 카드 덱 만들기: 무늬 4종 × 숫자 13종 = 52장
function makeDeck() {
  const suits = ["♠", "♥", "♦", "♣"];
  const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  return suits.flatMap((suit) => ranks.map((rank) => ({ suit, rank })));
}

// Fisher–Yates 셔플: 뒤에서부터 임의 위치의 카드와 자리를 바꾼다
function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// 카드 합계: A는 11로 더하고, 21을 넘으면 A를 하나씩 1로 바꾼다
function total(hand) {
  let sum = 0;
  let aces = 0;
  for (const card of hand) {
    if (card.rank === "A") {
      sum += 11;
      aces++;
    } else if (["J", "Q", "K"].includes(card.rank)) {
      sum += 10;
    } else {
      sum += Number(card.rank);
    }
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

// 확인용: 조건이 틀리면 Console에 "Assertion failed"가 표시된다
console.assert(makeDeck().length === 52);
console.assert(total([{ rank: "A" }, { rank: "K" }]) === 21);
console.assert(total([{ rank: "A" }, { rank: "A" }, { rank: "9" }]) === 21);

// ===== 29장: 게임 진행 =====
let deck = [];
let player = [];
let dealer = [];
let done = false; // 게임이 끝났는지 여부

const hitButton = document.querySelector("#hit");
const standButton = document.querySelector("#stand");
const newButton = document.querySelector("#new");
const resultText = document.querySelector("#result");

// 카드 목록을 화면에 그린다. hide가 true면 두 번째 카드를 "?"로 숨긴다
function showHand(id, hand, hide = false) {
  const area = document.querySelector(id);
  area.replaceChildren();
  hand.forEach((card, i) => {
    const hidden = hide && i === 1;
    const span = document.createElement("span");
    span.className = "card";
    if (!hidden && ["♥", "♦"].includes(card.suit)) {
      span.classList.add("red");
    }
    span.textContent = hidden ? "?" : card.rank + card.suit;
    area.append(span);
  });
}

// 현재 상태를 화면에 반영한다 (30장: 합계 표시 포함)
function render() {
  showHand("#player", player);
  showHand("#dealer", dealer, !done);
  document.querySelector("#player-total").textContent = `(합계 ${total(player)})`;
  // 진행 중에는 딜러 합계를 보여 주지 않는다 (숨은 카드 정보가 드러나지 않도록)
  document.querySelector("#dealer-total").textContent = done ? `(합계 ${total(dealer)})` : "";
  hitButton.disabled = done;
  standButton.disabled = done;
}

// 승패 판정: 두 합계만 받아서 결과를 돌려준다 (Console에서 직접 테스트 가능)
function judge(playerTotal, dealerTotal) {
  if (dealerTotal > 21 || playerTotal > dealerTotal) {
    return "승리";
  }
  if (playerTotal === dealerTotal) {
    return "무승부";
  }
  return "패배";
}

// 게임 종료: 결과를 보여 주고 딜러 카드를 공개한다
function finish(message) {
  const hadFocus = document.activeElement === hitButton || document.activeElement === standButton;
  done = true;
  resultText.textContent = message;
  render();
  // 키보드 사용자가 길을 잃지 않도록 비활성화된 버튼 대신 새 게임으로 포커스 이동
  if (hadFocus) {
    newButton.focus();
  }
}

// 새 게임: 덱을 섞고 2장씩 나눠 준다
function start() {
  deck = shuffle(makeDeck());
  player = [deck.pop(), deck.pop()];
  dealer = [deck.pop(), deck.pop()];
  done = false;
  resultText.textContent = "카드를 선택하세요";
  render();
}

// Hit: 카드 한 장을 받는다. 21을 넘으면 버스트로 패배
function hit() {
  if (done) return;
  player.push(deck.pop());
  if (total(player) > 21) {
    finish("버스트: 패배");
  } else {
    render();
  }
}

// Stand: 딜러가 17 이상이 될 때까지 카드를 받은 뒤 판정한다
function stand() {
  if (done) return;
  while (total(dealer) < 17) {
    dealer.push(deck.pop());
  }
  finish(judge(total(player), total(dealer)));
}

hitButton.addEventListener("click", hit);
standButton.addEventListener("click", stand);
newButton.addEventListener("click", start);
start();
