# Pumpkin 🎃

A mobile-first social hangout PWA prototype.

## Current features

- Supabase-backed guest sessions (no email/password form)
- Shared room creation and joining by invite code/link
- Persistent room participants and chat messages
- Realtime room, participant, and message refresh
- Mobile-first Pumpkin interface

Shared YouTube playback is implemented. Hosts can search YouTube videos, select a result, and synchronise playback with room members. WebRTC video remains a planned milestone.

## Supabase setup

1. In Supabase, open **Authentication → Sign In / Providers**.
2. Enable **Anonymous Sign-Ins**. See [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous).
3. Create a local `.env` file from `.env.example`:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
VITE_YOUTUBE_API_KEY=YOUR_YOUTUBE_DATA_API_KEY
```

4. Optional song search: create a YouTube Data API v3 key in Google Cloud Console, enable YouTube Data API v3, and set `VITE_YOUTUBE_API_KEY` in your deployment environment. Restrict the key to the Pumpkin website's HTTP referrers and YouTube Data API v3. Search uses Google's free quota; quota limits apply. Pasting a YouTube video link still works without this key.
5. Use the project's **publishable** key. Never put a `service_role` or secret key in frontend environment variables or GitHub.
6. Install dependencies and run:

```bash
npm install
npm run dev
```

For production hosting, set the same two environment variables in the hosting provider. The app lives in the `pumpkin/` subdirectory, so configure that as the project root directory when the provider asks for it.

## Build

```bash
npm run build
npm run preview
```

## Security and limitations

- Room data is protected by Row Level Security. Only room members can read the room, participants, and chat.
- Room creation/joining use database functions that validate the authenticated guest and display-name inputs.
- Anonymous users are stored in Supabase Auth. Enable CAPTCHA/Turnstile and review Auth rate limits before opening the app publicly; Supabase recommends abuse protection for anonymous sign-ins.
- Anonymous sessions are tied to the browser. Clearing browser storage or changing devices loses that guest identity; this MVP does not yet provide account recovery.
- Invite codes are shareable room identifiers, not a substitute for stronger moderation or abuse controls.
- YouTube playback uses the official IFrame Player. Search requires a referrer-restricted YouTube Data API key; pasted links work without search credentials. Browser autoplay policies may require a participant to tap Play. No participant capacity is promised.

## Next milestones

1. Add shared YouTube IFrame playback controls and host permissions.
2. Add WebRTC signaling, camera/microphone controls, and a documented peer-count limit.
3. Add moderation, room lifecycle cleanup, and abuse prevention before public launch.
