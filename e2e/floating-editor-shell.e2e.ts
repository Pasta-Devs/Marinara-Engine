import { expect, test, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";
import { settled } from "./settle.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

async function seed(page: Page) {
  // The chats here are opened for the window to float over; their first-visit help would cover the lists.
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
}

/** Creates a character with a chat, opens the chat, then the character's editor on the full page. */
async function openCharacterEditor(page: Page, request: APIRequestContext, testInfo: TestInfo, prefix: string) {
  // The mobile projects share one server, so each project gets its own card.
  const name = prefix + " " + testInfo.project.name;
  const res = await request.post("/api/characters", {
    data: { data: { name, description: "Floats over the chat." } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  const chatRes = await request.post("/api/chats", {
    data: { name: name + " chat", mode: "roleplay", characterIds: [id] },
  });
  expect(chatRes.ok(), await chatRes.text()).toBeTruthy();
  const chatId = ((await chatRes.json()) as { id: string }).id;
  await seed(page);
  await page.goto("/");
  await page.evaluate(async (chat) => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setActiveChatId(chat);
  }, chatId);
  await clickTopbarPanel(page, "characters");
  await page.getByText(name, { exact: true }).first().click();
  await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
  return { id, name, chatId };
}

test("character editor floats over the chat and keeps an unsaved edit", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const { id, name, chatId } = await openCharacterEditor(page, request, testInfo, "Float Vale");
  try {
    // The open chat is behind the full-page editor.
    await expect(page.locator('[data-chat-covered="true"]')).toHaveCount(1);
    const host = page.locator('[data-component="EditorFloatHost"]');
    const title = page.locator(".mari-editor-shell .mari-editor-title-input");
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    await title.press("End");
    await title.pressSequentially(" draft");
    await expect(title).toHaveValue(name + " draft");

    await page.getByRole("button", { name: "Float Character", exact: true }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await expect(title).toHaveValue(name + " draft");
    await expect(page.locator(".mari-editor-header .mari-surface-close")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Float Character", exact: true })).toHaveCount(0);
    await expect(page.locator('[data-chat-covered="true"]')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("float.png"), animations: "disabled" });

    await page.getByRole("button", { name: "Back to a full page" }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    await expect(title).toHaveValue(name + " draft");
    await page.screenshot({ path: testInfo.outputPath("page.png"), animations: "disabled" });
  } finally {
    await request.delete("/api/chats/" + chatId);
    await request.delete("/api/characters/" + id);
  }
});

test("Home brings a library that stepped aside back as a window you can use", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const name = "Aside Vale " + testInfo.project.name;
  const res = await request.post("/api/characters", { data: { data: { name, description: "Steps aside." } } });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  try {
    await seed(page);
    await page.goto("/");
    await clickTopbarPanel(page, "characters");
    await page.getByRole("button", { name: "Float Characters" }).click();
    const characters = page.locator('[data-panel-float="characters"] .mari-snap-float__panel');
    await expect(characters).toBeVisible();
    // Opening a card from the floating library moves the library into the sidebar for the editor.
    await characters.getByText(name, { exact: true }).first().click();
    await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
    await expect(page.locator('[data-panel-float="characters"]')).toHaveCount(0);

    // Home closes the editor; the library flies back to its window, which must take clicks again (it stayed
    // drawn but clicks went through it).
    await page.locator('[data-topbar-hover-key="home"]').click();
    await expect(page.locator(".mari-editor-shell")).toHaveCount(0);
    await expect(characters).toBeVisible();
    await settled(characters);
    const box = (await characters.boundingBox())!;
    const hit = () =>
      page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-panel-float="characters"]'), [
        box.x + box.width / 2,
        box.y + box.height / 2,
      ] as const);
    await expect.poll(hit).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("home-aside-back.png"), animations: "disabled" });
    // And it works: opening the card again moves it aside again.
    await characters.getByText(name, { exact: true }).first().click();
    await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
  } finally {
    await request.delete("/api/characters/" + id);
  }
});

test("the editor window and a panel window stack last-pressed in front", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const { id, chatId } = await openCharacterEditor(page, request, testInfo, "Stack Vale");
  try {
    const host = page.locator('[data-component="EditorFloatHost"]');
    await page.getByRole("button", { name: "Float Character", exact: true }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");

    // Personas opened after the editor floats in front of it.
    await clickTopbarPanel(page, "personas");
    await page.getByRole("button", { name: "Float Personas" }).click();
    const personas = page.locator('[data-panel-float="personas"] .mari-snap-float__panel');
    await expect(personas).toBeVisible();
    const box = (await personas.boundingBox())!;
    const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const onTop = (selector: string) =>
      page.evaluate(([x, y, sel]) => !!document.elementFromPoint(x, y)?.closest(sel), [
        centre.x,
        centre.y,
        selector,
      ] as const);
    await expect.poll(() => onTop('[data-panel-float="personas"]')).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("personas-over-editor.png"), animations: "disabled" });

    // Pressing the editor where Personas doesn't cover it brings the editor back in front.
    const editorBox = (await host.locator(".mari-editor-float-panel").boundingBox())!;
    const spot = { x: editorBox.x + 8, y: editorBox.y + editorBox.height - 40 };
    expect(spot.x < box.x || spot.y > box.y + box.height, "the spot is outside the Personas window").toBe(true);
    await page.mouse.click(spot.x, spot.y);
    await expect.poll(() => onTop('[data-component="EditorFloatHost"]')).toBe(true);

    // Docked, the editor's window is layout: Home closes the free Personas window and keeps the editor.
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setEditorFloatPlace(null, "right");
    });
    await expect(host).toHaveAttribute("data-snap-float", "right");
    await expect(host.getByRole("heading", { name: "Character", exact: true })).toBeVisible();
    await page.locator('[data-topbar-hover-key="home"]').click();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          return !!useUIStore.getState().panelFloatOpen.personas;
        }),
      )
      .toBe(false);
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await page.screenshot({ path: testInfo.outputPath("home-keeps-docked.png"), animations: "disabled" });
  } finally {
    await request.delete("/api/chats/" + chatId);
    await request.delete("/api/characters/" + id);
  }
});

test("pulling the editor header down tears it off into a window", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const { id, chatId } = await openCharacterEditor(page, request, testInfo, "Tear Vale");
  try {
    const host = page.locator('[data-component="EditorFloatHost"]');
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    const header = page.locator(".mari-editor-header");
    const box = await header.boundingBox();
    expect(box).not.toBeNull();
    // Find a point on the header that is not a control: walk right to left along its middle.
    const y = box!.y + box!.height / 2;
    let x = 0;
    for (let px = box!.x + box!.width - 4; px > box!.x; px -= 8) {
      const free = await page.evaluate(
        ({ cx, cy }) => {
          const at = document.elementFromPoint(cx, cy);
          return (
            !!at?.closest(".mari-editor-header") && !at.closest("button, input, a, textarea, select, [role=button]")
          );
        },
        { cx: px, cy: y },
      );
      if (free) {
        x = px;
        break;
      }
    }
    expect(x).toBeGreaterThan(0);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let step = 1; step <= 10; step++) await page.mouse.move(x, y + step * 25);
    await page.mouse.up();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await page.screenshot({ path: testInfo.outputPath("torn-off.png"), animations: "disabled" });

    // Closed by its X, a picture of the window zaps into the Characters button, like a panel window (#10240).
    const zapped = page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const watch = new MutationObserver(() => {
            if (!document.querySelector("[data-zap-picture] .mari-editor-header")) return;
            watch.disconnect();
            resolve(true);
          });
          watch.observe(document.body, { childList: true, subtree: true });
          window.setTimeout(() => {
            watch.disconnect();
            resolve(false);
          }, 3000);
        }),
    );
    await page.getByRole("button", { name: "Close the editor" }).click();
    expect(await zapped).toBe(true);
    await expect(host).toHaveCount(0);
    await expect(page.locator("[data-zap-picture]")).toHaveCount(0);
  } finally {
    await request.delete("/api/chats/" + chatId);
    await request.delete("/api/characters/" + id);
  }
});

test("phones never float the editor", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "Phone-only check.");
  const { id, chatId } = await openCharacterEditor(page, request, testInfo, "Phone Vale");
  try {
    await expect(page.getByRole("button", { name: "Float Character", exact: true })).toHaveCount(0);
    await expect(page.locator('[data-component="EditorFloatHost"]')).toHaveAttribute(
      "data-editor-presentation",
      "page",
    );
    await page.screenshot({ path: testInfo.outputPath("mobile.png"), animations: "disabled" });
  } finally {
    await request.delete("/api/chats/" + chatId);
    await request.delete("/api/characters/" + id);
  }
});

test("Home asks before dropping a floating editor's unsaved changes", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  // The function editor doesn't save itself on leave, so closing it with changes asks first.
  const name = "float_home_" + testInfo.project.name.replace(/\W/g, "_");
  const res = await request.post("/api/custom-tools", {
    data: { name, description: "Keeps a ledger.", executionType: "static", staticResult: "ok" },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  try {
    await seed(page);
    await page.goto("/");
    await page.evaluate(async (toolId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openToolDetail(toolId);
    }, id);
    const host = page.locator('[data-component="EditorFloatHost"]');
    const field = page.getByPlaceholder(/^Describe what this tool does/);
    await field.fill("Keeps a ledger. edited");
    await page.getByRole("button", { name: "Float Tool", exact: true }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");

    const home = page.locator('[data-topbar-hover-key="home"]');
    const dialog = page.getByRole("dialog", { name: "Unsaved Changes" });
    await home.click();
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("home-asks.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await expect(field).toHaveValue("Keeps a ledger. edited");

    await home.click();
    await dialog.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(host).toHaveCount(0);
  } finally {
    await request.delete("/api/custom-tools/" + id);
  }
});

test("the Agent editor floats, fits a narrow window and asks before dropping changes", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Floating is a computer-only feature.");
  const response = await request.post("/api/agents", {
    data: {
      type: "world-state",
      name: "World State",
      phase: "post_processing",
      promptTemplate: "Weather.",
      settings: {},
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const agent = (await response.json()) as { id: string };
  try {
    await seed(page);
    await page.goto("/");
    const openAgent = () =>
      page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().openAgentDetail("world-state");
      });
    await openAgent();
    const host = page.locator('[data-component="EditorFloatHost"]');
    const characters = page.getByRole("radiogroup", { name: "Characters", exact: true });
    const persona = page.getByRole("radiogroup", { name: "Persona", exact: true });
    await expect(host).toHaveAttribute("data-editor-presentation", "page");
    await expect(characters).toBeVisible();
    // On the full page the context sources sit side by side.
    const top = async (locator: typeof characters) => (await locator.boundingBox())!.y;
    expect(Math.abs((await top(characters)) - (await top(persona)))).toBeLessThan(4);

    await page.getByRole("button", { name: "Float Agent", exact: true }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await expect(host.getByText("Agent", { exact: true })).toBeVisible();
    // A narrow window gets the narrow layout, though the screen is wide: one column, and a header that holds its rows.
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setEditorFloatPlace({ left: 80, top: 40, width: 420, height: 640 }, null);
    });
    await characters.scrollIntoViewIfNeeded();
    await expect.poll(async () => (await top(persona)) - (await top(characters))).toBeGreaterThan(20);
    const header = host.locator(".mari-editor-header").last();
    expect(await header.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("agent-narrow.png"), animations: "disabled" });

    // Closed clean by its X, it zaps into the Agents button.
    const zapped = page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const watch = new MutationObserver(() => {
            if (!document.querySelector("[data-zap-picture] .mari-editor-header")) return;
            watch.disconnect();
            resolve(true);
          });
          watch.observe(document.body, { childList: true, subtree: true });
          window.setTimeout(() => {
            watch.disconnect();
            resolve(false);
          }, 3000);
        }),
    );
    await page.getByRole("button", { name: "Close the editor" }).click();
    expect(await zapped).toBe(true);
    await expect(host).toHaveCount(0);

    // With an unsaved change, closing asks first, as on the full page.
    await openAgent();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    const name = host.locator(".mari-editor-title-input");
    await name.press("End");
    await name.pressSequentially(" edited");
    const dialog = page.getByRole("dialog", { name: "Unsaved Changes" });
    await page.getByRole("button", { name: "Close the editor" }).click();
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("agent-asks.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(host).toHaveAttribute("data-editor-presentation", "float");
    await expect(name).toHaveValue(/ edited$/);
    await page.getByRole("button", { name: "Close the editor" }).click();
    await dialog.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(host).toHaveCount(0);
  } finally {
    await request.delete("/api/agents/" + agent.id).catch(() => {});
  }
});
