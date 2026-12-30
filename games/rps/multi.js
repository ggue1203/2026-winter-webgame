// 50장: 가위바위보 2인 대전 (방마다 채널이 달라서 여러 경기가 동시에 진행된다)
// 66장: 회원 전용. 이름은 회원 이름을 쓰고, 그 방에 자리가 있는 회원만 비공개 채널에 접속한다.
// DB는 방과 자리, Presence는 참가자, Broadcast는 라운드 상태를 맡는다.
// 선택은 해시(확정값)를 먼저 보내고, 둘 다 확정한 뒤에 실제 선택을 공개한다.
import { supabase } from "../../lib/supabase.js";
import { reserve, directory } from "../../lib/rooms.js";
import { requireMember } from "../../lib/auth.js";

const LABEL = { scissors: "✌️ 가위", rock: "✊ 바위", paper: "✋ 보" };
const BEATS = { scissors: "paper", rock: "scissors", paper: "rock" }; // 왼쪽이 오른쪽을 이긴다
const MAX_ROUND = 5;
const SEND_INTERVAL = 1000; // 메시지가 빠져도 복구되게 전체 상태를 반복해서 보내는 간격
const RESEND_TIME = 12_000; // 경기가 끝난 뒤 마지막 결과를 더 보내는 시간

const $ = (id) => document.getElementById(id);
const choiceButtons = [...document.querySelectorAll("[data-choice]")];
let match = null; // 지금 들어가 있는 경기 하나의 모든 상태
let busy = false; // 입장·퇴장 처리 중
let myName = ""; // 회원 이름
let listing = null; // 회원 확인이 끝난 뒤에 만든다
let lastButton = null; // 키보드로 이어서 고를 수 있게 마지막에 누른 버튼

// ===== 판정과 확정값 =====
// 0: 무승부, 1: 1P 승리, 2: 2P 승리
function judge(first, second) {
  if (first === second) return 0;
  return BEATS[first] === second ? 1 : 2;
}

async function hash(code, playerId, round, choice, nonce) {
  const bytes = new TextEncoder().encode([code, playerId, round, choice, nonce].join("|"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
}

// 상대가 보낸 값은 형식부터 확인한다
function validMoves(moves) {
  return (
    Array.isArray(moves) &&
    moves.length <= MAX_ROUND &&
    moves.every(
      (m) =>
        m &&
        typeof m.commit === "string" &&
        /^[a-f0-9]{64}$/.test(m.commit) &&
        (m.choice === undefined ||
          (Object.hasOwn(LABEL, m.choice) && typeof m.nonce === "string" && m.nonce.length === 36))
    )
  );
}

// 한 번 받은 확정값과 공개한 선택은 바뀌면 안 된다.
// (교재 코드는 이 확인이 없어서, 내 선택을 본 뒤 확정값까지 바꿔 보내면 통과된다)
function keepsPromise(before, after) {
  return (
    after.length >= before.length &&
    before.every((m, i) => after[i].commit === m.commit && (!m.choice || after[i].choice === m.choice))
  );
}

function safeName(value) {
  return typeof value === "string" && value.trim() ? value.slice(0, 20) : "익명";
}

// ===== 화면 =====
function showStatus(text) {
  if ($("status").textContent !== text) $("status").textContent = text;
}

function render() {
  const inMatch = !!match;
  if ($("match").hidden === inMatch) {
    $("entry").hidden = inMatch;
    $("match").hidden = !inMatch;
    $("status").focus(); // 누른 버튼이 사라지므로 포커스를 상태 문구로 옮긴다
  }
  for (const id of ["room-title", "create", "room", "join"]) $(id).disabled = busy;
  $("leave").disabled = busy;
}

// 고를 수 있는 라운드를 정한다 (-1이면 고를 수 없음). 바뀔 때만 버튼을 건드린다
function allow(m, round) {
  if (m.allowed === round) return;
  m.allowed = round;
  for (const button of choiceButtons) button.disabled = round < 0;
  if (round >= 0 && document.activeElement === document.body) lastButton?.focus({ preventScroll: true });
}

function resetBoard(m) {
  $("code").textContent = `방 코드 ${m.seat.code}`;
  $("round").textContent = `라운드 1 / ${MAX_ROUND}`;
  $("s1").textContent = $("s2").textContent = "0";
  $("state1").textContent = $("state2").textContent = "";
  $("result").textContent = "두 참가자를 기다려요";
  $("history").replaceChildren();
  $("card1").classList.toggle("mine", m.role === 1);
  $("card2").classList.toggle("mine", m.role === 2);
  for (const button of choiceButtons) button.disabled = true;
  showNames(m);
}

function showNames(m) {
  const mine = `${m.name} (나)`;
  const other = m.peer ? m.peer.name : "기다리는 중";
  $("p1").textContent = `1P · ${m.role === 1 ? mine : other}`;
  $("p2").textContent = `2P · ${m.role === 2 ? mine : other}`;
}

// ===== 통신 =====
const alive = (m) => match === m && m.live;

// 소식이 겹쳐 와도 한 번에 하나씩 순서대로 처리한다
function enqueue(m, job) {
  m.queue = m.queue
    .then(() => alive(m) && job())
    .catch((e) => {
      console.error(e);
      abort(m, "연결 또는 데이터 오류가 났어요");
    });
}

// Presence는 호출 한도가 작아서 참가 정보와 상대 지정에만 쓴다
async function track(m) {
  const result = await m.channel.track({ id: m.id, role: m.role, name: m.name, opponent: m.opponent });
  if (result !== "ok") throw new Error("track " + result);
}

async function sendState(m) {
  if (!m.peer || !m.moves.length || m.sending) return;
  if (m.finishedAt && Date.now() - m.finishedAt > RESEND_TIME) return;
  m.sending = true;
  try {
    await m.channel.send({
      type: "broadcast",
      event: "round-state",
      payload: { sender: m.id, seq: ++m.seq, moves: m.moves },
    });
  } catch {
    // 다음 반복 전송 때 복구된다
  } finally {
    m.sending = false;
  }
}

// 연결과 자리를 정리한다 (여러 번 불러도 한 번만)
function release(m) {
  m.live = false;
  clearInterval(m.timer);
  allow(m, -1);
  m.released ??= Promise.allSettled([m.channel && supabase.removeChannel(m.channel), m.seat.leave()]);
  return m.released;
}

// 경기 중단: 점수판은 남겨 두고 연결만 끊는다. 중단된 경기는 이어서 할 수 없다
function abort(m, reason) {
  if (!alive(m)) return;
  release(m);
  $("state1").textContent = $("state2").textContent = "";
  showStatus(m.finishedAt ? "경기가 끝났어요. 다시 하려면 퇴장 후 새 방을 만드세요" : `${reason} — 퇴장 후 새 방에서 시작하세요`);
}

// ===== 경기 진행 =====
// 참가자나 상대 상태가 바뀔 때마다 처음부터 다시 계산한다
async function update(m) {
  if (!m.registered) return;
  const people = Object.values(m.channel.presenceState())
    .flat()
    .filter((p) => p && typeof p.id === "string" && (p.role === 1 || p.role === 2));

  if (!m.peer) {
    await findPeer(m, people);
    if (!m.peer || !alive(m)) return;
  }
  // 상대가 마지막 결과를 보내고 바로 나갈 수 있으므로, 받은 라운드를 먼저 계산하고 접속 여부를 본다
  await settle(m);
  if (alive(m) && !m.finishedAt && !people.some((p) => p.id === m.peer.id)) {
    abort(m, "상대와 연결이 끊겼어요");
  }
}

// 1P가 2P 한 명을 상대로 지정하고, 2P는 지정될 때까지 기다린다
async function findPeer(m, people) {
  let peer;
  if (m.role === 1) {
    peer = people.filter((p) => p.role === 2).sort((a, b) => a.id.localeCompare(b.id))[0];
    if (peer) {
      m.opponent = peer.id;
      await track(m);
    }
  } else {
    peer = people.find((p) => p.role === 1 && p.opponent === m.id);
  }
  if (!alive(m)) return;
  if (!peer) {
    showStatus(m.role === 1 ? "2P를 기다리는 중… 방 코드를 알려 주세요" : "1P와 연결하는 중…");
    return;
  }
  m.peer = { id: peer.id, name: safeName(peer.name) };
  showNames(m);
}

async function settle(m) {
  const score = [0, 0, 0]; // 무승부, 1P 승리, 2P 승리 횟수
  const lines = [];
  let i = 0;
  for (; i < MAX_ROUND; i++) {
    const theirs = m.remoteMoves[i];
    if (m.moves[i] && theirs && !m.moves[i].choice) {
      m.moves[i] = { ...m.moves[i], ...m.secrets[i] }; // 둘 다 확정했으니 공개한다
      sendState(m);
    }
    const mine = m.moves[i];
    if (!mine?.choice || !theirs?.choice) break;
    const expected = await hash(m.seat.code, m.peer.id, i, theirs.choice, theirs.nonce);
    if (!alive(m)) return;
    if (theirs.commit !== expected) return abort(m, "상대의 선택이 확정값과 달라요");
    const [first, second] = m.role === 1 ? [mine, theirs] : [theirs, mine];
    const winner = judge(first.choice, second.choice);
    score[winner]++;
    lines.push(
      `${i + 1}라운드: ${LABEL[first.choice]} / ${LABEL[second.choice]} → ${winner ? winner + "P 승리" : "무승부"}`
    );
  }

  $("s1").textContent = score[1];
  $("s2").textContent = score[2];
  $("round").textContent = `라운드 ${Math.min(i + 1, MAX_ROUND)} / ${MAX_ROUND}`;
  if ($("history").children.length !== lines.length) {
    $("history").replaceChildren(
      ...lines.map((text) => {
        const li = document.createElement("li");
        li.textContent = text;
        return li;
      })
    );
  }

  if (i === MAX_ROUND) {
    if (m.finishedAt) return;
    m.finishedAt = Date.now();
    const winner = score[1] === score[2] ? 0 : score[1] > score[2] ? 1 : 2;
    const winnerName = winner === m.role ? m.name : m.peer.name;
    $("result").textContent = winner ? `🏆 ${winner}P ${winnerName} 최종 승리!` : "최종 무승부!";
    $("state1").textContent = $("state2").textContent = "";
    allow(m, -1);
    showStatus("5라운드 완료! 다시 하려면 퇴장 후 새 방을 만드세요");
    return;
  }

  $("result").textContent = lines.at(-1) ?? "첫 라운드 시작!";
  const mine = !!m.moves[i] || m.picking === i;
  const theirs = !!m.remoteMoves[i];
  $("state" + m.role).textContent = mine ? "선택 완료" : "고르는 중";
  $("state" + (3 - m.role)).textContent = theirs ? "선택 완료" : "고르는 중";
  if (!mine) showStatus(theirs ? "상대는 골랐어요. 내 선택을 고르세요" : "가위, 바위, 보 중 하나를 고르세요");
  else showStatus(theirs ? "두 선택을 공개하는 중…" : "선택 완료! 상대를 기다려요");
  allow(m, mine ? -1 : i);
}

function choose(choice) {
  const m = match;
  if (!m || !alive(m) || m.allowed < 0) return;
  const round = m.allowed;
  m.picking = round;
  allow(m, -1);
  enqueue(m, async () => {
    if (m.moves[round]) return;
    const nonce = crypto.randomUUID(); // 해시만 보고 선택을 맞힐 수 없게 섞는 무작위 값
    m.secrets[round] = { choice, nonce };
    m.moves[round] = { commit: await hash(m.seat.code, m.id, round, choice, nonce) };
    sendState(m);
    await update(m);
  });
}

// ===== 입장과 퇴장 =====
// 입력값이 틀리면 안내하고 그 칸으로 보낸다
function reject(id, message) {
  showStatus(message);
  $(id).focus();
}

async function start(create, code = "") {
  if (busy || match) return;
  if (!window.isSecureContext) {
    showStatus("localhost 또는 HTTPS 주소로 열어 주세요");
    return;
  }
  const title = $("room-title").value.trim();
  if (create && !title) return reject("room-title", "방 이름을 입력하세요");
  if (!create && !/^[0-9a-f]{8}$/.test(code)) return reject("room", "방 코드 8자리를 확인하세요 (숫자와 a~f)");

  busy = true;
  showStatus(create ? "방 만드는 중…" : "입장 중…");
  render();
  let seat;
  try {
    seat = await reserve("rps", { create, code, title, capacity: 2 });
  } catch (e) {
    busy = false;
    render();
    showStatus(`${create ? "방 만들기" : "입장"} 실패: ${e.message}`);
    listing.refresh();
    return;
  }
  busy = false;
  const m = {
    seat,
    name: myName,
    id: crypto.randomUUID(),
    role: seat.role, // 서버가 정한 자리: 1은 방장, 2는 상대
    opponent: "", // 1P가 지정한 2P의 id
    peer: null, // 상대 { id, name }
    channel: null,
    live: true,
    registered: false,
    queue: Promise.resolve(),
    timer: null,
    sending: false,
    seq: 0,
    moves: [], // 내가 보낸 라운드 { commit, choice?, nonce? }
    secrets: [], // 아직 공개하지 않은 내 선택
    remoteSeq: 0,
    remoteMoves: [],
    allowed: -1,
    picking: -1,
    finishedAt: 0,
  };
  match = m;
  resetBoard(m);
  showStatus("실시간 연결 중…");
  render();
  try {
    connect(m);
  } catch (e) {
    abort(m, "연결하지 못했어요: " + e.message);
  }
}

function connect(m) {
  m.seat.keepAlive((e) => abort(m, e.message));
  m.channel = supabase.channel("rps:" + m.seat.code, {
    config: { private: true, presence: { key: m.id }, broadcast: { self: false, ack: false } },
  });
  m.channel
    .on("presence", { event: "sync" }, () => enqueue(m, () => update(m)))
    .on("broadcast", { event: "round-state" }, ({ payload: p }) => {
      if (!alive(m) || !m.peer || p?.sender !== m.peer.id) return;
      if (!Number.isInteger(p.seq) || p.seq <= m.remoteSeq || !validMoves(p.moves)) return;
      if (!keepsPromise(m.remoteMoves, p.moves)) {
        abort(m, "상대가 확정한 선택을 바꿨어요");
        return;
      }
      m.remoteSeq = p.seq;
      m.remoteMoves = p.moves;
      enqueue(m, () => update(m));
    })
    .subscribe((state) => {
      if (!alive(m)) return;
      if (state !== "SUBSCRIBED") {
        abort(m, `실시간 연결이 끊겼어요 (${state})`);
        return;
      }
      enqueue(m, async () => {
        if (m.registered) return;
        await track(m);
        if (!alive(m)) return;
        m.registered = true;
        m.timer = setInterval(() => sendState(m), SEND_INTERVAL);
        await update(m);
      });
    });
}

async function leave() {
  const m = match;
  if (!m || busy) return;
  busy = true;
  showStatus("퇴장 중…");
  render();
  if (m.live && m.finishedAt) {
    // 상대가 마지막 결과를 아직 못 받았을 수 있으니 한 번 더 보내고 나간다
    await Promise.race([sendState(m), new Promise((done) => setTimeout(done, 1000))]);
  }
  await release(m);
  match = null;
  busy = false;
  render();
  showStatus("퇴장했어요. 방을 만들거나 입장하세요");
  listing.refresh();
}

for (const button of choiceButtons) {
  button.addEventListener("click", () => {
    lastButton = button;
    choose(button.dataset.choice);
  });
}
$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  start(true);
});
$("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  start(false, $("room").value.trim().toLowerCase());
});
$("leave").addEventListener("click", leave);

requireMember("rps").then(
  ({ profile }) => {
    myName = profile.display_name;
    $("name").textContent = myName;
    $("entry").hidden = false;
    showStatus("방을 만들거나 입장하세요");
    render();
    listing = directory("rps", (code) => start(false, code), () => busy || !!match);
  },
  (error) => showStatus(error.message)
);
