# showd.

> Promises you actually keep.

A mobile-first student web app (PWA) for group projects, fair task splitting, quick proof check-ins, and keeping daily streaks with friends — hosted for **free** on GitHub Pages.

**Live app:** https://showdapp.vercel.app/  
**Mirror:** https://adityasuryapratama.github.io/pakt/

## Highlights
- **Playful First Experience** — Animated **Piko** Shiba mascot splash intro, staggered auth reveal, and directional onboarding
- **Smart Auto-Split & Fair Spin All** — Paste an assignment brief or upload a PDF/TXT to draft weighted tasks (`Light / Med / Heavy`) and distribute them fairly across the whole group in one tap
- **Multiple Groups** — Manage separate classes/teams with different members, invite links (Copy + WhatsApp share + `.ics` deadline export), gentle **Nudge** reminders, and task filter pills (`All / Mine / Open / Stuck / Done`)
- **Workload-Driven Character Expressions** — Illustrated avatars (powered by [DiceBear](https://www.dicebear.com/)) + selfie-to-template tone matching that automatically shift expressions based on open/stuck tasks
- **Social Proof Feed** — Live camera / gallery proof photos, `@mentions`, comments, reposts, double-tap heart burst, privacy controls (`Public / Followers / Private`), monthly profile archive, and BeReal-style floating song toggle
- **Calendar & Reminders** — One-tap Google Calendar links, `.ics` export, 7-day streak strip, and browser notification nudges
- **Themes & Bilingual UI** — `Light / Warm / Dark` themes and live `English / Indonesia` toggle
- **Installable PWA** — Add straight to your phone home screen via `manifest.json` and `sw.js`

## Tech Stack
- Vanilla HTML, CSS, JavaScript (zero build step)
- Service Worker + Web App Manifest (PWA)
- DiceBear v9 API (open-source avatars)
- Web Audio API (ambient song preview), MediaDevices API (live camera), Notification API

## Enabling Real Google Sign-In (Free via Firebase Spark Plan)
1. Create a free project at https://console.firebase.google.com
2. Enable **Authentication → Sign-in method → Google**
3. Under **Authentication → Settings → Authorized domains**, add `adityasuryapratama.github.io`
4. Register a Web app and share the `firebaseConfig` object to wire it into `app.js`
