// 52·53장: 블록 릴레이 2인 대전. 방(room.js)과 게임 엔진(block-engine.js)을 화면에 연결한다
// 66장: 회원 전용. 방 코드는 서버가 정하고, 이름은 회원 이름을 쓴다
import { requireMember } from "../../lib/auth.js";
import { reserve } from "../../lib/rooms.js";
import { openRoom } from "./room.js";
import { makeGame, draw, empty, W, H } from "./block-engine.js";

const ATTACK = true; // 3줄마다 상대에게 방해 줄 보내기
const REMATCH = true; // 같은 방에서 재대결

const PLAY_TIME = 90_000;
const FALL_EVERY = 600; // 한 칸 내려오는 간격
const SEND_EVERY = 500; // 보드를 보내는 간격
const RESEND_EVERY = 2000; // 내 경기가 끝난 뒤 마지막 보드를 다시 보내는 간격
const RESEND_FOR = 10_000; // 둘 다 끝난 뒤 다시 보내는 시간

const $ = (id) => document.getElementById(id);
const moveButtons = [...document.querySelectorAll("[data-move]")];
const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "turn", ArrowDown: "down", " ": "drop" };

let room = null; // 지금 들어가 있는 방
let busy = false; // 입장·퇴장 처리 중
let myName = ""; // 회원 이름
let myRole = 1;
let info = null; // room.js가 알려 준 두 사람의 상태
let notice = ""; // 상대가 없거나 방이 닫혔을 때의 안내
let closed = false; // 이 방을 더 쓸 수 없음
let play = null; // 이번 경기. 새 경기마다 newPlay()로 다시 만든다
let timer = null;

function newPlay(seed, startAt) {
  return {
    game: makeGame(seed),
    rival: null, // 상대가 마지막으로 보낸 상태
    startAt,
    fallAt: startAt, // 마지막으로 내려온 시각
    sentAt: 0,
    seq: 0, // 내가 보낸 순번
    attacks: 0, // 이미 반영한 상대의 공격 수 (53장)
    finished: false, // 내 경기가 끝나 상대에게 알렸는지
    result: "", // 최종 결과
    settledAt: 0,
  };
}

// ===== 화면 =====
function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

function isPlaying(now = Date.now()) {
  return !!play && !closed && now >= play.startAt && now < play.startAt + PLAY_TIME && !play.game.snapshot().done;
}

function canReady() {
  if (closed || !info?.canReady) return false;
  return info.match === 0 || (REMATCH && !!play?.result);
}

function statusText() {
  if (notice) return notice;
  if (!info) return "실시간 연결 중…";
  if (play && !info.over) return play.result || "경기 중이에요";
  if (play && !REMATCH) return `${play.result || "결과를 확인하는 중…"} 다시 하려면 퇴장 후 새 방을 만드세요`;
  if (info.ready) return `준비 완료! ${info.peerName} 님을 기다려요`;
  if (info.peerReady) return `${info.peerName} 님이 준비했어요. 준비를 눌러 주세요`;
  if (play) return play.result ? `${play.result} 한 판 더 하려면 재대결 준비를 누르세요` : "결과를 확인하는 중…";
  return "두 사람이 연결됐어요. 준비를 눌러 주세요";
}

function resultText(now) {
  if (play) {
    if (play.result) return play.result;
    if (closed) return "경기가 중단됐어요";
    if (now < play.startAt) return `${Math.ceil((play.startAt - now) / 1000)}초 뒤 시작!`;
    if (play.finished) return "내 경기 끝! 상대를 기다려요";
    return `남은 시간 ${Math.max(0, Math.ceil((play.startAt + PLAY_TIME - now) / 1000))}초`;
  }
  if (!info) return "";
  return `나: ${info.ready ? "준비 완료" : "준비 전"} / 상대: ${info.peerReady ? "준비 완료" : "준비 전"}`;
}

function scoreText(s) {
  return `점수 ${s?.score ?? 0} / ${s?.lines ?? 0}줄`;
}

function showPending(id, count = 0) {
  setText(id, `대기 방해 ${count}줄`);
  $(id).classList.toggle("waiting", count > 0);
}

function render() {
  const now = Date.now();
  const inRoom = !!room;
  if ($("duel").hidden === inRoom) {
    $("entry").hidden = inRoom;
    $("duel").hidden = !inRoom;
    $("status").focus(); // 누른 버튼이 사라지므로 포커스를 상태 문구로 옮긴다
  }
  for (const id of ["create", "code", "join", "leave"]) $(id).disabled = busy;
  if (!inRoom || busy) return;

  const mine = play?.game.snapshot();
  setText("status", statusText());
  setText("result", resultText(now));
  if (info) setText("their-name", `${3 - myRole}P · ${info.peerName}`);
  else if (!closed) setText("their-name", `${3 - myRole}P · 기다리는 중`);
  setText("my-score", scoreText(mine));
  setText("their-score", scoreText(play?.rival));
  showPending("my-pending", mine?.pending);
  showPending("their-pending", play?.rival?.pending);
  setText("ready", play ? "재대결 준비" : "준비");
  draw($("mine"), mine?.cells ?? empty());
  draw($("other"), play?.rival?.cells ?? empty());
  $("ready").disabled = !canReady();
  for (const button of moveButtons) button.disabled = !isPlaying(now);
}

// ===== 경기 진행 =====
function change(kind) {
  if (!isPlaying()) return;
  play.game.move(kind);
  tick();
}

function send(now) {
  play.sentAt = now;
  room.send({ ...play.game.snapshot(), seq: ++play.seq }).catch(() => {}); // 놓쳐도 다음 전송이 메운다
}

// 두 사람이 모두 끝났으면 결과를 확정한다
function settle() {
  if (!play || play.result || !play.finished || !play.rival?.done) return;
  const me = play.game.snapshot().score;
  const them = play.rival.score;
  play.result = me === them ? `무승부! ${me} : ${them}` : `${me > them ? "🏆 나의 승리!" : "상대의 승리!"} ${me} : ${them}`;
  play.settledAt = Date.now();
}

function tick() {
  if (!play || closed) return;
  const now = Date.now();
  if (now >= play.startAt + PLAY_TIME) play.game.stop();
  if (isPlaying(now) && now - play.fallAt >= FALL_EVERY) {
    play.game.move("down");
    play.fallAt = now;
  }
  if (now >= play.startAt) {
    const done = play.game.snapshot().done;
    if (done && !play.finished) {
      // 마지막 보드를 먼저 보낸 뒤 끝났다고 알린다
      play.finished = true;
      send(now);
      room.finish();
      settle();
    }
    const over = play.settledAt && now - play.settledAt > RESEND_FOR;
    if (!over && now - play.sentAt >= (done ? RESEND_EVERY : SEND_EVERY)) send(now);
  }
  render();
}

// 상대가 고친 값을 보낼 수도 있으므로 모양이 맞는 것만 받는다
function valid(p) {
  return (
    Number.isInteger(p.seq) &&
    Number.isInteger(p.lines) &&
    p.lines >= 0 &&
    p.lines <= 1000 &&
    p.score === p.lines * 100 &&
    Number.isInteger(p.pending) &&
    p.pending >= 0 &&
    p.pending <= 8 &&
    typeof p.done === "boolean" &&
    Array.isArray(p.cells) &&
    p.cells.length === H &&
    p.cells.every((r) => Array.isArray(r) && r.length === W && r.every((v) => Number.isInteger(v) && v >= 0 && v <= 5))
  );
}

function receive(p) {
  if (!play || !valid(p)) return;
  // 늦게 도착한 옛 소식은 버리고, 끝난 뒤에는 바꾸지 않는다
  if (play.rival && (play.rival.done || p.seq <= play.rival.seq)) return;
  play.rival = p;
  if (ATTACK) {
    // 누적 줄 수로 계산하므로 같은 소식이 또 와도 겹치지 않고, 중간 소식을 놓쳐도 빠지지 않는다
    const total = Math.floor(p.lines / 3);
    if (total > play.attacks) {
      play.game.addGarbage(total - play.attacks);
      play.attacks = total;
    }
  }
  settle();
  render();
}

// ===== 입장과 퇴장 =====
// 입력값이 틀리면 안내하고 그 칸으로 보낸다
function reject(id, message) {
  setText("status", message);
  $(id).focus();
}

function reset() {
  clearInterval(timer);
  info = null;
  notice = "";
  closed = false;
  play = null;
}

async function enter(create) {
  if (room || busy) return;
  if (!window.isSecureContext) {
    setText("status", "localhost 또는 HTTPS 주소로 열어 주세요");
    return;
  }
  const code = create ? "" : $("code").value.trim().toLowerCase();
  if (!create && !/^[0-9a-f]{8}$/.test(code)) return reject("code", "방 코드 8자리를 확인하세요 (숫자와 a~f)");

  busy = true;
  setText("status", create ? "방 만드는 중…" : "입장 중…");
  render();
  let seat;
  try {
    seat = await reserve("block", { create, code, title: "블록 릴레이 대전" });
  } catch (e) {
    busy = false;
    render();
    setText("status", `${create ? "방 만들기" : "입장"} 실패: ${e.message}`);
    return;
  }
  busy = false;
  reset();
  myRole = seat.role;
  $("room-code").textContent = `방 코드 ${seat.code}`;
  $("my-name").textContent = `${myRole}P · ${myName} (나)`;
  room = openRoom({
    seat,
    name: myName,
    onStatus(text, isClosed) {
      notice = text;
      info = null;
      closed = isClosed;
      if (closed) clearInterval(timer);
      render();
    },
    onInfo(next) {
      notice = "";
      info = next;
      render();
    },
    onStart(match, startAt) {
      // 방 코드와 경기 번호로 씨앗을 만들어, 방과 경기마다 블록 순서가 달라진다
      play = newPlay(parseInt(seat.code, 16) + match, startAt);
      clearInterval(timer);
      timer = setInterval(tick, 50);
      $("mine").focus({ preventScroll: true }); // 바로 키보드로 조작할 수 있게
      $("controls").scrollIntoView({ block: "nearest" }); // 작은 화면에서 보드와 버튼이 함께 보이게
    },
    onSnapshot: receive,
  });
  render();
}

async function leave() {
  if (!room || busy) return;
  busy = true;
  clearInterval(timer);
  setText("status", "퇴장 중…");
  render();
  await Promise.allSettled([room.leave()]);
  room = null;
  busy = false;
  reset();
  render();
  setText("status", "퇴장했어요. 방을 만들거나 코드로 입장하세요");
}

// ===== 조작 =====
$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  enter(true);
});
$("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  enter(false);
});
$("ready").addEventListener("click", () => {
  $("ready").disabled = true;
  room?.ready();
});
$("leave").addEventListener("click", leave);
for (const button of moveButtons) button.addEventListener("click", () => change(button.dataset.move));
// 마우스로 버튼을 눌러도 포커스를 가져가지 않아 키보드를 이어서 쓸 수 있다
$("controls").addEventListener("mousedown", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  const kind = KEYS[e.key];
  if (!kind || !isPlaying() || e.ctrlKey || e.altKey || e.metaKey) return;
  // 버튼이나 링크에 포커스가 있으면 스페이스는 그 버튼을 누르는 키다
  if (e.key === " " && e.target.closest?.("button, a")) return;
  e.preventDefault(); // 페이지가 스크롤되지 않게
  if (e.repeat && (kind === "drop" || kind === "turn")) return; // 누르고 있어도 한 번만
  change(kind);
});

requireMember("tetris").then(
  ({ profile }) => {
    myName = profile.display_name;
    $("name").textContent = myName;
    $("entry").hidden = false;
    setText("status", "방을 만들거나 코드로 입장하세요");
    render();
  },
  (error) => setText("status", error.message)
);
