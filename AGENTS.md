# AGENTS.md

- Read `docs/SPEC.md` before every task.
- Never present a guess as something the client said. No matching quote means no Confirmed label.
- The AI model suggests points. Our own code decides every label.
- Build only what `docs/SPEC.md` lists. Do not add accounts, databases, payments, chat, analytics or any other feature.
- TypeScript strict mode. No `any`. Validate every external input and every AI response with Zod.
- Keep the rules engine as pure functions in `lib/engine`, with no React, network or environment access, so it can be unit tested.
- Never log, store or send client message text anywhere except the one AI call.
- The API key is read only on the server, from an environment variable. Never print it, commit it or expose it to the browser.
- Never delete, skip or weaken a test to make it pass. Fix the code.
- Never invent test results, user feedback or metrics in any document. Write only what was actually run.
- Make small commits, one per finished piece of work.
- Use simple, plain English in the interface and documents.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
