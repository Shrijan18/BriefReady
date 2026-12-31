import { describe, expect, it } from "vitest";
import { redactSensitiveInfo } from "@/lib/engine/redact";

describe("redactSensitiveInfo", () => {
  it("hides email addresses with bullets of the exact same length", () => {
    const input = "Contact me at john.doe+bakery@example.co.in for details.";
    const output = redactSensitiveInfo(input);

    expect(output).not.toContain("john.doe");
    expect(output).not.toContain("example.co.in");
    expect(output.length).toBe(input.length);
    expect(output).toBe(
      `Contact me at ${"•".repeat("john.doe+bakery@example.co.in".length)} for details.`,
    );
  });

  it("hides Indian mobile numbers in supported formats", () => {
    const cases = [
      "Call 9876543210",
      "Call 98765 43210",
      "Call +91 98765 43210",
      "Call +91-9876543210",
      "Call 09876543210",
    ];

    for (const input of cases) {
      const output = redactSensitiveInfo(input);
      expect(output.length).toBe(input.length);
      expect(output).toMatch(/^Call •+$/);
    }
  });

  it("hides international numbers starting with +", () => {
    const input = "Reach me on +1 555 234 5678 or +44 7911 123456 today.";
    const output = redactSensitiveInfo(input);

    expect(output.length).toBe(input.length);
    expect(output).not.toContain("555");
    expect(output).not.toContain("7911");
  });

  it("leaves budgets, ranges, and dates untouched", () => {
    const input =
      "Budget is 10000-20000 or 60000-80000, maybe ₹25,000. Deadline 15-01-2027 in 2026-2027.";
    const output = redactSensitiveInfo(input);

    expect(output).toBe(input);
  });

  it("preserves character positions and is idempotent when run twice", () => {
    const input = "Email a@b.com or call 9876543210. Need Home, menu and contact page.";
    const once = redactSensitiveInfo(input);
    const twice = redactSensitiveInfo(once);

    expect(once.length).toBe(input.length);
    expect(twice).toBe(once);
    const idx = input.indexOf("Home, menu");
    expect(once.slice(idx, idx + 10)).toBe("Home, menu");
  });
});
