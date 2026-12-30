// 62장: 회원가입 화면
// 가입은 두 단계다: 계정 만들기(Auth) → 프로필 저장(DB).
// 두 번째만 실패하면 계정을 다시 만들지 않고 프로필만 다시 저장한다.
import { MemberError, checkAccount, checkProfile, currentMember, saveProfile, signOut, signUp } from "../lib/auth.js";

const $ = (id) => document.getElementById(id);

// signup   새로 가입
// profile  계정은 있고 프로필만 남음
// member   이미 로그인한 회원
// done     가입 완료
let mode = "";
let userId = ""; // profile 단계에서 쓰는 회원 번호
let busy = false;

function showStatus(text) {
  $("status").textContent = text;
}

function setMode(next, message) {
  mode = next;
  $("signup").hidden = !(mode === "signup" || mode === "profile");
  $("account").hidden = mode !== "signup";
  $("submit").textContent = mode === "profile" ? "프로필 저장" : "가입하기";
  const loggedIn = mode === "profile" || mode === "member";
  $("links").hidden = false;
  $("to-login").hidden = loggedIn;
  $("logout").hidden = !loggedIn;
  showStatus(message);
}

function setBusy(on) {
  busy = on;
  $("submit").disabled = on;
  $("logout").disabled = on;
}

function showError(error, prefix = "") {
  if (!(error instanceof MemberError)) console.error(error);
  showStatus(prefix + (error instanceof MemberError ? error.message : "처리하지 못했어요. 새로고침해 주세요"));
  const field = error.field && $(error.field);
  if (field && field.offsetParent) field.focus();
  else $("status").focus();
}

async function submit() {
  const input = { id: $("id").value, name: $("name").value, birth: $("birth").value };
  if (mode === "signup") {
    // 계정을 만들기 전에 모든 칸을 먼저 확인한다
    checkAccount($("email").value, $("password").value);
    checkProfile(input);
    showStatus("가입하는 중…");
    const { user, session } = await signUp($("email").value, $("password").value);
    $("password").value = "";
    if (!session) {
      setMode("done", "확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인하세요");
      return;
    }
    userId = user.id;
    setMode("profile", "프로필을 저장하는 중…");
  } else {
    showStatus("프로필을 저장하는 중…");
  }
  await saveProfile(userId, input);
  try {
    await signOut();
  } catch {
    setMode("member", "가입했어요! 아직 로그인된 상태예요");
    return;
  }
  setMode("done", "가입했어요! 이메일과 비밀번호로 로그인하세요");
}

$("signup").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  setBusy(true);
  const before = mode;
  let failure = null;
  try {
    await submit();
  } catch (error) {
    failure = error;
  }
  setBusy(false);
  if (failure) showError(failure, before === "signup" && mode === "profile" ? "계정은 만들어졌어요. " : "");
  else $("status").focus(); // 폼이 사라지므로 결과 문구로 포커스를 옮긴다
});

$("logout").addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  try {
    await signOut();
    setMode("signup", "로그아웃했어요. 새로 가입할 수 있어요");
  } catch (error) {
    showError(error);
  }
  setBusy(false);
});

// 이미 로그인했거나 프로필이 빠진 계정이면 그에 맞는 화면을 보여 준다
try {
  const member = await currentMember();
  if (!member) setMode("signup", "아래 다섯 칸을 채워 주세요");
  else if (member.profile) setMode("member", `${member.profile.display_name} 님으로 이미 로그인했어요`);
  else {
    userId = member.user.id;
    setMode("profile", "계정은 있어요. 프로필만 저장하면 가입이 끝나요");
  }
} catch (error) {
  showError(error);
}
