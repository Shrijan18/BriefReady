# Evaluation Guide (`npm run eval`)

This guide explains how to fill in `expectedGaps` in `tests/eval/requests.json` by hand and run the 20-request evaluation script.

## Exact 12 topic names

Use only these exact topic strings inside `expectedGaps`:

1. `deadline`
2. `pages`
3. `features`
4. `content_text`
5. `content_images`
6. `approver`
7. `definition_of_done`
8. `domain`
9. `hosting`
10. `style`
11. `budget`
12. `audience`

*(Do not use `other` in `expectedGaps`.)*

## How to fill in `expectedGaps`

For each request in `tests/eval/requests.json`, read the message as a freelancer and list every topic from the 12 above that is **missing, vague, or uncertain** (i.e. anything you would need to ask the client about before starting).

### Example (not in the evaluation set)

> "Hi, I need an attractive website for my pet shop. Home, shop, and contact pages. I will send the product photos. Budget is 30000 and launch by 10 March."

- Covered clearly: `pages`, `content_images`, `budget`, `deadline`
- Vague/uncertain: `style` ("attractive")
- Missing: `features`, `content_text`, `approver`, `definition_of_done`, `domain`, `hosting`, `audience`

So `expectedGaps` for this message is:
```json
[
  "features",
  "content_text",
  "approver",
  "definition_of_done",
  "domain",
  "hosting",
  "style",
  "audience"
]
```

## Running the evaluation

1. Start the production server in one terminal:
   ```bash
   npm run build && npm run start -- -p 3105
   ```
2. In another terminal, run:
   ```bash
   npm run eval
   ```
3. Results are written automatically to `docs/eval-results.md` (with a 10-second delay between requests to respect free-tier limits). Never edit `docs/eval-results.md` by hand.

## Current evaluation status

- The `expectedGaps` in `tests/eval/requests.json` were written by Claude (AI), which also helped plan the product and had already seen the app's output for some of these messages. Because of that, this 20-request run is an **internal check**, not an independent test.
- Latest run results (`docs/eval-results.md`):
  - **Confirmed points without a matching quote:** `0 / 66` (target: `0`)
  - **Expected gaps found:** `96.1%` (target: `80%`)
  - **Full mode:** `20 / 20` requests
