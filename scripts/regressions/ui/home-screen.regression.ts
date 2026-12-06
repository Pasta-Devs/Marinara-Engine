// The Home screen: the Your Guide icon takes its label's colour, and Recent Chats shows three cards on a phone and
// four on a narrow desktop, and each chat mode keeps its accent colour. Reads component source until a test can drive
// these.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME_CHAT_MODE_ACCENTS } from "../../../packages/client/src/lib/home-chat-mode-style.js";
import { fitHomeTabs } from "../../../packages/client/src/lib/home-tab-overflow.js";
import { selectIsHomeSurfaceVisible } from "../../../packages/client/src/stores/ui.store.js";

const tabs = [
  { id: "a", width: 100 },
  { id: "b", width: 110 },
  { id: "c", width: 80 },
];
assert.deepEqual(fitHomeTabs(tabs, 400, 10, "home", []), ["a", "b", "c"], "All apps show when they fit");
assert.deepEqual(fitHomeTabs(tabs, 215, 10, "home", []), ["a", "c"], "Overflow removes only what does not fit");
assert.deepEqual(fitHomeTabs(tabs, 215, 10, "c", ["b"]), ["a", "c"], "Hidden apps do not consume room");
assert.deepEqual(
  fitHomeTabs(tabs, 400, 10, "home", ["b"]),
  ["a", "c"],
  "Unpinning hides an app even when there is room",
);
assert.deepEqual(fitHomeTabs(tabs, 10, 10, "c", ["c"]), ["c"], "An unpinned active app stays visible until left");
assert.deepEqual(fitHomeTabs([], 0, 0, "home", ["uninstalled"]), [], "Stale pins do not add uninstalled apps");

const homeBrowserHubSource = readFileSync(
  new URL("../../../packages/client/src/components/chat/HomeBrowserHub.tsx", import.meta.url),
  "utf8",
);
assert.match(
  homeBrowserHubSource,
  /<MessageCircle size="0\.8rem" className="mari-rgb-static-icon text-current" \/>/u,
  "The Your Guide action icon must inherit the same color as its label",
);
const recentChatsSource = readFileSync(
  new URL("../../../packages/client/src/components/chat/RecentChats.tsx", import.meta.url),
  "utf8",
);
assert.match(recentChatsSource, /data-narrow-desktop-limit="4"/u);
assert.match(recentChatsSource, /md:auto-rows-fr md:grid-rows-none/u);
assert.match(recentChatsSource, /index === 3 && "hidden md:block"/u);
assert.match(recentChatsSource, /index >= 4 && "hidden"/u);

// Shared Home visibility helper keeps compact TopBar host and app menu popover in lockstep.
{
  const base = {
    sidebarOpen: false,
    sidebarHiddenForFight: false,
    rightPanelOpen: false,
    characterDetailId: null,
    lorebookDetailId: null,
    presetDetailId: null,
    profileDetailId: null,
    connectionDetailId: null,
    agentDetailId: null,
    toolDetailId: null,
    personaDetailId: null,
    regexDetailId: null,
    botBrowserOpen: false,
    gameAssetsBrowserOpen: false,
    characterLibraryOpen: false,
    agentCatalogOpen: false,
    noodleOpen: false,
    spatialMapDetailChatId: null,
  };
  assert.equal(selectIsHomeSurfaceVisible(base, null, true), true, "Home is visible with no overlays or chat");
  assert.equal(
    selectIsHomeSurfaceVisible({ ...base, sidebarOpen: true }, null, true),
    false,
    "Opening mobile Chats sidebar hides Home controls",
  );
  assert.equal(
    selectIsHomeSurfaceVisible({ ...base, sidebarOpen: true }, null, false),
    true,
    "Desktop sidebar keeps Home controls visible",
  );
  assert.equal(
    selectIsHomeSurfaceVisible({ ...base, rightPanelOpen: true }, null, true),
    false,
    "Opening a mobile right panel hides Home controls",
  );
  assert.equal(selectIsHomeSurfaceVisible(base, "chat-1", false), false, "Active chat hides Home controls");
  assert.equal(selectIsHomeSurfaceVisible({ ...base, noodleOpen: true }, null, false), false);
  assert.equal(selectIsHomeSurfaceVisible({ ...base, spatialMapDetailChatId: "chat-1" }, null, false), false);
  assert.equal(
    selectIsHomeSurfaceVisible({ ...base, characterDetailId: "char-1" }, null, false),
    false,
    "Detail editor hides Home controls",
  );
}

// Each chat mode keeps its accent colour on Home.
{
  assert.deepEqual(HOME_CHAT_MODE_ACCENTS, {
    conversation: "oklch(0.79 0.16 205)",
    roleplay: "oklch(0.76 0.19 52)",
    game: "var(--marinara-mode-game-accent)",
  });
}
