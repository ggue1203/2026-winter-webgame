-- 63장: 로그인한 회원도 기존 랭킹을 보고 점수를 저장할 수 있게 한다
-- 기존 정책은 비회원(anon)에게만 열려 있어, 로그인하면 조회와 저장이 모두 거절된다.
-- 비회원 권한, 점수 조건, 기존 기록은 그대로 둔다. 회원도 점수 수정·삭제는 할 수 없다.
-- 67장에서 회원 점수를 별도 테이블로 옮기면 저장(insert) 권한은 다시 거둔다.
begin;

grant select on public.scores to authenticated;
grant insert (nickname, game, score) on public.scores to authenticated;

alter policy "read demo scores" on public.scores to anon, authenticated;
alter policy "insert demo scores" on public.scores to anon, authenticated;

commit;
