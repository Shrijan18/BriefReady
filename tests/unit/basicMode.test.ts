import { describe, expect, it } from "vitest";
import { runBasicMode } from "@/lib/engine/basicMode";

describe("runBasicMode", () => {
  it("never produces Confirmed points and flags vague words and keyword matches as Unclear", () => {
    const text =
      "Need a modern website for my bakery. Home, menu and contact page. Should have a WhatsApp order button. I'll send photos. Need it ASAP.";
    const result = runBasicMode(text);

    expect(result.mode).toBe("basic");
    expect(result.points.some((p) => p.label === "confirmed")).toBe(false);

    const modern = result.points.find((p) => p.quote?.toLowerCase() === "modern");
    const asap = result.points.find((p) => p.quote?.toLowerCase() === "asap");
    expect(modern?.label).toBe("unclear");
    expect(asap?.label).toBe("unclear");

    const pages = result.points.find((p) => p.topic === "pages");
    expect(pages?.label).toBe("unclear");
    expect(pages?.reasons).toContain("Found by simple word matching. Please check it.");
    expect(pages?.question).toBe("Please check this yourself");

    const missing = result.points.filter((p) => p.label === "missing");
    expect(missing.length).toBeGreaterThan(0);
  });
});
