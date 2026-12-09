import assert from "node:assert/strict";

// QC panel 6 p7-10: the phone Chats / Library page makes everything behind it inert, but the top bar above it (whose
// Library and Home buttons close the page) stays live. inertOutside keeps the elements it is told to keep, along with
// the path to them, and its undo restores only what it changed.

class FakeElement {
  inert = false;
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  constructor(readonly name: string) {}
  append(...kids: FakeElement[]) {
    for (const kid of kids) {
      kid.parentElement = this;
      this.children.push(kid);
    }
    return this;
  }
  contains(other: FakeElement | null): boolean {
    for (let node = other; node; node = node.parentElement) if (node === this) return true;
    return false;
  }
  matches() {
    return false;
  }
  querySelector() {
    return null;
  }
}
// The welcome tour carries data-top-layer (QC panel 7, p6-01 / p10-01).
class FakeTopLayer extends FakeElement {
  matches(selector: string) {
    return selector.includes("[data-top-layer]");
  }
}
class FakeScript extends FakeElement {}
class FakeStyle extends FakeElement {}
const body = new FakeElement("body");
Object.assign(globalThis, {
  HTMLElement: FakeElement,
  HTMLScriptElement: FakeScript,
  HTMLStyleElement: FakeStyle,
  document: { body },
});

const { inertOutside } = await import("../../../packages/client/src/lib/inert-outside.js");

const topBar = new FakeElement("top bar");
const homeWidgets = new FakeElement("home widgets");
const main = new FakeElement("main").append(topBar, homeWidgets);
const sidebar = new FakeElement("sidebar");
const app = new FakeElement("app").append(main, sidebar);
const page = new FakeElement("library page");
body.append(app, page);

const undo = inertOutside(page as unknown as HTMLElement, [topBar as unknown as Element]);
assert.equal(topBar.inert, false, "the top bar stays live");
assert.equal(main.inert, false, "the path to the top bar is not inert");
assert.equal(app.inert, false, "the path to the top bar is not inert");
assert.equal(homeWidgets.inert, true, "the page behind is inert");
assert.equal(sidebar.inert, true, "the sidebar behind is inert");
assert.equal(page.inert, false, "the page itself stays live");
undo();
assert.equal(homeWidgets.inert, false);
assert.equal(sidebar.inert, false);

// Without a kept element the whole app behind it goes inert, as before (All tabs, phone sheets).
const undoAll = inertOutside(page as unknown as HTMLElement);
assert.equal(app.inert, true);
undoAll();
assert.equal(app.inert, false);

// A sheet the tour opens on a phone must not make the tour inert, or its Next and Skip stop taking taps.
const tour = new FakeTopLayer("tour");
body.append(tour);
const undoSheet = inertOutside(page as unknown as HTMLElement);
assert.equal(tour.inert, false, "the tour above the sheet stays live");
assert.equal(app.inert, true);
undoSheet();

console.log("inert outside keep: ok");
