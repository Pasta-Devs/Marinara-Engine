// "Report a problem": where its entry shows, what goes to the receiver and what a failure leaves. The tests put an address
// that can never exist in place of the real one and answer it here: whatever reaches the real one is posted to the team's
// channel.
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { APP_VERSION, prepareApp } from "./ui-state-fixture.ts";

const RECEIVER = "https://reports.invalid";
type Where = "phone app" | "Engine on this phone" | "old Android app" | "browser";
type Answer = { status: number; json?: unknown; body?: string } | "none";

const form = (page: Page) => page.getByRole("dialog", { name: "Report a problem", exact: true });
const entry = (within: Page | Locator) => within.getByRole("button", { name: "Report a problem", exact: true });
/** Settings, which a tablet shows beside Home. */
const settings = (page: Page) => page.locator(".mari-settings-panel-chrome");
const press = (within: Locator, name: string) => within.getByRole("button", { name, exact: true }).click();

/** Opens the app as `where` shows it. Returns what the receiver got, answered with `answers` in turn. */
async function openApp(page: Page, where: Where, { receiver = RECEIVER, answers = [] as Answer[], chatId = "" } = {}) {
  const android = "Mozilla/5.0 (Linux; Android 17; Phone; wv)";
  const agents: Record<Where, string> = {
    "phone app": `${android} MarinaraEngineApp`,
    "Engine on this phone": android,
    "old Android app": `${android} MarinaraEngine/Android`,
    browser:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  };
  await page.addInitScript((userAgent) => {
    Object.defineProperty(navigator, "userAgent", { get: () => userAgent });
  }, agents[where]);
  if (where === "Engine on this phone") {
    // The mark that the app puts in its own copy of the client (mobile/phone-client.mjs).
    await page.route(/:\d+\/$/u, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace("<head>", '<head><meta name="marinara-core" content="phone" />');
      await route.fulfill({ response, body });
    });
  }
  await page.route("**/src/lib/problem-report.ts*", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const address = /const REPORT_RECEIVER = "[^"]*";/u;
    expect(source).toMatch(address);
    await route.fulfill({
      response,
      body: source.replace(address, `const REPORT_RECEIVER = ${JSON.stringify(receiver)};`),
    });
  });
  // Should the real address stay in the page, its requests still end here.
  await page.route(
    ({ pathname }) => pathname === "/report",
    (route) => route.abort(),
  );
  const received: { body: unknown; headers: Record<string, string> }[] = [];
  await page.route(`${RECEIVER}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type" },
      });
    }
    expect(`${request.method()} ${request.url()}`).toBe(`POST ${RECEIVER}/report`);
    received.push({ body: request.postDataJSON(), headers: await request.allHeaders() });
    const answer = answers.shift() ?? "none";
    if (answer === "none") return route.abort("connectionfailed");
    await route.fulfill({ ...answer, headers: { "Access-Control-Allow-Origin": "*" } });
  });
  await prepareApp(page, { chatId: chatId || null });
  await page.goto("/");
  return received;
}

/** To Settings as from anywhere: over More on a phone. */
async function openSettings(page: Page) {
  const more = page.getByRole("button", { name: "More", exact: true });
  await expect(page.getByRole("navigation", { name: "Panel navigation" })).toBeVisible();
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  } else {
    await page
      .getByRole("button", { name: /^Settings/u })
      .first()
      .click();
  }
  await expect(page.getByRole("searchbox", { name: "Search all settings" })).toBeVisible();
}

const rows = async (dialog: Locator) => {
  const names = await dialog.locator("dt").allTextContents();
  const values = await dialog.locator("dd").allTextContents();
  return Object.fromEntries(names.map((name, index) => [name, values[index]]));
};

for (const { where, receiver, shows } of [
  { where: "phone app", receiver: RECEIVER, shows: true },
  { where: "Engine on this phone", receiver: RECEIVER, shows: true },
  { where: "old Android app", receiver: RECEIVER, shows: true },
  { where: "browser", receiver: RECEIVER, shows: true },
  { where: "phone app", receiver: "", shows: false },
  { where: "browser", receiver: "", shows: false },
] as { where: Where; receiver: string; shows: boolean }[]) {
  test(`${where}, ${receiver ? "with" : "without"} a receiver: ${shows ? "the entry is on Home and in Settings" : "no entry"}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name === "mobile-webkit" && !shows, "One engine shows where the entry is not.");
    await openApp(page, where, { receiver });
    const bookmarks = page.getByRole("button", { name: "Open bookmarks", exact: true });
    await expect(page.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
    if (await bookmarks.isVisible()) await bookmarks.click();
    await expect(page.getByRole("button", { name: "FAQ", exact: true })).toBeVisible();
    await expect(entry(page)).toHaveCount(shows ? 1 : 0);
    if (shows) {
      await entry(page).click();
      await expect(form(page)).toBeVisible();
      await press(form(page), "Cancel");
      await expect(form(page)).toHaveCount(0);
    }
    await page.keyboard.press("Escape");
    await openSettings(page);
    await expect(entry(settings(page))).toHaveCount(shows ? 1 : 0);
  });
}

test("a report about an AI reply: seen whole before it goes, and nothing else goes", async ({ page, request }) => {
  const made: string[] = [];
  try {
    const connection = await request.post("/api/connections", {
      data: {
        name: "My secret account",
        provider: "custom",
        baseUrl: "http://192.0.2.7:5000/v1",
        apiKey: "sk-secret",
        model: "models/anna/story-7b.gguf",
      },
    });
    expect(connection.ok()).toBeTruthy();
    const { id: connectionId } = (await connection.json()) as { id: string };
    made.push(`/api/connections/${connectionId}`);
    const chat = await request.post("/api/chats", {
      data: { name: "My secret chat", mode: "conversation", characterIds: [], connectionId },
    });
    expect(chat.ok()).toBeTruthy();
    const { id: chatId } = (await chat.json()) as { id: string };
    made.push(`/api/chats/${chatId}`);

    const received = await openApp(page, "phone app", { chatId, answers: [{ status: 200, json: { ok: true } }] });
    await openSettings(page);
    await entry(settings(page)).click();
    const dialog = form(page);

    // Nothing written yet: the form says what is missing and stays.
    await press(dialog, "Check before sending");
    await expect(dialog.getByLabel("What happened")).toBeFocused();
    await expect(dialog.getByLabel("What happened")).toHaveAccessibleDescription(/Write what happened first\./u);
    await expect(dialog.getByText("Write what happened first.")).toBeInViewport({ ratio: 1 });

    await dialog.getByRole("radio", { name: "Offensive AI reply" }).check();
    await dialog.getByLabel("What happened").fill("  It insulted me.\nTwice. ");
    await dialog.getByLabel("The AI's reply").fill("😀".repeat(3001));
    await press(dialog, "Check before sending");
    await expect(dialog.getByLabel("The AI's reply")).toBeFocused();
    await expect(dialog.getByText("1 character too many.")).toBeInViewport({ ratio: 1 });
    await dialog.getByLabel("The AI's reply").fill("😀".repeat(3000));
    await press(dialog, "Check before sending");
    const all = {
      "Kind of problem": "Offensive AI reply",
      "What happened": "It insulted me.\nTwice.",
      "The AI's reply": "😀".repeat(3000),
      "AI service": "OpenAI-compatible",
      "AI model": "story-7b.gguf",
      "Marinara version": APP_VERSION,
      "Phone system": "Android 17",
      "Report format": "1",
    };
    await expect(dialog.getByRole("heading", { name: "This is what will be sent" })).toBeInViewport();
    expect(await rows(dialog)).toEqual(all);
    expect(received).toEqual([]);

    // Back, and everything but the text goes.
    await press(dialog, "Go back");
    for (const name of ["The AI's reply", "AI service", "AI model", "Marinara version", "Phone system"]) {
      await dialog.getByLabel(name).fill("");
    }
    await press(dialog, "Check before sending");
    expect(await rows(dialog)).toEqual({
      "Kind of problem": "Offensive AI reply",
      "What happened": "It insulted me.\nTwice.",
      "Marinara version": "Left empty",
      "Phone system": "Left empty",
      "Report format": "1",
    });
    await press(dialog, "Send");
    await expect(page.getByText("Thank you. Your report was sent.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(received.map(({ body }) => body)).toEqual([
      { v: 1, kind: "ai-reply", text: "It insulted me.\nTwice.", app: "", system: "" },
    ]);
    const { headers } = received[0]!;
    expect(headers["content-type"]).toBe("application/json");
    expect(headers.cookie).toBeUndefined();
    expect(headers.referer).toBeUndefined();

    // A form opened again starts empty. A chat with no model of its own runs on Main, and the form names that one.
    expect((await request.patch(`/api/chats/${chatId}`, { data: { connectionId: null } })).ok()).toBeTruthy();
    expect((await request.patch(`/api/connections/${connectionId}`, { data: { isDefault: true } })).ok()).toBeTruthy();
    await page.reload();
    await openSettings(page);
    await entry(settings(page)).click();
    await expect(dialog.getByLabel("What happened")).toHaveValue("");
    await dialog.getByRole("radio", { name: "Offensive AI reply" }).check();
    await expect(dialog.getByLabel("AI model")).toHaveValue("story-7b.gguf");
  } finally {
    for (const path of made.reverse()) await request.delete(path);
  }
});

test("a report that does not arrive stays, with what went wrong, until it does", async ({ page }) => {
  const answers: Answer[] = [
    { status: 429, json: { ok: false, error: "busy" } },
    { status: 400, json: { ok: false, error: "invalid" } },
    { status: 502, json: { ok: false, error: "unavailable" } },
    // Something in between that answers everything, such as a hotel's sign-in page.
    { status: 200, body: "<p>Welcome</p>" },
    "none",
    "none",
    { status: 200, json: { ok: true } },
  ];
  const received = await openApp(page, "phone app", { answers });
  await openSettings(page);
  await entry(settings(page)).click();
  const dialog = form(page);
  await dialog.getByLabel("What happened").fill("The app closed.");
  await press(dialog, "Check before sending");
  await press(dialog, "Send");
  const alert = dialog.getByRole("alert");
  for (const words of ["Too many reports", "wasn't accepted", "couldn't be delivered", "couldn't be delivered"]) {
    await expect(alert).toContainText(words);
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(alert).toContainText("Everything you wrote is still here.");
    await press(dialog, "Try again");
  }
  await expect(alert).toContainText("No answer came");
  await page.evaluate(() => Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }));
  await press(dialog, "Try again");
  await expect(alert).toContainText("You're offline");

  // Closing it asks first, and what was written is still in the fields.
  await press(dialog, "Close Report a problem");
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await press(dialog, "Go back");
  await expect(dialog.getByLabel("What happened")).toHaveValue("The app closed.");
  await press(dialog, "Check before sending");
  await expect(alert).toHaveCount(0);
  await press(dialog, "Send");
  await expect(page.getByText("Thank you. Your report was sent.")).toBeVisible();
  const report = { v: 1, kind: "bug", text: "The app closed.", app: APP_VERSION, system: "Android 17" };
  expect(received.map(({ body }) => body)).toEqual(Array.from({ length: 7 }, () => report));
});

test("a report from a computer's browser names the system, the browser and how Marinara is installed", async ({
  page,
}) => {
  const asked: Route[] = [];
  await page.route("**/api/updates/channel", (route) => void asked.push(route));
  const answerChannel = async () => {
    for (const route of asked.splice(0)) {
      await route.fulfill({ json: { channel: "stable", channels: [], installType: "docker" } });
    }
  };
  const received = await openApp(page, "browser", { answers: [{ status: 200, json: { ok: true } }] });
  const dialog = form(page);
  const system = dialog.getByLabel("System and browser");

  // The form doesn't wait for the server, whose answer fills in the field when it comes.
  await openSettings(page);
  await entry(settings(page)).click();
  await expect(system).toHaveValue("Windows, Chrome 143");
  await expect(system).toHaveAccessibleDescription("Add the version if you know it.");
  await answerChannel();
  await expect(system).toHaveValue("Windows, Chrome 143, Docker");

  // But not over what the person has written there.
  await page.reload();
  await openSettings(page);
  await entry(settings(page)).click();
  await system.fill("Windows 11, Chrome 143");
  expect(asked).toHaveLength(1);
  await answerChannel();
  await dialog.getByLabel("What happened").fill("The page stays empty.");
  await press(dialog, "Check before sending");
  expect(await rows(dialog)).toEqual({
    "Kind of problem": "Something doesn't work",
    "What happened": "The page stays empty.",
    "Marinara version": APP_VERSION,
    "System and browser": "Windows 11, Chrome 143",
    "Report format": "1",
  });
  await expect(dialog.getByText("your internet address and the address you open Marinara at")).toBeVisible();
  await press(dialog, "Send");
  await expect(page.getByText("Thank you. Your report was sent.")).toBeVisible();
  expect(received.map(({ body }) => body)).toEqual([
    { v: 1, kind: "bug", text: "The page stays empty.", app: APP_VERSION, system: "Windows 11, Chrome 143" },
  ]);
});
