// 49장: 방 목록·자리 예약 공통 모듈 (채팅방과 50장 가위바위보 대전방이 함께 사용)
// 정원 검사는 DB 함수 edu_room_action이 한다 (docs/edu_rooms.sql)
import { supabase } from "./supabase.js";

const LIST_INTERVAL = 10_000; // 목록 자동 조회 간격
const RENEW_INTERVAL = 30_000; // 자리 연장 간격
const SEAT_LIFETIME = 120_000; // 연장하지 않으면 서버에서 자리가 만료되는 시간 (SQL과 같은 값)

// DB 함수가 돌려주는 오류를 한국어로 (원래 코드도 같이 보여 줘서 교재 표와 비교할 수 있게)
const ERROR_TEXT = {
  "Room full": "정원이 찼어요",
  "Room closed": "방이 닫혔어요",
  "Seat expired": "자리가 만료됐어요",
  "Invalid room settings": "방 이름이나 정원을 확인하세요",
};
const SEAT_LOST = ["Room closed", "Seat expired"]; // 다시 시도해도 소용없는 오류

async function call(action, kind, code = "", title = "", capacity = 2, token = null) {
  const { data, error } = await supabase.rpc("edu_room_action", {
    p_action: action,
    p_kind: kind,
    p_code: code,
    p_title: title,
    p_capacity: capacity,
    p_token: token,
  });
  if (!error) return data;
  let message = error.message;
  if (error.code === "PGRST202") message = "방 관리 SQL(docs/edu_rooms.sql)을 먼저 실행하세요 (PGRST202)";
  else if (ERROR_TEXT[message]) message = `${ERROR_TEXT[message]} (${message})`;
  const e = new Error(message);
  e.seatLost = SEAT_LOST.includes(error.message);
  throw e;
}

export const roomList = (kind) => call("list", kind);

// 자리 예약: 방을 만들거나(create) 코드로 들어간다
export async function reserve(kind, { create = false, code = "", title = "", capacity = 2 } = {}) {
  // 토큰은 비밀번호처럼 다룬다. URL, 채널 메시지, 콘솔에 내보내지 않는다.
  const token = crypto.randomUUID();
  const data = await call(create ? "create" : "join", kind, code, title, capacity, token);
  let closed = false;
  let timer = null;
  let renewing = false;
  let lastRenewed = Date.now();

  return {
    ...data,

    // 30초마다 자리를 연장한다. 자리를 정말 잃었을 때만 onLost를 부른다.
    // (교재 코드는 한 번만 실패해도 퇴장한다. 여기서는 잠깐 끊긴 경우 다음 차례에 다시 시도한다)
    keepAlive(onLost) {
      if (closed || timer) return;
      timer = setInterval(async () => {
        if (closed || renewing) return;
        renewing = true;
        try {
          await call("renew", kind, data.code, "", 2, token);
          lastRenewed = Date.now();
        } catch (e) {
          const expired = Date.now() - lastRenewed >= SEAT_LIFETIME;
          if (!closed && (e.seatLost || expired)) {
            clearInterval(timer);
            onLost(e.seatLost ? e : new Error("연결이 오래 끊겨 자리가 만료됐어요"));
          }
        } finally {
          renewing = false;
        }
      }, RENEW_INTERVAL);
    },

    async leave() {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      try {
        await call("leave", kind, data.code, "", 2, token);
      } catch {
        // 반환하지 못해도 서버에서 120초 뒤 만료된다
      }
    },
  };
}

// 방 목록 화면. 페이지에 #room-list, #room-list-status, #room-refresh가 있어야 한다.
// isBusy()가 true인 동안(입장 중이거나 방 안에 있을 때)은 조회하지 않는다.
export function directory(kind, onJoin, isBusy) {
  const list = document.getElementById("room-list");
  const status = document.getElementById("room-list-status");
  let loading = false;
  let shown = ""; // 지금 화면에 그려진 목록

  // 같은 문장을 다시 넣으면 화면 낭독기가 10초마다 반복해서 읽으므로 바뀔 때만 넣는다
  function showStatus(text) {
    if (status.textContent !== text) status.textContent = text;
  }

  function item(room) {
    const li = document.createElement("li");
    const label = document.createElement("span");
    const name = document.createElement("span");
    const count = document.createElement("span");
    const button = document.createElement("button");
    const full = room.sealed || room.occupied >= room.capacity;
    label.className = "room-label";
    name.className = "room-name";
    count.className = "room-count";
    name.textContent = room.title; // 방 이름은 textContent로 넣어 HTML로 해석되지 않게
    count.textContent = `${room.occupied}/${room.capacity} · ${full ? "입장 마감" : "입장 가능"}`;
    button.type = "button";
    button.className = "btn";
    button.textContent = full ? "마감" : "입장";
    button.setAttribute("aria-label", `${room.title} ${button.textContent}`);
    button.disabled = full;
    button.addEventListener("click", () => {
      if (!isBusy()) onJoin(room.code);
    });
    label.append(name, count);
    li.append(label, button);
    return li;
  }

  async function refresh() {
    if (loading || isBusy()) return;
    loading = true;
    try {
      const rooms = await roomList(kind);
      if (isBusy()) return; // 기다리는 사이 입장했으면 그리지 않는다
      showStatus(rooms.length ? "방을 선택하세요." : "대기방이 없어요. 새 방을 만들어 보세요.");
      const next = JSON.stringify(rooms);
      if (next === shown) return; // 바뀐 게 없으면 그대로 둬서 키보드 포커스를 지킨다
      list.replaceChildren(...rooms.map(item));
      shown = next;
    } catch (e) {
      showStatus("목록 조회 실패: " + e.message);
    } finally {
      loading = false;
    }
  }

  document.getElementById("room-refresh").addEventListener("click", refresh);
  const timer = setInterval(refresh, LIST_INTERVAL);
  refresh();
  return { refresh, stop: () => clearInterval(timer) };
}
