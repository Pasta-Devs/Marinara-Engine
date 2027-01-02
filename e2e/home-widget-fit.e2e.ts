import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { SEASONAL_PREVIEW_PARAM, SEASONAL_THEMES } from "../packages/client/src/lib/seasonal-themes.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test.beforeEach(async ({ page }) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  // The Daily Encounter widget must show its empty state whatever other specs left in the library.
  await page.route("**/api/characters/catalog?**", (route) =>
    route.fulfill({ json: { items: [], limit: 100, offset: 0, hasMore: false, catalogGeneration: 1 } }),
  );
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    localStorage.setItem(
      "marinara:home:widget-visibility:v2",
      JSON.stringify(["professor", "character", "whats-new", "learn", "community", "clock", "discovery"]),
    );
  }, version);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
  });
});

async function homeWidgetFit(page: Page) {
  return page.evaluate(() => {
    const inside = (child: DOMRect, parent: DOMRect, inset: number) =>
      child.left >= parent.left + inset - 0.5 &&
      child.right <= parent.right - inset + 0.5 &&
      child.top >= parent.top + inset - 0.5 &&
      child.bottom <= parent.bottom - inset + 0.5;
    // Names the first ancestor up to the widget whose overflow clips the element on an axis it overflows.
    const clippedBy = (element: Element, widget: Element) => {
      const rect = element.getBoundingClientRect();
      for (let node = element.parentElement; node && node !== widget.parentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const overflowsX = rect.left < box.left - 0.5 || rect.right > box.right + 0.5;
        const overflowsY = rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5;
        if ((style.overflowX !== "visible" && overflowsX) || (style.overflowY !== "visible" && overflowsY)) {
          return node.getAttribute("data-component") ?? node.tagName;
        }
      }
      return null;
    };

    const encounter = document.querySelector<HTMLElement>('[data-home-widget-id="character"] > section')!;
    const link = Array.from(encounter.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Open Character library",
    )!;
    const message = link.previousElementSibling!;
    // Scroll the page to the card, not the link: the card clips, and scrolling a cut-off link into view
    // would scroll the card's own content and hide the defect.
    encounter.scrollIntoView({ block: "center" });
    const linkBox = link.getBoundingClientRect();
    const hit = document.elementFromPoint(linkBox.left + linkBox.width / 2, linkBox.top + linkBox.height / 2);

    const guide = document.querySelector<HTMLElement>('[data-home-widget-id="professor"]')!;
    const card = guide.querySelector<HTMLElement>('[data-component="HomeBrowserHub.ProfessorWidget"]')!;
    const mari = guide.querySelector<HTMLElement>('[data-part="sprite"]')!;
    const cardBox = card.getBoundingClientRect();
    const mariBox = mari.getBoundingClientRect();
    const gap = Number.parseFloat(getComputedStyle(guide.parentElement!).rowGap) || 0;

    return {
      emptyMessageInside: inside(message.getBoundingClientRect(), encounter.getBoundingClientRect(), 8),
      emptyLinkInside: inside(linkBox, encounter.getBoundingClientRect(), 8),
      emptyLinkReachable: hit === link || link.contains(hit),
      mariClippedBy: clippedBy(mari, guide),
      mariWithinCardSides: mariBox.left >= cardBox.left && mariBox.right <= cardBox.right,
      mariStandsInCard: mariBox.bottom <= cardBox.bottom,
      // She may rise past the top border, but only into the grid gap, never over a neighbour.
      mariRiseWithinGap: mariBox.top >= cardBox.top - gap,
      horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

test("Home widgets: Daily Encounter empty state fits and Professor Mari is shown whole (#7032)", async ({
  page,
}, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  await page.goto("/");
  const encounter = page.locator('[data-home-widget-id="character"]');
  const libraryLink = encounter.getByRole("button", { name: "Open Character library" });
  await expect(libraryLink).toBeVisible({ timeout: 30_000 });

  // 4, 3 and 2 grid columns on desktop (all at the 13rem minimum row height), one column on phones.
  for (const width of mobile ? [390, 320] : [1920, 1440, 1100, 900]) {
    await page.setViewportSize({ width, height: mobile ? 844 : 900 });
    await expect
      .poll(() => homeWidgetFit(page), { message: `Home widgets at ${width}px` })
      .toEqual({
        emptyMessageInside: true,
        emptyLinkInside: true,
        emptyLinkReachable: true,
        mariClippedBy: null,
        mariWithinCardSides: true,
        mariStandsInCard: true,
        mariRiseWithinGap: true,
        horizontalScroll: false,
      });
    await encounter.screenshot({ path: testInfo.outputPath(`daily-encounter-${width}.png`) });
    await page
      .locator('[data-home-widget-id="professor"]')
      .screenshot({ path: testInfo.outputPath(`professor-mari-${width}.png`) });
  }

  await libraryLink.click();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        const state = useUIStore.getState();
        return state.rightPanelOpen && state.rightPanel === "characters";
      }),
    )
    .toBe(true);
});

test("Home widgets: switching Mari keeps the Guide heading and action on their own fixed lines", async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date(2027, 5, 15, 12));
  await page.goto("/");
  const guide = page.locator("[data-home-professor-content]");
  await expect(guide).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  const layout = () =>
    guide.evaluate((column) => {
      const card = column.getBoundingClientRect();
      return [column.firstElementChild!, column.querySelector("h2")!, column.querySelector("button span")!].map(
        (element) => {
          const rect = element.getBoundingClientRect();
          return {
            x: Math.round(rect.x - card.x),
            y: Math.round(rect.y - card.y),
            fits:
              element.scrollWidth <= element.clientWidth &&
              rect.height <= parseFloat(getComputedStyle(element).lineHeight) + 1,
          };
        },
      );
    });
  const classic = await layout();
  expect(classic.every((line) => line.fits)).toBe(true);
  for (const pack of ["office", "dottore", "golden", "safari", "raccoon", "party", "hungover"]) {
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      const ui = useUIStore.getState();
      ui.markMariPackUnlocked(id);
      ui.setMariAppearancePack(id);
    }, pack);
    await expect(
      page.locator(`[data-home-professor-art] img[src^="/sprites/mari/${pack}/portrait-idle.webp"]`),
    ).toBeVisible();
    if (pack === "golden") {
      const apple = await page.evaluate(async () =>
        (await import("/src/lib/command-center.ts" as string)).isApplePlatform(),
      );
      await expect(guide.locator("[data-home-professor-description]")).toHaveText(
        testInfo.project.name.includes("mobile")
          ? "Pull down from the top bar. I'll fix it."
          : `Press ${apple ? "⌘" : "CTRL"}+K. I'll fix it.`,
      );
    }
    await expect.poll(layout, { message: pack }).toEqual(classic);
  }
});

test("Home widgets: a large UI font never pushes the empty message over its title or cuts Mari's text early (#7032)", async ({
  page,
}, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto("/");
  const encounter = page.locator('[data-home-widget-id="character"]');
  await expect(encounter.getByRole("button", { name: "Open Character library" })).toBeVisible({ timeout: 30_000 });

  // The grid's minimum row height does not grow with the font, so at the largest size the empty state cannot fit.
  // It may then be cut at the card's bottom, but it must never be pushed up over the title.
  const sizes = mobile ? { fits: 26, tooBig: 30 } : { fits: 30, tooBig: 34 };
  for (const fontSize of [sizes.fits, sizes.tooBig]) {
    await page.evaluate(async (size) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setFontSize(size);
    }, fontSize);
    const fit = () =>
      encounter.evaluate((widget) => {
        const within = (child: DOMRect, parent: DOMRect, inset = 0) =>
          child.top >= parent.top + inset - 0.5 && child.bottom <= parent.bottom - inset + 0.5;
        const card = widget.querySelector(":scope > section")!;
        card.scrollIntoView({ block: "center" });
        const title = card.querySelector("header h2")!.getBoundingClientRect();
        const link = Array.from(card.querySelectorAll("button")).find(
          (button) => button.textContent?.trim() === "Open Character library",
        )!;
        // The column fills the card between its borders. Only Mari's description can scroll.
        const guide = document.querySelector('[data-component="HomeBrowserHub.ProfessorWidget"]')!;
        const column = guide.querySelector("[data-home-professor-content]")!;
        const columnBox = column.getBoundingClientRect();
        const action = column.querySelector("button span")!;
        const description = column.querySelector("[data-home-professor-description]")!;
        const guideBox = guide.getBoundingClientRect();
        const border = Number.parseFloat(getComputedStyle(guide).borderTopWidth);
        return {
          rootFontSize: getComputedStyle(document.documentElement).fontSize,
          emptyStateBelowTitle: Array.from(link.parentElement!.children)
            .map((child) => child.getBoundingClientRect())
            .every((box) => box.height <= 0.5 || box.top >= title.bottom - 0.5),
          emptyLinkInside: within(link.getBoundingClientRect(), card.getBoundingClientRect(), 8),
          mariTextWhole:
            action.scrollWidth <= action.clientWidth &&
            description.clientHeight >= Math.floor(parseFloat(getComputedStyle(description).lineHeight)) &&
            Math.abs(columnBox.top - (guideBox.top + border)) <= 0.5 &&
            Math.abs(columnBox.bottom - (guideBox.bottom - border)) <= 0.5 &&
            [column.firstElementChild!, column.querySelector("[data-home-professor-action]")!].every((element) =>
              within(element.getBoundingClientRect(), columnBox),
            ),
        };
      });
    await expect.poll(fit, { message: `UI font ${fontSize}px` }).toMatchObject({
      rootFontSize: `${fontSize}px`,
      emptyStateBelowTitle: true,
      ...(fontSize === sizes.fits ? { emptyLinkInside: true } : {}),
      mariTextWhole: true,
    });
    await encounter.screenshot({ path: testInfo.outputPath(`daily-encounter-font-${fontSize}.png`) });
    await page
      .locator('[data-home-widget-id="professor"]')
      .screenshot({ path: testInfo.outputPath(`professor-mari-font-${fontSize}.png`) });
  }
});

test("Home widgets: the hover glow is a faded box-shadow layer, not an animated drop-shadow filter (#7032)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Hover feedback only applies to fine pointers.");
  await page.goto("/");
  const widget = page.locator('[data-home-widget-id="character"]');
  await expect(widget).toBeVisible({ timeout: 30_000 });
  const hoverStyles = () =>
    widget.evaluate((element) => {
      const card = getComputedStyle(element.querySelector(":scope > section")!);
      const glow = getComputedStyle(element, "::before");
      return {
        // Chromium's compositor drops a color-mix() drop-shadow while it runs the filter transition.
        cardFilterHasDropShadow: card.filter.includes("drop-shadow"),
        cardLifted: card.transform !== "none",
        glowOpacity: glow.opacity,
        glowHasShadow: glow.boxShadow !== "none",
        glowFollowsCard: glow.transform === card.transform,
      };
    });

  await widget.hover();
  await expect.poll(hoverStyles).toEqual({
    cardFilterHasDropShadow: false,
    cardLifted: true,
    glowOpacity: "1",
    glowHasShadow: true,
    glowFollowsCard: true,
  });

  await page.mouse.move(2, 2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await widget.hover();
  await expect.poll(hoverStyles).toEqual({
    cardFilterHasDropShadow: false,
    cardLifted: false,
    glowOpacity: "1",
    glowHasShadow: false,
    glowFollowsCard: true,
  });
});

test("Home: the decorative loops rest after 30 seconds without input and run again on the next one @desktop-only", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.locator('[data-home-widget-id="professor"]')).toBeVisible({ timeout: 30_000 });
  // Home's decorative loops that are running, by animation name. The logo is a GIF: it runs while it is shown.
  const decorativeLoops = () =>
    page.evaluate(() => {
      const decorative = [
        "mari-home-browser-twinkle",
        "twinkle-glow",
        "mari-logo-title-shift",
        "mari-home-professor-blink",
        "float",
        "logo-splash.gif",
      ];
      const running = document
        .getAnimations()
        .filter(
          (animation): animation is CSSAnimation =>
            animation instanceof CSSAnimation &&
            animation.playState === "running" &&
            animation.effect?.getTiming().iterations === Infinity,
        )
        .map((animation) => animation.animationName);
      for (const logo of document.querySelectorAll('img[src="/logo-splash.gif"]')) {
        if (getComputedStyle(logo).content === "normal") running.push("logo-splash.gif");
      }
      return decorative.filter((name) => running.includes(name));
    });
  // The first star's twinkle: its play state and how far it has run.
  const twinkle = () =>
    page.evaluate(() => {
      const animation = document
        .getAnimations()
        .find(
          (item): item is CSSAnimation =>
            item instanceof CSSAnimation && item.animationName === "mari-home-browser-twinkle",
        );
      return animation && { playState: animation.playState, time: Number(animation.currentTime) };
    });
  const html = page.locator("html");

  await page.mouse.move(2, 2);
  await expect.poll(decorativeLoops).toEqual(expect.arrayContaining(["mari-home-professor-blink", "logo-splash.gif"]));
  const awake = await decorativeLoops();
  await expect.poll(async () => (await twinkle())?.time).toBeGreaterThan(0);
  const awakeTwinkle = (await twinkle())!;
  await expect(html).not.toHaveAttribute("data-marinara-idle-rest");

  await page.clock.runFor(31_000);
  await expect(html).toHaveAttribute("data-marinara-idle-rest", "true");
  await expect.poll(decorativeLoops).toEqual([]);
  // The stars hold the frame they were on, like the other loops: the same twinkle paused, not dropped or restarted.
  const restedTwinkle = await twinkle();
  expect(restedTwinkle?.playState).toBe("paused");
  expect(restedTwinkle?.time).toBeGreaterThanOrEqual(awakeTwinkle.time);

  await page.mouse.move(240, 320);
  await expect(html).not.toHaveAttribute("data-marinara-idle-rest");
  await expect.poll(decorativeLoops).toEqual(awake);
});

for (const { id } of SEASONAL_THEMES) {
  test(`Home: the ${id} sky holds still while nobody looks and goes on from there @desktop-only`, async ({ page }) => {
    await page.clock.install();
    await page.goto(`/?${SEASONAL_PREVIEW_PARAM}=${id}`);
    await page.getByRole("button", { name: "Keep it" }).click({ timeout: 30_000 });
    // Every endless animation of the theme's decorations, by any name: its state and how far it has run.
    const loops = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter(
            (animation) =>
              animation.effect?.getTiming().iterations === Infinity &&
              !!(animation.effect as KeyframeEffect).target?.closest(".mari-seasonal-home"),
          )
          .map((animation) => ({ playState: animation.playState, time: Number(animation.currentTime) })),
      );
    const states = async () => [...new Set((await loops()).map(({ playState }) => playState))];
    const setFocused = (focused: boolean) =>
      page.evaluate((hasFocus) => {
        Object.defineProperty(document, "hasFocus", { configurable: true, value: () => hasFocus });
        window.dispatchEvent(new Event(hasFocus ? "focus" : "blur"));
      }, focused);

    await page.mouse.move(2, 2);
    await expect.poll(states).toEqual(["running"]);
    await setFocused(false);
    await expect.poll(states).toEqual(["paused"]);
    await setFocused(true);
    await expect.poll(states).toEqual(["running"]);

    await page.clock.runFor(31_000);
    await expect(page.locator("html")).toHaveAttribute("data-marinara-idle-rest", "true");
    await expect.poll(states).toEqual(["paused"]);
    const held = await loops();

    await page.mouse.move(240, 320);
    await expect.poll(states).toEqual(["running"]);
    for (const [index, { time }] of (await loops()).entries()) expect(time).toBeGreaterThanOrEqual(held[index]!.time);
  });
}
