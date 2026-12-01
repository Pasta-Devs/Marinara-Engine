import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel p8-02: node map places were bare emoji with no names, a one-column map drew its first node across a
// whole phone with the rest off canvas, and zoom out hardly changed anything.
const source = readFileSync(
  new URL("../../../packages/client/src/components/game/GameNodeMap.tsx", import.meta.url),
  "utf8",
).replace(/\r\n?/gu, "\n");
const map = readFileSync(new URL("../../../packages/client/src/components/game/GameMap.tsx", import.meta.url), "utf8");

assert.match(source, /\{isDiscovered && node\.label && \(\s*<text/u, "every discovered place shows its name under the node");
assert.match(source, /aria-label=\{name\}/u, "each node is named for screen readers");
assert.match(source, /if \(spanX < spanY\) \{/u, "a one-column map is widened to at least square");
assert.match(
  source,
  /const fitWidth = `min\(100%, calc\(\$\{mapViewportMaxHeight\} \* \$\{ratio\}\)\)`;/u,
  "at 100% or less the whole map fits its box",
);
assert.doesNotMatch(source, /marginInline/u, "no logical properties");
assert.match(map, /const MAP_ZOOM_MIN = 0\.5;/u, "zoom out goes further");

console.info("Game node map shows place names and fits the view.");
