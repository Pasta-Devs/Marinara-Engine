// #11160: every floating menu wears the floating windows' surface, from one shared base (.mari-menu in globals.css).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createChat, openChat } from "./chat-fixture.js";
import { openChatSettings } from "./chat-settings-tools.js";
import { settled } from "./settle.js";

const WINDOW_THEME = `:root {
  --mari-window-bg: linear-gradient(165deg, rgb(38 58 84 / 0.8), rgb(13 22 36 / 0.88));
  --mari-window-border: rgb(160 205 245 / 0.35);
  --mari-window-radius: 14px;
  --mari-window-shadow: 0 14px 42px rgb(0 0 0 / 0.45);
  --mari-window-backdrop-filter: blur(14px) saturate(1.25);
  --mari-chat-bg: rgb(40 62 90 / 0.5);
}`;

const surface = (target: Locator) =>
  target.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      color: style.backgroundColor,
      image: style.backgroundImage,
      blur: style.backdropFilter,
      border: `${style.borderTopWidth} ${style.borderTopColor}`,
      radius: style.borderTopLeftRadius,
      shadow: style.boxShadow,
    };
  });

const composer = (page: Page) => page.locator(".marinara-chat-input-shell");
const message = (page: Page) => page.locator('[data-message-role="assistant"]').first();

type Menu = { name: string; open: (page: Page) => Promise<Locator>; close?: (page: Page) => Promise<unknown> };
const MENUS: Menu[] = [
  {
    name: "the / list",
    open: async (page) => {
      await page.locator("textarea[data-chat-composer]").fill("/");
      return page.locator(".mari-chat-input-popup");
    },
    close: (page) => page.locator("textarea[data-chat-composer]").fill(""),
  },
  {
    name: "the + menu",
    open: async (page) => {
      await page.getByRole("button", { name: "Attach and more", exact: true }).click();
      return page.locator(".mari-chat-input-popup");
    },
  },
  {
    name: "the message menu",
    open: async (page) => {
      await message(page).getByText("The lantern swung once").click({ button: "right" });
      return page.locator('[data-component="MessageActionsContextMenu"]');
    },
  },
  {
    name: "the avatar menu",
    open: async (page) => {
      await message(page).locator(".mari-message-avatar").first().click({ button: "right" });
      return page.locator(".mari-context-menu:not([data-component])");
    },
  },
  {
    name: "the emoji picker",
    open: async (page) => {
      await composer(page).getByRole("button", { name: "Emoji", exact: true }).click();
      return page.locator("[data-emoji-picker]");
    },
  },
  {
    name: "a list in Chat Settings",
    open: async (page) => {
      // A click outside closes Chat Settings, so the menus before this one may have shut it.
      const settings = await openChatSettings(page);
      await settings.getByRole("combobox").filter({ visible: true }).first().click();
      const picker = page.locator("body > [role='dialog'][data-chat-floating-panel]");
      // Until the picker has focus, Escape closes the window behind it instead.
      await expect.poll(() => picker.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
      return picker;
    },
  },
  {
    name: "a help bubble",
    open: async (page) => {
      const settings = await openChatSettings(page);
      await settings
        .getByRole("button", { name: /^Show help/ })
        .filter({ visible: true })
        .first()
        .hover();
      return page.locator("body > .mari-menu.pointer-events-none");
    },
    close: (page) => page.mouse.move(5, 500),
  },
];

/** Opens each menu in turn and checks its surface. */
async function eachMenu(page: Page, check: (target: Locator) => Promise<void>) {
  for (const menu of MENUS) {
    await test.step(menu.name, async () => {
      const target = await menu.open(page);
      await expect(target).toBeVisible();
      await settled(target);
      await check(target);
      await (menu.close ? menu.close(page) : page.keyboard.press("Escape"));
      await expect(target).toBeHidden();
    });
  }
}

async function openWithWindow(page: Page, chatId: string, theme: "dark" | "light", css = "") {
  await openChat(page, chatId, { theme, appAccentPulseMode: false, chatSettingsMoveTipDismissed: true });
  await expect(message(page)).toBeVisible();
  if (css) await page.addStyleTag({ content: css });
  const window = await openChatSettings(page);
  await settled(window);
  return window;
}

test.describe("menu surfaces @desktop-only", () => {
  let chatId = "";
  let characterId = "";
  test.beforeEach(async ({ request }) => {
    const created = await request.post("/api/characters", { data: { data: { name: "Hope" } } });
    expect(created.ok()).toBeTruthy();
    characterId = ((await created.json()) as { id: string }).id;
    const chat = await createChat(request, {
      name: "Menu surfaces",
      mode: "roleplay",
      characterIds: [characterId],
      metadata: { chatSettingsHintDismissed: true, enableAgents: false, windowLayout: null },
      messages: [{ role: "assistant", characterId, content: "The lantern swung once and settled." }],
    });
    chatId = chat.id;
  });
  test.afterEach(async ({ request }) => {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await request.delete(`/api/characters/${characterId}`);
  });

  for (const look of ["dark", "light", "a theme that styles its windows"] as const) {
    test(`menus match the floating windows in ${look}`, async ({ page }) => {
      const themed = look === "a theme that styles its windows";
      const window = await openWithWindow(
        page,
        chatId,
        look === "light" ? "light" : "dark",
        themed ? WINDOW_THEME : "",
      );
      const expected = await surface(window);
      expect(expected.blur).not.toBe("none");
      await eachMenu(page, async (target) => expect(await surface(target)).toEqual(expected));
    });
  }

  test("Apply preset colors gives menus the window's paint, not the message bubbles'", async ({ page }) => {
    const window = await openWithWindow(page, chatId, "dark", WINDOW_THEME);
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setChatWidgetApplyColors(true);
    });
    await expect(page.locator("html")).toHaveAttribute("data-chat-widget-apply-colors", "true");
    const expected = await surface(window);
    await eachMenu(page, async (target) => expect(await surface(target)).toEqual(expected));
  });

  test("--mari-menu-* restyles menus and leaves the windows alone", async ({ page }) => {
    const window = await openWithWindow(page, chatId, "dark", WINDOW_THEME);
    const before = await surface(window);
    await page.addStyleTag({
      content: ":root { --mari-menu-bg: rgb(10 20 30 / 0.4); --mari-menu-radius: 3px; --mari-menu-text: rgb(1 2 3); }",
    });
    await eachMenu(page, async (target) => {
      expect(await surface(target)).toMatchObject({ color: "rgba(10, 20, 30, 0.4)", image: "none", radius: "3px" });
      await expect(target).toHaveCSS("color", "rgb(1, 2, 3)");
    });
    expect(await surface(await openChatSettings(page))).toEqual(before);
  });

  test("the UI Editor's menus part reaches every menu", async ({ page }) => {
    await openWithWindow(page, chatId, "dark");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().saveUiStyleOverride("menus", { background: "rgb(4, 5, 6)" });
    });
    await eachMenu(page, async (target) => {
      expect(await surface(target)).toMatchObject({ color: "rgb(4, 5, 6)", image: "none" });
    });
  });

  test("the model chooser is solid, in the window's paint and the text color that goes with it", async ({ page }) => {
    await openWithWindow(
      page,
      chatId,
      "dark",
      ":root { --mari-window-bg: rgb(245 245 245 / 0.8); --mari-window-text: #111111; }",
    );
    await composer(page)
      .getByRole("button", { name: /^Model:/ })
      .click();
    const chooser = page.locator("[data-quick-connection-menu]");
    await expect(chooser).toBeVisible();
    const { color, image } = await surface(chooser);
    expect(color, "the bottom layer is opaque").toMatch(/^rgb\(/u);
    expect(image).toContain("rgba(245, 245, 245, 0.8)");
    await expect(chooser).toHaveCSS("color", "rgb(17, 17, 17)");
  });

  test("all text in a menu is readable on light windows in a dark app", async ({ page }) => {
    await openWithWindow(
      page,
      chatId,
      "dark",
      ":root { --mari-window-bg: rgb(245 245 245); --mari-window-text: #111111; }",
    );
    /** Text that is fainter on the window's color than the faintest menu text is in light mode (section titles, 2.6:1). */
    const faint = (target: Locator) =>
      target.evaluate((menu) => {
        const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        // Drawn, so any color syntax and any transparency comes back as the color on the light window.
        const luminance = (color: string) => {
          context.fillStyle = "rgb(245, 245, 245)";
          context.fillRect(0, 0, 1, 1);
          context.fillStyle = color;
          context.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
            const channel = value / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const paper = luminance("transparent");
        const found = new Map<string, string>();
        const texts = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          const parent = texts.currentNode.parentElement!;
          const text = texts.currentNode.textContent!.trim();
          if (!text || !parent.checkVisibility() || parent.closest(":disabled, [aria-disabled='true'], .sr-only"))
            continue;
          const contrast = (paper + 0.05) / (luminance(getComputedStyle(parent).color) + 0.05);
          if (contrast < 2.5) found.set(text.slice(0, 30), `${contrast.toFixed(1)} ${parent.className}`);
        }
        return [...found];
      });
    await eachMenu(page, async (target) => {
      expect.soft(await faint(target)).toEqual([]);
    });
    await composer(page)
      .getByRole("button", { name: /^Model:/ })
      .click();
    const chooser = page.locator("[data-quick-connection-menu]");
    await expect(chooser).toBeVisible();
    expect(await faint(chooser)).toEqual([]);
  });

  // Light windows in a dark app, and see-through menus: without blur, both must end up on an opaque background.
  for (const [look, css, paint] of [
    ["the app's colors", "", "rgba(20, 20, 20, 0.85)"],
    [
      "light windows",
      ":root { --mari-window-bg: rgb(245 245 245 / 0.8); --mari-window-text: #111111; }",
      "rgba(245, 245, 245, 0.8)",
    ],
    [
      "see-through menus",
      ":root { --mari-menu-bg: linear-gradient(rgb(40 62 90 / 0.5), rgb(13 22 36 / 0.5)); }",
      "90, 0.5)",
    ],
  ] as const) {
    for (const presetColors of [false, true]) {
      test(`reduced effects put menus on an opaque background: ${look}, Apply preset colors ${presetColors ? "on" : "off"}`, async ({
        page,
      }) => {
        await openWithWindow(page, chatId, "dark", css);
        await page.evaluate(async (presetColors) => {
          document.documentElement.dataset.marinaraReducedEffects = "true";
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setChatWidgetApplyColors(presetColors);
        }, presetColors);
        await eachMenu(page, async (target) => {
          const { color, image, blur } = await surface(target);
          expect(blur).toBe("none");
          expect(color, "the bottom layer is opaque").toMatch(/^rgb\(/u);
          expect(image, "the theme's paint lies on it").toContain(paint);
          if (look === "light windows") await expect(target).toHaveCSS("color", "rgb(17, 17, 17)");
        });
      });
    }
  }
});
