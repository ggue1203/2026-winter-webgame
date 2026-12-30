// 63장: 로그인 화면. 이미 로그인했으면 로그아웃 버튼을 보여 준다
import { MemberError, currentMember, signIn, signOut } from "../lib/auth.js";

const $ = (id) => document.getElementById(id);
let busy = false;

// 회원 전용 화면에 들어가려다 왔으면 로그인한 뒤 그곳으로 보낸다.
// 주소에 적힌 값은 이 목록에 있을 때만 쓴다
const NEXT = new Map([
  ["chat", ["채팅방은", "../lobby.html"]],
  ["rps", ["가위바위보 대전은", "../games/rps/multi.html"]],
  ["tetris", ["블록 릴레이 대전은", "../games/tetris/duel.html"]],
  ["profile", ["마이페이지는", "profile.html"]],
]);
const [nextName, nextPage] = NEXT.get(new URLSearchParams(location.search).get("next")) ?? ["", "../index.html"];

function show(loggedIn, message) {
  $("login").hidden = loggedIn;
  $("links").hidden = false;
  $("to-signup").hidden = loggedIn;
  $("logout").hidden = !loggedIn;
  $("status").textContent = message;
}

function setBusy(on) {
  busy = on;
  $("submit").disabled = on;
  $("logout").disabled = on;
}

function showError(error) {
  if (!(error instanceof MemberError)) console.error(error);
  $("status").textContent = error instanceof MemberError ? error.message : "처리하지 못했어요. 새로고침해 주세요";
  const field = error.field && $(error.field);
  if (field && field.offsetParent) field.focus();
  else $("status").focus();
}

$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  setBusy(true);
  $("status").textContent = "로그인하는 중…";
  try {
    await signIn($("email").value, $("password").value);
  } catch (error) {
    $("password").value = "";
    setBusy(false);
    showError(error);
    return;
  }
  $("password").value = "";
  // 가입 도중 프로필을 저장하지 못한 계정은 가입 화면에서 마무리한다
  const member = await currentMember().catch(() => null);
  location.replace(member && !member.profile ? "signup.html" : nextPage);
});

$("logout").addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  let failure = null;
  try {
    await signOut();
  } catch (error) {
    failure = error;
  }
  setBusy(false);
  if (failure) {
    showError(failure);
    return;
  }
  show(false, "로그아웃했어요");
  $("status").focus();
});

try {
  const member = await currentMember();
  if (!member) show(false, nextName ? `${nextName} 로그인하고 이용해 주세요` : "이메일과 비밀번호를 입력하세요");
  else if (member.profile && nextName) location.replace(nextPage);
  else if (member.profile) show(true, `${member.profile.display_name} 님으로 로그인했어요`);
  else location.replace("signup.html");
} catch (error) {
  showError(error);
}
