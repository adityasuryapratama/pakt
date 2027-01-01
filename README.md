# showd.

> show up, show proof.

A mobile-first student web app (PWA) for group projects, AI auto-splitting, anti-deadliner scheduling, 1:1 Dual Cam proof check-ins, and staying accountable with friends.

**Live app:** https://showdapp.vercel.app/  
**Mirror:** https://adityasuryapratama.github.io/showd/

## Live UI Screenshots
Captured directly from **[showdapp.vercel.app](https://showdapp.vercel.app/)**:

| Today Dashboard | Settings Sheet |
| :---: | :---: |
| <img src="./assets/screenshots/live-today.png" alt="showd. Today Dashboard live screenshot" width="320" /> | <img src="./assets/screenshots/live-settings.png" alt="showd. Settings Sheet live screenshot" width="320" /> |

## Concept Preview (8-bit Sample Avatars)
Stylized preview showing how **1:1 Dual Cam Proof** and **AI Auto-Split** look in action (using 8-bit illustrations instead of real faces):

![showd. concept preview — Today dashboard, 1:1 Dual Cam Proof, and AI Auto-Split](./assets/showd-showcase.jpg)

## How AI Auto-Split Works (`api/split.js`)
AI Auto-Split runs as a **Vercel Serverless Function** (`POST /api/split`) designed specifically for student group assignments:

1. **Flexible Brief Input**
   - Accepts either pasted assignment text or an uploaded **PDF file** (`pdfBase64` sent natively as `inline_data` to Gemini).
   - Takes `memberCount`, `groupDue` (final deadline), `today`, and `lang` (`id` / `en`) so every generated title, note, and subtask matches the team's language.

2. **Fast Provider Routing & Fallback**
   - **Groq (primary for text):** Dynamically queries `/openai/v1/models` to pick an active chat model (avoiding broken deprecated IDs) for fast ~0.3s–1s responses.
   - **Google Gemini (fallback & PDF handler):** Automatically handles PDF briefs and acts as fallback (`gemini-2.5-flash` → `gemini-3.8-flash`) with `responseMimeType: 'application/json'`.
   - **Timeout protection:** Strict `AbortController` timeouts (`5s` model list, `15s` Groq, `18s` Gemini) prevent serverless `504` hangs.

3. **Anti-Deadline Scheduling Logic**
   - Breaks briefs into **4–7 concrete tasks** ordered by dependency: *research/planning → drafting/building → testing/review → final revision & submission check*.
   - Spreads task and subtask due dates from today up to **at least 1 day before the final deadline** so teams always have a dedicated revision buffer.
   - Forces the final milestone to be an explicit **Revision / QA / Final Submission Check**.

4. **Fair Effort Balancing (Structured JSON Output)**
   Returns strict JSON containing `title`, `level` (`light` | `med` | `heavy`), `pts` (`1` | `2` | `3`), `due` (`YYYY-MM-DD`), a 1-sentence concrete `note`, and nested `subtasks` with individual dates:

   ```json
   {
     "tasks": [
       {
         "title": "Research & Outline",
         "level": "light",
         "pts": 1,
         "due": "2027-01-12",
         "note": "Gather sources and agree on the section structure.",
         "subtasks": [
           { "title": "Collect references", "due": "2027-01-10" },
           { "title": "Draft outline", "due": "2027-01-12" }
         ]
       }
     ]
   }
   ```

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
