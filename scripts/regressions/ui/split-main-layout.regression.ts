/**
 * Owner decision #8: each side of a split view picks its layout from its own width. A narrow main side shows its
 * page in a frame of its own (the tablet or phone layout, like the second side), and switching never takes away a
 * page that has unsaved edits, a reply streaming or Chat settings open: it waits until they are saved, done or
 * closed. The window's page stays up until the frame has loaded.
 */
import assert from "node:assert/strict";
import { nextSplitMainFramed, SPLIT_PANE_PHONE_WIDTH } from "../../../packages/client/src/lib/split-view-env.js";

const base = { framed: false, narrow: false, busyHere: false, frameBusy: false, ready: false };

// A wide main side stays in the window; a narrow one goes to its frame.
assert.equal(nextSplitMainFramed(base), false);
assert.equal(nextSplitMainFramed({ ...base, narrow: true }), true);
// Unsaved edits (or a reply, or Chat settings) in the window's page: it waits.
assert.equal(nextSplitMainFramed({ ...base, narrow: true, busyHere: true }), false);
// In the frame and still narrow: it stays, whatever the window says once the frame has loaded.
assert.equal(nextSplitMainFramed({ ...base, framed: true, narrow: true, ready: true }), true);
assert.equal(nextSplitMainFramed({ ...base, framed: true, narrow: true, ready: true, busyHere: true }), true);
// Something started in the window's page while the frame was still loading: the window's page stays.
assert.equal(nextSplitMainFramed({ ...base, framed: true, narrow: true, busyHere: true }), false);
// Wider again: back to the window, unless the frame's page has something unsaved or running.
assert.equal(nextSplitMainFramed({ ...base, framed: true, ready: true }), false);
assert.equal(nextSplitMainFramed({ ...base, framed: true, ready: true, frameBusy: true }), true);

// The same width as the second side's switch.
assert.equal(SPLIT_PANE_PHONE_WIDTH, 900);
console.log("split main layout regression passed");
