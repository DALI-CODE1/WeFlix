# WeFlix

WeFlix is a collaborative movie-picking app that turns a group's moods, cravings,
and vetoes into a ranked Top 3. Create a room, invite friends with a four-character
code or link, and reveal recommendations together.

The app supports two modes:

- **Local demo mode** works with no Supabase configuration. Demo rooms stay in
  the browser and sync across tabs using `BroadcastChannel` and `localStorage`;
  they are not shared across devices.
- **Live rooms** use Supabase for anonymous authentication, real-time room
  updates, Postgres persistence, and AI-powered recommendations.

## Features

- Four group vibes: Friends, Just Us, Family, and Mixed Group
- Four-character room codes and shareable invite links
- Up to 12 participants per room
- Up to two mood selections per participant
- Personal craving and veto text (80 characters each)
- Ranked movie recommendations with posters, ratings, runtime, and match reasons
- Five recommendation generations per room with a 10-second cooldown
- Curated movie data in local demo mode
- Real-time TMDB and Gemini recommendations in live mode

## Tech stack

- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- Radix UI
- Supabase Auth, Postgres, Realtime, and Edge Functions
- TMDB and Gemini

## Getting started

### Prerequisites

- Node.js
- npm

### Install and run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. With no valid Supabase environment variables,
the app automatically runs in local demo mode.

### Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and build the production bundle |
| `npm run lint` | Run Oxlint |
| `npm run preview` | Preview the production build locally |

## Configure live rooms

### 1. Create and link a Supabase project

Create a Supabase project and enable **Anonymous Sign-Ins**:

**Authentication -> Providers -> Anonymous**

Install and log in to the Supabase CLI, then link this app to the project:

```bash
npm install --global supabase
supabase login
supabase link --project-ref <project-ref>
```

### 2. Apply the database migrations

Run the SQL scripts in order using the Supabase SQL Editor:

1. [`supabase/01_realtime_rooms.sql`](./supabase/01_realtime_rooms.sql)
2. [`supabase/02_recommendations.sql`](./supabase/02_recommendations.sql)

The first script creates room and participant tables, Row Level Security policies,
and room RPC functions. The second adds recommendation storage and generation
tracking.

### 3. Configure the browser environment

Copy the example file:

```bash
cp .env.example .env.local
```

Set your public Supabase values:

```dotenv
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Restart `npm run dev` after changing `.env.local`.

### 4. Deploy the recommendation function

You need a TMDB read access token and a Gemini API key.

Set the Edge Function secrets:

```bash
supabase secrets set \
  SUPABASE_URL=https://your-project-id.supabase.co \
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key \
  TMDB_READ_ACCESS_TOKEN=your-tmdb-read-access-token \
  GEMINI_API_KEY=your-gemini-api-key \
  GEMINI_MODEL=your-gemini-model
```

Deploy the function:

```bash
supabase functions deploy recommend-movies
```

Keep the service-role key and provider API keys in Supabase secrets only. Never
add them to `.env.local`, commit them, or use them in browser code.

## Project structure

```text
src/
  components/       Shared UI components
  features/         App screens and room feature UI
  lib/              Supabase and room data logic
  types/            Shared TypeScript types
supabase/
  01_realtime_rooms.sql
  02_recommendations.sql
  functions/
    recommend-movies/
```
