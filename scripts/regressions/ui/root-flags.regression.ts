// Page-wide states that used to be `:root:has(…)` / `body:has(…)` rules are now attributes on <html> (lib/root-flags.ts):
// those rules made the browser restyle the whole page on every change while Chat settings opened (panel #24).
// These checks cover the flags' bookkeeping with a stand-in document: a flag stays while anyone holds it, a chat
// modal sets its flag and marks the windows that hold it, and popped-out windows never copy the page's own flags.
import assert from "node:assert/strict";

class FakeElement {
  attributes = new Map<string, string>();
  parentElement: FakeElement | null = null;
  constructor(readonly classes: string[] = []) {}
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  toggleAttribute(name: string, force: boolean) {
    if (force) this.attributes.set(name, "");
    else this.attributes.delete(name);
  }
  closest(selector: string): FakeElement | null {
    assert.equal(selector, ".mari-window");
    for (let element: FakeElement | null = this; element; element = element.parentElement) {
      if (element.classes.includes("mari-window")) return element;
    }
    return null;
  }
}

const html = new FakeElement();
let chatModal = false;
let modalDialogs: FakeElement[] = [];
const observers: Array<() => void> = [];
const fakeDocument = {
  documentElement: html,
  querySelector: (selector: string) => {
    assert.equal(selector, '[data-chat-mode] [role="dialog"][aria-modal="true"]');
    return chatModal ? modalDialogs[0] : null;
  },
  querySelectorAll: (selector: string) => {
    assert.equal(selector, '[role="dialog"][aria-modal="true"]');
    return modalDialogs;
  },
};
Object.assign(globalThis, {
  document: fakeDocument,
  MutationObserver: class {
    constructor(callback: () => void) {
      observers.push(callback);
    }
    observe() {}
    disconnect() {}
  },
});

const { holdRootFlag, rootFlagHeld, installChatModalFlag, MAIN_DOCUMENT_ROOT_FLAGS, HOLDS_MODAL_ATTRIBUTE } =
  await import("../../../packages/client/src/lib/root-flags.js");

// Two holders (the loading pane and the drawer that replaces it): the flag stays until both let go.
const releaseLoading = holdRootFlag("data-ov-cs-docked");
const releaseDrawer = holdRootFlag("data-ov-cs-docked");
assert.ok(html.hasAttribute("data-ov-cs-docked"), "the docked pane sets its flag");
releaseLoading();
releaseLoading();
assert.ok(html.hasAttribute("data-ov-cs-docked"), "a holder letting go twice does not drop another holder's flag");
assert.ok(rootFlagHeld("data-ov-cs-docked"));
releaseDrawer();
assert.ok(!html.hasAttribute("data-ov-cs-docked"), "the flag goes when the last holder lets go");
assert.ok(!rootFlagHeld("data-ov-cs-docked"));

// A modal dialog in a chat: the flag shows, and every window around the dialog (not the others) is marked.
const outerWindow = new FakeElement(["mari-window"]);
const innerWindow = new FakeElement(["mari-window"]);
innerWindow.parentElement = outerWindow;
const otherWindow = new FakeElement(["mari-window"]);
const dialog = new FakeElement();
dialog.parentElement = innerWindow;
const stop = installChatModalFlag(fakeDocument as unknown as Document);
assert.ok(!html.hasAttribute("data-mari-chat-modal-open"), "no modal, no flag");
chatModal = true;
modalDialogs = [dialog];
observers.at(-1)!();
assert.ok(html.hasAttribute("data-mari-chat-modal-open"), "a modal in a chat sets the flag");
assert.ok(innerWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE) && outerWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE));
assert.ok(!otherWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE), "a window without the dialog stays unmarked (it hides)");

// A window that is itself a modal sheet does not count as holding one: only dialogs inside it do.
const sheetWindow = new FakeElement(["mari-window"]);
modalDialogs = [dialog, sheetWindow];
observers.at(-1)!();
assert.ok(!sheetWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE), "a modal window is not marked by itself");

chatModal = false;
modalDialogs = [];
observers.at(-1)!();
assert.ok(!html.hasAttribute("data-mari-chat-modal-open"), "closing the modal clears the flag");
assert.ok(!innerWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE) && !outerWindow.hasAttribute(HOLDS_MODAL_ATTRIBUTE));
stop();

for (const flag of [
  "data-mari-chat-modal-open",
  "data-mari-sheet-open",
  "data-ov-cs-docked",
  "data-ov-topbar-reveal",
]) {
  assert.ok(MAIN_DOCUMENT_ROOT_FLAGS.has(flag), `${flag} stays out of popped-out windows`);
}

console.log("Root flags follow their holders, chat modals and popped-out windows.");
