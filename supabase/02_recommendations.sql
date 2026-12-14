-- WeFlix Milestone 3 — AI Recommendations & Top 3 Reveal
-- Run this script in the Supabase Dashboard -> SQL Editor after 01_realtime_rooms.sql.

-- 1. Extend rooms with reveal generation tracking
alter table public.rooms
  add column if not exists recommendation_generation int not null default 0,
  add column if not exists revealed_at timestamptz null;

-- 2. Create recommendations table (service role writes only)
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  generation int not null check (generation >= 1),
  rank int not null check (rank between 1 and 3),
  tmdb_id int not null,
  title text not null,
  release_year int null,
  poster_url text null,
  rating numeric null,
  runtime_minutes int null,
  genres text[] not null default '{}'::text[],
  match_score int not null check (match_score between 0 and 100),
  why_it_fits text not null,
  created_at timestamptz not null default now(),
  unique (room_id, generation, rank),
  unique (room_id, generation, tmdb_id)
);

create index if not exists idx_recommendations_room_generation
  on public.recommendations (room_id, generation, rank);

-- 3. Row Level Security (read-only for authenticated room members)
alter table public.recommendations enable row level security;

drop policy if exists "recommendations_select_members" on public.recommendations;
create policy "recommendations_select_members"
on public.recommendations
for select
to authenticated
using (public.is_room_member(room_id));

revoke all on public.recommendations from anon;
revoke insert, update, delete on public.recommendations from authenticated;
grant select on public.recommendations to authenticated;
grant all on public.recommendations to service_role;

-- 4. Realtime publication
alter table public.recommendations replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'recommendations'
  ) then
    alter publication supabase_realtime add table public.recommendations;
  end if;
end;
$$;

-- Commit a generation and its room state together so retries cannot leave
-- orphaned recommendation rows or advance the room without its Top 3.
create or replace function public.store_recommendation_generation(
  p_room_id uuid,
  p_expected_generation int,
  p_recommendations jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_next_generation int;
  v_revealed_at timestamptz;
begin
  select *
  into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  v_revealed_at := clock_timestamp();

  if v_room.status = 'closed' or v_room.expires_at <= v_revealed_at then
    raise exception 'ROOM_EXPIRED';
  end if;

  if p_expected_generation is null
    or v_room.recommendation_generation <> p_expected_generation then
    raise exception 'GENERATION_CONFLICT';
  end if;

  if v_room.recommendation_generation >= 5 then
    raise exception 'GENERATION_LIMIT_REACHED';
  end if;

  if v_room.revealed_at is not null
    and v_revealed_at < v_room.revealed_at + interval '10 seconds' then
    raise exception 'COOLDOWN_ACTIVE';
  end if;

  if p_recommendations is null
    or jsonb_typeof(p_recommendations) <> 'array'
    or jsonb_array_length(p_recommendations) <> 3 then
    raise exception 'INVALID_RECOMMENDATIONS';
  end if;

  v_next_generation := v_room.recommendation_generation + 1;

  insert into public.recommendations (
    room_id,
    generation,
    rank,
    tmdb_id,
    title,
    release_year,
    poster_url,
    rating,
    runtime_minutes,
    genres,
    match_score,
    why_it_fits
  )
  select
    p_room_id,
    v_next_generation,
    candidate.rank,
    candidate.tmdb_id,
    candidate.title,
    candidate.release_year,
    candidate.poster_url,
    candidate.rating,
    candidate.runtime_minutes,
    candidate.genres,
    candidate.match_score,
    candidate.why_it_fits
  from jsonb_to_recordset(p_recommendations) as candidate(
    rank int,
    tmdb_id int,
    title text,
    release_year int,
    poster_url text,
    rating numeric,
    runtime_minutes int,
    genres text[],
    match_score int,
    why_it_fits text
  );

  update public.rooms
  set
    status = 'revealed',
    recommendation_generation = v_next_generation,
    revealed_at = v_revealed_at
  where id = p_room_id;

  return jsonb_build_object(
    'generation', v_next_generation,
    'revealedAt', v_revealed_at,
    'recommendations', coalesce(
      (
        select jsonb_agg(to_jsonb(recommendation) order by recommendation.rank)
        from public.recommendations as recommendation
        where recommendation.room_id = p_room_id
          and recommendation.generation = v_next_generation
      ),
      '[]'::jsonb
    )
  );
end;
$$;

revoke all on function public.store_recommendation_generation(uuid, int, jsonb)
  from public, anon, authenticated;
grant execute on function public.store_recommendation_generation(uuid, int, jsonb)
  to service_role;
