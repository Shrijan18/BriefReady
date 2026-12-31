import { describe, expect, it } from "vitest";
import { buildAnalyseResult } from "@/lib/engine/pipeline";

describe("Hinglish requests (5 realistic cases)", () => {
  it("1. Coaching classes with 'simple sa', 'Photos main bhej dunga', 'Shayad', 'jaldi'", () => {
    const text =
      "Bhai ek simple sa website chahiye mere coaching classes ke liye. Home, courses, fees aur contact page chahiye. Photos main bhej dunga. Shayad online admission form bhi chahiye, jaldi bana do.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "style", statement: "Simple style", quote: "simple sa" },
        { topic: "pages", statement: "Home, courses, fees, contact pages", quote: "Home, courses, fees aur contact page chahiye." },
        { topic: "content_images", statement: "Client will send photos", quote: "Photos main bhej dunga." },
        { topic: "features", statement: "Online admission form", quote: "Shayad online admission form bhi chahiye" },
        { topic: "deadline", statement: "Needs it quickly", quote: "jaldi bana do." },
      ],
      conflicts: [],
    });

    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "content_images")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "style")?.label).toBe("unclear");
    expect(res.points.find((p) => p.topic === "features")?.label).toBe("unclear");
    expect(res.points.find((p) => p.topic === "deadline")?.label).toBe("unclear");
  });

  it("2. Bakery with 'nahi chahiye' negative kept intact", () => {
    const text =
      "Meri bakery ke liye website chahiye. Home aur menu page chahiye. Online payment nahi chahiye. Text aap likh dena.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "pages", statement: "Home and menu page", quote: "Home aur menu page chahiye." },
        { topic: "features", statement: "No online payment needed", quote: "Online payment nahi chahiye." },
        { topic: "content_text", statement: "Builder will write the text", quote: "Text aap likh dena." },
      ],
      conflicts: [],
    });

    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "features")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "content_text")?.label).toBe("confirmed");
  });

  it("3. Shop with 'baad mein batata hu' uncertain budget", () => {
    const text =
      "Dukaan ke liye website banwani hai. Home, products aur contact page. Budget baad mein batata hu. 25 January tak live chahiye.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "pages", statement: "Home, products, contact pages", quote: "Home, products aur contact page." },
        { topic: "budget", statement: "Budget will be shared later", quote: "Budget baad mein batata hu." },
        { topic: "deadline", statement: "Live by 25 January", quote: "25 January tak live chahiye." },
      ],
      conflicts: [],
    });

    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "deadline")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "budget")?.label).toBe("unclear");
  });

  it("4. Clinic with 'accha sa' style and 'lagbhag' uncertain count", () => {
    const text =
      "Clinic ke liye accha sa site chahiye. Appointment booking form lagana hai. Lagbhag 4 pages honge.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "style", statement: "Nice style", quote: "accha sa" },
        { topic: "features", statement: "Appointment booking form", quote: "Appointment booking form lagana hai." },
        { topic: "pages", statement: "Around 4 pages", quote: "Lagbhag 4 pages honge." },
      ],
      conflicts: [],
    });

    expect(res.points.find((p) => p.topic === "features")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "style")?.label).toBe("unclear");
    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("unclear");
  });

  it("5. Portfolio with 'domain already hai' and 'agar possible ho'", () => {
    const text =
      "Mera portfolio site banana hai. About aur projects page chahiye. Domain already hai. Dark mode agar possible ho.";
    const res = buildAnalyseResult(text, {
      isWebsiteProject: true,
      points: [
        { topic: "pages", statement: "About and projects pages", quote: "About aur projects page chahiye." },
        { topic: "domain", statement: "Client already has domain", quote: "Domain already hai." },
        { topic: "features", statement: "Dark mode", quote: "Dark mode agar possible ho." },
      ],
      conflicts: [],
    });

    expect(res.points.find((p) => p.topic === "pages")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "domain")?.label).toBe("confirmed");
    expect(res.points.find((p) => p.topic === "features")?.label).toBe("unclear");
  });
});
