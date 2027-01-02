import { expect, test, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { ONE_THEME, isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { chooseFiles } from "./file-chooser.js";
import { settled } from "./settle.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

// A 120 x 80 picture, pink on the left and blue on the right.
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAHgAAABQCAIAAABd+SbeAAAAo0lEQVR42u3QMQ0AMAgAMCTux8o8zOY0cGEDkiZV0PjnrZO31gnRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi1atGjRokWLFi16jgbyWWXuuYU0rgAAAABJRU5ErkJggg==",
  "base64",
);
const FILES = [
  { name: "picture.png", mimeType: "image/png", buffer: PICTURE },
  { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Some notes for Mari.") },
];

const SLOW_FILE = { name: "slow.txt", mimeType: "text/plain", buffer: Buffer.from("Slow notes.") };

/** slow.txt is not read until the test releases it, so a test can close and reopen her window while it reads. */
async function holdSlowRead(page: Page) {
  await page.addInitScript(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (this: FileReader, blob: Blob) {
      if (blob instanceof File && blob.name === "slow.txt")
        (window as unknown as { releaseSlowRead: () => void }).releaseSlowRead = () => read.call(this, blob);
      else read.call(this, blob);
    };
  });
}
const releaseSlowRead = (page: Page) =>
  page.evaluate(() => (window as unknown as { releaseSlowRead: () => void }).releaseSlowRead());

/**
 * #10545: Professor Mari's composer keeps what you typed and attached when her window closes, as the chat composers
 * keep each chat's draft (#10513), and her picture chips open the picture viewer.
 */
test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  const existing = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  await Promise.all(
    existing.map((chat) =>
      request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined),
    ),
  );
});

test.afterEach(() => {
  releaseMariThreadLock();
});

async function openApp(page: Page, theme: "dark" | "light" = "dark") {
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
  // Settings another test synced to the shared server would override the theme and the switches seeded here.
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    reduceAmbientEffects: true,
    // The search window's quick answer would ask a model as you type; these tests only use its Ask row.
    omnibarAsideEnabled: false,
    theme,
  });
  await page.goto("/");
}

/**
 * Home's "Ask Professor Mari" button: a door that brings no text, like Ctrl+J, the top-bar button and the pull
 * (they all call `requestProfessorMariOpen()`).
 */
async function openMari(page: Page) {
  const ask = page.getByRole("button", { name: "Ask Professor Mari", exact: true });
  await expect(ask).toBeVisible();
  await ask.click();
}

// Her window: the omnibar dialog (its header holds Close and New chat) and her pane inside it.
const omnibar = (page: Page) => page.locator('[data-component="GlobalOmnibar"]');
const mariPane = (page: Page) => page.locator('[data-component="GlobalOmnibar.Mari"]');
const composer = (page: Page) => mariPane(page).locator("textarea.mari-workspace-composer__input");
const chip = (page: Page, name: string) => mariPane(page).locator(".mari-composer-chip", { hasText: name });
/** Picks files with her plus menu's Attach files or photos. */
async function attachFiles(page: Page, files: Parameters<typeof chooseFiles>[1]) {
  await mariPane(page).getByRole("button", { name: "Attach and more", exact: true }).click();
  await chooseFiles(mariPane(page).getByRole("menuitem", { name: /^Attach files or photos/u }), files);
}

/** A fixture model for her sends, with her chat bound to it. `run` gets the request bodies it receives. */
async function withFixtureProvider(request: APIRequestContext, run: (bodies: string[]) => Promise<void>) {
  const bodies: string[] = [];
  const provider = createServer((incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ id: "fixture" }] }));
      return;
    }
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
    incoming.on("end", () => {
      bodies.push(Buffer.concat(chunks).toString());
      const action = { say: "I can help with your characters.", commands: [], stop: true };
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        [
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(action) }, finish_reason: null }] })}`,
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}`,
          "data: [DONE]",
          "",
        ].join("\n\n"),
      );
    });
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));

  let connectionId = "";
  try {
    const address = provider.address();
    if (!address || typeof address === "string") throw new Error("Missing fixture provider address");
    const connection = await request.post("/api/connections", {
      data: {
        name: `Mari keep fixture ${Date.now().toString(36)}`,
        provider: "custom",
        baseUrl: `http://127.0.0.1:${address.port}/v1`,
        apiKey: "fixture",
        model: "fixture",
        maxContext: 65536,
      },
    });
    expect(connection.ok(), await connection.text()).toBeTruthy();
    connectionId = ((await connection.json()) as { id: string }).id;
    const mariChat = await request.get(`/api/chats/internal/professor-mari?connectionId=${connectionId}`);
    expect(mariChat.ok(), await mariChat.text()).toBeTruthy();

    await run(bodies);
  } finally {
    // Each step on its own, so a failed fetch still removes the connection and stops the fixture model.
    const threads = await request
      .get("/api/chats/internal/professor-mari/chats")
      .then((response) => response.json() as Promise<Array<{ id: string }>>)
      .catch(() => [] as Array<{ id: string }>);
    for (const thread of threads)
      await request.delete(`/api/chats/internal/professor-mari/chats/${thread.id}`).catch(() => undefined);
    if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
}

test("Retry keeps the original Mari when a refused message returns to the composer", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date(2026, 9, 31, 12) });
  await withFixtureProvider(request, async () => {
    const sent: { mariPresetId: string; message: string }[] = [];
    await page.route("**/api/professor-mari/workspace/prompt", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({ status: 403, json: { error: "Refused before saving" } });
    });
    await openApp(page);
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setMariAppearancePack("office");
    });
    await openMari(page);
    const input = composer(page);
    const send = mariPane(page).getByRole("button", { name: "Send to Professor Mari" });
    await input.fill("Original");
    await send.click();
    await expect.poll(() => sent.length).toBe(1);
    await expect(input).toHaveValue("Original");
    // A fresh request must use the event choice even though the usual preset remains Office.
    const usual = await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      const ui = useUIStore.getState();
      ui.markSeasonalGreetingShown("halloween", 2026);
      ui.setSeasonalThemesDisabled(false);
      ui.setMariAppearancePack("safari");
      return useUIStore.getState().mariAppearancePackId;
    });
    expect(usual).toBe("office");
    await input.fill("Edited");
    await mariPane(page).getByRole("button", { name: "Retry", exact: true }).click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(input).toHaveValue("Edited");
    await input.fill("Fresh");
    await send.click();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent.map(({ mariPresetId, message }) => [mariPresetId, message])).toEqual([
      ["office", "Original"],
      ["office", "Edited"],
      ["safari", "Fresh"],
    ]);
    await expect(input).toHaveValue("Fresh");
  });
});

test("Retry follows the queue or the saved turn when regeneration advances", async ({ page, request }) => {
  test.setTimeout(90_000);
  await withFixtureProvider(request, async () => {
    await openApp(page);
    await openMari(page);
    const pane = mariPane(page);
    await composer(page).fill("Describe the character picker");
    await pane.getByRole("button", { name: "Send to Professor Mari" }).click();
    const regenerate = pane.getByRole("button", { name: "Regenerate", exact: true }).last();
    await expect(regenerate).toBeVisible();
    const text = "Next question";
    const queue = { type: "queue_next", data: { id: "queued", text } };
    // These turns are missing from the fixture transcript, just like an unsuccessful checkpoint reload.
    for (const event of [
      queue,
      { type: "queue_next", data: { ...queue.data, userMessageId: "saved" } },
      { type: "checkpoint", data: { ids: ["queued"], text, userMessageId: "saved" } },
    ]) {
      const path = "**/api/professor-mari/workspace/prompt";
      await page.route(
        path,
        (route) =>
          route.fulfill({
            contentType: "text/event-stream",
            body: [event, { type: "error", data: "Connection interrupted" }]
              .map((item) => "data: " + JSON.stringify(item) + "\n\n")
              .join(""),
          }),
        { times: 1 },
      );
      await regenerate.click();
      await waitForPickerWindow(page.getByRole("dialog", { name: "Regenerate response", exact: true }));
      await page.getByRole("button", { name: "Regenerate", exact: true }).last().click();
      const retry = pane.getByRole("button", { name: "Retry", exact: true });
      await expect(retry).toBeVisible();
      await page.route(path, (route) => route.fulfill({ status: 403, json: { error: "Retry captured" } }), {
        times: 1,
      });
      const sent = page.waitForRequest(path);
      await retry.click();
      const payload = (await sent).postDataJSON();
      expect(payload.message).toBe(text);
      expect(payload.replacement).toBeUndefined();
      expect(payload.pendingMessageId).toBe(event === queue ? "queued" : undefined);
      expect(payload.existingUserMessageId).toBe(event === queue ? undefined : "saved");
      await pane.getByRole("button", { name: "Dismiss", exact: true }).click();
      await expect(regenerate).toBeVisible();
    }
  });
});

async function closeMari(page: Page) {
  await omnibar(page).getByRole("button", { name: "Close", exact: true }).click();
  // Her window unmounts with the dialog, so nothing she holds in component state survives this.
  await expect(omnibar(page)).toHaveCount(0);
  await expect(mariPane(page)).toHaveCount(0);
}

test("her typed text and files come back after her window closes", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await openApp(page);
  await openMari(page);
  await expect(composer(page)).toBeVisible();
  await composer(page).fill("Keep this question for later");
  await attachFiles(page, FILES);
  await expect(chip(page, "picture.png")).toBeVisible();
  await expect(chip(page, "notes.txt")).toBeVisible();

  await closeMari(page);
  await openMari(page);
  await expect(composer(page)).toHaveValue("Keep this question for later");
  await expect(chip(page, "picture.png")).toBeVisible();
  await expect(chip(page, "notes.txt")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("kept-after-reopen.png") });
});

for (const theme of ONE_THEME)
  test(`her picture chip opens the viewer, and Escape closes only the viewer (${theme})`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    await openApp(page, theme);
    await openMari(page);
    await expect(composer(page)).toBeVisible();
    await composer(page).fill("Look at this one");
    await attachFiles(page, FILES);
    await expect(chip(page, "picture.png").locator("img")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("chips.png") });

    // A text file has no picture to show.
    await expect(mariPane(page).getByRole("button", { name: "View notes.txt" })).toHaveCount(0);
    await mariPane(page).getByRole("button", { name: "View picture.png" }).click();
    const closeImage = page.getByRole("button", { name: "Close image" });
    await expect(closeImage).toBeVisible();
    // The viewer fades in; the shot waits for it.
    await settled(closeImage);
    await page.screenshot({ path: testInfo.outputPath("viewer.png") });

    await page.keyboard.press("Escape");
    await expect(closeImage).toBeHidden();
    await expect(composer(page)).toBeVisible();
    await expect(composer(page)).toHaveValue("Look at this one");
    await expect(chip(page, "picture.png")).toBeVisible();

    if (testInfo.project.name.includes("mobile")) {
      // On a phone the remove X's wider tap area stops before the name, so a tap at the end of the name still opens
      // the picture (Playwright refuses the click if the X would take it).
      const view = mariPane(page).getByRole("button", { name: "View picture.png" });
      const box = await view.boundingBox();
      expect(box).not.toBeNull();
      await view.click({ position: { x: box!.width - 2, y: box!.height / 2 } });
      await expect(closeImage).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(closeImage).toBeHidden();
    }

    // Remove takes the chip away without opening the viewer.
    await mariPane(page).getByRole("button", { name: "Remove picture.png" }).click();
    await expect(chip(page, "picture.png")).toHaveCount(0);
    await expect(closeImage).toHaveCount(0);
    await expect(chip(page, "notes.txt")).toBeVisible();
  });

test("a file still reading when her window closes shows, and holds Send, when she opens again", async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The reading state is the same on phones.");
  test.setTimeout(60_000);
  await holdSlowRead(page);
  await openApp(page);
  await openMari(page);
  await expect(composer(page)).toBeVisible();
  await composer(page).fill("Read this when it is ready");
  await attachFiles(page, SLOW_FILE);
  const reading = chip(page, "Reading file");
  await expect(reading).toBeVisible();

  await closeMari(page);
  await openMari(page);
  const send = mariPane(page).getByRole("button", { name: "Send to Professor Mari" });
  await expect(reading).toBeVisible();
  await expect(send).toBeDisabled();
  await releaseSlowRead(page);
  await expect(chip(page, "slow.txt")).toBeVisible();
  await expect(reading).toHaveCount(0);
  await expect(send).toBeEnabled();
});

test("a new chat starts with an empty composer", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The new-chat rule is the same on phones.");
  test.setTimeout(60_000);
  await openApp(page);
  await openMari(page);
  await expect(composer(page)).toBeVisible();
  await composer(page).fill("Start over without this");
  await attachFiles(page, FILES);
  await expect(chip(page, "notes.txt")).toBeVisible();

  await omnibar(page).getByRole("button", { name: "New chat", exact: true }).click();
  await expect(composer(page)).toHaveValue("");
  await expect(mariPane(page).locator(".mari-composer-chip")).toHaveCount(0);
});

test("a door that sends at once leaves her kept files in the composer", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The door is the same on phones.");
  test.setTimeout(90_000);

  await withFixtureProvider(request, async (bodies) => {
    await holdSlowRead(page);
    await openApp(page);
    await openMari(page);
    await expect(composer(page)).toBeVisible();
    await attachFiles(page, FILES[0]!);
    await expect(chip(page, "picture.png")).toBeVisible();
    // A second file is still reading when she closes, and when the door opens her again.
    await attachFiles(page, SLOW_FILE);
    await expect(chip(page, "Reading file")).toBeVisible();
    await closeMari(page);

    // The search window's Ask row with an instruction opens her and sends at once.
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+k");
    await omnibar(page).getByRole("searchbox", { name: "Search Marinara" }).fill("What can you do?");
    await omnibar(page).locator('[data-result-id="ask-professor-mari"]').getByRole("button").first().click();
    // A file still reading holds every send: the door waits for it instead of being dropped.
    await expect(composer(page)).toHaveValue("What can you do?");
    expect(bodies).toHaveLength(0);
    await releaseSlowRead(page);
    await expect.poll(() => bodies.length, { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(mariPane(page).locator('.mari-work-timeline[data-active="true"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    const sent = bodies.join("\n");
    expect(sent).toContain("What can you do?");
    expect(sent).not.toContain("data:image");
    expect(sent).not.toContain("picture.png");
    expect(sent).not.toContain("slow.txt");
    // The files wait for your own next message.
    await expect(chip(page, "picture.png")).toBeVisible();
    await expect(chip(page, "slow.txt")).toBeVisible();
    await expect(composer(page)).toHaveValue("");
  });
});

test("a question waiting for her is not sent once a door changes her box", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The doors are the same on phones.");
  test.setTimeout(90_000);
  await withFixtureProvider(request, async (bodies) => {
    await holdSlowRead(page);
    await openApp(page);
    await openMari(page);
    await expect(composer(page)).toBeVisible();
    await attachFiles(page, SLOW_FILE);
    await expect(chip(page, "Reading file")).toBeVisible();
    await closeMari(page);

    // The Ask row's question waits for the file still reading.
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+k");
    const search = omnibar(page).getByRole("searchbox", { name: "Search Marinara" });
    await search.fill("What can you do?");
    await omnibar(page).locator('[data-result-id="ask-professor-mari"]').getByRole("button").first().click();
    await expect(composer(page)).toHaveValue("What can you do?");

    // Meanwhile, back to Search, and Ctrl+J with another question: that one only goes into her box.
    await page.keyboard.press("Control+k");
    await expect(search).toBeVisible();
    await search.fill("How do I import a character?");
    await page.keyboard.press("Control+j");
    await expect(composer(page)).toHaveValue("How do I import a character?");

    await releaseSlowRead(page);
    await expect(chip(page, "slow.txt")).toBeVisible();
    // A fixed wait: nothing may be sent in this time.
    await page.waitForTimeout(1_500);
    // A send would have emptied her box before the model sees it.
    await expect(composer(page)).toHaveValue("How do I import a character?");
    expect(bodies).toHaveLength(0);
  });
});

test("the Ask row sends its question over what her open box held", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The door is the same on phones.");
  test.setTimeout(90_000);
  await withFixtureProvider(request, async (bodies) => {
    await openApp(page);
    await openMari(page);
    await expect(composer(page)).toBeVisible();
    await composer(page).fill("blbubbllblbl");
    // Ctrl+K from inside her goes back to Search; her window stays open behind it, holding that text.
    await page.keyboard.press("Control+k");
    const search = omnibar(page).getByRole("searchbox", { name: "Search Marinara" });
    await expect(search).toBeVisible();
    await search.fill("What can you do?");
    await omnibar(page).locator('[data-result-id="ask-professor-mari"]').getByRole("button").first().click();
    await expect.poll(() => bodies.length, { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(mariPane(page).locator('.mari-work-timeline[data-active="true"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    const sent = bodies.join("\n");
    expect(sent).toContain("What can you do?");
    // The Ask row's question takes the place of what you typed.
    expect(sent).not.toContain("blbubbllblbl");
    await expect(composer(page)).toHaveValue("");
  });
});

// #12035: her window opens on the thread it showed last and reloads it beside that. The reload's answer was made
// before the question existed, so it used to take the question off the screen while she worked on it.
test("a question sent while her chat reloads stays on screen, once", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The reload is the same on phones.");
  test.setTimeout(90_000);
  await withFixtureProvider(request, async () => {
    await openApp(page);
    await openMari(page);
    const pane = mariPane(page);
    const asked = (text: string) => pane.locator(".mari-transcript-stack").getByText(text, { exact: true });
    const send = pane.getByRole("button", { name: "Send to Professor Mari" });
    const replies = pane.getByText(/I can help with your characters/u);
    await composer(page).fill("First question");
    await send.click();
    await expect(replies).toHaveCount(1);
    await expect(pane.getByRole("button", { name: "Regenerate", exact: true })).toBeVisible();
    await closeMari(page);

    // A row the reopened window doesn't have yet, so the test sees when the reload's answer is on screen.
    const { id: chatId } = (await (await request.get("/api/chats/internal/professor-mari")).json()) as { id: string };
    const added = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "user", content: "Asked on another device.", characterId: null },
    });
    expect(added.ok(), await added.text()).toBeTruthy();
    let answerReload = () => {};
    const reloadHeld = new Promise<void>((resolve) => (answerReload = resolve));
    let askMari = () => {};
    const askHeld = new Promise<void>((resolve) => (askMari = resolve));
    let reloadAnswers = 0;
    await page.route(
      `**/api/chats/${chatId}/messages?limit=80`,
      async (route) => {
        const response = await route.fetch();
        reloadAnswers += 1;
        await reloadHeld;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    // She gets the question only after the reload's answer, so nothing else can bring it back.
    await page.route(
      "**/api/professor-mari/workspace/prompt",
      async (route) => {
        await askHeld;
        await route.continue();
      },
      { times: 1 },
    );

    await openMari(page);
    await expect.poll(() => reloadAnswers).toBe(1);
    await composer(page).fill("Second question");
    await send.click();
    await expect(asked("Second question")).toBeVisible();
    answerReload();
    await expect(asked("Asked on another device.")).toBeVisible();
    await expect(asked("Second question")).toHaveCount(1);
    await expect(asked("Second question")).toBeInViewport();
    expect(
      (await pane.locator(".mari-transcript-stack").innerText())
        .split("\n")
        .filter((line) => /^(First|Second) question$|^Asked/u.test(line)),
    ).toEqual(["First question", "Asked on another device.", "Second question"]);

    // The saved copy takes its place when she is done.
    askMari();
    await expect(replies).toHaveCount(2);
    await expect(pane.getByRole("button", { name: "Regenerate", exact: true })).toBeVisible();
    await expect(asked("Second question")).toHaveCount(1);
  });
});

// #12043: opened from a screen with its own conversation, her window first asks the server which one that is. A
// question sent during that used to go to the conversation that was open before.
test("a question sent while her window picks its conversation goes to the one it picks", async ({
  page,
  request,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The choice is the same on phones.");
  test.setTimeout(90_000);
  await withFixtureProvider(request, async () => {
    const threads = "/api/chats/internal/professor-mari";
    const idOf = async (response: Promise<APIResponse>) => ((await (await response).json()) as { id: string }).id;
    const add = (chatId: string, content: string) =>
      request.post(`/api/chats/${chatId}/messages`, { data: { role: "user", content, characterId: null } });
    const rows = async (chatId: string) =>
      ((await (await request.get(`/api/chats/${chatId}/messages`)).json()) as { role: string; content: string }[])
        .filter((message) => message.role === "user")
        .map((message) => message.content);
    const before = await idOf(request.get(threads));
    // A row, or the restart below would take this empty conversation for the new one.
    await add(before, "Asked in the conversation before");
    const chatId = await idOf(request.post("/api/chats", { data: { name: "Screen", mode: "conversation" } }));
    const own = await idOf(request.post(`${threads}/restart?contextKey=chat:${chatId}&contextLabel=Screen`));
    await add(own, "Asked about this screen");
    await request.post(`${threads}/chats/${before}/activate`);

    await openApp(page);
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(id);
    }, chatId);
    await expect(page.getByPlaceholder("Message...")).toBeVisible();
    let answerList = () => {};
    const listHeld = new Promise<void>((resolve) => (answerList = resolve));
    await page.route(`**${threads}/chats`, async (route) => {
      await listHeld;
      await route.continue();
    });
    const sentTo: string[] = [];
    page.on("request", (sent) => {
      if (sent.url().endsWith("/api/professor-mari/workspace/prompt")) sentTo.push(sent.postDataJSON().chatId);
    });

    // Out of the chat's own message box, which keeps the shortcut to itself.
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+j");
    await composer(page).fill("Early question");
    await composer(page).press("Control+Enter");
    await expect(composer(page)).toHaveValue("");
    // What you type while it waits stays yours: a second Enter sends it nowhere else.
    await composer(page).fill("Next question");
    await composer(page).press("Control+Enter");
    await expect(composer(page)).toHaveValue("Next question");
    expect(sentTo).toEqual([]);

    answerList();
    const pane = mariPane(page);
    const asked = (text: string) => pane.locator(".mari-transcript-stack").getByText(text, { exact: true });
    await expect(asked("Early question")).toBeInViewport();
    await expect(pane.getByText(/I can help with your characters/u)).toHaveCount(1);
    await expect(asked("Early question")).toHaveCount(1);
    await expect(asked("Asked about this screen")).toHaveCount(1);
    await expect(asked("Asked in the conversation before")).toHaveCount(0);
    expect(sentTo).toEqual([own]);
    expect(await rows(own)).toEqual(["Asked about this screen", "Early question"]);
    expect(await rows(before)).toEqual(["Asked in the conversation before"]);
    await request.delete(`/api/chats/${chatId}?force=true`);
  });
});

// #12058: with no model for her in Settings, only her conversation knows which one she uses. The first question from
// the search window opens her window and is sent at once, before that answer: it used to open the model menu instead.
test("the first question from Search waits for the model picked in her window", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "The door is the same on phones.");
  test.setTimeout(90_000);
  await withFixtureProvider(request, async () => {
    let answerChat = () => {};
    const chatHeld = new Promise<void>((resolve) => (answerChat = resolve));
    await page.route(
      (url) => url.pathname === "/api/chats/internal/professor-mari",
      async (route) => {
        await chatHeld;
        await route.continue();
      },
    );
    const sent: string[] = [];
    page.on("request", (outgoing) => {
      if (outgoing.url().endsWith("/api/professor-mari/workspace/prompt")) sent.push(outgoing.postDataJSON().message);
    });
    await openApp(page);
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+k");
    await omnibar(page).getByRole("searchbox", { name: "Search Marinara" }).fill("What can you do?");
    await omnibar(page).locator('[data-result-id="ask-professor-mari"]').getByRole("button").first().click();
    await expect(omnibar(page).getByText("Working on it")).toBeVisible();
    await expect(composer(page)).toHaveValue("");
    expect(sent).toEqual([]);

    answerChat();
    const pane = mariPane(page);
    await expect(pane.getByText(/I can help with your characters/u)).toHaveCount(1);
    await expect(pane.locator(".mari-user-request")).toHaveCount(1);
    await expect(composer(page)).toHaveValue("");
    await expect(pane.locator(".mari-workspace-composer__connection")).toHaveAttribute("aria-expanded", "false");
    expect(sent).toEqual(["What can you do?"]);
  });
});
