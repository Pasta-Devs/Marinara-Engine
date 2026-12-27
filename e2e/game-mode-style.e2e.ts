import { waitForPickerWindow } from "./character-picker.js";
import { chooseConnection } from "./connection-picker.js";
import { openGame } from "./game-ruleset-fight-fixture.js";
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { WORLD_STARTER_KITS, parseWorldKit } from "@marinara-engine/shared";
import { seedUIState, seedClassicLayout } from "./ui-state-fixture.js";
import { prepareViteFixtureDependencies } from "./vite-fixture-dependencies.js";

/**
 * Classic Game Mode or the Overworld RPG, on screen: a new game starts on the Overworld, whose World step
 * asks for a setting kit (the chosen genre's until the player picks one) and lays out a world for it;
 * Classic shows neither and starts a game with no kit, no world and tactical turns by side; and the
 * server refuses a Classic game sent with a world.
 */

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

declare global {
  interface Window {
    __styleSetup?: Record<string, unknown>;
  }
}

/** A fresh new-game setup wizard, on its own; what it starts is kept on `window.__styleSetup`. */
async function mountWizard(page: Page, testInfo: TestInfo): Promise<Locator> {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/capability-packages/agents", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [
        { id: "wizard-connection", name: "Wizard connection", provider: "custom", model: "fixture", isDefault: true },
      ],
    }),
  );
  await page.route("**/api/lorebooks", (route) => route.fulfill({ json: [] }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    theme: testInfo.project.name === "desktop-chromium" ? "light" : "dark",
  });
  await seedClassicLayout(page);
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What shall we cook tonight?", exact: true })).toBeVisible({
    timeout: 40_000,
  });
  await prepareViteFixtureDependencies(page);
  await page.evaluate(async () => {
    const { GameSetupWizard } = await import("/src/components/game/GameSetupWizard.tsx" as string);
    const dependencyUrl = window.__viteFixtureDependencyUrl;
    const { default: React } = await import(dependencyUrl("react"));
    const { default: ReactDOM } = await import(dependencyUrl("react-dom_client"));
    const { QueryClient, QueryClientProvider } = await import(dependencyUrl("@tanstack_react-query"));
    const container = document.createElement("div");
    // In the app the wizard's z-[10001] layers stay inside the shell, under the body-level modals
    // (z-[10000]) and pickers (z-[10050]). Mounted straight on <body> they would cover a modal, so the
    // container holds them just under it and over the Home page.
    container.style.cssText = "position: fixed; inset: 0; z-index: 9999";
    document.body.append(container);
    ReactDOM.createRoot(container).render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(GameSetupWizard, {
          activeChatId: "wizard-chat",
          isNewGame: true,
          chatMetadata: {},
          onSetupError: () => false,
          onCancel: () => {},
          isLoading: false,
          isDraftingMap: false,
          isLinkingSharedWorld: false,
          characters: [],
          onComplete: (config: Record<string, unknown>) => {
            window.__styleSetup = config;
          },
        }),
      ),
    );
  });
  const wizard = page.locator('[data-component="GameSetupWizard"]');
  await expect(wizard).toBeVisible();
  await waitForPickerWindow(page.getByRole("dialog", { name: "New Game", exact: true }));
  await chooseConnection(page, wizard.locator("[data-connection-value]").first(), "wizard-connection");
  return wizard;
}

/** Clicks Next once and waits for the next step's heading. */
async function next(wizard: Locator) {
  const heading = wizard.getByRole("heading", { level: 4 }).first();
  const previous = await heading.innerText();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  await expect(heading).not.toHaveText(previous);
}

/** Walks on with Next to the step whose heading is `title`. */
async function stepTo(wizard: Locator, title: string) {
  const heading = wizard.getByRole("heading", { level: 4 }).first();
  for (let guard = 0; guard < 8 && (await heading.innerText()) !== title; guard++) await next(wizard);
  await expect(heading).toHaveText(title);
}

/** Walks on to the last step and starts the game; the setup it started. */
async function start(page: Page, wizard: Locator): Promise<Record<string, any>> {
  const startButton = wizard.getByRole("button", { name: "Create world", exact: true });
  for (let guard = 0; guard < 8 && !(await startButton.isVisible()); guard++) await next(wizard);
  await startButton.click();
  await expect.poll(() => page.evaluate(() => Boolean(window.__styleSetup))).toBe(true);
  return (await page.evaluate(() => window.__styleSetup)) as Record<string, any>;
}

test("a new game starts on the Overworld, with a setting kit for its genre and a world", async ({ page }, testInfo) => {
  const wizard = await mountWizard(page, testInfo);
  const styles = wizard.getByTestId("game-style-chooser");
  await expect(styles.getByRole("radio", { name: /^Overworld/ })).toHaveAttribute("aria-checked", "true");
  await expect(styles.getByRole("radio", { name: /^Visual novel/ })).toHaveAttribute("aria-checked", "false");
  if (testInfo.project.name === "desktop-chromium") {
    await styles.screenshot({ path: testInfo.outputPath("game-mode-style.png") });
  }
  // A radio group: the chosen style is the one tab stop, and the arrow keys move the choice.
  await expect(styles.getByRole("radio", { name: /^Overworld/ })).toHaveAttribute("tabindex", "0");
  await expect(styles.getByRole("radio", { name: /^Visual novel/ })).toHaveAttribute("tabindex", "-1");
  await styles.getByRole("radio", { name: /^Overworld/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(styles.getByRole("radio", { name: /^Visual novel/ })).toHaveAttribute("aria-checked", "true");
  await expect(styles.getByRole("radio", { name: /^Visual novel/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(styles.getByRole("radio", { name: /^Overworld/ })).toHaveAttribute("aria-checked", "true");

  await stepTo(wizard, "World");
  await expect(wizard.getByText("Setting kit", { exact: true })).toBeVisible();
  // The Overworld's world needs a kit: there is no kit-less card, and the genre's kit is taken.
  await expect(wizard.getByRole("button", { name: /No setting kit/ })).toHaveCount(0);
  await expect(wizard.getByRole("button", { name: /^High fantasy/u })).toHaveAttribute("aria-pressed", "true");
  await expect(wizard.getByText("Your world", { exact: true })).toBeVisible();
  await expect(wizard.getByRole("checkbox", { name: /Generate a world/ })).toHaveCount(0);
  await expect(wizard.getByLabel("World seed", { exact: true })).toHaveValue(/^\d+$/);
  // Another genre, chosen before any kit, brings its own kit.
  await wizard.getByRole("button", { name: "Fantasy", exact: true }).click();
  await wizard.getByRole("button", { name: "Sci-Fi", exact: true }).click();
  await expect(wizard.getByRole("button", { name: /^Space opera/u })).toHaveAttribute("aria-pressed", "true");

  const setup = await start(page, wizard);
  expect(setup.gameStyle).toBe("overworld");
  expect(setup.worldKit?.id).toBe("space_opera");
  expect(typeof setup.world?.seed).toBe("number");
  expect(setup.tacticalTurnOrder).toBe("initiative");
});

test("a VN game has no setting kit or world, and keeps tactical turns by side", async ({ page }, testInfo) => {
  const wizard = await mountWizard(page, testInfo);
  await wizard
    .getByTestId("game-style-chooser")
    .getByRole("radio", { name: /^Visual novel/ })
    .click();
  await stepTo(wizard, "World");
  await expect(wizard.getByText("Setting kit", { exact: true })).toHaveCount(0);
  await expect(wizard.getByText("Your world", { exact: true })).toHaveCount(0);
  await expect(wizard.getByRole("checkbox", { name: /Generate a world/ })).toHaveCount(0);

  const setup = await start(page, wizard);
  expect(setup.gameStyle).toBe("classic");
  expect(setup.worldKit).toBeUndefined();
  expect(setup.world).toBeUndefined();
  expect(setup.tacticalTurnOrder).toBeUndefined();
});

test("the server refuses a VN game sent with a setting kit @desktop-only", async ({ request }) => {
  const read = parseWorldKit(WORLD_STARTER_KITS[0]!);
  if (!read.ok) throw new Error("The first starter kit does not read");
  const worldKit = read.kit;
  const created = await request.post("/api/game/create", {
    data: {
      name: "Classic with a kit",
      setupConfig: {
        genre: "Fantasy",
        setting: "A quiet valley",
        tone: "Heroic",
        difficulty: "Normal",
        gmMode: "standalone",
        partyCharacterIds: [],
        gameStyle: "classic",
        worldKit,
      },
    },
  });
  expect(created.status()).toBe(400);
  expect(((await created.json()) as { error?: string }).error).toContain("A VN game has no setting kit or world");
});

test("Party sets the GM voice for a new campaign", async ({ page, request }, testInfo) => {
  const config = await (await request.get("/api/tts/config")).json();
  await page.route("**/api/tts/config", (route) =>
    route.fulfill({
      json: { ...config, enabled: true, source: "builtin", connectionId: "", baseUrl: "", voice: "af_heart" },
    }),
  );
  await page.route("**/api/tts/voices**", (route) =>
    route.fulfill({ json: { voices: ["af_heart", "af_bella"], fromProvider: false } }),
  );
  const wizard = await mountWizard(page, testInfo);
  await wizard.getByTestId("game-style-chooser").getByRole("radio", { name: /^VN/ }).click();
  await stepTo(wizard, "Party");
  await wizard.getByRole("button", { name: /^GM voice:/ }).click();
  await expect(wizard.getByText(/GM previews and narration.*Built-in model/)).toBeVisible();
  await wizard.getByRole("combobox", { name: "GM voice" }).click();
  await page.getByRole("option", { name: "af_bella", exact: true }).click();
  await expect(wizard.getByText("GM voice: af_bella")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Wizard connection" })).toHaveCount(0, {
    timeout: 15_000,
  });
  await page.screenshot({ path: testInfo.outputPath("voice-setup.png") });
  expect((await start(page, wizard)).gmVoice).toEqual({ id: "af_bella", source: "tts-source:builtin" });
});

async function unfinishedGame(request: APIRequestContext, voice?: string) {
  const created = await request.post("/api/game/create", {
    data: {
      name: "Unfinished game",
      setupConfig: {
        genre: "Fantasy",
        setting: "A desert island",
        difficulty: "normal",
        tone: "Heroic",
        gameStyle: "classic",
        gmMode: "standalone",
        gmVoice: voice ? { id: voice, source: "tts-source:openai" } : undefined,
        partyCharacterIds: [],
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { sessionChat } = await created.json();
  return sessionChat as { id: string; metadata: string | Record<string, unknown> };
}

async function setupVoices(page: Page, request: APIRequestContext) {
  const config = await (await request.get("/api/tts/config")).json();
  await page.route("**/api/tts/config", (route) =>
    route.fulfill({ json: { ...config, enabled: true, source: "openai", connectionId: "", voice: "alloy" } }),
  );
  await page.route("**/api/tts/voices**", (route) =>
    route.fulfill({ json: { voices: ["alloy", "nova", "ember"], fromProvider: false } }),
  );
}

for (const action of ["selection", "reset"] as const) {
  test(`late setup restoration preserves a GM voice ${action} through setup import`, async ({ page, request }) => {
    const chat = await unfinishedGame(request, "nova");
    let release!: () => void;
    const slow = new Promise<void>((resolve) => (release = resolve));
    try {
      await setupVoices(page, request);
      await page.route("**/api/lorebooks", async (route) => {
        await slow;
        await route.fulfill({ json: [] });
      });
      await openGame(page, chat.id);
      const wizard = page.locator('[data-component="GameSetupWizard"]');
      await expect(wizard).toBeVisible({ timeout: 40_000 });
      await waitForPickerWindow(page.getByRole("dialog", { name: "New Game", exact: true }));
      await stepTo(wizard, "Party");
      await wizard.getByRole("button", { name: "GM voice: nova" }).click();
      if (action === "selection") {
        await wizard.getByRole("combobox", { name: "GM voice" }).click();
        await page.getByRole("option", { name: "ember", exact: true }).click();
      } else {
        await wizard.getByRole("button", { name: "Use global narrator" }).click();
      }
      const edited = wizard.getByText(action === "selection" ? "GM voice: ember" : "GM voice: Automatic (alloy)");
      await expect(edited).toBeVisible();
      release();
      await expect(wizard.getByText(/This game's last setup is filled in/)).toBeVisible();
      await stepTo(wizard, "Party");
      await expect(edited).toBeVisible();

      // Even a file with a valid voice on the same provider leaves the local choice in place.
      await wizard.getByRole("button", { name: "Back", exact: true }).click();
      await wizard.getByRole("button", { name: "Back", exact: true }).click();
      const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata;
      await wizard.locator('input[type="file"]').setInputFiles({
        name: "other.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            format: "marinara-game-setup",
            version: 1,
            gameName: "Imported game",
            setup: meta.gameInitialSetup,
          }),
        ),
      });
      await expect(wizard.getByText(/other.json loaded/)).toBeVisible();
      await stepTo(wizard, "Party");
      await expect(edited).toBeVisible();
      await expect(wizard.getByText("GM voice: nova")).toHaveCount(0);
    } finally {
      release();
      await request.delete(`/api/chats/${chat.id}`);
    }
  });
}

test("switching unfinished games opens the new campaign's GM voice", async ({ page, request }) => {
  const first = await unfinishedGame(request, "nova");
  const second = await unfinishedGame(request);
  try {
    await setupVoices(page, request);
    await openGame(page, first.id);
    const wizard = page.locator('[data-component="GameSetupWizard"]');
    await expect(wizard.getByText(/This game's last setup is filled in/)).toBeVisible({ timeout: 40_000 });
    await waitForPickerWindow(page.getByRole("dialog", { name: "New Game", exact: true }));
    await stepTo(wizard, "Party");
    await expect(wizard.getByText("GM voice: nova")).toBeVisible();
    // Warm the destination cache so that a loading screen cannot unmount the previous wizard for us.
    await page.evaluate(async (row) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      const { queryClient } = await import("/src/lib/query-client.ts" as string);
      const { chatKeys } = await import("/src/lib/chat-keys.ts" as string);
      queryClient.setQueryData(chatKeys.detail(row.id), row);
      useChatStore.getState().setActiveChatId(row.id);
    }, second);
    await expect(wizard.getByText(/This game's last setup is filled in/)).toBeVisible();
    await waitForPickerWindow(page.getByRole("dialog", { name: "New Game", exact: true }));
    await stepTo(wizard, "Party");
    await expect(wizard.getByText("GM voice: Automatic (alloy)")).toBeVisible();
  } finally {
    for (const chat of [first, second]) await request.delete(`/api/chats/${chat.id}`);
  }
});
