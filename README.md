# showd.

> show up, show proof.

![showd. app showcase — Today dashboard, 1:1 Dual Cam Proof, and AI Auto-Split](./assets/showd-showcase.jpg)

A mobile-first student web app (PWA) for group projects, AI auto-splitting, anti-deadliner scheduling, 1:1 Dual Cam proof check-ins, and staying accountable with friends.

**Live app:** https://showdapp.vercel.app/  
**Mirror:** https://adityasuryapratama.github.io/showd/

## Features
- **Fresh Onboarding & Minimal Guide** — Animated **Piko** splash intro, Google & Email/Password sign-in (Firebase Auth), customizable unique `@handle`, character setup, Quick setup (Camera & Calendar), and a minimal swipeable guide sheet (replayable from Settings)
- **Groups & AI Auto-Split** — Create groups with team size, invite via WhatsApp/link, and paste instructions or upload a PDF/TXT brief so AI splits chapters, subchapters, weights, and paced anti-deadliner dates (`api/split.js` via Groq with Gemini fallback)
- **Today Dashboard & Auto-Reschedule** — Track group & personal tasks with overdue warnings, 1-tap rescheduling before H-1, live **Piko** reactions, bulk `.ics` calendar export, and Google Calendar sync
- **1:1 Dual Cam Proof & Story Share** — Snapchat-style front + back `1:1` side-by-side proof photos, viewers tracking, comments & replies, private IG-style `@handle` search, Contact Picker support, and frosted-glass Story share cards
- **Spotify OAuth 2.0 (PKCE) & Free Music Previews** — Connect your Spotify account for Recently Played, Top Tracks, Saved Songs & Search, with automatic fallback to free catalog search & 30-second audio previews
- **Feed & Explore** — Quiet following feed (`All / Explore / Following / Groups`), unseen/seen story rings, `Light / Warm / Dark` themes, and live `English / Indonesia` toggle
- **Installable PWA** — Add straight to your home screen via `manifest.json` and `sw.js`

## Tech Stack
- Vanilla HTML, CSS, JavaScript (zero build step)
- Firebase Authentication & Cloud Firestore (real-time sync)
- Vercel Serverless Function (`api/split.js`) for AI task splitting
- Spotify Web API (OAuth 2.0 PKCE) + iTunes Search API (30s previews fallback)
- DiceBear v9 API, PDF.js, MediaDevices API, Notification API
