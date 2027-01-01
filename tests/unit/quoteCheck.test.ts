import { describe, expect, it } from "vitest";
import {
  enforceConfirmedHasQuote,
  runQuoteCheck,
} from "@/lib/engine/quoteCheck";
import type { AISuggestedPoint, Point } from "@/lib/engine/types";

describe("runQuoteCheck", () => {
  it("removes points with an invented quote not in the text", () => {
    const text = "Need a website for my bakery with Home and Menu pages.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "budget",
        statement: "Budget is ₹50,000.",
        quote: "budget is 50000",
      },
      {
        topic: "pages",
        statement: "Client wants Home and Menu pages.",
        quote: "Home and Menu pages",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points).toHaveLength(1);
    expect(points[0].topic).toBe("pages");
    expect(points[0].label).toBe("confirmed");
  });

  it("does not match a quote inside a longer word (word boundaries)", () => {
    const text = "We want a smart website for our shop.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "features",
        statement: "Site is about art.",
        quote: "art",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points.find((p) => p.quote === "art")).toBeUndefined();
  });

  it("normalizes curly quotes, dashes, extra spaces, and capitals while storing exact original slice", () => {
    const text = "We need a  “Bakery\u2014Shop”   page  for orders.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client needs a Bakery Shop page for orders.",
        quote: '"bakery-shop" page',
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points).toHaveLength(1);
    expect(points[0].label).toBe("confirmed");
    expect(points[0].quote).toBe("“Bakery\u2014Shop”   page");
    expect(text.slice(points[0].start, points[0].end)).toBe(points[0].quote);
  });

  it("tracks exact UTF-16 indices when emojis appear before the quote", () => {
    const text = "🎂🍰 Need Home, menu and contact page.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants Home, menu and contact page.",
        quote: "Home, menu and contact page",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points).toHaveLength(1);
    expect(points[0].quote).toBe("Home, menu and contact page");
    expect(text.slice(points[0].start, points[0].end)).toBe("Home, menu and contact page");
  });

  it("replaces statement with client's exact words if AI invents a number or date", () => {
    const text = "Need pages for my bakery and launch next month.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants 5 pages for the bakery.",
        quote: "pages for my bakery",
      },
      {
        topic: "deadline",
        statement: "Launch by 15 January 2027.",
        quote: "launch next month",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const pagesPoint = points.find((p) => p.topic === "pages");
    const deadlinePoint = points.find((p) => p.topic === "deadline");

    expect(pagesPoint?.statement).toBe("pages for my bakery");
    expect(deadlinePoint?.statement).toBe("launch next month");
  });

  it("replaces statement with client's exact words if a negative in the quote is lost", () => {
    const text = "Please build a contact page. No online payment needed. Login nahi chahiye.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "features",
        statement: "Online payment feature.",
        quote: "No online payment needed",
      },
      {
        topic: "features",
        statement: "Client wants user login.",
        quote: "Login nahi chahiye",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points.every((p) => p.statement === p.quote)).toBe(true);
  });

  it("marks point Unclear when 'maybe' is cut out of the quote or 'if possible' follows a comma", () => {
    const text = "maybe a blog, and a contact page. WhatsApp button, if possible.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants a blog.",
        quote: "a blog",
      },
      {
        topic: "pages",
        statement: "Client wants a contact page.",
        quote: "a contact page",
      },
      {
        topic: "features",
        statement: "Client wants a WhatsApp button.",
        quote: "WhatsApp button",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const blog = points.find((p) => p.quote === "a blog");
    const contact = points.find((p) => p.quote === "a contact page");
    const whatsapp = points.find((p) => p.quote === "WhatsApp button");

    expect(blog?.label).toBe("unclear");
    expect(contact?.label).toBe("confirmed");
    expect(whatsapp?.label).toBe("unclear");
  });

  it("does not mark a point Unclear for a vague word outside its own quote", () => {
    const text = "I need a modern website with a contact page.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "style",
        statement: "Client wants a modern style.",
        quote: "modern",
      },
      {
        topic: "pages",
        statement: "Client wants a contact page.",
        quote: "contact page",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const style = points.find((p) => p.quote === "modern");
    const contact = points.find((p) => p.quote === "contact page");

    expect(style?.label).toBe("unclear");
    expect(contact?.label).toBe("confirmed");
  });

  it("does not flag vague words inside greetings or thanks", () => {
    const text =
      "Good morning! Good evening! Good afternoon! Have a nice day. Need a contact page.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants a contact page.",
        quote: "contact page",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points).toHaveLength(1);
    expect(points[0].quote).toBe("contact page");
    expect(points[0].label).toBe("confirmed");
  });

  it("flags Hinglish vague and uncertain words as Unclear", () => {
    const text = "Simple sa website chahiye, jaldi se. Shayad booking form bhi.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "style",
        statement: "Client wants a simple style.",
        quote: "Simple sa",
      },
      {
        topic: "features",
        statement: "Client wants a booking form.",
        quote: "booking form",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    expect(points.find((p) => p.quote === "Simple sa")?.label).toBe("unclear");
    expect(points.find((p) => p.quote === "booking form")?.label).toBe("unclear");
    expect(points.find((p) => p.quote?.toLowerCase() === "jaldi se")?.label).toBe("unclear");
  });

  it("#2: does not leak uncertain words across sentence boundaries when quote ends with a full stop", () => {
    const text = "Photos main bhej dunga. Shayad online admission form bhi chahiye.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "content_images",
        statement: "Client will send photos.",
        quote: "Photos main bhej dunga.",
      },
      {
        topic: "features",
        statement: "Client wants an online admission form.",
        quote: "Shayad online admission form bhi chahiye.",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const photos = points.find((p) => p.topic === "content_images");
    const form = points.find((p) => p.topic === "features");
    expect(photos?.label).toBe("confirmed");
    expect(form?.label).toBe("unclear");
  });

  it("#5 & #7: removes trailing full stop in quoted questions and asks yes/no for uncertain non-deadline/budget points", () => {
    const text = "Maybe a blog. Budget around 20000.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants a blog.",
        quote: "Maybe a blog.",
      },
      {
        topic: "budget",
        statement: "Budget is around 20000.",
        quote: "Budget around 20000.",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const blog = points.find((p) => p.topic === "pages");
    const budget = points.find((p) => p.topic === "budget");

    expect(blog?.question).toBe('You wrote "Maybe a blog". Should we include this: yes or no?');
    expect(budget?.question).toBe("What budget have you set for this project?");
  });

  it("#8: keeps page-count point Confirmed and asks about unnamed pages when count > named pages", () => {
    const text =
      "Website should have 5 pages including a trainers page and a contact page, no online payment.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Website should have 5 pages including a trainers page and a contact page.",
        quote: "Website should have 5 pages including a trainers page and a contact page",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const pages = points.find((p) => p.topic === "pages");
    expect(pages?.label).toBe("confirmed");
    expect(pages?.question).toBe(
      "You mentioned 5 pages and named trainers, contact. What are the others?",
    );
  });

  it("#9: asks logo-specific style question for 'nice logo' instead of website style question", () => {
    const text = "Need a nice logo too.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "content_images",
        statement: "Client needs a nice logo.",
        quote: "nice logo",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const logo = points.find((p) => p.quote === "nice logo");
    expect(logo?.label).toBe("unclear");
    expect(logo?.question).toBe(
      "Do you have an existing logo, or should we design one? What style do you like?",
    );
  });

  it("adds Unclear points for uncovered vague words and merges overlapping same-topic duplicates", () => {
    const text = "Need a modern website with Home page ASAP.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "pages",
        statement: "Client wants a Home page.",
        quote: "Home page",
      },
      {
        topic: "pages",
        statement: "Home page needed.",
        quote: "Home page",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const pagePoints = points.filter((p) => p.topic === "pages");
    expect(pagePoints).toHaveLength(1);
    expect(pagePoints[0].label).toBe("confirmed");

    const modern = points.find((p) => p.quote?.toLowerCase() === "modern");
    const asap = points.find((p) => p.quote?.toLowerCase() === "asap");
    expect(modern?.label).toBe("unclear");
    expect(asap?.label).toBe("unclear");
  });
});

describe("enforceConfirmedHasQuote", () => {
  it("never allows a confirmed point without a matching quote in the text", () => {
    const text = "Need a contact page.";
    const badPoints: Point[] = [
      {
        id: "1",
        topic: "pages",
        statement: "Client wants a contact page.",
        label: "confirmed",
        source: "request",
        quote: "contact page",
        start: 7,
        end: 19,
        reasons: [],
        editedByUser: false,
      },
      {
        id: "2",
        topic: "budget",
        statement: "Budget is 50000.",
        label: "confirmed",
        source: "request",
        quote: "invented quote",
        reasons: [],
        editedByUser: false,
      },
      {
        id: "3",
        topic: "deadline",
        statement: "By Friday",
        label: "confirmed",
        source: "request",
        reasons: [],
        editedByUser: false,
      },
    ];

    const guarded = enforceConfirmedHasQuote(text, badPoints);
    expect(guarded.find((p) => p.id === "1")?.label).toBe("confirmed");
    expect(guarded.find((p) => p.id === "2")?.label).toBe("unclear");
    expect(guarded.find((p) => p.id === "3")?.label).toBe("unclear");
  });

  it("Part A #1: marks 'Budget 20000 ke aas paas hai' as Unclear and asks for exact budget", () => {
    const text = "Budget 20000 ke aas paas hai.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "budget",
        statement: "Budget is around 20000.",
        quote: "Budget 20000 ke aas paas hai.",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const budget = points.find((p) => p.topic === "budget");
    expect(budget?.label).toBe("unclear");
    expect(budget?.question).toBe("What budget have you set for this project?");
  });

  it("Final polish #3: 'maybe' and 'or maybe' give one reason, not two", () => {
    const text = "Launch by 15 January, or maybe 28 January.";
    const suggested: AISuggestedPoint[] = [
      {
        topic: "deadline",
        statement: "Launch by 15 January or maybe 28 January",
        quote: "or maybe 28 January.",
      },
    ];

    const points = runQuoteCheck(text, suggested);
    const pt = points.find((p) => p.topic === "deadline");
    expect(pt?.label).toBe("unclear");
    expect(pt?.reasons).toHaveLength(1);
  });
});
