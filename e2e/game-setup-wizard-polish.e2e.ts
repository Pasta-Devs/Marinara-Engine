import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { chooseCharacter, runName, waitForPickerWindow } from "./character-picker.js";
import { chooseConnection } from "./connection-picker.js";
import { seedClassicLayout, seedUIState } from "./ui-state-fixture.js";
import { prepareViteFixtureDependencies } from "./vite-fixture-dependencies.js";
import { chooseFiles } from "./file-chooser.js";

/**
 * The new-game wizard and the start screen after it: Goals and preferences kept from the last game say so
 * and can be cleared, an empty lorebook list says there are none yet, a card imported from the Party step
 * joins the party picker without losing the setup, and the start screen's Start game starts the game: the
 * starting widgets sheet opens only when asked for, as the one Start game on screen.
 */

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const LAST_GOALS = "Break the Ashen Choir's hold on Varrow Hold";
const LAST_PREFERENCES = "slow-burn mystery";

/**
 * A fresh new-game setup wizard, on its own, opened after a game that kept its goals and preferences.
 * Its lorebook list answers once `lorebooksAnswered` settles: empty, or with an error when it rejects.
 */
type Layout = "page" | "steps";

async function mountWizard(
  page: Page,
  testInfo: TestInfo,
  lorebooksAnswered: Promise<void>,
  layout: Layout,
): Promise<Locator> {
  // The new layout shows setup as one page; with it off the classic stepper stays.
  if (layout === "steps") {
    await seedClassicLayout(page);
  }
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
  await page.route("**/api/lorebooks", async (route) => {
    await lorebooksAnswered.then(
      () => route.fulfill({ json: [] }),
      () => route.fulfill({ status: 500, json: { error: "Lorebooks are unavailable" } }),
    );
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    rememberedGameSetupText: { playerGoals: LAST_GOALS, preferences: LAST_PREFERENCES },
    theme: testInfo.project.name === "desktop-chromium" ? "light" : "dark",
  });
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
          onComplete: (config: unknown) => void Object.assign(window, { gameSetup: config }),
        }),
      ),
    );
  });
  const wizard = page.locator('[data-component="GameSetupWizard"]');
  await expect(wizard).toBeVisible();
  // The GM model <select> became a ConnectionSelect and its picker in #8456.
  await waitForPickerWindow(page.getByRole("dialog", { name: "New game", exact: true }));
  await chooseConnection(page, wizard.locator("[data-connection-value]").first(), "wizard-connection");
  return wizard;
}

/**
 * Walks on with Next to the step whose heading is `title`. On the page, Lorebooks and Preferences (with the goals'
 * step) sit under More options.
 */
async function stepTo(wizard: Locator, title: string, layout: Layout) {
  if (layout === "page") {
    if (title !== "Lorebooks" && title !== "Goals") return;
    const more = wizard.getByRole("button", { name: /More options/ });
    if (await more.count()) await more.click();
    return;
  }
  const heading = wizard.getByRole("heading", { level: 4 }).first();
  for (let guard = 0; guard < 8 && (await heading.innerText()) !== title; guard++) {
    const previous = await heading.innerText();
    await wizard.getByRole("button", { name: "Next", exact: true }).click();
    await expect(heading).not.toHaveText(previous);
  }
  await expect(heading).toHaveText(title);
}

for (const layout of ["page", "steps"] as const) {
  test(`goals and preferences kept from the last game say so and can be cleared (${layout})`, async ({
    page,
  }, testInfo) => {
    let answerLorebooks = () => {};
    const wizard = await mountWizard(page, testInfo, new Promise((resolve) => (answerLorebooks = resolve)), layout);
    await stepTo(wizard, "Goals", layout);
    const goals = wizard.getByPlaceholder("What do you want to achieve?");
    const preferences = wizard.getByPlaceholder("Any extra details for the GM?");
    await expect(goals).toHaveValue(LAST_GOALS);
    await expect(preferences).toHaveValue(LAST_PREFERENCES);
    const notes = wizard.getByText("From your last game.", { exact: true });
    await expect(notes).toHaveCount(2);
    if (testInfo.project.name === "desktop-chromium") {
      await wizard.screenshot({ path: testInfo.outputPath(`remembered-goals-${layout}.png`) });
    }

    // Clear empties the field, and the note goes with the old text.
    await wizard.getByRole("button", { name: "Clear", exact: true }).first().click();
    await expect(goals).toHaveValue("");
    await expect(notes).toHaveCount(1);
    // Text the player writes is their own: no note.
    await preferences.fill(`${LAST_PREFERENCES}, no romance`);
    await expect(notes).toHaveCount(0);

    // While the list is still loading it claims nothing; with no lorebooks at all it says so, instead of
    // "All lorebooks already added".
    await stepTo(wizard, "Lorebooks", layout);
    await expect(wizard.getByPlaceholder("Search lorebooks…")).toBeVisible();
    await expect(wizard.getByText("No lorebooks yet", { exact: true })).toHaveCount(0);
    answerLorebooks();
    await expect(wizard.getByText("No lorebooks yet", { exact: true })).toBeVisible();
    await expect(wizard.getByText("All lorebooks already added.", { exact: true })).toHaveCount(0);
  });

  test(`a lorebook list that failed to load claims nothing (${layout})`, async ({ page }, testInfo) => {
    const unavailable = Promise.reject(new Error("unavailable"));
    unavailable.catch(() => {});
    const wizard = await mountWizard(page, testInfo, unavailable, layout);
    await stepTo(wizard, "Lorebooks", layout);
    await expect(wizard.getByPlaceholder("Search lorebooks…")).toBeVisible();
    await expect(wizard.getByText("No lorebooks yet", { exact: true })).toHaveCount(0);
    await expect(wizard.getByText("All lorebooks already added.", { exact: true })).toHaveCount(0);
  });
}

test("a card imported from the Party step joins the party, and the setup keeps what was typed (#9868)", async ({
  page,
  request,
}, testInfo) => {
  const chat = (await (
    await request.post("/api/chats", { data: { name: "Setup import", mode: "game", characterIds: [] } })
  ).json()) as { id: string };
  const name = runName("Setup Import Scout");
  const importedIds: string[] = [];
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["game"],
      theme: testInfo.project.name === "desktop-chromium" ? "light" : "dark",
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id: chat.id, version },
    );
    await page.goto("/");
    const wizard = page.locator('[data-component="GameSetupWizard"]');
    await expect(wizard).toBeVisible({ timeout: 40_000 });
    await waitForPickerWindow(page.getByRole("dialog", { name: "New game", exact: true }));
    const gameName = wizard.getByPlaceholder("Name your adventure...");
    await gameName.fill("The Ashen Choir");
    await stepTo(wizard, "Party");
    if (testInfo.project.name === "desktop-chromium") {
      await wizard.screenshot({ path: testInfo.outputPath("party-import-button.png") });
    }

    await wizard.getByRole("button", { name: "Import character", exact: true }).click();
    const importWindow = page.getByRole("dialog", { name: "Import character", exact: true });
    await waitForPickerWindow(importWindow);
    // The modal adds ?library=character (#10439), so match the path alone.
    const imported = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/import/st-character/batch",
    );
    await chooseFiles(importWindow.getByText("Drop one or more files here or click to browse", { exact: true }), {
      name: "scout.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          spec: "chara_card_v2",
          spec_version: "2.0",
          data: { name, description: "A scout who knows the hold.", personality: "Watchful.", tags: [] },
        }),
      ),
    });
    const { results } = (await (await imported).json()) as { results: Array<{ characterId?: string }> };
    importedIds.push(...results.flatMap((result) => (result.characterId ? [result.characterId] : [])));
    // The import closes by itself and says what came in; the setup under it is still open.
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: `Imported "${name}"` })).toBeVisible({
      timeout: 20_000,
    });
    if (testInfo.project.name === "desktop-chromium") {
      await page.screenshot({ path: testInfo.outputPath("import-over-setup.png") });
    }
    await expect(importWindow).toHaveCount(0);

    // The wizard stayed open on Party, the card is in the party picker, and the name typed earlier is kept.
    await expect(wizard.getByRole("heading", { level: 4 }).first()).toHaveText("Party");
    await chooseCharacter(page, wizard.getByRole("button", { name: "Choose a character" }), "Characters", name);
    await expect(wizard.getByText("Party members (1 selected)", { exact: true })).toBeVisible();
    await wizard.getByRole("button", { name: "Back", exact: true }).click();
    // Back leaves the step on screen, so a second press waits for the step before it, as stepTo does for Next.
    await expect(wizard.getByRole("heading", { level: 4 }).first()).toHaveText("World");
    await wizard.getByRole("button", { name: "Back", exact: true }).click();
    await expect(gameName).toHaveValue("The Ashen Choir");
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    for (const id of importedIds) await request.delete(`/api/characters/${id}`);
  }
});

test("Start game starts the game, and the starting widgets sheet is optional", async ({ page, request }, testInfo) => {
  const chat = (await (
    await request.post("/api/chats", { data: { name: "Starting widgets", mode: "game", characterIds: [] } })
  ).json()) as { id: string };
  try {
    expect(
      (
        await request.patch(`/api/chats/${chat.id}/metadata`, {
          data: {
            gameId: chat.id,
            gameSessionStatus: "ready",
            gameIntroPresented: false,
            gameWorldOverview: "A new adventure.",
            enableAgents: false,
            gameImageAutoGenerationEnabled: false,
            gameBackgroundAutoGenerationEnabled: false,
          },
        })
      ).ok(),
    ).toBeTruthy();
    const widgets = [
      {
        id: "party-health",
        type: "gauge",
        label: "Party health",
        position: "hud_left",
        config: { startingValue: 20, value: 20, max: 100 },
      },
    ];
    expect((await request.put(`/api/game/${chat.id}/widgets`, { data: { widgets } })).ok()).toBeTruthy();

    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["game"],
      theme: testInfo.project.name === "desktop-chromium" ? "light" : "dark",
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id: chat.id, version },
    );
    const starts: string[] = [];
    await page.route("**/api/game/start", async (route) => {
      starts.push(route.request().postData() ?? "");
      await route.fulfill({ json: { alreadyStarted: true } });
    });
    await page.goto("/");
    const start = page.getByRole("button", { name: "Start game", exact: true });
    const review = page.getByRole("button", { name: "Review starting widgets", exact: true });
    await expect(start).toHaveCount(1);
    await expect(review).toBeVisible();

    // Reviewing is asked for: the sheet is then the one Start game on screen.
    await review.click();
    const sheet = page.getByRole("dialog", { name: "Review starting widgets" });
    await waitForPickerWindow(sheet);
    await expect(start).toHaveCount(1);
    await expect(sheet.getByRole("button", { name: "Start game", exact: true })).toBeVisible();
    if (testInfo.project.name === "desktop-chromium") {
      await page.screenshot({ path: testInfo.outputPath("starting-widgets-sheet.png") });
    }
    await sheet.getByRole("button", { name: "Back", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect(review).toBeVisible();

    // Start game itself starts the game, with no sheet in between.
    await start.click();
    await expect.poll(() => starts.length).toBe(1);
    expect(JSON.parse(starts[0]!)).toMatchObject({ chatId: chat.id });
    await expect(sheet).toHaveCount(0);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
  }
});

/** A field's text and box, next to those of a plain field with only the shared class. */
async function expectSharedLook(field: Locator, size: "regular" | "compact") {
  const [own, shared] = await field.evaluate((element, size) => {
    // The wizard focuses its first field, which fades to the focus colour: compare fields at rest.
    (document.activeElement as HTMLElement | null)?.blur();
    for (const animation of element.getAnimations()) animation.finish();
    const look = (each: Element) => {
      const style = getComputedStyle(each);
      return {
        font: style.fontFamily,
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        radius: style.borderRadius,
        border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
        background: style.backgroundColor,
        // Rows of small fields line up with their buttons, and longer text sets its own height.
        minHeight: each.tagName === "INPUT" && size === "regular" ? style.minHeight : null,
      };
    };
    const plain = document.createElement(element.tagName);
    plain.className = size === "compact" ? "mari-chrome-field mari-chrome-field--compact" : "mari-chrome-field";
    element.after(plain);
    const looks = [look(element), look(plain)];
    plain.remove();
    return looks;
  }, size);
  expect(own).toEqual(shared);
}

/** Replaces what `mountForm` mounted before with one game form on its own, over the page and its dialogs. */
async function mountForm(page: Page, component: string, props: Record<string, unknown>): Promise<Locator> {
  await page.evaluate(
    async ({ component, props }) => {
      const module = await import(`/src/components/game/${component}.tsx`);
      const dependencyUrl = window.__viteFixtureDependencyUrl;
      const { default: React } = await import(dependencyUrl("react"));
      const { default: ReactDOM } = await import(dependencyUrl("react-dom_client"));
      const { QueryClient, QueryClientProvider } = await import(dependencyUrl("@tanstack_react-query"));
      document.getElementById("game-form")?.remove();
      const container = document.createElement("div");
      container.id = "game-form";
      container.style.cssText = "position:fixed;inset:0;z-index:2147483647;overflow:auto;background:var(--background)";
      document.body.append(container);
      const noop = () => {};
      ReactDOM.createRoot(container).render(
        React.createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          React.createElement(module[component], { onChange: noop, onClose: noop, onSave: noop, ...props }),
        ),
      );
    },
    { component, props },
  );
  return page.locator("#game-form");
}

test("the fields of game forms share one look", async ({ page }, testInfo) => {
  const wizard = await mountWizard(page, testInfo, Promise.resolve());
  await expectSharedLook(wizard.getByPlaceholder("Name your adventure..."), "regular");
  await expectSharedLook(wizard.locator("[data-connection-value]").first(), "regular");
  await stepTo(wizard, "World");
  await expectSharedLook(wizard.getByPlaceholder("Add custom genre…"), "regular");
  await wizard.getByText("Edit rating guidelines", { exact: true }).click();
  await expectSharedLook(wizard.getByRole("textbox", { name: "Edit rating guidelines", exact: true }), "regular");
  await stepTo(wizard, "Goals");
  await expectSharedLook(wizard.getByPlaceholder("What do you want to achieve?"), "regular");

  const sheet = await mountForm(page, "GameCharacterSheet", {
    card: {
      title: "Ada",
      gameCard: {
        shortDescription: "Keeps the marsh road.",
        class: "Warden",
        abilities: [],
        strengths: [],
        weaknesses: [],
        extra: {},
        rpgStats: { attributes: [{ name: "STR", value: 12 }], hp: { value: 20, max: 24 } },
      },
    },
  });
  await sheet.getByRole("button", { name: "Edit card", exact: true }).click();
  await expectSharedLook(sheet.getByPlaceholder("Class or role"), "regular");
  await expectSharedLook(sheet.locator("textarea").first(), "regular");
  await expectSharedLook(sheet.locator('input[type="number"], input[inputmode="numeric"]').first(), "regular");

  const widgets = await mountForm(page, "GameWidgetSetupEditor", {
    widgets: [
      {
        id: "health",
        type: "gauge",
        label: "Party health",
        icon: "♥",
        position: "hud_left",
        config: { value: 20, max: 100 },
      },
    ],
  });
  await expectSharedLook(widgets.getByLabel("Label", { exact: true }), "compact");
  await expectSharedLook(widgets.getByRole("combobox", { name: "Side", exact: true }), "compact");
  await expectSharedLook(widgets.getByLabel("Max", { exact: true }), "compact");
});

test("the texts of a game widget stay as typed, and are cleaned with the setup (#12254)", async ({
  page,
}, testInfo) => {
  const wizard = await mountWizard(page, testInfo, Promise.resolve());
  await stepTo(wizard, "Features");
  const customWidgets = wizard.getByRole("button", { name: /^Custom HUD widgets/ });
  if ((await customWidgets.getAttribute("aria-pressed")) !== "true") await customWidgets.click();
  await wizard.getByRole("button", { name: /^Build widget setup/ }).click();

  /** Types over what a field holds, key by key, and expects every key in it. */
  const type = async (field: Locator, text: string) => {
    await field.fill("");
    await expect(field).toHaveValue("");
    await field.pressSequentially(text);
    await expect(field).toHaveValue(text);
  };
  const label = wizard.getByLabel("Label", { exact: true });
  const chooseType = async (name: string) => {
    await wizard.getByRole("combobox", { name: "Type", exact: true }).last().click();
    await page.getByRole("button", { name, exact: true }).click();
  };
  await type(label, "Ori's health ");
  await chooseType("Stat block");
  await type(wizard.getByPlaceholder("Stat", { exact: true }), "Iron will ");
  await type(wizard.getByPlaceholder("Value", { exact: true }), "very high ");
  await chooseType("List");
  await type(wizard.getByRole("textbox", { name: "Items", exact: true }), "find the key\n open the old gate ");
  await chooseType("Inventory grid");
  await type(wizard.getByRole("textbox", { name: "Contents", exact: true }), "iron sword\n old lantern \n");

  // What the game gets has no spaces around a text, and an empty label is the type's name.
  await wizard.getByRole("button", { name: "Add", exact: true }).click();
  await label.last().fill("");
  await expect(label.last()).toHaveValue("");
  await stepTo(wizard, "GM");
  await wizard.getByRole("button", { name: "Create world", exact: true }).click();
  const widgets = await page.evaluate(
    () =>
      (
        window as unknown as {
          gameSetup: { customHudWidgets: { label: string; config: { contents?: { name: string }[] } }[] };
        }
      ).gameSetup.customHudWidgets,
  );
  expect(widgets.map((widget) => widget.label)).toEqual(["Ori's health", "Progress bar"]);
  expect(widgets[0]!.config.contents?.map((item) => item.name)).toEqual(["iron sword", "old lantern"]);
});
