import { describe, expect, it } from "vitest";
import {
  formatBriefForCopy,
  formatChecklistForCopy,
  formatQuestionsForCopy,
} from "@/lib/formatCopy";
import type { Point, QuestionItem } from "@/lib/engine/types";

describe("formatCopy", () => {
  const samplePoints: Point[] = [
    {
      id: "1",
      topic: "pages",
      statement: "Home and contact pages",
      label: "confirmed",
      source: "request",
      quote: "Home and contact page",
      reasons: [],
      editedByUser: false,
    },
    {
      id: "2",
      topic: "style",
      statement: "Modern style",
      label: "unclear",
      source: "request",
      quote: "modern",
      reasons: ['People picture different things when they say "modern".'],
      editedByUser: true,
    },
    {
      id: "3",
      topic: "budget",
      statement: "To be confirmed",
      label: "missing",
      source: "checklist",
      reasons: [],
      editedByUser: false,
    },
    {
      id: "4",
      topic: "audience",
      statement: "Local bakery customers",
      label: "unclear",
      source: "user",
      reasons: ["Added by you"],
      editedByUser: true,
    },
  ];

  it("formats brief as plain text with labels, To be confirmed, Edited by you, and Added by you", () => {
    const out = formatBriefForCopy(samplePoints);

    expect(out).toContain("[Confirmed]");
    expect(out).toContain("[Unclear (Edited by you)]");
    expect(out).toContain("[Missing] To be confirmed");
    expect(out).toContain("[Unclear (Added by you)]");
    expect(out).not.toMatch(/[*#`]/);
  });

  it("formats checklist with Confirmed items only using empty boxes and Not included section", () => {
    const withNegative: Point[] = [
      ...samplePoints,
      {
        id: "5",
        topic: "features",
        statement: "No online payment",
        label: "confirmed",
        source: "request",
        quote: "no online payment",
        reasons: [],
        editedByUser: false,
      },
    ];
    const out = formatChecklistForCopy(withNegative);
    expect(out).toContain("To deliver:");
    expect(out).toContain("☐ Home and contact pages");
    expect(out).toContain("Not included:");
    expect(out).toContain("No online payment");
    expect(out).toContain("Added or edited by you:");
    expect(out).toContain("☐ Modern style (Edited by you)");
    expect(out).not.toContain("To be confirmed");
  });

  it("#1: keeps 'Marked confirmed by you' in Added or edited by you", () => {
    const marked: Point[] = [
      {
        id: "m1",
        topic: "style",
        statement: "Modern style",
        label: "confirmed",
        source: "request",
        quote: "modern",
        reasons: [],
        editedByUser: true,
        userMarkedConfirmed: true,
      },
    ];
    const out = formatChecklistForCopy(marked);
    expect(out).toContain("Added or edited by you:");
    expect(out).toContain("☐ Modern style (Marked confirmed by you)");
    expect(out).not.toContain("To deliver:");
  });

  it("formats questions as a friendly numbered list without markdown", () => {
    const questions: QuestionItem[] = [
      { id: "q1", topic: "deadline", question: "When is the deadline?", priority: 1 },
      { id: "q2", topic: "budget", question: "What is your budget?", priority: 9 },
    ];
    const out = formatQuestionsForCopy(questions);
    expect(out).toContain("1. When is the deadline?");
    expect(out).toContain("2. What is your budget?");
    expect(out).not.toMatch(/[*#`]/);
  });

  it("#3: Not included only includes negative pages/features with no checkboxes, never text/deadline negatives", () => {
    const points: Point[] = [
      {
        id: "p1",
        topic: "features",
        statement: "No online payment",
        label: "confirmed",
        source: "request",
        quote: "no online payment",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "p2",
        topic: "pages",
        statement: "Blog nahi chahiye",
        label: "confirmed",
        source: "request",
        quote: "blog nahi chahiye",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "p3",
        topic: "content_text",
        statement: "We will not write the text, you have to do it",
        label: "confirmed",
        source: "request",
        quote: "We will not write the text, you have to do it",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "p4",
        topic: "deadline",
        statement: "Site must be live no later than 20 January",
        label: "confirmed",
        source: "request",
        quote: "live no later than 20 January",
        reasons: [],
        editedByUser: false,
      },
    ];

    const out = formatChecklistForCopy(points);
    const [beforeNotIncluded, notIncludedSection] = out.split("Not included:");
    expect(beforeNotIncluded).toContain("Content and other agreed details:");
    expect(beforeNotIncluded).toContain("☐ We will not write the text, you have to do it");
    expect(beforeNotIncluded).toContain("☐ Site must be live no later than 20 January");
    expect(notIncludedSection).toBeDefined();
    expect(notIncludedSection).toContain("No online payment");
    expect(notIncludedSection).toContain("Blog nahi chahiye");
    expect(notIncludedSection).not.toContain("☐");
  });
});
