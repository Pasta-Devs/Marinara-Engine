import assert from "node:assert/strict";
import { createRequire } from "node:module";

// QC panel 3 (p7-04, p8-07): a phone at Extra large text. The phone title shows the mode's symbol without the CO / RP
// / GM code while screen readers still hear the mode, and Home's mode chips wrap with whole names when even their bare
// labels are cut. The sizes themselves are stylesheet rules, in ui/large-text-phone-stylesheet.

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { ChatTabMode } = await import("../../../packages/client/src/components/overhaul/ChatTabMode.js");
const { fitHomeModesRow } = await import("../../../packages/client/src/components/chat/home-modes-fit.js");

const mode = (code: boolean | "spoken") =>
  renderToStaticMarkup(React.createElement(ChatTabMode, { mode: "game", code })) as string;
assert.match(mode(true), /<span class="ov-tab__mode-code" aria-hidden="true">/u, "a tab with room shows the code");
assert.doesNotMatch(mode("spoken"), /ov-tab__mode-code/u, "the phone title shows the symbol without the code");
assert.match(
  mode("spoken"),
  /<span class="sr-only">ui\.overhaul\.tab\.modeGame<\/span>/u,
  "...and still names the mode",
);
assert.match(mode(true), /<span class="sr-only">ui\.overhaul\.tab\.modeGame<\/span>/u);
assert.doesNotMatch(mode(false), /sr-only|ov-tab__mode-code/u, "a phone tab card names the mode itself");

// Home's mode row: icons dropped when they cut the labels, wrapped with icons back when even bare labels are cut.
function row(cut: (attributes: Set<string>) => boolean) {
  const attributes = new Set<string>();
  const label = {
    get scrollWidth() {
      return cut(attributes) ? 120 : 80;
    },
    clientWidth: 80,
  };
  return {
    attributes,
    scrollWidth: 300,
    clientWidth: 300,
    children: [{ lastElementChild: label }] as unknown as HTMLCollection,
    setAttribute: (name: string) => void attributes.add(name),
    removeAttribute: (name: string) => void attributes.delete(name),
  };
}
const roomy = row(() => false);
fitHomeModesRow(roomy);
assert.deepEqual([...roomy.attributes], [], "a roomy row keeps icon and label");
const narrow = row((attributes) => !attributes.has("data-compact"));
fitHomeModesRow(narrow);
assert.deepEqual([...narrow.attributes], ["data-compact"], "a narrow row drops the icons");
const largeText = row(() => true);
fitHomeModesRow(largeText);
assert.deepEqual([...largeText.attributes], ["data-wrap"], "at Extra large text the chips wrap, icons back");

console.log("large text on a phone: ok");
