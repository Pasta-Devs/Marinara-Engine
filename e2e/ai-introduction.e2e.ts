// The introduction to AI roleplay (#11696): who is asked, the walk to a first chat in the real app, and going on with it
// later. The AI service and the sites with shared cards are stand-ins that the test answers itself.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { crc32 } from "node:zlib";
import { chooseCharacter } from "./character-picker.js";
import { createChat } from "./chat-fixture.js";
import { hideExistingItems } from "./connections-panel.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { APP_VERSION, seedUIState, type UIStateSeed } from "./ui-state-fixture.js";

const TOUR = '[data-component="OnboardingTutorial.Card"]';
const ENTRY = "Introduction to AI roleplay";
const GO_ON = "Go on with the introduction to AI roleplay";

const question = (page: Page) => page.getByRole("dialog", { name: "Are you new to roleplaying with AI?" });
const card = (page: Page) => page.locator('[data-component="AiIntroduction.Card"]');
const press = (page: Page, name: string) => card(page).getByRole("button", { name, exact: true }).click();

/** A browser that has never opened the app, on a server that keeps UI settings for this test alone. */
async function openApp(page: Page, ui: UIStateSeed = {}, saved = "", held?: Promise<void>) {
  // A step of a long walk that cannot be taken fails there, not at the test's own limit.
  page.setDefaultTimeout(30_000);
  const settings = { saved };
  await seedUIState(
    page,
    { hasCompletedOnboarding: false, sidebarOpen: false, rightPanelOpen: false, aiIntroduction: null, ...ui },
    "if-missing",
  );
  // An install that has done the tour has read its release notes too; the end of the tour marks them as read itself.
  if (ui.hasCompletedOnboarding) {
    await page.addInitScript(
      (version) => localStorage.setItem("marinara:whats-new:seen-version", version),
      APP_VERSION,
    );
  }
  await page.route("**/api/app-settings/ui", async (route) => {
    if (route.request().method() === "PUT") {
      settings.saved = (route.request().postDataJSON() as { value: string }).value;
    } else await held;
    return route.fulfill({ json: { value: settings.saved } });
  });
  await page.goto("/");
  return settings;
}

const settingsArrived = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        return useUIStore.getState().settingsSyncReady as boolean;
      }),
    )
    .toBe(true);

const savedIntroduction = (settings: { saved: string }) =>
  settings.saved ? (JSON.parse(settings.saved) as { aiIntroduction?: unknown }).aiIntroduction : undefined;

async function openFromHome(page: Page, name: string | RegExp) {
  if (page.viewportSize()!.width < 768) await page.locator('[data-tour="home-bookmarks"]').click();
  await page.locator('[data-component="HomeBrowserHub"]').getByRole("button", { name }).first().click();
}

const skipTour = (page: Page) => page.locator(TOUR).getByRole("button", { name: "Skip tutorial", exact: true }).click();

async function finishTour(page: Page) {
  const forward = page.locator(TOUR).getByRole("button", { name: /^(Next|Get started)$/ });
  const title = page.locator(`${TOUR} h3`);
  for (let last = false; !last;) {
    const shown = await title.textContent();
    last = (await forward.textContent())?.trim() === "Get started";
    await forward.click();
    if (!last) await expect(title).not.toHaveText(shown!, { timeout: 30_000 });
  }
}

/** The card with this id is up, on the screen, and has not made the page wider than the screen. */
async function onCard(page: Page, id: string) {
  // A panel, an editor or the card browser loads its code the first time, which can take a slow machine a while.
  await expect(card(page)).toHaveAttribute("data-card", id, { timeout: 30_000 });
  await expect(card(page)).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

/** What the introduction rings now, once a ring is there. */
async function ringsControl(page: Page, selector: string) {
  await expect
    .poll(
      () =>
        page.evaluate((target) => {
          const rings = [...document.querySelectorAll('[data-component="AiIntroduction.Spotlight"]')];
          const boxes = [...document.querySelectorAll(target)].map((element) => element.getBoundingClientRect());
          return rings.some((ring) => {
            const around = ring.getBoundingClientRect();
            return boxes.some(
              (box) =>
                box.width > 0 &&
                Math.abs(around.left + around.width / 2 - box.left - box.width / 2) < 12 &&
                around.top <= box.top + 12 &&
                around.bottom >= box.top,
            );
          });
        }, selector),
      { message: `a ring around ${selector}`, timeout: 20_000 },
    )
    .toBe(true);
}

const editorField = (page: Page, field: string) =>
  page.locator(`[data-mari-field="${field}"] textarea`).filter({ visible: true }).first();

async function fillField(page: Page, id: string, field: string, text: string) {
  await onCard(page, id);
  // Not done yet, so there is no way on but Skip this step.
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  const box = editorField(page, field);
  await box.click();
  await box.fill(text);
  await press(page, "Next");
}

const avatar = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlfsAAAAASUVORK5CYII=",
  "base64",
);

/** The avatar with a V2 card in its `chara` text chunk, as Chub serves a download. */
function cardPng(data: Record<string, unknown>) {
  const json = { spec: "chara_card_v2", spec_version: "2.0", data };
  const metadata = Buffer.from(`chara\0${Buffer.from(JSON.stringify(json)).toString("base64")}`);
  const chunk = Buffer.alloc(metadata.length + 12);
  chunk.writeUInt32BE(metadata.length);
  chunk.write("tEXt", 4, "ascii");
  metadata.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return Buffer.concat([avatar.subarray(0, 33), chunk, avatar.subarray(33)]);
}

/** Answers for the sites with shared cards: one card, or no answer at all. */
async function shareCards(page: Page, name: string | null) {
  await page.route("**/api/bot-browser/**", (route) => route.fulfill({ status: 502, json: { error: "offline" } }));
  if (!name) return;
  const node = { fullPath: "fixture/shared", name, tagline: "A card for this test.", topics: [], nTokens: 80 };
  await page.route("**/api/bot-browser/chub/search?*", (route) =>
    route.fulfill({ json: { data: { count: 1, nodes: [node] } } }),
  );
  await page.route("**/api/bot-browser/chub/character/fixture/shared", (route) =>
    route.fulfill({ json: { data: { node: { definition: { personality: "Kind." } } } } }),
  );
  await page.route("**/api/bot-browser/chub/avatar/fixture/shared", (route) =>
    route.fulfill({ contentType: "image/png", body: avatar }),
  );
  await page.route("**/api/bot-browser/chub/download/fixture/shared", (route) =>
    route.fulfill({ contentType: "image/png", body: cardPng({ name, description: "Shared.", first_mes: "Hi." }) }),
  );
}

/** A stand-in AI service that lists two models and answers every message after the first `failures`. */
async function startProvider(failures = 0) {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (part) => (body += part));
    req.on("end", () => {
      const json = (value: unknown) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(value));
      };
      if (req.url === "/v1/models") return json({ data: [{ id: "horde/alpha" }, { id: "horde/beta" }] });
      if (req.url !== "/v1/chat/completions") return void res.writeHead(404).end();
      if (failures > 0) {
        failures -= 1;
        return void res.writeHead(500).end("The volunteers are busy.");
      }
      const content = "Hello yourself!";
      if (!(JSON.parse(body) as { stream?: boolean }).stream) {
        return json({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] });
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      const chunks = [{ delta: { content } }, { delta: {}, finish_reason: "stop" }];
      for (const choice of chunks) res.write(`data: ${JSON.stringify({ choices: [choice] })}\n\n`);
      res.end("data: [DONE]\n\n");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing provider port");
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** Removes the characters with this name and the chats with them, on the server every spec shares. */
async function removeCharacter(request: APIRequestContext, name: string) {
  const { items } = (await (await request.get("/api/characters")).json()) as { items: { id: string; data: string }[] };
  const mine = items.filter((character) => character.data.includes(name)).map(({ id }) => id);
  const chats = (await (await request.get("/api/chats")).json()) as Array<{ id: string; characterIds: unknown }>;
  for (const chat of chats) {
    if (mine.some((id) => JSON.stringify(chat.characterIds ?? "").includes(id))) {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  }
  for (const id of mine) await request.delete(`/api/characters/${id}`);
}

for (const [how, endTour] of [
  ["skipping", skipTour],
  ["finishing", finishTour],
] as const) {
  test(`a new install is asked once after ${how} the tour, and No keeps the question closed on reload`, async ({
    page,
  }) => {
    if (how === "finishing") test.slow();
    const settings = await openApp(page);
    await expect(page.locator(TOUR)).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    await endTour(page);
    await expect(question(page)).toBeVisible();
    await expect(page.locator(TOUR)).toHaveCount(0);
    // The tour marks this release as seen, so nothing else opens with the question or after it.
    expect(await page.evaluate(() => localStorage.getItem("marinara:whats-new:seen-version"))).toBe(APP_VERSION);
    const { width, height } = page.viewportSize()!;
    if (width < 640) {
      // Turned sideways, the question gets the wider card at once.
      await expect(question(page)).toHaveCSS("max-width", "380px");
      await page.setViewportSize({ width: height, height: width });
      await expect(question(page)).toHaveCSS("max-width", "560px");
      await page.setViewportSize({ width, height });
    }
    await question(page).getByRole("button", { name: "No", exact: true }).click();
    await expect(question(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => savedIntroduction(settings)).toMatchObject({ status: "no" });

    await page.reload();
    await expect(page.locator('[data-tour="home-hub"]')).toBeVisible();
    await expect(page.locator(TOUR)).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);
    await expect(page.locator('[data-component="HomeIntroductionReminder"]')).toHaveCount(0);

    // With its storage cleared this is another browser on the same server, which knows the answer.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await settingsArrived(page);
    await expect(page.locator(TOUR)).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);
  });
}

test("the first question waits for an open window even with a slow first save", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/app-settings/ui", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.fulfill({ json: { value: "" } });
  });
  try {
    await page.goto("/");
    await page
      .getByRole("dialog", { name: "Choose your language" })
      .getByRole("button", { name: "Continue", exact: true })
      .click();
    await expect(page.locator(TOUR)).toBeVisible();
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      const off = useUIStore.subscribe((state: { hasCompletedOnboarding: boolean }) => {
        if (state.hasCompletedOnboarding) {
          off();
          useUIStore.getState().openModal("create-character");
        }
      });
    });
    await skipTour(page);
    const create = page.getByRole("dialog", { name: /Create character/i });
    await expect(create).toBeVisible();
    release();
    await settingsArrived(page);
    await expect(question(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(create).toHaveCount(0);
    await expect(question(page)).toBeVisible();
  } finally {
    release();
  }
});

test("the chat layout window waits until the question is answered", async ({ page, request }) => {
  const chat = await createChat(request, { name: "Waiting layout window", mode: "roleplay", metadata: {} });
  const layoutWindow = page.getByRole("dialog", { name: "Make this chat your own", exact: true });
  try {
    await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chat.id);
    await openApp(page, { chatWindowIntroDismissed: false, chatHelpSeenModes: ["roleplay"] });
    await skipTour(page);
    await expect(question(page)).toBeVisible();
    // Skipping the tour goes Home; the chat behind the question is what the window is about.
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(id);
    }, chat.id);
    await expect(page.locator("[data-chat-scroll]")).toBeVisible();
    await expect(question(page)).toBeVisible();
    await expect(layoutWindow).toHaveCount(0);
    await question(page).getByRole("button", { name: "No", exact: true }).click();
    await expect(layoutWindow).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

test("an existing install can open the introduction from Home and is asked after completing a replay", async ({
  page,
}) => {
  test.slow();
  // The settings an older release saved: the tour is done and nothing about the introduction.
  const older = JSON.stringify({ hasCompletedOnboarding: true, showTimestamps: true, __updatedAt: 1 });
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
  await openApp(page, {}, older);
  await settingsArrived(page);
  await expect(page.locator(TOUR)).toHaveCount(0);
  await expect(page.locator('[data-tour="home-hub"]')).toBeVisible();
  await expect(question(page)).toHaveCount(0);

  await openFromHome(page, /^(Replay )?Tutorial$/i);
  await skipTour(page);
  await expect(page.locator(TOUR)).toHaveCount(0);
  await expect(page.locator('[data-tour="home-hub"]')).toBeVisible();
  await expect(question(page)).toHaveCount(0);

  await openFromHome(page, ENTRY);
  await onCard(page, "what-is-it");
  await expect(question(page)).toHaveCount(0);
  await press(page, "Leave");
  await expect(card(page)).toHaveCount(0);
  // Left on its first card: Home offers to go on until the person waves it away.
  await expect(page.getByRole("button", { name: GO_ON, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Don't go on with the introduction", exact: true }).click();
  await expect(page.getByRole("button", { name: GO_ON, exact: true })).toHaveCount(0);

  await openFromHome(page, /^(Replay )?Tutorial$/i);
  await finishTour(page);
  await expect(question(page)).toBeVisible();
  await question(page).getByRole("button", { name: "Yes (play through the introduction)", exact: true }).click();
  await onCard(page, "what-is-it");
});

// Older saves have no card id when the person left on the first card.
for (const savedCard of [null, "anyone"]) {
  test(`declining the introduction after a replay keeps a saved place on ${savedCard ?? "the first card"}`, async ({
    page,
  }) => {
    test.slow();
    const paused = {
      status: "left" as const,
      card: savedCard,
      trail: savedCard ? ["what-is-it"] : [],
      choices: {},
      made: {},
    };
    const settings = await openApp(page, { hasCompletedOnboarding: true, aiIntroduction: paused });
    await settingsArrived(page);
    const goOn = page.getByRole("button", { name: GO_ON, exact: true });
    await expect(goOn).toBeVisible();
    await openFromHome(page, /^(Replay )?Tutorial$/i);
    await finishTour(page);
    await question(page).getByRole("button", { name: "No", exact: true }).click();
    const resumeAt = savedCard ?? "what-is-it";
    await expect.poll(() => savedIntroduction(settings)).toEqual({ ...paused, card: resumeAt });
    await goOn.click();
    await onCard(page, resumeAt);
    if (savedCard) {
      await press(page, "Back");
      await onCard(page, "what-is-it");
    }
  });
}

test("writing a character, no persona and the free connection end in a first chat with a hello", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const name = `Introduced ${testInfo.project.name}`;
  const provider = await startProvider(1);
  const { items: rows, hidden: hiddenRows } = await hideExistingItems(page, request, "/api/connections");
  const { hidden: hiddenAccounts } = await hideExistingItems(page, request, "/api/connection-accounts");
  let savedKey: unknown;
  try {
    // AI Horde itself is never called: the connection the person saves goes to the stand-in.
    await page.route("**/api/connections/check", (route) => route.fulfill({ json: { supported: false } }));
    await page.route("**/api/connection-accounts", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const data = route.request().postDataJSON() as { apiKey?: unknown };
      savedKey = data.apiKey;
      await route.continue({ postData: JSON.stringify({ ...data, baseUrl: provider.baseUrl }) });
    });
    await openApp(page);
    await skipTour(page);
    await question(page).getByRole("button", { name: "Yes (play through the introduction)", exact: true }).click();
    for (const id of ["what-is-it", "anyone", "three-things"]) {
      await onCard(page, id);
      await press(page, "Next");
    }
    await onCard(page, "character-choice");
    await press(page, "Write my own");

    await onCard(page, "write-open");
    await clickTopbarPanel(page, "characters");
    await onCard(page, "write-create");
    await ringsControl(page, '[data-tour="add-characters"]');
    await page.locator('[data-tour="add-characters"]').click();
    await onCard(page, "write-card");
    await press(page, "Next");
    await onCard(page, "write-name");
    await page.locator('[data-tour="character-name"]').fill(name);
    await page.locator('[data-tour="character-create"]').click();
    await fillField(page, "write-description", "description", "A baker with flour in her hair.");
    await ringsControl(page, '[data-mari-field="personality"] textarea');
    await fillField(page, "write-personality", "personality", "Loud and kind.");
    await fillField(page, "write-greeting", "first_mes", "Oh! A customer!");
    await onCard(page, "write-save");
    await page.locator(".mari-editor-action--save").filter({ visible: true }).click();

    await onCard(page, "persona-choice");
    await press(page, "Skip");
    await onCard(page, "ai");
    await press(page, "Next");
    await onCard(page, "ai-choice");
    await press(page, "A free one");
    await onCard(page, "free-account");
    await clickTopbarPanel(page, "connections");
    // With no connection yet the panel offers the services itself, and the card names the button that is there.
    await ringsControl(page, '[data-tour="all-connection-services"]');
    await expect(card(page)).toContainText("press All providers and choose AI Horde");
    await page.locator('[data-tour="all-connection-services"]').click();
    await page.locator('[data-add-connection-step] [data-add-connection-service="aihorde"]').click();
    await onCard(page, "free-save");
    await page.locator("[data-add-connection-connect]").click();
    await ringsControl(page, "[data-add-connection-done]");
    await page.locator("[data-add-connection-done]").click();
    // The public anonymous key, which the person never had to type.
    expect(savedKey).toBe("0000000000");

    await onCard(page, "chat-kinds");
    await press(page, "Next");
    await onCard(page, "chat-new");
    // The Chats list opens by itself on a computer; on a phone the card says to press it first.
    const newChat = page.locator('[data-tour="new-chat-empty"], [data-tour="new-chat"]').filter({ visible: true });
    if (!(await newChat.count())) await clickTopbarPanel(page, "chats");
    await newChat.first().click();
    await onCard(page, "chat-pick");
    const wizard = page.locator('[data-component="ChatSetupWizard"]');
    const forward = wizard.locator('[data-tour="chat-setup-next"]');
    // Its name and connection, and its preset, come before the characters.
    await ringsControl(page, '[data-tour="chat-setup-next"]');
    for (const heading of ["Prompt preset", "Persona & characters"]) {
      await forward.click();
      await expect(wizard.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    const characters = wizard.locator('[data-tour="chat-setup-characters"] button[aria-haspopup="dialog"]').first();
    await ringsControl(page, '[data-tour="chat-setup-characters"] button[aria-haspopup="dialog"]');
    await chooseCharacter(page, characters, "Characters", name);
    await onCard(page, "chat-create");
    await forward.click();
    await wizard.locator('[data-tour="chat-setup-start"]').click();

    await onCard(page, "chat-hello");
    const composer = page.locator('textarea[data-chat-composer="true"]').filter({ visible: true });
    // A phone opens the new chat's settings over it.
    const close = page.locator('[data-window-control="close"]').filter({ visible: true });
    if (page.viewportSize()!.width < 768 && (await close.count())) await close.first().click();
    await composer.fill("Hello there!");
    await page.getByRole("button", { name: "Send", exact: true }).filter({ visible: true }).click();
    await expect(page.locator("[data-chat-scroll]")).toContainText("Hello there!");
    // The first reply fails: Mari stays, says so and points at Retry. The next card comes with the reply.
    await expect(card(page)).toContainText("The answer didn't come through.");
    await onCard(page, "chat-hello");
    const retry = '[data-tour="failed-reply-retry"]';
    await ringsControl(page, retry);
    await page.locator(retry).filter({ visible: true }).click();
    await expect(page.locator("[data-chat-scroll]")).toContainText("Hello yourself!");
    for (const id of ["chat-answers", "chat-memory", "agents"]) {
      await onCard(page, id);
      await press(page, "Next");
    }
    await onCard(page, "goodbye");
    await expect(card(page)).toContainText("Now go say hi! I'm always on the Home page if you need help. Have fun!");
    await press(page, "Done");
    await expect(card(page)).toHaveCount(0);
    await expect(composer).toBeVisible();
    await expect(page.locator('[data-component="HomeIntroductionReminder"]')).toHaveCount(0);
  } finally {
    await removeCharacter(request, name);
    // Models first: a Connection that still has Models cannot be deleted.
    for (const row of (await (await request.get("/api/connections")).json()) as Array<{ id: string }>) {
      if (!hiddenRows.has(row.id)) await request.delete(`/api/connections/${row.id}`);
    }
    for (const account of (await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>) {
      if (!hiddenAccounts.has(account.id)) await request.delete(`/api/connection-accounts/${account.id}`);
    }
    // The first connection took the Main and Agents defaults; give them back.
    for (const role of ["isDefault", "defaultForAgents"] as const) {
      const previous = (rows as Array<Record<string, unknown>>).find((row) => String(row[role]) === "true");
      if (previous) await request.patch(`/api/connections/${String(previous.id)}`, { data: { [role]: true } });
    }
    await provider.close();
  }
});

test("a shared card is imported, and leaving and reloading goes on from the same card through Home", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(150_000);
  const name = `Shared ${testInfo.project.name}`;
  try {
    await shareCards(page, name);
    const settings = await openApp(page);
    await skipTour(page);
    await question(page).getByRole("button", { name: "Yes (play through the introduction)", exact: true }).click();
    for (const id of ["what-is-it", "anyone", "three-things"]) {
      await onCard(page, id);
      await press(page, "Next");
    }
    await onCard(page, "character-choice");
    await press(page, "Pick one made by others");
    await onCard(page, "pick-open");
    await clickTopbarPanel(page, "characters");
    await ringsControl(page, '[data-tour="download-characters"]');
    await page.locator('[data-tour="download-characters"]').click();
    await onCard(page, "pick-search");
    await press(page, "Next");
    await onCard(page, "pick-import");
    await page
      .locator('[data-component="BotBrowserView"]')
      .getByRole("button", { name: new RegExp(name) })
      .click();
    await page.locator('[data-tour="card-import"]').click();
    await onCard(page, "pick-as-character");
    await page.locator('[data-import-target="character"]').click();
    await onCard(page, "pick-done");
    await press(page, "Next");
    await onCard(page, "persona-choice");

    // Leaving closes nothing, keeps the place, and the saved settings carry it to the next visit.
    await press(page, "Leave");
    await expect(card(page)).toHaveCount(0);
    await expect
      .poll(() => savedIntroduction(settings))
      .toMatchObject({ status: "left", card: "persona-choice", choices: { character: "pick" } });
    await page.reload();
    // The app opens on the card browser again, where it was left.
    await expect(page.locator('[data-component="BotBrowserView"]')).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await page.locator('[data-tour="topbar-home"]').click();
    const goOn = page.getByRole("button", { name: GO_ON, exact: true });
    await expect(goOn).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await goOn.click();
    await onCard(page, "persona-choice");
    // Back follows the person's own path.
    await press(page, "Back");
    await onCard(page, "pick-done");
  } finally {
    await removeCharacter(request, name);
  }
});

test("sites that cannot be reached lead to writing a character", async ({ page }) => {
  await shareCards(page, null);
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: { status: "running", card: "pick-open", choices: { character: "pick" }, made: {}, trail: [] },
  });
  await onCard(page, "pick-open");
  await clickTopbarPanel(page, "characters");
  await page.locator('[data-tour="download-characters"]').click();
  await onCard(page, "pick-search");
  await expect(card(page)).toContainText("These sites can't be reached right now", { timeout: 30_000 });
  await press(page, "Write my own");
  await onCard(page, "write-open");
});

test("an introduction started before the saved settings arrive reaches the server", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  // This browser and the server hold the same settings, saved at the same time.
  const savedAt = Date.now() - 60_000;
  await page.addInitScript((time) => localStorage.setItem("marinara-engine-ui-updated-at", time), String(savedAt));
  const settings = await openApp(page, { hasCompletedOnboarding: true }, "", held);
  await expect(page.locator('[data-tour="home-hub"]')).toBeVisible();
  const synced = await page.evaluate(async () => {
    const { pickSyncedSettings, useUIStore } = await import("/src/stores/ui.store.ts" as string);
    return pickSyncedSettings(useUIStore.getState()) as Record<string, unknown>;
  });
  settings.saved = JSON.stringify({ ...synced, __updatedAt: savedAt });
  if (page.viewportSize()!.width < 768) await page.locator('[data-tour="home-bookmarks"]').click();
  await page.locator('[data-component="HomeBrowserHub"]').getByRole("button", { name: ENTRY }).first().click();
  expect(savedIntroduction(settings)).toBeNull();
  answer();
  await onCard(page, "what-is-it");
  await expect.poll(() => savedIntroduction(settings)).toMatchObject({ status: "running" });
});

test("a card about a panel that did not open over unsaved changes offers to go there", async ({ page }) => {
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: { status: "running", card: "no-connection", choices: { connection: "none" }, made: {}, trail: [] },
  });
  await onCard(page, "no-connection");
  const setDirty = (dirty: boolean) =>
    page.evaluate(async (value) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().closeRightPanel();
      useUIStore.getState().setSidebarOpen(false);
      useUIStore.setState({ editorDirty: value });
    }, dirty);
  await setDirty(true);
  await press(page, "Next");
  await onCard(page, "chat-kinds");
  await expect(card(page).getByRole("button", { name: "Take me there", exact: true })).toBeVisible();
  await setDirty(false);
  await press(page, "Take me there");
  await ringsControl(page, '[data-tour="chat-mode-conversation"]');
  await expect(card(page).getByRole("button", { name: "Take me there", exact: true })).toHaveCount(0);
});

test("a damaged id in the saved place leaves the card working", async ({ page }) => {
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: {
      status: "running",
      card: "write-description",
      choices: { character: "write" },
      made: { character: 'a"]' },
      trail: [],
    },
  });
  await onCard(page, "write-description");
  await press(page, "Skip this step");
  await onCard(page, "write-personality");
});

test("a card that fills the screen ends above a phone's system bar", async ({ page }) => {
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: { status: "running", card: "chat-memory", choices: {}, made: {}, trail: [] },
  });
  await onCard(page, "chat-memory");
  const { width } = page.viewportSize()!;
  await page.setViewportSize({ width, height: 260 });
  const bottom = async () => {
    const box = (await card(page).boundingBox())!;
    return Math.round(box.y + box.height);
  };
  await expect.poll(bottom).toBeGreaterThan(200);
  // As the phone apps set it, for Android's three buttons.
  await page.evaluate(() => document.documentElement.style.setProperty("--mari-safe-area-inset-bottom", "48px"));
  await expect.poll(bottom).toBeLessThanOrEqual(260 - 48);
});

async function setKeyboardViewport(page: Page, height: number, offsetTop: number) {
  await page.evaluate(
    (values) => {
      const viewport = window.visualViewport!;
      for (const [key, value] of Object.entries(values)) {
        Object.defineProperty(viewport, key, { configurable: true, get: () => value });
      }
      viewport.dispatchEvent(new Event("resize"));
    },
    { height, offsetTop, pageTop: offsetTop },
  );
}

test("with the phone's keyboard open the card stays off the field being typed in", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "a computer has no on-screen keyboard");
  // An iPhone 17 below its status bar.
  await page.setViewportSize({ width: 402, height: 812 });
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: { status: "running", card: "write-name", choices: { character: "write" }, made: {}, trail: [] },
  });
  await onCard(page, "write-name");
  await page.evaluate(async () => {
    document.documentElement.style.setProperty("--mari-safe-area-inset-bottom", "34px");
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openModal("create-character");
  });
  const field = page.locator('[data-tour="character-name"]');
  // The window opens with the focus in the field. The person taps it once the card has come to rest beside it.
  await field.blur();
  await ringsControl(page, '[data-tour="character-name"]');
  await page.waitForTimeout(700);
  await field.click();
  /** What a finger on the field reaches once everything has come to rest, and whether the card is there. */
  const atRest = async (keyboardTop: number) => {
    await setKeyboardViewport(page, keyboardTop, 0);
    await expect(page.locator("html")).toHaveAttribute("data-mari-software-keyboard-open", /.*/);
    await page.waitForTimeout(700);
    await expect(field).toBeFocused();
    const free = await field.evaluate((node, keyboard) => {
      const { left, top, width, height } = node.getBoundingClientRect();
      const reached = [2, height / 2, height - 2].map((y) => document.elementFromPoint(left + width / 2, top + y));
      return top + height <= keyboard && reached.every((element) => element === node);
    }, keyboardTop);
    return `${free ? "field free" : "field covered"}, card ${(await card(page).isVisible()) ? "there" : "away"}`;
  };

  // Before the first letter the card points at the field, after it at Create character.
  expect(await atRest(416)).toBe("field free, card there");
  const before = (await card(page).boundingBox())!;
  await field.pressSequentially("Testa");
  expect(await atRest(416)).toBe("field free, card there");
  const after = (await card(page).boundingBox())!;
  expect(after.y + after.height, "the card stays where it was while typing").toBeCloseTo(before.y + before.height, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  // No room for both: the card waits until the field is left.
  expect(await atRest(352)).toBe("field free, card away");

  if (testInfo.project.name === "mobile-webkit") {
    // An iPhone turned while typing keeps its keyboard up.
    await page.setViewportSize({ width: 812, height: 402 });
    await page.evaluate(() => window.dispatchEvent(new Event("orientationchange")));
    expect(await atRest(120)).toMatch(/card away$/);
    await page.setViewportSize({ width: 402, height: 812 });
    await page.evaluate(() => window.dispatchEvent(new Event("orientationchange")));
    expect(await atRest(416)).toBe("field free, card there");
  }

  await field.blur();
  await setKeyboardViewport(page, 812, 0);
  await onCard(page, "write-name");
});

test("the iPhone keyboard meets Preview and the introduction gives multiline fields room", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-webkit", "iPhone visual viewport and home indicator");
  const name = "Keyboard introduction " + Date.now();
  await page.setViewportSize({ width: 402, height: 874 });
  await openApp(page, {
    hasCompletedOnboarding: true,
    aiIntroduction: { status: "running", card: "write-name", choices: { character: "write" }, made: {}, trail: [] },
  });
  await onCard(page, "write-name");
  await page.evaluate(async () => {
    document.documentElement.style.setProperty("--mari-safe-area-inset-bottom", "34px");
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openModal("create-character");
  });
  try {
    await page.locator('[data-tour="character-name"]').fill(name);
    await page.locator('[data-tour="character-create"]').click();
    const dock = page.locator(".mari-editor-dock");
    const dockBottom = () => dock.evaluate((node) => Math.round(node.getBoundingClientRect().bottom));
    for (const [field, pan] of [
      ["description", 0],
      ["personality", 92],
    ] as const) {
      await onCard(page, "write-" + field);
      const selector = '[data-mari-field="' + field + '"] textarea';
      await ringsControl(page, selector);
      const box = editorField(page, field);
      const resting = await dockBottom();
      expect(resting).toBeLessThanOrEqual(874 - 34);
      await box.click();
      await setKeyboardViewport(page, 470, pan);
      await expect(page.locator("html")).toHaveAttribute("data-mari-software-keyboard-open", "");
      await box.pressSequentially("Exploring");
      await expect.poll(dockBottom).toBe(470 + pan);
      await expect(page.locator('[data-component="AiIntroduction.Spotlight"]')).toHaveCount(0);
      await expect(card(page)).toBeHidden();
      await expect(box).toBeFocused();
      // The textarea can be taller than the pane. Its first line, where we typed, must be clear of both bars.
      await expect
        .poll(() =>
          box.evaluate((node) => {
            const bounds = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            const top = bounds.top + node.clientTop + parseFloat(style.paddingTop) - node.scrollTop;
            const bottom = top + parseFloat(style.lineHeight);
            return [top, bottom].every((y) => document.elementFromPoint(bounds.left + bounds.width / 2, y) === node);
          }),
        )
        .toBe(true);
      // The hidden guide must leave Tab to the editor so it can indent the line.
      await box.selectText();
      await page.keyboard.press("Tab");
      await expect(box).toHaveValue("  Exploring");
      await expect(box).toBeFocused();
      await box.blur();
      await setKeyboardViewport(page, 874, 0);
      await expect.poll(dockBottom).toBe(resting);
      await onCard(page, "write-" + field);
      await ringsControl(page, selector);
      await expect(box).toHaveValue("  Exploring");
      await press(page, "Next");
    }
  } finally {
    await removeCharacter(request, name);
  }
});
