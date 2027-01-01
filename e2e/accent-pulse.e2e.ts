import { clickTopbarPanel } from "./topbar-navigation.js";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { MARINARA_GRADIENT_PRESET } from "../packages/client/src/lib/css-colors.js";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function openAppearance(page: Page) {
  await clickTopbarPanel(page, "settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
}

async function readAccentPreferences(page: Page) {
  return page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    const state = useUIStore.getState();
    return {
      color: state.appAccentColor,
      pulse: state.appAccentPulseMode,
      rgb: state.appAccentRgbMode,
      ready: state.settingsSyncReady,
    };
  });
}

test.describe("Marinara accent defaults", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
    await page.addInitScript((appVersion) => {
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    }, version);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`default gradient, editable device Pulse, reload and reset (${theme})`, async ({ page }, testInfo) => {
      // A load, a reload, a screenshot and a dozen clicks: each click waits 2-4 s for a stable frame on CI
      // WebKit, so the steps alone took 50-66 s there (runs 42053259370, 42060999461, 42073643163; 13-15 s on a Mac).
      test.setTimeout(120_000);
      // The reset turns the seasonal themes back on, so this needs a day without one.
      await page.clock.install({ time: new Date(2027, 5, 15, 12) });
      await seedUIState(
        page,
        {
          hasCompletedOnboarding: true,
          rightPanelOpen: false,
          sidebarOpen: false,
          theme,
        },
        "if-missing",
      );
      await page.goto("/");
      await expect
        .poll(() => readAccentPreferences(page))
        .toEqual({
          color: "",
          pulse: false,
          rgb: false,
          ready: true,
        });
      const root = page.locator("html");
      await expect
        .poll(() =>
          root.evaluate((element) =>
            getComputedStyle(element).getPropertyValue("--marinara-app-accent-static-gradient").trim(),
          ),
        )
        .toBe(MARINARA_GRADIENT_PRESET);
      await expect(root).toHaveAttribute("data-marinara-chat-chrome-accent-mode", "gradient");
      await openAppearance(page);
      const pulse = page.getByLabel("Pulse accent colors", { exact: true });
      await expect(pulse).toBeChecked({ checked: false });
      const picker = page.locator("#settings-control-app-accent-color");
      await picker.scrollIntoViewIfNeeded();
      await testInfo.attach(`default-${theme}-appearance.png`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
      await picker.getByRole("button", { name: "Default Marinara gradient", exact: true }).click();
      for (const [index, color] of ["#ec4b97", "#f29744", "#36cdde"].entries()) {
        await expect(picker.getByRole("textbox", { name: `Edit color stop ${index + 1}`, exact: true })).toHaveValue(
          color,
        );
      }
      // The ready-made colours and gradients sit in the picker's Colors tab, beside Custom.
      const showPalette = () => picker.getByRole("button", { name: "Colors", exact: true }).click();
      await showPalette();
      await expect(picker.getByRole("button", { name: "Marinara gradient", exact: true })).toBeVisible();

      // Exercise the actual picker and switch, then preserve both explicit choices through reload.
      await picker.getByRole("button", { name: "Solid", exact: true }).click();
      await showPalette();
      await picker.getByRole("button", { name: "#1e90ff", exact: true }).click();
      await page.getByText("Pulse accent colors", { exact: true }).click();
      await page.reload();
      await expect
        .poll(() => readAccentPreferences(page))
        .toEqual({
          color: "#1e90ff",
          pulse: true,
          rgb: false,
          ready: true,
        });
      // Persisted panel state already reopens Appearance after reload.
      await expect(pulse).toBeChecked({ checked: true });
      await picker.getByRole("button", { name: "Reset to default", exact: true }).click();
      await expect(picker.getByRole("button", { name: "Default Marinara gradient", exact: true })).toBeVisible();
      await expect(pulse).toBeChecked({ checked: true });
      await picker.getByRole("button", { name: "Default Marinara gradient", exact: true }).click();
      await showPalette();
      await picker.getByRole("button", { name: "Gay RGB rainbow", exact: true }).click();
      await picker.getByRole("button", { name: "Marinara gradient", exact: true }).click();
      // Choosing the default preset restores the existing "follow default" sentinel.
      await expect.poll(async () => (await readAccentPreferences(page)).color).toBe("");
      await page.getByRole("button", { name: "Reset appearance", exact: true }).click();
      await expect
        .poll(() => readAccentPreferences(page))
        .toEqual({
          color: "",
          pulse: false,
          rgb: false,
          ready: true,
        });
      await expect(pulse).toBeChecked({ checked: false });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(root).not.toHaveAttribute("data-marinara-accent-animation");
      await expect
        .poll(() =>
          root.evaluate((element) =>
            getComputedStyle(element).getPropertyValue("--marinara-app-accent-gradient").trim(),
          ),
        )
        .toBe(MARINARA_GRADIENT_PRESET);
    });
  }

  test("steady defaults survive narrow desktop and wide mobile windows and legacy sync", async ({ page }, testInfo) => {
    const desktop = testInfo.project.name.includes("desktop");
    await page.setViewportSize({ width: desktop ? 600 : 1200, height: 900 });
    await seedUIState(page, { hasCompletedOnboarding: true });
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({
        json: { value: JSON.stringify({ appAccentColor: "#1e90ff", appAccentPulseMode: !desktop }) },
      }),
    );
    await page.goto("/");
    await expect
      .poll(() => readAccentPreferences(page))
      .toEqual({
        color: "#1e90ff",
        pulse: false,
        rgb: false,
        ready: true,
      });
  });

  test("a custom theme supplies the steady accent without Pulse and yields to an explicit picker choice", async ({
    page,
  }) => {
    await page.route("**/api/themes", (route) =>
      route.fulfill({
        json: [{ id: "steady-accent", name: "Steady accent", css: ":root { --primary: #14b8a6; }", isActive: true }],
      }),
    );
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      appAccentColor: "",
      appAccentPulseMode: false,
      appAccentRgbMode: false,
    });
    await page.goto("/");
    await expect.poll(async () => (await readAccentPreferences(page)).ready).toBe(true);
    const root = page.locator("html");
    await expect(page.locator("#marinara-custom-theme")).toHaveCount(1);
    for (const [picker, expected] of [
      ["", "#14b8a6"],
      ["#6366f1", "#6366f1"],
      ["", "#14b8a6"],
    ]) {
      await page.evaluate(async (color) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setAppAccentColor(color);
      }, picker);
      await expect
        .poll(() =>
          root.evaluate((element) => getComputedStyle(element).getPropertyValue("--marinara-app-accent-static").trim()),
        )
        .toBe(expected);
      await expect(root).not.toHaveAttribute("data-marinara-accent-animation");
    }
  });

  for (const legacyColor of ["", "linear-gradient(90deg, #1e90ff, #22a6b3)"]) {
    test(`legacy RGB keeps its animation choice (${legacyColor ? "gradient" : "scheme default"})`, async ({ page }) => {
      await page.addInitScript(
        ({ persistence, color }) => {
          localStorage.setItem(
            persistence.name,
            JSON.stringify({
              version: 60,
              state: {
                hasCompletedOnboarding: true,
                chibiProfessorMariEnabled: false,
                appAccentColor: color,
                appAccentRgbMode: true,
              },
            }),
          );
        },
        { persistence: UI_PERSISTENCE, color: legacyColor },
      );
      await page.goto("/");
      await expect
        .poll(() => readAccentPreferences(page))
        .toEqual({
          color: legacyColor,
          pulse: !legacyColor,
          rgb: !!legacyColor,
          ready: true,
        });
    });
  }

  test("new relationship and timer widgets follow the accent while saved colors survive", async ({ page }) => {
    await seedUIState(page, { hasCompletedOnboarding: true });
    await page.goto("/");
    const widgets = await page.evaluate(async () => {
      const { createDefaultGameHudWidget, normalizeGameHudWidgets } = await import(
        "/src/components/game/GameWidgetSetupEditor.tsx" as string
      );
      return ["relationship_meter", "timer"].map((type) => {
        const widget = createDefaultGameHudWidget(type, []);
        const [saved] = normalizeGameHudWidgets([{ ...widget, accent: "#f472b6" }]);
        return { defaultAccent: widget.accent, savedAccent: saved.accent };
      });
    });
    expect(widgets).toEqual([
      { defaultAccent: "var(--marinara-chat-chrome-accent)", savedAccent: "#f472b6" },
      { defaultAccent: "var(--marinara-chat-chrome-accent)", savedAccent: "#f472b6" },
    ]);
  });

  for (const savedPulse of [undefined, false, true]) {
    test(`legacy preferences preserve color and Pulse=${String(savedPulse)}`, async ({ page }) => {
      await page.addInitScript(
        ({ persistence, pulse }) => {
          localStorage.setItem(
            persistence.name,
            JSON.stringify({
              version: 100,
              state: {
                hasCompletedOnboarding: true,
                chibiProfessorMariEnabled: false,
                appAccentColor: "#d4acfb",
                appAccentPulseMode: pulse,
              },
            }),
          );
        },
        { persistence: UI_PERSISTENCE, pulse: savedPulse },
      );
      await page.goto("/");
      await expect
        .poll(() => readAccentPreferences(page))
        .toEqual({
          color: "#d4acfb",
          pulse: savedPulse ?? false,
          rgb: false,
          ready: true,
        });
    });
  }
});

async function runningHomeAnimations(page: Page) {
  return page.locator('[data-component="HomeBrowserHub"]').evaluate((home) =>
    home
      .getAnimations({ subtree: true })
      .filter((animation) => animation.playState === "running" && animation.effect?.getTiming().iterations === Infinity)
      .map((animation) => (animation instanceof CSSAnimation ? animation.animationName : "other")),
  );
}

for (const color of ["#a78bfa", "linear-gradient(90deg, #a78bfa, #ec4899, #22d3ee)"]) {
  for (const theme of ["dark", "light"] as const) {
    test(`mobile Accent Pulse keeps idle settings quiet (${color.startsWith("#") ? "solid" : "gradient"}, ${theme})`, async ({
      page,
    }, testInfo) => {
      test.skip(!testInfo.project.name.includes("mobile"), "Touch-screen rendering budget.");
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        rightPanelOpen: false,
        sidebarOpen: false,
        appAccentColor: color,
        appAccentPulseMode: true,
        appAccentRgbMode: false,
        theme,
      });
      await page.addInitScript((appVersion) => {
        localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      }, version);
      // Keep another browser project's synced Appearance choices out of this fixture.
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
      await page.goto("/");
      await clickTopbarPanel(page, "settings", "tap");
      await page.getByRole("tab", { name: "Appearance", exact: true }).tap();
      await expect(page.getByLabel("Accent Pulse", { exact: true })).toBeChecked();
      const root = page.locator("html");
      await expect(root).toHaveAttribute("data-marinara-accent-animation");
      const firstAccent = await root.evaluate((element) => element.style.getPropertyValue("--primary"));
      await expect
        .poll(() => root.evaluate((element) => element.style.getPropertyValue("--primary")))
        .not.toBe(firstAccent);

      // Sample real transition events while idle, rather than asserting a CSS rule's text.
      const rendering = await page.evaluate(async () => {
        const paintTransitions = new Set<string>();
        const onTransition = (event: TransitionEvent) => {
          if (/color|shadow|filter|background/i.test(event.propertyName)) paintTransitions.add(event.propertyName);
        };
        document.addEventListener("transitionrun", onTransition);
        const before = document.documentElement.style.getPropertyValue("--primary");
        try {
          await new Promise((resolve) => setTimeout(resolve, 2_500));
          return {
            paintTransitions: [...paintTransitions],
            before,
            after: document.documentElement.style.getPropertyValue("--primary"),
          };
        } finally {
          document.removeEventListener("transitionrun", onTransition);
        }
      });
      expect(rendering.after).not.toBe(rendering.before);
      expect(rendering.paintTransitions).toEqual([]);
      await expect.poll(() => runningHomeAnimations(page)).toEqual([]);
      await testInfo.attach("idle-appearance.png", { body: await page.screenshot(), contentType: "image/png" });

      // Returning to Home restores its visible ambient effects.
      await clickTopbarPanel(page, "settings", "tap");
      await expect.poll(async () => (await runningHomeAnimations(page)).length).toBeGreaterThan(0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(root).not.toHaveAttribute("data-marinara-accent-animation");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect(root).toHaveAttribute("data-marinara-accent-animation");
    });
  }
}

test("Pulse holds its colour while nobody uses the app and goes on from it @desktop-only", async ({ page }) => {
  await page.clock.install();
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    appAccentColor: "linear-gradient(90deg, #ff0000, #00ff00, #0000ff)",
    appAccentPulseMode: true,
    appAccentRgbMode: false,
  });
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  await page.goto("/");
  await expect(page.locator('[data-component="HomeBrowserHub"]')).toBeVisible({ timeout: 30_000 });
  const root = page.locator("html");
  // Every accent the ticks write, as red, green and blue from 0 to 255.
  await page.evaluate(() => {
    const written: number[][] = [];
    const probe = document.body.appendChild(document.createElement("span"));
    const read = () => {
      probe.style.color = document.documentElement.style.getPropertyValue("--primary");
      const color = getComputedStyle(probe).color;
      const channels = (color.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).slice(0, 3).map(Number);
      return color.startsWith("rgb") ? channels : channels.map((channel) => channel * 255);
    };
    new MutationObserver(() => {
      const accent = read();
      if (String(accent) !== String(written.at(-1))) written.push(accent);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    Object.assign(window, { writtenAccents: written });
  });
  const written = () => page.evaluate(() => (window as unknown as { writtenAccents: number[][] }).writtenAccents);

  await page.mouse.move(2, 2);
  await expect.poll(async () => (await written()).length).toBeGreaterThan(1);
  await page.clock.runFor(31_000);
  await expect(root).toHaveAttribute("data-marinara-idle-rest", "true");
  const atRest = await written();
  // Half a colour cycle (18 seconds) more than some whole ones, so an accent that ran on would come back far away.
  await page.clock.runFor(62_000);
  await expect(root).toHaveAttribute("data-marinara-accent-animation", "gradient");
  expect(await written()).toEqual(atRest);

  await page.mouse.move(240, 320);
  await expect(root).not.toHaveAttribute("data-marinara-idle-rest");
  await expect.poll(async () => (await written()).length).toBeGreaterThan(atRest.length);
  const held = atRest.at(-1)!;
  const next = (await written())[atRest.length]!;
  // One tick changes a channel by 33 at most.
  expect(Math.max(...next.map((channel, index) => Math.abs(channel - held[index]!)))).toBeLessThan(40);
});

for (const theme of ["dark", "light"] as const) {
  test(`shared shell borders and mobile bookmarks follow the selected accent (${theme})`, async ({ page }, info) => {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chibiProfessorMariEnabled: false,
      appAccentColor: "#3b82f6",
      appAccentPulseMode: false,
      theme,
    });
    await page.addInitScript((appVersion) => {
      localStorage.removeItem("marinara-active-chat-id");
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    }, version);
    await page.goto("/");
    const home = page.locator('[data-component="HomeBrowserHub"]');
    // Wait for the cold Home chunk before checking the rendered shell surfaces.
    await expect(home).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => (await readAccentPreferences(page)).ready).toBe(true);
    await page.screenshot({ path: info.outputPath(`home-borders-${theme}.png`), animations: "disabled" });
    const renderedColor = (expression: string) =>
      page.evaluate((color) => {
        const probe = document.createElement("span");
        probe.style.color = color;
        document.body.append(probe);
        const value = getComputedStyle(probe).color;
        probe.remove();
        return value;
      }, expression);
    const borderMix = theme === "dark" ? 20 : 27;
    for (const color of ["#3b82f6", "#14b8a6"]) {
      await page.evaluate(async (accent) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setAppAccentColor(accent);
      }, color);
      await expect.poll(async () => (await readAccentPreferences(page)).color).toBe(color);
      const border = `color-mix(in srgb, ${color} ${borderMix}%, transparent)`;
      await expect(home.locator(":scope > div")).toHaveCSS(
        "border-top-color",
        await renderedColor(`color-mix(in oklab, ${border} 75%, transparent)`),
      );
      const bookmark = page.locator('[data-component="HomeBrowserHub.MobileBookmarksTrigger"]');
      if (info.project.name.includes("mobile")) {
        await expect(bookmark).toHaveCSS("color", await renderedColor(color));
        await bookmark.tap();
        await expect(bookmark).toHaveAttribute("aria-expanded", "true");
        await expect(bookmark).toHaveCSS("color", await renderedColor(color));
        await bookmark.tap();
      }
      await clickTopbarPanel(page, "settings");
      await page.getByRole("tab", { name: "Appearance", exact: true }).click();
      await expect(page.locator(".mari-right-panel:visible")).toHaveCSS(
        "background-color",
        await renderedColor("var(--sidebar)"),
      );
      await expect(page.locator(".mari-right-panel-header:visible")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      // A section draws its surface on its group of rows, like Mari's side panels (#10553), not on itself.
      await expect(page.locator("#settings-section-app-style")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(page.locator("#settings-section-app-style > .mari-settings-section__content")).toHaveCSS(
        "background-color",
        await renderedColor("var(--sidebar)"),
      );
      // A select has the look every text field shares (#12183): its surface is the field's own, its border the accent's.
      const themeMode = page.locator('#settings-control-theme-mode [role="combobox"]');
      await expect(themeMode).toHaveCSS(
        "background-color",
        await renderedColor("var(--marinara-chat-chrome-input-bg)"),
      );
      await expect(themeMode).toHaveCSS(
        "border-top-color",
        await renderedColor(`color-mix(in srgb, ${color} 14%, transparent)`),
      );
      const settingsHeader = page.locator(".mari-right-panel-header:visible > div.absolute");
      await expect(settingsHeader).toHaveCSS(
        "background-color",
        await renderedColor(`color-mix(in oklab, ${border} 30%, transparent)`),
      );
      const modes = page.getByRole("group", { name: "Appearance by chat mode", exact: true });
      await expect(modes).toHaveCSS("border-top-color", await renderedColor(border));
      await expect(modes.getByRole("button", { name: "App", exact: true })).toHaveCSS(
        "border-right-color",
        await renderedColor(border),
      );
      // The shared Tabs (#9455) draw Settings' categories as one segmented bar, edged in the accent.
      await expect(page.getByRole("tablist", { name: "Settings categories", exact: true })).toHaveCSS(
        "border-top-color",
        await renderedColor(`color-mix(in srgb, ${color} 12%, transparent)`),
      );
      await expect(page.getByRole("button", { name: /^Quick Access/u }).locator("../..")).toHaveCSS(
        "border-top-color",
        await renderedColor(`color-mix(in oklab, ${border} 60%, transparent)`),
      );
      if (!info.project.name.includes("mobile")) {
        const edgeColor = await renderedColor(`color-mix(in srgb, ${color} 14%, var(--background) 86%)`);
        await expect
          .poll(() =>
            page
              // The one sidebar draws its inner edge on the wrapper that holds Chats and the panels.
              .locator('[data-component="SidebarSlotPanel"].mari-shell-panel-edge:visible')
              .evaluate((element) => getComputedStyle(element, "::after").backgroundColor),
          )
          .toBe(edgeColor);
      }
      await page.screenshot({
        path: info.outputPath(`settings-borders-${theme}-${color.slice(1)}.png`),
        animations: "disabled",
      });
      if (!info.project.name.includes("mobile")) {
        const pointerSetting = page.locator("#settings-control-custom-cursor");
        await pointerSetting.hover();
        await expect(pointerSetting).toHaveCSS(
          "background-color",
          await renderedColor("color-mix(in oklab, var(--marinara-chat-chrome-highlight-bg) 50%, transparent)"),
        );
        await page.mouse.move(0, 0);
      }
      await clickTopbarPanel(page, "settings");
    }
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`legacy package frames inherit the host accent without replacing app branding (${theme})`, async ({ page }) => {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      appAccentColor: "#20b080",
      appAccentPulseMode: false,
      appAccentRgbMode: false,
      theme,
    });
    await page.goto("/");
    await expect.poll(async () => (await readAccentPreferences(page)).ready).toBe(true);
    await page.evaluate(() => {
      const fixture = document.createElement("div");
      fixture.id = "legacy-package-accent-proof";
      // Old published bundles append this scoped copy of Engine defaults after the host stylesheet.
      fixture.innerHTML = ["noodle", "slurp", "slurp2"]
        .map(
          (id) => `
          <style>@scope (marinara-capability-${id}, [data-marinara-capability-scope="${id}"]) {
            :scope {
              --primary: #ec4b97;
              --marinara-app-accent-solid: var(--primary);
              --marinara-chat-chrome-accent: var(--marinara-app-accent-solid);
              --marinara-chat-chrome-panel-border: color-mix(in srgb, var(--marinara-chat-chrome-accent) 16%, transparent);
            }
          }</style>
          <marinara-capability-${id} class="legacy-accent-frame" style="border:1px solid var(--marinara-chat-chrome-panel-border)"></marinara-capability-${id}>
          <div data-marinara-capability-scope="${id}" class="legacy-accent-frame" style="border:1px solid var(--marinara-chat-chrome-panel-border)">
            <span class="legacy-brand" style="--noodle-accent:${id === "noodle" ? "#7ea7ff" : "#ff7ec1"};color:var(--noodle-accent)"></span>
          </div>`,
        )
        .join("");
      document.body.append(fixture);
    });
    for (const accent of ["#20b080", "#8060ff"]) {
      await page.evaluate(async (color) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setAppAccentColor(color);
      }, accent);
      const border = await page.evaluate((color) => {
        const reference = document.createElement("span");
        reference.style.border = `1px solid color-mix(in srgb, ${color} 16%, transparent)`;
        document.body.append(reference);
        const rendered = getComputedStyle(reference).borderTopColor;
        reference.remove();
        return rendered;
      }, accent);
      await expect
        .poll(() =>
          page.locator("#legacy-package-accent-proof .legacy-accent-frame").evaluateAll((frames) =>
            frames.map((frame) => ({
              accent: getComputedStyle(frame).getPropertyValue("--marinara-chat-chrome-accent").trim(),
              border: getComputedStyle(frame).borderTopColor,
            })),
          ),
        )
        .toEqual(
          Array.from({ length: 6 }, () => ({
            accent,
            border,
          })),
        );
    }
    await expect(page.locator(".legacy-brand").nth(0)).toHaveCSS("color", "rgb(126, 167, 255)");
    await expect(page.locator(".legacy-brand").nth(1)).toHaveCSS("color", "rgb(255, 126, 193)");
    await expect(page.locator(".legacy-brand").nth(2)).toHaveCSS("color", "rgb(255, 126, 193)");
    const explicitTheme = page.locator('#legacy-package-accent-proof [data-marinara-capability-scope="slurp2"]');
    await explicitTheme.evaluate((element) => {
      (element as HTMLElement).style.setProperty("--marinara-chat-chrome-accent", "#ff7ec1");
    });
    expect(
      await explicitTheme.evaluate((element) =>
        getComputedStyle(element).getPropertyValue("--marinara-chat-chrome-accent").trim(),
      ),
    ).toBe("#ff7ec1");
  });
}

test("fresh installs and Appearance reset keep accent animation off", async ({ page }) => {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await page.addInitScript(
    (appVersion) => localStorage.setItem("marinara:whats-new:seen-version", appVersion),
    version,
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false }, "if-missing");
  await page.goto("/");
  await expect.poll(() => readAccentPreferences(page)).toEqual({ color: "", pulse: false, rgb: false, ready: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-marinara-accent-animation");
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setAppAccentPulseMode(true);
  });
  await expect
    .poll(() =>
      page.evaluate(
        (name) => JSON.parse(localStorage.getItem(name) ?? "{}").state?.appAccentPulseMode,
        UI_PERSISTENCE.name,
      ),
    )
    .toBe(true);
  await page.reload();
  await expect.poll(async () => (await readAccentPreferences(page)).pulse).toBe(true);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().resetAppearanceSettings();
  });
  await expect.poll(() => readAccentPreferences(page)).toEqual({ color: "", pulse: false, rgb: false, ready: true });
  await expect(page.locator("html")).not.toHaveAttribute("data-marinara-accent-animation");
});

// Let startup timers run normally. The pause target stays ahead of the entire 60 s test,
// even when WebKit takes more than a second between reading the clock and pausing it.
async function installAccentClock(page: Page) {
  const pauseAt = Date.now();
  // At 90 s the rainbow is changing. At 120 s its last and first stops are both red.
  await page.clock.install({ time: pauseAt - 90_000 });
  return pauseAt;
}

async function pauseWhileActive(page: Page, pauseAt: number) {
  await page.clock.pauseAt(pauseAt);
  // Advancing the clock by 90 seconds puts the app to sleep. A user about to open a sidebar wakes it.
  await page.mouse.move(2, 2);
  await expect(page.locator("html")).not.toHaveAttribute("data-marinara-idle-rest");
}

async function waitForSidebarMotion(page: Page) {
  // The clock is fake, but the slide is a real 220 ms CSS transition and a tick skips while it runs. Advance the
  // clock only once the slide has ended, or every tick can still land inside it (run 46557669960).
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .getAnimations()
          .some(
            (animation) =>
              animation instanceof CSSTransition &&
              animation.transitionProperty === "width" &&
              (animation.effect as KeyframeEffect | null)?.target instanceof Element &&
              ((animation.effect as KeyframeEffect).target as Element).matches(
                ".mari-shell-panel-slot, .mari-dock-space",
              ),
          ),
      ),
    )
    .toBe(false);
}

for (const panel of ["chats", "resources", "tracker"] as const) {
  for (const opening of [true, false]) {
    test(`accent ticks wait for ${panel} sidebar ${opening ? "opening" : "closing"} and resume afterward`, async ({
      page,
    }, info) => {
      await page.setViewportSize({
        width: panel === "resources" ? 1440 : panel === "tracker" ? 768 : 390,
        height: 844,
      });
      const pauseAt = await installAccentClock(page);
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
      await page.addInitScript((appVersion) => {
        localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      }, version);
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        sidebarOpen: panel === "chats" && !opening,
        rightPanelOpen: panel === "resources" && !opening,
        trackerPanelOpen: panel === "tracker" && !opening,
        appAccentColor: "#1e90ff",
        appAccentPulseMode: false,
        appAccentRgbMode: false,
      });
      await page.goto("/");
      await expect.poll(async () => (await readAccentPreferences(page)).ready).toBe(true);
      await pauseWhileActive(page, pauseAt);
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setAppAccentRgbMode(true);
      });
      await expect(page.locator("html")).toHaveAttribute("data-marinara-accent-animation", "gradient");
      const liveAccent = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"));
      const before = await liveAccent();
      await page.clock.runFor(400);
      await page.evaluate(
        async ({ panel, opening }) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          const state = useUIStore.getState();
          if (panel === "chats") state.setSidebarOpen(opening);
          else if (panel === "resources") {
            if (opening) state.openRightPanel("characters");
            else state.closeRightPanel();
          } else state.setTrackerPanelOpen(opening);
        },
        { panel, opening },
      );
      // The next 500 ms accent tick lands 100 ms into the slide. A root-token write here restyles the app.
      await page.clock.runFor(100);
      expect(await liveAccent()).toBe(before);
      await waitForSidebarMotion(page);
      await page.clock.runFor(1100);
      expect(await liveAccent()).not.toBe(before);
      await page.clock.resume();
      await expect(page.locator('[data-component="TopBar"]')).toBeVisible();
      if (opening && panel !== "tracker") {
        await expect(
          page.locator(`[data-component="${panel === "chats" ? "ChatSidebar" : "RightPanel"}"]`),
        ).toBeVisible();
      }
      if (panel !== "tracker") {
        await page.screenshot({
          path: info.outputPath(`${panel}-${opening ? "open" : "closed"}.png`),
          animations: "disabled",
        });
        if (panel === "resources" && opening) {
          await page.setViewportSize({ width: 768, height: 844 });
          await expect(page.locator('[data-component="RightPanel"]')).toBeVisible();
          await page.screenshot({ path: info.outputPath("resources-open-tablet.png"), animations: "disabled" });
        }
      }
    });
  }
}

test("accent ticks wait throughout a sidebar resize drag and resume after release", async ({ page }, info) => {
  test.skip(!info.project.name.includes("desktop"), "Desktop sidebar resize handle.");
  const pauseAt = await installAccentClock(page);
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await page.addInitScript(
    (appVersion) => localStorage.setItem("marinara:whats-new:seen-version", appVersion),
    version,
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: true,
    rightPanelOpen: false,
    appAccentColor: "#1e90ff",
    appAccentRgbMode: false,
    appAccentPulseMode: false,
    customCursorEnabled: false,
  });
  await page.goto("/");
  const handle = page.getByRole("separator", { name: "Resize sidebar", exact: true });
  await expect(handle).toBeVisible();
  await expect.poll(async () => (await readAccentPreferences(page)).ready).toBe(true);
  await pauseWhileActive(page, pauseAt);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setAppAccentRgbMode(true);
  });
  await expect(page.locator("html")).toHaveAttribute("data-marinara-accent-animation", "gradient");
  await page.clock.runFor(1000);
  const liveAccent = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"));
  const before = await liveAccent();
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect(page.locator("html")).toHaveAttribute("data-marinara-resizing", "col");
  try {
    await page.clock.runFor(1500);
    expect(await liveAccent()).toBe(before);
    await page.mouse.move(x - 40, y);
    await page.clock.runFor(1000);
    expect(await liveAccent()).toBe(before);
  } finally {
    await page.mouse.up();
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-marinara-resizing", "col");
  await waitForSidebarMotion(page);
  await page.clock.runFor(1100);
  expect(await liveAccent()).not.toBe(before);
  await page.clock.resume();
});
