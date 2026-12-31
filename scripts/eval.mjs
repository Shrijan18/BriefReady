import fs from "node:fs/promises";
import path from "node:path";

const API_URL = process.env.EVAL_API_URL || "http://127.0.0.1:3105/api/analyse";
const DELAY_MS = 10_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeText(s) {
  return s
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

async function main() {
  const requestsPath = path.resolve("tests/eval/requests.json");
  const outPath = path.resolve("docs/eval-results.md");
  const items = JSON.parse(await fs.readFile(requestsPath, "utf8"));

  let totalConfirmed = 0;
  let unverifiedConfirmed = 0;
  let totalExpectedGaps = 0;
  let foundExpectedGaps = 0;
  const rows = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const t0 = Date.now();
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: item.text }),
    });
    const ms = Date.now() - t0;

    if (!res.ok) {
      rows.push(`| ${item.id} | ${item.category} | ERROR ${res.status} | - | - | ${ms} ms |`);
    } else {
      const data = await res.json();
      const normReq = normalizeText(item.text);
      const confirmed = (data.points || []).filter((p) => p.label === "confirmed");
      totalConfirmed += confirmed.length;

      let bad = 0;
      for (const p of confirmed) {
        if (!p.quote || !normReq.includes(normalizeText(p.quote))) {
          bad++;
        }
      }
      unverifiedConfirmed += bad;

      const openTopics = new Set(
        (data.points || [])
          .filter((p) => p.label === "unclear" || p.label === "missing")
          .map((p) => p.topic),
      );
      const expected = item.expectedGaps || [];
      totalExpectedGaps += expected.length;
      const matched = expected.filter((g) => openTopics.has(g)).length;
      foundExpectedGaps += matched;

      rows.push(
        `| ${item.id} | ${item.category} | ${data.mode} | ${confirmed.length} (${bad} unverified) | ${expected.length > 0 ? `${matched}/${expected.length}` : "n/a"} | ${ms} ms |`,
      );
    }

    if (i < items.length - 1) {
      await sleep(DELAY_MS);
    }
  }

  const gapPct =
    totalExpectedGaps > 0
      ? `${((foundExpectedGaps / totalExpectedGaps) * 100).toFixed(1)}%`
      : "n/a (expectedGaps empty)";

  const report = [
    "# BriefReady Evaluation Results",
    "",
    `Run at: ${new Date().toISOString()}`,
    `Target API: ${API_URL}`,
    "",
    `- Confirmed points without a matching quote: **${unverifiedConfirmed}** / ${totalConfirmed} (target: 0)`,
    `- Expected gaps found: **${gapPct}** (target: 80%)`,
    "",
    "| ID | Category | Mode | Confirmed (Unverified) | Expected Gaps Found | Duration |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, report, "utf8");
  console.log(`Wrote evaluation report to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
