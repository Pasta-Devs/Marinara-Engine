// QC panel 4, #5: Peek on phones and tablets shows its "Settings sent" line under its header, and a long finish
// reason no longer squeezes the model name away. What Inspect sends and says is in inspect-sent-settings.
// regression-layout: source-path which Peek layout shows depends on the phone media query, which a render in node can't take, and the model's width is a stylesheet rule.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Peek on phones and tablets shows the settings line under its header, not only inside the "All parts" sheet.
const peek = readFileSync(
  new URL("../../../packages/client/src/components/chat/PeekPromptModal.tsx", import.meta.url),
  "utf8",
);
assert.match(peek, /ovMobile && paramPills\.length > 0 \? \(\s*<p className="ov-peek__params"/);
assert.match(peek, /!ovMobile && paramPills\.length > 0/);
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");
assert.match(css, /\.ov-peek__model \{\s*min-width: 6rem;/, "a long finish reason no longer squeezes the model away");
console.log("inspect-sent-settings layout regression passed");
