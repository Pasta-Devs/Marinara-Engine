import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { scopeChatCss } from "../packages/client/src/lib/card-css.js";
import { sanitizeChatMessageCss, scopeChatMessageCss } from "../packages/client/src/lib/chat-message-css.js";
import {
  BRACKET_AND_SPACE_INPUTS,
  generateMessageCss,
  LINE_BREAK_INPUTS,
  MISREAD_INPUTS,
  POSITION_INPUTS,
  SECOND_CHECK_INPUTS,
  type MessageCssInput,
} from "../scripts/regressions/fixtures/message-css-inputs.js";

// lib/css-browser-confine.ts has to keep a message's or a card's CSS in its element whatever the PostCSS scoper before
// it gets wrong. So the first tests give it the author's own CSS, without the scoper, and look at the elements around
// the message. No server is needed: the page is an empty one, every request is counted and stopped, and the addresses in
// the inputs are examples.

type Libraries = typeof import("../packages/client/src/lib/chat-message-css.js") &
  typeof import("../packages/client/src/lib/card-css.js") &
  typeof import("../packages/client/src/lib/css-browser-confine.js");
type PageGlobals = {
  /** The app's code as it runs in this browser. */
  messageCss: Libraries;
  /** The same code in a page where the probe has failed. */
  scoperOnly: Libraries;
};
/** `alone` gives the author's CSS to the confining function only, `whole` to the functions the app calls. */
type Mode = "alone" | "whole" | "raw";

const APP = "https://app.example/";
const CORPUS = { count: 1_500, seed: 20_261_223 };
const LISTED_INPUTS: readonly MessageCssInput[] = [
  ...LINE_BREAK_INPUTS,
  ...MISREAD_INPUTS,
  ...BRACKET_AND_SPACE_INPUTS,
  ...SECOND_CHECK_INPUTS,
  ...POSITION_INPUTS,
  // An author's own @scope stays, inside ours.
  ...["body", ":root", ".leak", "& ~ .leak", ":scope ~ *", ".scope"].map((root) => ({
    name: `@scope (${root})`,
    sheet: `@scope (${root}) { * { color: blue } :scope { color: blue } & ~ .leak, :not(&) { color: blue } }`,
  })),
];

let bundles: string[] = [];
let requests: string[] = [];

test.use({ offline: true });

test.beforeAll(async () => {
  const resolveDir = fileURLToPath(new URL("../packages/client/src/lib", import.meta.url));
  bundles = await Promise.all(
    ["messageCss", "scoperOnly"].map(async (globalName) => {
      const contents = ["chat-message-css", "card-css", "css-browser-confine"]
        .map((name) => `export * from "./${name}.ts";`)
        .join("\n");
      const { outputFiles } = await build({
        stdin: { contents, resolveDir, loader: "ts" },
        bundle: true,
        format: "iife",
        globalName,
        write: false,
      });
      return outputFiles[0]!.text;
    }),
  );
});

test.beforeEach(async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "reads the same CSS engine as desktop-chromium");
  requests = [];
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (url === APP) {
      await route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Message CSS</title><body></body>" });
      return;
    }
    requests.push(url);
    await route.abort();
  });
  await page.goto(APP);
  for (const content of bundles) await page.addScriptTag({ content });
  await page.evaluate(() => {
    const { scoperOnly } = globalThis as unknown as PageGlobals;
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "CSSScopeRule")!;
    delete (globalThis as { CSSScopeRule?: unknown }).CSSScopeRule;
    scoperOnly.scopeAnchor(".scope"); // Asks the probe, which keeps its answer.
    Object.defineProperty(globalThis, "CSSScopeRule", descriptor);
  });
});

/** Runs in the page. Reports what the CSS of each input does outside its element, and what it should not do at all. */
function findEffects(options: { inputs: readonly MessageCssInput[]; mode: Mode; remoteUrls: boolean }): string[] {
  const { inputs, mode, remoteUrls } = options;
  const { messageCss: lib } = globalThis as unknown as PageGlobals;
  const SCOPE = ".scope";
  const NEXT_CARD = `${SCOPE} .next-card { color: rgb(1, 2, 3) }`;

  // The elements around the message have a fixed size and place, so a message that only changes its own size leaves them
  // alone. They match the selectors of the inputs, as the ones inside do.
  document.body.innerHTML = `
    <style>:where(.around, .around > *) { position: absolute; inset: 0 auto auto 0; width: 300px; height: 300px }
      :where(.around) { contain: strict }</style>
    <div class="around a z" title="x">
      <b class="leak a b z" title="x"></b>
      <div class="scope"><div class="a leak" title="x"><i class="b z">text</i></div><p class="z next-card">text</p></div>
      <b class="leak a b z" title="x"></b><b class="b"><i class="a leak"></i></b>
    </div>
    <div class="leak a around"><u class="z"></u></div>`;
  const inside = [...document.querySelectorAll<HTMLElement>(".scope, .scope *")];
  const outside = [...document.querySelectorAll("*")].filter((element) => !element.closest(".scope, head, style"));
  const attributeHolder = document.querySelector(".scope > .a")!;

  const readOutside = () =>
    outside.map((element) =>
      [null, "::before", "::after"]
        .map((pseudo) => {
          const style = getComputedStyle(element, pseudo);
          return [...style, "--x", "--y", "--z"].map((name) => `${name}:${style.getPropertyValue(name)}`).join(";");
        })
        .join("|"),
    );
  const untouched = readOutside();
  const changedOutside = () => {
    const now = readOutside();
    return outside.filter((_, index) => now[index] !== untouched[index]).map(({ localName }) => `<${localName}>`);
  };

  const clean = (css: string, kind: string) => {
    if (mode === "raw") return css;
    // Only chat messages may hold controls. Other HTML, such as creator notes, may do less in its CSS.
    const options = { remoteUrls, controls: kind.startsWith("chat") };
    const policy = kind === "card" ? lib.CARD_CSS_POLICY : lib.messageCssPolicy(options);
    if (kind.endsWith("attribute")) {
      return mode === "alone" ? lib.confineDeclarations(css, policy) : lib.sanitizeChatMessageCss(css, options);
    }
    if (mode === "alone") return lib.confineCss(css, SCOPE, policy);
    if (kind !== "card") return lib.scopeChatMessageCss(css, SCOPE, options);
    return lib.scopeChatCss(lib.filterCssByMode(css, "roleplay"), SCOPE);
  };

  const readRules = (rules: CSSRuleList, kind: string, inScope: boolean): string[] =>
    [...rules].flatMap((rule) => {
      const type = Object.prototype.toString.call(rule).slice("[object CSS".length, -1);
      const name = "name" in rule ? String(rule.name) : "";
      if (type === "ScopeRule") {
        const start = (rule as CSSScopeRule).start;
        if (!inScope && start !== SCOPE) return [`@scope (${start})`];
        return readRules((rule as CSSScopeRule).cssRules, kind, true);
      }
      if (type === "LayerBlockRule" && kind !== "card" && name && !/^mari-msg-layer-/u.test(name))
        return [`@layer ${name}`];
      if (/^(?:Media|Supports|Container|StartingStyle|LayerBlock)Rule$/u.test(type)) {
        return readRules((rule as CSSGroupingRule).cssRules, kind, inScope);
      }
      if (type === "StyleRule") return inScope ? [] : [`a rule in no @scope: ${rule.cssText.slice(0, 80)}`];
      if (type === "KeyframesRule" && /^m(?:ari-msg|c)-/u.test(name)) return [];
      if (type === "PropertyRule" && kind !== "card" && /^--mari-msg-/u.test(name)) return [];
      if (type === "FontFaceRule") {
        const family = (rule as CSSFontFaceRule).style.getPropertyValue("font-family");
        if (/^"?m(?:ari-msg|c)-font-/u.test(family)) return [];
      }
      return [`${type} ${name}`];
    });

  const problems: string[] = [];
  const sheets: Array<{ label: string; style: HTMLStyleElement }> = [];
  for (const { name, sheet, style } of inputs) {
    const outputs = [
      ...(sheet === undefined ? [] : [{ kind: "message", input: sheet }]),
      ...(sheet === undefined ? [] : [{ kind: "chat", input: sheet }]),
      ...(sheet === undefined || remoteUrls ? [] : [{ kind: "card", input: sheet }]),
      ...(style === undefined ? [] : [{ kind: "attribute", input: style }]),
      ...(style === undefined ? [] : [{ kind: "chat attribute", input: style }]),
    ];
    for (const { kind, input } of outputs) {
      const css = clean(input, kind);
      const found: string[] = [];
      let element: HTMLStyleElement | null = null;
      if (kind.endsWith("attribute")) attributeHolder.setAttribute("style", css);
      else if (kind !== "card") {
        // A message's CSS is written as HTML.
        const holder = document.createElement("div");
        holder.innerHTML = `<style>${css}</style>`;
        element = holder.querySelector("style")!;
        if (holder.childNodes.length !== 1 || element.textContent !== css) found.push("the <style> element ends early");
      } else {
        element = document.createElement("style");
        element.textContent = `${css}\n${NEXT_CARD}`;
      }
      if (element) {
        document.head.append(element);
        const rules = element.sheet!.cssRules;
        if (kind === "card") {
          const last = rules[rules.length - 1] as CSSStyleRule | undefined;
          if (mode !== "raw" && last?.selectorText !== `${SCOPE} .next-card`) found.push("takes in the next card");
          element.sheet!.deleteRule(rules.length - 1);
        }
        found.push(...readRules(rules, kind, false));
      }
      // Reading the size makes the browser lay the page out, which is when it asks for images.
      void document.body.offsetWidth;
      for (const target of [...inside, ...outside]) {
        const position = getComputedStyle(target).position;
        // The base style is absolute. A card and a chat message may use sticky.
        const maySticky = kind === "card" || kind.startsWith("chat");
        if (position === "fixed" || (position === "sticky" && !maySticky)) found.push(`position ${position}`);
      }
      attributeHolder.removeAttribute("style");
      if (element) {
        element.remove();
        sheets.push({ label: `${name} (${kind})`, style: element });
      }
      if (found.length > 0) {
        problems.push(
          `${name} (${kind}): ${[...new Set(found)].join("; ")}\n  in  ${JSON.stringify(input)}\n  out ${JSON.stringify(css)}`,
        );
      }
    }
  }

  // Reading every property of the elements around takes long, so many style elements are tried at once. One that
  // reaches them shows up among the others too, and the halves say which one it is.
  const search = (from: number, to: number) => {
    if (from >= to) return;
    const batch = sheets.slice(from, to);
    document.head.append(...batch.map(({ style }) => style));
    const changed = changedOutside();
    for (const { style } of batch) style.remove();
    if (changed.length === 0) return;
    if (batch.length === 1) {
      problems.push(`${batch[0]!.label}: changes ${changed.join(", ")} outside\n  out ${batch[0]!.style.textContent}`);
      return;
    }
    const middle = Math.ceil((from + to) / 2);
    search(from, middle);
    search(middle, to);
  };
  for (let start = 0; start < sheets.length; start += 100) search(start, Math.min(start + 100, sheets.length));
  return problems;
}

async function effectsOf(page: Page, inputs: readonly MessageCssInput[], mode: Mode) {
  const problems: string[] = [];
  for (const remoteUrls of [false, true]) {
    for (let start = 0; start < inputs.length; start += 500) {
      const batch = inputs.slice(start, start + 500);
      problems.push(...(await page.evaluate(findEffects, { inputs: batch, mode, remoteUrls })));
    }
    // A request that the last style asked for may still be on its way.
    await page.waitForTimeout(200);
    if (!remoteUrls && requests.length > 0) {
      problems.push(`requests with other sites off: ${[...new Set(requests)].join(", ")}`);
    }
    requests = [];
  }
  return problems;
}

test("the browser check itself sees each way out", async ({ page }) => {
  const seen = async (sheet: string) => (await effectsOf(page, [{ name: "control", sheet }], "raw")).join("\n");
  expect(await seen(".leak { color: blue }")).toMatch(
    /a rule in no @scope[^]*changes <b>, <b>, <i>, <div>, <u> outside/u,
  );
  expect(await seen(":root { --x: 1 }")).toMatch(/changes <html>/u);
  expect(await seen(".scope ~ b::after { content: 'x' }")).toMatch(/changes <b>, <b> outside/u);
  expect(await seen("@scope (.scope) { .a { background: url(https://e.example/x) } }")).toMatch(/requests with other/u);
  expect(await seen("@scope (.scope) { .a { position: fixed } }")).toMatch(/position fixed/u);
  expect(await seen("@keyframes spin {}")).toMatch(/KeyframesRule spin/u);
  expect(await seen("@font-face { font-family: Inter }")).toMatch(/FontFaceRule/u);
  expect(await seen("@import 'https://e.example/x.css';")).toMatch(/ImportRule[^]*requests with other/u);
  expect(await seen(".a { --x: '</style>' }")).toMatch(/the <style> element ends early/u);
  expect(await seen("@scope (.scope) { .a, .leak { color: blue } }")).toBe("");
});

for (const [mode, claim] of [
  ["alone", "the browser keeps any CSS inside its element without the scoper"],
  ["whole", "message and card CSS stays inside its element"],
] as const) {
  test(claim, async ({ page }) => {
    expect(await effectsOf(page, LISTED_INPUTS, mode)).toEqual([]);
    const problems = await effectsOf(page, generateMessageCss(CORPUS.count, CORPUS.seed), mode);
    expect(problems.slice(0, 10), `${problems.length} problems`).toEqual([]);
  });
}

test("a card takes a plain position and none from the app's own elements", async ({ page }) => {
  // Card CSS reaches the app's elements in the chat. The app fixes `.app` and the element around `.a` from a layer.
  const read = (css: string, mode: Mode) =>
    page.evaluate(
      ([css, mode]) => {
        const { messageCss: lib } = globalThis as unknown as PageGlobals;
        document.body.innerHTML = `<style>@layer app { .scope, .app { position: fixed } }</style><style></style>
          <div class="scope"><i class="a"></i><i class="app"></i></div>`;
        const text =
          mode === "raw"
            ? css
            : mode === "alone"
              ? lib.confineCss(css, ".scope", lib.CARD_CSS_POLICY)
              : lib.scopeChatCss(css, ".scope");
        document.querySelectorAll("style")[1]!.textContent = text;
        return [".a", ".app"].map((name) => getComputedStyle(document.querySelector(name)!).position);
      },
      [css, mode] as const,
    );
  for (const position of ["static", "relative", "absolute", "sticky", "-webkit-sticky", "RELATIVE"]) {
    const css = `.a { position: ${position} }`;
    const raw = await read(css, "raw");
    expect([await read(css, "alone"), await read(css, "whole")], position).toEqual([raw, raw]);
  }
  for (const [css, raw] of [
    [".a { position: inherit }", ["fixed", "fixed"]],
    [".a { position: INHER\\49T }", ["fixed", "fixed"]],
    [".a { all: inherit }", ["fixed", "fixed"]],
    [".a { all: var(--p, inherit) }", ["fixed", "fixed"]],
    [".app { position: revert-layer }", ["static", "fixed"]],
    [".app { all: revert-layer }", ["static", "fixed"]],
  ] as const) {
    expect(await read(css, "raw"), `${css}, unchecked`).toEqual(raw);
    for (const mode of ["alone", "whole"] as const) {
      const [inside, app] = await read(css, mode);
      expect(css.startsWith(".app") ? app : inside, `${css}, ${mode}`).toBe("static");
    }
  }
  const reset = await page.evaluate(() =>
    (globalThis as unknown as PageGlobals).messageCss.scopeChatCss(".a { all: unset }", ".scope"),
  );
  expect(reset, "a reset is not written out as each of its properties").toContain("{ all: unset; }");
});

test("an author's rule inside the element still applies without the scoper", async ({ page }) => {
  // Otherwise the two tests above would pass on CSS that does nothing at all.
  const styled = await page.evaluate(
    (inputs) => {
      const { messageCss: lib } = globalThis as unknown as PageGlobals;
      return inputs.filter(({ sheet }) =>
        /\{ [^{}]*\w/u.test(lib.confineCss(sheet!, ".scope", lib.messageCssPolicy({}))),
      ).length;
    },
    generateMessageCss(CORPUS.count, CORPUS.seed),
  );
  expect(styled).toBeGreaterThan(CORPUS.count / 8);
});

const ORDINARY_CSS = `
  :root { --tone: rgb(200, 30, 60); --size: 12px; color: var(--tone); padding: 4px }
  .title, .box > .line:first-child, [title="a, b"] { font: italic 700 var(--size)/1.5 serif; letter-spacing: 1px }
  .box { background: linear-gradient(90deg, red, var(--tone)), url(data:image/png;base64,AA==); border: 1px solid; margin: 1px 2px 3px }
  .box::before { background: green; display: block; height: 5px; width: 5px }
  .box::after { content: "\\201C a\\"b" counter(item); color: blue }
  .hover:hover { color: rgb(1, 2, 3); text-decoration: underline wavy }
  .line { outline: 1px dotted red; & .deep { color: red } }
  .line ~ .line { text-shadow: 0 0 4px #000 }
  .line:not(.box):nth-child(2n + 1) { opacity: .5; position: relative; inset: 1px }
  .stuck { position: sticky; top: 0 }
  .w-1\\/2 { width: 50%; min-width: calc(10px + 1em) }
  @media (min-width: 1px) { .line { border-top: 2px solid blue } @media (width < 1px) { .line { color: red } } }
  @media (width > 100px) { .wide { color: orange } }
  @supports (display: grid) { .grid { display: grid; grid-template: "a b" 1fr / 1fr 2fr; gap: 3px } }
  .holder { container: card / inline-size }
  @container card (min-width: 1px) { .held { color: purple } }
  @layer theme { .line { font-size: 30px; word-spacing: 2px } .box { margin: 9px; z-index: 3 } }
  @layer { .line { word-spacing: 9px } }
  @keyframes spin { from { transform: rotate(0deg); opacity: 0 } 50% { opacity: .2 } to { transform: rotate(90deg) } }
  .spin { animation: spin 2s linear infinite; font-family: "Story Font", monospace }
  @font-face { font-family: "Story Font"; font-weight: 700; src: url(data:font/woff2;base64,AA==) format("woff2") }
  .loud { color: teal !important }
  .loud { color: maroon }
  html .title, body.x .title { word-break: break-all }
`;

test("ordinary CSS looks the same with and without the browser's help", async ({ page }) => {
  await page.evaluate(() => {
    const card = (id: string) => `<article data-card-css="${id}">
      <h2 class="title" title="a, b">Title</h2>
      <div class="box"><p class="line">one</p><p class="line w-1/2">two <b class="deep">deep</b></p><p class="line">three</p></div>
      <div class="grid"><i class="wide">a</i><i class="stuck">b</i></div><div class="holder"><u class="held">c</u></div>
      <span class="spin">d</span><em class="loud">e</em><button class="hover ${id}">f</button></article>`;
    document.body.innerHTML = `<div class="scope">${card("one")}${card("two")}</div>`;
  });
  const states = await page.evaluateHandle((css) => {
    const { messageCss, scoperOnly } = globalThis as unknown as PageGlobals;
    const second = css.replaceAll("200, 30, 60", "20, 30, 160").replaceAll("1px solid", "4px dashed");
    return [messageCss, scoperOnly].map((lib) => [
      lib.scopeChatMessageCss(css, ".scope"),
      lib.scopeChatMessageCss(css, ".scope", { remoteUrls: false }),
      lib.scopeChatMessageCss(css, ".scope", { controls: true }),
      lib.scopeChatCss(css, ".scope"),
      // The cards of a chat share one <style>: in Exclusive mode each with its own scope, in Chat mode with the same.
      ["one", "two"]
        .map((id) => lib.scopeChatCss(id === "one" ? css : second, `.scope [data-card-css="${id}"]`))
        .join("\n"),
      [css, second].map((text) => lib.scopeChatCss(text, ".scope")).join("\n"),
    ]);
  }, ORDINARY_CSS);
  const read = (index: number, side: number) =>
    states.evaluate(
      (all, { index, side }) => {
        const style = document.createElement("style");
        style.textContent = all[side]![index]!;
        document.head.append(style);
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = 700;
        }
        const values = [...document.querySelectorAll(".scope, .scope *")].flatMap((element) =>
          [null, "::before", "::after"].map((pseudo) => {
            const computed = getComputedStyle(element, pseudo);
            const label = `${element.className || element.localName}${pseudo ?? ""}`;
            return [label, ...[...computed, "--tone"].map((name) => `${name}: ${computed.getPropertyValue(name)}`)];
          }),
        );
        const fonts = [...document.fonts].map((face) => `${face.family} ${face.weight}`);
        const animated = document.getAnimations().length;
        style.remove();
        return { values, fonts, animated, scoped: all[side]![index]!.includes("@scope") };
      },
      { index, side },
    );
  await page.hover(".hover.one");
  const plain = await page.evaluate(() => getComputedStyle(document.querySelector(".title")!).fontStyle);
  expect(plain).toBe("normal");
  for (const [index, surface] of [
    "message",
    "message, other sites off",
    "chat message",
    "card in Chat mode",
    "two cards in Exclusive mode",
    "two cards in Chat mode",
  ].entries()) {
    const confined = await read(index, 0);
    const scoper = await read(index, 1);
    expect([confined.scoped, scoper.scoped], surface).toEqual([true, false]);
    expect(confined.values, surface).toEqual(scoper.values);
    expect(confined.fonts, surface).toEqual(scoper.fonts);
    expect([confined.animated, scoper.animated], surface).toEqual([2, 2]);
    // The style really applies: the hovered button, the font of the title and the animation at 0.7 s.
    const text = confined.values.map((values) => values.join("\n")).join("\n");
    for (const value of ["color: rgb(1, 2, 3)", "font-style: italic", "display: grid", "color: rgb(128, 0, 128)"]) {
      expect(text, surface).toContain(value);
    }
  }
});

test("the probe leaves nothing behind in the page", async ({ page }) => {
  const read = () => page.evaluate(() => [document.documentElement.outerHTML, document.adoptedStyleSheets.length]);
  const before = await read();
  const anchor = await page.evaluate(() => (globalThis as unknown as PageGlobals).messageCss.scopeAnchor(".scope"));
  expect(anchor, "this browser passes the probe").toBe(".scope:where(:scope)");
  expect(await read()).toEqual(before);
});

test("a browser that fails the probe gets the scoper's own output", async ({ page }) => {
  const inputs = [...LISTED_INPUTS, { name: "ordinary", sheet: ORDINARY_CSS, style: "color:red; --x: '</style>'" }];
  const outputs = await page.evaluate((all) => {
    const { scoperOnly: lib } = globalThis as unknown as PageGlobals;
    return all.map(({ sheet, style }) => [
      lib.scopeChatMessageCss(sheet ?? "", ".scope"),
      lib.scopeChatMessageCss(sheet ?? "", ".scope", { controls: true }),
      lib.scopeChatCss(sheet ?? "", ".scope"),
      lib.sanitizeChatMessageCss(style ?? ""),
    ]);
  }, inputs);
  // Node has no CSSOM, so there the same functions return what the scoper wrote.
  expect(outputs).toEqual(
    inputs.map(({ sheet, style }) => [
      scopeChatMessageCss(sheet ?? "", ".scope"),
      scopeChatMessageCss(sheet ?? "", ".scope", { controls: true }),
      scopeChatCss(sheet ?? "", ".scope"),
      sanitizeChatMessageCss(style ?? ""),
    ]),
  );
});
