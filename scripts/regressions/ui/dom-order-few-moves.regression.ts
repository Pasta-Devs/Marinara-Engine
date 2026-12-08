/**
 * Chat settings keeps its sections' DOM order the same as their CSS order (lib/dom-order-follows-css). When a few
 * more sections mounted, the sort moved nearly every section one at a time from the top, and each moved section was
 * styled again from scratch (900+ nodes on an iPad as Chat settings opened, QC panel 5). It now moves only the
 * children that are out of place, and still ends in CSS order.
 */
import assert from "node:assert/strict";

class FakeElement {
  dataset: Record<string, string> = {};
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  constructor(
    readonly name: string,
    readonly order = 0,
  ) {}
}
class FakeContainer extends FakeElement {
  moves = 0;
  insertBefore(node: FakeElement, reference: FakeElement | null) {
    this.moves += 1;
    this.children = this.children.filter((child) => child !== node);
    const at = reference ? this.children.indexOf(reference) : this.children.length;
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
    return node;
  }
}
Object.assign(globalThis, {
  HTMLElement: FakeElement,
  document: { activeElement: null },
  getComputedStyle: (element: FakeElement) => ({ order: String(element.order) }),
});

const { sortChildrenByCssOrder } = await import("../../../packages/client/src/lib/dom-order-follows-css.js");

function sort(layout: Array<[string, number]>) {
  const container = new FakeContainer("list");
  container.children = layout.map(([name, order]) => new FakeElement(name, order));
  const moved = sortChildrenByCssOrder(container as unknown as Element);
  return { moved, moves: container.moves, names: container.children.map((child) => child.name).join(" ") };
}

// Already in order: nothing moves.
assert.deepEqual(
  sort([
    ["a", 1],
    ["b", 2],
    ["c", 3],
  ]),
  { moved: false, moves: 0, names: "a b c" },
);

// Sections that mounted at the end but belong in the middle: only they move.
const late = sort([
  ["a", 1],
  ["c", 3],
  ["e", 5],
  ["g", 7],
  ["b", 2],
  ["d", 4],
  ["f", 6],
]);
assert.equal(late.names, "a b c d e f g");
assert.equal(late.moves, 3, "only the three late sections move");

// One section at the top that belongs at the end moves alone (the old sort moved every other section in front of it).
const first = sort([
  ["z", 9],
  ["a", 1],
  ["b", 2],
  ["c", 3],
  ["d", 4],
  ["e", 5],
]);
assert.equal(first.names, "a b c d e z");
assert.equal(first.moves, 1);

// Ties keep their DOM order.
assert.equal(
  sort([
    ["x", 2],
    ["a", 1],
    ["y", 2],
    ["b", 1],
  ]).names,
  "a b x y",
);

console.log("dom-order-few-moves: ok");
