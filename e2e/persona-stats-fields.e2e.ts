// #10479: Persona Stats fields in the Roleplay HUD. With RPG pools, Outfit and Custom fields switched on, the
// persona shows its live pools under the bars (behind a thin divider), an outfit line and its custom fields, in
// both tracker styles: the Tracker panel and the Tracker window. With the default switches none of them show,
// even when the chat holds their values.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { openEditorSection } from "./editor-sections.js";
import { ONE_THEME, prepareApp, type UIStateSeed } from "./ui-state-fixture.js";

const ALL_FIELDS_ON = {
  personaFieldsOn: ["status", "stats", "pools", "outfit", "customFields"],
  personaCustomFields: ["Reputation"],
};

async function createPersonaChat(request: APIRequestContext, personaId?: string) {
  const response = await request.post("/api/chats", {
    data: { name: "Persona fields chat", mode: "roleplay", characterIds: [], personaId },
  });
  expect(response.ok()).toBeTruthy();
  const chat = (await response.json()) as { id: string };
  const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
    data: { enableAgents: true, activeAgentIds: ["persona-stats"] },
  });
  expect(metadata.ok()).toBeTruthy();
  const state = await request.patch(`/api/chats/${chat.id}/game-state`, {
    data: {
      manual: true,
      personaStats: [{ name: "Stamina", value: 6, max: 10, color: "#22c55e" }],
      personaPools: [
        { name: "HP", value: 35, max: 100, color: "#ef4444" },
        { name: "MP", value: 120, max: 350, color: "#3b82f6" },
      ],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        activeQuests: [],
        status: "Catching her breath",
        personaOutfit: "Travel cloak over leather armor",
        personaCustomFields: [{ name: "Reputation", value: "Feared in the harbor" }],
      },
    },
  });
  expect(state.ok()).toBeTruthy();
  return chat;
}

/** Serve the real agent list with the Persona Stats switches set, so the HUD reads them as saved settings. */
async function serveFieldSettings(page: Page, settings: Record<string, unknown> | null) {
  if (!settings) return;
  await page.route("**/api/agents", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const agents = (await response.json()) as Array<Record<string, unknown>>;
    const found = agents.some((agent) => agent.type === "persona-stats");
    const next = found
      ? agents.map((agent) =>
          agent.type === "persona-stats"
            ? { ...agent, settings: { ...((agent.settings as object) ?? {}), ...settings } }
            : agent,
        )
      : [...agents, { id: "e2e-persona-stats", type: "persona-stats", name: "Persona Stats", enabled: true, settings }];
    await route.fulfill({ response, json: next });
  });
}

const prepare = (page: Page, chatId: string, ui: UIStateSeed) =>
  prepareApp(page, { chatId, ui: { chatSettingsMoveTipDismissed: true, ...ui } });

async function openTrackerPanel(page: Page, isMobile: boolean) {
  await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible({ timeout: 30_000 });
  if (isMobile) await page.locator('.mari-window-bubble[data-tracker-panel-toggle="bubble"]').click();
  const panel = page.locator('[data-component="TrackerDataSidebar"]:visible');
  await expect(panel).toBeVisible();
  return panel;
}

for (const theme of ONE_THEME) {
  test(`the Tracker panel shows the switched-on persona fields in ${theme} mode`, async ({ page, request }, info) => {
    const chat = await createPersonaChat(request);
    try {
      await serveFieldSettings(page, ALL_FIELDS_ON);
      await prepare(page, chat.id, {
        theme,
        trackerPanelEnabled: true,
        trackerPanelOpen: true,
        trackerPanelOpenByChatId: { [chat.id]: true },
      });
      await page.goto("/");
      const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
      await expect(panel.getByText("Stamina", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("MP", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Travel cloak over leather armor").filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Reputation", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Feared in the harbor").filter({ visible: true }).first()).toBeVisible();
      await panel.getByText("MP", { exact: true }).filter({ visible: true }).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`persona-fields-panel-${theme}.png`), animations: "disabled" });
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}

test("with the default switches the Tracker panel shows only the status and bars", async ({ page, request }, info) => {
  const chat = await createPersonaChat(request);
  try {
    await prepare(page, chat.id, {
      trackerPanelEnabled: true,
      trackerPanelOpen: true,
      trackerPanelOpenByChatId: { [chat.id]: true },
    });
    await page.goto("/");
    const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
    await expect(panel.getByText("Stamina", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    // Saved values stay in the chat, but switched-off fields are not shown.
    await expect(panel.getByText("Travel cloak over leather armor").filter({ visible: true })).toHaveCount(0);
    await expect(panel.getByText("Feared in the harbor").filter({ visible: true })).toHaveCount(0);
    await expect(panel.getByText("MP", { exact: true }).filter({ visible: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("persona-fields-panel-defaults.png"), animations: "disabled" });
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

for (const theme of ONE_THEME) {
  test(`the Tracker window's persona drawer shows the switched-on fields in ${theme} mode`, async ({
    page,
    request,
  }, info) => {
    test.skip(info.project.name.includes("mobile"), "the Tracker window is the desktop style");
    const chat = await createPersonaChat(request);
    try {
      await serveFieldSettings(page, ALL_FIELDS_ON);
      await prepare(page, chat.id, { theme, trackerPanelEnabled: false, trackerPanelOpen: false });
      await page.goto("/");
      const bubble = page.locator('.mari-window-bubble[data-window="trackers"]');
      await expect(bubble).toBeVisible({ timeout: 30_000 });
      await bubble.click();
      const drawer = page.locator('.mari-window[data-window="trackers"] [data-drawer="tracker-persona"]');
      await expect(drawer).toBeVisible();
      await expect(drawer.getByText("MP", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Travel cloak over leather armor" })).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Feared in the harbor" })).toBeVisible();
      await drawer.screenshot({ path: info.outputPath(`persona-fields-window-${theme}.png`), animations: "disabled" });
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}

// #11937: a persona's bar can have a minimum, a bad end, a tracking note and named ranges with their own color.
const THERMAL_COMFORT = {
  name: "Thermal Comfort",
  value: 0,
  max: 100,
  color: "#22c55e",
  min: -100,
  direction: "neutral",
  trackingNote: "-100 = freezing, +100 = overheating.",
  ranges: [
    { min: -100, max: -60, label: "Freezing", color: "#3b82f6", effect: "Shivers; numb fingers." },
    { min: -59, max: 100, label: "Fine" },
  ],
};

async function createBarsPersona(request: APIRequestContext, bars: unknown[]) {
  const response = await request.post("/api/characters/personas", {
    data: { name: "Bars persona", personaStats: { enabled: true, bars } },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { id } = (await response.json()) as { id: string };
  return {
    id,
    bars: async () => (await (await request.get(`/api/characters/personas/${id}`)).json()).personaStats.bars,
    remove: () => request.delete(`/api/characters/personas/${id}`),
  };
}

test("the persona editor saves a status bar's options and ranges", async ({ page, request }, info) => {
  const { name, value, max, color } = THERMAL_COMFORT;
  const persona = await createBarsPersona(request, [
    { name: "Spare", value, max, color },
    { name, value, max, color },
  ]);
  try {
    await prepareApp(page);
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openPersonaDetail(id);
    }, persona.id);
    await openEditorSection(page, "Game stats");
    const fold = page.getByRole("button", { name: "More options", exact: true });
    await expect(page.getByLabel("Minimum", { exact: true })).toHaveCount(0);
    // Open options go with their own bar.
    await fold.first().click();
    await expect(page.getByLabel("Minimum", { exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Remove Spare", exact: true }).click();
    await expect(fold).toHaveCount(1);
    await expect(page.getByLabel("Minimum", { exact: true })).toHaveCount(0);
    await fold.click();
    const minimum = page.getByLabel("Minimum", { exact: true });
    await minimum.fill("-100");
    await minimum.blur();
    await page.getByRole("combobox", { name: "Bad end", exact: true }).click();
    await page.getByRole("option", { name: "Neither", exact: true }).click();
    await page.getByLabel("Tracking note", { exact: true }).fill(THERMAL_COMFORT.trackingNote);

    const addRange = page.getByRole("button", { name: "Add range", exact: true });
    await addRange.click();
    const first = page.getByRole("group", { name: "-100 to 100", exact: true });
    await first.getByLabel("To", { exact: true }).fill("-60");
    await first.getByLabel("To", { exact: true }).blur();
    // The group is named after its label once it has one.
    await page.getByLabel("Label", { exact: true }).fill("Freezing");
    const freezing = page.getByRole("group", { name: "Freezing", exact: true });
    await freezing.getByLabel("Effect in the story (macros work)", { exact: true }).fill("Shivers; numb fingers.");
    await freezing.getByRole("button", { name: "Add a color", exact: true }).click();
    await addRange.click();
    await page
      .getByRole("group", { name: "-59 to 100", exact: true })
      .getByLabel("Label", { exact: true })
      .fill("Fine");
    // One that reaches the end of the bar makes room for the next.
    await addRange.click();
    await page.getByRole("button", { name: "Remove 21 to 100", exact: true }).click();
    const end = page.getByRole("group", { name: "Fine", exact: true }).getByLabel("To", { exact: true });
    await expect(end).toHaveValue("20");
    await end.fill("99.5");
    await end.blur();
    // After a fraction the next one leaves no gap.
    await addRange.click();
    await page.getByRole("button", { name: "Remove 99.5 to 100", exact: true }).click();
    if (info.project.name.includes("mobile")) {
      // The fold and everything in it.
      const small = await fold.locator("..").evaluate((options) =>
        [...options.querySelectorAll<HTMLElement>("button, input, textarea")]
          .map((control) => ({ text: control.outerHTML.slice(0, 120), box: control.getBoundingClientRect() }))
          .filter(({ box }) => box.height < 43.5 || box.width < 43.5)
          .map(({ text, box }) => `${Math.round(box.width)}x${Math.round(box.height)} ${text}`),
      );
      expect(small, "every control of the options is a full touch target").toEqual([]);
    }
    await page.locator(".mari-editor-header .mari-editor-action--save").click();
    const [cold, fine] = THERMAL_COMFORT.ranges;
    await expect.poll(persona.bars).toEqual([
      {
        ...THERMAL_COMFORT,
        ranges: [
          { ...cold, color },
          { ...fine, max: 99.5 },
        ],
      },
    ]);

    // The minimum stays below the maximum of 100, and the field shows what the bar has.
    for (const [typed, kept] of [
      ["99.5", "99.5"],
      ["100", "99.99"],
      ["250", "99.99"],
    ]) {
      await minimum.fill(typed!);
      await minimum.blur();
      await expect(minimum).toHaveValue(kept!);
    }

    // Pasted JSON is longer than the field; the colored text and the line numbers keep to the lines being edited.
    await page.getByRole("button", { name: "JSON", exact: true }).first().click();
    const json = page.getByRole("textbox", { name: "Status bars JSON", exact: true });
    await json.fill(JSON.stringify([THERMAL_COMFORT, { ...THERMAL_COMFORT, name: "Fatigue" }], null, 2));
    // WebKit leaves any textarea at its top after fill(); the next key brings the caret at the end into view.
    await json.press("Enter");
    const behind = () => json.evaluate((field) => [field.scrollTop, field.previousElementSibling!.scrollTop]);
    await expect.poll(async () => (await behind())[0]).toBeGreaterThan(0);
    await expect.poll(async () => new Set(await behind()).size, "both layers show the same lines").toBe(1);
  } finally {
    await persona.remove();
  }
});

test("the Tracker panel shows a bar's range and fills it from the card's minimum", async ({ page, request }, info) => {
  const persona = await createBarsPersona(request, [THERMAL_COMFORT]);
  const chat = await createPersonaChat(request);
  try {
    expect((await request.patch(`/api/chats/${chat.id}`, { data: { personaId: persona.id } })).ok()).toBeTruthy();
    const row = { name: "Thermal comfort", value: -80, max: 100, color: "#22c55e" };
    const saved = await request.patch(`/api/chats/${chat.id}/game-state`, {
      data: { manual: true, personaStats: [row] },
    });
    expect(saved.ok()).toBeTruthy();
    await prepare(page, chat.id, {
      trackerPanelEnabled: true,
      trackerPanelOpen: true,
      trackerPanelOpenByChatId: { [chat.id]: true },
    });
    await page.goto("/");
    const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
    await expect(panel.getByText("Freezing", { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(panel.getByText("-100 to", { exact: true }).filter({ visible: true })).toHaveCount(1);
    // -80 is a tenth of the way from -100 to 100, in the range's own color.
    const fill = panel.locator('[style*="width: 10%"]').filter({ visible: true });
    await expect(fill).toHaveCount(1);
    await expect(fill).toHaveAttribute("style", /59, 130, 246|#3b82f6/u);

    // Any maximum above the card's minimum is kept, a negative one too. One that isn't above it moves there.
    const maximum = panel.getByRole("spinbutton", { name: "Max", exact: true }).filter({ visible: true });
    const savedMaximum = async () =>
      (await (await request.get(`/api/chats/${chat.id}/game-state`)).json()).personaStats[0].max;
    for (const [typed, kept] of [
      ["-4", -4],
      ["-300", -99.99],
    ] as const) {
      await maximum.fill(typed);
      await maximum.blur();
      await expect(maximum).toHaveValue(String(kept));
      await expect.poll(savedMaximum).toBe(kept);
    }
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
    await persona.remove();
  }
});

// #11941: createPersonaChat starts the chat at Stamina 6/10; the card has since lowered its maximum and gained a bar.
test("Sync from card brings the card's bars into the chat", async ({ page, request }, info) => {
  const created = await request.post("/api/characters/personas", { data: { name: `Synced ${info.project.name}` } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: personaId } = (await created.json()) as { id: string };
  const chat = await createPersonaChat(request, personaId);
  const setBars = async (bars: Array<{ name: string; value: number; max: number; color: string }>) => {
    const saved = await request.patch(`/api/characters/personas/${personaId}`, {
      data: { personaStats: { enabled: true, bars } },
    });
    expect(saved.ok(), await saved.text()).toBeTruthy();
  };
  const savedBars = async () => (await (await request.get(`/api/chats/${chat.id}/game-state`)).json()).personaStats;
  // On a phone the message lies over the panel's buttons until it is closed.
  const expectMessage = async (text: string) => {
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close toast" }).first().click();
  };
  const stamina = { name: "Stamina", value: 5, max: 5, color: "#f97316" };
  const mana = { name: "Mana", value: 3, max: 9, color: "#3b82f6" };
  const grit = { name: "Grit", value: 1, max: 2, color: "#a855f7" };
  try {
    await setBars([stamina, mana]);
    await prepare(page, chat.id, {
      trackerPanelEnabled: true,
      trackerPanelOpen: true,
      trackerPanelOpenByChatId: { [chat.id]: true },
    });
    await page.goto("/");
    const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
    await expect(panel.getByText("Stamina", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await panel.getByRole("button", { name: "Open tracker settings", exact: true }).click();
    const sync = panel.getByRole("button", { name: "Sync from card", exact: true });
    await sync.click();
    await expectMessage("Added: Mana. Updated: Stamina.");
    await expect(panel.getByText("Mana", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    expect(await savedBars()).toEqual([stamina, mana]);
    await sync.click();
    await expectMessage("The trackers already match the cards.");

    await setBars([stamina, mana, grit]);
    await panel.getByRole("button", { name: "Open in State editor", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "State editor" });
    // The editor takes no edits until it shows the result, which would drop them. The first read after a sync is the
    // panel's, the second the editor's.
    const syncInEditor = editor.getByRole("button", { name: "Sync from card", exact: true });
    await expect(syncInEditor).toBeVisible();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let reads = 0;
    await page.route(`**/api/chats/${chat.id}/game-state`, async (route) => {
      if (++reads === 2) await held;
      await route.continue();
    });
    await syncInEditor.click();
    await expectMessage("Added: Grit.");
    await expect.poll(() => reads).toBe(2);
    await editor.getByText("Text", { exact: true }).first().click({ force: true });
    await expect(editor.getByLabel("Date", { exact: true })).toHaveCount(0);
    release();
    await editor.getByLabel("Search keys and values").fill("Grit");
    await expect(editor.getByRole("button", { name: /Grit/ }).first()).toBeVisible();
    expect(await savedBars()).toEqual([stamina, mana, grit]);
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
    await request.delete(`/api/characters/personas/${personaId}`);
  }
});

// #11940: a persona card has the character card's tracker fields, plus a note for the Persona Stats agent.
for (const kind of ["persona", "character"] as const) {
  test(`the ${kind} editor saves tracker custom fields on the card`, async ({ page, request }, info) => {
    const persona = kind === "persona";
    const name = `Tracked ${kind} ${info.project.name}`;
    const url = persona ? "/api/characters/personas" : "/api/characters";
    const created = await request.post(url, { data: persona ? { name } : { data: { name } } });
    expect(created.ok(), await created.text()).toBeTruthy();
    const { id } = (await created.json()) as { id: string };
    try {
      await prepareApp(page);
      await page.goto("/");
      await page.evaluate(
        async ({ persona, id }) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          const state = useUIStore.getState();
          (persona ? state.openPersonaDetail : state.openCharacterDetail)(id);
        },
        { persona, id },
      );
      await openEditorSection(page, "Game stats");
      const card = page.locator(".mari-editor-card").filter({ hasText: "Tracker custom fields" });
      await card.getByRole("button", { name: "Add", exact: true }).click();
      await card.getByPlaceholder("Field name").fill("Injuries");
      await card.getByPlaceholder("Initial value").fill("None");
      const note = card.getByRole("textbox", { name: "Tracking note", exact: true });
      if (persona) {
        await expect(card.getByText("Custom fields is switched on in the Persona Stats agent")).toBeVisible();
        await note.fill("Only what still hurts.");
      } else {
        // Only Persona Stats reads tracking notes.
        await expect(note).toHaveCount(0);
      }
      await page.locator(".mari-editor-header .mari-editor-action--save").click();
      await expect
        .poll(async () => {
          const row = await (await request.get(`/api/characters/${id}`)).json();
          const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
          return data.extensions.trackerCustomFieldDefaults;
        })
        .toEqual([{ name: "Injuries", value: "None", ...(persona && { trackingNote: "Only what still hurts." }) }]);
    } finally {
      await request.delete(`${url}/${id}`);
    }
  });
}
