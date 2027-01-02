# Architecture — Showd

Showd is a mobile-first Progressive Web App (PWA) built with zero-build Vanilla HTML/CSS/JavaScript on the frontend, Firebase (Auth + Cloud Firestore) for persistence and real-time sync, and a Vercel Serverless Function for AI task splitting.

## System Overview

```mermaid
flowchart LR
    U["Mobile / Desktop Browser (PWA)"] --> FE["Frontend (index.html, app.js, firebase-app.js, spotify-app.js)"]
    FE -->|Auth & Realtime Sync| FA["Firebase Auth"]
    FE -->|Rules-Protected CRUD| FS["Cloud Firestore"]
    FE -->|POST /api/split + Bearer ID Token| API["Vercel Function (api/split.js)"]
    API -->|Verify RS256 JWT| GC["Google Public Certs"]
    API -->|Primary text split| GR["Groq API"]
    API -->|Fallback + PDF inline_data| GM["Google Gemini API"]
    FE -->|OAuth 2.0 PKCE + state| SP["Spotify Web API"]
    FE -->|Preview fallback| IT["iTunes Search API"]
    FE -->|Event sync| GCAL["Google Calendar API"]
```

## Key Engineering Decisions

1. **Zero-Build Vanilla JS (for now):** Keeps deployment fast and simple with no bundler overhead while maintaining clear boundaries via dedicated files (`firebase-app.js`, `spotify-app.js`, `api/split.js`, and pure testable modules under `api/lib/`).
2. **Groq primary + Gemini fallback (`api/split.js`):** Groq provides sub-second text task splitting with dynamic active-model discovery (`/openai/v1/models`), while Gemini handles PDF briefs natively (`inline_data`) and acts as fallback with strict `AbortController` timeouts.
3. **Cryptographic JWT verification without hardcoded keys:** `api/split.js` verifies Firebase ID Tokens (`RS256`) directly against Google's public x509 certificates using Node's built-in `crypto` module.
4. **Private vs. Public user split:** Account PII (`email`) and synced private `state` stay in owner-only `/users/{uid}`, while directory fields live in `/users_public/{uid}`.
5. **Defensive AI output validation (`api/lib/validateSplit.js`):** Every AI response is deduplicated, clamped (`pts` 1–3, dates inside `[today, H-1]`), and sanitized before returning to the client.
6. **Network-only Service Worker (`sw.js`):** Keeps the PWA installable without serving stale app files during rapid iteration (offline caching is intentionally not claimed).

## Environment Variables (Vercel)

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `GROQ_API_KEY` | Recommended | Primary fast AI provider for text briefs |
| `GEMINI_API_KEY` | Recommended | Fallback provider & native PDF brief parsing |
| `FIREBASE_PROJECT_ID` | Optional | Overrides default Firebase project ID for JWT `aud`/`iss` verification |

## Security Controls

- **Firestore Rules (`firestore.rules`):** Default-deny, owner-only `/users/{uid}`, validated `/users_public/{uid}`, follower-existence check on `followers`-only posts, counter integrity (`newCount == newList.size()`) on likes/reposts, bounded comment schemas, and allow-listed notification types.
- **XSS Mitigation:** `esc()` escapes `& < > " '`, and `safeUrl()` restricts rendered links to `http:` / `https:`.
- **OAuth Hardening:** Spotify PKCE uses a cryptographic `state` parameter stored in `sessionStorage`; sign-out clears Spotify, Google Calendar, and cached state tokens from storage.
- **API Abuse Protection:** Firebase ID Token auth, payload caps (`12,000` chars text, `~3 MB` PDF), prompt-injection delimiter framing, and per-UID rate limiting (`12 req/hr` per warm instance).
