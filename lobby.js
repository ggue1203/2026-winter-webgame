// 49장: 실시간 채팅방 (방 목록·정원·접속자·채팅)
// 66장: 회원 전용. 이름은 회원 이름을 쓰고, 그 방에 자리가 있는 회원만 비공개 채널에 접속한다.
// DB는 방과 자리만, Presence는 실제 접속자, Broadcast는 대화를 맡는다. 대화는 저장하지 않는다.
import { supabase } from "./lib/supabase.js";
import { reserve, directory } from "./lib/rooms.js";
import { requireMember } from "./lib/auth.js";

const SEND_GAP = 3000; // 메시지 전송 간격
const MAX_LINES = 100; // 화면에 남겨 두는 대화 수

const $ = (id) => document.getElementById(id);
let channel = null; // 지금 들어가 있는 채널
let seat = null; // 예약한 자리
let busy = false; // 입장·퇴장 처리 중
let connected = false; // 메시지를 주고받을 수 있는 상태
let sending = false;
let lastSent = 0;
let nickname = "";
let memberId = "";
let listing = null; // 회원 확인이 끝난 뒤에 만든다

function showStatus(text) {
  $("status").textContent = text;
}

// 상태에 맞게 화면과 버튼을 바꾼다
function render() {
  const inRoom = !!seat;
  if ($("chat-room").hidden === inRoom) {
    $("entry").hidden = inRoom;
    $("chat-room").hidden = !inRoom;
    $("status").focus(); // 누른 버튼이 사라지므로 포커스를 상태 문구로 옮긴다
  }
  for (const id of ["room-title", "capacity", "create", "room", "join"]) $(id).disabled = busy;
  $("leave").disabled = busy;
  $("message").disabled = !connected;
  $("send").disabled = !connected || sending;
  $("ready").disabled = !connected || sending;
}

// 별명과 메시지는 다른 사람이 보낸 값이라 형식을 확인하고 textContent로만 넣는다
function safeName(value) {
  return typeof value === "string" && value.trim() ? value.slice(0, 20) : "익명";
}

function addLine(...nodes) {
  const li = document.createElement("li");
  li.append(...nodes);
  $("messages").append(li);
  while ($("messages").children.length > MAX_LINES) $("messages").firstElementChild.remove();
  $("messages").scrollTop = $("messages").scrollHeight;
  return li;
}

function showMembers(members) {
  $("member-count").textContent = `접속자 ${members.length}/${seat.capacity}명`;
  $("members").replaceChildren(
    ...members.map((member) => {
      const li = document.createElement("li");
      li.textContent = safeName(member.nickname);
      return li;
    })
  );
}

function clearRoom() {
  $("member-count").textContent = "접속자 0명";
  $("members").replaceChildren();
  $("messages").replaceChildren();
  $("message").value = "";
  $("room-info").textContent = "";
}

async function leave(message = "퇴장했어요") {
  if (!seat || busy) return;
  const oldChannel = channel;
  const oldSeat = seat;
  busy = true;
  connected = false;
  channel = null; // 이미 나간 채널의 늦은 소식은 무시된다
  showStatus("퇴장 중…");
  render();
  await Promise.allSettled([oldChannel && supabase.removeChannel(oldChannel), oldSeat.leave()]);
  seat = null;
  busy = false;
  sending = false;
  clearRoom();
  render();
  showStatus(message);
  listing.refresh();
}

// 입력값이 틀리면 안내하고 그 칸으로 보낸다
function reject(id, message) {
  showStatus(message);
  $(id).focus();
}

async function start(create, code = "") {
  if (busy || seat) return;
  if (!window.isSecureContext) {
    showStatus("localhost 또는 HTTPS 주소로 열어 주세요");
    return;
  }
  const title = $("room-title").value.trim();
  const capacity = Number($("capacity").value);
  if (create) {
    if (!title) return reject("room-title", "방 이름을 입력하세요");
    if (!Number.isInteger(capacity) || capacity < 2 || capacity > 20) {
      return reject("capacity", "정원은 2~20명으로 정하세요");
    }
  } else if (!/^[0-9a-f]{8}$/.test(code)) {
    return reject("room", "방 코드 8자리를 확인하세요 (숫자와 a~f)");
  }

  busy = true;
  showStatus(create ? "방 만드는 중…" : "입장 중…");
  render();
  try {
    seat = await reserve("chat", { create, code, title, capacity });
  } catch (e) {
    busy = false;
    render();
    showStatus(`${create ? "방 만들기" : "입장"} 실패: ${e.message}`);
    listing.refresh();
    return;
  }
  busy = false;
  $("room-info").textContent = `방 코드 ${seat.code} · 정원 ${seat.capacity}명`;
  showStatus("실시간 연결 중…");
  render();
  try {
    connect();
  } catch (e) {
    leave("연결 실패: " + e.message);
  }
}

function connect() {
  seat.keepAlive((e) => leave(`${e.message} — 다시 입장하세요`));
  const c = supabase.channel("arcade:" + seat.code, {
    config: {
      private: true, // docs/member-rooms.sql의 정책이 자리가 있는 회원인지 확인한다
      presence: { key: memberId },
      broadcast: { self: true, ack: true }, // 내 메시지도 되돌려 받고, 서버가 받았는지 확인한다
    },
  });
  channel = c;
  let entered = false; // 이 채널에 한 번이라도 연결됐는지

  c.on("presence", { event: "sync" }, () => {
    // 같은 회원이 여러 탭으로 들어와도 한 명으로 센다
    if (channel === c) showMembers(Object.values(c.presenceState()).map(([first]) => first));
  })
    .on("broadcast", { event: "chat" }, ({ payload }) => {
      if (channel !== c || !connected || typeof payload?.text !== "string") return;
      const name = document.createElement("strong");
      name.className = "name";
      name.textContent = safeName(payload.nickname);
      addLine(name, ": " + payload.text.slice(0, 200));
    })
    .on("broadcast", { event: "ready" }, ({ payload }) => {
      if (channel !== c || !connected) return;
      addLine(`🎮 ${safeName(payload?.nickname)} 준비 완료`).className = "notice";
    })
    .subscribe(async (state) => {
      if (channel !== c) return;
      if (state !== "SUBSCRIBED") {
        connected = false;
        // 연결됐다가 잠깐 끊긴 것이면 라이브러리가 다시 연결한다.
        // 너무 오래 끊기면 keepAlive가 자리 만료로 보고 퇴장시킨다.
        if (entered && state !== "CLOSED") {
          showStatus(`연결이 끊겨 다시 연결하는 중… (${state})`);
          render();
        } else {
          leave(`실시간 연결 실패 (${state})`);
        }
        return;
      }
      const result = await c.track({ nickname }).catch(() => "error");
      if (channel !== c) return;
      if (result !== "ok") {
        leave(`접속자 등록 실패 (${result})`);
        return;
      }
      showStatus(entered ? "다시 연결됐어요" : "입장했어요");
      entered = true;
      connected = true;
      render();
    });
}

async function send(event, text = "") {
  if (!connected || sending) return;
  if (Date.now() - lastSent < SEND_GAP) {
    showStatus("3초에 한 번만 보낼 수 있어요");
    return;
  }
  const c = channel;
  sending = true;
  lastSent = Date.now();
  render();
  const result = await c
    .send({ type: "broadcast", event, payload: { nickname, text } })
    .catch(() => "error");
  if (channel !== c) return; // 기다리는 사이 퇴장했으면 무시
  sending = false;
  if (result === "ok" && event === "chat" && $("message").value.trim() === text) $("message").value = "";
  showStatus(result === "ok" ? "전송했어요" : `전송 실패 (${result}). 잠시 뒤 다시 보내세요`);
  render();
}

$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  start(true);
});
$("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  start(false, $("room").value.trim().toLowerCase());
});
$("chat-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("message").value.trim();
  if (text) send("chat", text.slice(0, 200));
});
$("ready").addEventListener("click", () => send("ready"));
$("leave").addEventListener("click", () => leave());

requireMember("chat").then(
  ({ user, profile }) => {
    memberId = user.id;
    nickname = profile.display_name;
    $("nickname").textContent = nickname;
    $("entry").hidden = false;
    showStatus("입장 전");
    render();
    listing = directory("chat", (code) => start(false, code), () => busy || !!seat);
  },
  (error) => showStatus(error.message)
);
