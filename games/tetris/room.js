// 51장: 블록 릴레이 2인 대전의 방·준비·통신 (화면은 duel.js가 맡는다)
// 자리는 DB가 정하고(66장, lib/rooms.js), 지금 연결돼 있는지는 Presence로 알고, 준비·시작·종료와 보드는 Broadcast로 바로 알린다.
// Presence는 30초에 6번째 호출하면 서버가 채널을 닫으므로 횟수를 제한하고, 놓친 Broadcast를 메우는 데 쓴다.
// 비공개 채널이라 그 방에 자리가 있는 회원만 접속할 수 있다. 보드와 점수는 각자 계산해 보내므로 조작까지 막지는 못한다.
import { supabase } from "../../lib/supabase.js";

const START_DELAY = 3000; // 둘 다 준비한 뒤 시작까지
const TRACK_LIMIT = 4; // TRACK_WINDOW 동안 Presence를 보내는 최대 횟수 (서버 한도는 30초에 5번)
const TRACK_WINDOW = 31000;
const SEARCH_TIME = 5000; // 이만큼 기다려도 1P가 없으면 코드를 확인하라고 알린다

function safeName(value) {
  return typeof value === "string" && value.trim() ? value.slice(0, 20) : "익명";
}

// seat: 예약한 자리 { code, role, keepAlive, leave }. role은 1(방장) 또는 2
// onStatus(문구, 끝났는지)  안내할 말이 있을 때. 두 번째 값이 true면 이 방은 더 쓸 수 없다
// onInfo(정보)              두 사람이 연결돼 있고 상태가 바뀔 때
// onStart(경기 번호, 시각)  둘 다 준비해서 경기가 시작될 때. 시각은 이 기기의 시계 기준
// onSnapshot(상태)          상대가 보낸 보드를 받을 때 (52장)
export function openRoom({ seat, name, onStatus, onInfo, onStart, onSnapshot }) {
  const { role } = seat;
  // 상대와 공유하는 내 정보
  const me = {
    id: crypto.randomUUID(),
    v: 0, // 바뀔 때마다 1씩 커진다. Presence와 Broadcast 중 새 소식을 고르는 데 쓴다
    role,
    name,
    guest: "", // 1P가 지정한 2P의 id
    match: 0, // 1P가 정하는 현재 경기 번호
    readyFor: 0, // 준비한 경기 번호
    doneFor: 0, // 끝낸 경기 번호
  };
  let active = true;
  let registered = false;
  let peer = null; // 상대의 정보
  let match = 0; // 내가 시작한 경기 번호
  let searchTimer = null;
  let trackTimer = null;
  const trackedAt = []; // 최근에 Presence를 보낸 시각
  const heard = new Map(); // 참가자 id → Broadcast로 받은 최신 정보
  let closing = null;
  let queue = Promise.resolve();

  const channel = supabase.channel("block-relay:" + seat.code, {
    config: { private: true, presence: { key: me.id }, broadcast: { self: false, ack: false } },
  });

  function close() {
    active = false;
    clearTimeout(searchTimer);
    clearTimeout(trackTimer);
    closing ??= Promise.allSettled([supabase.removeChannel(channel), seat.leave()]);
    return closing;
  }

  // 중단된 경기는 이어서 할 수 없다
  function fail(message) {
    if (!active) return;
    close();
    onStatus(message + " — 퇴장 후 새 방에서 시작하세요", true);
  }

  // 소식이 겹쳐 와도 한 번에 하나씩 순서대로 처리한다
  function run(job) {
    queue = queue
      .then(() => active && job())
      .catch((e) => {
        console.error(e);
        fail("연결 오류가 났어요");
      });
    return queue;
  }

  // 한도에 걸리면 자리가 날 때까지 미뤘다가 그때의 최신 정보를 한 번만 보낸다
  function track() {
    if (trackTimer) return;
    const now = performance.now();
    while (trackedAt.length && now - trackedAt[0] >= TRACK_WINDOW) trackedAt.shift();
    const wait = trackedAt.length < TRACK_LIMIT ? 0 : TRACK_WINDOW - (now - trackedAt[0]);
    trackTimer = setTimeout(async () => {
      trackTimer = null;
      trackedAt.push(performance.now());
      const result = await channel.track(me).catch((e) => e.message);
      if (result !== "ok") fail(`연결 오류가 났어요 (${result})`);
    }, wait);
  }

  // 내 정보가 바뀌었음을 알린다. 이 전송이 빠져도 track()이 나중에 메운다
  function share() {
    me.v++;
    channel.send({ type: "broadcast", event: "state", payload: me }).catch(() => {});
    track();
  }

  function present() {
    return Object.values(channel.presenceState()).flat();
  }

  // 참가자 상태가 바뀔 때마다 다시 판단한다. changed: 내 정보를 바꿔서 알려야 하면 true
  function sync(changed = false) {
    if (!registered) return;
    const people = present()
      .map((p) => (heard.get(p?.id)?.v > p?.v ? heard.get(p.id) : p))
      .filter(
        (p) =>
          p &&
          typeof p.id === "string" &&
          p.id !== me.id &&
          [p.match, p.readyFor, p.doneFor].every(Number.isInteger)
      );

    if (role === 1) {
      let guest = people.find((p) => p.role === 2 && p.id === me.guest);
      if (!guest) {
        if (me.match) return fail("상대와 연결이 끊겼어요");
        // 경기 전에 2P가 나갔으면 기다리던 다음 사람에게 자리를 준다
        guest = people.filter((p) => p.role === 2).sort((a, b) => a.id.localeCompare(b.id))[0];
        if (guest) {
          me.guest = guest.id;
          me.readyFor = 0; // 상대가 달라졌으니 준비도 다시 받는다
          changed = true;
        }
      }
      peer = guest ?? null;
    } else {
      const host = people.find((p) => p.role === 1 && p.guest === me.id);
      if (peer && host?.id !== peer.id) return fail("1P와 연결이 끊겼어요");
      peer = host ?? null;
    }

    if (peer) {
      const host = role === 1 ? me : peer;
      const next = host.match + 1;
      if (role === 1 && isOver(me, peer) && me.readyFor === next && peer.readyFor === next) {
        me.match = next;
        changed = true;
      }
    }
    if (changed) share();
    if (!peer) {
      onStatus(waitingText(people), false);
      return;
    }

    const host = role === 1 ? me : peer;
    if (host.match > match) {
      match = host.match;
      // 기기마다 시계가 다를 수 있어서 시각을 주고받지 않고, 각자 신호를 받은 때부터 센다
      onStart(match, Date.now() + START_DELAY);
    }
    const over = isOver(host, role === 1 ? peer : me);
    onInfo({
      peerName: safeName(peer.name),
      match,
      over, // 아직 시작 전이거나 두 사람 모두 끝난 상태
      ready: over && me.readyFor === host.match + 1,
      peerReady: over && peer.readyFor === host.match + 1,
      canReady: over && me.readyFor !== host.match + 1,
    });
  }

  function isOver(host, guest) {
    return host.match === 0 || (host.doneFor === host.match && guest.doneFor === host.match);
  }

  function waitingText(people) {
    if (role === 1) return "2P를 기다리는 중… 방 코드를 알려 주세요";
    const host = people.find((p) => p.role === 1);
    if (host) return host.guest ? "정원이 찬 방이에요 (정원 초과). 다른 방을 이용하세요" : "1P와 연결하는 중…";
    return searchTimer ? "방을 찾는 중…" : "방을 찾지 못했어요. 방 코드를 확인하세요";
  }

  seat.keepAlive((e) => fail(e.message));
  channel
    .on("presence", { event: "sync" }, () => run(sync))
    .on("broadcast", { event: "state" }, ({ payload }) =>
      run(() => {
        if (!Number.isInteger(payload?.v) || !present().some((p) => p.id === payload.id)) return;
        if (heard.get(payload.id)?.v >= payload.v) return;
        heard.set(payload.id, payload);
        sync();
      })
    )
    .on("broadcast", { event: "snapshot" }, ({ payload }) => {
      // 상대가 보낸 이번 경기의 소식만 받는다
      if (active && peer && match > 0 && payload?.from === peer.id && payload.match === match) onSnapshot(payload);
    })
    .subscribe((state) => {
      if (!active) return;
      if (state !== "SUBSCRIBED") {
        fail(`실시간 연결이 끊겼어요 (${state})`);
        return;
      }
      run(() => {
        if (registered) return;
        searchTimer = setTimeout(() => {
          searchTimer = null;
          run(sync);
        }, SEARCH_TIME);
        registered = true;
        track();
        sync();
      });
    });

  return {
    // 다음 경기 준비. 두 사람이 모두 준비해야 시작한다
    ready: () =>
      run(() => {
        if (!registered || !peer) return;
        const host = role === 1 ? me : peer;
        const next = host.match + 1;
        if (me.readyFor === next || !isOver(host, role === 1 ? peer : me)) return;
        me.readyFor = next;
        sync(true);
      }),
    // 내 경기가 끝났음을 알린다 (52장)
    finish: () =>
      run(() => {
        if (!match || me.doneFor === match) return;
        me.doneFor = match;
        sync(true);
      }),
    // 내 보드를 상대에게 보낸다 (52장)
    async send(snapshot) {
      if (!active || !peer || !match) return "error";
      return channel.send({ type: "broadcast", event: "snapshot", payload: { ...snapshot, from: me.id, match } });
    },
    leave: close,
  };
}
