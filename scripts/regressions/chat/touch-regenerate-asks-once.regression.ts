// Touch Regenerate and new swipes asked "Generate a new reply?" every time, while a computer never asks (QC panel 3,
// p2-13 and p5-09). It asks the first time only: picking Generate turns the question off, and Settings turns it back
// on. Reads the source; no browser test taps Regenerate on a touch screen twice.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../../../packages/client/src/components/chat/ChatArea.tsx", import.meta.url),
  "utf8",
);
const start = source.indexOf("const handleRegenerate = useCallback(");
assert.ok(start > 0);
const body = source.slice(start, start + 3000);
assert.match(
  body,
  /if \(answer !== "generate"\) return focus\.stop\(\);\s*useUIStore\.getState\(\)\.setConfirmTouchRegenerate\(false\);/u,
);
assert.doesNotMatch(body, /generateDontAskAgain/u, "one Generate button, since it asks only once");
console.log("Touch Regenerate asks only the first time.");
