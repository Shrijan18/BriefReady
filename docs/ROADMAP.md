# BriefReady Roadmap

The next three things to build after the hackathon and why:

1. **Run and tune the 20-request evaluation set (`npm run eval`):** Complete hand-labeling `expectedGaps` in `tests/eval/requests.json`, run the full evaluation against real Gemini models, and use the gap metrics to refine the lexicon and prompts.
2. **Optional PDF / clean text export for client proposals:** Let freelancers download the final agreed Brief and Checklist as a clean PDF or printable summary once all open questions are settled.
3. **Persistent rate limiting with Upstash / Vercel KV:** Replace the best-effort in-memory rate limiter with a shared store so per-IP limits hold consistently across all serverless instances.
