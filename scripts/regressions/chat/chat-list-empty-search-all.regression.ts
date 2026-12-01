// The chat list's search matches names only; with no match its empty state offered only "New Roleplay" (QC panel 3,
// p5-08). It now offers "Search all chats for …", which opens the message search with the same words.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const { searchAllChatsOffer, openGlobalSearch, GLOBAL_SEARCH_MODAL } =
  await import("../../../packages/client/src/lib/chat-insights.js");
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");

assert.equal(searchAllChatsOffer("  dragon egg "), "dragon egg", "a search with no matching chat offers its words");
assert.equal(searchAllChatsOffer("   "), null, "an empty list with nothing typed offers no search");

const offer = searchAllChatsOffer("dragon egg")!;
openGlobalSearch(offer);
const ui = useUIStore.getState() as unknown as { modal: { type: string; props?: { initialQuery?: string } } | null };
assert.equal(ui.modal?.type, GLOBAL_SEARCH_MODAL, "it opens the message search");
assert.equal(ui.modal?.props?.initialQuery, "dragon egg", "...with the same words");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.match(en["chatInsights.search.openFor"] ?? "", /\{\{query\}\}/u, "the button names the words");

console.warn = realWarn;
console.log("A search with no matching chat offers to search inside every chat.");
