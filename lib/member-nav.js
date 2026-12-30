// 64장: 로그인 상태에 따라 바뀌는 홈의 회원 메뉴
// 화면 안내일 뿐 보안 장치가 아니다. 실제 입장 제한은 각 페이지의 requireMember와 DB가 한다 (66장).
// 이 파일을 불러오지 못해도 게임과 링크는 그대로 동작한다.
import { getProfile, onUser, signOut } from "./auth.js";

const $ = (id) => document.getElementById(id);
const status = $("member-status");
const memberLinks = [...document.querySelectorAll("[data-next]")].map((link) => ({ link, page: link.href }));

let userId; // 지금 보여 주는 회원 번호. 비회원이면 null
let named = false; // 이름까지 보여 줬는지

function showMenu(loggedIn) {
  $("login-link").hidden = loggedIn;
  $("signup-link").hidden = loggedIn;
  $("profile-link").hidden = !loggedIn;
  $("logout-button").hidden = !loggedIn;
  // 비회원이 채팅방·2인 대전을 누르면 로그인 화면으로 안내한다
  for (const { link, page } of memberLinks) {
    link.href = loggedIn ? page : `auth/login.html?next=${link.dataset.next}`;
  }
}

onUser(async (user) => {
  const id = user?.id ?? null;
  if (id === userId && (named || !id)) return; // 탭으로 돌아올 때마다 오는 같은 신호
  const changed = id !== userId;
  userId = id;
  named = false;
  showMenu(Boolean(id));
  if (!id) {
    if (changed && status.textContent) status.textContent = "로그아웃했어요";
    return;
  }
  status.textContent = "회원 확인 중…";
  let text;
  let profile;
  try {
    profile = await getProfile(id);
    text = profile ? `${profile.display_name} 님` : "가입을 마무리해 주세요";
  } catch (error) {
    text = error.message;
  }
  if (id !== userId) return; // 기다리는 사이 로그인 상태가 바뀜
  named = Boolean(profile);
  status.textContent = text;
  $("profile-link").textContent = profile === null ? "프로필 완료" : "마이페이지";
  $("profile-link").href = profile === null ? "auth/signup.html" : "auth/profile.html";
});

$("logout-button").addEventListener("click", async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  try {
    await signOut(); // 성공하면 onUser가 메뉴를 바꾼다
  } catch (error) {
    status.textContent = error.message;
  }
  button.disabled = false;
  status.focus();
});

// 뒤로 가기로 되살아난 화면은 로그인 상태가 예전 것일 수 있다
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
