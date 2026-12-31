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
// - The box's scanner, with a drawn code in the camera's place: it fits, asks for the camera with the tap and not before,
//   connects to the address it reads, stays open over a code that holds something else, says why there is no picture,
//   and stops the camera however it closes.
// - An app that was never opened asks for the age and shows the terms first, and opens nothing before they are accepted.
// It leaves a picture of every state in the run's results. The apps' own checks tap the same screen
// (mobile/scripts/emulator-this-phone.mjs, mobile/ios/App/AppUITests/ThisPhoneTests.swift).
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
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
  | "connecting"
  | "privacy",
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
  scan: Record<"label" | "hint" | "cancel" | "other", string> & { errors: Record<string, string> };
  errors: Record<string, string>;
  notices: Record<"title" | "back", string>;
  first: Record<"title" | "agree" | "link" | "accept", string> & {
    age: Record<"title" | "yes" | "no", string>;
    points: Record<string, string>;
    adultsOnly: Record<"title" | "closeApp", string>;
  };
};
const { strings } = (await import(pathToFileURL(join(FOLDER, "strings.mjs")).href)) as { strings: Strings };
/** What the app answers to state(): HostState in connect.mjs. */
type HostState = {
  address: string;
  autoConnect: boolean;
  /** The first screen's two answers. open() says a Yes and a later version than any where a state says nothing. */
  adult?: boolean;
  terms?: number;
  change?: boolean;
  error?: string;
  phone?: {
    autoStart: boolean;
    unsupported?: { app: string; installed?: string; needed: string };
    error?: string;
    detail?: string;
  };
};

/** The decoder as the apps' builds write it beside the screen. */
const { buildQrDecoder, DECODER_FILE } = (await import(
  pathToFileURL(resolve(FOLDER, "../../scripts/build-qr-decoder.mjs")).href
)) as { buildQrDecoder: () => Promise<{ script: string }>; DECODER_FILE: string };
const { script: decoder } = await buildQrDecoder();
/** The Engine's own encoder, with which the client draws the code (PhoneAddress.tsx). */
const { correction, generate } = (await import(
  pathToFileURL(createRequire(resolve(FOLDER, "../../packages/client/package.json")).resolve("lean-qr/nano")).href
)) as {
  correction: { M: number };
  generate: (
    text: string,
    options: { minCorrectionLevel: number },
  ) => { size: number; get: (x: number, y: number) => boolean };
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
type Stand = { calls: unknown[]; cover: (height: number) => number; camera: Camera };
/** The stand-in for the phone's camera: what asked for it, the code in front of it, and the streams it gave. */
type Camera = { asked: MediaStreamConstraints[]; show: (code: boolean[][]) => void; given: MediaStream[] };
type Answer = Record<string, unknown>;
type State = {
  /** What the app answers to state(). */
  state: HostState;
  /** What it answers to the calls after that: null with nothing, as on an iPhone. A call without one still runs. */
  answers?: Record<string, Answer | null>;
  open?: (page: Page) => Promise<unknown>;
  /** Everything that shows, in the order of the page: the texts, and the names of the controls in brackets. */
  shows: string[];
  /** The box is open, so its field can have the keyboard. */
  box?: boolean;
  /** The name of the error that a request for the camera ends with. Without one the camera shows a drawn code. */
  noCamera?: string;
  /** What Capacitor calls the app's system. */
  platform?: "android" | "ios";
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
const foot = [`[${strings.privacy}]`, `[${strings.notices.title}]`];
const back = `[${strings.back}]`;
const hint = [strings.hint, `[${strings.hintLink}]`];
const scanName = `[${strings.scan.label}]`;
/** The box with what `error` says, or with nothing to say, and the word on its button. */
const box = (error = "", more: string[] = [], button = error ? strings.retry : strings.connect) => [
  back,
  strings.heading,
  `[${strings.addressLabel}]`,
  scanName,
  ...(error ? [error] : []),
  `[${button}]`,
  ...more,
  ...hint,
];
const openBox = (page: Page) => page.getByRole("button", { name: strings.phone.connect }).click();
const connect = (page: Page) => page.locator("form [type=submit]").click();
const press = (page: Page) => page.locator("#start").click();
const pressScan = (page: Page) => page.getByRole("button", { name: strings.scan.label }).click();
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/gu, (_, name: string) => values[name]!);

const STATES: Record<string, State> = {
  start: { state: fresh, shows: [strings.title, strings.tagline, start, ...elsewhere, ...foot] },
  starting: {
    state: fresh,
    open: press,
    shows: [strings.title, strings.phone.starting, `[${strings.phone.startingButton}]`, ...foot],
  },
  "starting-slow": {
    state: fresh,
    open: async (page) => {
      await press(page);
      await page.clock.fastForward(20_000);
    },
    shows: [strings.title, strings.phone.slow, `[${strings.retry}]`, ...elsewhere, ...foot],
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
  box: { state: fresh, open: openBox, box: true, shows: [strings.title, ...box(), ...foot] },
  "box-asked-to-change": { state: { ...known, change: true }, box: true, shows: [strings.title, ...box(), ...foot] },
  "box-connecting": {
    state: { ...known, change: true },
    open: connect,
    shows: [
      strings.title,
      fill(strings.connecting, { address: ADDRESS }),
      ...box().map((one) => (one === `[${strings.connect}]` ? `[${strings.connect}]` : one)),
      ...foot,
    ],
  },
  "box-without-this-phone": {
    state: { address: "", autoConnect: false },
    box: true,
    shows: [strings.title, ...box().filter((one) => one !== back), ...foot],
  },
  "box-phone-too-old": {
    state: { ...known, phone: { ...phone, unsupported: old } },
    box: true,
    shows: [
      strings.title,
      ...box().filter((one) => one !== back),
      `${fill(strings.phone.needsUpdate, { app: "Android System WebView", needed: "124" })} ${fill(strings.phone.installed, { installed: "109" })}`,
      ...foot,
    ],
  },
  "box-ios-too-old": {
    state: { ...known, phone: { ...phone, unsupported: { app: "iOS", installed: "16.7.12", needed: "17.4" } } },
    box: true,
    shows: [
      strings.title,
      ...box().filter((one) => one !== back),
      `${fill(strings.phone.needsSystem, { app: "iOS", needed: "17.4" })} ${fill(strings.phone.installed, { installed: "16.7.12" })}`,
      ...foot,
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
            ...foot,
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
          ...foot,
        ],
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries({
      refused: "NotAllowedError",
      refused_ios: "NotAllowedError",
      missing: "NotFoundError",
      failed: "NotReadableError",
    }).map(([code, noCamera]) => [
      `scan-${code}`,
      {
        state: { ...known, change: true },
        noCamera,
        platform: code === "refused_ios" ? "ios" : "android",
        open: pressScan,
        box: true,
        shows: [
          strings.title,
          ...box(
            strings.scan.errors[code],
            code.startsWith("refused") ? [`[${strings.openSettings}]`] : [],
            strings.connect,
          ),
          ...foot,
        ],
      } satisfies State,
    ]),
  ),
};

/** The squares of the code that the Engine shows for a text. */
const codeOf = (text: string) => {
  if (!text) return [];
  const code = generate(text, { minCorrectionLevel: correction.M });
  const all = [...Array(code.size).keys()];
  return all.map((y) => all.map((x) => code.get(x, y)));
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
    if (file === DECODER_FILE) return route.fulfill({ contentType: "text/javascript", body: decoder });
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
    ({ state, answers, covering, noCamera, platform, code }) => {
      const page = window as unknown as Stand & { Capacitor: unknown };
      page.calls = [];
      const seen = document.createElement("canvas");
      Object.assign(seen, { width: 1280, height: 720 });
      const camera: Camera = {
        asked: [],
        given: [],
        // As a phone sees a screen: small, not straight, and neither black nor white.
        show(code) {
          const draw = seen.getContext("2d")!;
          draw.resetTransform();
          draw.fillStyle = "#667";
          draw.fillRect(0, 0, seen.width, seen.height);
          draw.translate(560, 200);
          draw.rotate(0.15);
          draw.scale(7, 7);
          draw.fillStyle = "#dde";
          draw.fillRect(-4, -4, code.length + 8, code.length + 8);
          draw.fillStyle = "#223";
          code.forEach((row, y) => row.forEach((dark, x) => dark && draw.fillRect(x, y, 1, 1)));
        },
      };
      page.camera = camera;
      camera.show(code);
      let taken = 0;
      let still = 0;
      setInterval(() => {
        // A camera gives picture after picture, and a canvas only when something is drawn on it.
        seen.getContext("2d")!.fillRect(0, 0, 1, 1);
        // On Linux, WebKit's video can stop taking pictures right after the first ones (#11569): WebKit pauses the
        // player when the first one arrives and plays it again at once, and on a busy machine GStreamer's thread for
        // the pictures ends in between. A track switched off and on gets a new start. That waits for a second without
        // a picture, because the same switch stops a player that is still starting. No phone's web view has this
        // player, and a video that the page itself pauses stays paused.
        const video = document.querySelector("video");
        if (!video?.srcObject || !video.videoWidth) {
          // Every scan has a second of its own.
          taken = still = 0;
          return;
        }
        const { totalVideoFrames } = video.getVideoPlaybackQuality();
        still = totalVideoFrames === taken ? still + 1 : 0;
        taken = totalVideoFrames;
        if (still < 20) return;
        still = 0;
        for (const track of (video.srcObject as MediaStream).getTracks()) {
          track.enabled = false;
          track.enabled = true;
        }
      }, 50);
      Object.defineProperty(navigator, "mediaDevices", {
        value: {
          async getUserMedia(asked: MediaStreamConstraints) {
            camera.asked.push(asked);
            if (noCamera) throw new DOMException("stand-in", noCamera);
            const stream = seen.captureStream();
            camera.given.push(stream);
            return stream;
          },
        },
      });
      page.Capacitor = {
        getPlatform: () => platform,
        nativePromise: (_plugin: string, method: string, options: unknown) => {
          page.calls.push([method, options]);
          const answer = method === "state" ? state : answers[method];
          // Capacitor's answer on an iPhone when the app resolves with nothing.
          if (answer === null) return Promise.resolve(undefined);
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
    {
      state: { adult: true, terms: 99, ...state.state } as HostState,
      answers: state.answers ?? {},
      covering: covers(size),
      noCamera: state.noCamera,
      platform: state.platform ?? "android",
      code: codeOf(ADDRESS),
    },
  );
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => (window as unknown as Stand).calls.length > 0);
  await page.waitForFunction(() => (document.getElementById("logo") as HTMLImageElement).decode().then(() => true));
  await state.open?.(page);
}

/** What shows, as State.shows lists it: in the screen, or in what stands in its place. */
const shown = (page: Page, place = "main") =>
  page.evaluate((place) => {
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
    walk(document.querySelector(place)!);
    return listed;
  }, place);

type Measured = {
  /** Of the controls alone. */
  only?: string;
  /** The page may scroll down. */
  scrolls?: boolean;
  /** What stands in the screen's place. */
  place?: string;
};

/** Whether the page can move, and what of it is outside `edges` or lies over something else. */
const measure = (
  page: Page,
  edges: Omit<Screen, "width" | "height" | "keyboard">,
  { only, scrolls, place = "main" }: Measured = {},
) =>
  page.evaluate(
    ({ edges, only, scrolls, place }) => {
      const main = document.querySelector<HTMLElement>(place)!;
      const height = scrolls ? document.documentElement.scrollHeight : window.visualViewport!.height;
      const wrong: string[] = [];
      // An iPhone's page is longer than what the keyboard leaves of it, so this one would not scroll here.
      if (!scrolls && document.documentElement.dataset.room === "scroll") wrong.push("the page is laid out to scroll");
      scrollTo(50, 5000);
      if (scrollX || (scrollY && !scrolls)) wrong.push(`the page scrolls by ${scrollX}, ${scrollY}`);
      scrollTo(0, 0);
      const name = (one: Element) => one.id || one.textContent!.trim().slice(0, 30) || one.tagName;
      const boxes = [...main.querySelectorAll(only ?? "#logo, video, h1, h2, p, button, input, a")]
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
      if (place !== "main") {
        if (main.scrollHeight > main.clientHeight + 1) wrong.push(`${place} scrolls`);
        return { wrong, logo: 0, spare: 0 };
      }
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
    { edges, only, scrolls, place },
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
          measure(page, { ...screen, bottom: 0 }, { only: "#back, #address, #scan, #error, [type=submit]" });
        await expect
          .poll(async () => (await typing()).wrong, {
            message: `${name} on ${size}, with the keyboard`,
            timeout: 3_000,
          })
          .toEqual([]);
        await page.screenshot({ path: pictures(`${size}-${name}-keyboard`) });
        await expect.soft(page.locator("#address"), `${name} on ${size}`).toBeVisible();
        await expect.soft(page.locator("form [type=submit]"), `${name} on ${size}`).toBeVisible();
        await expect.soft(page.locator("#scan"), `${name} on ${size}`).toBeVisible();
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
  await expect(page.locator("#address"), "a field has its value before the box shows").toBeVisible();
  await expect(page.locator("#address")).toHaveValue(ADDRESS);
  await expect(page.locator("#address"), "no keyboard without a tap").not.toBeFocused();
  await page.goBack();
  await expect(page.locator("#start")).toBeFocused();
  await expect(page.locator("form")).toBeHidden();
});

test("Change server over an open box leaves a box that Back still closes", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  // The app loads the page anew, in the entry of the open box.
  for (let round = 1; round <= 2; round += 1) {
    await expect(page.locator("#address")).toBeVisible();
    await page.reload();
  }
  await page.getByRole("button", { name: strings.back }).click();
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

// The scanner

const scanner = (page: Page) => page.locator("#scanner");
const tracks = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Stand).camera.given.flatMap((stream) => stream.getTracks().map((track) => track.readyState)),
  );
const show = (page: Page, text: string) =>
  page.evaluate((code) => (window as unknown as Stand).camera.show(code), codeOf(text));
const connects = async (page: Page) => (await calls(page)).filter((call) => (call as string[])[0] === "connect");
/** WebKit on Linux may be built without a camera's streams, and then no web view of its kind can stand in for a phone. */
const needsStreams = async (page: Page) =>
  test.skip(!(await page.evaluate(() => "captureStream" in HTMLCanvasElement.prototype)), "no MediaStream here");

test("the scanner fits every screen, with a code that holds something else in front of it", async ({ browser }) => {
  for (const [size, screen] of Object.entries(SCREENS)) {
    const page = await browser.newPage();
    await open(page, STATES["box-asked-to-change"]!, size);
    await needsStreams(page);
    await show(page, "");
    await pressScan(page);
    await expect(page.locator("#scan-hint"), "a screen reader starts at the words").toBeFocused();
    const words = [strings.scan.hint, `[${strings.scan.cancel}]`];
    await expect.poll(() => shown(page, "#scanner"), { message: size }).toEqual(words);
    expect.soft((await measure(page, screen, { place: "#scanner" })).wrong, size).toEqual([]);
    await page.screenshot({ path: pictures(`${size}-scanner`) });
    await page.close();

    const other = await browser.newPage();
    await open(other, STATES["box-asked-to-change"]!, size);
    await show(other, "WIFI:T:WPA;S:Kitchen;P:secret;;");
    await pressScan(other);
    await expect(other.locator("#scan-error")).toHaveText(strings.scan.other);
    expect.soft((await measure(other, screen, { place: "#scanner" })).wrong, `${size}, other code`).toEqual([]);
    const { height } = (await other.locator("#scanner video").boundingBox())!;
    expect.soft(height, `${size}: the picture`).toBeGreaterThanOrEqual(120);
    await other.screenshot({ path: pictures(`${size}-scanner-other-code`) });
    await other.close();
  }
});

test("a scanned address is connected to as a typed one, and the camera stops", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await open(page, { ...STATES.start!, answers: { connect: { error: "unreachable" } } }, PHONE);
  await needsStreams(page);
  await openBox(page);
  const camera = () => page.evaluate(() => (window as unknown as Stand).camera.asked);
  expect(await camera(), "no camera before the tap").toEqual([]);
  expect(asked, "nor the decoder").not.toContain(`${ORIGIN}/${DECODER_FILE}`);
  await pressScan(page);
  await expect(page.getByRole("alert").filter({ hasText: strings.errors.unreachable })).toBeVisible();
  await expect(page.locator("#address")).toHaveValue(ADDRESS);
  expect(await connects(page)).toEqual([["connect", { address: ADDRESS, launch: false }]]);
  expect(await tracks(page)).toEqual(["ended"]);
  expect(await camera(), "one question, for the picture alone").toEqual([
    { video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } },
  ]);
  expect(asked.filter((url) => !url.startsWith(`${ORIGIN}/`) && !url.startsWith("data:"))).toEqual([]);
  // The scanner left no entry of its own in the history: Back closes the box.
  await page.goBack();
  await expect(page.locator("#start")).toBeVisible();
});

test("a code that holds something else says so, and the scanner goes on", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await show(page, "192.168.1.50:7860");
  await pressScan(page);
  await expect(page.locator("#scan-error")).toHaveText(strings.scan.other);
  await expect(scanner(page)).toBeVisible();
  expect(await tracks(page)).toEqual(["live"]);
  expect(await connects(page)).toEqual([]);
  await show(page, "https://marinara.example.com:8443");
  await expect(scanner(page)).toBeHidden();
  await expect(page.locator("#address")).toHaveValue("https://marinara.example.com:8443");
  expect(await connects(page)).toEqual([["connect", { address: "https://marinara.example.com:8443", launch: false }]]);
});

test("Cancel, Back and leaving the app stop the camera", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await show(page, "nothing to connect to");
  const away = () =>
    page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
      delete (document as { hidden?: boolean }).hidden;
    });
  // What Android's app says before the page is hidden (HostPlugin.java).
  const paused = () => page.evaluate(() => void document.dispatchEvent(new Event("pause")));
  const cancel = () => page.getByRole("button", { name: strings.scan.cancel }).click();
  const ways = [cancel, () => page.goBack(), away, paused];
  for (const [index, leave] of ways.entries()) {
    await pressScan(page);
    await expect(page.locator("#scan-error")).toHaveText(strings.scan.other);
    await leave();
    await expect(scanner(page)).toBeHidden();
    await expect(page.locator("#scan"), "the focus is back, without the keyboard").toBeFocused();
    expect(await tracks(page)).toEqual(ways.slice(0, index + 1).map(() => "ended"));
  }
  expect(await connects(page)).toEqual([]);
  // The box is still there, and Back closes that.
  await expect(page.locator("form")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#start")).toBeVisible();
});

test("a camera that comes after the person has left is stopped", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await page.evaluate(() => {
    const { mediaDevices } = navigator;
    const give = mediaDevices.getUserMedia;
    mediaDevices.getUserMedia = async (asked) => {
      await new Promise((resolve) => addEventListener("qc-allowed", resolve));
      return give(asked);
    };
  });
  await pressScan(page);
  // Android's question for the camera pauses the app. The scanner waits under it.
  await page.evaluate(() => void document.dispatchEvent(new Event("pause")));
  await expect(scanner(page)).toBeVisible();
  await page.getByRole("button", { name: strings.scan.cancel }).click();
  await page.evaluate(() => dispatchEvent(new Event("qc-allowed")));
  await expect.poll(() => tracks(page)).toEqual(["ended"]);
  expect(await connects(page)).toEqual([]);
});

test("leaving the app stops a camera whose decoder still loads", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await page.route(`**/${DECODER_FILE}`, () => {});
  await pressScan(page);
  await expect.poll(() => tracks(page)).toEqual(["live"]);
  await page.evaluate(() => void document.dispatchEvent(new Event("pause")));
  await expect(scanner(page)).toBeHidden();
  expect(await tracks(page)).toEqual(["ended"]);
});

test("a decoder that does not load is said, and the next scan loads it again", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await page.route(`**/${DECODER_FILE}`, (route) => route.abort(), { times: 1 });
  await pressScan(page);
  await expect(page.locator("#error")).toHaveText(strings.scan.errors.failed!);
  await expect.poll(() => tracks(page)).toEqual(["ended"]);
  await pressScan(page);
  await expect(page.locator("#address")).toHaveValue(ADDRESS);
});

test("a camera that the phone takes away closes the scanner", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await show(page, "nothing to connect to");
  await pressScan(page);
  await expect(page.locator("#scan-error")).toHaveText(strings.scan.other);
  await page.evaluate(() =>
    (window as unknown as Stand).camera.given.forEach((stream) => stream.getTracks().forEach((track) => track.stop())),
  );
  await expect(page.locator("#error")).toHaveText(strings.scan.errors.failed!);
  await expect(scanner(page)).toBeHidden();
});

test("a camera that never gives a picture is given up", async ({ page }) => {
  await open(page, STATES["box-asked-to-change"]!, PHONE);
  await needsStreams(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => new MediaStream(document.createElement("canvas").captureStream());
    Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { value: 0 });
  });
  await pressScan(page);
  await expect(scanner(page)).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect(page.locator("#error")).toHaveText(strings.scan.errors.failed!);
});

// The very first screen

const first = (page: Page) => page.locator("#first");
/** An app that was never opened. It would open the Engine on this phone at once, so what it asks first shows. */
const neverOpened: State = {
  state: { ...fresh, adult: false, terms: 0, phone: { autoStart: true } },
  answers: { confirmAdult: {}, acceptTerms: {} },
  shows: [],
};
const titleOf = (page: Page, name: string) => first(page).getByRole("heading", { name, exact: true });
const answer = (page: Page, name: string) => first(page).getByRole("button", { name, exact: true }).click();

test("an app that was never opened asks for the age and shows the terms before it opens anything", async ({ page }) => {
  await open(page, neverOpened, PHONE);
  const { age, title, accept, link } = strings.first;
  await expect(titleOf(page, age.title)).toBeFocused();
  await expect(page.locator("main")).toBeHidden();
  expect(await shown(page, "#first")).toEqual([age.title, `[${age.yes}]`, `[${age.no}]`]);

  await answer(page, age.yes);
  await expect(titleOf(page, title)).toBeFocused();
  await expect(first(page).getByRole("link")).toHaveText([link, strings.privacy]);
  expect(await calls(page), "the Yes is kept at once, and nothing opens").toEqual([
    ["state", {}],
    ["confirmAdult", {}],
  ]);

  await answer(page, accept);
  await expect(page.getByRole("status")).toHaveText(strings.phone.starting);
  await expect(first(page)).toBeHidden();
  expect((await calls(page)).slice(2)).toEqual([
    ["acceptTerms", { version: 1 }],
    ["startOnPhone", {}],
  ]);
});

test("after a Yes only the terms are asked for, at the next start and when a new version is due", async ({ page }) => {
  // 0 is what an app says before the terms were accepted, and older than the version this screen has.
  await open(page, { ...neverOpened, state: { ...neverOpened.state!, adult: true, terms: 0 } }, PHONE);
  await expect(titleOf(page, strings.first.title)).toBeFocused();
  await expect(first(page).getByRole("button")).toHaveText([strings.first.accept]);
});

test("a No asks the app to close, keeps nothing and leaves a last word without a button", async ({ page }) => {
  // An iPhone's app has no way to close itself, and answers so.
  await open(page, { ...neverOpened, answers: {} }, PHONE);
  await answer(page, strings.first.age.no);
  const { title, closeApp } = strings.first.adultsOnly;
  for (const reloaded of [false, true]) {
    if (reloaded) await page.reload();
    await expect(titleOf(page, title)).toBeFocused();
    expect(await shown(page, "#first")).toEqual([title, closeApp]);
    if (!reloaded) {
      expect(await calls(page)).toEqual([
        ["state", {}],
        ["leave", {}],
      ]);
    }
  }
  await expect(page.locator("main")).toBeHidden();
});

test("where the law has apps ask Apple for the age range, Apple's answer takes the question's place", async ({
  browser,
}) => {
  const { age, title, adultsOnly } = strings.first;
  for (const [ageRange, then, saves] of [
    [{ adult: true }, title, true],
    [{ adult: false }, adultsOnly.title, false],
    // Not shared.
    [null, age.title, false],
  ] as const) {
    const page = await browser.newPage();
    const answers = { ...neverOpened.answers, ageRangeDue: { due: true }, ageRange };
    await open(page, { ...neverOpened, platform: "ios", answers }, PHONE);
    await expect(titleOf(page, then)).toBeFocused();
    const made = (await calls(page)).map((call) => (call as string[])[0]);
    expect(made.slice(0, 3)).toEqual(["state", "ageRangeDue", "ageRange"]);
    expect(made.includes("confirmAdult")).toBe(saves);
    await page.close();
  }
});

test("the app asks by itself where no law has it ask Apple, and when iOS does not say so", async ({ browser }) => {
  // Before iOS 26.2 the app answers with nothing. The last one never answers.
  for (const due of [{ due: false }, null, undefined]) {
    const page = await browser.newPage();
    const answers = { ...neverOpened.answers, ...(due !== undefined && { ageRangeDue: due }) };
    await open(page, { ...neverOpened, platform: "ios", answers }, PHONE);
    await expect(titleOf(page, strings.first.age.title)).toBeFocused({ timeout: 10_000 });
    expect((await calls(page)).map((call) => (call as string[])[0])).toEqual(["state", "ageRangeDue"]);
    await page.close();
  }
});

test("an answer that the app cannot save keeps nobody out", async ({ page }) => {
  await open(page, neverOpened, PHONE);
  await page.evaluate(() => {
    const { Capacitor } = window as unknown as { Capacitor: { nativePromise: (...call: unknown[]) => unknown } };
    const before = Capacitor.nativePromise;
    Capacitor.nativePromise = (...call) =>
      call[1] === "confirmAdult" || call[1] === "acceptTerms" ? Promise.reject(new Error("stand-in")) : before(...call);
  });
  await answer(page, strings.first.age.yes);
  await answer(page, strings.first.accept);
  await expect(page.getByRole("status")).toHaveText(strings.phone.starting);
});

test("the very first screen has everything in reach on every screen and with larger text", async ({ browser }) => {
  for (const size of Object.keys(SCREENS)) {
    for (const text of [1, 1.6]) {
      const page = await browser.newPage();
      await open(page, neverOpened, size, text);
      const name = `${size}-first${text > 1 ? "-large-text" : ""}`;
      /** What of it cannot be brought into view, and whether it moves sideways. */
      const outOfReach = () =>
        page.evaluate(() => {
          const place = document.querySelector<HTMLElement>("#first")!;
          const wrong: string[] = [];
          if (place.scrollWidth > place.clientWidth) wrong.push(`it is ${place.scrollWidth} wide`);
          for (const one of place.querySelectorAll<HTMLElement>("h1, p, li, button, a")) {
            if (!one.getClientRects().length || !one.textContent!.trim()) continue;
            one.scrollIntoView({ block: "nearest" });
            const { top, bottom, left, right } = one.getBoundingClientRect();
            const words = one.textContent!.slice(0, 30);
            if (left < 0 || right > innerWidth + 0.5) wrong.push(`${words} is at ${left} to ${right}`);
            if (bottom - top < innerHeight && (top < -0.5 || bottom > innerHeight + 0.5)) {
              wrong.push(`${words} is at ${Math.round(top)} to ${Math.round(bottom)} of ${innerHeight}`);
            }
          }
          place.scrollTop = 0;
          return wrong;
        });
      await expect(titleOf(page, strings.first.age.title)).toBeFocused();
      await page.screenshot({ path: pictures(`${name}-age`) });
      expect.soft(await outOfReach(), `${name}: the question`).toEqual([]);
      await answer(page, strings.first.age.yes);
      await expect(titleOf(page, strings.first.title)).toBeFocused();
      await page.screenshot({ path: pictures(`${name}-terms`) });
      expect.soft(await outOfReach(), `${name}: the terms`).toEqual([]);
      await page.close();
    }
  }
});
