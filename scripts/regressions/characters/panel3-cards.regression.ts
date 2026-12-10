// QC panel 3 (Dec 1), cards: sprites reach a chat in one confirmed step, Chat settings search offers to add the agent
// a setting belongs to, exports say what they leave out, a favourite is a library mark, new folders ask for a name
// and show they are empty, and the Lorebook header counts unsaved entry text. Driven through the helpers the
// editors use.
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
const events = new EventTarget();
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: Object.assign(events, {
    setTimeout,
    clearTimeout,
    localStorage: globalThis.localStorage,
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  }),
});

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;

// p3-01: "Show in this chat" opens the chat and asks for its own Add Expression Engine setup once the chat is on
// screen; nothing is saved to the chat until it is confirmed there.
{
  const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
  const { hasPendingChatAgentSetup, takePendingChatAgentSetupIds } =
    await import("../../../packages/client/src/lib/chat-resource-drag.js");
  const { showSpritesInChat, chatShowsCharacterSprites, EXPRESSION_AGENT_ID } =
    await import("../../../packages/client/src/components/characters/sprites-in-chats.js");
  useChatStore.getState().setActiveChatId("elsewhere");
  showSpritesInChat("tavern");
  assert.equal(useChatStore.getState().activeChatId, "tavern", "the chat opens");
  assert.equal(hasPendingChatAgentSetup("tavern"), true, "its Add Expression Engine setup is waiting");
  assert.deepEqual(takePendingChatAgentSetupIds("tavern"), [EXPRESSION_AGENT_ID]);
  const metadata = { enableAgents: true, activeAgentIds: ["expression"], spriteCharacterIds: ["wren"] };
  assert.equal(chatShowsCharacterSprites(metadata, "wren"), true);
  assert.equal(chatShowsCharacterSprites({ ...metadata, spriteCharacterIds: [] }, "wren"), false);
  assert.equal(chatShowsCharacterSprites({ ...metadata, enableAgents: false }, "wren"), false);
}

// p3-01: a setting of an agent the chat has not added says so and offers Add (or Get) instead of a dead end.
{
  const { missingChatAgent } = await import("../../../packages/client/src/features/chat-settings/missing-agent.js");
  const installed = [{ id: "expression", name: "Expression Engine" }];
  const catalog = { packages: [{ manifest: { id: "dj", name: "Music DJ" } }] };
  assert.deepEqual(missingChatAgent("agents", "expression", [], installed, catalog), {
    id: "expression",
    name: "Expression Engine",
    installed: true,
  });
  assert.deepEqual(missingChatAgent("agents", "dj", [], installed, catalog), {
    id: "dj",
    name: "Music DJ",
    installed: false,
  });
  assert.equal(missingChatAgent("agents", "expression", ["expression"], installed, catalog), null, "already added");
  assert.equal(missingChatAgent("generation", "expression", [], installed, catalog), null, "not an agent setting");
  for (const key of ["addAgent", "getAgent", "agentNotAdded", "agentNotInstalled"]) {
    assert.ok(en[`chat.settings.find.${key}`], key);
  }
}

// p3-02 / p3-03 / p3-04: the export window offers a world lorebook its own download instead of Embed into card, and
// the favourite is saved at once outside the version history.
{
  const { unembeddedExportLorebooks, lorebookExportPath, characterFavoriteUpdate } =
    await import("../../../packages/client/src/components/characters/character-export-lorebooks.js");
  const lorebooks = [
    { id: "own", category: "character", characterIds: ["wren"] },
    { id: "embedded", category: "character", characterIds: ["wren"] },
    { id: "world", category: "world", characterIds: ["wren"] },
    { id: "other", category: "world", characterIds: ["sam"] },
  ];
  const { embeddable, linkOnly } = unembeddedExportLorebooks(lorebooks, "wren", "embedded");
  assert.equal(embeddable, 1, "only a character lorebook is offered Embed into card");
  assert.deepEqual(
    linkOnly.map((lorebook) => lorebook.id),
    ["world"],
    "a world lorebook gets its own Export",
  );
  assert.equal(lorebookExportPath("world"), "/lorebooks/world/export?format=compatible");
  assert.ok(en["ui.characters.charactereditor.exportUnsavedNotice"], "the export window warns about unsaved edits");
  assert.doesNotMatch(
    en["ui.characters.charactereditor.nativeKeepsMarinaraMetadataSpritesGalleryImagesAndAttached"]!,
    /attached lorebooks/u,
  );
  assert.deepEqual(characterFavoriteUpdate("wren", true), {
    id: "wren",
    data: { extensions: { fav: true } },
    skipVersionSnapshot: true,
  });
}

// p3-17 / p5-07: an open empty folder says so, and a folder row can be renamed.
assert.ok(en["ui.layout.folderrow.empty"]);
assert.ok(en["ui.layout.folderrow.rename"]);

// p3-16: the Lorebook header counts unsaved entry text.
{
  const { lorebookTokenTotal } =
    await import("../../../packages/client/src/components/lorebooks/lorebook-token-total.js");
  const entries = [
    { id: "a", content: "short" },
    { id: "b", content: "short" },
  ];
  const saved = lorebookTokenTotal(entries, new Map());
  const drafted = lorebookTokenTotal(
    entries,
    new Map([["a", { content: "a much longer unsaved draft of this entry" }]]),
  );
  assert.ok(drafted > saved, "an unsaved draft changes the header's total");
}

console.warn = realWarn;
console.log("panel3-cards: ok");
