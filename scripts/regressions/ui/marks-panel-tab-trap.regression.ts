import assert from "node:assert/strict";

// QC panel 8 V-51 (p7-01): the bookmark / pin / note panel that replaces a message's More menu is a small form. Tab
// used to close it and the arrow keys skipped the Private note box, so a keyboard user could not write a note. In
// dialog mode Tab cycles through every field and stays inside; Shift+Tab goes the other way.

class FakeField {
  tabIndex = 0;
  constructor(
    readonly name: string,
    private disabled = false,
  ) {}
  matches(selector: string) {
    return selector === ":disabled" && this.disabled;
  }
  closest() {
    return null;
  }
  getClientRects() {
    return [{}];
  }
  focus() {
    (globalThis as { document: { activeElement: unknown } }).document.activeElement = this;
  }
}

const back = new FakeField("back");
const bookmark = new FakeField("bookmark switch");
const pin = new FakeField("pin switch");
const note = new FakeField("note textarea");
const narrator = new FakeField("narrator switch", true);
const save = new FakeField("save");
const fields = [back, bookmark, pin, note, narrator, save];
const root = { querySelectorAll: () => fields };

Object.assign(globalThis, { document: { activeElement: null, addEventListener() {} } });
const { cycleTabFocus, tabbableIn } = await import("../../../packages/client/src/hooks/use-menu-keyboard.js");
const active = () => (globalThis as unknown as { document: { activeElement: FakeField } }).document.activeElement;

assert.deepEqual(
  tabbableIn(root as unknown as HTMLElement).map((field) => (field as unknown as FakeField).name),
  ["back", "bookmark switch", "pin switch", "note textarea", "save"],
  "a disabled switch is skipped; the note box is in the Tab order",
);

pin.focus();
cycleTabFocus(root as unknown as HTMLElement, false);
assert.equal(active(), note, "Tab from the last switch reaches the Private note box");
cycleTabFocus(root as unknown as HTMLElement, false);
assert.equal(active(), save);
cycleTabFocus(root as unknown as HTMLElement, false);
assert.equal(active(), back, "Tab from Save wraps to the first field and stays inside");
cycleTabFocus(root as unknown as HTMLElement, true);
assert.equal(active(), save, "Shift+Tab from the first field wraps to the last");

console.log("marks panel tab trap ok");
