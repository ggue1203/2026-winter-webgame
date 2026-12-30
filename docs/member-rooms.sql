-- 66장: 채팅방과 2인 대전을 회원 전용으로 바꾼다
-- 먼저 docs/edu_rooms.sql(49장)과 docs/member-schema.sql(61장)이 실행돼 있어야 한다.
-- 이 파일을 실행한 뒤에는 docs/edu_rooms.sql을 다시 실행하지 않는다 (비회원 권한이 다시 열린다).
--
-- 교재와 다른 점
--   1. 함수를 둘로 나누지 않고, 기존 함수 안에서 회원을 확인한다. 바꾸기 전 원본은 docs/edu_rooms.sql에 있다.
--   2. 자리가 만료된 회원이 같은 방에 다시 들어올 수 있다. (교재대로면 중복 키 오류가 난다)
--   3. 새로고침한 회원이 다시 들어오면 자리도 함께 연장한다.
--   4. 블록 대전은 입장 마감을 하지 않는다. 경기 전에 2P가 나가면 다음 사람이 들어올 수 있고, 정원 2명은 그대로 지킨다.
begin;

-- ===== 1. 방 종류에 블록 대전(block) 추가 =====
alter table public.edu_rooms drop constraint edu_rooms_kind_check;
alter table public.edu_rooms add constraint edu_rooms_kind_check
  check (kind in ('chat','rps','block'));

-- ===== 2. 방 함수: 회원만 쓸 수 있고, 자리는 회원 번호로 구분한다 =====
-- p_token은 쓰지 않는다. 브라우저가 보낸 번호를 믿지 않고 서버가 확인한 회원 번호를 쓴다.
create or replace function public.edu_room_action(
  p_action text, p_kind text, p_code text,
  p_title text, p_capacity integer, p_token uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  r public.edu_rooms%rowtype;
  c text;
  n integer;
  v_role integer;
  v_now timestamptz := clock_timestamp();
begin
  if u is null or not exists (
    select 1 from public.edu_member_profiles where id=u
  ) then
    raise exception 'Member login required';
  end if;
  if p_kind is null or p_kind not in ('chat','rps','block') then
    raise exception 'Unknown room type';
  end if;

  if p_action = 'list' then
    return coalesce((
      select jsonb_agg(to_jsonb(q) order by q.created_at desc)
      from (
        select a.code,a.title,a.capacity,a.sealed,a.created_at,
          (select count(*) from public.edu_room_seats s
           where s.code=a.code and s.expires_at>v_now) as occupied
        from public.edu_rooms a
        where a.kind=p_kind and exists (
          select 1 from public.edu_room_seats h
          where h.code=a.code and h.role=1 and h.expires_at>v_now
        )
        order by a.created_at desc limit 50
      ) q
    ), '[]'::jsonb);
  end if;

  if p_action = 'create' then
    if p_title is null or char_length(btrim(p_title)) not between 1 and 30
       or p_capacity is null or p_capacity not between 2 and 20
       or (p_kind in ('rps','block') and p_capacity<>2) then
      raise exception 'Invalid room settings';
    end if;
    loop
      c := substr(replace(gen_random_uuid()::text,'-',''),1,8);
      insert into public.edu_rooms(code,kind,title,capacity)
      values(c,p_kind,btrim(p_title),p_capacity)
      on conflict(code) do nothing;
      exit when found;
    end loop;
    insert into public.edu_room_seats(code,token,role,expires_at)
      values(c,u,1,v_now+interval '120 seconds');
    return jsonb_build_object('code',c,'role',1,'capacity',p_capacity);
  end if;

  -- 같은 방의 변경 요청은 한 번에 처리한다.
  select * into r from public.edu_rooms
  where code=p_code and kind=p_kind for update;
  if not found then raise exception 'Room closed'; end if;

  if p_action = 'leave' then
    select role into v_role from public.edu_room_seats
      where code=r.code and token=u;
    if v_role=1 then
      delete from public.edu_rooms where code=r.code;
    else
      delete from public.edu_room_seats
        where code=r.code and token=u;
    end if;
    return jsonb_build_object('ok',true);
  end if;

  -- 잠금을 얻은 뒤 현재 시각을 다시 확인한다.
  v_now := clock_timestamp();
  if not exists(select 1 from public.edu_room_seats
    where code=r.code and role=1 and expires_at>v_now) then
    raise exception 'Room closed';
  end if;

  if p_action = 'renew' then
    update public.edu_room_seats
      set expires_at=v_now+interval '120 seconds'
      where code=r.code and token=u and expires_at>v_now;
    if not found then raise exception 'Seat expired'; end if;
    return jsonb_build_object('ok',true);
  end if;

  if p_action = 'join' then
    -- 이미 자리가 있는 회원은 그 자리를 연장해서 돌려준다.
    update public.edu_room_seats
      set expires_at=v_now+interval '120 seconds'
      where code=r.code and token=u and expires_at>v_now
      returning role into v_role;
    if found then
      return jsonb_build_object('code',r.code,'role',v_role,
                                'capacity',r.capacity);
    end if;
    -- 만료된 자리를 치운다. 남겨 두면 같은 회원이 다시 들어올 때 중복 키 오류가 난다.
    delete from public.edu_room_seats
      where code=r.code and expires_at<=v_now;
    select count(*) into n from public.edu_room_seats
      where code=r.code;
    if r.sealed or n>=r.capacity then
      raise exception 'Room full';
    end if;
    insert into public.edu_room_seats(code,token,role,expires_at)
      values(r.code,u,2,v_now+interval '120 seconds');
    if r.kind='rps' then
      update public.edu_rooms set sealed=true where code=r.code;
    end if;
    return jsonb_build_object('code',r.code,'role',2,
                              'capacity',r.capacity);
  end if;

  raise exception 'Unknown action';
end;
$$;

revoke all on function public.edu_room_action(
  text,text,text,text,integer,uuid) from public, anon, authenticated;
grant execute on function public.edu_room_action(
  text,text,text,text,integer,uuid) to authenticated;

-- ===== 3. 비공개 실시간 채널: 그 방에 자리가 있는 회원만 듣고 보낼 수 있다 =====
create function public.edu_can_enter_topic(p_topic text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.edu_room_seats s
    join public.edu_rooms r on r.code=s.code
    where s.token=(select auth.uid()) and s.expires_at>now()
      and p_topic = case r.kind
        when 'chat' then 'arcade:'||r.code
        when 'rps' then 'rps:'||r.code
        when 'block' then 'block-relay:'||r.code
      end
      and exists (
        select 1 from public.edu_room_seats h
        where h.code=r.code and h.role=1 and h.expires_at>now()
      )
  );
$$;
revoke all on function public.edu_can_enter_topic(text)
  from public, anon, authenticated;
grant execute on function public.edu_can_enter_topic(text) to authenticated;

create policy edu_member_realtime_read on realtime.messages
  for select to authenticated
  using (extension in ('broadcast','presence')
    and (select public.edu_can_enter_topic((select realtime.topic()))));
create policy edu_member_realtime_write on realtime.messages
  for insert to authenticated
  with check (extension in ('broadcast','presence')
    and (select public.edu_can_enter_topic((select realtime.topic()))));

commit;
