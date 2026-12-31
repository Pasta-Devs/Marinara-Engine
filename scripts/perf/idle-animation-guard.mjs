#!/usr/bin/env node
// Idle animation guard (phone heat/battery). Opens Home, Professor Mari and a character editor on a phone and a
// tablet against a running server, waits for them to settle, and fails when an endless animation keeps running on
// something nobody can see (covered by another screen, or scrolled off). Such loops can keep a phone CPU core
// 40-67% busy while idle. Then it leaves Home on a computer untouched for 30 s and fails when one of
// the decorative loops still runs (the idle rest, data-marinara-idle-rest), or when they do not run again after a
// pointer move. It does the same with each seasonal theme on Home (?seasonalPreview=), where every endless animation
// that Home has only with that theme must rest, by any name, and must also hold still in a window without focus.
//
// Usage: node scripts/perf/idle-animation-guard.mjs [baseUrl=http://localhost:7860] [--classic]
// Needs at least one character on the server. Settings are server-synced, so point it at a test data dir.
import { readdirSync } from "node:fs";
import { chromium, devices } from "@playwright/test";
import { clickPastFirstStart } from "../first-start-terms.mjs";

const args = process.argv.slice(2);
const baseUrl = (args.find((arg) => !arg.startsWith("--")) ?? "http://localhost:7860").replace(/\/$/, "");
const overhaul = !args.includes("--classic");
const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
};
// The loops that rest after 30 s without input (globals.css, data-marinara-idle-rest). The logo is a GIF.
const DECORATIVE = [
  "mari-home-browser-twinkle",
  "twinkle-glow",
  "mari-logo-title-shift",
  "mari-home-professor-blink",
  "float",
  "logo-splash.gif",
  "mari-seasonal-drift",
  "mari-seasonal-flap",
  "mari-seasonal-flap-mirrored",
];
// Read from the stylesheets, so a theme added later is opened too.
const SEASONAL_THEMES = readdirSync(new URL("../../packages/client/src/styles/themes/", import.meta.url))
  .map((file) => /^seasonal-(.+)\.css$/.exec(file)?.[1])
  .filter(Boolean);
const IDLE_REST_MS = 30_000;

const click = async (page, selector, settleMs = 1200) => {
  await page
    .locator(selector)
    .first()
    .evaluate((element) => element.click());
  await page.waitForTimeout(settleMs);
};

const SCREENS = {
  home: async () => {},
  "professor-mari": async (page) => click(page, 'button:visible:has-text("Ask Professor Mari")', 1500),
  "character-editor": async (page, character) => {
    if (overhaul) {
      await click(page, '[aria-label="Library"]:visible', 800);
      await click(page, 'button:visible:has-text("Characters")', 1500);
    } else if (await page.locator('[data-tour="panel-characters"]:visible').count()) {
      // Wider screens have a Characters icon in the rail; phones keep it behind "More".
      await click(page, '[data-tour="panel-characters"]:visible', 1500);
    } else {
      await page
        .locator('[aria-label="More"]:visible')
        .first()
        .evaluate((element) => element.click())
        .catch(() => {});
      await page.waitForTimeout(800);
      await click(page, 'button:visible:has-text("Characters")', 1500);
    }
    await click(page, `text=${character} >> visible=true`, 2000);
  },
};

/** Running endless animations whose element is not on top at its own centre (covered, hidden or off screen). */
function hiddenLoops(coveredOnly) {
  const out = [];
  for (const animation of document.getAnimations()) {
    if (animation.playState !== "running") continue;
    if (animation.effect?.getTiming().iterations !== Infinity) continue;
    const element = animation.effect.target;
    if (!(element instanceof Element)) continue;
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const onScreen = rect.width > 0 && rect.height > 0 && x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
    const hit = onScreen ? document.elementFromPoint(x, y) : null;
    // pointer-events: none decorations (a blink frame over its idle frame) never win a hit test, so a hit on the
    // element's own parent also counts as visible.
    const visible = hit && (element.contains(hit) || (element.parentElement ?? element).contains(hit));
    // On Home itself only covered loops count: what sits below the fold depends on scroll position.
    if (!visible && !(coveredOnly && !onScreen)) {
      const name = animation.animationName ?? animation.constructor.name;
      const cls =
        typeof element.className === "string" ? element.className.split(" ").slice(0, 3).join(".") : element.tagName;
      out.push(`${name} on .${cls}${animation.effect.pseudoElement ?? ""}${onScreen ? " (covered)" : " (off screen)"}`);
    }
  }
  return [...new Set(out)];
}

/** Running endless animations by name, with how many of each. The animated logo GIF runs while it is shown. */
function endlessLoops() {
  const names = {};
  for (const animation of document.getAnimations()) {
    if (animation.playState !== "running" || animation.effect?.getTiming().iterations !== Infinity) continue;
    const name = animation.animationName ?? animation.constructor.name;
    names[name] = (names[name] ?? 0) + 1;
  }
  for (const logo of document.querySelectorAll('img[src="/logo-splash.gif"]')) {
    if (getComputedStyle(logo).content === "normal") names["logo-splash.gif"] = (names["logo-splash.gif"] ?? 0) + 1;
  }
  return names;
}

const listLoops = (loops) =>
  Object.entries(loops)
    .map(([name, count]) => `${name} x${count}`)
    .join(", ") || "none";

/** Opens Home and closes what a first start shows before and over it: the age and the terms, the language screen, the tutorial and its question, dialogs, a toast and the chat list. */
async function openHome(page, path = "/") {
  await page.goto(baseUrl + path, { waitUntil: "networkidle" });
  // Only the background shows until the server has said whether somebody answered the first screen.
  await page
    .locator('[data-component="FirstStartTerms"], [data-component="FirstStartLanguage"], [data-component="AppShell"]')
    .first()
    .waitFor();
  await page.waitForTimeout(2000);
  if (await page.locator('[data-component="FirstStartTerms"]').count()) {
    await page.waitForFunction(clickPastFirstStart);
    await page.waitForTimeout(2000);
  }
  const language = page.locator('[data-component="FirstStartLanguage"]');
  if (await language.count()) {
    // English needs no download, and "Skip tutorial" below is its text.
    await language.locator('input[value="en"]').check();
    await language.locator("button").first().click();
    await language.waitFor({ state: "detached" });
    await page.waitForTimeout(2000);
  }
  const skip = page.getByText("Skip tutorial");
  if (await skip.count()) {
    await skip.first().click();
    // A new install is asked about the introduction to AI roleplay next.
    await page
      .getByRole("button", { name: "No", exact: true })
      .click({ timeout: 5000 })
      .catch(() => {});
  }
  for (let i = 0; i < 3 && (await page.locator("[role=dialog]:visible").count()); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  }
  await page
    .locator('[aria-label="Close toast"]')
    .first()
    .evaluate((element) => element.click())
    .catch(() => {});
  await page
    .locator('[aria-label="Hide chat list"]:visible, [aria-label="Close chats"]:visible')
    .first()
    .evaluate((element) => element.click())
    .catch(() => {});
  await page.waitForTimeout(800);
}

const characters = await fetch(`${baseUrl}/api/characters`).then((response) => response.json());
const nameOf = (item) => {
  const data = typeof item?.data === "string" ? JSON.parse(item.data) : item?.data;
  return data?.name ?? item?.name;
};
const character = (Array.isArray(characters) ? characters : (characters.items ?? [])).map(nameOf).find(Boolean);
if (!character) {
  console.error("No character on the server; create one first.");
  process.exit(2);
}

const browser = await chromium.launch();
let failures = 0;
for (const [deviceName, device] of Object.entries(DEVICES)) {
  for (const [screen, open] of Object.entries(SCREENS)) {
    const context = await browser.newContext(device);
    await context.addInitScript((enabled) => {
      localStorage.setItem("marinara-overhaul-layout", JSON.stringify({ state: { enabled }, version: 3 }));
    }, overhaul);
    const page = await context.newPage();
    try {
      await openHome(page);
      await open(page, character);
      await page.waitForTimeout(1500);
      const loops = await page.evaluate(hiddenLoops, screen === "home");
      if (loops.length) {
        failures++;
        console.log(`FAIL ${deviceName} ${screen}:\n  ${loops.join("\n  ")}`);
      } else console.log(`ok   ${deviceName} ${screen}`);
    } catch (error) {
      failures++;
      console.log(`FAIL ${deviceName} ${screen}: could not open (${String(error.message).split("\n")[0]})`);
    }
    await context.close();
  }
}
// A computer: Home left alone rests its decorative loops after 30 s, and the next pointer move wakes them.
async function desktopRest(path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  try {
    // A day without a holiday, so plain Home has no theme of its own to be compared with. The clock runs on from here.
    await page.clock.install({ time: new Date(2026, 5, 15, 12) });
    await openHome(page, path);
    await page.mouse.move(2, 2);
    const awake = await page.evaluate(endlessLoops);
    await setFocused(page, false);
    const unfocused = await page.evaluate(endlessLoops);
    await setFocused(page, true);
    // Coming back to the window is not input, so the pointer move is what starts the 30 s.
    await page.mouse.move(3, 3);
    await page.waitForTimeout(IDLE_REST_MS + 2000);
    const rested = await page.evaluate(endlessLoops);
    const { marinaraIdleRest, seasonalTheme } = await page.evaluate(() => ({ ...document.documentElement.dataset }));
    await page.mouse.move(400, 300);
    await page.waitForTimeout(800);
    const woke = await page.evaluate(endlessLoops);
    return { awake, unfocused, rested, woke, flagged: marinaraIdleRest === "true", seasonalTheme };
  } finally {
    await context.close();
  }
}

/** The page's window loses or gets focus. Playwright's pages always count as focused, so the page is told. */
async function setFocused(page, focused) {
  await page.evaluate((hasFocus) => {
    document.hasFocus = () => hasFocus;
    window.dispatchEvent(new Event(hasFocus ? "focus" : "blur"));
  }, focused);
  await page.waitForTimeout(500);
}

const passes = [
  { name: "home-rest", path: "/" },
  ...SEASONAL_THEMES.map((theme) => ({ name: `home-rest ${theme}`, path: `/?seasonalPreview=${theme}`, theme })),
];
const results = await Promise.all(passes.map(({ path }) => desktopRest(path).catch((error) => ({ error }))));
const plain = results[0];
for (const [index, { name, theme }] of passes.entries()) {
  const result = results[index];
  if (result.error) {
    failures++;
    console.log(`FAIL desktop ${name}: could not open (${String(result.error.message).split("\n")[0]})`);
    continue;
  }
  const { awake, unfocused, rested, woke, flagged, seasonalTheme } = result;
  // What the theme brings: loops plain Home does not have while someone uses it.
  const ofTheme = (loops) => (theme && !plain.error ? Object.keys(loops).filter((loop) => !plain.awake[loop]) : []);
  const decorative = [...new Set([...DECORATIVE, ...ofTheme(awake)])];
  const problems = [];
  if (theme && seasonalTheme !== theme) problems.push("the theme is not on");
  if (!flagged) problems.push("data-marinara-idle-rest not set");
  const stillRunning = [...new Set([...decorative.filter((loop) => rested[loop]), ...ofTheme(rested)])];
  if (stillRunning.length) problems.push(`still running: ${stillRunning.join(", ")}`);
  const runningUnfocused = ofTheme(unfocused);
  if (runningUnfocused.length) problems.push(`running without focus: ${runningUnfocused.join(", ")}`);
  const notBack = decorative.filter((loop) => awake[loop] && !woke[loop]);
  if (notBack.length) problems.push(`not back after a pointer move: ${notBack.join(", ")}`);
  console.log(`     desktop ${name}: endless animations after 30 s without input: ${listLoops(rested)}`);
  if (problems.length) {
    failures++;
    console.log(`FAIL desktop ${name}: ${problems.join("; ")}`);
  } else console.log(`ok   desktop ${name} (back after a pointer move: ${listLoops(woke)})`);
}
await browser.close();
process.exit(failures ? 1 : 0);
