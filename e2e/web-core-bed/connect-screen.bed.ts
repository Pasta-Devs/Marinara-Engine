// The phone apps' first screen (mobile/connect/, #11270) in Chromium and in WebKit, with a stand-in for the app: each
// state the app can put it in, at the smallest phones both ways round, on a tall phone and on an iPad.
// - Nothing scrolls, nothing is cut off or lies over something else, and every control is in view, clear of the bars.
// - With the keyboard up, on Android (a smaller web view) and on an iPhone (the same one, covered), the field, the
//   error under it and Connect are in view.
// - Each state says what it is about and offers what the person can do then, and nothing else is on the page.
// - The box opens in the place of the start button and closes again, with the focus, by its own button and by Back.
// - Nothing moves while the Engine starts, and a second tap does not start it twice.
// - Larger text of the phone's may make the page scroll. Nothing is cut off then.
// - The notices scroll in their own place.
// It leaves a picture of every state in the run's results. The apps' own checks tap the same screen
// (mobile/scripts/emulator-this-phone.mjs, mobile/ios/App/AppUITests/ThisPhoneTests.swift).
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const FOLDER = resolve(import.meta.dirname, "../../mobile/connect");
/** What the bed uses of strings.mjs, whose JSDoc the root's type check does not read. */
type Strings = Record<
  | "title"
  | "tagline"
  | "heading"
  | "addressLabel"
  | "hint"
  | "hintLink"
  | "connect"
  | "retry"
  | "back"
  | "openSettings"
  | "connecting",
  string
> & {
  phone: Record<
    | "start"
    | "elsewhere"
    | "connect"
    | "startingButton"
    | "starting"
    | "slow"
    | "needsUpdate"
    | "needsSystem"
    | "installed"
    | "detail",
    string
  > & { errors: Record<string, string> };
  errors: Record<string, string>;
  notices: Record<"title" | "back", string>;
};
const { strings } = (await import(pathToFileURL(join(FOLDER, "strings.mjs")).href)) as { strings: Strings };
/** What the app answers to state(): HostState in connect.mjs. */
type HostState = {
  address: string;
  autoConnect: boolean;
  change?: boolean;
  error?: string;
  phone?: {
    autoStart: boolean;
    unsupported?: { app: string; installed?: string; needed: string };
    error?: string;
    detail?: string;
  };
};

/** The app's own origin on Android. */
const ORIGIN = "https://localhost";
const TYPES: Record<string, string> = {
  html: "text/html",
  css: "text/css",
  mjs: "text/javascript",
  png: "image/png",
  txt: "text/plain",
};
const NOTICES = Array.from({ length: 400 }, (_, line) => `Line ${line} of somebody's licence`).join("\n");

/** What the bars and the screen's own edges take, and the keyboard with its row of suggestions, in CSS pixels. */
type Screen = { width: number; height: number; top: number; right: number; bottom: number; keyboard: number };
/** The smallest iPhone is one of the small ones with Display Zoom on, which hides the bar when it is turned. */
const SCREENS: Record<string, Screen> = {
  "iphone-320x568": { width: 320, height: 568, top: 20, right: 0, bottom: 0, keyboard: 260 },
  "android-360x640": { width: 360, height: 640, top: 24, right: 0, bottom: 48, keyboard: 270 },
  "iphone-568x320": { width: 568, height: 320, top: 0, right: 0, bottom: 0, keyboard: 206 },
  "android-640x360": { width: 640, height: 360, top: 24, right: 48, bottom: 0, keyboard: 200 },
  "iphone-390x844": { width: 390, height: 844, top: 47, right: 0, bottom: 34, keyboard: 336 },
  // As the simulator tells them.
  "iphone-402x874": { width: 402, height: 874, top: 62, right: 0, bottom: 34, keyboard: 369 },
  "ipad-768x1024": { width: 768, height: 1024, top: 24, right: 0, bottom: 20, keyboard: 320 },
  "ipad-1024x768": { width: 1024, height: 768, top: 24, right: 0, bottom: 20, keyboard: 410 },
};

/** What open() leaves in the page: the calls it made to the app, and an iPhone's keyboard, which says how far up the page is. */
type Stand = { calls: unknown[]; cover: (height: number) => number };
type Answer = Record<string, unknown>;
type State = {
  /** What the app answers to state(). */
  state: HostState;
  /** What it answers to the calls after that. A call without an answer is still being worked on. */
  answers?: Record<string, Answer>;
  open?: (page: Page) => Promise<unknown>;
  /** Everything that shows, in the order of the page: the texts, and the names of the controls in brackets. */
  shows: string[];
  /** The box is open, so its field can have the keyboard. */
  box?: boolean;
};

const ADDRESS = "http://192.168.1.50:7860";
const phone = { autoStart: false };
const fresh: HostState = { address: "", autoConnect: false, phone };
const known: HostState = { ...fresh, address: ADDRESS };
/** A real one, from a phone whose folder could not be made. */
const DETAIL =
  "ENOTDIR: not a directory, mkdir '/packages/server/data' at makeFolder (web-core/core.js:21874:13) at start (web-core/core.js:39120:9) and 3 more calls, then EBADF: bad file descriptor, close";
const LONG_ADDRESS = "https://marinara-engine.my-home-server.example-tailnet.ts.net:7860";
const old = { app: "com.google.android.webview", installed: "109.0.5414.123", needed: "124" };

const start = `[${strings.phone.start}]`;
const elsewhere = [strings.phone.elsewhere, `[${strings.phone.connect}]`];
const notices = `[${strings.notices.title}]`;
const back = `[${strings.back}]`;
const hint = [strings.hint, `[${strings.hintLink}]`];
/** The box with what `error` says, or with nothing to say. */
const box = (error = "", more: string[] = []) => [
  back,
  strings.heading,
  `[${strings.addressLabel}]`,
  ...(error ? [error, `[${strings.retry}]`] : [`[${strings.connect}]`]),
  ...more,
  ...hint,
];
const openBox = (page: Page) => page.getByRole("button", { name: strings.phone.connect }).click();
const connect = (page: Page) => page.locator("form [type=submit]").click();
const press = (page: Page) => page.locator("#start").click();
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/gu, (_, name: string) => values[name]!);

const STATES: Record<string, State> = {
  start: { state: fresh, shows: [strings.title, strings.tagline, start, ...elsewhere, notices] },
  starting: {
    state: fresh,
    open: press,
    shows: [strings.title, strings.phone.starting, `[${strings.phone.startingButton}]`, notices],
  },
  "starting-slow": {
    state: fresh,
    open: async (page) => {
      await press(page);
      await page.clock.fastForward(20_000);
    },
    shows: [strings.title, strings.phone.slow, `[${strings.retry}]`, ...elsewhere, notices],
  },
  "launch-this-phone": {
    state: { ...fresh, phone: { autoStart: true } },
    shows: [strings.title, strings.phone.starting],
  },
  "launch-other-device": {
    state: { ...known, autoConnect: true },
    shows: [strings.title, fill(strings.connecting, { address: ADDRESS })],
  },
  "launch-long-address": {
    state: { ...known, address: LONG_ADDRESS, autoConnect: true },
    shows: [strings.title, fill(strings.connecting, { address: LONG_ADDRESS })],
  },
  box: { state: fresh, open: openBox, box: true, shows: [strings.title, ...box(), notices] },
  "box-asked-to-change": { state: { ...known, change: true }, box: true, shows: [strings.title, ...box(), notices] },
  "box-connecting": {
    state: { ...known, change: true },
    open: connect,
    shows: [
      strings.title,
      fill(strings.connecting, { address: ADDRESS }),
      ...box().map((one) => (one === `[${strings.connect}]` ? `[${strings.connect}]` : one)),
      notices,
    ],
  },
  "box-without-this-phone": {
    state: { address: "", autoConnect: false },
    box: true,
    shows: [strings.title, ...box().filter((one) => one !== back), notices],
  },
  "box-phone-too-old": {
    state: { ...known, phone: { ...phone, unsupported: old } },
    box: true,
    shows: [
      strings.title,
      ...box().filter((one) => one !== back),
      `${fill(strings.phone.needsUpdate, { app: "Android System WebView", needed: "124" })} ${fill(strings.phone.installed, { installed: "109" })}`,
      notices,
    ],
  },
  "box-ios-too-old": {
    state: { ...known, phone: { ...phone, unsupported: { app: "iOS", installed: "16.7.12", needed: "17.4" } } },
    box: true,
    shows: [
      strings.title,
      ...box().filter((one) => one !== back),
      `${fill(strings.phone.needsSystem, { app: "iOS", needed: "17.4" })} ${fill(strings.phone.installed, { installed: "16.7.12" })}`,
      notices,
    ],
  },
  ...Object.fromEntries(
    Object.entries(strings.phone.errors).flatMap(([code, says]) =>
      // The longest text with the longest detail, and what a phone whose folder could not be made shows.
      [undefined, ...(code === "crashed" || code === "start_failed" ? [DETAIL] : [])].map((detail) => [
        `phone-${code}${detail ? "-detail" : ""}`,
        {
          state: { ...known, phone: { ...phone, error: code, ...(detail && { detail }) } },
          shows: [
            strings.title,
            says,
            ...(detail ? [fill(strings.phone.detail, { detail })] : []),
            `[${strings.retry}]`,
            ...elsewhere,
            notices,
          ],
        },
      ]),
    ),
  ),
  ...Object.fromEntries(
    Object.entries(strings.errors).map(([code, says]) => [
      `address-${code}`,
      {
        state: { ...known, change: true },
        answers: { connect: { error: code, status: 502 } },
        open: connect,
        box: true,
        shows: [
          strings.title,
          ...box(fill(says, { status: "502" }), code === "nearby_devices" ? [`[${strings.openSettings}]`] : []),
          notices,
        ],
      },
    ]),
  ),
};

/** An iPhone's keyboard covers the page. Android's makes the web view smaller, without the bar at the bottom. */
const covers = (size: string) => !size.startsWith("android");

/** Opens the screen as the app does, on the phone `size`. `text` is how much larger the phone's own setting makes it. */
async function open(page: Page, state: State, size: string, text = 1) {
  const screen = SCREENS[size]!;
  await page.setViewportSize({ width: screen.width, height: screen.height });
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = path === "/" ? "index.html" : path.slice(1);
    if (file === "third-party-notices.txt") return route.fulfill({ contentType: "text/plain", body: NOTICES });
    let body: Buffer | string = readFileSync(join(FOLDER, file));
    if (file === "style.css") {
      body = String(body)
        .replace(/env\(safe-area-inset-(\w+)\)/gu, (_, side: string) =>
          side === "left" ? "0px" : `${screen[side as "top" | "right" | "bottom"]}px`,
        )
        .replace(/(font(?:-size)?:\s+)(\d+)px/gu, (_, name: string, size: string) => `${name}${Number(size) * text}px`);
    }
    return route.fulfill({ contentType: TYPES[file.split(".").pop()!], body });
  });
  await page.clock.install();
  await page.addInitScript(
    ({ state, answers, covering }) => {
      const page = window as unknown as Stand & { Capacitor: unknown };
      page.calls = [];
      page.Capacitor = {
        nativePromise: (_plugin: string, method: string, options: unknown) => {
          page.calls.push([method, options]);
          const answer = method === "state" ? state : answers[method];
          return answer ? Promise.resolve(answer) : new Promise(() => {});
        },
      };
      if (!covering) return;
      // An iPhone's keyboard: the page keeps its size, and its visual viewport tells what is left of it.
      const real = window.visualViewport!;
      const at = { width: real.width, height: real.height, scale: 1, pageTop: 0, keyboard: 0 };
      const stand = Object.assign(new EventTarget(), at);
      Object.defineProperty(stand, "height", { get: () => real.height - stand.keyboard });
      Object.defineProperty(window, "visualViewport", { value: stand });
      page.cover = (height: number) => {
        stand.keyboard = height;
        stand.dispatchEvent(new Event("resize"));
        // iOS pushes the page up for the field, and at times only now.
        stand.pageTop = height;
        stand.dispatchEvent(new Event("scroll"));
        return stand.pageTop;
      };
      const scroll = window.scrollTo.bind(window) as (left: number, top: number) => void;
      Object.defineProperty(window, "scrollTo", {
        value: (left: number, top: number) => {
          if (!top) stand.pageTop = 0;
          scroll(left, top);
        },
      });
    },
    { state: state.state as HostState, answers: state.answers ?? {}, covering: covers(size) },
  );
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => (window as unknown as Stand).calls.length > 0);
  await page.waitForFunction(() => (document.getElementById("logo") as HTMLImageElement).decode().then(() => true));
  await state.open?.(page);
}

/** What shows, as State.shows lists it. */
const shown = (page: Page) =>
  page.evaluate(() => {
    const listed: string[] = [];
    const visible = (one: Element) => one.getClientRects().length > 0 && getComputedStyle(one).visibility === "visible";
    const walk = (parent: Element) => {
      for (const one of parent.children) {
        if (!visible(one)) continue;
        const text = one.textContent!.trim();
        if (one.matches("button, input, a")) listed.push(`[${one.getAttribute("aria-label") || text}]`);
        else if (one.children.length) walk(one);
        else if (text) listed.push(text);
      }
    };
    walk(document.querySelector("main")!);
    return listed;
  });

type Measured = { /** Of the controls alone. */ only?: string; /** The page may scroll down. */ scrolls?: boolean };

/** Whether the page can move, and what of it is outside `edges` or lies over something else. */
const measure = (page: Page, edges: Omit<Screen, "width" | "height" | "keyboard">, { only, scrolls }: Measured = {}) =>
  page.evaluate(
    ({ edges, only, scrolls }) => {
      const main = document.querySelector("main")!;
      const height = scrolls ? document.documentElement.scrollHeight : window.visualViewport!.height;
      const wrong: string[] = [];
      // An iPhone's page is longer than what the keyboard leaves of it, so this one would not scroll here.
      if (!scrolls && document.documentElement.dataset.room === "scroll") wrong.push("the page is laid out to scroll");
      scrollTo(50, 5000);
      if (scrollX || (scrollY && !scrolls)) wrong.push(`the page scrolls by ${scrollX}, ${scrollY}`);
      scrollTo(0, 0);
      const name = (one: Element) => one.id || one.textContent!.trim().slice(0, 30) || one.tagName;
      const boxes = [...main.querySelectorAll(only ?? "#logo, h1, h2, p, button, input, a")]
        .filter((one) => one.getClientRects().length && getComputedStyle(one).visibility === "visible")
        .map((one) => {
          // The words of a line, not the width of its block. The detail line scrolls in its own place.
          const range = document.createRange();
          range.selectNodeContents(one);
          const words = one.matches("h1, h2, p:not(#phone-detail)");
          return { one, box: (words ? range : one).getBoundingClientRect() };
        });
      for (const { one, box } of boxes) {
        if (box.left < -0.5 || box.right > innerWidth - edges.right + 0.5) wrong.push(`${name(one)} is cut off beside`);
        if (box.top < edges.top - 0.5 || box.bottom > height - edges.bottom + 0.5) {
          wrong.push(`${name(one)} is at ${Math.round(box.top)} to ${Math.round(box.bottom)} of ${height}`);
        }
        if (
          one.scrollWidth > one.clientWidth + 1 &&
          one.matches("button, p") &&
          getComputedStyle(one).display !== "inline"
        )
          wrong.push(`${name(one)} is wider than its place`);
      }
      boxes.forEach(({ one, box }, index) => {
        for (const other of boxes.slice(index + 1)) {
          if (one.contains(other.one)) continue;
          const across = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left);
          const down = Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top);
          if (across > 1 && down > 1) wrong.push(`${name(one)} and ${name(other.one)} lie over each other`);
        }
      });
      // What the state needs without the logo, against what there is.
      const picture = document.getElementById("logo")!;
      const logo = Math.round(picture.clientHeight);
      const logoShows = getComputedStyle(picture).visibility === "visible";
      if (!only && logoShows !== logo >= 64) wrong.push(`the logo of ${logo} ${logoShows ? "shows" : "is hidden"}`);
      const beside = document.documentElement.dataset.room === "columns";
      main.style.height = "0px";
      const view = main.querySelector("#phone:not([hidden]), form:not([hidden])");
      const { marginBottom } = getComputedStyle(view || main);
      const needs = beside && view ? edges.top + 6 + view.clientHeight + parseFloat(marginBottom) : main.scrollHeight;
      const spare = Math.round(height - needs);
      main.style.height = "";
      return { wrong, logo: logoShows ? logo : 0, spare };
    },
    { edges, only, scrolls },
  );

const pictures = (name: string) => {
  const folder = join(test.info().project.outputDir, "connect-screen", test.info().project.name);
  mkdirSync(folder, { recursive: true });
  return join(folder, `${name}.png`);
};

for (const [size, screen] of Object.entries(SCREENS)) {
  test(`every state fits on ${size}`, async ({ browser }) => {
    const rooms: string[] = [];
    for (const [name, state] of Object.entries(STATES)) {
      const page = await browser.newPage();
      await open(page, state, size);
      await expect.poll(() => shown(page), { message: name }).toEqual(state.shows);
      const seen = await measure(page, screen);
      await page.screenshot({ path: pictures(`${size}-${name}`) });
      expect.soft(seen.wrong, `${name} on ${size}`).toEqual([]);
      rooms.push(`${name}: logo ${seen.logo}, spare ${seen.spare}`);

      if (state.box) {
        await page.locator("#address").focus();
        if (covers(size)) {
          const up = await page.evaluate((height) => (window as unknown as Stand).cover(height), screen.keyboard);
          expect.soft(up, `${name} on ${size}: how far up iOS has pushed the page`).toBe(0);
        } else {
          await page.setViewportSize({ width: screen.width, height: screen.height - screen.keyboard });
        }
        const typing = () =>
          measure(page, { ...screen, bottom: 0 }, { only: "#back, #address, #error, [type=submit]" });
        await expect
          .poll(async () => (await typing()).wrong, {
            message: `${name} on ${size}, with the keyboard`,
            timeout: 3_000,
          })
          .toEqual([]);
        await page.screenshot({ path: pictures(`${size}-${name}-keyboard`) });
        await expect.soft(page.locator("#address"), `${name} on ${size}`).toBeVisible();
        await expect.soft(page.locator("form [type=submit]"), `${name} on ${size}`).toBeVisible();
        if (state.answers) await expect.soft(page.locator("#error"), `${name} on ${size}`).toBeVisible();
      }
      await page.close();
    }
    console.log(`[connect-screen] ${size}\n  ${rooms.join("\n  ")}`);
  });
}

test("larger text of the phone's scrolls, and nothing is cut off", async ({ browser }) => {
  for (const size of ["android-360x640", "android-640x360"]) {
    for (const name of ["start", "phone-crashed-detail", "address-nearby_devices", "box-phone-too-old"]) {
      const page = await browser.newPage();
      await open(page, STATES[name]!, size, 1.6);
      await expect.poll(() => shown(page), { message: name }).toEqual(STATES[name]!.shows);
      const seen = await measure(page, SCREENS[size]!, { scrolls: true });
      await page.screenshot({ path: pictures(`${size}-${name}-large-text`), fullPage: true });
      expect.soft(seen.wrong, `${name} on ${size}`).toEqual([]);
      await page.close();
    }
  }
});

const calls = (page: Page) => page.evaluate(() => (window as unknown as Stand).calls);
const PHONE = "iphone-390x844";

test("the box opens in the place of the start button, and Back closes it", async ({ page }) => {
  await open(page, { ...STATES.start!, answers: { connect: { error: "unreachable" } } }, PHONE);
  const field = page.locator("#address");
  for (const back of [() => page.getByRole("button", { name: strings.back }).click(), () => page.goBack()]) {
    await openBox(page);
    await expect(field, "the tap opens the keyboard").toBeFocused();
    await expect(page.locator("#start")).toBeHidden();
    await back();
    await expect(page.locator("#start"), "the focus is back on the start button").toBeFocused();
    await expect(field).toBeHidden();
  }
  await openBox(page);
  await field.fill("192.168.1.50:7860");
  await field.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: strings.errors.unreachable })).toBeVisible();
  await expect(field).toHaveValue(ADDRESS);
  expect(await calls(page)).toEqual([
    ["state", {}],
    ["connect", { address: ADDRESS, launch: false }],
  ]);
});

test("the box that the app opened leads back to the start button too", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await expect(page.locator("#address")).toHaveValue(ADDRESS);
  await expect(page.locator("#address"), "no keyboard without a tap").not.toBeFocused();
  await page.goBack();
  await expect(page.locator("#start")).toBeFocused();
  await expect(page.locator("form")).toBeHidden();
});

test("a slow start that fails leaves the connect box open for who has opened it", async ({ page }) => {
  await open(page, STATES.starting!, PHONE);
  await page.evaluate((error) => {
    // The answer to the start comes when the test says so.
    const { Capacitor } = window as unknown as { Capacitor: { nativePromise: (...call: unknown[]) => unknown } };
    const before = Capacitor.nativePromise;
    Capacitor.nativePromise = (...call) =>
      call[1] === "startOnPhone"
        ? new Promise((resolve) => addEventListener("qc-failed", () => resolve({ error })))
        : before(...call);
  }, "start_failed");
  await page.clock.fastForward(20_000);
  await page.getByRole("button", { name: strings.retry }).click();
  await page.clock.fastForward(20_000);
  await openBox(page);
  await page.locator("#address").fill("192.168.1.5");
  await page.evaluate(() => dispatchEvent(new Event("qc-failed")));
  await expect(page.locator("#phone-error")).toHaveText(strings.phone.errors.start_failed!);
  await expect(page.locator("#address")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("alert").filter({ hasText: strings.phone.errors.start_failed })).toBeVisible();
});

test("nothing moves while the Engine starts, and it starts once", async ({ page }) => {
  await open(page, STATES.starting!, PHONE);
  await page.locator("#start").click({ force: true });
  await expect(page.getByRole("status")).toHaveText(strings.phone.starting);
  expect(await calls(page)).toEqual([
    ["state", {}],
    ["startOnPhone", {}],
  ]);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("the notices scroll in their own place", async ({ page }) => {
  await open(page, STATES.start!, PHONE);
  await page.getByRole("link", { name: strings.notices.title }).click();
  const back = page.getByRole("button", { name: strings.notices.back, exact: true });
  await expect(back).toBeFocused();
  await expect(page.locator("pre")).toContainText("Line 399");
  await page.screenshot({ path: pictures("notices") });
  const moved = await page.evaluate(() => {
    scrollTo(0, 5000);
    const text = document.querySelector("#notices .text")!;
    text.scrollTop = 1e6;
    return { page: scrollY, text: text.scrollTop > 1000 };
  });
  expect(moved).toEqual({ page: 0, text: true });
  await expect(page.locator("main")).toBeHidden();
  await back.click();
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.getByRole("link", { name: strings.notices.title })).toBeFocused();
});

test("on a phone that cannot run the Engine the notices lead back to the connect box", async ({ page }) => {
  await open(page, STATES["box-phone-too-old"]!, PHONE);
  await page.getByRole("link", { name: strings.notices.title }).click();
  await expect(page.locator("main")).toBeHidden();
  await page.goBack();
  await expect(page.locator("#address")).toBeVisible();
  await expect(page.locator("#start")).toBeHidden();
});
