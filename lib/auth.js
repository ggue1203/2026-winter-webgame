// 62~66장: 회원가입·로그인·로그아웃·프로필·회원 확인 공통 기능
// 이메일과 비밀번호는 Supabase Auth가 관리한다. 비밀번호를 저장하거나 콘솔에 출력하지 않는다.
import { supabase } from "./supabase.js";

const PASSWORD_MIN = 12; // Supabase의 Minimum password length와 같게
const PASSWORD_MAX_BYTES = 72; // 이보다 긴 비밀번호는 Supabase가 받지 않는다

// 화면에 그대로 보여 줄 수 있는 오류. field는 고쳐야 할 칸의 id
export class MemberError extends Error {
  constructor(message, field = "") {
    super(message);
    this.field = field;
  }
}

// ===== 입력 확인 (DB에도 같은 조건이 있다) =====
function checkName(name) {
  const displayName = name.trim();
  if (!displayName || [...displayName].length > 20) throw new MemberError("이름을 1~20자로 입력하세요", "name");
  return displayName;
}

export function checkProfile({ id, name, birth }) {
  const loginId = id.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(loginId)) throw new MemberError("ID는 영문·숫자·밑줄(_) 3~20자로 입력하세요", "id");
  const displayName = checkName(name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) throw new MemberError("생년월일을 날짜로 입력하세요", "birth");
  return { login_id: loginId, display_name: displayName, birth_date: birth };
}

function checkEmail(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new MemberError("이메일 주소를 확인하세요", "email");
}

export function checkAccount(email, password) {
  checkEmail(email);
  if (password.length < PASSWORD_MIN) throw new MemberError(`비밀번호는 ${PASSWORD_MIN}자 이상 입력하세요`, "password");
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    throw new MemberError("비밀번호가 너무 길어요 (영문 72자, 한글 24자까지)", "password");
  }
}

const AUTH_ERRORS = {
  // 어느 쪽이 틀렸는지 알리면 남의 가입 여부가 드러난다
  invalid_credentials: ["이메일 또는 비밀번호를 확인하세요", "password"],
  email_not_confirmed: ["확인 메일의 링크를 먼저 눌러 주세요"],
  user_already_exists: ["이미 가입한 이메일이에요. 로그인해 주세요", "email"],
  email_exists: ["이미 가입한 이메일이에요. 로그인해 주세요", "email"],
  email_address_invalid: ["사용할 수 없는 이메일 주소예요", "email"],
  validation_failed: ["이메일 주소를 확인하세요", "email"],
  weak_password: ["더 긴 비밀번호를 사용하세요", "password"],
  signup_disabled: ["지금은 새로 가입할 수 없어요"],
  over_request_rate_limit: ["요청이 너무 많아요. 몇 분 뒤 다시 시도하세요"],
  over_email_send_rate_limit: ["요청이 너무 많아요. 한 시간 뒤 다시 시도하세요"],
};

function authError(error) {
  if (error.name === "AuthRetryableFetchError") return new MemberError("연결할 수 없어요. 인터넷을 확인하고 다시 시도하세요");
  const [message, field] = AUTH_ERRORS[error.code] ?? [`처리하지 못했어요 (${error.code ?? error.status ?? "알 수 없는 오류"})`];
  return new MemberError(message, field);
}

// ===== 가입과 프로필 =====
// 계정을 만든다. 이메일 확인이 켜져 있으면 session이 null이다
export async function signUp(email, password) {
  checkAccount(email, password);
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) throw authError(error);
  return data;
}

// 이메일과 비밀번호로 로그인한다
export async function signIn(email, password) {
  checkEmail(email);
  if (!password) throw new MemberError("비밀번호를 입력하세요", "password");
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw authError(error);
}

// 로그인한 회원의 프로필을 만든다. 이미 있으면 그대로 둔다
export async function saveProfile(userId, input) {
  const profile = checkProfile(input);
  const { error } = await supabase.from("edu_member_profiles").insert({ id: userId, ...profile });
  if (!error) return;
  if (error.code === "23505" && error.message.includes("login_id")) {
    throw new MemberError("이미 사용 중인 ID예요. 다른 ID를 입력하세요", "id");
  }
  if (error.code === "23505") return; // 앞선 요청이 이미 저장했다
  if (error.code === "22008") throw new MemberError("생년월일을 확인하세요", "birth");
  throw saveError(error);
}

function saveError(error) {
  return new MemberError(error.code ? `프로필을 저장하지 못했어요 (${error.code})` : "연결할 수 없어요. 인터넷을 확인하고 다시 시도하세요");
}

// 이름을 바꾸고 저장된 이름을 돌려준다
export async function updateName(userId, name) {
  const { data, error } = await supabase
    .from("edu_member_profiles")
    .update({ display_name: checkName(name) })
    .eq("id", userId)
    .select("display_name")
    .maybeSingle();
  if (error) throw saveError(error);
  if (!data) throw new MemberError("바꾼 내용이 없어요. 다시 로그인해 주세요"); // 오류 없이 0줄이 바뀐 경우
  return data.display_name;
}

// 회원의 프로필. 가입을 끝내지 못한 계정이면 null
export async function getProfile(userId, columns = "login_id, display_name") {
  const { data, error } = await supabase.from("edu_member_profiles").select(columns).eq("id", userId).maybeSingle();
  if (error) throw new MemberError("회원 정보를 확인하지 못했어요. 새로고침해 주세요");
  return data;
}

// 이 브라우저의 로그인 상태: { user, profile }. 로그인하지 않았으면 null
export async function currentMember() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw authError(error);
  if (!data.session) return null;
  const { user } = data.session;
  return { user, profile: await getProfile(user.id) };
}

// 로그인 상태를 알려 준다: 화면을 열 때 한 번, 그 뒤로는 바뀔 때마다 (다른 탭에서 바뀐 것도).
// 신호 처리 안에서 바로 Supabase를 부르면 멈출 수 있어 setTimeout으로 한 박자 늦춘다
export function onUser(callback) {
  supabase.auth.onAuthStateChange((event, session) => setTimeout(callback, 0, session?.user ?? null));
}

// 회원 전용 화면의 문지기 (66장). 회원이면 { user, profile }을 돌려준다.
// 비회원은 로그인 화면으로, 가입을 끝내지 못한 계정은 가입 화면으로 보낸다.
// next는 로그인한 뒤 돌아올 곳의 이름 (auth/login.js의 목록).
// 화면 안내일 뿐이고, 실제 입장은 DB 함수와 채널 정책이 막는다 (docs/member-rooms.sql)
export function requireMember(next) {
  const go = (page) => location.replace(new URL("../auth/" + page, import.meta.url));
  let userId = "";
  addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload(); // 뒤로 가기로 되살아난 화면은 로그인 상태가 예전 것일 수 있다
  });
  return new Promise((resolve, reject) => {
    onUser(async (user) => {
      if (!user) return go("login.html?next=" + next); // 다른 탭에서 로그아웃한 경우도 포함
      if (user.id === userId) return;
      if (userId) return location.reload(); // 다른 탭에서 다른 회원으로 로그인함
      userId = user.id;
      try {
        const profile = await getProfile(userId);
        if (profile) resolve({ user, profile });
        else go("signup.html");
      } catch (error) {
        reject(error);
      }
    });
  });
}

// 이 브라우저에서만 로그아웃한다.
// 서버에 연결하지 못해도 브라우저의 로그인 정보가 지워졌으면 로그아웃된 것이다
export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (!error) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) throw authError(error);
}
