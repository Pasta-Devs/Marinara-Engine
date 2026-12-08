import assert from "node:assert/strict";
import { createRequire } from "node:module";

// QC fix round 3: a 4-place map in one row (x at 10/37/63/90 %) drew its circles on top of each other and its names
// over each other ("Saltm|The Gull|Smugglers Cut") on a 375 px phone and a 744 px tablet, at 100% and 50%. The layout
// spreads the places, sets a close neighbour's name above its node, shortens names to the room left, and the map
// keeps a readable minimum width (panning in a narrow box). Checked with the real layout and the real component.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const layoutModule = await import("../../../packages/client/src/components/game/node-map-layout.js");
const { GameNodeMap } = await import("../../../packages/client/src/components/game/GameNodeMap.js");
const {
  layoutNodeMap,
  estimateLabelWidth,
  NODE_MAP_NODE_RADIUS,
  NODE_MAP_LABEL_FONT_SIZE,
  NODE_MAP_MIN_PIXELS_PER_UNIT,
} = layoutModule;

type Box = { left: number; right: number; top: number; bottom: number; what: string };
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function checkNoOverlap(
  nodes: { id: string; x: number; y: number; label?: string | null }[],
  scale: number,
  what: string,
) {
  const layout = layoutNodeMap(nodes, scale);
  const radius = NODE_MAP_NODE_RADIUS * scale;
  const fontSize = NODE_MAP_LABEL_FONT_SIZE * scale;
  const boxes: Box[] = [];
  for (const node of nodes) {
    const point = layout.positions.get(node.id)!;
    boxes.push({
      left: point.x - radius,
      right: point.x + radius,
      top: point.y - radius,
      bottom: point.y + radius,
      what: `circle ${node.id}`,
    });
  }
  for (const [id, label] of layout.labels) {
    const width = estimateLabelWidth(label.text, fontSize);
    assert.ok(width <= label.maxWidth + 0.01, `${what}: ${id}'s name fits the room it was given`);
    boxes.push({
      left: label.x - width / 2,
      right: label.x + width / 2,
      top: label.y - (fontSize * 1.25) / 2,
      bottom: label.y + (fontSize * 1.25) / 2,
      what: `name ${id}`,
    });
    assert.ok(label.x - width / 2 >= layout.bounds.minX - 0.01, `${what}: ${id}'s name starts inside the map`);
    assert.ok(label.x + width / 2 <= layout.bounds.maxX + 0.01, `${what}: ${id}'s name ends inside the map`);
  }
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      assert.ok(!overlaps(boxes[i]!, boxes[j]!), `${what}: ${boxes[i]!.what} and ${boxes[j]!.what} do not overlap`);
    }
  }
  return layout;
}

// The QC map: four places in one row, percentages, the last one undiscovered.
const row = [
  { id: "a", x: 10, y: 50, label: "Saltmarsh Harbor" },
  { id: "b", x: 37, y: 50, label: "The Gull and Lantern" },
  { id: "c", x: 63, y: 50, label: "Smugglers Cut" },
  { id: "d", x: 90, y: 50, label: null },
];
for (const scale of [1, Math.pow(1.5, -1.12), Math.pow(1.8, -1.12)]) {
  const layout = checkNoOverlap(row, scale, `one row at visual scale ${scale.toFixed(2)}`);
  assert.equal(layout.labels.size, 3, "every discovered place keeps a name");
}
const rowLayout = layoutNodeMap(row);
assert.equal(
  rowLayout.labels.get("b")?.placement,
  "above",
  "the middle place's name goes above, clear of its neighbours",
);
assert.equal(rowLayout.labels.get("a")?.text, "Saltmarsh Harbor", "a name with room is not shortened");
assert.equal(rowLayout.labels.get("c")?.text, "Smugglers Cut");

// An outer place's long name is not cut short by the map's edge: the map is widened to hold it (panel p10-11).
{
  const edge = [
    { id: "w", x: 0, y: 0, label: "Western Watchtower Ruins" },
    { id: "e", x: 300, y: 0, label: "Eastern Lighthouse Steps" },
  ];
  for (const scale of [1, Math.pow(1.5, -1.12)]) {
    const layout = checkNoOverlap(edge, scale, `long outer names at visual scale ${scale.toFixed(2)}`);
    assert.equal(layout.labels.get("w")?.text, "Western Watchtower Ruins");
    assert.equal(layout.labels.get("e")?.text, "Eastern Lighthouse Steps");
  }
  assert.deepEqual(
    layoutNodeMap(edge, 1).bounds,
    layoutNodeMap(edge, Math.pow(1.5, -1.12)).bounds,
    "the bounds do not change with zoom, so places stay put",
  );
}

// A one-column map, a dense cluster, two places on one spot and long names.
checkNoOverlap(
  [0, 1, 2, 3].map((i) => ({ id: `col${i}`, x: 50, y: i * 12, label: `Level ${i} of the Long Crypt` })),
  1,
  "one column",
);
checkNoOverlap(
  [
    { id: "p", x: 5, y: 5, label: "Market Square" },
    { id: "q", x: 5, y: 5, label: "Old Well" },
    { id: "r", x: 8, y: 9, label: "The Very Long Named Tavern of the Drowned Sailor" },
    { id: "s", x: 30, y: 6, label: "城門" },
  ],
  1,
  "a cluster",
);
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
for (let round = 0; round < 25; round += 1) {
  const nodes = Array.from({ length: 3 + Math.floor(random() * 9) }, (_, i) => ({
    id: `n${i}`,
    x: Math.round(random() * 100),
    y: Math.round(random() * 100),
    label: ["Gate", "The Gull and Lantern", "Smugglers Cut", "Watchtower Ruins", "Inn"][i % 5]!,
  }));
  checkNoOverlap(nodes, 1, `random map ${round}`);
}

// The component draws that layout, with a minimum width so names stay readable on a phone, at 100% and 50%.
const map = {
  type: "node",
  name: "Harbor road",
  nodes: row.map((node) => ({
    ...node,
    label: node.label ?? "Lighthouse",
    emoji: "🏠",
    discovered: node.label !== null,
  })),
  edges: [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
    { from: "c", to: "d" },
  ],
  partyPosition: "b",
};
for (const zoom of [1, 0.5]) {
  const html: string = renderToStaticMarkup(React.createElement(GameNodeMap, { map, onNodeClick() {}, zoom }));
  for (const id of ["a", "b", "c"]) {
    const point = rowLayout.positions.get(id)!;
    assert.match(
      html,
      new RegExp(`cx="${point.x}"`, "u"),
      `zoom ${zoom}: place ${id} is drawn where the layout put it`,
    );
  }
  assert.match(
    html,
    /data-placement="above"[^>]*>The Gull and Lantern<\/text>/u,
    `zoom ${zoom}: the name is above, whole, as there is room for it there`,
  );
  assert.ok(
    html.lastIndexOf("<line") < html.indexOf("data-placement=") &&
      html.lastIndexOf("<circle") < html.indexOf("data-placement="),
    `zoom ${zoom}: names are drawn over every road and circle, never under one`,
  );
  assert.match(html, /<title>The Gull and Lantern<\/title>/u, "the whole name is still in the place's tooltip");
  assert.doesNotMatch(html, />Lighthouse<\/text>/u, "an undiscovered place keeps its name hidden");
  const minWidth = Number(/min-width:(\d+)px/u.exec(html)?.[1]);
  const viewWidth = rowLayout.bounds.maxX - rowLayout.bounds.minX;
  assert.ok(
    minWidth >= Math.floor(viewWidth * NODE_MAP_MIN_PIXELS_PER_UNIT * zoom),
    `zoom ${zoom}: the map keeps a readable width (half of it zoomed out, so the whole map fits a minimap)`,
  );
  assert.ok(minWidth <= 330 * zoom, "and still fits a 375 px phone's game pane without panning");
}
const compact: string = renderToStaticMarkup(
  React.createElement(GameNodeMap, { map, onNodeClick() {}, compactFit: true }),
);
assert.match(
  compact,
  /class="relative w-full rounded-lg overflow-x-auto overflow-y-hidden flex"/u,
  "a narrow minimap pans",
);

console.info("Game node map places and names never overlap.");
