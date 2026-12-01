// "This chat's settings live here" popped over the first exchange right after Send (QC panel 3, p8-08), and after
// Chat settings had already been used (p3-20c). It now waits until you have been idle with the message box not in
// use, and having opened Chat settings answers it for good. Reads the source; the browser tour checks are timing-bound.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../../../packages/client/src/components/modals/ChatWindowWelcomeModal.tsx", import.meta.url),
  "utf8",
);
assert.match(source, /const TIP_IDLE_MS = \d[\d_]{3,}/u, "an idle gap before the tip");
assert.match(source, /if \(Date\.now\(\) - lastActivity < TIP_IDLE_MS\) return;/u);
assert.match(source, /document\.activeElement\?\.matches\("textarea, input/u, "never while typing");
assert.match(
  source,
  /state\.open\[CHAT_SETTINGS_WINDOW_ID\] === true[\s\S]{0,200}if \(chatSettingsOpen && settingsSyncReady && !dismissed\) dismiss\(\);/u,
  "opening Chat settings dismisses the tip",
);
console.log("The Chat settings tip waits for a quiet moment and is answered by using Chat settings.");
