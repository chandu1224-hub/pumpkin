# Pumpkin 🎃

A mobile-first social hangout PWA: create or join a room, chat in real time, listen to the same song together, and start a 1:1 video call — installable on phones and desktops alike.

## Current features

- Email/password **and** Google sign-in via Supabase Auth (no guest/anonymous accounts — the app signs real users out of any leftover anonymous session from older builds)
- Shared room creation and joining by invite code/link, with public and private rooms
- Persistent room participants, host controls (remove a participant), and chat with typing indicators and delivery/seen receipts
- Realtime room, participant, and message sync over Supabase Realtime
- Shared YouTube playback: hosts search for a song, pick a result, and the player's play/pause state and position sync to everyone in the room via the official YouTube IFrame Player
- 1:1 WebRTC video calls between room members, signaled over a Supabase Realtime broadcast channel, with a picture-in-picture view while chatting
- Installable as a Progressive Web App: a web app manifest, generated icons, and a service worker that caches the app shell for offline access and background asset updates (see **Progressive Web App** below)
- A private admin dashboard (`is_pumpkin_admin` RPC-gated) with account and usage analytics
- A Capacitor-based Android build (see `.github/workflows/android-apk.yml`)

## Supabase setup

1. In Supabase, open **Authentication → Sign In / Providers** and enable:
   - **Email** (decide whether to require email confirmation)
   - **Google** — add your OAuth client credentials and set the redirect URL to your deployed origin, plus `com.pumpkin.social://login-callback` for the Android app (see `capacitor.config.ts`)
2. Create the database schema this app expects (tables for `rooms`, `room_participants`, and `messages`; RPC functions including `create_room`, `join_room`, `remove_room_participant`, `is_pumpkin_admin`, `get_pumpkin_admin_stats`, `get_pumpkin_admin_accounts`, `start_app_session`, `heartbeat_app_session`, and `end_app_session`; and Row Level Security policies restricting reads/writes to room members). This schema isn't checked into the repo — recreate it from your own Supabase project, or add SQL migrations if you're starting fresh.
3. Create a local `.env` file from `.env.example`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

4. Use the project's **publishable** key. Never put a `service_role` or secret key in frontend environment variables or GitHub.
5. Install dependencies and run:

```bash
npm install
npm run dev
```

For production hosting, set the same two environment variables in the hosting provider. The app lives in the `pumpkin/` subdirectory, so configure that as the project root directory when the provider asks for it.

### Song search (YouTube Data API)

`api/youtube-search.js` is a serverless function (deployed on Vercel in this project) that proxies song search through the official **YouTube Data API v3**. It requires a server-side environment variable:

```env
YOUTUBE_API_KEY=YOUR_YOUTUBE_DATA_API_KEY
```

Set this in your hosting provider's environment variables (never in `.env`/`VITE_*`, since it must stay server-side). Without it, search returns a friendly "not configured yet" message and pasting a YouTube link/ID still works as a fallback. The endpoint also detects YouTube's daily quota being exhausted and tells the client when search will resume.

## Build

```bash
npm run build
npm run preview
```

## Progressive Web App

- `public/manifest.webmanifest` and `public/icons/*` make Pumpkin installable with a proper name, theme color, and home-screen icon (including a maskable variant).
- `public/sw.js` is a conservative service worker: it caches the app shell for offline loading and does stale-while-revalidate on static assets, but it never touches Supabase, the YouTube IFrame API, or `/api/*` calls, so realtime data and search stay live. It's registered from `src/main.jsx` on web only — Capacitor's native shells skip it.
- A "Install Pumpkin" button appears on the home screen automatically once the browser fires `beforeinstallprompt` (Chromium-based browsers); Safari/iOS users can still use "Add to Home Screen" from the share sheet.

## Security and limitations

- Room data is protected by Row Level Security. Only room members can read the room, participants, and chat.
- Room creation/joining use database functions that validate the authenticated user and display-name inputs.
- Invite codes are shareable room identifiers, not a substitute for stronger moderation or abuse controls.
- YouTube playback uses the official IFrame Player and the official Data API for search (see above); search is rate-limited by YouTube's daily quota, and the UI surfaces a clear message with a reset time when that quota is hit. Browser autoplay policies may require a participant to tap Play.
- Video calls are direct peer-to-peer (STUN only, no TURN server configured), so calls between participants on restrictive NATs/firewalls may fail to connect. No participant capacity is promised, and calls are 1:1 only — there's no group call yet.
- A React error boundary (`src/components/ErrorBoundary.jsx`) catches unexpected render-time crashes and offers a reload instead of leaving the user on a blank screen, but it can't recover from errors outside React's render cycle.

## Next milestones

1. Add a TURN server fallback for WebRTC so calls still connect across strict NATs/firewalls.
2. Extend video calls from 1:1 to small group calls.
3. Add moderation, room lifecycle cleanup (auto-archiving stale rooms), and abuse prevention (e.g. CAPTCHA/Turnstile on auth, rate limits) before a public launch.
4. Check in the Supabase schema (tables, RPC functions, RLS policies) as SQL migrations so the backend is reproducible from this repo alone.
