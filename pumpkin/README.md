# Pumpkin 🎃

A mobile-first social hangout PWA prototype.

## Current features

- Supabase-backed guest sessions (no email/password form)
- Shared room creation and joining by invite code/link
- Persistent room participants and chat messages
- Realtime room, participant, and message refresh
- Mobile-first Pumpkin interface

Music playback and WebRTC video are still planned milestones.

## Supabase setup

1. In Supabase, open **Authentication → Sign In / Providers**.
2. Enable **Anonymous Sign-Ins**. See [Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous).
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
- YouTube playback and WebRTC video are not implemented yet. No participant capacity is promised.

## Next milestones

1. Add shared YouTube IFrame playback controls and host permissions.
2. Add WebRTC signaling, camera/microphone controls, and a documented peer-count limit.
3. Add moderation, room lifecycle cleanup, and abuse prevention before public launch.
