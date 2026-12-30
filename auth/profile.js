// 65장: 마이페이지. 내 프로필만 읽고 이름만 바꾼다 (DB 정책도 자기 행만 허용한다)
import { MemberError, getProfile, onUser, signOut, updateName } from "../lib/auth.js";

const $ = (id) => document.getElementById(id);
let userId = "";
let busy = false;
let leaving = false; // 여기서 로그아웃을 눌렀는지

function setBusy(on) {
  busy = on;
  $("submit").disabled = on;
  $("logout").disabled = on;
}

function showError(error) {
  if (!(error instanceof MemberError)) console.error(error);
  $("status").textContent = error instanceof MemberError ? error.message : "처리하지 못했어요. 새로고침해 주세요";
  if (error.field) $(error.field).focus();
  else $("status").focus();
}

onUser(async (user) => {
  if (!user) {
    // 비회원이거나 로그아웃함 (다른 탭 포함). 내 정보를 화면에 남기지 않는다
    $("mypage").hidden = true;
    location.replace(leaving ? "../index.html" : "login.html?next=profile");
    return;
  }
  if (user.id === userId) return;
  if (userId) {
    location.reload(); // 다른 탭에서 다른 회원으로 로그인함
    return;
  }
  userId = user.id;
  try {
    const profile = await getProfile(userId, "login_id, display_name, birth_date");
    if (!profile) {
      location.replace("signup.html"); // 가입을 끝내지 못한 계정은 가입 화면에서 마무리한다
      return;
    }
    $("login-id").textContent = profile.login_id;
    $("email").textContent = user.email;
    $("birth").textContent = profile.birth_date;
    $("name").value = profile.display_name;
    $("mypage").hidden = false;
    $("status").textContent = `${profile.display_name} 님의 마이페이지`;
  } catch (error) {
    showError(error);
  }
});

$("profile").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  setBusy(true);
  $("status").textContent = "저장하는 중…";
  let failure = null;
  try {
    const name = await updateName(userId, $("name").value);
    $("name").value = name;
    $("status").textContent = `저장했어요! 이제 ${name} 님이에요`;
  } catch (error) {
    failure = error;
  }
  setBusy(false);
  if (failure) showError(failure);
});

$("logout").addEventListener("click", async () => {
  if (busy) return;
  setBusy(true);
  leaving = true;
  try {
    await signOut(); // 성공하면 onUser가 홈으로 보낸다
  } catch (error) {
    leaving = false;
    setBusy(false);
    showError(error);
  }
});

// 뒤로 가기로 되살아난 화면에는 로그아웃 전의 내 정보가 남아 있을 수 있다
addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
