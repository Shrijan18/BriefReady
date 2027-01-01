# BriefReady Architecture

## Pipeline overview

```mermaid
flowchart LR
  U[Browser UI] -->|1. Hide emails & phones| API["/api/analyse or /api/reply"]
  API -->|2. Safety-net redaction & input/rate check| AI1["Gemini Primary (flash-lite, low thinking)"]
  AI1 -->|429/503 transient| Retry["1s wait + 1 retry"]
  Retry -->|Fail / timeout| AI2["Gemini Fallback (3.8-flash)"]
  AI2 -->|Both fail| Basic["Basic Mode (word matching, 0 Confirmed)"]
  AI1 -->|Valid JSON| QC["Pure Quote Check & Conflict Rules"]
  AI2 -->|Valid JSON| QC
  QC -->|Skipped project details?| AI3["2nd AI Pass (within 25s budget)"]
  AI3 --> QC
  QC --> Missing["Missing Topics + Priority Questions + Uncovered Parts"]
  Missing --> U
```

## Why code decides every label

An AI model is good at reading messy messages and suggesting what a client asked for, but it can hallucinate details, invent numbers, or treat a vague wish ("modern website", "maybe a blog") as an agreed requirement.

To prevent guesswork:
1. **Quote verification (`lib/engine/quoteCheck.ts`):** Every AI-suggested quote is matched against the normalized client text with word-boundary checks. If the quote is not found, the point is dropped.
2. **Hallucination guards:** If the AI statement adds a number, date, or month not in the quote, or drops a negative word (`no`, `not`, `nahi`, `mat`), the statement is replaced with the client's exact words.
3. **Lexicon & clause rules:** Vague words inside a quote or uncertain words (`maybe`, `if possible`, `shayad`, `ke aas paas`) in the same clause force the label to **Unclear**.
4. **Final guard (`enforceConfirmedHasQuote`):** Ensures no point leaves the server labelled `confirmed` without a verified quote in the message.

## How skipped details are caught

1. After the first AI call and quote check, `findUncoveredParts` (`lib/engine/uncovered.ts`) splits the message into sentences and clauses, subtracts all quoted spans, and ignores greetings, thanks, and leftover joining words (`and please`).
2. If any remaining chunk of 3+ words looks like a project detail (`looksLikeProjectDetail`), the server runs one targeted second AI pass on just those uncovered fragments (staying within the 25-second total budget) and merges the verified results.
3. Anything still uncovered is returned in `uncoveredParts` and shown under **Not used in the brief** with an **Add as a point** button.

## Main technical decisions

- **Pure rules engine in `lib/engine/`:** Zero React, network, or environment dependencies, making all rules fast and deterministic to unit test with Vitest.
- **Stateless server + `sessionStorage`:** Client messages are never logged or stored in a database. Work in progress lives only in the browser tab's `sessionStorage`.
- **Two-tier Gemini budget (<= 25s):** `gemini-3.5-flash-lite` with `thinkingLevel: "low"` is the primary model (fast, ~1–4s), with a single 1s-delayed retry on transient `429`/`503` (skipping daily-limit errors) and `gemini-3.8-flash` as fallback.
