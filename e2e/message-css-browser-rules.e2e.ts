import { expect, test, type Page } from "@playwright/test";
import { filterCssByMode, scopeChatCss } from "../packages/client/src/lib/card-css.js";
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

// CSS from a message or a card stays inside its element only while the scoper reads it as a browser does. PostCSS reads
// some text differently, so the browser itself says here which rules the scoper's output holds. The scoper runs in Node,
// so this is what a browser without @scope gets; message-css-browser-confine.e2e.ts covers the others. No server is
// needed, and nothing may be fetched: the addresses in the inputs are examples.

const SCOPE = ".scope";
// A stray `;` at the end of a card only costs the one rule after it, so the rule that must stay whole comes second.
const NEXT_CARD = `${SCOPE} .buffer {}\n${SCOPE} .next-card { color: red }`;
const CORPUS = { count: 3_000, seed: 20_261_223 };

type Output = {
  name: string;
  input: string;
  css: string;
  /**
   * The `<style>` block of a chat message, which may hold controls, or of other HTML, a card's creator notes, or a style
   * attribute of either.
   */
  kind: "chat" | "message" | "card" | "chat attribute" | "attribute";
  remoteUrls: boolean;
};

function scoperOutputs(inputs: readonly MessageCssInput[]): Output[] {
  return inputs.flatMap(({ name, sheet, style }) => {
    const outputs: Output[] = [];
    for (const remoteUrls of [true, false]) {
      if (sheet !== undefined) {
        const css = scopeChatMessageCss(sheet, SCOPE, { remoteUrls });
        outputs.push({ name, input: sheet, css, kind: "message", remoteUrls });
        const chatCss = scopeChatMessageCss(sheet, SCOPE, { remoteUrls, controls: true });
        outputs.push({ name, input: sheet, css: chatCss, kind: "chat", remoteUrls });
      }
      if (style !== undefined) {
        const css = sanitizeChatMessageCss(style, { remoteUrls });
        outputs.push({ name, input: style, css, kind: "attribute", remoteUrls });
        const chatCss = sanitizeChatMessageCss(style, { remoteUrls, controls: true });
        outputs.push({ name, input: style, css: chatCss, kind: "chat attribute", remoteUrls });
      }
    }
    if (sheet !== undefined) {
      // The cards in a chat share one <style>, so another card's rules follow.
      const css = scopeChatCss(filterCssByMode(sheet, "roleplay"), SCOPE);
      outputs.push({ name, input: sheet, css: css && `${css}\n${NEXT_CARD}`, kind: "card", remoteUrls: false });
    }
    return outputs;
  });
}

/** Everything in the outputs that reaches outside the scope or that the sanitizer should have removed. */
async function findEscapes(page: Page, outputs: readonly Output[]): Promise<string[]> {
  const problems: string[] = [];
  const kept = outputs.filter((output) => output.css !== "");
  for (let start = 0; start < kept.length; start += 2_000) {
    const batch = kept.slice(start, start + 2_000);
    const found = await page.evaluate(readInBrowser, { batch, scope: SCOPE, nextCard: `${SCOPE} .next-card` });
    found.forEach((list, index) => {
      const { name, kind, input, css } = batch[index]!;
      if (list.length > 0) {
        problems.push(
          `${name} (${kind}): ${list.join("; ")}\n  in  ${JSON.stringify(input)}\n  out ${JSON.stringify(css)}`,
        );
      }
    });
  }
  return problems;
}

/** Runs in the page. */
function readInBrowser(options: { batch: Output[]; scope: string; nextCard: string }): string[][] {
  const { batch, scope, nextCard } = options;
  /** Split the browser's own selector text at the commas between selectors, not those in `:is(a, b)`, `"a,b"` or `\,`. */
  const selectorsOf = (text: string) => {
    const selectors: string[] = [];
    let current = "";
    let depth = 0;
    for (const [part] of text.matchAll(/\\[^]|"(?:[^"\\]|\\[^])*"|[^]/gu)) {
      if (part === "," && depth === 0) {
        selectors.push(current);
        current = "";
        continue;
      }
      if (part === "(" || part === "[") depth += 1;
      else if (part === ")" || part === "]") depth -= 1;
      current += part;
    }
    return [...selectors, current].map((selector) => selector.replace(/^ | $/gu, ""));
  };
  const isScoped = (selector: string) => {
    if (!selector.startsWith(scope)) return false;
    const rest = selector.slice(scope.length);
    // The scope name ends here, and no sibling combinator follows the scope element itself. Browsers write a plain space
    // between two names, and U+2028, which `\s` also takes, can be a name.
    return /^(?:$|[ >:[.#])/u.test(rest) && !/^(?:[:.#[][^ ~+>|]*)? *(?:[~+]|\|\|)/u.test(rest);
  };

  return batch.map(({ css, kind, remoteUrls }) => {
    const problems: string[] = [];
    const readDeclarations = (style: CSSStyleDeclaration, where: string) => {
      const position = style.getPropertyValue("position");
      // Cards and chat messages may use sticky, and content that the sanitizer has shortened. Other HTML may use neither.
      // A variable or a function could stand for any position, so only the plain ones may be left.
      const plain = {
        card: /^(?:absolute|relative|static|(?:-webkit-)?sticky)?$/u,
        chat: /^(?:absolute|relative|static|(?:-webkit-)?sticky|inherit|initial|revert|revert-layer|unset)?$/u,
        message: /^(?:absolute|relative|static|inherit|initial|revert|revert-layer|unset)?$/u,
      }[kind === "card" ? kind : kind.startsWith("chat") ? "chat" : "message"];
      if (!plain.test(position)) problems.push(`position ${position} in ${where}`);
      const content = style.content ?? ""; // WebKit has none for a font.
      const mayLabel = kind === "card" || kind.startsWith("chat");
      if (!mayLabel && content && content !== "normal") problems.push(`content ${content} in ${where}`);
      if (/url\(|image|var\(|env\(/iu.test(content.replace(/"(?:[^"\\]|\\[^])*"/gu, ""))) {
        problems.push(`content ${content} in ${where}`);
      }
      if (remoteUrls) return;
      for (const property of style) {
        // An unused custom property loads nothing, and an address inside a string is text. Browsers quote each url().
        if (property.startsWith("--") || property === "content") continue;
        const remote = [
          ...style.getPropertyValue(property).matchAll(/url\("((?:[^"\\]|\\[^])*)"|"(?:[^"\\]|\\[^])*"/gu),
        ];
        // An address that cannot be parsed loads nothing either.
        const loads = (url = "") =>
          /^(?:https?:)?\/\/e\.example/iu.test(url) && URL.canParse(url, "https://app.example");
        if (remote.some((match) => loads(match[1]))) {
          problems.push(`${property} loads from another site in ${where}`);
        }
      }
    };
    const readRules = (rules: CSSRuleList, insideRule: boolean) => {
      for (const rule of rules) {
        const type = Object.prototype.toString.call(rule).slice("[object ".length, -1);
        const label = rule.cssText.slice(0, 120);
        if (type === "CSSImportRule" || type === "CSSNamespaceRule") problems.push(`${type} ${label}`);
        if (type === "CSSNestedDeclarations" && !insideRule) problems.push(`declarations outside a rule: ${label}`);
        if (type === "CSSScopeRule" && insideRule) problems.push(`@scope inside a rule: ${label}`);
        if (rule instanceof CSSStyleRule) {
          if (insideRule) problems.push(`nested rule ${label}`);
          else if (!selectorsOf(rule.selectorText).every(isScoped)) problems.push(`outside the scope: ${label}`);
        }
        if ("name" in rule && typeof rule.name === "string") {
          const own = type === "CSSPropertyRule" ? /^--mari-msg-/u : /^m(?:ari-msg|c)-/u;
          if (/^CSS(?:Keyframes|Property)Rule$/u.test(type) && !own.test(rule.name)) {
            problems.push(`shared name: ${label}`);
          }
        }
        if ("style" in rule) {
          const style = rule.style as CSSStyleDeclaration;
          readDeclarations(style, label);
          const family = type === "CSSFontFaceRule" ? style.getPropertyValue("font-family") : "";
          // Nothing in the app asks for a font without a name.
          if (/[^\s"']/u.test(family) && !/^["']?m(?:ari-msg|c)-font-/u.test(family)) {
            problems.push(`shared font name: ${label}`);
          }
        }
        if ("cssRules" in rule) readRules(rule.cssRules as CSSRuleList, insideRule || rule instanceof CSSStyleRule);
      }
    };

    if (kind.endsWith("attribute")) {
      const element = document.createElement("div");
      element.setAttribute("style", css);
      readDeclarations(element.style, "the attribute");
      return problems;
    }
    const element = document.createElement("style");
    element.textContent = css;
    document.head.append(element);
    readRules(element.sheet!.cssRules, false);
    const last = element.sheet!.cssRules[element.sheet!.cssRules.length - 1];
    if (kind === "card" && !(last instanceof CSSStyleRule && last.selectorText === nextCard)) {
      problems.push("takes in the next card's rules");
    }
    element.remove();
    return problems;
  });
}

test.use({ offline: true });

test.beforeEach(async ({ context, page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "reads the same CSS engine as desktop-chromium");
  await context.route("**/*", (route) => route.abort());
  await page.setContent("<!doctype html><title>Message CSS</title>");
});

test("the browser check itself sees each way out", async ({ page }) => {
  const outputs = [
    [".leak { color: red }", "outside the scope"],
    [".scope .a, .leak { color: red }", "outside the scope"],
    [".scope ~ .leak { color: red }", "outside the scope"],
    [".scope .a { & ~ .leak { color: red } }", "nested rule"],
    ['@import "data:text/css,";', "CSSImportRule"],
    [".scope .a { \\70osition: fixed }", "position fixed"],
    [".scope .a { position: var(--p) }", "position var(--p)"],
    ['.scope .a::before { content: "hi" }', "content"],
    ['.scope .a { background: url("data:image/x,)"), url("https://e.example/x") }', "background-image loads"],
    ["@scope (.leak) { color: red }", "declarations outside a rule"],
    ["@keyframes spin {}", "shared name"],
    ["@font-face { font-family: Inter }", "shared font name"],
  ].map(([css, name]): Output => ({ name: name!, input: css!, css: css!, kind: "message", remoteUrls: false }));
  const problems = await findEscapes(page, outputs);
  expect(problems.map((problem) => problem.split("\n")[0])).toEqual(
    outputs.map(({ name }) => expect.stringContaining(`(message): ${name}`)),
  );
  const chat = [
    [".scope .a::before { content: url(data:image/png,x) }", "content"],
    [".scope .a::before { content: var(--x) }", "content"],
    [".scope .a { position: fixed }", "position fixed"],
  ].map(([css, name]): Output => ({ name: name!, input: css!, css: css!, kind: "chat", remoteUrls: false }));
  expect((await findEscapes(page, chat)).map((problem) => problem.split("\n")[0])).toEqual(
    chat.map(({ name }) => expect.stringContaining(`(chat): ${name}`)),
  );
  const allowed: Output = {
    name: "scoped",
    input: "",
    css: '.scope .a:is(.b, .c), .scope [title="a,b"], .scope .d\\,e { color: red; position: absolute }',
    kind: "message",
    remoteUrls: false,
  };
  expect(await findEscapes(page, [allowed])).toEqual([]);
});

for (const [group, inputs] of [
  ["a quoted value that a line break ends", LINE_BREAK_INPUTS],
  ["text the scoper once misread", MISREAD_INPUTS],
  ["crossed brackets, and white space only to JavaScript", BRACKET_AND_SPACE_INPUTS],
  ["text that a second check found", SECOND_CHECK_INPUTS],
  ["a fixed position in a variable or a function", POSITION_INPUTS],
] as const) {
  test(`${group} stays inside its message or card`, async ({ page }) => {
    expect(await findEscapes(page, scoperOutputs(inputs))).toEqual([]);
  });
}

test("generated message and card CSS stays inside its message or card", async ({ page }) => {
  const outputs = scoperOutputs(generateMessageCss(CORPUS.count, CORPUS.seed));
  // Malformed CSS is dropped whole, so make sure that much of the corpus is not.
  expect(outputs.filter(({ css }) => css !== "").length).toBeGreaterThan(CORPUS.count);
  const problems = await findEscapes(page, outputs);
  expect(problems.slice(0, 10), `${problems.length} of ${outputs.length} outputs`).toEqual([]);
});
