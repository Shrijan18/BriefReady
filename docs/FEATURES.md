# BriefReady Features

Real status of every feature listed in [SPEC.md](SPEC.md).

| Feature | Status | Notes |
| --- | --- | --- |
| Side-by-side review & clickable quote highlight | Finished | Sticky original message panel on desktop; collapsible toggle on mobile. |
| Three labels (Confirmed, Unclear, Missing) with reasons & icons | Finished | Code decides every label; never relies on colour alone. |
| Vague-word & uncertain-word alerts (English + Hinglish) | Finished | Excludes polite greetings/thanks and never crosses sentence boundaries. |
| Editable brief, custom points, `Edited by you`, `Marked confirmed by you`, `Reset to client's words` | Finished | User edits are excluded from client-confirmed counts and kept in copied text. |
| Deliverables checklist (Confirmed only, empty boxes `☐`, `Not included`) | Finished | `Not included` applies only to negative pages/features, with no checkboxes. |
| Prioritized client questions (conflicts first, deduplicated, editable, reorderable) | Finished | Top 7 shown with `Show all`; copies as plain numbered message. |
| Plain-text copy buttons + manual-copy fallback | Finished | Formatted for WhatsApp and email with no markdown symbols. |
| Client reply update (`POST /api/reply`) + Undo + basic-mode upgrade | Finished | Preserves user edits, settles conflicts, ignores hand-back replies. |
| Conflict alerts (rules + validated AI conflicts) | Finished | Catches one-page vs. separate pages, different deadlines, and text-writing conflicts. |
| Skipped-detail second pass & `Not used in the brief` section | Finished | Second AI pass inside 25s limit; remaining clauses shown with `Add as a point`. |
| Basic mode fallback when AI is unavailable | Finished | Never produces Confirmed points; shows `Try again` notice. |
| Browser + server email/phone redaction | Finished | Preserves string length and indices; leaves budgets and dates intact. |
| Session persistence (`sessionStorage`) & `Start over` confirmation | Finished | Survives page refresh; clears on `Start over`. |
| How it works & privacy page (`/how-it-works`) | Finished | Explains quote-check rules and Gemini free-tier privacy notice. |
| 20-request evaluation dataset & script (`npm run eval`) | Finished (internal check) | Ran all 20 requests: 0/66 unverified Confirmed points, 96.1% expected gaps found. `expectedGaps` was written by Claude (internal check, not an independent test). |
| Out-of-scope items (accounts, database, payments, contracts, file uploads, sharing links) | Not built | Intentionally excluded per `SPEC.md`. |
