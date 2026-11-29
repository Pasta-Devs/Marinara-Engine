import { clickTopbarPanel } from "./topbar-navigation.js";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { chooseOption } from "./select-field.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
async function prepare(page: Page, state = {}) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    appAccentPulseMode: false,
    ...state,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
}

for (const kind of ["character", "persona", "lorebook"] as const) {
  test(`${kind} folder follows the sidebar sort and search`, async ({ page, request }, testInfo) => {
    const resource = kind === "persona" ? "characters/personas" : `${kind}s`;
    const folders =
      kind === "character"
        ? "characters/groups"
        : kind === "persona"
          ? "characters/persona-groups"
          : "library-folders/lorebooks";
    const prefix = `Sweep-${Date.now()}`;
    const ids: string[] = [];
    let folderId = "";
    try {
      for (const name of [`${prefix} Zebra`, `${prefix} Alpha`]) {
        const response = await request.post(`/api/${resource}`, {
          data: kind === "character" ? { data: { name } } : { name },
        });
        expect(response.ok()).toBeTruthy();
        ids.push((await response.json()).id);
      }
      const response = await request.post(`/api/${folders}`, {
        data: {
          name: `${prefix} folder`,
          ...(kind === "character" ? { characterIds: ids } : kind === "persona" ? { personaIds: ids } : {}),
        },
      });
      expect(response.ok()).toBeTruthy();
      folderId = (await response.json()).id;
      if (kind === "lorebook") {
        expect(
          (await request.post("/api/library-folders/lorebooks/move", { data: { folderId, itemIds: ids } })).ok(),
        ).toBeTruthy();
      }
      await prepare(page);
      await page.goto("/");
      await clickTopbarPanel(page, `${kind}s`);
      const folder = page.locator(`[data-${kind}-folder-id="${folderId}"]`);
      const header = folder.locator(':scope > [role="button"]');
      if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
      const rows = folder.locator(`[data-touch-drag-card="${kind}"]`);
      const sort = page.locator('[title="Sort order"] > [role="combobox"]:visible');
      await chooseOption(page, sort, "A-Z");
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText(`${prefix} Alpha`);
      await expect(rows.nth(1)).toContainText(`${prefix} Zebra`);
      await page.screenshot({ path: testInfo.outputPath(`${kind}-folder-sort.png`) });
      await chooseOption(page, sort, "Z-A");
      await expect(rows.nth(0)).toContainText(`${prefix} Zebra`);
      await chooseOption(page, sort, "Newest");
      await expect(rows.nth(0)).toContainText(`${prefix} Alpha`);
      await chooseOption(page, sort, "Oldest");
      await expect(rows.nth(0)).toContainText(`${prefix} Zebra`);
      // Character and persona search also match tags (#8427).
      const search = page.getByRole("textbox", {
        name: kind === "lorebook" ? "Search lorebooks" : `Search ${kind}s/tags`,
        exact: true,
      });
      await search.fill(`${prefix} Alpha`);
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText(`${prefix} Alpha`);
      const saved = await (await request.get(`/api/${folders}${kind === "lorebook" ? "" : "/list"}`)).json();
      const entry = saved.find((item: { id: string }) => item.id === folderId);
      const members =
        kind === "character"
          ? JSON.parse(entry.characterIds)
          : kind === "persona"
            ? JSON.parse(entry.personaIds)
            : entry.itemIds;
      expect(members).toEqual(ids);
    } finally {
      if (folderId) await request.delete(`/api/${folders}/${folderId}`);
      for (const id of ids) await request.delete(`/api/${resource}/${id}`);
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  for (const kind of ["character", "persona", "lorebook", "preset", "agent", "connection", "chat"] as const) {
    test(`${kind} folder rows follow sidebar sorting (${theme})`, async ({ page, request }, testInfo) => {
      const folderPath = {
        character: "characters/groups",
        persona: "characters/persona-groups",
        lorebook: "library-folders/lorebooks",
        preset: "library-folders/presets",
        agent: "library-folders/agents",
        connection: "connection-folders",
        chat: "chat-folders",
      }[kind];
      const listPath = folderPath + (kind === "character" || kind === "persona" ? "/list" : "");
      const prefix = `Folder-order-${Date.now()}`;
      const ids: string[] = [];
      let itemId = "";
      let accountsBefore = new Set<string>();
      const resource = kind === "persona" ? "characters/personas" : `${kind}s`;
      try {
        if (kind === "connection") {
          accountsBefore = new Set(
            ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map((a) => a.id),
          );
          // A panel with no connection shows the first-run screen instead of folders (#8456).
          const response = await request.post("/api/connections", {
            data: {
              name: `${prefix} Connection`,
              provider: "openai",
              model: "gpt-5.5",
              apiKey: "synthetic-ui-fixture-key",
              baseUrl: "http://127.0.0.1:9/v1",
            },
          });
          expect(response.ok(), await response.text()).toBeTruthy();
          itemId = (await response.json()).id;
        }
        for (const name of ["Zebra", "Alpha", "Middle"]) {
          const response = await request.post(`/api/${folderPath}`, {
            data: { name: `${prefix} ${name}`, ...(kind === "chat" ? { mode: "conversation" } : {}) },
          });
          expect(response.ok()).toBeTruthy();
          ids.push((await response.json()).id);
        }
        if (kind === "connection" || kind === "chat") {
          expect((await request.post(`/api/${folderPath}/reorder`, { data: { orderedIds: ids } })).ok()).toBeTruthy();
        }
        if (kind === "agent") {
          const response = await request.post("/api/agents", {
            data: {
              type: `custom-${prefix}`,
              name: `${prefix} Agent`,
              phase: "pre_generation",
              promptTemplate: "Test fixture",
            },
          });
          expect(response.ok()).toBeTruthy();
          itemId = (await response.json()).id;
        }
        if (kind === "character" || kind === "persona" || kind === "lorebook" || kind === "chat") {
          const response = await request.post(`/api/${resource}`, {
            data:
              kind === "character"
                ? { data: { name: `${prefix} Favorite`, extensions: { fav: true } } }
                : {
                    name: `${prefix} Item`,
                    description: "A long description. ".repeat(80),
                    tokenBudget: 8192,
                    mode: "conversation",
                  },
          });
          expect(response.ok()).toBeTruthy();
          itemId = (await response.json()).id;
          if (kind === "lorebook") {
            // A book with no entries has no tokens, so the folder size sort would tie on name.
            const entry = await request.post(`/api/lorebooks/${itemId}/entries`, {
              data: { name: "Sized entry", content: "A long entry. ".repeat(80), enabled: true },
            });
            expect(entry.ok(), await entry.text()).toBeTruthy();
          }
          const move =
            kind === "character" || kind === "persona"
              ? await request.patch(`/api/${folderPath}/${ids[2]}`, {
                  data: { [kind === "character" ? "characterIds" : "personaIds"]: [itemId] },
                })
              : await request.post(`/api/${folderPath}/${kind === "chat" ? "move-chat" : "move"}`, {
                  data: { folderId: ids[2], ...(kind === "chat" ? { chatId: itemId } : { itemIds: [itemId] }) },
                });
          expect(move.ok()).toBeTruthy();
        }
        // Distinct timestamps keep this proof deterministic even on coarse server clocks.
        await page.route(`**/api/${listPath}`, async (route) => {
          const response = await route.fetch();
          const folders = await response.json();
          await route.fulfill({
            response,
            json: folders.map((folder: { id: string }) => {
              const index = ids.indexOf(folder.id);
              return index < 0 ? folder : { ...folder, createdAt: `2020-01-0${index + 1}T00:00:00.000Z` };
            }),
          });
        });
        // Connection folders show in the panel's Group by folder view (#8456).
        await prepare(page, { theme, sidebarOpen: kind === "chat", connectionsGroupBy: "folder" });
        await page.goto("/");
        if (kind !== "chat") await clickTopbarPanel(page, `${kind}s`);
        // The connection list ends with a "Not in a folder" group, which has no folder id.
        const rows = page
          .locator(`[data-${kind}-folder-id]:not([data-${kind}-folder-id=""])`)
          .filter({ hasText: prefix });
        const order = () =>
          rows.evaluateAll(
            (nodes, attribute) => nodes.map((node) => node.getAttribute(attribute)),
            `data-${kind}-folder-id`,
          );
        const sortSelect = page.locator(
          `[title="${kind === "chat" ? "Sort chats" : "Sort order"}"] > [role="combobox"]:visible`,
        );
        // The sort field shows labels, the test names the value each one saves.
        const sortLabels: Record<string, string> = {
          "name-asc": "A-Z",
          "name-desc": "Z-A",
          newest: "Newest",
          oldest: "Oldest",
          favorites: "Favorites",
          tokens: "Most tokens",
          recent: "Recent",
          custom: "Manual order",
          // Chats have one hand-arranged order, Manual order, which keeps the folders as dragged too.
          manual: "Manual order",
        };
        // The Connections panel sorts from its More actions menu unless it is two columns wide (#8456). The choices
        // read "Sort: A–Z" (#9760).
        const connectionSortLabels: Record<string, RegExp> = {
          "name-asc": /^Sort: A.Z$/u,
          "name-desc": /^Sort: Z.A$/u,
          newest: /^Sort: Newest$/u,
          oldest: /^Sort: Oldest$/u,
          custom: /^Sort: Custom$/u,
        };
        const connectionSortItem = (value: string) =>
          page.getByRole("menuitemradio", { name: connectionSortLabels[value] });
        const sort = {
          selectOption: async (value: string) => {
            if (kind !== "connection") return chooseOption(page, sortSelect, sortLabels[value]!);
            await page.getByRole("button", { name: "More actions", exact: true }).click();
            await connectionSortItem(value).click();
            return [value];
          },
        };
        const expectSort = async (value: string) => {
          if (kind !== "connection") return expect(sortSelect).toHaveAttribute("data-value", value);
          await page.getByRole("button", { name: "More actions", exact: true }).click();
          await expect(connectionSortItem(value)).toHaveAttribute("aria-checked", "true");
          await page.keyboard.press("Escape");
        };
        await expect(rows).toHaveCount(3);
        await sort.selectOption("name-asc");
        await expect.poll(order).toEqual([ids[1], ids[2], ids[0]]);
        await page.screenshot({ path: testInfo.outputPath(`${kind}-folders-${theme}-az.png`) });
        await sort.selectOption("name-desc");
        await expect.poll(order).toEqual([ids[0], ids[2], ids[1]]);
        await sort.selectOption("newest");
        await expect.poll(order).toEqual([ids[2], ids[1], ids[0]]);
        await sort.selectOption("oldest");
        await expect.poll(order).toEqual(ids);
        if (kind === "character" || kind === "persona" || kind === "lorebook" || kind === "chat") {
          await sort.selectOption(kind === "character" ? "favorites" : kind === "chat" ? "recent" : "tokens");
          await expect.poll(async () => (await order())[0]).toBe(ids[2]);
        }
        if (kind === "connection" || kind === "chat") {
          await sort.selectOption(kind === "chat" ? "manual" : "custom");
          await expect.poll(order).toEqual(ids);
        }
        const saved = await (await request.get(`/api/${listPath}`)).json();
        if (kind === "connection" || kind === "chat") {
          expect(
            saved
              .filter((folder: { id: string }) => ids.includes(folder.id))
              .sort((a: { sortOrder: number }, b: { sortOrder: number }) => a.sortOrder - b.sortOrder)
              .map((folder: { id: string }) => folder.id),
          ).toEqual(ids);
          if (testInfo.project.name === "desktop-chromium") {
            await sort.selectOption("name-asc");
            await expect.poll(order).toEqual([ids[1], ids[2], ids[0]]);
            // Folder rows drag from their body since handleless dragging (#7362), as in drag-list-scroll.e2e.ts.
            const source = rows.last();
            await source.scrollIntoViewIfNeeded();
            const start = (await source.boundingBox())!;
            await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
            await page.mouse.down();
            await page.mouse.move(start.x + start.width / 2 + 15, start.y + start.height / 2);
            // Measure the target once the drag has started: picking a row up can shift the list. One move,
            // as in drag-list-scroll.e2e.ts: stepping over the rows opens insertion gaps that move the target.
            const target = (await rows.first().boundingBox())!;
            await page.mouse.move(start.x + start.width / 2, target.y + 2);
            await expect(rows.first()).toHaveAttribute("data-drag-insert", "before");
            await page.mouse.up();
            await expectSort(kind === "chat" ? "manual" : "custom");
            await expect.poll(order).toEqual(ids);
            await expect
              .poll(async () => {
                const folders = await (await request.get(`/api/${listPath}`)).json();
                return folders
                  .filter((folder: { id: string }) => ids.includes(folder.id))
                  .sort((a: { sortOrder: number }, b: { sortOrder: number }) => a.sortOrder - b.sortOrder)
                  .map((folder: { id: string }) => folder.id);
              })
              .toEqual(ids);
          }
        }
      } finally {
        // Creating the Connection may also create its account; remove that one too, never an older one.
        const accountId =
          kind === "connection" && itemId
            ? ((await (await request.get(`/api/connections/${itemId}`)).json()) as { accountId?: string }).accountId
            : undefined;
        if (itemId) await request.delete(`/api/${resource}/${itemId}`);
        if (accountId && !accountsBefore.has(accountId)) await request.delete(`/api/connection-accounts/${accountId}`);
        for (const id of ids) await request.delete(`/api/${folderPath}/${id}`);
      }
    });
  }
}

for (const style of ["classic", "bubble"] as const) {
  test(`scene invitations wait for a click and survive cancellation and reload (${style})`, async ({
    page,
    request,
  }, testInfo) => {
    const chat = await (
      await request.post("/api/chats", { data: { name: "Scene invitation proof", mode: "conversation" } })
    ).json();
    try {
      const message = await (
        await request.post(`/api/chats/${chat.id}/messages`, {
          data: { role: "assistant", content: "The laboratory door is open. We can discuss the experiment first." },
        })
      ).json();
      expect(
        (
          await request.patch(`/api/chats/${chat.id}/messages/${message.id}/extra`, {
            data: {
              sceneRequest: {
                prompt: "A quiet laboratory",
                planHint: "Inspect the instruments",
                initiatorCharName: "Dottore",
              },
            },
          })
        ).ok(),
      ).toBeTruthy();
      await prepare(page, { conversationMessageStyle: style, theme: style === "classic" ? "light" : "dark" });
      await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chat.id);
      let planningCalls = 0;
      await page.route("**/api/scene/plan", (route) => {
        planningCalls++;
        return route.fulfill({ status: 500, json: { error: "Fixture planning failure" } });
      });
      await page.goto("/");
      const setup = page.getByRole("dialog", { name: "Scene prompt setup", exact: true });
      const invitation = page.getByRole("button", { name: "Set up scene", exact: true });
      await expect(invitation).toBeVisible();
      await expect(setup).toBeHidden();
      await expect(
        page.getByText("The laboratory door is open. We can discuss the experiment first.", { exact: true }),
      ).toBeVisible();
      expect(planningCalls).toBe(0);
      await page.screenshot({ path: testInfo.outputPath(`scene-invitation-${style}.png`) });
      await invitation.click();
      await expect(setup).toBeVisible();
      await setup.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(setup).toBeHidden();
      await expect(invitation).toBeEnabled();
      await page.reload();
      await expect(invitation).toBeVisible();
      await expect(setup).toBeHidden();
      await invitation.click();
      await setup.getByRole("button", { name: "Plan scene", exact: true }).click();
      await expect.poll(() => planningCalls).toBe(1);
      await expect(invitation).toBeEnabled();
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });
}

test("extra actions precede emoji and remain available without sending", async ({
  page,
  request,
  isMobile,
}, testInfo) => {
  const chat = await (await request.post("/api/chats", { data: { name: "Composer proof", mode: "roleplay" } })).json();
  try {
    await prepare(page, { showQuickRepliesMenu: true, showQuickReplyPostOnly: true, showQuickReplyGuide: true });
    await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chat.id);
    await page.goto("/");
    await page.locator("textarea[data-chat-composer]").fill("Inspect the laboratory.");
    const actions = page.getByRole("button", { name: "Quick replies", exact: true });
    await expect(actions).toBeVisible();
    const emoji = page.getByRole("button", { name: "Emoji", exact: true });
    const actionBox = (await actions.boundingBox())!;
    const sendBox = (await page.locator(".mari-chat-send-btn").boundingBox())!;
    expect(actionBox.x + actionBox.width).toBeLessThanOrEqual(sendBox.x);
    if (!isMobile) {
      const emojiBox = (await emoji.boundingBox())!;
      expect(actionBox.x + actionBox.width).toBeLessThanOrEqual(emojiBox.x);
    }
    await actions.click();
    await expect(page.getByRole("menuitem", { name: /Post Only/i })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /Guided/i })).toBeVisible();
    await expect(page.getByRole("menuitem").last()).toHaveCSS("opacity", "1");
    await page.screenshot({ path: testInfo.outputPath("extra-actions-menu.png") });
    expect(await (await request.get(`/api/chats/${chat.id}/messages`)).json()).toEqual([]);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
  }
});
