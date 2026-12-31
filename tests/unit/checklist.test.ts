import { describe, expect, it } from "vitest";
import { addMissingTopicPoints, buildQuestions } from "@/lib/engine/checklist";
import type { Point } from "@/lib/engine/types";

describe("checklist and questions", () => {
  it("adds Missing points for all uncovered checklist topics", () => {
    const initial: Point[] = [
      {
        id: "pt-1",
        topic: "pages",
        statement: "Home and contact pages",
        label: "confirmed",
        source: "request",
        quote: "Home and contact",
        start: 0,
        end: 16,
        reasons: [],
        editedByUser: false,
      },
    ];

    const all = addMissingTopicPoints(initial);
    const missing = all.filter((p) => p.label === "missing");

    expect(missing).toHaveLength(11);
    expect(missing.every((p) => p.statement === "To be confirmed")).toBe(true);
    expect(missing.find((p) => p.topic === "pages")).toBeUndefined();
    expect(missing.find((p) => p.topic === "content_text")?.question).toBe(
      "Who will provide the text for the site?",
    );
  });

  it("combines approver+definition_of_done and domain+hosting when both are open, and asks singly when one is covered", () => {
    const bothOpen = addMissingTopicPoints([]);
    const combinedQuestions = buildQuestions(bothOpen);
    expect(combinedQuestions.map((q) => q.question)).toContain(
      "Who will approve the site, and what must work for you to call it finished?",
    );
    expect(combinedQuestions.map((q) => q.question)).toContain(
      "Do you already have a domain name and hosting?",
    );

    const halfCovered: Point[] = [
      {
        id: "pt-approver",
        topic: "approver",
        statement: "Client's wife will approve it.",
        label: "confirmed",
        source: "reply",
        quote: "My wife will approve it.",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "pt-domain",
        topic: "domain",
        statement: "Client already has a domain.",
        label: "confirmed",
        source: "reply",
        quote: "Domain already hai.",
        reasons: [],
        editedByUser: false,
      },
    ];
    const halfMissing = addMissingTopicPoints(halfCovered);
    const halfQuestions = buildQuestions(halfMissing);

    expect(halfQuestions.map((q) => q.question)).toContain(
      "What must work for you to call the site finished?",
    );
    expect(halfQuestions.map((q) => q.question)).toContain("Do you already have hosting?");
    expect(halfQuestions.map((q) => q.question)).not.toContain("Who will approve the site?");
    expect(halfQuestions.map((q) => q.question)).not.toContain("Do you already have a domain name?");
  });

  it("orders conflict questions first, then priority table order, and deduplicates questions", () => {
    const points: Point[] = [
      {
        id: "pt-budget",
        topic: "budget",
        statement: "To be confirmed",
        label: "missing",
        source: "checklist",
        reasons: [],
        question: "What budget have you set for this project?",
        editedByUser: false,
      },
      {
        id: "pt-style-1",
        topic: "style",
        statement: "modern",
        label: "unclear",
        source: "request",
        quote: "modern",
        reasons: ['People picture different things when they say "modern".'],
        question: "Can you share two or three websites whose style you like?",
        editedByUser: false,
      },
      {
        id: "pt-style-2",
        topic: "style",
        statement: "clean",
        label: "unclear",
        source: "request",
        quote: "clean",
        reasons: ['People picture different things when they say "clean".'],
        question: "Can you share two or three websites whose style you like?",
        editedByUser: false,
      },
      {
        id: "pt-conflict",
        topic: "deadline",
        statement: "Two deadlines mentioned",
        label: "unclear",
        source: "request",
        quote: "next week",
        reasons: ["Conflicting deadlines"],
        question: 'You mentioned "next week" and also "next month". Which one should we follow?',
        conflictWith: ["pt-other"],
        editedByUser: false,
      },
      {
        id: "pt-feature",
        topic: "features",
        statement: "booking",
        label: "unclear",
        source: "request",
        quote: "booking",
        reasons: ["Unclear scope"],
        editedByUser: false,
      },
    ];

    const questions = buildQuestions(points);
    expect(questions[0].isConflict).toBe(true);
    expect(questions.map((q) => q.topic)).toEqual([
      "deadline",
      "features",
      "style",
      "budget",
    ]);
    expect(questions[1].question).toBe(
      'You mentioned "booking". What exactly should this include?',
    );
  });
});
