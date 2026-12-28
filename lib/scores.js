// 46장: 점수 저장과 조회 (세 게임과 랭킹이 함께 사용)
import { supabase } from "./supabase.js";

const GAMES = ["rps", "tetris", "blackjack"];

// 점수 저장. 입력값이 틀리면 서버에 보내기 전에 오류를 낸다 (DB의 CHECK·RLS 조건과 같음)
export async function saveScore(nickname, game, score) {
  nickname = nickname.trim();
  if (
    !nickname ||
    nickname.length > 20 ||
    !GAMES.includes(game) ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > 1000000
  ) {
    throw new Error("입력값을 확인하세요.");
  }
  const { error } = await supabase.from("scores").insert({ nickname, game, score });
  if (error) throw error;
}

// 게임별 TOP 5: 점수 높은 순, 같으면 먼저 기록한 순
export async function topScores(game) {
  const { data, error } = await supabase
    .from("scores")
    .select("nickname,score,created_at")
    .eq("game", game)
    .order("score", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(5);
  if (error) throw error;
  return data;
}
