// #11160: every floating menu wears the floating windows' surface, from one shared base (.mari-menu in globals.css).
// #11169: so do Professor Mari's menus and the menus that open as a sheet on a phone.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createChat, openChat } from "./chat-fixture.js";
import { openChatSettings } from "./chat-settings-tools.js";
import { settled } from "./settle.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { prepareApp } from "./ui-state-fixture.js";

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
    name: "a message's bookmark box",
    open: async (page) => {
      await message(page).hover();
      await message(page).getByRole("button", { name: "Bookmark, pin or note", exact: true }).click();
      return page.getByRole("dialog", { name: "Bookmark, pin or note", exact: true });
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

async function useWidgetColors(page: Page, on = true) {
  await page.evaluate(async (on) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setChatWidgetApplyColors(on);
  }, on);
}

/** Tint menus with the accent color, as the switch in Settings sets it. */
async function tintMenus(page: Page, settings: Record<string, unknown> = {}) {
  await page.evaluate(async (settings) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.setState({ tintMenus: true, ...settings });
  }, settings);
  await expect(page.locator("html")).toHaveAttribute("data-menu-tint", "true");
}

/** What a menu looks like here: the surface of a bare .mari-menu on the page. */
async function menuLook(page: Page) {
  await page.evaluate(() =>
    document.body.insertAdjacentHTML("beforeend", '<div id="bare-menu" class="mari-menu"></div>'),
  );
  const look = await surface(page.locator("#bare-menu"));
  await page.evaluate(() => document.getElementById("bare-menu")!.remove());
  return look;
}

let chatId = "";
let characterId = "";
test.describe("menu surfaces", () => {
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
    test(`Professor Mari's menus match the others in ${look}`, async ({ page }) => {
      await openChat(page, chatId, { theme: look === "light" ? "light" : "dark", appAccentPulseMode: false });
      await expect(message(page)).toBeVisible();
      if (look.startsWith("a theme")) await page.addStyleTag({ content: WINDOW_THEME });
      const expected = await menuLook(page);
      const shortcut = await page.evaluate(async () => {
        const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
        return isApplePlatform() ? "Meta+j" : "Control+j";
      });
      await page.keyboard.press(shortcut);
      const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
      for (const trigger of ["Attach", "Mode"] as const) {
        await pane
          .locator(trigger === "Attach" ? ".mari-composer-icon" : ".mari-composer-menu__trigger[data-mode]")
          .first()
          .click();
        const menu = pane.locator(".mari-composer-menu__popover");
        await expect(menu).toBeVisible();
        await settled(menu);
        expect(await surface(menu), trigger).toEqual(expected);
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
      }
    });
  }

  test.describe("phone sheets", () => {
    test.skip(({ isMobile }) => !isMobile, "a wide screen opens these menus as popovers");

    const openSheet = {
      "the + menu": async (page: Page) => {
        await page.getByRole("button", { name: "Attach and more", exact: true }).click();
        return page.locator('[data-component="ComposerMenu.Sheet"] .mari-modal-panel');
      },
      "Quick Switcher": async (page: Page) => {
        await page.getByTitle("Quick Switcher", { exact: true }).click();
        return page.locator(".mari-modal-panel").filter({ has: page.locator("[data-quick-switcher-mobile-menu]") });
      },
      "a list in Chat Settings": async (page: Page) => {
        const settings = await openChatSettings(page);
        await settings.getByRole("button", { name: "Profile", exact: true }).click();
        return page.locator(".mari-modal-panel").filter({ has: page.locator("[data-pick-row]") });
      },
    };
    for (const [name, open] of Object.entries(openSheet)) {
      for (const look of ["dark", "light", "a theme that styles its windows"] as const) {
        test(`${name} looks like a menu in ${look}`, async ({ page }) => {
          await openChat(page, chatId, {
            theme: look === "light" ? "light" : "dark",
            appAccentPulseMode: false,
            chatSettingsMoveTipDismissed: true,
          });
          await expect(message(page)).toBeVisible();
          if (look.startsWith("a theme")) await page.addStyleTag({ content: WINDOW_THEME });
          const { color, image, blur } = await menuLook(page);
          const sheet = await open(page);
          await expect(sheet).toBeVisible();
          await settled(sheet);
          const actual = await surface(sheet);
          // iOS draws no blur inside a Modal, so every sheet is solid there.
          const ios = await page.evaluate(() => document.documentElement.hasAttribute("data-mari-ios-webkit"));
          if (ios || name === "Quick Switcher") {
            // Quick Switcher is solid like the model chooser on a wide screen (#8833). Same paint, on the opaque page.
            expect(actual.color, "the bottom layer is opaque").toMatch(/^rgb\(/u);
            expect(actual.image).toContain(image === "none" ? color : image);
            if (ios) expect(actual.blur).toBe("none");
            else await useWidgetColors(page);
          }
          // With the chat's widget colors on, and no widget color set, the theme paints the sheet as it paints a menu.
          if (!ios && (name !== "Quick Switcher" || look.startsWith("a theme")))
            await expect.poll(() => surface(sheet)).toMatchObject({ color, image, blur });
          // Buttons and fields in the sheet wear the chat panels' neutral tones, as in the popover, not the app's own.
          const tones = await sheet.evaluate((element) => {
            const probe = element.appendChild(document.createElement("i"));
            const read = (value: string) => {
              probe.style.backgroundColor = value;
              return getComputedStyle(probe).backgroundColor;
            };
            const result = {
              button: read("var(--secondary)"),
              panel: read("var(--marinara-chat-chrome-highlight-bg)"),
            };
            probe.remove();
            return result;
          });
          expect(tones.button).toBe(tones.panel);
          // Edge to edge on the screen's bottom.
          await expect(sheet).toHaveCSS("border-bottom-left-radius", "0px");
        });
      }
    }

    test("Tint menus with the accent color reaches every sheet", async ({ page }) => {
      await openChat(page, chatId, { theme: "dark", appAccentPulseMode: false, chatSettingsMoveTipDismissed: true });
      await expect(message(page)).toBeVisible();
      await tintMenus(page);
      const tint = (await menuLook(page)).image.replace(/, none$/u, "");
      expect(tint).toContain("linear-gradient(135deg");
      for (const [name, open] of Object.entries(openSheet)) {
        await test.step(name, async () => {
          const sheet = await open(page);
          await expect(sheet).toBeVisible();
          expect((await surface(sheet)).image.startsWith(tint)).toBe(true);
          await page.keyboard.press("Escape");
          await expect(sheet).toBeHidden();
        });
      }
    });

    test("Use widget colors in chat paints the + menu's sheet", async ({ page }) => {
      await openChat(page, chatId, {
        theme: "dark",
        appAccentPulseMode: false,
        chatWidgetPreset: "mari",
        chatWidgetApplyColors: true,
        chatWidgetApplyShape: true,
      });
      await expect(message(page)).toBeVisible();
      const sheet = await openSheet["the + menu"](page);
      await expect(sheet).toBeVisible();
      await settled(sheet);
      const on = await surface(sheet);
      await useWidgetColors(page, false);
      await expect.poll(() => surface(sheet)).not.toMatchObject({ color: on.color, image: on.image });
      await expect(sheet).toHaveCSS("border-bottom-left-radius", "0px");
    });
  });

  test.describe("@desktop-only", () => {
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

    test("Use widget colors in chat gives menus the window's paint, not the message bubbles'", async ({ page }) => {
      const window = await openWithWindow(page, chatId, "dark", WINDOW_THEME);
      await useWidgetColors(page);
      await expect(page.locator("html")).toHaveAttribute("data-chat-widget-apply-colors", "true");
      const expected = await surface(window);
      await eachMenu(page, async (target) => expect(await surface(target)).toEqual(expected));
    });

    test("Use widget colors in chat reaches the hint over a reaction", async ({ page, request }) => {
      const chat = await createChat(request, { name: "Reactions", mode: "conversation", characterIds: [characterId] });
      try {
        const sent = await request.post(`/api/chats/${chat.id}/messages`, {
          data: {
            role: "assistant",
            characterId,
            content: "Hi.",
            extra: { reactions: [{ emoji: "📚", by: ["user"] }] },
          },
        });
        expect(sent.ok()).toBeTruthy();
        await openChat(page, chat.id, { theme: "dark", appAccentPulseMode: false, chatWidgetPreset: "mari" });
        await useWidgetColors(page);
        await page.locator(".mari-message-reactions button").first().hover();
        const hint = page.locator("body > .mari-menu.pointer-events-none");
        await expect(hint).toBeVisible();
        const { color, image } = await surface(hint);
        await useWidgetColors(page, false);
        await expect.poll(() => surface(hint)).not.toMatchObject({ color, image });
      } finally {
        await request.delete(`/api/chats/${chat.id}?force=true`);
      }
    });

    test("--mari-menu-* restyles menus and leaves the windows alone", async ({ page }) => {
      const window = await openWithWindow(page, chatId, "dark", WINDOW_THEME);
      const before = await surface(window);
      await page.addStyleTag({
        content:
          ":root { --mari-menu-bg: rgb(10 20 30 / 0.4); --mari-menu-radius: 3px; --mari-menu-text: rgb(1 2 3); }",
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

    test("the switch in Settings tints menus, is off at first, and stays on after a reload", async ({ page }) => {
      const ui = { theme: "dark", appAccentPulseMode: false, chatSettingsMoveTipDismissed: true } as const;
      await prepareApp(page, { chatId, ui, mode: "if-missing" });
      await page.goto("/");
      await expect(message(page)).toBeVisible();
      const plain = await menuLook(page);
      expect(plain.image).toBe("none");
      await clickTopbarPanel(page, "settings");
      await page.getByRole("tab", { name: "Appearance", exact: true }).click();
      await page.getByRole("button", { name: "All settings", exact: true }).click();
      const toggle = page.getByLabel("Tint menus with the accent color", { exact: true });
      await expect(toggle).not.toBeChecked();
      await page.getByText("Tint menus with the accent color", { exact: true }).click();
      await expect(toggle).toBeChecked();
      const tinted = await menuLook(page);
      expect(tinted).toEqual({ ...plain, image: tinted.image });
      expect(tinted.image).toContain("linear-gradient(135deg");

      await page.reload();
      await expect(message(page)).toBeVisible();
      await expect.poll(() => menuLook(page)).toEqual(tinted);
    });

    for (const paint of ["a theme's windows", "the chat's widget colors", "a theme and the widget colors"] as const) {
      test(`the accent tint lies over ${paint} on every menu, and leaves the windows alone`, async ({ page }) => {
        const window = await openWithWindow(page, chatId, "dark", paint.includes("theme") ? WINDOW_THEME : "");
        if (paint.includes("widget")) await useWidgetColors(page);
        const expected = await surface(window);
        await tintMenus(page);
        expect(await surface(window)).toEqual(expected);
        const tint = (await menuLook(page)).image;
        const layer = tint.slice(0, tint.length - `, ${expected.image}`.length);
        expect(layer).toMatch(/^linear-gradient\(135deg/u);
        await eachMenu(page, async (target) =>
          expect(await surface(target)).toEqual({ ...expected, image: `${layer}, ${expected.image}` }),
        );
      });
    }

    test("the accent tint follows RGB Mode, a theme can set its color, and the UI Editor replaces it", async ({
      page,
    }) => {
      await openChat(page, chatId, { theme: "dark", appAccentPulseMode: false, chatSettingsMoveTipDismissed: true });
      await expect(message(page)).toBeVisible();
      const plain = await menuLook(page);
      // The color holds still while a text field has focus.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await tintMenus(page, { appAccentRgbMode: true });
      const first = (await menuLook(page)).image;
      await expect.poll(async () => (await menuLook(page)).image).not.toBe(first);

      const theme = await page.addStyleTag({ content: ":root { --mari-menu-tint: rgb(0 0 255); }" });
      expect((await menuLook(page)).image).toMatch(/color\(srgb 0 0 1 \/ 0\.31\)/u);
      // A value that is no color tints nothing; the menu keeps its own background.
      await theme.evaluate((style) => (style.textContent = ":root { --mari-menu-tint: linear-gradient(red, blue); }"));
      const broken = await menuLook(page);
      expect(broken.color).toBe(plain.color);
      expect(broken.image).not.toMatch(/0\.31/u);

      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().saveUiStyleOverride("menus", { background: "rgb(4, 5, 6)" });
      });
      await expect.poll(() => menuLook(page)).toMatchObject({ color: "rgb(4, 5, 6)", image: "none" });
    });

    test("the arrow of the Chat Settings tip has the tip's background, tinted or set in the UI Editor", async ({
      page,
    }) => {
      await openChat(page, chatId, { theme: "dark", appAccentPulseMode: false, chatSettingsMoveTipDismissed: false });
      const tip = page.locator("[data-chat-settings-move-tip]");
      const arrow = tip.locator("> span[aria-hidden]");
      await expect(tip).toBeVisible();
      const paint = async (target: Locator) => {
        const { color, image } = await surface(target);
        return { color, image };
      };
      await tintMenus(page);
      expect((await paint(tip)).image).toContain("linear-gradient(135deg");
      expect(await paint(arrow)).toEqual(await paint(tip));
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().saveUiStyleOverride("menus", { background: "rgb(4, 5, 6)" });
      });
      await expect.poll(() => paint(tip)).toEqual({ color: "rgb(4, 5, 6)", image: "none" });
      expect(await paint(arrow)).toEqual(await paint(tip));
    });

    for (const [accent, theme] of [
      ["#ffffff", "dark"],
      ["#ffe14d", "dark"],
      ["#000000", "light"],
    ] as const) {
      test(`small gray text stays readable on a menu tinted with ${accent} in ${theme}`, async ({ page }) => {
        await openChat(page, chatId, { theme, appAccentPulseMode: false, chatSettingsMoveTipDismissed: true });
        await expect(message(page)).toBeVisible();
        await tintMenus(page, { appAccentColor: accent });
        await expect(page.locator("html")).toHaveCSS("--marinara-app-accent-solid", new RegExp(accent, "iu"));
        const contrast = await page.evaluate(() => {
          const menu = document.body.appendChild(document.createElement("div"));
          menu.className = "mari-menu";
          // The second line of a list's rows (PickerParts).
          const text = menu.appendChild(document.createElement("span"));
          text.className = "text-foreground/65";
          const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
          const strongest = /color\(srgb [^)]+\)/u.exec(getComputedStyle(menu).backgroundImage)![0];
          const page = getComputedStyle(document.documentElement).getPropertyValue("--background");
          const luminance = (...layers: string[]) => {
            for (const layer of [page, getComputedStyle(menu).backgroundColor, strongest, ...layers]) {
              context.fillStyle = layer;
              context.fillRect(0, 0, 1, 1);
            }
            const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data].map((value) =>
              value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4,
            ) as [number, number, number];
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
          };
          const [behind, ink] = [luminance(), luminance(getComputedStyle(text).color)];
          menu.remove();
          return (Math.max(behind, ink) + 0.05) / (Math.min(behind, ink) + 0.05);
        });
        expect(contrast).toBeGreaterThan(4.2);
      });
    }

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

    for (const [look, css, ink] of [
      ["the app's colors", "", null],
      ["light windows", ":root { --mari-window-bg: rgb(245 245 245); --mari-window-text: #111111; }", 17],
    ] as const) {
      test(`the row under the pointer is a shade of the menu's text, with ${look}`, async ({ page }) => {
        await openWithWindow(page, chatId, "dark", css);
        await page.getByRole("button", { name: "Attach and more", exact: true }).click();
        const row = page.locator(".mari-chat-input-popup").getByText("Roll dice", { exact: true });
        await row.hover();
        const painted = () =>
          row.evaluate((element) => {
            for (let box: Element | null = element; box && !box.matches(".mari-menu"); box = box.parentElement) {
              const color = getComputedStyle(box).backgroundColor;
              if (color !== "rgba(0, 0, 0, 0)") return color;
            }
            return "none";
          });
        // Gray and see-through. It was the app's purple hover color, #2a1a3e, on a menu of any color.
        await expect.poll(painted).toMatch(/^color\(srgb ([\d.]+) \1 \1 \/ 0\.(09\d*|1)\)$/u);
        if (ink !== null) expect(Number((await painted()).split(" ")[1])).toBeCloseTo(ink / 255, 2);
      });
    }

    test("the status rows show the menu through, and the picked one is marked", async ({ page }) => {
      await openChat(page, chatId, { theme: "dark", appAccentPulseMode: false, sidebarOpen: true });
      const open = page.getByRole("button", { name: "Change activity status", exact: true });
      await open.click();
      const rows = page.getByRole("menu", { name: "Change activity status", exact: true }).getByRole("menuitemradio");
      await expect(rows).toHaveCount(4);
      await page.mouse.move(5, 5);
      for (const row of await rows.all()) await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const idle = rows.filter({ hasText: "Idle" });
      await expect(idle).not.toBeChecked();
      await idle.click();
      await expect(rows).toHaveCount(0);
      // By keyboard: the picked row has the focus, the arrows move it, and closing gives it back to the button.
      await expect(open).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(idle).toBeChecked();
      await expect(idle).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(rows.filter({ hasText: "Do Not Disturb" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(rows).toHaveCount(0);
      await expect(open).toBeFocused();
      // A press elsewhere keeps the focus it gave.
      await open.click();
      await expect(rows).toHaveCount(4);
      await page.locator("textarea[data-chat-composer]").click();
      await expect(rows).toHaveCount(0);
      await expect(page.locator("textarea[data-chat-composer]")).toBeFocused();
    });

    for (const widgetColors of [false, true]) {
      test(`a tinted menu shows through its search field, widget colors ${widgetColors ? "on" : "off"}`, async ({
        page,
      }) => {
        await openWithWindow(page, chatId, "dark");
        await useWidgetColors(page, widgetColors);
        await tintMenus(page);
        await composer(page)
          .getByRole("button", { name: /^Model:/ })
          .click();
        const search = page.locator("[data-quick-connection-menu] [data-switcher-search]");
        await expect(search).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        // Its frame has the faint fill of a list's search box.
        await expect(page.locator("[data-quick-connection-menu] .mari-chrome-field")).toHaveCSS(
          "background-color",
          /\/ 0\.0[34]\d*\)$/u,
        );
      });
    }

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
      // Menus elsewhere (a lorebook entry's, an editor's, the schedule's) name these colors for their text.
      await page.evaluate(() => {
        const names = ["popover-foreground", "editor-text", "editor-muted", "chrome-panel-text", "chrome-panel-muted"];
        const texts = names.map((name) => {
          const token = name.startsWith("editor") ? `marinara-${name}` : name.replace("chrome", "marinara-chat-chrome");
          return `<p style="color: var(--${token})">${name}</p>`;
        });
        document.body.insertAdjacentHTML("beforeend", `<div id="bare-menu" class="mari-menu">${texts.join("")}</div>`);
      });
      expect(await faint(page.locator("#bare-menu"))).toEqual([]);
      await page.evaluate(() => document.getElementById("bare-menu")!.remove());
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
      for (const widgetColors of [false, true]) {
        test(`reduced effects put menus on an opaque background: ${look}, Use widget colors in chat ${widgetColors ? "on" : "off"}`, async ({
          page,
        }) => {
          await openWithWindow(page, chatId, "dark", css);
          await page.evaluate(() => void (document.documentElement.dataset.marinaraReducedEffects = "true"));
          await useWidgetColors(page, widgetColors);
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
});
