// After importing a second chat, the top bar kept the first chat's tab while the new chat showed (QC panel 3, p2-12).
// The new chat opened before the refreshed chat list had it, and the sweep that drops tabs of deleted chats closed
// its brand-new tab. The sweep now leaves the chat on screen alone. Reads the source; the tab strip needs a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../../../packages/client/src/components/overhaul/OverhaulTopBar.tsx", import.meta.url),
  "utf8",
);
assert.match(
  source,
  /tab\.kind === "chat" && tab\.id !== activeChatId && !chats\.some\(\(chat\) => chat\.id === tab\.id\)\) closeTab\(tab\)/u,
  "the deleted-chat sweep keeps the tab of the chat on screen",
);
assert.match(source, /\}, \[activeChatId, chats, closeTab, tabs\]\);/u);
console.log("A chat opened before the list refreshes keeps its tab.");
