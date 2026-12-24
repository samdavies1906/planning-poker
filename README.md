# Planning Poker

Real-time planning poker for agile teams. Create a room, share the link, vote, reveal. No
accounts and no sign-up.

**Live:** https://planning-poker-eight-nu.vercel.app

![A room mid-vote: four players' cards face down, two spectators floating as ghosts](docs/screenshots/voting.png)

## Features

- **Four decks:** Fibonacci, modified Fibonacci, T-shirt sizes and powers of 2.
- **A host runs the room.** Whoever creates the room is the host (👑). Only the host can reveal
  the cards, and can do so at any time, even before everyone has voted. The host also starts
  the next round and can remove players. A removed player can rejoin if they choose to.
- **Roles.** Each player picks a role. Rooms start with **Dev** and **QA**; the host can add
  their own (up to 8, such as Design or Data) or remove them, as long as one remains.
- **Results by role.** On reveal, each role shows its average and how the votes spread, plus a
  total: the sum of the role averages.
- **Hidden votes.** Until the reveal, everyone sees who has voted but not what they picked. The
  server never sends other players' votes before then.
- **Spectators.** Anyone can switch to spectating. They float beside the table as little ghosts
  and don't count towards the vote.
- **A shared story field** for what you're estimating, editable by anyone in the room.
- **Presence.** Players who drop away show 💤; anyone gone for 10 minutes is removed.
- **Your details stay in your browser.** Your name, role and a random player ID are saved in
  localStorage, so you're remembered next time. Change your name with the ✎ next to it.
- **11 looks to choose from** in Settings (⚙): the original plus five colour schemes (Aurora,
  Sunset, Matcha, Glacier, Synthwave) and five themed designs (Poker table, Terminal, Arcade,
  Blueprint, Notebook). Each person picks their own; it's saved in their browser.
- **Light and dark mode**, following your system setting, or forced either way in Settings.

<table>
  <tr>
    <td><img src="docs/screenshots/home.png" alt="Home page: pick a deck and create a room, or join with a code"></td>
    <td><img src="docs/screenshots/results.png" alt="Revealed cards with Dev and QA averages and a total"></td>
  </tr>
  <tr>
    <td align="center">Start a room or join one</td>
    <td align="center">Results by role, with a total</td>
  </tr>
</table>

![Revealed results in dark mode](docs/screenshots/results-dark.png)

## Using it

1. Open the site, pick a deck and press **Create room**. You're the host.
2. Enter your name and role, then press **Copy invite link** and share it with the team.
3. Type what you're estimating in the story field.
4. Everyone picks a card from the hand at the bottom. Click your card again to take your vote
   back.
5. The host presses **Reveal cards**, the team discusses, and the host presses **Start new
   round**.

To try it as several people on one computer, use a private window or another browser for each
extra player. Each browser profile is one player.

## Limits

| What | Limit |
| --- | --- |
| Room lifetime | 6 hours from creation. Activity doesn't extend it; the header shows the closing time. |
| Players per room | 50 |
| Roles per room | 8 |
| Name / role / story length | 32 / 20 / 200 characters |
| Requests | 1,200 a minute per IP address (Vercel Firewall rule) |

Tabs left open with nothing happening pause themselves, after 10 minutes in the background or
15 minutes idle on screen. Switch back to a background tab, or press **Resume**, to carry on.

## How it works

For a guided tour, with a request-flow diagram and every file explained, open
[docs/architecture.html](docs/architecture.html) in a browser.

Next.js (App Router) with two route handlers, `/api/rooms` and `/api/rooms/[id]`. State lives
in Redis through Upstash's REST client, so it works on Vercel's serverless functions. With no
Redis credentials set, the app falls back to an in-memory store. That's fine for `npm run dev`,
but not for Vercel.

- **Polling.** Clients check for updates every 2 s while a room is busy, every 6 s once it's
  been idle for a minute, and every 15 s in background tabs. These checks double as presence,
  so there's no separate heartbeat. Polling is the main cost; see
  `src/app/room/[id]/use-room.ts`.
- **Storage.** Each room is one Redis hash; its layout is described at the top of
  `src/lib/room.ts`. Each player writes only their own field, so votes never overwrite each
  other. All keys start with `planning-poker:`, so the database can be shared with other apps.
- **Expiry.** Redis deletes each room by itself 6 hours after it was created, using the key's
  expiry, so no scheduled job or function has to run. The app also checks the creation time on
  every read, as a safety net.
- **Identity.** Each browser has a random, secret player ID. Other players only ever see a hash
  of it, and polls send it in a header rather than the URL, so it stays out of request logs.
- **Security.** Requests are size-limited and validated, text is cleaned of invisible
  characters, and security headers stop other sites embedding the app.

### Project layout

```
src/
  app/
    page.tsx               Home page: create or join a room
    settings.tsx           The settings menu (⚙)
    themes.css             The themes, keyed on <html data-theme>
    api/rooms/             Route handlers (create; read and act on a room)
    room/[id]/
      room-view.tsx        The room screen
      use-room.ts          Polling, actions and pausing
      header.tsx           Name, role, invite link, story field
      cards.tsx            Player cards, spectator ghosts, the hand
      results.tsx          Per-role results
      roles-ui.tsx         Role badges, picker and the host's role editor
  lib/
    room.ts                Room logic and the Redis layout
    store.ts               Redis store, plus an in-memory fallback
    themes.ts              Theme list, and the script that applies one before first paint
    decks.ts, roles.ts, limits.ts, identity.ts
docs/
  architecture.html        Guided tour of the code (open in a browser)
  screenshots/             Images used in this README
```

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000, in-memory store
```

To use the real database locally, run `vercel link` and `vercel env pull .env.local` first.

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel (or run `vercel` from this folder).
2. In the Vercel project, open **Storage → Upstash for Redis** from the Marketplace, create a
   database and connect it to the project. This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`
   (`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too).
3. Redeploy so the new environment variables take effect.

Recommended project settings:

- **Deployment Protection:** Standard Protection, so only the production URLs are public. Old
  deployments still talk to the same database, so they shouldn't be left open.
- **Firewall:** a rate-limit rule on `/api/rooms`. Hobby projects get one rate-limit rule.
- **Web Analytics:** turn it on to count page views; the script is already in the app.

Pushes to `master` deploy to production automatically.
