import assert from "node:assert/strict";
import { createRequire } from "node:module";

// QC panel 3 lows (p7-12, p7-14): small setting helper lines are not thinned, and a tap anywhere on an inline Chat
// settings row works its control. The light looks' placeholder colour is in ui/a11y-lows-stylesheet.

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;

// p7-12: a colour setting's helper line uses the solid muted colour, not a thinned one.
{
  const { ColorPicker } = await import("../../../packages/client/src/components/ui/ColorPicker.js");
  const html: string = renderToStaticMarkup(
    React.createElement(ColorPicker, { value: "#ff0000", onChange() {}, label: "Accent", helpText: "Used for links" }),
  );
  const help = /<p class="([^"]*)">Used for links<\/p>/u.exec(html)?.[1];
  assert.ok(help !== undefined, "the helper line shows");
  assert.match(help, /text-\[var\(--muted-foreground\)\]/u);
  assert.doesNotMatch(help, /muted-foreground\)\]\/\d+/u, "not thinned");
}

// p7-14: a tap on the row's icon or name works its control; a tap on the control itself is left to it.
{
  const { tapInlineRowControl } = await import("../../../packages/client/src/components/ui/drawer-row-tap.js");
  class FakeSelect {}
  (globalThis as { HTMLSelectElement?: unknown }).HTMLSelectElement = FakeSelect;
  const calls: string[] = [];
  const control = {
    focus: () => calls.push("focus"),
    click: () => calls.push("click"),
  };
  const row = (onControl: boolean, found: unknown = control) =>
    ({
      target: { closest: (selector: string) => (onControl && selector === ".ovm-cs-row__control" ? {} : null) },
      currentTarget: { querySelector: () => found },
    }) as never;
  tapInlineRowControl(row(false));
  assert.deepEqual(calls, ["focus", "click"], "a tap on the row's name works its control (Prompt Preset, None)");
  calls.length = 0;
  tapInlineRowControl(row(true));
  assert.deepEqual(calls, [], "a tap on the control itself is the control's own");
  tapInlineRowControl(row(false, null));
  assert.deepEqual(calls, [], "a row with no enabled control does nothing");
  const select = Object.assign(new FakeSelect(), {
    focus: () => calls.push("focus"),
    showPicker: () => calls.push("picker"),
  });
  tapInlineRowControl(row(false, select));
  assert.deepEqual(calls, ["focus", "picker"], "a dropdown opens its list");
}

console.warn = realWarn;
console.log("a11y lows: ok");
