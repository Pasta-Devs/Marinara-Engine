// Text outline had two "Reset to default" buttons (the color field's and the outline's own, which also resets the
// width). A color field can leave its reset to the setting's own one.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { ColorPicker } = await import("../../../packages/client/src/components/ui/ColorPicker.js");

const render = (props: Record<string, unknown>) =>
  renderToStaticMarkup(
    React.createElement(ColorPicker, {
      value: "#ff0000",
      onChange: () => {},
      label: "Text outline color",
      compact: true,
      ...props,
    }),
  ) as string;

assert.match(render({ clearLabel: "Reset to default" }), /Reset to default/u, "a color field has its own reset");
assert.doesNotMatch(
  render({ clearLabel: "Reset to default", hideClear: true }),
  /Reset to default/u,
  "unless the setting's own reset covers it",
);

console.log("text-outline-single-reset: ok");
