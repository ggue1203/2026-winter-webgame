// 51장: 블록 릴레이 2인 대전 화면 (입장·준비). 52장에서 게임 엔진을 연결한다
import { openRoom } from "./room.js";

const $ = (id) => document.getElementById(id);
let room = null; // 지금 들어가 있는 방
let busy = false; // 퇴장 처리 중

function showStatus(text) {
  if ($("status").textContent !== text) $("status").textContent = text;
}

function render() {
  const inRoom = !!room;
  if ($("duel").hidden === inRoom) {
    $("entry").hidden = inRoom;
    $("duel").hidden = !inRoom;
    $("status").focus(); // 누른 버튼이 사라지므로 포커스를 상태 문구로 옮긴다
  }
  $("leave").disabled = busy;
}

// 입력값이 틀리면 안내하고 그 칸으로 보낸다
function reject(id, message) {
  showStatus(message);
  $(id).focus();
}

function enter(role) {
  if (room || busy) return;
  if (!window.isSecureContext) {
    showStatus("localhost 또는 HTTPS 주소로 열어 주세요");
    return;
  }
  const name = $("name").value.trim();
  const code =
    role === 1 ? crypto.randomUUID().replaceAll("-", "").slice(0, 8) : $("code").value.trim().toLowerCase();
  if (!name) return reject("name", "별명을 먼저 입력하세요");
  if (!/^[0-9a-f]{8}$/.test(code)) return reject("code", "방 코드 8자리를 확인하세요 (숫자와 a~f)");

  const theirRole = 3 - role;
  $("room-code").textContent = `방 코드 ${code}`;
  $("my-name").textContent = `${role}P · ${name} (나)`;
  $("their-name").textContent = `${theirRole}P · 기다리는 중`;
  $("result").textContent = "두 참가자를 기다려요";
  $("ready").disabled = true;
  showStatus("실시간 연결 중…");

  room = openRoom({
    role,
    code,
    name,
    onStatus(text, closed) {
      showStatus(text);
      $("ready").disabled = true;
      $("result").textContent = "";
      if (!closed) $("their-name").textContent = `${theirRole}P · 기다리는 중`;
    },
    onInfo(info) {
      $("their-name").textContent = `${theirRole}P · ${info.peerName}`;
      $("ready").disabled = !info.canReady;
      if (!info.over) {
        showStatus("경기 방에 연결됐어요");
        return;
      }
      if (info.ready) showStatus(`준비 완료! ${info.peerName} 님을 기다려요`);
      else showStatus(info.peerReady ? `${info.peerName} 님이 준비했어요. 준비를 눌러 주세요` : "두 사람이 연결됐어요. 준비를 눌러 주세요");
      $("result").textContent = `나: ${info.ready ? "준비 완료" : "준비 전"} / 상대: ${info.peerReady ? "준비 완료" : "준비 전"}`;
    },
    onStart() {
      $("result").textContent = "두 사람 준비 완료! 게임은 52장에서 열려요";
    },
    onSnapshot() {},
  });
  render();
}

async function leave() {
  if (!room || busy) return;
  busy = true;
  showStatus("퇴장 중…");
  render();
  await Promise.allSettled([room.leave()]);
  room = null;
  busy = false;
  render();
  showStatus("퇴장했어요. 방을 만들거나 코드로 입장하세요");
}

$("create-form").addEventListener("submit", (e) => {
  e.preventDefault();
  enter(1);
});
$("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  enter(2);
});
$("ready").addEventListener("click", () => {
  $("ready").disabled = true;
  room?.ready();
});
$("leave").addEventListener("click", leave);
render();
