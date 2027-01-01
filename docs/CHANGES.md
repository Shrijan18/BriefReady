# Changes from Round 1 Proposal

This document records what changed between the Round 1 proposal and the shipped app, and why.

1. **Three rounds became two:** The hackathon schedule changed from three rounds to two, so we prioritized finishing the core pipeline, reply update, Hinglish support, conflict alerts, and full test coverage cleanly before the final deadline.
2. **Gemini free tier with a clear privacy notice:** The Round 1 proposal planned on a paid Gemini tier. We stayed on Gemini's free tier, used only made-up requests in development, and added a clear notice on the home page and `/how-it-works` explaining that Google may use text sent to its free AI service to improve its products.
3. **Best-effort in-memory rate limit:** Because BriefReady has no database, the 10 requests/minute/IP rate limit is stored in memory per server instance (best-effort across serverless cold starts).
4. **Main and fallback models swapped for speed:** `SPEC.md` originally defaulted to `gemini-3.8-flash` as main and `gemini-3.5-flash-lite` as fallback. Benchmarking showed `gemini-3.8-flash` took 8–20s (timing out on 2/5 runs), while `gemini-3.5-flash-lite` with `thinkingLevel: "low"` succeeded in 0.8–3.2s. We swapped them so `gemini-3.5-flash-lite` is the main model and `gemini-3.8-flash` is the fallback, with a combined 25-second timeout budget.
5. **Checklist topics split from 10 to 12:** `approval` was split into `approver` and `definition_of_done`, and `domain_hosting` was split into `domain` and `hosting`, so a half-answer (e.g., `"Domain already hai"`) no longer marks hosting as covered. When both topics in a pair are open, they are still combined into one question.
6. **`Not used in the brief` section and second AI pass:** Real testing showed the AI occasionally skipped a clause in longer messages. We added a targeted second AI pass for uncovered project-like clauses plus a `Not used in the brief` section so users can add any remaining fragment with one click.
