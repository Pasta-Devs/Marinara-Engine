import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { waitForTrackerPanel } from "./topbar-navigation.js";
import { prepareApp, type UIStateSeed } from "./ui-state-fixture.js";
import { createChat as createApiChat } from "./chat-fixture.js";
import { trackPageFetches, waitForPageFetchesToSettle } from "./page-fetch-fixture.js";
import { deflateSync, crc32 } from "node:zlib";

const characterWindowId = "drawer:trackers:tracker-characters";
test.use({ reducedMotion: "reduce" });

async function createChat(request: APIRequestContext, thrumCardId?: string) {
  const chat = await createApiChat(request, {
    name: "Tracker routing and readable cards",
    mode: "roleplay",
    characterIds: thrumCardId ? [thrumCardId] : [],
    metadata: { enableAgents: true, activeAgentIds: ["character-tracker"] },
  });
  expect(
    (
      await request.patch(`/api/chats/${chat.id}/game-state`, {
        data: {
          manual: true,
          presentCharacters: [
            {
              characterId: thrumCardId ?? "thrum",
              name: "Thrum",
              emoji: "🧔",
              mood: "determined",
              appearance: "stocky dwarf with a braided beard",
              outfit: "leather apron, heavy boots, iron bracers",
              thoughts: "If I can just get my strength up, I can smash through Floor 4.",
              stats: [{ name: "HP", value: 150, max: 150 }],
              customFields: { role: "Adventurer" },
            },
            {
              characterId: "elara",
              name: "Elara",
              emoji: "🧝",
              mood: "serene",
              appearance: "tall elf with pointed ears and silver hair",
              outfit: "silk robes, silver circlet",
              thoughts: "The mana flow in this domain is peculiar.",
              stats: [{ name: "HP", value: 80, max: 80 }],
              customFields: { role: "Adventurer" },
            },
          ],
        },
      })
    ).ok(),
  ).toBeTruthy();
  return chat;
}

const prepare = (page: Page, chatId: string, ui: UIStateSeed) =>
  prepareApp(page, { chatId, ui: { appAccentPulseMode: false, ...ui } });

for (const theme of ["dark", "light"] as const) {
  test(`detached characters have one heading and readable cards that reflow (${theme})`, async ({
    page,
    request,
    isMobile,
  }, info) => {
    test.skip(isMobile, "Desktop has resizable detached tracker windows.");
    const chat = await createChat(request);
    try {
      await prepare(page, chat.id, { theme, trackerPanelEnabled: false, trackerPanelOpen: false });
      await page.goto("/");
      await page.locator('.mari-window-bubble[data-window="trackers"]').click();
      const trackers = page.locator('.mari-window[data-window="trackers"]');
      await trackers.getByRole("button", { name: "Open Present characters in its own window", exact: true }).click();
      const detached = page.locator(`.mari-window[data-window="${characterWindowId}"]`);
      await expect(detached).toBeVisible();
      await detached.locator('[data-window-control="pin"]').click();
      await trackers.getByRole("button", { name: "Close trackers", exact: true }).click();
      await page.screenshot({ path: info.outputPath(`detached-characters-${theme}.png`), animations: "disabled" });
      await expect(detached.getByText("Present characters", { exact: true })).toHaveCount(1);
      await expect(detached.getByText("stocky dwarf with a braided beard", { exact: true })).toBeVisible();
      await expect(detached.getByText("leather apron, heavy boots, iron bracers", { exact: true })).toBeVisible();
      const cards = detached.locator("article[data-tracker-size-profile]");
      await expect(cards).toHaveCount(2);
      const positions = () =>
        cards.evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect();
            return { x: box.x, y: box.y, width: box.width };
          }),
        );
      expect((await positions())[0]!.x).toBeCloseTo((await positions())[1]!.x, 0);
      const resize = detached.getByRole("button", { name: "Resize window with the arrow keys", exact: true });
      for (let step = 0; step < 12; step++) await resize.press("Shift+ArrowRight");
      await expect.poll(async () => (await positions())[1]!.x - (await positions())[0]!.x).toBeGreaterThan(250);
      expect((await positions())[0]!.y).toBeCloseTo((await positions())[1]!.y, 0);
      const overflow = await detached
        .locator("[data-tracker-character-grid]")
        .evaluate((element) => element.scrollWidth > element.clientWidth + 1);
      expect(overflow).toBe(false);
      await page.screenshot({ path: info.outputPath(`detached-characters-wide-${theme}.png`), animations: "disabled" });

      // The reused cards still edit the same persisted tracker state.
      await detached.getByText("determined", { exact: true }).click();
      const moodEditor = detached.getByRole("textbox").first();
      await moodEditor.fill("relieved");
      await moodEditor.press("Enter");
      await expect
        .poll(
          async () => (await (await request.get(`/api/chats/${chat.id}/game-state`)).json()).presentCharacters[0].mood,
        )
        .toBe("relieved");
      await detached.getByRole("button", { name: "Put back in Trackers", exact: true }).click();
      await expect(detached).toHaveCount(0);
      await page.locator('.mari-window-bubble[data-window="trackers"]').click();
      await expect(trackers.getByText("relieved", { exact: true })).toBeVisible();
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });

  // #7689: lock mode on the readable cards shows what it can lock, and a locked name is saved.
  test(`Present characters lock mode marks each field with a padlock (${theme})`, async ({
    page,
    request,
    isMobile,
  }, info) => {
    test.skip(isMobile, "Phones keep the tracker strip with its own lock buttons.");
    const chat = await createChat(request);
    try {
      await prepare(page, chat.id, { theme, trackerPanelEnabled: false, trackerPanelOpen: false });
      await page.goto("/");
      await page.locator('.mari-window-bubble[data-window="trackers"]').click();
      const trackers = page.locator('.mari-window[data-window="trackers"]');
      const badges = trackers.locator("[data-tracker-lock-badge]");
      await expect(trackers.getByRole("button", { name: "Thrum", exact: true })).toBeVisible();
      await expect(badges).toHaveCount(0);

      await trackers.getByRole("button", { name: "Enter HUD lock mode", exact: true }).click();
      const exitLockMode = trackers.getByRole("button", { name: "Exit HUD lock mode", exact: true });
      await expect(exitLockMode).toHaveAttribute("aria-pressed", "true");
      await page.mouse.move(0, 0);
      await expect(exitLockMode).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      for (const field of ["Thrum", "Thrum emoji", "determined", "stocky dwarf with a braided beard"]) {
        await expect(
          trackers
            .getByRole("button", { name: `Lock ${field}`, exact: true })
            .locator('[data-tracker-lock-badge="unlocked"]'),
        ).toBeVisible();
      }

      await trackers.getByRole("button", { name: "Lock Thrum", exact: true }).click();
      const unlockName = trackers.getByRole("button", { name: "Unlock Thrum", exact: true });
      await expect(unlockName).toHaveAttribute("aria-pressed", "true");
      await expect(unlockName.locator('[data-tracker-lock-badge="locked"]')).toBeVisible();
      await expect
        .poll(async () => (await (await request.get(`/api/chats/${chat.id}/game-state`)).json()).fieldLocks)
        .toEqual({ "characters.id:thrum.name": true });
      await page.mouse.move(0, 0);
      await trackers.screenshot({ path: info.outputPath(`characters-lock-mode-${theme}.png`), animations: "disabled" });

      await exitLockMode.click();
      await expect(trackers.getByRole("button", { name: "Enter HUD lock mode", exact: true })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await expect(badges).toHaveCount(0);
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}

test("Trackers reopens the selected panel and respects each chat's choice", async ({
  page,
  request,
  isMobile,
}, info) => {
  test.skip(isMobile, "Phone launcher and fallback widgets are covered by phone-bubbles.");
  const first = await createChat(request);
  const second = await createChat(request);
  try {
    await prepare(page, first.id, {
      trackerPanelEnabled: true,
      trackerPanelOpen: true,
      trackerPanelOpenByChatId: { [first.id]: true, [second.id]: false },
    });
    await page.goto("/");
    const panel = page.locator('[data-component="TrackerDataSidebar"]:visible');
    const panelLauncher = page.locator('.mari-window-bubble[data-tracker-panel-toggle="bubble"]');
    const classicLauncher = page.locator('.mari-window-bubble[data-window="trackers"]');
    await expect(panel).toBeVisible();
    await expect(classicLauncher).toHaveCount(0);
    await panel.getByRole("button", { name: "Close tracker panel", exact: true }).click();
    await expect(panel).toHaveCount(0);
    await expect(panelLauncher).toBeVisible();
    await expect(panelLauncher).toHaveAccessibleName("Trackers");
    await expect(classicLauncher).toHaveCount(0);
    await panelLauncher.click();
    await expect(panel).toBeVisible();
    await page.screenshot({ path: info.outputPath("trackers-opens-panel.png"), animations: "disabled" });
    await panel.getByRole("button", { name: "Close tracker panel", exact: true }).click();
    const switchTo = async (id: string) =>
      page.evaluate(async (chatId) => {
        const module = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
        module.useChatStore.getState().setActiveChatId(chatId);
      }, id);
    await switchTo(second.id);
    await expect(panelLauncher).toHaveCount(0);
    await expect(classicLauncher).toBeVisible();
    await classicLauncher.click();
    await expect(page.locator('.mari-window[data-window="trackers"]')).toBeVisible();
    await switchTo(first.id);
    await expect(classicLauncher).toHaveCount(0);
    await expect(panelLauncher).toBeVisible();
    await expect(panel).toBeVisible();
  } finally {
    await Promise.all([first, second].map((chat) => request.delete(`/api/chats/${chat.id}?force=true`)));
  }
});

/** A one-colour PNG, so each picture in a test can be told apart by its bytes. */
function solidPng(red: number, green: number, blue: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(data.length, 0);
    frame.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([frame.subarray(0, 4), body, frame.subarray(4)]);
  };
  const size = 64;
  const header = Buffer.from([0, 0, 0, size, 0, 0, 0, size, 8, 2, 0, 0, 0]);
  const row = Buffer.from([0, ...Array.from({ length: size }, () => [red, green, blue]).flat()]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", pixels),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// #11177: a tracked character's picture can come from the chat's lorebooks or gallery, not only from a file.
test("a tracked character's picture comes from a lorebook, the gallery or a file", async ({
  page,
  request,
  isMobile,
}, info) => {
  test.slow();
  const card = await request.post("/api/characters", { data: { data: { name: "Thrum" } } });
  expect(card.ok()).toBeTruthy();
  const { id: cardId } = await card.json();
  const chat = await createChat(request, cardId);
  const file = (name: string, buffer: Buffer) => ({ file: { name, mimeType: "image/png", buffer } });
  const pictures = {
    elara: solidPng(200, 30, 30),
    group: solidPng(30, 200, 30),
    other: solidPng(30, 30, 200),
    gallery: solidPng(200, 200, 30),
    upload: solidPng(30, 200, 200),
  };
  const bookIds: string[] = [];
  const addBook = async (name: string, entries: Array<[string, Buffer]>) => {
    const book = await (await request.post("/api/lorebooks", { data: { name } })).json();
    bookIds.push(book.id);
    for (const [entryName, picture] of entries) {
      const entry = await (
        await request.post(`/api/lorebooks/${book.id}/entries`, { data: { name: entryName, content: "Seen here." } })
      ).json();
      const saved = await request.post(`/api/lorebooks/${book.id}/entries/${entry.id}/images`, {
        multipart: file("entry.png", picture),
      });
      expect(saved.ok()).toBeTruthy();
    }
    return book.id as string;
  };
  const savedPortrait = async (name = "Elara", field = "avatarPath") => {
    const state = await (await request.get(`/api/chats/${chat.id}/game-state`)).json();
    const path = state.presentCharacters.find((character: { name: string }) => character.name === name)[field];
    if (!path) return null;
    const bytes = await (await request.get(path)).body();
    return { path, picture: Object.entries(pictures).find(([, picture]) => picture.equals(bytes))?.[0] };
  };
  const savedPicture = async () => (await savedPortrait())?.picture;
  try {
    const bookId = await addBook("Tracker picker people", [
      ["Zed", pictures.other],
      ["Elara and Thrum", pictures.group],
      ["Elara", pictures.elara],
    ]);
    await addBook("Tracker picker unrelated book", [["Stranger", pictures.other]]);
    expect(
      (await request.patch(`/api/chats/${chat.id}/metadata`, { data: { activeLorebookIds: [bookId] } })).ok(),
    ).toBeTruthy();
    expect(
      (await request.post(`/api/gallery/${chat.id}/upload`, { multipart: file("harbor.png", pictures.gallery) })).ok(),
    ).toBeTruthy();

    await prepare(page, chat.id, { theme: "dark", trackerPanelEnabled: true, trackerPanelOpen: true });
    await trackPageFetches(page);
    // Counts the pictures the app itself has finished reading, the last step before it decides to upload one.
    await page.addInitScript(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (blob) {
        this.addEventListener("loadend", () => {
          document.documentElement.dataset.picturesRead = String(
            Number(document.documentElement.dataset.picturesRead ?? 0) + 1,
          );
        });
        read.call(this, blob);
      };
    });
    await page.goto("/");
    if (isMobile) {
      await page.locator('.mari-window-bubble[data-tracker-panel-toggle="bubble"]').click();
      await waitForTrackerPanel(page);
    }
    const picturesRead = () => page.evaluate(() => Number(document.documentElement.dataset.picturesRead ?? 0));
    const panel = page.locator('[data-component="TrackerDataSidebar"]:visible');
    const picker = page.getByRole("dialog", { name: /^Choose a picture for (Elara|Thrum)$/ });
    const open = (name = "Elara") =>
      panel.getByRole("button", { name: new RegExp(`^(Change|Upload) ${name} avatar$`) }).click();

    const uploadUrl = `**/api/avatars/npc/${chat.id}`;
    const untilUploaded = async (action: () => Promise<unknown> | void) => {
      const upload = page.waitForResponse(uploadUrl, { timeout: 10_000 });
      await action();
      const response = await upload;
      expect(response.ok()).toBeTruthy();
      return (await response.json()).avatarPath as string;
    };

    // The lorebook opens first when it has pictures: this chat's books only, the character's own entry on top.
    await open();
    const tiles = picker.locator("button:has(img)");
    await expect(tiles).toHaveText(["Elara", "Elara and Thrum", "Zed"]);
    await page.screenshot({ path: info.outputPath("tracker-picker-lorebook.png"), animations: "disabled" });
    await picker.getByRole("searchbox", { name: "Search pictures" }).fill("thrum");
    await expect(tiles).toHaveText(["Elara and Thrum"]);
    await picker.getByRole("searchbox", { name: "Search pictures" }).fill("");
    await untilUploaded(() => tiles.first().click());
    await expect(picker).toHaveCount(0);
    await expect.poll(savedPicture).toBe("elara");

    await open();
    await picker.getByRole("button", { name: "Gallery", exact: true }).click();
    await expect(tiles).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("tracker-picker-gallery.png"), animations: "disabled" });
    await untilUploaded(() => tiles.first().click());
    await expect.poll(savedPicture).toBe("gallery");

    // A picture made since the gallery was last open is listed, and a search is not "no match" before it has run.
    expect(
      (await request.post(`/api/gallery/${chat.id}/upload`, { multipart: file("later.png", pictures.other) })).ok(),
    ).toBeTruthy();
    await open();
    await picker.getByRole("button", { name: "Gallery", exact: true }).click();
    await expect(tiles).toHaveCount(2);
    const search = picker.getByRole("searchbox", { name: "Search pictures" });
    // While a search loads, the last one's pictures cannot be picked by mistake.
    let finishSearch = () => {};
    const searchHeld = new Promise<void>((resolve) => (finishSearch = resolve));
    await page.route("**/api/gallery/assets/**search=nothing**", async (route) => {
      await searchHeld;
      await route.continue();
    });
    await search.fill("nothing like this");
    await expect(picker.getByRole("status", { name: "Loading pictures" })).toBeVisible();
    await expect(tiles).toHaveCount(0);
    finishSearch();
    await expect(picker.getByText("No pictures match your search.")).toBeVisible();
    await search.fill("gallery");
    await expect(picker.getByRole("status", { name: "Loading pictures" })).toBeVisible();
    await expect(tiles).toHaveCount(2);
    await picker.getByRole("button", { name: "Close", exact: false }).first().click();

    // Both NPCs and cards save the newer pick even when the first upload cannot reach the server.
    let uploads = 0;
    let hold: Promise<void> | undefined;
    const holdNextUpload = () => {
      let release = () => {};
      hold = new Promise<void>((resolve) => (release = resolve));
      return release;
    };
    await page.route(uploadUrl, async (route) => {
      uploads += 1;
      const pending = hold;
      hold = undefined;
      await pending;
      await route.continue();
    });
    for (const [name, field] of [
      ["Elara", "avatarPath"],
      ["Thrum", "scenePortraitPath"],
    ] as const) {
      const release = holdNextUpload();
      try {
        await open(name);
        await tiles.filter({ hasText: /^Elara$/ }).click();
        await expect.poll(() => hold === undefined).toBe(true);
        await open(name);
        const second = await untilUploaded(() => tiles.filter({ hasText: "Elara and Thrum" }).click());
        const expected = { path: second, picture: "group" };
        await expect.poll(() => savedPortrait(name, field)).toEqual(expected);

        const first = await untilUploaded(release);
        expect(first.split("?")[0]).not.toBe(second.split("?")[0]);
        await waitForPageFetchesToSettle(page);
        expect(await savedPortrait(name, field)).toEqual(expected);
      } finally {
        release();
      }
    }

    // A pick made while the tracker reloads is saved once the reload ends.
    uploads = 0;
    const setReloading = (reloading: boolean) =>
      page.evaluate(
        async ([id, on]) => {
          const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
          const store = useGameStateStore.getState();
          if (on) store.setRefreshingChat(id);
          else store.clearRefreshingChat(id);
        },
        [chat.id, reloading] as const,
      );
    await open();
    await setReloading(true);
    const readBeforeReload = await picturesRead();
    await tiles.filter({ hasText: "Zed" }).click();
    await expect(picker).toHaveCount(0);
    await expect.poll(picturesRead).toBe(readBeforeReload + 1);
    expect(uploads).toBe(0);
    expect(await savedPicture()).toBe("group");
    await untilUploaded(() => setReloading(false));
    await expect.poll(savedPicture).toBe("other");
    expect(uploads).toBe(1);

    // The retry's last GET brings a new mood and the old portrait. An upload finishing during it must keep both edits.
    const finishUnderReload = holdNextUpload();
    await open();
    await tiles.filter({ hasText: /^Elara$/ }).click();
    await expect.poll(() => uploads).toBe(2);
    await page.route("**/api/generate/retry-agents", (route) =>
      route.fulfill({ contentType: "text/event-stream", body: 'data: {"type":"done","data":null}\n\n' }),
    );
    const stateUrl = `/api/chats/${chat.id}/game-state`;
    const refreshed = await (await request.get(stateUrl)).json();
    refreshed.presentCharacters.find((c: { name: string }) => c.name === "Elara").mood = "watchful";
    let finishRefresh = () => {};
    const refreshing = new Promise<void>((resolve) => (finishRefresh = resolve));
    await page.route(
      `**${stateUrl}`,
      async (route) => {
        await refreshing;
        await route.fulfill({ json: refreshed });
      },
      { times: 1 },
    );
    const refresh = page.waitForRequest(`**${stateUrl}`);
    await panel.getByRole("button", { name: "Re-run character tracker" }).click();
    await refresh;
    const uploaded = await untilUploaded(finishUnderReload);
    finishRefresh();
    await expect.poll(() => savedPortrait()).toEqual({ path: uploaded, picture: "elara" });
    const avatar = panel.getByRole("button", { name: "Change Elara avatar" }).locator("img");
    await expect(avatar).toHaveAttribute("src", uploaded);
    await expect(panel.getByText("watchful", { exact: true })).toBeVisible();
    // The chat remembers the pick, so Elara gets it back after a long absence.
    const rememberedPick = async () => {
      const { metadata } = await (await request.get(`/api/chats/${chat.id}`)).json();
      return (typeof metadata === "string" ? JSON.parse(metadata) : metadata).trackerNpcPortraits?.elara?.file;
    };
    await expect.poll(rememberedPick).toBe(uploaded.split("/").at(-1));

    // A swipe opened while a retry's last GET is under way keeps its own tracker.
    let finishLateRefresh = () => {};
    const lateRefresh = new Promise<void>((resolve) => (finishLateRefresh = resolve));
    await page.route(
      `**${stateUrl}`,
      async (route) => {
        await lateRefresh;
        await route.fulfill({ json: refreshed });
      },
      { times: 1 },
    );
    // The empty retry above says no agents ran, which covers the button on a phone.
    await page.getByRole("button", { name: "Close toast" }).first().click();
    const lateRequest = page.waitForRequest(`**${stateUrl}`);
    await panel.getByRole("button", { name: "Re-run character tracker" }).click();
    await lateRequest;
    /** Runs in the page: shows another swipe's tracker, or puts the first one back. */
    const showSwipe = (swipeIndex: number) =>
      page.evaluate(async (index) => {
        const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
        const store = useGameStateStore.getState();
        store.setGameState({ ...store.current, swipeIndex: index });
      }, swipeIndex);
    const shownSwipe = () =>
      page.evaluate(async () => {
        const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
        const { current, isRefreshing } = useGameStateStore.getState();
        return { swipeIndex: current?.swipeIndex, isRefreshing };
      });
    const firstSwipe = (await shownSwipe()).swipeIndex;
    await showSwipe(firstSwipe + 1);
    finishLateRefresh();
    await expect.poll(async () => (await shownSwipe()).isRefreshing).toBe(false);
    expect((await shownSwipe()).swipeIndex).toBe(firstSwipe + 1);
    await showSwipe(firstSwipe);

    // A reply that arrives while a picture uploads takes the tracker with it, and the picture too.
    const finishUnderReply = holdNextUpload();
    await open();
    await tiles.filter({ hasText: "Elara and Thrum" }).click();
    await expect.poll(() => uploads).toBe(3);
    const reply = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", content: "Elara nods." },
    });
    expect(reply.ok()).toBeTruthy();
    const { id: replyId } = await reply.json();
    await page.evaluate(async (messageId) => {
      const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
      const store = useGameStateStore.getState();
      store.setGameState({ ...store.current, messageId, swipeIndex: 0 });
    }, replyId);
    const carried = await untilUploaded(finishUnderReply);
    await expect.poll(() => savedPortrait()).toEqual({ path: carried, picture: "group" });

    // Deleting a reply shows the one before it again, which is an older scene, so the picture is left out of that too.
    const finishUnderDelete = holdNextUpload();
    await open();
    await tiles.filter({ hasText: "Zed" }).click();
    await expect.poll(() => uploads).toBe(4);
    await page.evaluate(async () => {
      const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
      const store = useGameStateStore.getState();
      store.setGameState({ ...store.current, messageId: "an-older-reply", createdAt: "2000-01-01T00:00:00.000Z" });
    });
    const tooLate = await untilUploaded(finishUnderDelete);
    await waitForPageFetchesToSettle(page);
    await expect(avatar).not.toHaveAttribute("src", tooLate);
    await page.evaluate(async (messageId) => {
      const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
      const store = useGameStateStore.getState();
      store.setGameState({ ...store.current, messageId, createdAt: new Date().toISOString() });
    }, replyId);

    // Another swipe is another scene, so the picture is left out of it, be it of the same reply or of a later one.
    const showReply = (messageId: string, swipeIndex: number) =>
      page.evaluate(
        async (target) => {
          const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
          const store = useGameStateStore.getState();
          store.setGameState({ ...store.current, ...target });
        },
        { messageId, swipeIndex },
      );
    for (const [index, otherReply] of [replyId, "a-later-reply"].entries()) {
      const finishUnderSwipe = holdNextUpload();
      await open();
      await tiles.filter({ hasText: "Zed" }).click();
      await expect.poll(() => uploads).toBe(5 + index);
      await showReply(otherReply, 1);
      const leftOut = await untilUploaded(finishUnderSwipe);
      await waitForPageFetchesToSettle(page);
      await expect(avatar).not.toHaveAttribute("src", leftOut);
      await showReply(replyId, 0);
    }

    // The picker belongs to the scene it was opened on, and closes when another one is shown.
    await open();
    await expect(picker).toBeVisible();
    await showReply(replyId, 1);
    await expect(picker).toHaveCount(0);
    await showReply(replyId, 0);
    await expect(avatar).toBeVisible();
    await expect(picker).toHaveCount(0);

    // A picture whose read never ends does not hold up the next pick.
    let stalled = false;
    await page.route("**/api/lorebooks/entry-images/**", async (route) => {
      if (route.request().resourceType() !== "fetch") await route.continue();
      else stalled = true;
    });
    await open();
    await tiles.filter({ hasText: "Zed" }).click();
    await expect.poll(() => stalled).toBe(true);

    await open();
    const chooser = page.waitForEvent("filechooser");
    await picker.getByRole("button", { name: "Upload from this device" }).click();
    const fileChooser = await chooser;
    await untilUploaded(() =>
      fileChooser.setFiles({ name: "upload.png", mimeType: "image/png", buffer: pictures.upload }),
    );
    await expect(picker).toHaveCount(0);
    await expect.poll(savedPicture).toBe("upload");
    expect(uploads).toBe(7);

    // Such a read gives up in the end, and says so.
    await page.evaluate(() => {
      const { setTimeout } = window;
      window.setTimeout = ((run: () => void, ms?: number) =>
        setTimeout(run, ms === 60_000 ? 500 : ms)) as typeof window.setTimeout;
    });
    const failure = page.getByText("Couldn't use that picture.");
    await open();
    await tiles.filter({ hasText: "Zed" }).click();
    await expect(failure).toBeVisible();
    expect(await savedPicture()).toBe("upload");
    await page.getByRole("button", { name: "Close toast" }).first().click();
    await expect(failure).toHaveCount(0);

    // A picture that cannot be read leaves the old one and says so.
    await page.route("**/api/lorebooks/entry-images/**", (route) => route.abort());
    await open();
    await tiles.first().click();
    await expect(failure).toBeVisible();
    expect(await savedPicture()).toBe("upload");
    expect(uploads).toBe(7);
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
    await request.delete(`/api/characters/${cardId}`);
    await Promise.all(bookIds.map((id) => request.delete(`/api/lorebooks/${id}`)));
  }
});

// #11895: a tracker text too long for its row opens in the large editor, over the tracker.
test("a long tracker text is edited in the large editor and saved into its field", async ({
  page,
  request,
  isMobile,
}) => {
  const chat = await createChat(request);
  try {
    await prepare(page, chat.id, { trackerPanelEnabled: false, trackerPanelOpen: false });
    await page.goto("/");
    await page
      .locator(isMobile ? '[aria-label="Open Player & tracker"]' : '.mari-window-bubble[data-window="trackers"]')
      .click();
    const field = (text: string) => page.getByRole("button", { name: text }).filter({ visible: true }).first();
    const expand = page.getByRole("button", { name: "Expand editor", exact: true }).filter({ visible: true });
    const editor = page.locator('[data-component="ExpandedMacroEditor"]');
    const text = editor.getByRole("textbox");
    // What a finished reply does to the trackers: the characters change places, and so do some of their texts.
    const reply = (thrum: Record<string, string>) =>
      page.evaluate(async (changes) => {
        const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
        const { current, setGameState } = useGameStateStore.getState();
        const presentCharacters = current.presentCharacters
          .map((character: { name: string }) => (character.name === "Thrum" ? { ...character, ...changes } : character))
          .reverse();
        setGameState({ ...current, presentCharacters });
      }, thrum);

    // Hovering swaps a phone row's text, and WebKit drops a click whose press landed on text that is gone (#11901).
    if (isMobile) {
      const pressed = await field("stocky dwarf with a braided beard").evaluate((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return document.elementFromPoint(x + width / 2, y + height / 2) === button;
      });
      expect(pressed).toBe(true);
    }
    await field("stocky dwarf with a braided beard").click();
    await expect(expand).toBeVisible();
    if (isMobile) {
      const button = await expand.boundingBox();
      expect(Math.min(button!.width, button!.height)).toBeGreaterThanOrEqual(44);
    }
    await expand.click();
    await expect(text).toHaveValue("stocky dwarf with a braided beard");
    await expect(text).toBeFocused();
    if (isMobile) expect((await editor.boundingBox())!.width).toBe(page.viewportSize()!.width);

    // Typed text outlives a reply that writes to the same field, and Escape closes only the editor.
    await text.fill("Stocky dwarf.\nHalf his beard is burnt.");
    await reply({ appearance: "clean shaven", mood: "startled" });
    await expect(text).toHaveValue("Stocky dwarf.\nHalf his beard is burnt.");
    await text.press("Escape");
    await expect(editor).toHaveCount(0);
    await expect(field("Half his beard is burnt.")).toBeFocused();
    await expect
      .poll(async () => {
        const saved = await (await request.get(`/api/chats/${chat.id}/game-state`)).json();
        const thrum = saved.presentCharacters.find((character: { name: string }) => character.name === "Thrum");
        return [thrum.appearance, thrum.mood];
      })
      .toEqual(["Stocky dwarf.\nHalf his beard is burnt.", "startled"]);

    // An untouched field keeps the reply's text.
    await field("leather apron").click();
    await expand.click();
    await expect(text).toHaveValue("leather apron, heavy boots, iron bracers");
    await reply({ outfit: "a borrowed cloak" });
    await editor.getByRole("button", { name: "Close Outfit", exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(field("a borrowed cloak")).toBeVisible();

    // A one-line box would drop the line break, so this text opens in the large editor at once.
    await field("Half his beard is burnt.").click();
    await expect(text).toHaveValue("Stocky dwarf.\nHalf his beard is burnt.");
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

// A quest objective has no id, so only its text tells whether a reply put another one into the row being edited.
for (const trackerPanelEnabled of [false, true]) {
  const surface = trackerPanelEnabled ? "Tracker panel" : "Trackers";
  test(`an edited objective gets the focus back, and never lands in another objective (${surface})`, async ({
    page,
    request,
    isMobile,
  }) => {
    const chat = await createApiChat(request, {
      name: "Quest objectives",
      mode: "roleplay",
      metadata: { enableAgents: true, activeAgentIds: ["quest"] },
    });
    try {
      const objectives = ["Find the brewery key", "Search the cellar"].map((text) => ({ text, completed: false }));
      const quest = {
        questEntryId: "brewery",
        name: "The Lost Brewery",
        currentStage: 0,
        objectives,
        completed: false,
      };
      const playerStats = { stats: [], attributes: null, skills: {}, inventory: [], activeQuests: [quest], status: "" };
      const state = await request.patch(`/api/chats/${chat.id}/game-state`, { data: { manual: true, playerStats } });
      expect(state.ok(), await state.text()).toBeTruthy();
      await prepare(page, chat.id, {
        trackerPanelEnabled,
        trackerPanelOpen: trackerPanelEnabled,
        trackerPanelOpenByChatId: { [chat.id]: trackerPanelEnabled },
      });
      await page.goto("/");
      if (!trackerPanelEnabled) {
        await page
          .locator(isMobile ? '[aria-label="Open Player & tracker"]' : '.mari-window-bubble[data-window="trackers"]')
          .click();
      } else {
        if (isMobile) await page.locator('.mari-window-bubble[data-tracker-panel-toggle="bubble"]').click();
        await waitForTrackerPanel(page);
      }
      const objective = (text: string) =>
        page.getByRole("button", { name: text, exact: true }).filter({ visible: true });
      const editor = page.locator('[data-component="ExpandedMacroEditor"]');
      const text = editor.getByRole("textbox");
      const expand = async (name: string) => {
        await objective(name).click();
        await page.getByRole("button", { name: "Expand editor", exact: true }).filter({ visible: true }).click();
        await expect(text).toHaveValue(name);
      };

      await expand("Find the brewery key");
      await text.fill("Find the spare key");
      await text.press("Escape");
      await expect(editor).toHaveCount(0);
      await expect(objective("Find the spare key")).toBeFocused();

      // What a finished reply does to the tracker: here it lists the objectives the other way round.
      await expand("Find the spare key");
      await text.fill("Ask the brewer");
      await page.evaluate(async () => {
        const { useGameStateStore } = await import("/src/stores/game-state.store.ts" as string);
        const { current, setGameState } = useGameStateStore.getState();
        const [quest] = current.playerStats.activeQuests;
        const activeQuests = [{ ...quest, objectives: [...quest.objectives].reverse() }];
        setGameState({ ...current, playerStats: { ...current.playerStats, activeQuests } });
      });
      await expect(editor).toHaveCount(0);
      await expect(objective("Search the cellar")).toBeVisible();
      await expect(objective("Find the spare key")).toBeVisible();
      await expect
        .poll(async () => {
          const saved = await (await request.get(`/api/chats/${chat.id}/game-state`)).json();
          return saved.playerStats.activeQuests[0].objectives.map((entry: { text: string }) => entry.text);
        })
        .toEqual(["Find the spare key", "Search the cellar"]);
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}
