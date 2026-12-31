import { describe, expect, it } from "vitest";
import { findUncoveredParts, looksLikeProjectDetail } from "@/lib/engine/uncovered";
import type { Point } from "@/lib/engine/types";

describe("uncovered parts detection", () => {
  it("finds project-like sentences/clauses skipped by AI while ignoring greetings and short fragments", () => {
    const text =
      "Good morning! I need a one-page website. Separate Home, About and Contact pages. Also add a WhatsApp button. Thanks!";
    const points: Point[] = [
      {
        id: "pt-1",
        topic: "pages",
        statement: "One-page website",
        label: "confirmed",
        source: "request",
        quote: "one-page website",
        start: 23,
        end: 39,
        reasons: [],
        editedByUser: false,
      },
    ];

    const uncovered = findUncoveredParts(text, points);
    const texts = uncovered.map((u) => u.text);

    expect(texts).not.toContain("Good morning!");
    expect(texts).not.toContain("Thanks!");
    expect(texts.some((t) => t.includes("Separate Home, About and Contact pages"))).toBe(true);
    expect(texts.some((t) => t.includes("WhatsApp button"))).toBe(true);
    expect(
      uncovered.filter((u) => looksLikeProjectDetail(u.text)).length,
    ).toBeGreaterThanOrEqual(2);
  });
});
