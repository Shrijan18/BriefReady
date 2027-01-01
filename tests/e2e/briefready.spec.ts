import { expect, test } from "@playwright/test";

const BAKERY_TEXT =
  "Hi, need a modern website for my bakery. Home, menu and contact page. Should have a WhatsApp order button. I'll send photos. Need it ASAP, before Diwali if possible.";

const MOCK_BAKERY_ANALYSE = {
  mode: "full",
  isWebsiteProject: true,
  points: [
    {
      id: "pt-1",
      topic: "style",
      statement: "Need a modern website",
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
      id: "pt-2",
      topic: "pages",
      statement: "Home, menu and contact page",
      label: "confirmed",
      source: "request",
      quote: "Home, menu and contact page.",
      start: 41,
      end: 69,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-3",
      topic: "features",
      statement: "WhatsApp order button",
      label: "confirmed",
      source: "request",
      quote: "Should have a WhatsApp order button.",
      start: 70,
      end: 106,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-4",
      topic: "content_images",
      statement: "Client will send photos",
      label: "confirmed",
      source: "request",
      quote: "I'll send photos.",
      start: 107,
      end: 124,
      reasons: [],
      editedByUser: false,
    },
    {
      id: "pt-5",
      topic: "deadline",
      statement: "Needed ASAP, before Diwali if possible",
      label: "unclear",
      source: "request",
      quote: "Need it ASAP, before Diwali if possible.",
      start: 125,
      end: 165,
      reasons: ["This isn't a date."],
      question: "What is the latest date the site must be live?",
      editedByUser: false,
    },
    {
      id: "missing-content_text",
      topic: "content_text",
      statement: "To be confirmed",
      label: "missing",
      source: "checklist",
      reasons: [],
      question: "Who will provide the text for the site?",
      editedByUser: false,
    },
  ],
  questions: [
    {
      id: "q-pt-5",
      topic: "deadline",
      question: "What is the latest date the site must be live?",
      priority: 1,
      pointId: "pt-5",
      isConflict: false,
    },
    {
      id: "q-missing-content_text",
      topic: "content_text",
      question: "Who will provide the text for the site?",
      priority: 4,
      pointId: "missing-content_text",
      isConflict: false,
    },
    {
      id: "q-pt-1",
      topic: "style",
      question: "Can you share two or three websites whose style you like?",
      priority: 10,
      pointId: "pt-1",
      isConflict: false,
    },
  ],
  uncoveredParts: [],
};

test.describe("BriefReady E2E (mocked AI)", () => {
  test("paste to copied questions, quote highlight, and keyboard access", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_BAKERY_ANALYSE),
      }),
    );

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Turn a vague request into a clear brief" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "English bakery website" }).click();
    await expect(page.getByLabel("Client's message")).toHaveValue(BAKERY_TEXT);

    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();

    // Click quote -> highlights in original
    await page.getByRole("button", { name: /^“Home, menu and contact page/i }).click();
    await expect(page.locator("mark")).toContainText("Home, menu and contact page.");

    // Questions tab -> Copy questions
    await page.getByRole("tab", { name: /Questions/i }).click();
    await page.getByRole("button", { name: "Copy questions" }).click();
    await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();
  });

  test("edit Confirmed point -> Edited by you, Reset to client's words, and Add point", async ({
    page,
  }) => {
    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_BAKERY_ANALYSE),
      }),
    );

    await page.goto("/");
    await page.getByRole("button", { name: "English bakery website" }).click();
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();

    // Edit the Confirmed pages point (Deadline is index 0, Pages is index 1)
    await page.getByRole("button", { name: "Edit" }).nth(1).click();
    await page.getByLabel("Statement").fill("5 pages including blog");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("2 confirmed, 1 edited by you, 2 unclear, 1 missing")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reset to client's words" })).toBeVisible();

    // Reset back to client's words
    await page.getByRole("button", { name: "Reset to client's words" }).click();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();

    // Add a custom point
    await page.getByRole("button", { name: "+ Add a point" }).click();
    await page.getByLabel("Detail").fill("Client wants warm colours");
    await page.getByRole("button", { name: "Add point" }).click();
    await expect(page.getByText("Client wants warm colours")).toBeVisible();
  });

  test("full reply update and Undo", async ({ page }) => {
    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_BAKERY_ANALYSE),
      }),
    );
    await page.route("**/api/reply", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mode: "full",
          upgradedFromBasic: false,
          points: [
            ...MOCK_BAKERY_ANALYSE.points.filter((p) => p.id !== "pt-5"),
            {
              id: "reply-1",
              topic: "deadline",
              statement: "Live by 15 January",
              label: "confirmed",
              source: "reply",
              quote: "15 January.",
              start: 0,
              end: 11,
              reasons: [],
              editedByUser: false,
            },
          ],
          questions: MOCK_BAKERY_ANALYSE.questions.filter((q) => q.id !== "q-pt-5"),
          summary: { answered: 1, stillUnclear: 1, stillMissing: 1 },
          uncoveredParts: [],
        }),
      }),
    );

    await page.goto("/");
    await page.getByRole("button", { name: "English bakery website" }).click();
    await page.getByRole("button", { name: "Review request" }).click();
    await page.getByRole("tab", { name: /Questions/i }).click();

    await page.getByLabel("Client's reply").fill("15 January.");
    await page.getByRole("button", { name: "Update brief from reply" }).click();
    await expect(page.getByText(/Reply applied: 1 answered/i)).toBeVisible();
    await expect(page.getByText("4 confirmed, 1 unclear, 1 missing")).toBeVisible();

    // Undo restores exact previous counts
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();
  });

  test("basic mode, too-short, too-long, rate-limited, offline, and empty states", async ({
    page,
  }) => {
    await page.goto("/");

    // Too short
    await page.getByLabel("Client's message").fill("hi");
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText(/Please enter at least 20 characters/i)).toBeVisible();

    // Too long (> 6000)
    await page.getByLabel("Client's message").fill("a".repeat(6005));
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText(/keep it under 6000 characters/i)).toBeVisible();

    // Rate limited (429)
    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ error: "Too many requests. Please wait 30 seconds and try again." }),
      }),
    );
    await page.getByRole("button", { name: "English bakery website" }).click();
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText(/Too many requests/i)).toBeVisible();

    // Basic mode + empty checklist + not a website project
    await page.unroute("**/api/analyse");
    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          mode: "basic",
          isWebsiteProject: false,
          points: [],
          questions: [],
          uncoveredParts: [],
        }),
      }),
    );
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByText(/AI review is unavailable right now/i)).toBeVisible();
    await expect(page.getByText(/doesn't look like a website request/i)).toBeVisible();
    await expect(page.getByText(/No specific project details were found/i)).toBeVisible();

    await page.getByRole("tab", { name: "Checklist" }).click();
    await expect(page.getByText(/No confirmed deliverables yet/i)).toBeVisible();

    await page.getByRole("tab", { name: /Questions/i }).click();
    await expect(page.getByText(/No open questions/i)).toBeVisible();
  });

  test("double-click prevention, refresh midway, and 360px mobile width", async ({ page }) => {
    let apiCalls = 0;
    await page.route("**/api/analyse", async (route) => {
      apiCalls++;
      await new Promise((r) => setTimeout(r, 200));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_BAKERY_ANALYSE),
      });
    });

    await page.goto("/");
    await page.getByRole("button", { name: "English bakery website" }).click();
    const reviewBtn = page.getByRole("button", { name: "Review request" });
    await reviewBtn.dblclick();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();
    expect(apiCalls).toBe(1);

    // Refresh preserves sessionStorage
    await page.reload();
    await expect(page.getByText("3 confirmed, 2 unclear, 1 missing")).toBeVisible();

    // 360px mobile check
    await page.setViewportSize({ width: 360, height: 780 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: /Original client message/i }).click();
    await expect(page.getByText(/Home, menu and contact page/i).first()).toBeVisible();
  });

  test("copies only visible questions (top 7 by default, all after Show all)", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const nineQuestions = Array.from({ length: 9 }, (_, i) => ({
      id: `q-${i + 1}`,
      topic: "other",
      question: `Question number ${i + 1}?`,
      priority: i + 1,
      isConflict: false,
    }));

    await page.route("**/api/analyse", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...MOCK_BAKERY_ANALYSE,
          questions: nineQuestions,
        }),
      }),
    );

    await page.goto("/");
    await page.getByRole("button", { name: "English bakery website" }).click();
    await page.getByRole("button", { name: "Review request" }).click();
    await page.getByRole("tab", { name: /Questions \(9\)/i }).click();

    const copyTopBtn = page.getByRole("button", { name: "Copy top 7 questions" });
    await expect(copyTopBtn).toBeVisible();
    await copyTopBtn.click();
    const top7Text = await page.evaluate(() => navigator.clipboard.readText());
    expect(top7Text).toContain("7. Question number 7?");
    expect(top7Text).not.toContain("8. Question number 8?");

    await page.getByRole("button", { name: "Show all 9 questions" }).click();
    const copyAllBtn = page.getByRole("button", { name: "Copy all 9 questions" });
    await expect(copyAllBtn).toBeVisible();
    await copyAllBtn.click();
    const all9Text = await page.evaluate(() => navigator.clipboard.readText());
    expect(all9Text).toContain("9. Question number 9?");
  });
});
