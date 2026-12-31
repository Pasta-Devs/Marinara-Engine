import assert from "node:assert/strict";
import {
  phoneToastTop,
  PHONE_TOAST_TOP_VARIABLE,
  toastBottom,
  toastPlacement,
  watchPhoneToastTop,
} from "../../../packages/client/src/lib/phone-toast-top.js";

// Execute the real placement and watcher with layout/observer stubs. Header changes must move a
// lingering toast before the next paint, without a polling delay or idle work after dismissal.
class ElementStub {
  children: ElementStub[] = [];
  parentElement: ElementStub | null = null;
  constructor(public selector?: string) {}
  matches(selector: string): boolean {
    return this.selector !== undefined && selector.split(",").includes(this.selector);
  }
  querySelector(selector: string): ElementStub | null {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const descendant = child.querySelector(selector);
      if (descendant) return descendant;
    }
    return null;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
}
let measurements = 0;
function header(
  top: number,
  bottom: number,
  left = 0,
  right = 390,
  visibility = "visible",
  selector = ".mari-window__header",
) {
  const rect = { top, bottom, left, right, width: right - left, height: bottom - top };
  return Object.assign(new ElementStub(selector), {
    rect,
    visibility,
    getBoundingClientRect() {
      measurements += 1;
      return rect;
    },
  });
}

type Header = ReturnType<typeof header>;
const topBar = header(0, 48, 0, 390, "visible", '[data-component="TopBar"]');
const windowHeader = header(100, 150);
const bubbleRow = header(56, 96);
let rows: Header[] = [windowHeader, bubbleRow];
const tacticalToolbar = header(48, 144, 0, 390, "visible", "[data-chat-window-top-obstacle]");
let topObstacles: Header[] = [];
let hasTopBar = true;
let showing = false;
const body = new ElementStub();
const toast = new ElementStub();
const styles = new Map<string, string>();
const host = {
  querySelector: () => (showing ? toast : null),
  contains: (node: unknown) => node === host || node === toast,
  style: {
    getPropertyValue: (name: string) => styles.get(name) ?? "",
    setProperty: (name: string, value: string) => styles.set(name, value),
    removeProperty: (name: string) => styles.delete(name),
  },
};
const resizeListeners = new Set<() => void>();
const mutations: MutationStub[] = [];
class MutationStub {
  target: unknown;
  options?: MutationObserverInit;
  constructor(private callback: MutationCallback) {
    mutations.push(this);
  }
  observe(target: unknown, options: MutationObserverInit) {
    this.target = target;
    this.options = options;
  }
  disconnect() {
    this.target = undefined;
  }
  notify(target: unknown, change: Partial<MutationRecord> = { type: "childList" }) {
    assert.ok(this.target, "only an active observer receives layout changes");
    this.callback(
      [{ addedNodes: [], removedNodes: [], ...change, target } as unknown as MutationRecord],
      this as unknown as MutationObserver,
    );
  }
}
const resizes: ResizeStub[] = [];
class ResizeStub {
  observed = new Set<unknown>();
  constructor(private callback: ResizeObserverCallback) {
    resizes.push(this);
  }
  observe(element: unknown) {
    this.observed.add(element);
  }
  unobserve(element: unknown) {
    this.observed.delete(element);
  }
  disconnect() {
    this.observed.clear();
  }
  notify(element?: unknown) {
    if (element !== undefined) assert.ok(this.observed.has(element), "only an observed element can notify a resize");
    this.callback([], this as unknown as ResizeObserver);
  }
}

// Class and style changes on headers are measured once per frame, before it paints. Headers that come or
// go, and changes inside a custom panel, are measured in the mutation delivery itself.
let pendingFrames = new Map<number, () => void>();
let nextFrame = 1;
const flushFrames = () => {
  const frames = pendingFrames;
  pendingFrames = new Map();
  for (const callback of frames.values()) callback();
};

Object.defineProperties(globalThis, {
  document: {
    configurable: true,
    value: {
      body,
      querySelector: () => (hasTopBar ? topBar : null),
      querySelectorAll: (selector: string) => [
        ...(selector.includes("TopBar") && hasTopBar ? [topBar] : []),
        ...rows.filter((row) => row.matches(selector)),
        ...(selector.includes("[data-chat-window-top-obstacle]") ? topObstacles : []),
      ],
    },
  },
  window: {
    configurable: true,
    value: {
      innerWidth: 390,
      innerHeight: 844,
      requestAnimationFrame: (callback: () => void) => {
        const id = nextFrame++;
        pendingFrames.set(id, callback);
        return id;
      },
      cancelAnimationFrame: (id: number) => {
        pendingFrames.delete(id);
      },
      addEventListener: (name: string, listener: () => void) => {
        assert.equal(name, "resize");
        resizeListeners.add(listener);
      },
      removeEventListener: (name: string, listener: () => void) => {
        assert.equal(name, "resize");
        resizeListeners.delete(listener);
      },
    },
  },
  getComputedStyle: { configurable: true, value: (element: Header) => ({ visibility: element.visibility }) },
  Element: { configurable: true, value: ElementStub },
  MutationObserver: { configurable: true, value: MutationStub },
  ResizeObserver: { configurable: true, value: ResizeStub },
});

assert.equal(phoneToastTop(), 158, "headers stack in screen order, independent of DOM order");
rows.push(
  header(140, 400, 0, 390, "hidden"),
  header(140, 400, 0, 390, "collapse"),
  header(140, 400, -100, -10),
  header(140, 400, 400, 500),
  header(-100, -20),
  header(860, 900),
  header(140, 140),
  header(140, 400, 0, 0),
);
assert.equal(phoneToastTop(), 158, "hidden and offscreen headers cannot push a toast offscreen");
rows = [windowHeader, bubbleRow, header(300, 340)];
assert.equal(phoneToastTop(), 158, "a bubble moved away from the top does not extend the header stack");
rows = [header(100, 400, 0, 390, "visible", "[data-phone-toast-below]")];
assert.equal(phoneToastTop(), 408, "a toast stays under the phone app's YouTube player, however far down it starts");
rows = [header(100, 800, 0, 390, "visible", "[data-phone-toast-below]")];
assert.equal(phoneToastTop(), 56, "a toast that does not fit under the player keeps its usual place");
rows = [];
topObstacles = [tacticalToolbar];
assert.equal(phoneToastTop(), 152, "a measured tactical toolbar extends the top header stack");
tacticalToolbar.rect.bottom = 184;
tacticalToolbar.rect.height = 136;
assert.equal(phoneToastTop(), 192, "wrapped toolbar rows keep top toasts below their controls");
topObstacles = [];
assert.equal(phoneToastTop(), 56, "an empty shell clears the top bar");
hasTopBar = false;
assert.equal(phoneToastTop(), 8, "missing shell elements are safe during a view transition");
hasTopBar = true;
// A computer's top-centre toast: only header rows under its column count, so a side panel's header beside it does not
// push it down, and a page head under it does.
rows = [header(48, 300, 0, 300)];
assert.equal(phoneToastTop({ left: 530, right: 910 }), 56, "a side panel's header beside the toast is skipped");
assert.equal(phoneToastTop(), 308, "without a column every row counts (phones)");
rows = [header(60, 120, 300, 1440, "visible", ".ov-gallery__head")];
assert.equal(phoneToastTop({ left: 530, right: 910 }), 128, "a page head under the toast's column keeps it below");
rows = [windowHeader, bubbleRow];

const cleanup = watchPhoneToastTop(host as unknown as HTMLElement);
const hostObserver = mutations.find((observer) => observer.target === host)!;
const layoutObserver = mutations.find((observer) => observer !== hostObserver)!;
/** One mutation delivery, then the frame it schedules (the measure runs before that frame paints). */
const notifyLayout = (...args: Parameters<typeof layoutObserver.notify>) => {
  layoutObserver.notify(...args);
  flushFrames();
};
const resizeObserver = resizes[0]!;
assert.ok(hostObserver);
assert.equal(layoutObserver.target, undefined, "the app is not observed while no toast exists");
assert.equal(resizeObserver.observed.size, 0);
assert.equal(resizeListeners.size, 0);

showing = true;
hostObserver.notify(host);
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "158px", "a new toast clears current headers immediately");
assert.equal(layoutObserver.target, body);
assert.ok(layoutObserver.options?.subtree && layoutObserver.options.childList);
assert.ok(layoutObserver.options?.attributeFilter?.includes("data-chat-covered"));
assert.equal(resizeListeners.size, 1);
assert.ok(resizeObserver.observed.has(topBar));

const editor = header(56, 210);
const editorContainer = new ElementStub();
editorContainer.children.push(editor);
rows.push(editor);
layoutObserver.notify(body, { type: "childList", addedNodes: [editorContainer] as unknown as NodeList });
assert.equal(
  styles.get(PHONE_TOAST_TOP_VARIABLE),
  "218px",
  "opening an editor moves a lingering toast in the delivery",
);
flushFrames();
assert.ok(resizeObserver.observed.has(editor), "new headers are observed for later size changes");

const beforeBatchedMutations = measurements;
editor.rect.bottom = 214;
layoutObserver.notify(editor, { type: "attributes", attributeName: "style" });
layoutObserver.notify(editor, { type: "attributes", attributeName: "class" });
assert.equal(measurements, beforeBatchedMutations, "header mutations are not measured inside the delivery");
flushFrames();
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "222px", "the next frame measures the header before it paints");
const measuresPerFrame = measurements - beforeBatchedMutations;
const beforeSingleMutation = measurements;
notifyLayout(editor, { type: "attributes", attributeName: "style" });
assert.equal(measurements - beforeSingleMutation, measuresPerFrame, "several mutations in one frame share one measure");
editor.rect.bottom = 210;
notifyLayout(editor, { type: "attributes", attributeName: "style" });

const message = new ElementStub();
message.children.push(new ElementStub());
const beforeUnrelatedMutations = measurements;
notifyLayout(body, { type: "childList", addedNodes: [message] as unknown as NodeList });
notifyLayout(body, { type: "childList", removedNodes: [message] as unknown as NodeList });
notifyLayout(message, { type: "attributes", attributeName: "class" });
notifyLayout(message, { type: "attributes", attributeName: "style" });
assert.equal(measurements, beforeUnrelatedMutations, "unrelated body mutations do not measure header geometry");

editor.rect.bottom = 220;
notifyLayout(editor, { type: "attributes", attributeName: "style" });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "228px", "moving an existing header updates in the same delivery");

editor.rect.bottom = 240;
editor.rect.height = 184;
resizeObserver.notify();
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "248px", "font and header size changes keep controls clear");
editor.visibility = "hidden";
notifyLayout(editorContainer, { type: "attributes", attributeName: "data-chat-covered" });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "158px", "a covered chat header stops reserving space");

editor.visibility = "visible";
notifyLayout(editorContainer, { type: "attributes", attributeName: "hidden" });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "248px", "revealing a header ancestor updates immediately");
editor.selector = undefined;
notifyLayout(editor, { type: "attributes", attributeName: "class" });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "158px", "losing a header selector releases its space immediately");
assert.equal(resizeObserver.observed.has(editor), false, "a former header releases its resize observer");

const beforeToastMutation = measurements;
notifyLayout(toast, { type: "attributes", attributeName: "style" });
assert.equal(measurements, beforeToastMutation, "toast animation does not repeatedly measure the app");
rows = [];
notifyLayout(body, {
  type: "childList",
  removedNodes: [windowHeader, bubbleRow, editorContainer] as unknown as NodeList,
});
assert.deepEqual([...resizeObserver.observed], [topBar], "removed headers release their observers");
topBar.rect.bottom = 60;
for (const listener of resizeListeners) listener();
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "68px", "viewport changes remeasure the shell");

const inventoryHeader = header(50.421875, 99.421875, 13.75, 379.25, "visible", "[data-phone-toast-header]");
const inventory = new ElementStub();
inventory.children.push(inventoryHeader);
inventoryHeader.parentElement = inventory;
rows.push(inventoryHeader);
notifyLayout(body, { type: "childList", addedNodes: [inventory] as unknown as NodeList });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "107px", "a late Inventory header clears a lingering toast");
assert.ok(resizeObserver.observed.has(inventoryHeader), "the custom Inventory header is observed");
assert.ok(resizeObserver.observed.has(inventory), "the centered panel is observed when its body can move the header");
inventoryHeader.rect.top = 170;
inventoryHeader.rect.bottom = 219;
resizeObserver.notify(inventory);
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "68px", "a short centered panel leaves its header below the stack");
inventoryHeader.rect.top = 50.421875;
inventoryHeader.rect.bottom = 99.421875;
const actions = new ElementStub();
inventory.children.push(actions);
const beforeBodyGrowth = measurements;
layoutObserver.notify(inventory, { type: "childList", addedNodes: [actions] as unknown as NodeList });
assert.ok(measurements > beforeBodyGrowth, "a custom panel's body growth is measured in the delivery");
assert.equal(inventoryHeader.rect.height, 49, "the header moves without changing its own size");
assert.equal(
  styles.get(PHONE_TOAST_TOP_VARIABLE),
  "107px",
  "a growing centered panel moves a settled toast in the same mutation delivery",
);
const actionLabel = new ElementStub();
actions.children.push(actionLabel);
inventoryHeader.rect.top = 56;
inventoryHeader.rect.bottom = 105;
layoutObserver.notify(actions, { type: "childList", addedNodes: [actionLabel] as unknown as NodeList });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "113px", "nested action-bar additions update in the delivery");
inventoryHeader.rect.top = 60;
inventoryHeader.rect.bottom = 109;
layoutObserver.notify(actionLabel, { type: "attributes", attributeName: "class" });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "117px", "nested action-bar layout changes update in the delivery");
flushFrames();
const beforeUnrelatedPanelMutations = measurements;
notifyLayout(body, { type: "childList", addedNodes: [message] as unknown as NodeList });
notifyLayout(message, { type: "attributes", attributeName: "style" });
assert.equal(measurements, beforeUnrelatedPanelMutations, "a custom panel does not make unrelated messages relevant");
inventoryHeader.rect.top = 70;
inventoryHeader.rect.bottom = 119;
resizeObserver.notify(inventory);
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "127px", "panel-only resizes still move the unchanged-size header");
inventoryHeader.rect.top = 50.421875;
inventoryHeader.rect.bottom = 120;
inventoryHeader.rect.height = inventoryHeader.rect.bottom - inventoryHeader.rect.top;
resizeObserver.notify();
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "128px", "resizing a custom header keeps Close clear");
rows = [];
notifyLayout(body, { type: "childList", removedNodes: [inventory] as unknown as NodeList });
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "68px", "closing Inventory releases its reserved space");
assert.equal(resizeObserver.observed.has(inventoryHeader), false, "closing Inventory releases its observer");
assert.equal(resizeObserver.observed.has(inventory), false, "closing Inventory releases its panel observer");

showing = false;
hostObserver.notify(host);
assert.equal(layoutObserver.target, undefined);
assert.equal(resizeObserver.observed.size, 0);
assert.equal(resizeListeners.size, 0);
assert.equal(styles.has(PHONE_TOAST_TOP_VARIABLE), false, "dismissal leaves no offset or active layout work");

showing = true;
hostObserver.notify(host);
assert.equal(styles.get(PHONE_TOAST_TOP_VARIABLE), "68px", "a later toast restarts observation");
cleanup();
assert.equal(hostObserver.target, undefined);
assert.equal(layoutObserver.target, undefined);
assert.equal(resizeObserver.observed.size, 0);
assert.equal(resizeListeners.size, 0);
assert.equal(styles.has(PHONE_TOAST_TOP_VARIABLE), false, "unmount removes the offset and every observer");

// Computers and tablets: a bottom-right toast clears the composer only when the composer is under the toast's column
// (QC panel Dec 1, #25). With the side panel open the corner is over the panel, and the toast keeps to the bottom.
const desktopWindow = globalThis.window as unknown as { innerWidth: number; innerHeight: number };
desktopWindow.innerWidth = 1440;
desktopWindow.innerHeight = 900;
let bottomObstacles: Header[] = [];
(globalThis.document as unknown as { querySelectorAll: (selector: string) => Header[] }).querySelectorAll = (
  selector: string,
) => (selector.includes('[data-mari-part="composer"]') ? bottomObstacles : []);
const composer = header(780, 890, 300, 1400, "visible", '[data-mari-part="composer"]');
bottomObstacles = [composer];
assert.equal(toastBottom(1044, 1424), 128, "a toast over the chat sits above its composer");
composer.rect.left = 20;
composer.rect.right = 1040;
assert.equal(
  toastBottom(1044, 1424),
  8,
  "a composer beside the corner (side panel open) leaves the toast at the bottom",
);
bottomObstacles = [header(700, 890, 300, 1400, "hidden", '[data-mari-part="composer"]')];
assert.equal(toastBottom(1044, 1424), 8, "a hidden composer does not lift the toast");

// A failed reply's Retry line just above the composer is cleared too (QC panel 6, p4-16); one higher up is not.
bottomObstacles = [composer, header(740, 770, 300, 1400, "visible", ".mari-send-failed")];
composer.rect.left = 300;
composer.rect.right = 1400;
assert.equal(toastBottom(1044, 1424), 168, "a toast clears a failed reply's Retry above the composer");
bottomObstacles = [composer, header(200, 230, 300, 1400, "visible", ".mari-send-failed")];
assert.equal(toastBottom(1044, 1424), 128, "a Retry line in the upper half doesn't pull the toast up");

// Notification position applies on every layout, bottom by default: the bottom-right corner on a computer or tablet and
// the bottom edge on a phone. Top is top-centre, below the header rows. The open omnibar keeps a phone's toasts at
// the top and a computer's in the corner.
assert.deepEqual(toastPlacement({ isMobileShell: false, omnibarOpen: false, toastPosition: "top" }), {
  position: "top-center",
  atTop: true,
  corner: false,
  swipe: "top",
});
assert.equal(
  toastPlacement({ isMobileShell: false, omnibarOpen: false, toastPosition: undefined }).position,
  "bottom-right",
  "a computer defaults to the bottom-right corner (QC panel 5, L6)",
);
assert.equal(
  toastPlacement({ isMobileShell: true, omnibarOpen: false, toastPosition: undefined }).position,
  "bottom-center",
  "a phone defaults to the bottom edge, above the composer",
);
assert.deepEqual(toastPlacement({ isMobileShell: false, omnibarOpen: false, toastPosition: "bottom" }), {
  position: "bottom-right",
  atTop: false,
  corner: true,
  swipe: "bottom",
});
assert.equal(toastPlacement({ isMobileShell: true, omnibarOpen: false, toastPosition: "top" }).position, "top-center");
assert.deepEqual(toastPlacement({ isMobileShell: true, omnibarOpen: false, toastPosition: "bottom" }), {
  position: "bottom-center",
  atTop: false,
  corner: false,
  swipe: "bottom",
});
assert.equal(
  toastPlacement({ isMobileShell: true, omnibarOpen: true, toastPosition: "bottom" }).position,
  "top-center",
);
assert.equal(
  toastPlacement({ isMobileShell: false, omnibarOpen: true, toastPosition: "top" }).position,
  "bottom-right",
);
