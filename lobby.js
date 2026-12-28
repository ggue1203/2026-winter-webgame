// 48장: Supabase Realtime 대기방 (채널 입장·퇴장)
import { supabase } from "./lib/supabase.js";

const $ = (selector) => document.querySelector(selector);
let channel = null; // 지금 들어가 있는 채널
let action = 0; // 버튼을 누를 때마다 1씩 증가. 기다리는 사이 다른 버튼을 눌렀는지 확인용

// Realtime 상태 코드를 한국어로 (코드도 같이 보여 줘서 교재 표와 비교할 수 있게)
const STATUS_TEXT = {
  SUBSCRIBED: "연결 성공: 같은 방에 들어온 사람과 연결돼요",
  CHANNEL_ERROR: "연결 오류: 프로젝트 주소·공개 키·Realtime 설정을 확인하세요",
  TIMED_OUT: "시간 초과: 네트워크 상태를 확인하세요",
  CLOSED: "연결이 끊겼어요",
};
function showStatus(code) {
  $("#status").textContent = `${STATUS_TEXT[code] ?? code} (${code})`;
}

// 채널에서 나간다 (입장 버튼을 다시 누를 때도 먼저 나간다)
async function disconnect() {
  const old = channel;
  channel = null;
  $("#ready").disabled = true;
  $("#members").replaceChildren();
  if (old) await supabase.removeChannel(old);
}

$("#leave").addEventListener("click", async () => {
  action++;
  await disconnect();
  $("#status").textContent = "퇴장했어요";
});

$("#join").addEventListener("click", async () => {
  const myAction = ++action;
  await disconnect();
  if (myAction !== action) return; // 기다리는 사이 퇴장이나 다른 입장을 눌렀으면 멈춘다
  const room = $("#room").value.trim();
  if (!/^[a-zA-Z0-9_-]{1,30}$/.test(room)) {
    $("#status").textContent = "방 이름을 확인하세요 (영문·숫자·_·-, 30자 이내)";
    return;
  }
  $("#status").textContent = "입장 중…";
  const c = supabase.channel("arcade:" + room);
  channel = c;
  c.subscribe((status) => {
    if (channel === c) showStatus(status); // 이미 나간 채널의 늦은 소식은 무시
  });
});
