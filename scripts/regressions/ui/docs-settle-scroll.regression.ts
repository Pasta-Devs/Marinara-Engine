import assert from "node:assert/strict";

// Docs: a guide card or #heading link keeps its place while the guide settles (QC panel 8, V-02 / V-62), scrolling
// only the reader, and lets go as soon as the person scrolls or presses a key.

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
const fakeWindow = {
  addEventListener: (name: string, fn: Listener) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)!.add(fn);
  },
  removeEventListener: (name: string, fn: Listener) => listeners.get(name)?.delete(fn),
};
const fire = (name: string) => [...(listeners.get(name) ?? [])].forEach((fn) => fn());

const observers: { cb: () => void; disconnected: boolean }[] = [];
class FakeResizeObserver {
  entry: { cb: () => void; disconnected: boolean };
  constructor(cb: () => void) {
    this.entry = { cb, disconnected: false };
    observers.push(this.entry);
  }
  observe() {}
  disconnect() {
    this.entry.disconnected = true;
  }
}
Object.assign(globalThis, { window: fakeWindow, ResizeObserver: FakeResizeObserver });

const { keepPlaceWhileSettling, scrollTargetToTop } = await import("../../../packages/client/src/lib/settle-scroll.js");

// Places at once, again on each size change, and stops on a key press.
{
  let placed = 0;
  let stopped = 0;
  keepPlaceWhileSettling({} as HTMLElement, () => placed++, { ms: 10_000, onStop: () => stopped++ });
  assert.equal(placed, 1, "placed at once");
  const observer = observers.at(-1)!;
  observer.cb();
  observer.cb();
  assert.equal(placed, 3, "placed again each time the guide changes size");
  fire("keydown");
  assert.equal(stopped, 1, "a key press lets go");
  assert.ok(observer.disconnected, "stops watching the guide");
  observer.cb();
  assert.equal(placed, 3, "no more placing after letting go");
  assert.equal(listeners.get("keydown")?.size ?? 0, 0, "its listeners are removed");
}

// Lets go by itself after the settle time, and a scroll wheel stops it too.
{
  let stopped = false;
  keepPlaceWhileSettling({} as HTMLElement, () => undefined, { ms: 5, onStop: () => (stopped = true) });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.ok(stopped, "lets go after the settle time");
  let wheelStopped = false;
  keepPlaceWhileSettling({} as HTMLElement, () => undefined, { ms: 10_000, onStop: () => (wheelStopped = true) });
  fire("wheel");
  assert.ok(wheelStopped, "a wheel scroll lets go");
}

// Scrolls only the reader, to the target's top less the offset.
{
  const calls: number[] = [];
  const scroller = {
    scrollTop: 100,
    getBoundingClientRect: () => ({ top: 50 }),
    scrollTo: ({ top }: { top: number }) => calls.push(top),
  } as unknown as HTMLElement;
  const target = { getBoundingClientRect: () => ({ top: 850 }) } as unknown as HTMLElement;
  scrollTargetToTop(scroller, target, 56);
  assert.deepEqual(calls, [100 + 800 - 56], "the heading sits just under the reader's top edge");
  const above = { getBoundingClientRect: () => ({ top: -500 }) } as unknown as HTMLElement;
  scrollTargetToTop(scroller, above);
  assert.equal(calls.at(-1), 0, "never scrolls above the top");
}

console.log("docs settle scroll regression passed");
