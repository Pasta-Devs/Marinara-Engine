// Sprite generator sessions live at the app root (SpriteGeneratorHost), so a run survives leaving its page. Deleting
// the character or persona ends its sessions, so no hidden run goes on for an owner that is gone; and each open
// generator and prompt review labels itself with its own id, as several can be in the page at once.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = require("react") as typeof import("react");
const { createElement, Fragment } = React;
// The client's components are compiled here with the classic JSX runtime.
(globalThis as { React?: unknown }).React = React;
const { renderToStaticMarkup } = require("react-dom/server") as typeof import("react-dom/server");

class FakeNode {
  children: FakeNode[] = [];
  parent: FakeNode | null = null;
  hidden = false;
  setAttribute() {}
  appendChild(child: FakeNode) {
    child.remove();
    child.parent = this;
    this.children.push(child);
    return child;
  }
  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }
}
// Loaded before the page's document is faked, as the toast library adds its styles to a real one.
const { openSpriteGenerator, closeSpriteGeneratorsFor } =
  await import("../../../packages/client/src/components/ui/SpriteGeneratorHost.tsx");
const { ImagePromptReviewModal } =
  await import("../../../packages/client/src/components/ui/ImagePromptReviewModal.tsx");
const body = new FakeNode();
const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { body, createElement: () => new FakeNode() },
});

try {
  const props = { entityId: "x" } as Parameters<typeof openSpriteGenerator>[1];
  openSpriteGenerator("character:gone", props);
  openSpriteGenerator("avatar-faces:gone", props);
  openSpriteGenerator("character:kept", props);
  openSpriteGenerator("persona:other-gone", props);
  const parking = body.children[0]!;
  assert.equal(parking.children.length, 4, "each session has its container, parked");

  closeSpriteGeneratorsFor("gone");
  await Promise.resolve();
  assert.equal(parking.children.length, 2, "the deleted character's generator and face maker end");
  closeSpriteGeneratorsFor("other-gone");
  closeSpriteGeneratorsFor("");
  await Promise.resolve();
  assert.equal(parking.children.length, 1, "a deleted persona's too; a blank id ends nothing");

  // Reopening after a delete starts a fresh session rather than finding the old one.
  openSpriteGenerator("character:gone", props);
  assert.equal(parking.children.length, 2);

  const review = () =>
    createElement(ImagePromptReviewModal, {
      open: true,
      inline: true,
      items: [],
      onCancel: () => {},
      onConfirm: () => {},
    });
  const html = renderToStaticMarkup(createElement(Fragment, null, review(), review()));
  const ids = [...html.matchAll(/<h3 id="([^"]+)"/gu)].map((match) => match[1]);
  const labels = [...html.matchAll(/aria-labelledby="([^"]+)"/gu)].map((match) => match[1]);
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1], "two reviews in the page have their own title ids");
  assert.deepEqual(labels, ids, "each is labelled by its own title");
} finally {
  if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
  else Reflect.deleteProperty(globalThis, "document");
}
console.log("sprite generator sessions regression passed");
