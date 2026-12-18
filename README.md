# WeFlix

WeFlix helps a group choose a movie without the usual back-and-forth. Start a
movie room, invite everyone with a short code or link, and let each person share
what they are in the mood for. When everyone is ready, WeFlix recommends three
movies based on the group's preferences.

## How it works

1. Create a room and choose a group vibe: Friends, Just Us, Family, or Mixed
   Group.
2. Share the four-character room code or invite link with your group.
3. Each participant chooses up to two moods and can add a craving or a veto.
4. Once everyone has locked in their choices, reveal a ranked set of three
   movie recommendations.

Rooms support up to 12 participants. Recommendations can be regenerated up to
five times per room, with a short cooldown between generations.

## Features

- **Local demo mode:** Try the room flow without connecting external services.
  Rooms sync across tabs in the same browser using `BroadcastChannel` and
  `localStorage`; they are not shared across devices. Demo mode uses a curated
  movie list.
- **Live rooms:** With Supabase configured, room membership and preferences
  sync in real time across devices. Participants use anonymous sign-in; no
  account registration is required.
- **Group-aware recommendations:** The recommendation Edge Function uses
  participant preferences, TMDB movie data, and Gemini to select movies.

## Tech stack

- React 19, TypeScript, and Vite
- Tailwind CSS v4 and Radix UI
- Supabase Auth, Postgres, and Realtime
- Supabase Edge Functions, TMDB, and Gemini for live recommendations

## Run locally

Requirements: Node.js and npm.

```bash
npm install
npm run dev
```

Without Supabase browser configuration, the app starts in local demo mode.

Other useful commands:

```bash
npm run lint
npm run build
npm run preview
```

## Enable live rooms and recommendations

You will need a Supabase project, the Supabase CLI, a TMDB read access token,
and a Gemini API key.

1. In the Supabase Dashboard, enable **Anonymous Sign-Ins** under
   **Authentication → Providers**.
2. Run the SQL scripts in order in the Supabase SQL Editor:
   - [`supabase/01_realtime_rooms.sql`](./supabase/01_realtime_rooms.sql)
   - [`supabase/02_recommendations.sql`](./supabase/02_recommendations.sql)
3. Deploy the recommendation function:

   ```bash
   supabase functions deploy recommend-movies
   ```

4. Configure these values as Supabase Edge Function secrets:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TMDB_READ_ACCESS_TOKEN`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL`
5. Copy the example environment file and set the Supabase project URL and
   publishable key:

   ```bash
   cp .env.example .env.local
   ```

   Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`,
   then restart the Vite dev server.

Keep the service-role key and provider API keys in Supabase Edge Function
secrets. Do not put them in `.env.local` or expose them in browser code.
