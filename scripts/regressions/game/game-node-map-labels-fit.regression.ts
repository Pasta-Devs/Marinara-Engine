import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Panel p8-02: node map places were bare emoji with no names, a one-column map drew its first node across a
// whole phone with the rest off canvas, and zoom out hardly changed anything. Rendered with the real component.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { GameNodeMap } = await import("../../../packages/client/src/components/game/GameNodeMap.js");
const { nextMapZoom } = await import("../../../packages/client/src/components/game/map-zoom.js");

const node = (id: string, x: number, y: number, discovered = true) => ({
  id,
  label: `Place ${id}`,
  emoji: "🏠",
  x,
  y,
  discovered,
});
// One column: every place at the same x.
const map = {
  type: "node",
  name: "Crypt",
  nodes: [node("a", 100, 0), node("b", 100, 100), node("c", 100, 200), node("d", 100, 300, false)],
  edges: [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
  ],
  partyPosition: "a",
};
const html: string = renderToStaticMarkup(React.createElement(GameNodeMap, { map, onNodeClick() {} }));

for (const id of ["a", "b", "c"]) {
  assert.match(html, new RegExp(`<text[^>]*>Place ${id}</text>`, "u"), `place ${id} shows its name under the node`);
  assert.match(
    html,
    new RegExp(`role="button"[^>]*aria-label="Place ${id}"`, "u"),
    `place ${id} is named for screen readers`,
  );
}
assert.doesNotMatch(html, /<text[^>]*>Place d<\/text>/u, "an undiscovered place keeps its name hidden");

const viewBox = /viewBox="([^"]+)"/u.exec(html)?.[1]?.split(" ").map(Number);
assert.ok(viewBox, "the map draws an svg");
assert.ok(viewBox[2]! >= viewBox[3]!, "a one-column map is widened to at least square");
assert.match(
  html,
  /width:min\(100%, calc\(min\(52vh, 340px\) \* 1\.000\)\)/u,
  "at 100% or less the whole map fits its box",
);
assert.doesNotMatch(html, /margin-inline/u, "no logical properties");

assert.equal(nextMapZoom(0.75, -0.25), 0.5, "zoom out goes to half size");
assert.equal(nextMapZoom(0.5, -0.25), 0.5, "and stops there");

console.info("Game node map shows place names and fits the view.");
