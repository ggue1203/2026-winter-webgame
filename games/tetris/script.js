// ===== 22장: 보드와 블록 데이터 =====
const ctx = document.querySelector("#board").getContext("2d");
const W = 10; // 열 수
const H = 20; // 행 수
const S = 24; // 한 칸 크기(px)

// 0은 빈칸, 1~7은 고정된 블록의 색 번호 (COLORS 참고)
function emptyBoard() {
  return Array.from({ length: H }, () => Array(W).fill(0));
}
let board = emptyBoard();

// 블록 7종
const shapes = [
  [[1, 1, 1, 1]],             // I
  [[1, 1], [1, 1]],           // O
  [[0, 1, 0], [1, 1, 1]],     // T
  [[1, 0, 0], [1, 1, 1]],     // L
  [[0, 0, 1], [1, 1, 1]],     // J
  [[0, 1, 1], [1, 1, 0]],     // S
  [[1, 1, 0], [0, 1, 1]],     // Z
];
let piece = null; // 현재 블록 { shape, x, y, color }

// 블록 색: 번호 = shapes 순서 + 1 (0번은 빈칸이라 비워 둠)
const COLORS = ["", "#5ce1e6", "#ffd23f", "#b57cff", "#ff8a3d", "#2f62d8", "#3ddc84", "#ff4d4d"];
//                  I          O          T          L          J          S          Z

// 한 칸 그리기 (칸 사이에 1px 틈)
function cell(x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x * S, y * S, S - 1, S - 1);
}

// 화면 전체 다시 그리기: 고정된 블록 + 현재 블록
function draw() {
  ctx.clearRect(0, 0, W * S, H * S);
  board.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v) cell(x, y, COLORS[v]);
    });
  });
  piece.shape.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v) cell(piece.x + x, piece.y + y, COLORS[piece.color]);
    });
  });
}

// ===== 23장: 충돌 검사, 이동, 회전 =====
// 블록이 (x, y)에 놓였을 때 벽·바닥 밖이거나 고정 블록과 겹치면 true
function collide(shape, x, y) {
  return shape.some((row, dy) =>
    row.some((v, dx) => {
      if (!v) return false;
      const nx = x + dx;
      const ny = y + dy;
      return nx < 0 || nx >= W || ny < 0 || ny >= H || board[ny][nx] !== 0;
    })
  );
}

// 충돌하지 않을 때만 이동한다. 성공하면 true
function move(dx, dy) {
  if (collide(piece.shape, piece.x + dx, piece.y + dy)) return false;
  piece.x += dx;
  piece.y += dy;
  draw();
  return true;
}

// 시계 방향 90도 회전. 막히면 취소 (위치 보정 없음)
function rotate() {
  const s = piece.shape;
  const rotated = s[0].map((_, i) => s.map((row) => row[i]).reverse());
  if (!collide(rotated, piece.x, piece.y)) {
    piece.shape = rotated;
    draw();
  }
}

// ===== 24장: 고정, 줄 삭제, 점수, 레벨, 속도 =====
let score = 0;
let lines = 0;      // 지운 줄 수
let timer = null;   // 다음 하강 예약
let over = false;   // 게임 오버 여부
const scoreText = document.querySelector("#score");

function level() {
  return 1 + Math.floor(lines / 5);
}

// 하강 간격: 700ms에서 레벨마다 80ms씩 줄고 최소 150ms
function delay() {
  return Math.max(150, 700 - Math.floor(lines / 5) * 80);
}

// ===== 36장: localStorage 최고 기록 =====
// 저장된 최고 기록과 비교해 더 큰 값을 저장하고 돌려준다.
// 저장이 막힌 브라우저에서도 게임이 멈추지 않도록 실패하면 현재 점수를 돌려준다.
function saveBest(score) {
  try {
    const best = Number(localStorage.getItem("arcade:tetris:best")) || 0;
    const next = Math.max(best, score);
    localStorage.setItem("arcade:tetris:best", String(next));
    return next;
  } catch {
    return score;
  }
}
let best = saveBest(0); // 시작할 때 저장된 최고 기록 불러오기 (없으면 0)

function showScore() {
  scoreText.textContent = `점수 ${score} / 레벨 ${level()} / 최고 ${best}`;
}

// 꽉 찬 줄을 지우고 맨 위에 빈 줄을 채운다
function clearLines() {
  const kept = board.filter((row) => !row.every(Boolean));
  const n = H - kept.length; // 지운 줄 수
  while (kept.length < H) {
    kept.unshift(Array(W).fill(0));
  }
  board = kept;
  lines += n;
  score += n * 100;
  best = saveBest(score); // 36장: 점수 갱신 직후 최고 기록 저장
  showScore();
}

// 새 블록 생성. 시작 위치가 막혀 있으면 게임 오버
function spawn() {
  const index = Math.floor(Math.random() * shapes.length);
  piece = {
    shape: shapes[index],
    x: 3,
    y: 0,
    color: index + 1,
  };
  if (collide(piece.shape, piece.x, piece.y)) {
    over = true;
    clearTimeout(timer);
    scoreText.textContent += " / 게임 오버";
    // 46장: 기록 저장 화면(save.js)에 알림
    document.dispatchEvent(new CustomEvent("score:ready", { detail: { score, text: `${score}점`, focus: true } }));
  }
}

// 일정 시간마다 한 칸 하강. 내려갈 수 없으면 고정 → 줄 삭제 → 새 블록
function tick() {
  if (over) return;
  if (!move(0, 1)) {
    piece.shape.forEach((row, y) => {
      row.forEach((v, x) => {
        if (v) board[piece.y + y][piece.x + x] = piece.color;
      });
    });
    clearLines();
    spawn();
    draw();
  }
  if (!over) {
    timer = setTimeout(tick, delay());
  }
}

// ===== 23·25장: 키보드 조작 =====
document.addEventListener("keydown", (e) => {
  if (over) return; // 게임 오버 후에는 조작하지 않는다
  if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault(); // 방향키로 페이지가 스크롤되지 않게
  }
  if (e.key === "ArrowLeft") move(-1, 0);
  if (e.key === "ArrowRight") move(1, 0);
  if (e.key === "ArrowDown") move(0, 1);
  if (e.key === "ArrowUp") rotate();
});

// ===== 25장: 모바일 버튼 (기존 move, rotate 재사용) =====
document.querySelector("#left").addEventListener("click", () => {
  if (!over) move(-1, 0);
});
document.querySelector("#right").addEventListener("click", () => {
  if (!over) move(1, 0);
});
document.querySelector("#down").addEventListener("click", () => {
  if (!over) move(0, 1);
});
document.querySelector("#rotate").addEventListener("click", () => {
  if (!over) rotate();
});

// ===== 25장: 재시작 =====
document.querySelector("#restart").addEventListener("click", () => {
  clearTimeout(timer); // 기존 타이머를 먼저 멈춰야 하강이 두 배로 빨라지지 않는다
  board = emptyBoard();
  score = 0;
  lines = 0;
  over = false;
  document.dispatchEvent(new CustomEvent("score:reset")); // 46장: 저장 칸 닫기
  spawn();
  showScore();
  draw();
  timer = setTimeout(tick, 700);
});

// 게임 시작
spawn();
showScore();
draw();
timer = setTimeout(tick, 700);
