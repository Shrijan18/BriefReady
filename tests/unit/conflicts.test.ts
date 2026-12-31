import { describe, expect, it } from "vitest";
import { buildAnalyseResult } from "@/lib/engine/pipeline";

describe("conflict alerts", () => {
  it("flags one-page website with separate Home, About and Contact pages", () => {
    const text =
      "I need a one-page website for my clinic. Please create separate Home, About and Contact pages.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "pages", statement: "One-page website", quote: "one-page website" },
        {
          topic: "pages",
          statement: "Separate Home, About and Contact pages",
          quote: "separate Home, About and Contact pages",
        },
      ],
      conflicts: [],
    });

    const pagePoints = res.points.filter((p) => p.topic === "pages");
    expect(pagePoints.every((p) => p.label === "unclear")).toBe(true);
    expect(pagePoints.every((p) => (p.conflictWith?.length ?? 0) > 0)).toBe(true);
    expect(res.questions[0].isConflict).toBe(true);
    expect(res.questions[0].question).toContain("Which one should we follow?");
  });

  it("flags two different deadlines", () => {
    const text = "We need it live by 15 January. Actually launch by 30 January works too.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "deadline", statement: "Live by 15 January", quote: "live by 15 January" },
        { topic: "deadline", statement: "Launch by 30 January", quote: "launch by 30 January" },
      ],
      conflicts: [],
    });

    const deadlines = res.points.filter((p) => p.topic === "deadline");
    expect(deadlines.every((p) => p.label === "unclear")).toBe(true);
    expect(res.questions[0].isConflict).toBe(true);
  });

  it("flags client sending text and asking builder to write it", () => {
    const text = "I will send all the text. Also please write the website text for us.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "content_text", statement: "Client will send all text", quote: "I will send all the text" },
        { topic: "content_text", statement: "Builder should write website text", quote: "please write the website text for us" },
      ],
      conflicts: [],
    });

    const textPts = res.points.filter((p) => p.topic === "content_text");
    expect(textPts.every((p) => p.label === "unclear")).toBe(true);
    expect(res.questions[0].isConflict).toBe(true);
  });

  it("accepts AI-suggested conflicts only when both quotes exist and do not overlap", () => {
    const text = "Site should be ready in 2 weeks. Budget is ₹20,000.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "deadline", statement: "Ready in 2 weeks", quote: "ready in 2 weeks" },
        { topic: "budget", statement: "Budget ₹20,000", quote: "Budget is ₹20,000" },
      ],
      conflicts: [
        // Invented quoteB -> must be rejected
        { quoteA: "ready in 2 weeks", quoteB: "invented quote", reason: "Bad conflict" },
        // Overlapping quotes -> must be rejected
        { quoteA: "ready in 2 weeks", quoteB: "2 weeks", reason: "Overlapping" },
      ],
    });

    expect(res.points.find((p) => p.topic === "deadline")?.label).toBe("confirmed");
    expect(res.questions.some((q) => q.isConflict)).toBe(false);
  });

  it("does NOT trigger false conflicts for Home+Contact, draft vs live deadlines, or budget ranges", () => {
    const text =
      "Need Home page and contact page. Live by 20 January, first draft by 10 January. Budget is 25000-30000.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "pages", statement: "Home page and contact page", quote: "Home page and contact page" },
        { topic: "deadline", statement: "Live by 20 January", quote: "Live by 20 January" },
        { topic: "deadline", statement: "First draft by 10 January", quote: "first draft by 10 January" },
        { topic: "budget", statement: "Budget 25000-30000", quote: "Budget is 25000-30000" },
      ],
      conflicts: [],
    });

    expect(res.questions.some((q) => q.isConflict)).toBe(false);
    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(res.points.filter((p) => p.topic === "deadline").every((p) => p.label === "confirmed")).toBe(true);
    expect(res.points.find((p) => p.topic === "budget")?.label).toBe("confirmed");
  });

  it("creates missing point when AI conflict has two valid quotes but one point was omitted", () => {
    const text = "I need a one-page website. Make separate Home, About and Contact pages.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [{ topic: "pages", statement: "One-page website", quote: "one-page website" }],
      conflicts: [
        {
          quoteA: "one-page website",
          quoteB: "separate Home, About and Contact pages",
          reason: "One-page site conflicts with separate pages.",
        },
      ],
    });

    const conflictPts = res.points.filter((p) => (p.conflictWith?.length ?? 0) > 0);
    expect(conflictPts).toHaveLength(2);
    expect(conflictPts[0].reasons).toHaveLength(1);
    expect(res.questions[0].isConflict).toBe(true);
  });

  it("does NOT flag false conflicts for ASAP+date, same date ('20 January' vs '20 Jan'), or negated client text", () => {
    const text =
      "Need it ASAP. It must be live by 20 January. 20 Jan is final. We will not write the text. You should write it for us.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "deadline", statement: "Need it ASAP", quote: "Need it ASAP" },
        { topic: "deadline", statement: "Live by 20 January", quote: "live by 20 January" },
        { topic: "deadline", statement: "20 Jan is final", quote: "20 Jan is final" },
        { topic: "content_text", statement: "Client will not write the text", quote: "We will not write the text" },
        { topic: "content_text", statement: "Builder should write the text", quote: "You should write it for us" },
      ],
      conflicts: [],
    });

    expect(res.questions.some((q) => q.isConflict)).toBe(false);
    // Specific date (20 January) is Confirmed and ASAP does not re-ask deadline
    expect(res.points.some((p) => p.topic === "deadline" && p.label === "confirmed")).toBe(true);
    expect(res.questions.some((q) => q.topic === "deadline")).toBe(false);
    expect(res.points.filter((p) => p.topic === "content_text").every((p) => p.label === "confirmed")).toBe(true);
  });
});
