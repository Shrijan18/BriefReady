# BriefReady

Turn a vague client message into an editable project brief, a deliverables checklist, and a short list of questions — with nothing guessed or invented.

**Live site:** https://brief-ready-sigma-opal.vercel.app/

![BriefReady screenshot](docs/screenshot.png)

## What it does

Freelancers and small teams often receive website requests by WhatsApp or email that leave out key details like deadlines, who writes the text, or who approves the site. If you guess, you and the client expect different things.

Paste one client message into BriefReady and get:
- **Side-by-side review:** Click any extracted point to highlight the client's exact words in the original message.
- **Strict labels:** Every point is labelled **Confirmed**, **Unclear** (with a plain-English reason), or **Missing** (`To be confirmed`). Our own rules engine in code decides every label — no matching quote means no Confirmed label.
- **Deliverables checklist:** Built only from Confirmed points, using empty boxes (`☐`), with rejected pages/features separated under **Not included**.
- **Client questions:** Sorted by priority (conflicts first), ready to copy for WhatsApp or email.
- **Client reply update:** Paste the client's follow-up reply later to update open items, resolve conflicts, and keep your own edits safe (with **Undo**).
- **Hinglish & conflict alerts:** Works with mixed Hindi-English messages in Latin script, and flags contradictions (such as asking for a one-page site and separate pages).

## Setup steps

1. **Clone the repository and install dependencies:**

   ```bash
   git clone https://github.com/Shrijan18/BriefReady.git
   cd BriefReady
   npm install
   ```

2. **Create your local environment file:**

   ```bash
   cp .env.example .env.local
   ```

   Open `.env.local` and set your Gemini API key:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_FALLBACK_MODEL=gemini-3.8-flash
   ```

3. **Start the app:**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server-only Google Gemini API key (required for AI review; without it, the app runs in basic mode) | *(none)* |
| `GEMINI_MODEL` | Primary Gemini model | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Fallback Gemini model if primary fails or times out | `gemini-3.8-flash` |

## Running tests and checks

- **Unit tests (Vitest):** `npm test`
- **End-to-end browser tests (Playwright, mocked AI):**
  ```bash
  npx playwright install chromium
  npm run test:e2e
  ```
- **Type check:** `npm run typecheck`
- **Lint:** `npm run lint`
- **Production build:** `npm run build`
- **20-request evaluation script (real AI):** `npm run eval` (see [docs/EVAL-GUIDE.md](docs/EVAL-GUIDE.md))

## Project structure

- `app/` — Next.js App Router pages (`/`, `/how-it-works`) and API routes (`/api/analyse`, `/api/reply`)
- `components/` — React UI components (`BriefReadyApp`, `PointCard`, `OriginalMessagePanel`, `Header`)
- `lib/engine/` — Pure TypeScript rules engine (no React, network, or env access): redaction, lexicon, quote check, conflict alerts, checklist, uncovered-text check, basic mode, reply update
- `lib/ai/` — Server-only `@google/genai` client with structured JSON output, retry, and 25-second total budget
- `tests/unit/` — Vitest unit tests
- `tests/e2e/` — Playwright browser tests
- `tests/eval/` — 20-request evaluation dataset
- `docs/` — Specification, architecture, features, changes, testing, roadmap, and evaluation guide

## Tools and AI assistance used

- Started with the official `create-next-app` template and hosted on Vercel.
- Main open-source libraries used:
  - **Next.js** (App Router) and **React**
  - **TypeScript** and **Tailwind CSS**
  - **Zod** for schema validation
  - **`@google/genai`** for structured Gemini JSON output
  - **Vitest** and **Playwright** for unit and browser testing
- **Transparency note:** The code was written with **Google Antigravity**, and **Claude** helped with planning, reviews, and testing.
