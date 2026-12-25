// #10473: the Quick Switcher's Now row gives the model name the room (it wraps instead of cutting the end, the jobs
// are words on line 2, no pills), Follow Main, Shuffle and More actions sit in a footer row, the current model's row
// is marked by its tint and bar instead of a check, and the Now row and footer stay while a pane is open on a phone.
import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";
import { hideExistingItems } from "./connections-panel.js";
import {
  chatSettingsModelChooser,
  drawerToggle,
  openChatSettings,
  waitForChatSettingsModelChooser,
} from "./chat-settings-tools.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const shots = ".tmp/quick-switcher-now-header";
// Long names that differ only at their end, as the reporter's do.
const OWN = "Roleplay reasoning model thinking LOW";
const MAIN = "Roleplay reasoning model thinking max";

async function setup(page: Page, request: APIRequestContext, testInfo: TestInfo) {
  await hideExistingItems(page, request, "/api/connections");
  await hideExistingItems(page, request, "/api/connection-accounts");
  const server = createServer((req, res) => {
    res.writeHead(req.url === "/v1/models" ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify({ data: [{ id: "vendor/low" }, { id: "vendor/max" }] }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  // Everything made here is tracked as it is made, so a setup step that fails still cleans up what came before it.
  const made = { connections: [] as string[], chat: null as string | null };
  const cleanup = async () => {
    if (made.chat) await request.delete(`/api/chats/${made.chat}`);
    const all = (await (await request.get("/api/connections")).json()) as Array<{ id: string; accountId?: string }>;
    const accountIds = new Set(all.filter((row) => made.connections.includes(row.id)).map((row) => row.accountId));
    for (const row of all)
      if (row.accountId && accountIds.has(row.accountId)) await request.delete(`/api/connections/${row.id}`);
    for (const id of accountIds) if (id) await request.delete(`/api/connection-accounts/${id}`);
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  try {
    const create = async (name: string, model: string) => {
      const response = await request.post("/api/connections", {
        data: {
          name,
          provider: "custom",
          baseUrl: `http://127.0.0.1:${port}/v1`,
          apiKey: "",
          model,
          maxContext: 8_000,
        },
      });
      expect(response.ok()).toBeTruthy();
      const row = (await response.json()) as { id: string };
      made.connections.push(row.id);
      return row;
    };
    const main = await create(MAIN, "vendor/max");
    const own = await create(OWN, "vendor/low");
    expect((await request.patch(`/api/connections/${main.id}`, { data: { isDefault: true } })).ok()).toBeTruthy();
    const chatResponse = await request.post("/api/chats", {
      data: { name: `Now header ${testInfo.project.name} ${Date.now()}`, mode: "roleplay", characterIds: [] },
    });
    expect(chatResponse.ok()).toBeTruthy();
    const chat = (await chatResponse.json()) as { id: string };
    made.chat = chat.id;
    expect((await request.patch(`/api/chats/${chat.id}`, { data: { connectionId: own.id } })).ok()).toBeTruthy();

    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      showCostBadges: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara:whats-new:seen-version", version);
        localStorage.setItem("marinara-active-chat-id", chatId);
      },
      { chatId: chat.id, version: APP_VERSION },
    );
    // The account the chat's own model sits on, whichever account the server put it in.
    const rows = (await (await request.get("/api/connections")).json()) as Array<{ id: string; accountId?: string }>;
    const accountId = rows.find((row) => row.id === own.id)?.accountId;
    expect(accountId).toBeTruthy();
    return { chat, accountId: accountId!, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

test("the Now row keeps the model's whole name, the footer holds the actions, and both stay in a pane (#10473)", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name === "mobile-webkit", "one phone engine is enough for a layout check");
  test.setTimeout(120_000); // one long walk through every host and dismiss path
  const phone = testInfo.project.name.includes("mobile");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { chat, accountId, cleanup } = await setup(page, request, testInfo);
  try {
    await page.goto("/");
    const openMenu = async () => {
      await page.getByRole("button", { name: phone ? "Quick Switcher" : /^Model:/, exact: phone }).click();
      const menu = page.locator(phone ? "[data-quick-switcher-mobile-menu]" : "[data-quick-connection-menu]");
      await waitForPickerWindow(page.getByRole("dialog", { name: "Quick Switcher", exact: true }).or(menu).first());
      await expect(menu).toBeVisible();
      return menu;
    };
    const costBadges = () =>
      page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        return useUIStore.getState().showCostBadges as boolean;
      });
    let menu = await openMenu();
    const now = menu.locator('[data-switcher-section="now"]');
    const title = now.locator("[data-model-title]");
    await expect(title).toHaveText(OWN);
    // The whole name shows: it wraps rather than being cut, so nothing overflows its box.
    expect(
      await title.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow !== "ellipsis",
      ),
    ).toBe(true);
    // Only job pills beside the name (this model has none), no cost pill, and line 2 no longer says "this chat only".
    await expect(now.locator("[data-connection-badges]")).toHaveCount(0);
    await expect(now).not.toContainText("this chat only");

    const actions = menu.locator("[data-switcher-actions]");
    const followMain = actions.locator("[data-switcher-default]");
    await expect(followMain).toHaveAttribute("aria-pressed", "false");
    await expect(actions.locator("[data-switcher-shuffle]")).toHaveCount(1);
    await expect(actions.locator("[data-switcher-more]")).toBeVisible();
    await page.screenshot({ path: `${shots}/now-header-${testInfo.project.name}.png` });

    // In the account's pane the current model is marked without a check, and on a phone the Now row and footer stay.
    const back = menu.locator("[data-switcher-back]");
    if (await back.isVisible()) await back.click();
    await menu.locator(`[data-switcher-pane="${accountId}"]`).click();
    const current = menu.locator('[data-switcher-pane-models] [aria-current="true"]').first();
    await expect(current).toBeVisible();
    await expect(current.locator("svg.lucide-check")).toHaveCount(0);
    const rowLook = () =>
      current.evaluate(async (el) => {
        const row = el.closest<HTMLElement>(".mari-connection-model")!;
        await Promise.all(row.getAnimations().map((animation) => animation.finished));
        return {
          background: getComputedStyle(row).backgroundColor,
          weight: getComputedStyle(row.querySelector("[data-model-title]")!).fontWeight,
        };
      });
    const look = await rowLook();
    expect(look.background).not.toBe("rgba(0, 0, 0, 0)");
    expect(look.weight).toBe("600");
    // A pointer over the current row keeps its tint rather than swapping it for the grey hover.
    if (!phone) {
      await current.hover();
      expect((await rowLook()).background).toBe(look.background);
    }
    await expect(now).toBeVisible();
    await expect(actions).toBeVisible();
    await page.screenshot({ path: `${shots}/pane-${testInfo.project.name}.png` });

    // More actions: Add account and the Connections panel's view settings, the same settings the panel changes.
    await actions.locator("[data-switcher-more]").click();
    const sheet = page.getByRole("menu");
    await expect(sheet.getByRole("menuitem", { name: "Add account" })).toBeVisible();
    // Group by changes the list of accounts, so it is offered only while that list shows: beside the pane on a wide
    // host, and not on a phone, where the pane covers it.
    await expect(sheet.getByText("Group by folder")).toHaveCount(phone ? 0 : 1);
    // A clean shot: wait out the menu's fade-in. On a wide host it opens above its button, not over it.
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    if (!phone) {
      const more = (await actions.locator("[data-switcher-more]").boundingBox())!;
      const box = (await sheet.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(more.y + 1);
    }
    await page.screenshot({ path: `${shots}/more-${testInfo.project.name}.png` });
    await sheet.getByText("Show cost badges").click();
    await expect.poll(costBadges).toBe(true);
    await expect(menu).toBeVisible();

    // Escape (and Back on a phone) closes only More; the switcher stays open.
    const more = actions.locator("[data-switcher-more]");
    await more.click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(menu).toBeVisible();
    // A press outside closes More and goes no further: on the Now row it would otherwise close the switcher.
    await more.click();
    await expect(sheet).toBeVisible();
    const nowBox = (await now.boundingBox())!;
    // A phone closes on the finger's lift, and the tap's click comes after it: that is the case to guard.
    const at = { x: nowBox.x + nowBox.width / 3, y: nowBox.y + nowBox.height / 2 };
    if (phone) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await expect(sheet).toHaveCount(0);
    await expect(menu).toBeVisible();
    if (phone) {
      await more.click();
      await expect(sheet).toBeVisible();
      await page.goBack();
      await expect(sheet).toHaveCount(0);
      await expect(menu).toBeVisible();
    }

    // "Prices, plan badges and balances" asks first, in a dialog on top of the switcher; Not now changes nothing.
    await more.click();
    await sheet.getByText("Prices, plan badges and balances").click();
    const confirm = page.getByRole("dialog").filter({ hasText: "Show prices, plan badges and balances?" });
    const notNow = confirm.getByRole("button", { name: "Not now", exact: true });
    await expect(notNow).toBeVisible();
    await confirm.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    expect(
      await notNow.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      }),
    ).toBe(true);
    await page.screenshot({ path: `${shots}/confirm-${testInfo.project.name}.png` });
    await notNow.click();
    await expect(confirm).toHaveCount(0);
    await expect(menu).toBeVisible();

    // Follow Main: the chat drops its own pick; reopened, the button is pressed and line 2 names the job.
    await followMain.click();
    await expect(menu).toHaveCount(0);
    await expect
      .poll(
        async () =>
          ((await (await request.get(`/api/chats/${chat.id}`)).json()) as { connectionId?: string | null })
            .connectionId ?? null,
      )
      .toBeNull();
    menu = await openMenu();
    await expect(menu.locator("[data-switcher-actions] [data-switcher-default]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(menu.locator('[data-switcher-section="now"] [data-model-title]')).toHaveText(MAIN);
    await expect(menu.locator('[data-switcher-section="now"] [data-connection-badges]')).toHaveText("Main");
    await page.screenshot({ path: `${shots}/follows-main-${testInfo.project.name}.png` });

    // Chat Settings hosts the same chooser: More works there too, and picking an item leaves the chooser open. Show
    // cost badges is turned back off, so no later test inherits a changed setting.
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    const settings = await openChatSettings(page);
    const hideTips = settings.getByRole("button", { name: "Hide these tips for this chat" });
    if (await hideTips.count()) await hideTips.click();
    // The Connection section may start folded.
    const section = settings.locator('[data-drawer$="connection"]').first();
    await section.scrollIntoViewIfNeeded();
    const sectionToggle = drawerToggle(section);
    if ((await sectionToggle.getAttribute("aria-expanded")) !== "true") await sectionToggle.click();
    const field = settings.locator("[data-chat-settings-model-field]");
    await field.scrollIntoViewIfNeeded();
    await field.locator("button[aria-expanded]").click();
    const chooser = chatSettingsModelChooser(page);
    await expect(chooser).toBeVisible();
    await waitForChatSettingsModelChooser(page);
    const fieldBack = chooser.locator("[data-switcher-back]");
    if (await fieldBack.isVisible()) await fieldBack.click();
    const fieldMore = chooser.locator("[data-switcher-actions] [data-switcher-more]");
    // Toggle and toggle back, so no later test inherits a changed setting.
    const before = await costBadges();
    for (const expected of [!before, before]) {
      await fieldMore.click();
      await sheet.getByText("Show cost badges").click();
      await expect.poll(costBadges).toBe(expected);
    }
    await expect(chooser.locator('[data-switcher-section="now"]')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await cleanup();
  }
});
