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

  it("Part A #4: subtracts quoted parts and leaves uncovered tail clauses of >= 3 words without flagging joining words", () => {
    const text = "I will send all the text, and please add online payment and a booking calendar";
    const points: Point[] = [
      {
        id: "pt-text",
        topic: "content_text",
        statement: "Client will send all text",
        label: "confirmed",
        source: "request",
        quote: "I will send all the text",
        start: 0,
        end: 24,
        reasons: [],
        editedByUser: false,
      },
    ];

    const uncovered = findUncoveredParts(text, points);
    expect(uncovered).toHaveLength(1);
    expect(uncovered[0].text).toContain("add online payment and a booking calendar");
    expect(uncovered[0].text.startsWith("and please")).toBe(false);
  });

  it("Final polish #1a: strips greetings and filler ('Hi, I need a', 'please make', 'mujhe chahiye') and hides non-detail fragments", () => {
    const text =
      "Hi, I need a one-page website for my clinic. Please make separate Home, About and Contact pages. Mujhe chahiye.";
    const points: Point[] = [
      {
        id: "pt-1",
        topic: "pages",
        statement: "One-page website",
        label: "unclear",
        source: "request",
        quote: "one-page website for my clinic",
        start: 13,
        end: 43,
        reasons: [],
        editedByUser: false,
      },
      {
        id: "pt-2",
        topic: "pages",
        statement: "Separate Home, About and Contact pages",
        label: "unclear",
        source: "request",
        quote: "separate Home, About and Contact pages",
        start: 57,
        end: 97,
        reasons: [],
        editedByUser: false,
      },
    ];

    const uncovered = findUncoveredParts(text, points);
    expect(uncovered).toHaveLength(0);
  });
});
