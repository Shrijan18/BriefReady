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

  it("formats checklist with Confirmed items only", () => {
    const out = formatChecklistForCopy(samplePoints);
    expect(out).toContain("To deliver:");
    expect(out).toContain("Home and contact pages");
    expect(out).not.toContain("Modern style");
    expect(out).not.toContain("To be confirmed");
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
});
