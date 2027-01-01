import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reply/route";
import * as geminiModule from "@/lib/ai/gemini";
import { addMissingTopicPoints, buildQuestions } from "@/lib/engine/checklist";
import { applyClientReply } from "@/lib/engine/replyUpdate";
import type { Point } from "@/lib/engine/types";
import { resetRateLimiter } from "@/lib/rateLimit";

function makeBakeryInitialPoints(): Point[] {
  const base: Point[] = [
    {
      id: "pt-style",
      topic: "style",
      statement: "The website should be modern.",
      label: "unclear",
      source: "request",
      quote: "modern",
      start: 11,
      end: 17,
      reasons: ['People picture different things when they say "modern".'],
      question: "Can you share two or three websites whose style you like?",
      editedByUser: false,
    },
    {
      id: "pt-pages",
      topic: "pages",
      statement: "Home, menu and contact page.",
      label: "confirmed",
      source: "request",
      quote: "Home, menu and contact page.",
      start: 41,
      end: 69,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-features",
      topic: "features",
      statement: "WhatsApp order button.",
      label: "confirmed",
      source: "request",
      quote: "Should have a WhatsApp order button.",
      start: 70,
      end: 106,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-images",
      topic: "content_images",
      statement: "Client will send photos.",
      label: "confirmed",
      source: "request",
      quote: "I'll send photos.",
      start: 107,
      end: 124,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-deadline",
      topic: "deadline",
      statement: "Needed ASAP, before Diwali if possible.",
      label: "unclear",
      source: "request",
      quote: "Need it ASAP, before Diwali if possible.",
      start: 125,
      end: 165,
      reasons: ["This isn't a date."],
      question: "What is the latest date the site must be live?",
      editedByUser: false,
    },
  ];
  return addMissingTopicPoints(base);
}

describe("applyClientReply", () => {
  it("updates bakery brief from reply with quotes found in the reply", () => {
    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);
    const replyText =
      "15 January. I will write the menu text. My wife will approve it. Domain already hai.";

    const updated = applyClientReply({
      replyText,
      existingPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            topic: "deadline",
            statement: "The site must be live by 15 January.",
            quote: "15 January.",
          },
          {
            topic: "content_text",
            statement: "Client will write the menu text.",
            quote: "I will write the menu text.",
          },
          {
            topic: "approver",
            statement: "Client's wife will approve the site.",
            quote: "My wife will approve it.",
          },
          {
            topic: "domain",
            statement: "Client already has a domain.",
            quote: "Domain already hai.",
          },
        ],
      },
    });

    for (const topic of ["deadline", "content_text", "approver", "domain"] as const) {
      const pt = updated.points.find((p) => p.topic === topic);
      expect(pt?.label).toBe("confirmed");
      expect(pt?.source).toBe("reply");
      expect(replyText.slice(pt!.start, pt!.end)).toBe(pt?.quote);
    }

    for (const openTopic of ["style", "definition_of_done", "hosting", "budget", "audience"] as const) {
      const pt = updated.points.find((p) => p.topic === openTopic);
      expect(pt?.label).not.toBe("confirmed");
    }

    expect(updated.summary.answered).toBe(4);
    expect(updated.questions.map((q) => q.question)).toContain("Do you already have hosting?");
    expect(updated.questions.map((q) => q.question)).toContain(
      "What must work for you to call the site finished?",
    );
  });

  it("keeps vague reply ('jaldi chahiye, baaki aap dekh lo') as Unclear", () => {
    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);
    const replyText = "jaldi chahiye, baaki aap dekh lo";

    const updated = applyClientReply({
      replyText,
      existingPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            topic: "deadline",
            statement: "Client needs it quickly.",
            quote: "jaldi chahiye",
          },
        ],
      },
    });

    const deadline = updated.points.find((p) => p.topic === "deadline");
    expect(deadline?.label).toBe("unclear");
    expect(deadline?.source).toBe("reply");
    expect(updated.summary.answered).toBe(0);
  });

  it("handles an unrelated reply without changing confirmed points", () => {
    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);

    const updated = applyClientReply({
      replyText: "Okay thanks, talk later.",
      existingPoints,
      openQuestions,
      aiReply: { answers: [] },
    });

    expect(updated.summary.answered).toBe(0);
    expect(updated.points.filter((p) => p.label === "confirmed")).toHaveLength(3);
  });

  it("flags a conflict when reply contradicts a Confirmed point instead of overwriting", () => {
    const existingPoints: Point[] = addMissingTopicPoints([
      {
        id: "pt-deadline-1",
        topic: "deadline",
        statement: "Live by 15 January.",
        label: "confirmed",
        source: "request",
        quote: "15 January",
        start: 0,
        end: 10,
        reasons: [],
        editedByUser: false,
      },
    ]);

    const updated = applyClientReply({
      replyText: "Actually make it 30 January.",
      existingPoints,
      openQuestions: buildQuestions(existingPoints),
      aiReply: {
        answers: [
          {
            topic: "deadline",
            statement: "Live by 30 January.",
            quote: "30 January",
            contradictsPointId: "pt-deadline-1",
          },
        ],
      },
    });

    const deadlinePoints = updated.points.filter((p) => p.topic === "deadline");
    expect(deadlinePoints).toHaveLength(2);
    expect(deadlinePoints.every((p) => p.label === "unclear")).toBe(true);
    expect(updated.questions[0].isConflict).toBe(true);
    expect(updated.questions[0].question).toContain("15 January");
    expect(updated.questions[0].question).toContain("30 January");
  });

  it("does not duplicate points if the same reply is sent twice", () => {
    const existingPoints = makeBakeryInitialPoints();
    const replyText = "15 January.";
    const aiReply = {
      answers: [
        { topic: "deadline" as const, statement: "Live by 15 January.", quote: "15 January." },
      ],
    };

    const first = applyClientReply({
      replyText,
      existingPoints,
      openQuestions: buildQuestions(existingPoints),
      aiReply,
    });
    const second = applyClientReply({
      replyText,
      existingPoints: first.points,
      openQuestions: first.questions,
      aiReply,
    });

    expect(second.points.filter((p) => p.topic === "deadline")).toHaveLength(1);
  });

  it("never overwrites user-edited or user-added points", () => {
    const existingPoints = addMissingTopicPoints([
      {
        id: "pt-user-style",
        topic: "style",
        statement: "Minimalist white and gold (user note)",
        label: "unclear",
        source: "user",
        reasons: ["Added by you"],
        editedByUser: true,
      },
    ]);

    const updated = applyClientReply({
      replyText: "Make it colorful.",
      existingPoints,
      openQuestions: buildQuestions(existingPoints),
      aiReply: {
        answers: [
          {
            topic: "style",
            statement: "Make it colorful.",
            quote: "Make it colorful.",
          },
        ],
      },
    });

    const userPoint = updated.points.find((p) => p.id === "pt-user-style");
    expect(userPoint?.statement).toBe("Minimalist white and gold (user note)");
    expect(userPoint?.source).toBe("user");
  });

  it("#2: does not leak uncertain words across sentences in a client reply", () => {
    const existingPoints = makeBakeryInitialPoints();
    const replyText = "15 January. Shayad blog bhi chahiye.";

    const updated = applyClientReply({
      replyText,
      existingPoints,
      openQuestions: buildQuestions(existingPoints),
      aiReply: {
        answers: [
          {
            topic: "deadline",
            statement: "Live by 15 January.",
            quote: "15 January.",
          },
          {
            topic: "pages",
            statement: "Client wants a blog.",
            quote: "Shayad blog bhi chahiye.",
          },
        ],
      },
    });

    expect(updated.points.find((p) => p.topic === "deadline")?.label).toBe("confirmed");
    expect(
      updated.points.find((p) => p.topic === "pages" && p.source === "reply")?.label,
    ).toBe("unclear");
  });

  it("#1 & #4: does not overwrite unrelated multi-answer points (Maybe a blog, nice logo) and clears answered follow-up question on Confirmed point", () => {
    const gymPoints = addMissingTopicPoints([
      {
        id: "pt-pages",
        topic: "pages",
        statement: "5 pages including trainers and contact",
        label: "confirmed",
        source: "request",
        quote: "Website should have 5 pages including a trainers page and a contact page",
        question: "You mentioned 5 pages and named trainers, contact. What are the others?",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "pt-blog",
        topic: "pages",
        statement: "Maybe a blog",
        label: "unclear",
        source: "request",
        quote: "Maybe a blog",
        reasons: ['The client wrote "maybe", which is uncertain.'],
        question: 'You wrote "Maybe a blog". Should we include this: yes or no?',
        editedByUser: false,
      },
      {
        id: "pt-logo",
        topic: "features",
        statement: "Need a nice logo too",
        label: "unclear",
        source: "request",
        quote: "Need a nice logo too",
        reasons: ['People picture different things when they say "nice".'],
        question: "Do you have an existing logo, or should we design one? What style do you like?",
        editedByUser: false,
      },
    ]);

    const openQuestions = buildQuestions(gymPoints);
    const pagesFollowUpQ = openQuestions.find((q) => q.pointId === "pt-pages");
    expect(pagesFollowUpQ).toBeDefined();

    const replyText =
      "Good question! The others are home, classes and pricing. Also add a trial booking form. I already have hosting.";

    const updated = applyClientReply({
      replyText,
      existingPoints: gymPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            questionId: pagesFollowUpQ!.id,
            topic: "pages",
            statement: "The other pages are home, classes, and pricing.",
            quote: "The others are home, classes and pricing.",
          },
          {
            topic: "features",
            statement: "Add a trial booking form.",
            quote: "Also add a trial booking form.",
          },
          {
            topic: "hosting",
            statement: "Client already has hosting.",
            quote: "I already have hosting.",
          },
        ],
      },
    });

    // "Maybe a blog" and "Need a nice logo too" must still be there and Unclear
    expect(updated.points.find((p) => p.id === "pt-blog")?.label).toBe("unclear");
    expect(updated.points.find((p) => p.id === "pt-logo")?.label).toBe("unclear");

    // Follow-up question on pt-pages must be removed and counted as answered
    expect(updated.questions.find((q) => q.pointId === "pt-pages")).toBeUndefined();
    expect(updated.points.find((p) => p.id === "pt-pages")?.question).toBeUndefined();

    // New feature and hosting confirmed from reply
    expect(
      updated.points.find(
        (p) => p.topic === "features" && p.source === "reply" && p.label === "confirmed",
      ),
    ).toBeDefined();
    expect(updated.points.find((p) => p.topic === "hosting")?.label).toBe("confirmed");
    expect(updated.summary.answered).toBe(3);
  });

  it("#5: ignores polite phrases in replies ('Good question!', 'Nice, thanks', 'Sounds good')", () => {
    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);

    for (const phrase of ["Good question!", "Nice, thanks", "Sounds good"]) {
      const updated = applyClientReply({
        replyText: phrase,
        existingPoints,
        openQuestions,
        aiReply: { answers: [] },
      });
      expect(updated.points.filter((p) => p.source === "reply")).toHaveLength(0);
    }
  });

  it("Part A #3: resolves a conflict when reply picks one side ('One page only please', 'Separate pages', '15 January final') and keeps it on unclear reply", () => {
    const conflictPoints = addMissingTopicPoints([
      {
        id: "pt-one",
        topic: "pages",
        statement: "One-page website",
        label: "unclear",
        source: "request",
        quote: "one-page website",
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-sep"],
        editedByUser: false,
      },
      {
        id: "pt-sep",
        topic: "pages",
        statement: "Separate Home, About and Contact pages",
        label: "unclear",
        source: "request",
        quote: "separate Home, About and Contact pages",
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-one"],
        editedByUser: false,
      },
    ]);

    const openQuestions = buildQuestions(conflictPoints);
    const conflictQ = openQuestions.find((q) => q.isConflict);
    expect(conflictQ).toBeDefined();

    // 1. Clear reply choosing one side ("One page only please")
    const resolved = applyClientReply({
      replyText: "One page only please",
      existingPoints: conflictPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            questionId: conflictQ!.id,
            topic: "pages",
            statement: "One-page website only.",
            quote: "One page only please",
          },
        ],
      },
    });

    const pagesPts = resolved.points.filter((p) => p.topic === "pages");
    expect(pagesPts).toHaveLength(1);
    expect(pagesPts[0].label).toBe("confirmed");
    expect(pagesPts[0].statement).toBe("One-page website");
    expect(pagesPts[0].quote).toBe("one-page website");
    expect(pagesPts[0].replyQuote).toBe("One page only please");
    expect(pagesPts[0].source).toBe("reply");
    expect(pagesPts[0].conflictWith).toBeUndefined();
    expect(resolved.questions.some((q) => q.isConflict)).toBe(false);
    expect(resolved.summary.answered).toBe(1);

    // 2. Unclear reply ("whichever is better") keeps the conflict
    const kept = applyClientReply({
      replyText: "whichever is better",
      existingPoints: conflictPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            questionId: conflictQ!.id,
            topic: "pages",
            statement: "Client is unsure which option is better.",
            quote: "whichever is better",
          },
        ],
      },
    });

    expect(kept.points.filter((p) => p.topic === "pages")).toHaveLength(2);
    expect(kept.questions.some((q) => q.isConflict)).toBe(true);
  });

  it("Part A #2: keeps full detail of the chosen side when settling a conflict ('Separate pages')", () => {
    const conflictPoints = addMissingTopicPoints([
      {
        id: "pt-one",
        topic: "pages",
        statement: "One-page website",
        label: "unclear",
        source: "request",
        quote: "one-page website",
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-sep"],
        editedByUser: false,
      },
      {
        id: "pt-sep",
        topic: "pages",
        statement: "Separate Home, About and Contact pages",
        label: "unclear",
        source: "request",
        quote: "separate Home, About and Contact pages",
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-one"],
        editedByUser: false,
      },
    ]);

    const openQuestions = buildQuestions(conflictPoints);
    const conflictQ = openQuestions.find((q) => q.isConflict)!;

    const resolved = applyClientReply({
      replyText: "Separate pages",
      existingPoints: conflictPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            questionId: conflictQ.id,
            topic: "pages",
            statement: "Separate pages",
            quote: "Separate pages",
          },
        ],
      },
    });

    const pagesPts = resolved.points.filter((p) => p.topic === "pages");
    expect(pagesPts).toHaveLength(1);
    expect(pagesPts[0].label).toBe("confirmed");
    expect(pagesPts[0].statement).toBe("Separate Home, About and Contact pages");
    expect(pagesPts[0].quote).toBe("separate Home, About and Contact pages");
    expect(pagesPts[0].replyQuote).toBe("Separate pages");
    expect(resolved.summary.answered).toBe(1);
  });

  it("Part A #3: replies that hand the decision back keep the question open and are not counted as answered", () => {
    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);

    for (const reply of ["aap decide karo", "jo theek lage", "you decide", "anything is fine"]) {
      const updated = applyClientReply({
        replyText: reply,
        existingPoints,
        openQuestions,
        aiReply: {
          answers: [
            {
              questionId: openQuestions[0].id,
              topic: "style",
              statement: reply,
              quote: reply,
            },
          ],
        },
      });
      expect(updated.summary.answered).toBe(0);
      expect(updated.questions.length).toBeGreaterThanOrEqual(openQuestions.length);
    }
  });

  it("Final polish #1b & #2: uses reply positions (not request positions), hides hand-back replies from uncoveredParts, and strips uncertain words from confirmed statement", () => {
    const conflictPoints = addMissingTopicPoints([
      {
        id: "pt-one",
        topic: "pages",
        statement: "One-page website",
        label: "unclear",
        source: "request",
        quote: "one-page website",
        start: 13,
        end: 29,
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-sep"],
        editedByUser: false,
      },
      {
        id: "pt-sep",
        topic: "pages",
        statement: "Separate Home, About and Contact pages",
        label: "unclear",
        source: "request",
        quote: "separate Home, About and Contact pages",
        start: 42,
        end: 82,
        reasons: ["A one-page website conflicts with having multiple separate pages."],
        question: 'You mentioned "one-page website" and also "separate Home, About and Contact pages". Which one should we follow?',
        conflictWith: ["pt-one"],
        editedByUser: false,
      },
      {
        id: "pt-d1",
        topic: "deadline",
        statement: "Launch by 15 January",
        label: "unclear",
        source: "request",
        quote: "Launch by 15 January",
        start: 84,
        end: 104,
        reasons: ["Two different deadlines were mentioned."],
        question: 'You mentioned "Launch by 15 January" and also "maybe 28 January". Which one should we follow?',
        conflictWith: ["pt-d2"],
        editedByUser: false,
      },
      {
        id: "pt-d2",
        topic: "deadline",
        statement: "Launch by maybe 28 January",
        label: "unclear",
        source: "request",
        quote: "maybe 28 January",
        start: 109,
        end: 125,
        reasons: ["Two different deadlines were mentioned."],
        question: 'You mentioned "Launch by 15 January" and also "maybe 28 January". Which one should we follow?',
        conflictWith: ["pt-d1"],
        editedByUser: false,
      },
    ]);

    const openQuestions = buildQuestions(conflictPoints);
    const pagesQ = openQuestions.find((q) => q.topic === "pages" && q.isConflict)!;
    const deadlineQ = openQuestions.find((q) => q.topic === "deadline" && q.isConflict)!;

    const replyText = "Separate pages please. 28 January final. Text ka aap decide karo.";
    const updated = applyClientReply({
      replyText,
      existingPoints: conflictPoints,
      openQuestions,
      aiReply: {
        answers: [
          {
            questionId: pagesQ.id,
            topic: "pages",
            statement: "Separate pages please",
            quote: "Separate pages please.",
          },
          {
            questionId: deadlineQ.id,
            topic: "deadline",
            statement: "28 January final",
            quote: "28 January final.",
          },
          {
            topic: "content_text",
            statement: "Client asks builder to decide on text",
            quote: "Text ka aap decide karo.",
          },
        ],
      },
    });

    // #2: "Launch by maybe 28 January" -> "Launch by 28 January", original quote preserved
    const deadline = updated.points.find((p) => p.topic === "deadline");
    expect(deadline?.label).toBe("confirmed");
    expect(deadline?.statement).toBe("Launch by 28 January");
    expect(deadline?.quote).toBe("maybe 28 January");

    // #1b: uncoveredParts must NOT contain cut words or any of those 3 reply sentences
    expect(updated.uncoveredParts).toHaveLength(0);
  });
});

describe("POST /api/reply", () => {
  beforeEach(() => {
    resetRateLimiter();
    vi.restoreAllMocks();
  });

  it("returns mode=unavailable and leaves points unchanged when AI fails", async () => {
    vi.spyOn(geminiModule, "callGeminiForReplyWithMeta").mockResolvedValue({
      response: null,
      modelUsed: null,
      errorStatus: 503,
    });

    const existingPoints = makeBakeryInitialPoints();
    const openQuestions = buildQuestions(existingPoints);

    const req = new NextRequest("http://localhost:3000/api/reply", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "2.2.2.2" },
      body: JSON.stringify({
        originalText: "Need a modern website for my bakery.",
        replyText: "15 January.",
        openQuestions,
        existingPoints,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { mode: string; points: Point[] };
    expect(data.mode).toBe("unavailable");
    expect(data.points).toHaveLength(existingPoints.length);
  });

  it("#3: re-runs full review on original message when previousMode is basic, preserving user edits", async () => {
    vi.spyOn(geminiModule, "callGeminiForAnalysisWithMeta").mockResolvedValue({
      response: {
        isWebsiteProject: true,
        points: [
          { topic: "pages", statement: "Home and menu pages.", quote: "Home and menu" },
        ],
        conflicts: [],
      },
      modelUsed: "gemini-3.5-flash-lite",
    });

    vi.spyOn(geminiModule, "callGeminiForReplyWithMeta").mockResolvedValue({
      response: {
        answers: [
          { topic: "deadline", statement: "Live by 15 January.", quote: "15 January." },
        ],
      },
      modelUsed: "gemini-3.5-flash-lite",
    });

    const basicPoints: Point[] = [
      {
        id: "basic-kw-pages",
        topic: "pages",
        statement: 'Pages mentioned: "Home and menu"',
        label: "unclear",
        source: "request",
        quote: "Home and menu",
        reasons: ["Found by simple word matching. Please check it."],
        question: "Please check this yourself",
        editedByUser: false,
      },
      {
        id: "user-1",
        topic: "budget",
        statement: "Client said ₹30k on call",
        label: "unclear",
        source: "user",
        reasons: ["Added by you"],
        editedByUser: true,
      },
    ];

    const req = new NextRequest("http://localhost:3000/api/reply", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "3.3.3.3" },
      body: JSON.stringify({
        originalText: "Need Home and menu pages for my bakery.",
        replyText: "15 January.",
        previousMode: "basic",
        openQuestions: [],
        existingPoints: basicPoints,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { mode: string; upgradedFromBasic?: boolean; points: Point[] };
    expect(data.mode).toBe("full");
    expect(data.upgradedFromBasic).toBe(true);
    expect(data.points.some((p) => p.id.startsWith("basic-"))).toBe(false);
    expect(data.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(data.points.find((p) => p.topic === "deadline")?.label).toBe("confirmed");
    expect(data.points.find((p) => p.id === "user-1")?.statement).toBe("Client said ₹30k on call");
  });
});
