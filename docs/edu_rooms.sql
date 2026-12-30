-- 49장: 방 관리 테이블과 함수 (교재 3-1)
-- Supabase → SQL Editor → New query에 전체를 붙여 넣고 Run을 누른다. 한 번만 실행하면 된다.
-- 기존 scores 테이블과 정책은 건드리지 않는다.
-- 66장(docs/member-rooms.sql)을 실행한 뒤에는 다시 실행하지 않는다. 비회원 권한이 다시 열린다.
begin;

create table if not exists public.edu_rooms (
  code text primary key check (code ~ '^[0-9a-f]{8}$'),
  kind text not null check (kind in ('chat','rps')),
  title text not null check (char_length(title) between 1 and 30),
  capacity integer not null check (capacity between 2 and 20),
  sealed boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.edu_room_seats (
  code text not null references public.edu_rooms(code) on delete cascade,
  token uuid not null,
  role integer not null check (role in (1,2)),
  expires_at timestamptz not null,
  primary key (code,token)
);
create unique index if not exists edu_one_host
  on public.edu_room_seats(code) where role = 1;

alter table public.edu_rooms enable row level security;
alter table public.edu_room_seats enable row level security;
revoke all on public.edu_rooms, public.edu_room_seats
  from public, anon, authenticated;

create or replace function public.edu_room_action(
  p_action text, p_kind text, p_code text,
  p_title text, p_capacity integer, p_token uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.edu_rooms%rowtype;
  c text;
  n integer;
  v_role integer;
  v_now timestamptz := clock_timestamp();
begin
  if p_kind is null or p_kind not in ('chat','rps') then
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

  if p_token is null then raise exception 'Missing session'; end if;

  if p_action = 'create' then
    if p_title is null or char_length(btrim(p_title)) not between 1 and 30
       or p_capacity is null or p_capacity not between 2 and 20
       or (p_kind='rps' and p_capacity<>2) then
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
      values(c,p_token,1,v_now+interval '120 seconds');
    return jsonb_build_object('code',c,'role',1,'capacity',p_capacity);
  end if;

  -- 같은 방의 변경 요청은 한 번에 처리한다.
  select * into r from public.edu_rooms
  where code=p_code and kind=p_kind for update;
  if not found then raise exception 'Room closed'; end if;

  if p_action = 'leave' then
    select role into v_role from public.edu_room_seats
      where code=r.code and token=p_token;
    if v_role=1 then
      delete from public.edu_rooms where code=r.code;
    else
      delete from public.edu_room_seats
        where code=r.code and token=p_token;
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
      where code=r.code and token=p_token and expires_at>v_now;
    if not found then raise exception 'Seat expired'; end if;
    return jsonb_build_object('ok',true);
  end if;

  if p_action = 'join' then
    select role into v_role from public.edu_room_seats
      where code=r.code and token=p_token and expires_at>v_now;
    if found then
      return jsonb_build_object('code',r.code,'role',v_role,
                                'capacity',r.capacity);
    end if;
    select count(*) into n from public.edu_room_seats
      where code=r.code and expires_at>v_now;
    if r.sealed or n>=r.capacity then
      raise exception 'Room full';
    end if;
    insert into public.edu_room_seats(code,token,role,expires_at)
      values(r.code,p_token,2,v_now+interval '120 seconds');
    if r.kind='rps' then
      update public.edu_rooms set sealed=true where code=r.code;
    end if;
    return jsonb_build_object('code',r.code,'role',2,
                              'capacity',r.capacity);
  end if;

  raise exception 'Unknown action';
end;
$$;

revoke execute on function public.edu_room_action(
  text,text,text,text,integer,uuid) from public, anon, authenticated;
grant execute on function public.edu_room_action(
  text,text,text,text,integer,uuid) to anon, authenticated;
commit;
