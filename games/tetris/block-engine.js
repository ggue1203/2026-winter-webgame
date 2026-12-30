// 52장: 블록 릴레이 게임 엔진. 화면과 통신은 모른다 (연결은 duel.js가 맡는다)
export const W = 8; // 열 수
export const H = 14; // 행 수

// 블록 4종. [x, y] 칸 목록. 색 번호 = 순서 + 1
const SHAPES = [
  [[0, 0], [1, 0]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1]],
];
const GARBAGE = 5; // 방해 줄의 색 번호 (53장)
const MAX_PENDING = 8; // 한꺼번에 기다릴 수 있는 방해 줄 수
const COLORS = ["", "#5ce1e6", "#ffd23f", "#b57cff", "#ff8a3d", "#94a3b8"];

const row = () => Array(W).fill(0);
export const empty = () => Array.from({ length: H }, row);

// seed가 같으면 블록 순서도 같다 (두 사람이 같은 순서로 겨룬다)
export function makeGame(seed) {
  let board = empty();
  let piece = null; // { x, y, color, cells }
  let score = 0;
  let lines = 0;
  let pending = 0; // 아직 올라오지 않은 방해 줄
  let done = false;
  let state = seed >>> 0;

  // mulberry32: 씨앗이 1만 달라도 전혀 다른 순서가 나온다
  function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function fits(p) {
    return p.cells.every(([dx, dy]) => {
      const x = p.x + dx;
      const y = p.y + dy;
      return x >= 0 && x < W && y >= 0 && y < H && !board[y][x];
    });
  }

  // 새 블록. 놓을 자리가 없으면 끝
  function spawn() {
    const i = Math.floor(random() * SHAPES.length);
    const next = { x: 3, y: 0, color: i + 1, cells: SHAPES[i] };
    if (fits(next)) piece = next;
    else done = true;
  }

  // 블록 고정 → 줄 제거 → 방해 줄 올리기 → 새 블록
  function lock() {
    for (const [dx, dy] of piece.cells) board[piece.y + dy][piece.x + dx] = piece.color;
    piece = null;
    const kept = board.filter((r) => r.some((v) => !v));
    const cleared = H - kept.length;
    board = [...Array.from({ length: cleared }, row), ...kept];
    lines += cleared;
    score += cleared * 100;
    while (pending > 0) {
      if (board[0].some(Boolean)) {
        done = true; // 더 밀어 올릴 수 없다
        return;
      }
      const garbage = Array(W).fill(GARBAGE);
      garbage[(lines + pending) % W] = 0;
      board = [...board.slice(1), garbage];
      pending--;
    }
    spawn();
  }

  // 시계 방향으로 돌리고 왼쪽 위를 맞춘다. 막히면 돌지 않는다 (위치 보정 없음)
  function turned(cells) {
    const rotated = cells.map(([x, y]) => [-y, x]);
    const minX = Math.min(...rotated.map(([x]) => x));
    const minY = Math.min(...rotated.map(([, y]) => y));
    return rotated.map(([x, y]) => [x - minX, y - minY]);
  }

  function move(kind) {
    if (done) return;
    if (kind === "drop") {
      while (fits({ ...piece, y: piece.y + 1 })) piece.y++;
      lock();
      return;
    }
    const next = { ...piece };
    if (kind === "left") next.x--;
    else if (kind === "right") next.x++;
    else if (kind === "down") next.y++;
    else if (kind === "turn") next.cells = turned(piece.cells);
    else return;
    if (fits(next)) piece = next;
    else if (kind === "down") lock();
  }

  spawn();
  return {
    move,
    stop() {
      done = true;
    },
    // 방해 줄 예약 (53장). 지금 블록이 고정된 뒤에 올라온다
    addGarbage(n) {
      if (!done) pending = Math.min(MAX_PENDING, pending + n);
    },
    // 지금 상태의 복사본. 상대에게도 이 모양 그대로 보낸다
    snapshot() {
      const cells = board.map((r) => r.slice());
      if (piece) for (const [dx, dy] of piece.cells) cells[piece.y + dy][piece.x + dx] = piece.color;
      return { cells, score, lines, done, pending };
    },
  };
}

export function draw(canvas, cells) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width / W;
  const h = canvas.height / H;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  cells.forEach((r, y) =>
    r.forEach((v, x) => {
      if (!v) return;
      ctx.fillStyle = COLORS[v];
      ctx.fillRect(x * w, y * h, w - 1, h - 1);
    })
  );
}
