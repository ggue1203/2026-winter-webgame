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
