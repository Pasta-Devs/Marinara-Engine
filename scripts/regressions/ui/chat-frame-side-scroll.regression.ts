import assert from "node:assert/strict";
import { keepSideScrollAtZero } from "../../../packages/client/src/lib/keep-side-scroll.js";

// QC panel 8 V-56 (p1-14): the chat frame (overflow hidden) was left scrolled 30 px sideways, cutting off the chat's
// left edge until a reload. Its onScroll handler puts it back.
const frame = { scrollLeft: 30, scrollTop: 12 };
keepSideScrollAtZero({ currentTarget: frame, target: frame });
assert.equal(frame.scrollLeft, 0, "a sideways scroll of the frame is undone");
assert.equal(frame.scrollTop, 12, "an up/down scroll is left alone");

// A scroll inside a child (the message list) bubbles in React; it is not the frame's own and stays.
const child = { scrollLeft: 40 };
const outer = { scrollLeft: 0 };
keepSideScrollAtZero({ currentTarget: outer, target: child });
assert.equal(child.scrollLeft, 40);

console.log("chat frame side scroll ok");
