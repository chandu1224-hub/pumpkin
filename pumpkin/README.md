# Pumpkin 🎃

A mobile-first social hangout PWA prototype.

**Current base:** landing page, create/join room flow, room shell, tab navigation, shareable room code/link, and local-only demo chat.

## Run locally

Requirements: Node.js 18+ (Node 20 LTS recommended).

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Production build

```bash
npm run build
npm run preview
```

## Current prototype limitations

- Rooms and messages are stored only in browser `localStorage`; they are not shared across devices yet.
- Room codes are demo identifiers, not secure access credentials.
- Music, synchronized playback, authentication, and live video are not connected yet.
- The chat is a local UI demonstration, not real-time multi-user chat.
- No participant capacity is promised. Actual capacity depends on the services and network architecture added later.

## Next development milestone

Connect Supabase for room persistence, guest identity, participant presence, and real-time chat. Then add YouTube's official embedded player and WebRTC signaling/video.

## Git

Create an empty GitHub repository, then:

```bash
git init
git add .
git commit -m "Initial Pumpkin MVP base"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```
