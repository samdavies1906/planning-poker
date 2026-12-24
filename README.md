# Planning Poker

Real-time planning poker for agile teams. Create a room, share the link, vote, reveal.

- Fibonacci, modified Fibonacci, T-shirt and powers-of-2 decks
- The room's creator is the **host**, the only one who can reveal cards (at any time, even before everyone has voted) and start the next round. The host can also remove players; a removed player can rejoin if they choose to.
- Each player picks a role. Rooms start with **Dev** and **QA**; the host can add their own roles (up to 8) or remove them. On reveal you see each role's average and spread, plus a total (the sum of the role averages).
- Spectator mode, a shared "what are we estimating" field, and away indicators
- No accounts: your name, role and a player id live in your browser's localStorage. Change your name with the ✎ next to it.
- Rooms hold up to 50 players and expire 24 hours after the last join or change to the round,
  story or roles. Players who've been gone for 10 minutes are removed.
- Tabs left open with nothing happening pause themselves (after 10 minutes in the background or
  15 minutes idle on screen) and resume when you come back

## How it works

Next.js (App Router) with two route handlers (`/api/rooms`, `/api/rooms/[id]`). State lives in
Redis through Upstash's REST client, so it works on Vercel's serverless functions; with no
Redis credentials set, the app falls back to an in-memory store, which is fine for
`npm run dev` but not for Vercel.

- **Polling.** Clients poll every 2 s while a room is busy, every 6 s once it has been idle for
  a minute, and every 15 s in background tabs. Polls double as presence, so there is no
  separate heartbeat. Polling is the main cost, see `src/app/room/[id]/use-room.ts`.
- **Storage.** Each room is one Redis hash; its layout is described at the top of
  `src/lib/room.ts`. Each player writes only their own field, so votes never overwrite each
  other. All keys start with `planning-poker:`, so the database can be shared with other apps.
- **Identity.** Each browser has a random secret player id. The server only ever shows other
  players a hash of it, and polls send it in a header rather than the URL so it stays out of
  request logs.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000, in-memory store
```

To use the real database locally, run `vercel link` and `vercel env pull .env.local` first.

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel (or run `vercel` from this folder).
2. In the Vercel project, open **Storage → Upstash for Redis** from the Marketplace, create a
   database and connect it to the project. This sets `KV_REST_API_URL` / `KV_REST_API_TOKEN`
   (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` work too).
3. Redeploy so the new environment variables take effect.
