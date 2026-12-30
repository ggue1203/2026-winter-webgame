-- 61장: 회원 프로필 테이블과 접근 정책
-- 기존 scores와 방 테이블은 건드리지 않는다. 한 번만 실행한다.
-- 비밀번호와 이메일은 Supabase Auth가 관리하므로 여기에 저장하지 않는다.
--
-- 교재와 다른 점
--   1. 본인 이메일로 가입하므로 "이메일 = ID@arcade.example.com" 조건을 뺐다.
--   2. 이름 앞뒤에 공백이 있거나 공백뿐이면 거절한다.
--   3. 가입 시각(created_at)은 회원이 직접 정할 수 없다.
begin;

create table public.edu_member_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  login_id text unique not null
    check (login_id ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null
    check (char_length(display_name) between 1 and 20 and display_name = btrim(display_name)),
  birth_date date not null, -- 연습용 날짜. 나이나 실제 생일인지는 확인하지 않는다
  created_at timestamptz not null default now()
);

-- 권한: 비회원은 접근 불가. 회원은 조회, 생성, 이름 수정만 가능 (삭제 불가)
alter table public.edu_member_profiles enable row level security;
revoke all on public.edu_member_profiles from public, anon, authenticated;
grant select on public.edu_member_profiles to authenticated;
grant insert (id, login_id, display_name, birth_date) on public.edu_member_profiles to authenticated;
grant update (display_name) on public.edu_member_profiles to authenticated;

-- 정책: 회원도 자기 행만 다룰 수 있다
create policy member_read_self on public.edu_member_profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy member_insert_self on public.edu_member_profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy member_update_self on public.edu_member_profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

commit;
