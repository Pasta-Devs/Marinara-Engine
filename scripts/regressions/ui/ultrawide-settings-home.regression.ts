/**
 * Ultrawide approach B (owner, Dec 2): Settings and Home get a panel only when the MAIN AREA is wide (120rem and up),
 * so 1440, 1920 and 2048 windows and each side of a split view stay as they were. The Live preview is only on the
 * Settings tabs that change how chats look, and Home's Continue panel picks up the last Conversation or Roleplay chat.
 */
import assert from "node:assert/strict";
import { mainAreaLevel } from "../../../packages/client/src/components/overhaul/ultrawide/main-area-level.js";
import {
  latestChatOfMode,
  pickContinueChats,
  SETTINGS_PREVIEW_TABS,
  settingsPreviewMode,
} from "../../../packages/client/src/components/overhaul/ultrawide/settings-home-layout.js";

// Main area = window minus the 380px sidebar. 1440, 1920 and 2048 windows: nothing changes.
assert.equal(mainAreaLevel(1440 - 380), "base");
assert.equal(mainAreaLevel(1920 - 380), "base");
assert.equal(mainAreaLevel(2048 - 380), "base");
assert.equal(mainAreaLevel(1919), "base");
// 2560 window: wide. 3440 window: ultra.
assert.equal(mainAreaLevel(2560 - 380), "wide");
assert.equal(mainAreaLevel(1920), "wide");
assert.equal(mainAreaLevel(3440 - 380), "ultra");
assert.equal(mainAreaLevel(2720), "ultra");
// A 3440 window split in half: each side is below wide, so the panels hide.
assert.equal(mainAreaLevel((3440 - 380 - 6) / 2), "base");
// Larger text makes a rem bigger: the same pixels are fewer rem.
assert.equal(mainAreaLevel(2180, 20), "base");

// The preview is on the tabs that change how chats look; the others only get the columns.
assert.deepEqual([...SETTINGS_PREVIEW_TABS].sort(), ["appearance", "chatting", "conversation", "roleplay"]);
for (const tab of ["general", "shortcuts", "game", "media", "data", "advanced"] as const)
  assert.equal(SETTINGS_PREVIEW_TABS.has(tab), false, tab);

// Which kind of chat the preview draws first.
assert.equal(settingsPreviewMode("conversation", "roleplay"), "conversation");
assert.equal(settingsPreviewMode("roleplay", "conversation"), "roleplay");
assert.equal(settingsPreviewMode("appearance", "conversation"), "conversation");
assert.equal(settingsPreviewMode("appearance", "game"), "roleplay");
assert.equal(settingsPreviewMode("chatting", null), "roleplay");

const recent = [
  { chat: { id: "g", mode: "game" as const } },
  { chat: { id: "c", mode: "conversation" as const } },
  { chat: { id: "r1", mode: "roleplay" as const } },
  { chat: { id: "r2", mode: "roleplay" as const } },
];
assert.equal(latestChatOfMode(recent, "roleplay")?.chat.id, "r1");
assert.equal(latestChatOfMode([], "roleplay"), null);

// Continue skips a Game (it is played on its own page) and lists the rest as waiting.
const picked = pickContinueChats(recent);
assert.equal(picked.current?.chat.id, "c");
assert.deepEqual(
  picked.waiting.map((entry) => entry.chat.id),
  ["g", "r1", "r2"],
);
assert.equal(pickContinueChats(recent, 2).waiting.length, 2);
assert.deepEqual(pickContinueChats(undefined), { current: null, waiting: [] });
// A feed of another shape (an older server, a damaged cache) shows no recent chats instead of crashing Home.
assert.deepEqual(pickContinueChats({} as never), { current: null, waiting: [] });
assert.equal(latestChatOfMode({ items: [] } as never, "roleplay"), null);

console.log("ultrawide settings and home regression passed");
