# Testing Report

Only tests and checks that were actually run are recorded here.

## Automated tests

- **Unit tests (`npm test`, Vitest):** **11 test files, 74 tests passed** (0 failed).
  - Covers PII redaction, quote matching (curly quotes, dashes, emojis, word boundaries), hallucinated numbers/dates, lost negatives, sentence-bounded uncertain checks, Hinglish vague/uncertain phrases, conflict detection and resolution, hand-back reply filtering, uncovered remainder detection, checklist pairing, basic mode, plain-text copy formatting, and `/api/analyse` + `/api/reply` route handlers.
- **Browser tests (`npm run test:e2e`, Playwright with mocked AI):** **6 tests passed** (9.4s).
  - Covers paste-to-copied-questions, quote highlighting, editing Confirmed points (`Edited by you` + `Reset to client's words`), adding points, full reply update + Undo, basic mode, error states (too-short, too-long, 429 rate limit, empty states), double-click prevention, refresh persistence, 360 px mobile width without horizontal scrolling, and copying only visible questions (`Copy top 7 questions` / `Copy all N questions`).
- **Typecheck (`npm run typecheck`), Lint (`npm run lint`), Production build (`npm run build`):** All passed with 0 errors and 0 warnings.

## Live-site AI runs (`https://brief-ready-sigma-opal.vercel.app/`)

Before the final polish:
- **Conflict example × 10 (10s apart):** 10 / 10 succeeded in `full` mode (1,419 ms – 5,592 ms), all 10 showing both sides of the pages conflict and both sides of the text conflict.
- **Bakery, Gym, and Hinglish × 3 each (10s apart):** 9 / 9 succeeded in `full` mode (1,217 ms – 5,497 ms).
- **5 new Hinglish requests (unmocked, 10s apart):** 5 / 5 succeeded in `full` mode (1,277 ms – 5,186 ms).

Final live runs (10s apart):
- **Conflict example × 5:** 5 / 5 succeeded in `full` mode (1,589 ms – 2,680 ms), all 5 showing 6 conflict points across pages, deadlines, and text.
- **Bakery:** `full` mode (2,821 ms, 4 confirmed / 2 unclear / 7 missing).
- **Gym:** `full` mode (1,711 ms, 7 confirmed / 2 unclear / 7 missing).
- **Hinglish:** `full` mode (2,179 ms, 4 confirmed / 3 unclear / 7 missing).

## Bugs found and fixed during testing

1. Uncertain words leaked across full stops when a quote ended with `.` — fixed by stopping clause/trailing scans at sentence boundaries.
2. `applyClientReply` overwrote unrelated `pages`/`features` points by topic — fixed by matching `questionId`/`pointId` for multi-answer topics and restricting topic-only matching to single-answer topics.
3. `Not included` matched any negative word (including `"We will not write the text"`) — fixed by restricting `Not included` to negative `pages` and `features` points with no checkboxes.
4. `findUncoveredParts` treated an entire sentence as covered when only 10 characters were quoted — fixed by subtracting quoted spans and checking remaining chunks of 3+ words.
5. The AI sometimes skipped details, so a conflicting point looked Confirmed — fixed by updating the prompt to require both sides of every conflict in `points`, adding a targeted second AI pass for uncovered details, and showing `Not used in the brief`.
6. The first main model (`gemini-3.8-flash`) timed out often (2/5 runs at 20s) — fixed by swapping to `gemini-3.5-flash-lite` with `thinkingLevel: "low"` as the main model and `gemini-3.8-flash` as the fallback.

## 20-request evaluation (`npm run eval`)

- **Confirmed points without a matching quote:** **0 / 66** (target: 0)
- **Expected gaps found:** **96.1%** (target: 80%)
- **Mode:** 20 / 20 in `full` mode (871 ms – 6,398 ms)
- **Important note:** The `expectedGaps` in `tests/eval/requests.json` were written by Claude (AI), which also helped plan the product and had already seen the app's output for some of these messages. This is an internal check, not an independent test.

## Manual testing & remaining work

- **Live-site manual testing:** Claude also tested the live site by hand during development and found bugs that were then fixed (including reply topic overwriting, `Not included` scope, sentence-boundary uncertain-word leaks, and uncovered remainder slicing).
- **Freelancer user tests:** Not done before the deadline. This is the first step after the event.
