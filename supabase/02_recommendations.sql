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
