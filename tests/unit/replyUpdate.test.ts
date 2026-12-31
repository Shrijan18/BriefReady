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
