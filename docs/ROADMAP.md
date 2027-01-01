# BriefReady Roadmap

The next three things to build after the hackathon and why:

1. **Checklists for more work types (such as logo design and video editing):** Right now the 12 checklist topics are built for website projects. Adding selectable checklists for logo design, video editing, and other freelance work lets more freelancers catch missing scope (e.g. file formats, aspect ratios, or revision rounds) before starting.
2. **Optional PDF / clean text export for client proposals:** Let freelancers download the final agreed Brief and Checklist as a clean PDF or printable summary once all open questions are settled.
3. **Persistent rate limiting with Upstash / Vercel KV:** Replace the best-effort in-memory rate limiter with a shared store so per-IP limits hold consistently across all serverless instances.
