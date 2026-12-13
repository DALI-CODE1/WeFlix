# WeFlix

Pick one movie everyone wants to watch, without the group-chat argument.

Create a room, share the 4-character code, everyone adds their mood,
craving, and veto — WeFlix reveals 3 movies that fit the whole group.

## Stack

Vite + React + TypeScript + Tailwind CSS v4 + shadcn/ui + Lucide + Supabase

## Run locally

```bash
npm install
npm run dev
```

Without Supabase env vars, WeFlix runs in **Local demo mode** (cross-tab sync via `BroadcastChannel` + `localStorage`).

## Cross-device realtime setup (Supabase)

1. In your Supabase project, enable **Anonymous Sign-Ins** (`Authentication` -> `Providers` -> `Anonymous`).
2. Run [`supabase/01_realtime_rooms.sql`](./supabase/01_realtime_rooms.sql) in the Supabase SQL Editor.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`:
   ```bash
   cp .env.example .env.local
   ```
4. Restart `npm run dev`.
