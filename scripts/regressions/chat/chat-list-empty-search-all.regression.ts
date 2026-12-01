// The chat list's search matches names only; with no match its empty state offered only "New Roleplay" (QC panel 3,
// p5-08). It now offers "Search all chats for …", which opens the message search with the same words. Reads the source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../../../packages/client/src/components/layout/ChatSidebar.tsx", import.meta.url),
  "utf8",
);
const empty = source.slice(source.indexOf("{displayChats.length === 0 && !isLoading && !chatsError && ("));
assert.match(
  empty.slice(0, 3000),
  /searchQuery\.trim\(\) \? \([\s\S]{0,200}onClick=\{\(\) => openGlobalSearch\(searchQuery\.trim\(\)\)\}[\s\S]{0,400}chatInsights\.search\.openFor/u,
);
console.log("A search with no matching chat offers to search inside every chat.");
