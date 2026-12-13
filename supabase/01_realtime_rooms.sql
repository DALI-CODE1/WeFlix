-- WeFlix Milestone 2.5 — Realtime Rooms Schema & RPCs
-- Documentation of the live Supabase contract:
-- 1. Enable Anonymous Sign-Ins in Supabase Dashboard -> Authentication -> Providers -> Anonymous.
-- 2. Run this script in the Supabase SQL Editor.

create extension if not exists pgcrypto;

-- 1. Tables
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) = 4),
  group_vibe text not null check (group_vibe in ('friends', 'partner-date', 'family', 'mixed-group')),
  host_id uuid not null,
  status text not null default 'lobby' check (status in ('lobby', 'revealed', 'closed')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  updated_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 24),
  is_host boolean not null default false,
  mood_tags text[] not null default '{}'::text[] check (
    cardinality(mood_tags) <= 2
    and mood_tags <@ array[
      'make-me-laugh',
      'mind-bending-twist',
      'pure-action',
      'chill-and-easy',
      'edge-of-my-seat',
      'emotional'
    ]::text[]
  ),
  craving text not null default '' check (char_length(craving) <= 80),
  veto text not null default '' check (char_length(veto) <= 80),
  locked_at timestamptz null,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (room_id, user_id)
);

-- 2. Triggers (updated_at + immutable participant identity columns)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_rooms_updated_at on public.rooms;
create trigger trg_rooms_updated_at
before update on public.rooms
for each row
execute function public.set_updated_at();

drop trigger if exists trg_participants_updated_at on public.participants;
create trigger trg_participants_updated_at
before update on public.participants
for each row
execute function public.set_updated_at();

create or replace function public.enforce_immutable_participant_fields()
returns trigger
language plpgsql
as $$
begin
  if new.room_id <> old.room_id or new.user_id <> old.user_id or new.is_host <> old.is_host then
    raise exception 'room_id, user_id, and is_host are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_participants_immutable on public.participants;
create trigger trg_participants_immutable
before update on public.participants
for each row
execute function public.enforce_immutable_participant_fields();

-- 3. Row Level Security
alter table public.rooms enable row level security;
alter table public.participants enable row level security;

create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.participants p
    where p.room_id = p_room_id
      and p.user_id = auth.uid()
  );
$$;

drop policy if exists "rooms_select_members" on public.rooms;
create policy "rooms_select_members"
on public.rooms
for select
to authenticated
using (public.is_room_member(id));

drop policy if exists "rooms_update_host" on public.rooms;
create policy "rooms_update_host"
on public.rooms
for update
to authenticated
using (host_id = auth.uid())
with check (host_id = auth.uid());

drop policy if exists "participants_select_same_room" on public.participants;
create policy "participants_select_same_room"
on public.participants
for select
to authenticated
using (public.is_room_member(room_id));

drop policy if exists "participants_update_own" on public.participants;
create policy "participants_update_own"
on public.participants
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "participants_delete_own" on public.participants;
create policy "participants_delete_own"
on public.participants
for delete
to authenticated
using (user_id = auth.uid());

-- 4. RPCs
create or replace function public.generate_room_code()
returns text
language plpgsql
as $$
declare
  alphabet text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  candidate text := '';
  i int;
begin
  for i in 1..4 loop
    candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return candidate;
end;
$$;

create or replace function public.create_room(p_group_vibe text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_nickname text := btrim(coalesce(p_nickname, ''));
  v_code text;
  v_room_id uuid;
  v_participant_id uuid;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if char_length(v_nickname) < 1 or char_length(v_nickname) > 24 then
    raise exception 'INVALID_NICKNAME';
  end if;

  loop
    v_code := public.generate_room_code();
    exit when not exists (select 1 from public.rooms where code = v_code);
  end loop;

  insert into public.rooms (code, group_vibe, host_id)
  values (v_code, p_group_vibe, v_user_id)
  returning id into v_room_id;

  insert into public.participants (room_id, user_id, nickname, is_host)
  values (v_room_id, v_user_id, v_nickname, true)
  returning id into v_participant_id;

  return jsonb_build_object(
    'roomId', v_room_id,
    'code', v_code,
    'groupVibe', p_group_vibe,
    'participantId', v_participant_id
  );
end;
$$;

create or replace function public.join_room(p_code text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_nickname text := btrim(coalesce(p_nickname, ''));
  v_room public.rooms%rowtype;
  v_participant_id uuid;
  v_count int;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if char_length(v_nickname) < 1 or char_length(v_nickname) > 24 then
    raise exception 'INVALID_NICKNAME';
  end if;

  select *
  into v_room
  from public.rooms
  where code = v_code
    and expires_at > now()
    and status <> 'closed'
  limit 1;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  select id
  into v_participant_id
  from public.participants
  where room_id = v_room.id
    and user_id = v_user_id
  limit 1;

  if found then
    update public.participants
    set nickname = v_nickname
    where id = v_participant_id;

    return jsonb_build_object(
      'roomId', v_room.id,
      'code', v_room.code,
      'groupVibe', v_room.group_vibe,
      'participantId', v_participant_id
    );
  end if;

  select count(*)
  into v_count
  from public.participants
  where room_id = v_room.id;

  if v_count >= 12 then
    raise exception 'ROOM_FULL';
  end if;

  insert into public.participants (room_id, user_id, nickname, is_host)
  values (v_room.id, v_user_id, v_nickname, false)
  returning id into v_participant_id;

  return jsonb_build_object(
    'roomId', v_room.id,
    'code', v_room.code,
    'groupVibe', v_room.group_vibe,
    'participantId', v_participant_id
  );
end;
$$;

grant execute on function public.create_room(text, text) to authenticated;
grant execute on function public.join_room(text, text) to authenticated;

-- 5. Realtime publication
alter table public.rooms replica identity full;
alter table public.participants replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rooms'
  ) then
    alter publication supabase_realtime add table public.rooms;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'participants'
  ) then
    alter publication supabase_realtime add table public.participants;
  end if;
end;
$$;

revoke all on function public.is_room_member(uuid) from public, anon;
grant execute on function public.is_room_member(uuid) to authenticated;
