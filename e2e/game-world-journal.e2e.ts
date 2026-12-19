import { SILENT_AUDIO_DATA_URI } from "../packages/client/src/lib/silent-audio.js";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { WORLD_GENERATOR_VERSION, WORLD_STARTER_KITS, parseWorldKit } from "@marinara-engine/shared";
import { openGame } from "./game-ruleset-fight-fixture.js";
import { openChatTool } from "./chat-settings-tools.js";

/**
 * The World tab, on screen: a world game's journal shows where the party is, its standing
 * and its deeds, as the replies have left the world.
 */

const parsedKit = parseWorldKit(WORLD_STARTER_KITS.find((kit) => kit.id === "high_fantasy")!);
if (!parsedKit.ok) throw new Error("The high fantasy kit does not read");
const kit = parsedKit.kit;
const brief = {
  briefVersion: 1 as const,
  premise: "The old king is dying and the river provinces quarrel over the succession.",
  places: [
    { name: "Aldmark", layer: "realm", tags: [] },
    { name: "The Fenlands", layer: "province", parent: "Aldmark", tags: [] },
    { name: "Hollin", layer: "settlement", parent: "The Fenlands", size: "village", tags: [], start: true as const },
    { name: "Thornmere", layer: "settlement", parent: "The Fenlands", size: "city", tags: ["port"] },
  ],
  placeNames: [{ culture: kit.cultures[0]!.id, names: ["Ashby", "Wending", "Calder", "Ravel", "Brennock", "Sallow"] }],
  groups: [{ name: "The Reed Wardens", kind: kit.groupKinds[0]!.id, seat: "Hollin" }],
  peopleNames: [] as Array<{ culture: string; given: string[]; family: string[]; order: "given-family" }>,
  events: [],
};

/** The Session window's journal, opened from its bubble (or the phone's Chat tools menu). */
async function openJournal(page: Page) {
  await expect(
    page.locator('.mari-window-bubble[data-window="control:session"], [data-chat-tools-menu-button]').first(),
  ).toBeVisible({ timeout: 40_000 });
  const session = await openChatTool(page, "control:session");
  await session.getByRole("button", { name: "Journal", exact: true }).click();
}

/** Two games that both met a Mira, each with one other NPC: Oren in the first, Tamsin in the second. */
async function twoGamesWithMira(request: APIRequestContext) {
  const ids: string[] = [];
  for (const other of ["Oren", "Tamsin"]) {
    const created = await request.post("/api/chats", {
      data: { name: `Mira and ${other}`, mode: "game", characterIds: [] },
    });
    expect(created.ok()).toBeTruthy();
    const chatId = ((await created.json()) as { id: string }).id;
    ids.push(chatId);
    const npc = (name: string) => ({
      id: `${name.toLowerCase()}-${chatId}`,
      name,
      description: `${name}, met in the ${other} game.`,
      descriptionSource: "model",
      location: "",
      reputation: 0,
      notes: [],
    });
    const meta = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameId: `npc-looks-${chatId}`,
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
        gameNpcs: [npc("Mira"), npc(other)],
      },
    });
    expect(meta.ok(), await meta.text()).toBeTruthy();
    const said = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: `Mira waits by the gate with ${other}.` },
    });
    expect(said.ok()).toBeTruthy();
  }
  return ids as [string, string];
}

const journalOf = (page: Page) => page.locator('[data-game-section="journal"]');

/** Opens the other game, waits for its NPCs, then shows the Journal's NPCs tab again. */
async function switchToGame(page: Page, chatId: string, npcName: string) {
  await page.evaluate(async (id) => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setActiveChatId(id);
  }, chatId);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { useGameModeStore } = await import("/src/stores/game-mode.store.ts" as string);
        const state = useGameModeStore.getState();
        return [state.activeSessionChatId, ...state.npcs.map((npc: { name: string }) => npc.name)];
      }),
    )
    .toEqual([chatId, "Mira", npcName]);
  if (!(await journalOf(page).isVisible())) await openJournal(page);
  await journalOf(page).getByRole("button", { name: "NPCs", exact: true }).click();
}

/** Opens Mira's look (first in the NPCs tab) and writes one. */
async function writeMiraLook(page: Page, look: string) {
  const journal = journalOf(page);
  await journal.getByRole("button", { name: "Edit image appearance" }).first().click();
  await journal.locator("textarea").fill(look);
}

/**
 * The first game's Journal on its NPCs tab. The second game was open first with its Session window showing, so
 * the window (and the Journal in it) stays open when the player goes back to the second game.
 */
async function openFirstGameNpcs(page: Page, [first, second]: [string, string]) {
  await openGame(page, second);
  await openJournal(page);
  await switchToGame(page, first, "Oren");
}

type SavedNpc = { name: string; imageAppearance?: string; avatarUrl?: string; ttsVoice?: { id: string } };

/** Each NPC the server has for a game, by name, with its look (or what `pick` reads). */
async function savedNpcs(
  request: APIRequestContext,
  chatId: string,
  pick: (npc: SavedNpc) => unknown = (npc) => npc.imageAppearance ?? null,
) {
  const metadata = ((await (await request.get(`/api/chats/${chatId}`)).json()) as { metadata: unknown }).metadata;
  const meta = (typeof metadata === "string" ? JSON.parse(metadata) : metadata) as { gameNpcs?: SavedNpc[] };
  return (meta.gameNpcs ?? []).map((npc) => [npc.name, pick(npc)]);
}

test("an NPC look being written stays with its own game when the player opens another", async ({ page, request }) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    await openFirstGameNpcs(page, [first, second]);
    await writeMiraLook(page, "Silver braid, eyepatch");

    // The other game's Mira has no look being written, so its Save cannot write the first game's draft.
    await switchToGame(page, second, "Tamsin");
    await expect(journalOf(page).getByText("Tamsin", { exact: true })).toBeVisible();
    await expect(journalOf(page).locator("textarea")).toHaveCount(0);
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

test("a look saved after the player opened another game leaves that game's NPCs alone", async ({ page, request }) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    // The first game's save is held until the player is in the second game.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let saving!: () => void;
    const sent = new Promise<void>((resolve) => (saving = resolve));
    await page.route(`**/api/chats/${first}/metadata`, async (route) => {
      const body = route.request().postDataJSON() as { gameNpcs?: unknown } | null;
      if (route.request().method() === "PATCH" && body?.gameNpcs) {
        saving();
        await held;
      }
      await route.continue();
    });
    await openFirstGameNpcs(page, [first, second]);
    const journal = journalOf(page);
    await writeMiraLook(page, "Silver braid, eyepatch");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await sent;
    // Nothing typed while it saves can be lost when the box closes.
    await expect(journal.locator("textarea")).toBeDisabled();

    await switchToGame(page, second, "Tamsin");
    const answered = page.waitForResponse(
      (response) => response.url().endsWith(`/api/chats/${first}/metadata`) && response.request().method() === "PATCH",
    );
    release();
    await answered;
    // The first game keeps its save.
    await expect
      .poll(() => savedNpcs(request, first))
      .toEqual([
        ["Mira", "Silver braid, eyepatch"],
        ["Oren", null],
      ]);

    // The second game still lists its own NPCs, and its own save keeps Tamsin.
    await expect(journal.getByText("Tamsin", { exact: true })).toBeVisible();
    await expect(journal.getByText("Oren", { exact: true })).toHaveCount(0);
    await writeMiraLook(page, "Red hood");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(() => savedNpcs(request, second))
      .toEqual([
        ["Mira", "Red hood"],
        ["Tamsin", null],
      ]);
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

/** Holds a game's first save of its NPC list until `release()`; `answered` settles once the server has saved it. */
async function holdFirstNpcListSave(page: Page, chatId: string) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let markSent!: () => void;
  const sent = new Promise<void>((resolve) => (markSent = resolve));
  let markAnswered!: () => void;
  const answered = new Promise<void>((resolve) => (markAnswered = resolve));
  let saves = 0;
  await page.route(`**/api/chats/${chatId}/metadata`, async (route) => {
    const body = route.request().postDataJSON() as { gameNpcs?: unknown } | null;
    if (route.request().method() !== "PATCH" || !body?.gameNpcs || saves++ > 0) return route.continue();
    markSent();
    await held;
    await route.fulfill({ response: await route.fetch() });
    markAnswered();
  });
  return { sent, release, answered };
}

test("two NPC looks saved while the first is still saving both stay", async ({ page, request }) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    const miraSave = await holdFirstNpcListSave(page, first);
    await openFirstGameNpcs(page, [first, second]);
    const journal = journalOf(page);
    await writeMiraLook(page, "Silver braid, eyepatch");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await miraSave.sent;

    // Another tab and back: Mira's look is still saving, and no other look can be saved meanwhile.
    await journal.getByRole("button", { name: "Timeline", exact: true }).click();
    await journal.getByRole("button", { name: "NPCs", exact: true }).click();
    await expect(journal.locator("textarea")).toHaveValue("Silver braid, eyepatch");
    await expect(journal.locator("textarea")).toBeDisabled();
    await expect(journal.getByRole("button", { name: "Edit image appearance" }).last()).toBeDisabled();

    // Session History and back opens a new Journal, where Oren's look is saved before Mira's is.
    const session = page.locator('.mari-window[data-window="control:session"]');
    await session.getByRole("button", { name: "Session History", exact: true }).click();
    await session.getByRole("button", { name: "Journal", exact: true }).click();
    await journal.getByRole("button", { name: "NPCs", exact: true }).click();
    await journal.getByRole("button", { name: "Edit image appearance" }).last().click();
    await journal.locator("textarea").fill("Grey beard, a ferryman's pole");
    const orenSaved = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/chats/${first}/metadata`) &&
        response.request().method() === "PATCH" &&
        (response.request().postData() ?? "").includes("Grey beard"),
    );
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    miraSave.release();
    await Promise.all([miraSave.answered, orenSaved]);

    await expect
      .poll(() => savedNpcs(request, first))
      .toEqual([
        ["Mira", "Silver braid, eyepatch"],
        ["Oren", "Grey beard, a ferryman's pole"],
      ]);
    await expect(journal.getByText("Image appearance: Silver braid, eyepatch")).toBeVisible();
    await expect(journal.getByText("Image appearance: Grey beard, a ferryman's pole")).toBeVisible();
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

test("an NPC removed while a look is saving stays removed", async ({ page, request }) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    const miraSave = await holdFirstNpcListSave(page, first);
    await openFirstGameNpcs(page, [first, second]);
    const journal = journalOf(page);
    await writeMiraLook(page, "Silver braid, eyepatch");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await miraSave.sent;

    // Oren goes while Mira's look is saving, and the look's late answer brings him back nowhere.
    await journal.getByRole("button", { name: "Remove this NPC from the journal" }).last().click();
    miraSave.release();
    await miraSave.answered;
    await expect.poll(() => savedNpcs(request, first)).toEqual([["Mira", "Silver braid, eyepatch"]]);
    await expect(page.getByText("Oren removed from the NPC journal")).toBeVisible();
    await expect(journal.getByText("Oren", { exact: true })).toHaveCount(0);
    await expect(journal.getByText("Image appearance: Silver braid, eyepatch")).toBeVisible();
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

/** A one-pixel PNG, as an uploaded portrait. */
const portraitPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("a portrait uploaded after the player opened another game leaves that game's NPCs alone", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    // The first game's upload is held until the player is in the second game.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => (markSent = resolve));
    await page.route(`**/api/avatars/npc/${first}`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      markSent();
      await held;
      await route.continue();
    });
    await openFirstGameNpcs(page, [first, second]);
    const journal = journalOf(page);
    const chooser = page.waitForEvent("filechooser");
    await journal.getByTitle("Upload or replace NPC portrait").first().click();
    await (await chooser).setFiles({ name: "mira.png", mimeType: "image/png", buffer: portraitPng });
    await sent;

    await switchToGame(page, second, "Tamsin");
    release();
    await expect(page.getByText("Mira portrait updated.")).toBeVisible();
    const hasFirstPortrait = (npc: SavedNpc) => npc.avatarUrl?.startsWith(`/api/avatars/npc/${first}/`) ?? false;
    await expect
      .poll(() => savedNpcs(request, first, hasFirstPortrait))
      .toEqual([
        ["Mira", true],
        ["Oren", false],
      ]);

    // The second game's Mira has no portrait, on screen or in its next save.
    await expect(journal.getByRole("img", { name: "Mira" })).toHaveCount(0);
    await writeMiraLook(page, "Red hood");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(() => savedNpcs(request, second, (npc) => [npc.imageAppearance ?? null, npc.avatarUrl ?? null]))
      .toEqual([
        ["Mira", ["Red hood", null]],
        ["Tamsin", [null, null]],
      ]);
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

test("a voice picked while an NPC look saves and a removal waits keeps the look and the removal", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const [first, second] = await twoGamesWithMira(request);
  try {
    // Voices on, with two to pick from.
    const config = (await (await request.get("/api/tts/config")).json()) as Record<string, unknown>;
    await page.route("**/api/tts/config", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { ...config, enabled: true, source: "openai", connectionId: "" } })
        : route.continue(),
    );
    await page.route("**/api/tts/voices**", (route) =>
      route.fulfill({ json: { voices: ["alloy", "nova"], fromProvider: false } }),
    );
    const miraSave = await holdFirstNpcListSave(page, first);
    await openFirstGameNpcs(page, [first, second]);
    const journal = journalOf(page);
    await writeMiraLook(page, "Silver braid, eyepatch");
    await journal.getByRole("button", { name: "Save", exact: true }).click();
    await miraSave.sent;

    // Oren's removal waits behind Mira's look, and Mira's voice is picked meanwhile. Each of the three saves to the
    // list the one before it left, so none undoes another.
    await journal.getByRole("button", { name: "Remove this NPC from the journal" }).last().click();
    await journal
      .getByRole("button", { name: /^Voice: / })
      .first()
      .click();
    await journal.getByRole("combobox", { name: "Voice for Mira" }).click();
    await page.getByRole("option", { name: "nova", exact: true }).click();
    await expect(journal.getByText("Voice: nova")).toBeVisible();
    // The voice saves last; the removal's save, also after the look, is the one that sends the journal.
    const voiceSaved = page.waitForResponse((response) => {
      const body = response.request().postData() ?? "";
      return (
        response.url().endsWith(`/api/chats/${first}/metadata`) &&
        response.request().method() === "PATCH" &&
        body.includes('"nova"') &&
        !body.includes('"gameJournal"')
      );
    });
    miraSave.release();
    await Promise.all([miraSave.answered, voiceSaved]);

    await expect
      .poll(() => savedNpcs(request, first, (npc) => [npc.imageAppearance ?? null, npc.ttsVoice?.id ?? null]))
      .toEqual([["Mira", ["Silver braid, eyepatch", "nova"]]]);
    await expect(page.getByText("Oren removed from the NPC journal")).toBeVisible();
    await expect(journal.getByText("Oren", { exact: true })).toHaveCount(0);
    await expect(journal.getByText("Image appearance: Silver braid, eyepatch")).toBeVisible();
    await expect(journal.getByText("Voice: nova")).toBeVisible();
  } finally {
    for (const id of [first, second]) await request.delete(`/api/chats/${id}`);
  }
});

test("NPC saves answered while the Session window's first layout save waits leave the window open", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const created = await request.post("/api/chats", {
    data: { name: "Mira at the gate", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chatId = ((await created.json()) as { id: string }).id;
  try {
    const meta = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameId: `layout-queue-${chatId}`,
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
        gameNpcs: [
          {
            id: `mira-${chatId}`,
            name: "Mira",
            description: "Keeps the gate.",
            descriptionSource: "model",
            location: "",
            reputation: 0,
            notes: [],
          },
        ],
      },
    });
    expect(meta.ok(), await meta.text()).toBeTruthy();
    const said = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: "[Mira]: The gate stays shut tonight." },
    });
    expect(said.ok()).toBeTruthy();

    // Mira's first portrait save is held, and the window layout save once it is sent: its answer would hide the bug.
    const miraSave = await holdFirstNpcListSave(page, chatId);
    let releaseLayout!: () => void;
    const layoutHeld = new Promise<void>((resolve) => (releaseLayout = resolve));
    let markLayoutSent!: () => void;
    const layoutSent = new Promise<void>((resolve) => (markLayoutSent = resolve));
    await page.route(`**/api/chats/${chatId}/metadata`, async (route) => {
      const body = route.request().postDataJSON() as { windowLayout?: unknown } | null;
      if (route.request().method() === "PATCH" && body?.windowLayout) {
        markLayoutSent();
        await layoutHeld;
      }
      await route.fallback();
    });

    await openGame(page, chatId);
    const narration = page.locator('[data-component="GameNarration.ActivePanel"]');
    await expect(narration).toContainText("The gate stays shut tonight.", { timeout: 30_000 });
    // Two portraits from Mira's line: the first one's save is held, the second one's waits behind it.
    const uploadPortrait = async () => {
      const chooser = page.waitForEvent("filechooser");
      await narration.getByTitle("Upload or replace NPC portrait").first().click();
      await (await chooser).setFiles({ name: "mira.png", mimeType: "image/png", buffer: portraitPng });
    };
    await uploadPortrait();
    await miraSave.sent;
    const secondUpload = page.waitForResponse(
      (response) => response.url().includes(`/api/avatars/npc/${chatId}`) && response.request().method() === "POST",
    );
    await uploadPortrait();
    await secondUpload;

    // The game has no layout saved yet. Opening the Session window saves one, queued behind both portrait saves.
    await openJournal(page);
    const journal = journalOf(page);
    await journal.getByRole("button", { name: "NPCs", exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(async (id) => {
          const { queryClient } = await import("/src/lib/query-client.ts" as string);
          const chat = queryClient.getQueryData(["chats", "detail", id]) as
            { metadata?: { windowLayout?: { windows?: Record<string, { minimized?: boolean }> } | null } } | undefined;
          return chat?.metadata?.windowLayout?.windows?.["control:session"]?.minimized ?? null;
        }, chatId),
      )
      .toBe(false);

    // Both portrait saves are answered, with the layout the server has (none), while the layout save waits.
    miraSave.release();
    await layoutSent;
    const session = page.locator('.mari-window[data-window="control:session"]');
    await expect(session).toBeVisible();
    await expect(journal.getByText("Mira", { exact: true })).toBeVisible();

    const layoutAnswered = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/chats/${chatId}/metadata`) &&
        (response.request().postData() ?? "").includes('"windowLayout"'),
    );
    releaseLayout();
    await layoutAnswered;
    await expect
      .poll(async () => {
        const metadata = ((await (await request.get(`/api/chats/${chatId}`)).json()) as { metadata: unknown }).metadata;
        const saved = (typeof metadata === "string" ? JSON.parse(metadata) : metadata) as {
          windowLayout?: { windows?: Record<string, { minimized?: boolean }> } | null;
        };
        return saved.windowLayout?.windows?.["control:session"]?.minimized ?? null;
      })
      .toBe(false);
    const hasPortrait = (npc: SavedNpc) => npc.avatarUrl?.startsWith(`/api/avatars/npc/${chatId}/`) ?? false;
    await expect.poll(() => savedNpcs(request, chatId, hasPortrait)).toEqual([["Mira", true]]);
    await expect(session).toBeVisible();
    await expect(journal.getByText("Mira", { exact: true })).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chatId}`);
  }
});

test("a world game's journal has a World tab with where the party is, its standing and its deeds", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const created = await request.post("/api/chats", { data: { name: "World journal", mode: "game", characterIds: [] } });
  expect(created.ok()).toBeTruthy();
  const chatId = ((await created.json()) as { id: string }).id;
  try {
    const meta = await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameId: `world-journal-${chatId}`,
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
        gameWorldKit: kit,
        gameWorld: { seed: 20261002, generatorVersion: WORLD_GENERATOR_VERSION, grounding: "expand", brief },
      },
    });
    expect(meta.ok(), await meta.text()).toBeTruthy();
    // The replies as the Engine answered them: the party in Hollin, an alliance there, then a move.
    for (const content of [
      'Mist lies on the reeds around Hollin. [place: name="Hollin" result="ok"]',
      'The wardens cheer. [world: deed="ally" group="The Reed Wardens" result="ok"] [world: deed="improve" place="Hollin" note="mended the dikes" result="ok"]',
      'The boat noses into Thornmere. [place: name="Thornmere" result="ok"]',
    ]) {
      expect((await request.post(`/api/chats/${chatId}/messages`, { data: { role: "assistant", content } })).ok()).toBe(
        true,
      );
    }
    await openGame(page, chatId);
    await openJournal(page);
    await page.getByRole("button", { name: "World", exact: true }).click();

    const where = page.getByRole("heading", { name: "Where you are" });
    await expect(where).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/^Thornmere › The Fenlands › Aldmark/u)).toBeVisible();
    await expect(page.getByText("The Reed Wardens", { exact: true })).toBeVisible();
    // One alliance while the party is unknown counts for half: on good terms, not yet trusted.
    await expect(page.getByText("On good terms", { exact: true })).toBeVisible();
    await expect(page.getByText(/mended the dikes/u)).toBeVisible();
    await expect(page.getByRole("heading", { name: "The past" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("world-tab.png") });
  } finally {
    await request.delete(`/api/chats/${chatId}`);
  }
});

test("a game without a world can be given one from its World tab, only when the player asks", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const created = await request.post("/api/chats", { data: { name: "No world", mode: "game", characterIds: [] } });
  expect(created.ok()).toBeTruthy();
  const chatId = ((await created.json()) as { id: string }).id;
  try {
    await request.patch(`/api/chats/${chatId}/metadata`, {
      data: {
        gameId: `no-world-${chatId}`,
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
      },
    });
    await request.post(`/api/chats/${chatId}/messages`, { data: { role: "assistant", content: "Rain on the road." } });
    await openGame(page, chatId);
    await openJournal(page);
    // The World tab offers a world; nothing changes until the player takes it.
    await page.getByRole("button", { name: "World", exact: true }).click();
    const open = page.getByRole("button", { name: "Make a world for this game", exact: true });
    await expect(open).toBeVisible();
    const metaOf = async () => {
      const metadata = ((await (await request.get(`/api/chats/${chatId}`)).json()) as { metadata: unknown }).metadata;
      return (typeof metadata === "string" ? JSON.parse(metadata) : metadata) as Record<string, any>;
    };
    expect((await metaOf()).gameWorld).toBeUndefined();
    await open.click();
    await page.getByRole("button", { name: new RegExp(`^${kit.label}`) }).click();
    await page.getByRole("checkbox", { name: /Make a world/ }).check();
    await page.screenshot({ path: testInfo.outputPath("make-world.png") });
    await page.getByRole("button", { name: "Give the game this world", exact: true }).click();
    await expect(page.getByText("The game has a world now.")).toBeVisible();
    const meta = await metaOf();
    expect([meta.gameWorldKit.id, meta.gameWorld.generatorVersion]).toEqual([kit.id, WORLD_GENERATOR_VERSION]);
    // The World tab is the world's now.
    await expect(page.getByRole("heading", { name: "Where you are" })).toBeVisible({ timeout: 20_000 });
  } finally {
    await request.delete(`/api/chats/${chatId}`);
  }
});

async function createVoicedGame(request: APIRequestContext, reuseChatId?: string) {
  const created = await request.post("/api/game/create", {
    data: {
      name: "Two narrators",
      chatId: reuseChatId,
      setupConfig: {
        genre: "Fantasy",
        setting: "An amber coast",
        tone: "Heroic",
        difficulty: "normal",
        gmMode: "standalone",
        partyCharacterIds: [],
        gameStyle: "classic",
        gmVoice: reuseChatId ? undefined : { id: "ember", source: "storyteller" },
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { sessionChat, gameId } = await created.json();
  return { id: sessionChat.id as string, gameId: gameId as string };
}

test("reusing a chat without a GM voice resets narration to the global choice", async ({ request }) => {
  const { id } = await createVoicedGame(request);
  try {
    expect((await createVoicedGame(request, id)).id).toBe(id);
    const chat = await (await request.get(`/api/chats/${id}`)).json();
    const meta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata;
    expect(meta.gameGmVoice).toBeNull();
  } finally {
    await request.delete(`/api/chats/${id}`);
  }
});

test("the next session inherits the current GM voice instead of the original setup voice", async ({ request }) => {
  const { id, gameId } = await createVoicedGame(request);
  let nextId: string | undefined;
  try {
    const currentVoice = { id: "nova", source: "storyteller" };
    const patch = await request.patch(`/api/chats/${id}/metadata`, {
      data: { gameSessionStatus: "concluded", gameGmVoice: currentVoice },
    });
    expect(patch.ok(), await patch.text()).toBeTruthy();
    const next = await request.post("/api/game/session/start", { data: { gameId } });
    expect(next.ok(), await next.text()).toBeTruthy();
    const { sessionChat } = await next.json();
    nextId = sessionChat.id;
    expect(nextId).not.toBe(id);
    const meta = typeof sessionChat.metadata === "string" ? JSON.parse(sessionChat.metadata) : sessionChat.metadata;
    expect(meta.gameGmVoice).toEqual(currentVoice);
  } finally {
    if (nextId && nextId !== id) await request.delete(`/api/chats/${nextId}`);
    await request.delete(`/api/chats/${id}`);
  }
});

test("GM voice in the Journal previews and changes the narrator on the narrator's own connection", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const { id } = await createVoicedGame(request);
  try {
    const patch = await request.patch(`/api/chats/${id}/metadata`, {
      data: {
        gameSessionStatus: "active",
        gameIntroPresented: true,
        gameImageAutoGenerationEnabled: false,
        enableAgents: false,
        enableTools: false,
      },
    });
    expect(patch.ok(), await patch.text()).toBeTruthy();
    const line = "The cloud bank reaches the shore.";
    const said = await request.post(`/api/chats/${id}/messages`, { data: { role: "assistant", content: line } });
    expect(said.ok()).toBeTruthy();
    let autoplayGame = false;
    const config = await (await request.get("/api/tts/config")).json();
    await page.route("**/api/tts/config", (route) =>
      route.fulfill({
        json: {
          ...config,
          enabled: true,
          source: "elevenlabs",
          voice: "cast",
          autoplayGame,
          dialogueOnly: false,
          narratorVoiceEnabled: true,
          narratorSource: "storyteller",
          narratorSourceVoice: "alloy",
          narratorSourceIdentity: { source: "openai", baseUrl: "http://narrator/v1", model: id, voice: "alloy" },
        },
      }),
    );
    await page.route("**/api/tts/voices?connectionId=storyteller", (route) =>
      route.fulfill({ json: { voices: ["alloy", "nova", "ember"], fromProvider: false } }),
    );
    const spoken: Array<{
      voice: string;
      audioConnectionId?: string;
      campaignNarratorSource?: string;
      text: string;
      narrator?: boolean;
    }> = [];
    let releaseEmber!: () => void;
    const pendingEmber = new Promise<void>((resolve) => (releaseEmber = resolve));
    await page.route(/\/api\/tts\/(campaign\/)?speak$/, async (route) => {
      const body = route.request().postDataJSON();
      expect(new URL(route.request().url()).pathname).toBe(
        body.campaignNarratorSource ? "/api/tts/campaign/speak" : "/api/tts/speak",
      );
      spoken.push(body);
      if (spoken.length === 1) await pendingEmber;
      return route.fulfill({
        contentType: "audio/wav",
        body: Buffer.from(SILENT_AUDIO_DATA_URI.split(",")[1]!, "base64"),
      });
    });
    await openGame(page, id);
    const playCount = await page.evaluateHandle(() => {
      let count = 0;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.startsWith("blob:")) count++;
        return play.call(this);
      };
      return () => count;
    });
    const logs = page.getByRole("button", { name: "Logs", exact: true });
    const playLine = page.getByTitle("Play voice-over", { exact: true }).first();
    await logs.click({ timeout: 40000 });
    await playLine.click();
    await page.getByRole("button", { name: /Close logs/i }).click();
    await expect
      .poll(() => spoken[0])
      .toMatchObject({ text: line, voice: "ember", campaignNarratorSource: "storyteller", narrator: true });
    await openJournal(page);
    const journal = journalOf(page);
    const session = page.locator('.mari-window[data-window="control:session"]');
    const chooseVoice = async (name: string) => {
      await journal.getByRole("combobox", { name: "GM voice" }).click();
      const saved = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/chats/${id}/metadata`) &&
          (response.request().postData() ?? "").includes('"gameGmVoice"'),
      );
      await page.getByRole("option", { name, exact: true }).click();
      expect((await saved).ok()).toBeTruthy();
      await expect(journal.getByText(`GM voice: ${name}`)).toBeVisible();
    };
    await journal.getByRole("button", { name: "GM voice: ember" }).click();
    await chooseVoice("nova");
    // Changing the narrator cancels the queued play. The finished clip is still reusable on demand.
    const finished = page.waitForResponse("**/api/tts/campaign/speak");
    releaseEmber();
    await (await finished).finished();
    await chooseVoice("ember");
    await session.locator('[data-window-control="close"]').click();
    await logs.click();
    await expect(playLine).toBeEnabled();
    expect(await playCount.evaluate((read) => read())).toBe(0);
    await playLine.click();
    await expect.poll(() => playCount.evaluate((read) => read())).toBe(1);
    expect(spoken).toHaveLength(1);
    await page.getByRole("button", { name: /Close logs/i }).click();
    await openJournal(page);
    await journal.getByRole("button", { name: "GM voice: ember" }).click();
    await chooseVoice("nova");
    await journal.getByRole("button", { name: "Preview", exact: true }).click();
    await expect
      .poll(() => spoken.find((s) => s.text !== line))
      .toMatchObject({ voice: "nova", campaignNarratorSource: "storyteller", narrator: true });
    await expect(journal.getByRole("button", { name: "Preview", exact: true })).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath("voice-journal.png") });
    autoplayGame = true;
    await page.reload();
    await expect
      .poll(() => spoken.filter((s) => s.text === line), { timeout: 40000 })
      .toEqual([
        expect.objectContaining({ voice: "ember", campaignNarratorSource: "storyteller", narrator: true }),
        expect.objectContaining({ voice: "nova", campaignNarratorSource: "storyteller", narrator: true }),
      ]);
    // The Session window reopens with the saved layout and the history tab selected.
    await session.getByRole("button", { name: "Journal", exact: true }).click();
    await journal.getByRole("button", { name: "GM voice: nova" }).click();
    await journal.getByRole("button", { name: "Use global narrator" }).click();
    await expect(journal.getByText("GM voice: Automatic (alloy)")).toBeVisible();
    await expect.poll(() => spoken.filter((s) => s.text === line).at(-1)?.narrator).toBe(true);
  } finally {
    await request.delete(`/api/chats/${id}`);
  }
});
