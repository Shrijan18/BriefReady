import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/analyse/route";
import * as geminiModule from "@/lib/ai/gemini";
import { resetRateLimiter } from "@/lib/rateLimit";

function makeRequest(body: unknown, ip = "10.0.0.1"): NextRequest {
  return new NextRequest("http://localhost:3000/api/analyse", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/analyse", () => {
  beforeEach(() => {
    resetRateLimiter();
    vi.restoreAllMocks();
  });

  it("rejects input shorter than 20 characters after trimming", async () => {
    const res = await POST(makeRequest({ text: "   short text   " }));
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toContain("20");
  });

  it("rejects input longer than 6,000 characters after trimming", async () => {
    const res = await POST(makeRequest({ text: "a".repeat(6001) }));
    expect(res.status).toBe(400);
    const data = (await res.json()) as { error: string };
    expect(data.error).toContain("6000");
  });

  it("redacts emails and phone numbers on the server before calling Gemini", async () => {
    const spy = vi
      .spyOn(geminiModule, "callGeminiForAnalysisWithMeta")
      .mockResolvedValue({
        response: {
          isWebsiteProject: true,
          points: [
            {
              topic: "pages",
              statement: "Client wants a contact page.",
              quote: "contact page",
            },
          ],
          conflicts: [],
        },
        modelUsed: "gemini-3.5-flash-lite",
      });

    const raw = "Email test@example.com or call 9876543210. Need a contact page.";
    const res = await POST(makeRequest({ text: raw }));

    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    const passedText = spy.mock.calls[0][0];
    expect(passedText).not.toContain("test@example.com");
    expect(passedText).not.toContain("9876543210");
    expect(passedText.length).toBe(raw.length);
  });

  it("returns basic mode when AI returns null", async () => {
    vi.spyOn(geminiModule, "callGeminiForAnalysisWithMeta").mockResolvedValue({
      response: null,
      modelUsed: null,
    });

    const res = await POST(
      makeRequest({ text: "Need a modern website with a contact page ASAP." }),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { mode: string; points: Array<{ label: string }> };
    expect(data.mode).toBe("basic");
    expect(data.points.some((p) => p.label === "confirmed")).toBe(false);
  });

  it("returns 429 when an IP exceeds 10 requests per minute", async () => {
    vi.spyOn(geminiModule, "callGeminiForAnalysisWithMeta").mockResolvedValue({
      response: { isWebsiteProject: true, points: [], conflicts: [] },
      modelUsed: "gemini-3.5-flash-lite",
    });

    for (let i = 0; i < 10; i++) {
      const res = await POST(
        makeRequest({ text: "Need a website for my bakery with a menu page." }, "1.1.1.1"),
      );
      expect(res.status).toBe(200);
    }

    const blocked = await POST(
      makeRequest({ text: "Need a website for my bakery with a menu page." }, "1.1.1.1"),
    );
    expect(blocked.status).toBe(429);
  });
});
