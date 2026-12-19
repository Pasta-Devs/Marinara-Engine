// Professor Mari's transcript scrolling: it lands on the newest message and keeps pinning while late turns measure
// and her window opens, stops following once the reader scrolls away, and lets go once the transcript settles.
import assert from "node:assert/strict";
import {
  followTranscriptGrowth,
  isProfessorMariTranscriptNearBottom,
  landProfessorMariTranscript,
  scrollProfessorMariTranscriptToBottom,
  transcriptScrollAction,
} from "../../../packages/client/src/lib/professor-mari-transcript-scroll.js";

const professorMariTranscript = { clientHeight: 240, scrollHeight: 720, scrollTop: 0 };
scrollProfessorMariTranscriptToBottom(professorMariTranscript);
assert.equal(
  professorMariTranscript.scrollTop,
  professorMariTranscript.scrollHeight,
  "Professor Mari transcript scrolling must align a mounted pane with its newest message",
);
assert.equal(isProfessorMariTranscriptNearBottom(professorMariTranscript), true);
// #9115: opening her console left the transcript mid-history. The turns below the fold measure frames
// after the first pin, and the landing must keep pinning through that, not stop at the first settle.
{
  const frame = {
    clientHeight: 600,
    scrollHeight: 4000,
    scrollTop: 0,
    addEventListener() {},
    removeEventListener() {},
    contains: () => false,
  };
  const pending: Array<() => void> = [];
  const run = landProfessorMariTranscript(
    frame as unknown as HTMLElement,
    (callback) => pending.push(callback),
    () => {},
  );
  const tick = () => pending.shift()?.();
  tick();
  assert.equal(frame.scrollTop, 4000, "the first frame pins to the newest line");
  // Her window is still animating its height open: the content is unchanged, the viewport is not. The loop
  // must not read that as settled (#9115), so a frame budget of 6 is given to prove it keeps the frames.
  frame.clientHeight = 900;
  // A growing viewport lets the browser clamp the position down to the new bottom; that is not the reader.
  frame.scrollTop = frame.scrollHeight - frame.clientHeight;
  tick();
  assert.equal(pending.length, 1, "a viewport that is still growing does not end the landing");
  frame.scrollHeight = 5200; // a turn below the fold took its real height
  tick();
  assert.equal(frame.scrollTop, 5200, "a later measure pins again, rather than leaving the view mid-history");
  frame.scrollTop = 3000; // the reader scrolled up to read
  tick();
  frame.scrollHeight = 5600;
  tick();
  assert.equal(frame.scrollTop, 3000, "a reader who scrolled away is never pulled back");
  run();
  assert.equal(pending.length, 0, "the landing stops when the node or chat goes");
  // Once the geometry holds still for a few frames the loop lets go, so it cannot pin the reader forever.
  const held = {
    clientHeight: 600,
    scrollHeight: 4000,
    scrollTop: 0,
    addEventListener() {},
    removeEventListener() {},
    contains: () => false,
  };
  const frames: Array<() => void> = [];
  landProfessorMariTranscript(
    held as unknown as HTMLElement,
    (callback) => frames.push(callback),
    () => {},
    undefined,
    120,
    3,
  );
  for (let frame = 0; frame < 6; frame += 1) frames.shift()?.();
  assert.equal(frames.length, 0, "a settled transcript stops the landing");
}
// #9991: a disclosure the reader opens in her newest reply while she is still landing grows the transcript without
// moving it. The click shows it was the reader, so the landing stops and the panel stays where they opened it; a click
// on her reply text is not a disclosure and the landing goes on.
{
  let click = (_event: { target: unknown }) => {};
  let removed = false;
  const summary = {};
  const opening = {
    clientHeight: 600,
    scrollHeight: 4000,
    scrollTop: 0,
    addEventListener: (type: string, listener: typeof click) => {
      if (type === "click") click = listener;
    },
    removeEventListener: () => {
      removed = true;
    },
    contains: (element: unknown) => element === summary,
  };
  const pending: Array<() => void> = [];
  landProfessorMariTranscript(
    opening as unknown as HTMLElement,
    (callback) => pending.push(callback),
    () => {},
  );
  pending.shift()?.();
  assert.equal(opening.scrollTop, 4000, "the first frame pins to the newest line");
  click({ target: { closest: () => null } });
  opening.scrollHeight = 4100; // a turn below the fold took its real height
  pending.shift()?.();
  assert.equal(opening.scrollTop, 4100, "a click on her reply text does not stop the landing");
  click({ target: { closest: (selector: string) => (selector.includes("summary") ? summary : null) } });
  opening.scrollHeight = 4253; // the opened panel adds its height below where the reader opened it
  pending.shift()?.();
  assert.equal(opening.scrollTop, 4100, "a disclosure opened mid-landing is not scrolled away");
  assert.equal(pending.length, 0, "the reader's disclosure ends the landing");
  assert.equal(removed, true, "the landing lets go of its click listener when it ends");
}
professorMariTranscript.scrollTop = 200;
assert.equal(
  isProfessorMariTranscriptNearBottom(professorMariTranscript),
  false,
  "Professor Mari streaming must stop following output after the reader scrolls away from the bottom",
);
// #9821: after she landed, a picture in one of her replies loads and grows the transcript by its whole height at
// once. A following reader at the bottom stays on the newest line; one who scrolled away stays where they are, even
// before their scroll event clears "following"; a disclosure the reader opens stays where they opened it, also when the
// next picture loads after it; a click on
// her reply text just before a picture loads does not stop the follow; neither does the pin's own scroll event when
// it arrives after the next picture grew; a pin from just before a send does not make it follow her reply; and a pin
// the transcript has scrolled off no longer counts.
{
  let grow = () => {};
  let growPanel = () => {};
  const panel = { offsetHeight: 32, open: false };
  let click = (_event: { target: unknown }) => {};
  let frames: Array<() => void> = [];
  let following = true;
  const nextFrame = () => {
    const due = frames;
    frames = [];
    for (const frame of due) frame();
  };
  const realResizeObserver = globalThis.ResizeObserver;
  const realRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.ResizeObserver = class {
    callback: (entries: { target: unknown }[]) => void;
    constructor(callback: (entries: { target: unknown }[]) => void) {
      this.callback = callback;
    }
    observe(target: unknown) {
      const resized = () => this.callback([{ target }]);
      if (target === panel) growPanel = resized;
      else grow = resized;
    }
    unobserve(target: unknown) {
      if (target === panel) growPanel = () => {};
    }
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  globalThis.requestAnimationFrame = ((frame: () => void) => frames.push(frame)) as typeof requestAnimationFrame;
  try {
    let scrolled = () => {}; // the transcript's scroll event
    const scrollEvents = {
      addEventListener: (type: string, listener: () => void) => type === "scroll" && (scrolled = listener),
      removeEventListener() {},
    };
    const scroller = { clientHeight: 600, scrollHeight: 4000, scrollTop: 3400, ...scrollEvents };
    const summary = { parentElement: panel, matches: () => panel.open };
    const openSummary = () => {
      panel.open = false;
      panel.offsetHeight = 32;
      click({ target: { closest: () => summary } });
      panel.open = true;
    };
    const stack = {
      addEventListener: (type: string, listener: typeof click) => type === "click" && (click = listener),
      removeEventListener() {},
      contains: (node: unknown) => node === summary,
    };
    const { stop } = followTranscriptGrowth(
      scroller as unknown as HTMLElement,
      stack as unknown as HTMLElement,
      () => following,
    );
    scroller.scrollHeight = 4512; // a 512px picture took its height
    grow();
    assert.equal(scroller.scrollTop, 4512, "a picture that loads after the landing keeps the newest line in view");
    scroller.scrollTop = 2000; // the reader scrolled up to read; their scroll event has not arrived yet
    scroller.scrollHeight = 5024;
    grow();
    assert.equal(scroller.scrollTop, 2000, "a reader who scrolled away is not pulled down by a picture");
    scroller.scrollTop = 4424; // back at the bottom
    openSummary();
    nextFrame();
    panel.offsetHeight += 400;
    scroller.scrollHeight = 5424;
    grow();
    assert.equal(scroller.scrollTop, 4424, "a disclosure the reader opens stays where they opened it");
    nextFrame();
    scroller.scrollTop = 4824; // back at the bottom; another picture loads
    scroller.scrollHeight = 5936;
    grow();
    assert.equal(scroller.scrollTop, 5936, "after the reader's click, a picture keeps the newest line in view again");
    scroller.scrollTop = 5336; // at the bottom; they click her reply text just before another picture loads
    click({ target: { closest: () => null } });
    scroller.scrollHeight = 6448;
    grow();
    assert.equal(scroller.scrollTop, 6448, "a click on her reply text does not stop a picture keeping the newest line");
    nextFrame();
    scroller.scrollHeight = 6960; // the next picture grew before that pin's scroll event arrived
    scrolled();
    following = false; // the scroll handler found the reader 512px above the new bottom
    grow();
    assert.equal(scroller.scrollTop, 6960, "the pin's own scroll event does not stop the next picture's follow");
    scroller.scrollTop = 6300; // the reader scrolled up a little; their scroll event cleared "following"
    scrolled();
    scroller.scrollHeight = 7472;
    grow();
    assert.equal(scroller.scrollTop, 6300, "a reader who moved after the pin is not pulled down");
    stop();
    // An empty chat: everything fits, so the pin on Enter (her welcome gives way to the question) leaves the
    // transcript at the top. The send right after it stops following and places her question under the header, which
    // is the top already, so it does not move; her reply must not pull it down.
    const short = {
      clientHeight: 600,
      scrollHeight: 400,
      top: 0,
      get scrollTop() {
        return Math.min(this.top, Math.max(0, this.scrollHeight - this.clientHeight));
      },
      set scrollTop(value: number) {
        this.top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight));
      },
      ...scrollEvents,
    };
    following = true;
    const reports: boolean[] = [];
    const shortFollow = followTranscriptGrowth(
      short as unknown as HTMLElement,
      stack as unknown as HTMLElement,
      () => following,
      (newerBelow) => reports.push(newerBelow),
    );
    grow(); // Enter: the question replaces her welcome, and the follow pins it where it is
    assert.equal(short.scrollTop, 0);
    following = false; // the send, before the next frame
    shortFollow.unpin();
    short.scrollHeight = 616; // the turn reserves the transcript's height
    grow();
    short.scrollHeight = 1400; // her reply grows past the reserve
    grow();
    assert.equal(short.scrollTop, 0, "the first question in an empty chat stays under the header as her reply grows");
    short.scrollTop = 800; // the reader scrolled to the bottom, so they follow again
    scrolled();
    following = true;
    short.scrollHeight = 1912; // a picture
    grow();
    assert.equal(short.scrollTop, 1312);
    scrolled(); // that pin's own scroll event
    short.scrollTop = 900; // the reader scrolled up to read, and stopped following
    scrolled();
    following = false;
    short.scrollHeight = 2600; // her next lines grew below
    grow();
    short.scrollTop = 1312; // they scrolled down again, to where the old pin left them, still 688px above the bottom
    scrolled();
    reports.length = 0;
    short.scrollHeight = 3000;
    grow();
    assert.deepEqual(reports, [true], "a reader back where an old pin left them still gets the jump arrow");
    assert.equal(short.scrollTop, 1312);
    shortFollow.stop();
    // A reader at the bottom opens a disclosure in her newest reply and does not scroll. The growth fires no scroll
    // event, so the pin from before their click still matches the position, and it must not make the next picture
    // scroll the disclosure away.
    const opened = {
      clientHeight: 600,
      scrollHeight: 4000,
      top: 3400,
      get scrollTop() {
        return Math.min(this.top, this.scrollHeight - this.clientHeight);
      },
      set scrollTop(value: number) {
        this.top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight));
      },
      ...scrollEvents,
    };
    following = true;
    const openedFollow = followTranscriptGrowth(
      opened as unknown as HTMLElement,
      stack as unknown as HTMLElement,
      () => following,
    );
    opened.scrollHeight = 4512; // a picture: the follow pins the newest line
    grow();
    assert.equal(opened.scrollTop, 3912);
    openSummary();
    nextFrame();
    panel.offsetHeight += 400;
    opened.scrollHeight = 4912;
    grow();
    nextFrame();
    opened.scrollHeight = 5424; // another picture loads
    grow();
    assert.equal(opened.scrollTop, 3912, "a disclosure opened at the pin is not scrolled away by the next picture");
    // #11118: the browser opens <details> first. React's onToggle can mount the reasoning body several frames later.
    opened.scrollHeight = 1328;
    opened.scrollTop = 728;
    grow();
    openSummary();
    nextFrame();
    nextFrame();
    opened.scrollHeight += 200;
    grow();
    assert.equal(opened.scrollTop, 928, "a picture outside the waiting panel still follows");
    nextFrame();
    panel.offsetHeight += 153;
    opened.scrollHeight += 153;
    grow();
    assert.equal(opened.scrollTop, 928, "a delayed reasoning panel stays where it opened");
    // The turn's reserved height can absorb the whole panel. Only the picture that loads later grows the stack.
    opened.scrollTop = opened.scrollHeight - opened.clientHeight;
    openSummary();
    panel.offsetHeight += 153;
    growPanel();
    opened.scrollHeight += 200;
    grow();
    assert.equal(
      opened.scrollTop,
      opened.scrollHeight - opened.clientHeight,
      "a later picture still pins the newest line",
    );
    openedFollow.stop();
  } finally {
    globalThis.ResizeObserver = realResizeObserver;
    globalThis.requestAnimationFrame = realRequestAnimationFrame;
  }
}
// #9842: a picture above the view and one below it load in the same frame. The browser's scroll anchoring moves the
// position down by the first, so the scroll event finds a following reader the second picture's height above the new
// bottom, before the follow pins them.
assert.equal(
  transcriptScrollAction({ event: "user-scroll", nearBottom: false, following: true, movedDown: true }).following,
  true,
  "scroll anchoring that moves a following reader down does not stop the follow",
);
assert.equal(
  transcriptScrollAction({ event: "user-scroll", nearBottom: false, following: false, movedDown: true }).following,
  false,
  "a reader who scrolled away and moves down short of the bottom still does not follow",
);
// #9842: older turns above the view take their real height after a pin, and the browser's scroll anchoring moves the
// position up with them, to a whole pixel, to keep the view still. Her error card lands below her newest line in the
// same frame. The reader has not moved: her newest turn is where the pin left it in the view, so the follow keeps the
// bottom in view, whether the anchoring's scroll event comes before the growth or after it, and when a turn above
// moves without anchoring the position is still the pin's. A reader who scrolls is still left alone.
{
  let grow = () => {};
  let scrolled = () => {};
  let following = true;
  const realResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) {
      grow = callback;
    }
    observe() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  try {
    const scroller = {
      clientHeight: 745,
      scrollHeight: 3513,
      top: 2768,
      get scrollTop() {
        return Math.min(this.top, this.scrollHeight - this.clientHeight);
      },
      set scrollTop(value: number) {
        this.top = Math.max(0, Math.min(value, this.scrollHeight - this.clientHeight));
      },
      getBoundingClientRect: () => ({ top: 120 }),
      addEventListener: (type: string, listener: () => void) => type === "scroll" && (scrolled = listener),
      removeEventListener() {},
    };
    const newest = { offsetTop: 3000, getBoundingClientRect: () => ({ top: 120 + newest.offsetTop - scroller.top }) };
    const stack = { lastElementChild: newest, addEventListener() {}, removeEventListener() {}, contains: () => false };
    const { stop } = followTranscriptGrowth(
      scroller as unknown as HTMLElement,
      stack as unknown as HTMLElement,
      () => following,
    );
    grow(); // the pin at the bottom
    const shrinkAboveAndGrowBelow = (shrinkAbove: number, anchoring: number, growBelow: number) => {
      newest.offsetTop -= shrinkAbove;
      scroller.scrollHeight += growBelow - Math.round(shrinkAbove);
      scroller.top -= anchoring;
    };
    shrinkAboveAndGrowBelow(147.6, 148, 94);
    grow();
    assert.equal(scroller.scrollTop, 2714, "anchoring under a growth does not leave her newest line below the fold");
    scrolled();
    shrinkAboveAndGrowBelow(63, 63, 94);
    scrolled(); // the scroll handler finds the reader 94px above the new bottom and clears "following"
    following = false;
    grow();
    assert.equal(scroller.scrollTop, 2745, "anchoring whose scroll event comes first does not stop the follow");
    scrolled();
    shrinkAboveAndGrowBelow(42, 0, 94); // no anchoring this time: the position stays where the pin left it
    scrolled();
    grow();
    assert.equal(scroller.scrollTop, 2797, "a turn above that moves without anchoring does not stop the follow");
    scrolled();
    scroller.top -= 300; // the reader scrolled up to read
    scrolled();
    scroller.scrollHeight += 512;
    grow();
    assert.equal(scroller.scrollTop, 2497, "a reader who scrolled away is not pulled down");
    stop();
  } finally {
    globalThis.ResizeObserver = realResizeObserver;
  }
}

// QC panel 3 #5 (p1-09, p3-20a, p6-18): "Jump to the latest message" showed with her whole reply on screen. A send
// reserves the view's height under the question, so the scroll height counted empty room as "below". The arrow now
// asks whether her newest line is out of view, and the follow reports both ways, so a raised arrow goes away.
{
  const { isNewestContentBelowFold } =
    await import("../../../packages/client/src/lib/professor-mari-transcript-scroll.js");
  const box = (top: number, bottom: number) => ({ top, bottom, height: bottom - top });
  const line = (top: number, bottom: number) => ({ getBoundingClientRect: () => box(top, bottom), children: [] });
  const reply = line(120, 300); // her reply ends well inside the view
  const turn = {
    style: { minHeight: "560px" }, // the room a send reserved
    getBoundingClientRect: () => box(16, 640),
    children: [line(16, 100), reply],
    previousElementSibling: null,
  };
  const stack = { lastElementChild: turn } as unknown as HTMLElement;
  const scroller = {
    clientHeight: 600,
    scrollHeight: 680, // the reserved room makes it scroll a little
    scrollTop: 0,
    getBoundingClientRect: () => box(0, 600),
  } as unknown as HTMLElement;
  assert.equal(isNewestContentBelowFold(scroller, stack), false, "a reply on screen above reserved room has no arrow");
  reply.getBoundingClientRect = () => box(120, 900); // her reply grew past the fold
  assert.equal(isNewestContentBelowFold(scroller, stack), true, "a reply that runs past the fold gets the arrow");
  const still = { clientHeight: 600, scrollHeight: 600, scrollTop: 0 } as unknown as HTMLElement;
  assert.equal(isNewestContentBelowFold(still, stack), false, "nothing scrolls, so nothing is below");
}
