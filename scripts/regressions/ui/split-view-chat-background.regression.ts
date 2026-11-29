/**
 * Split view must not save one side's chat state into the other side's chat.
 *
 * Opening a chat with no background on the second side wiped the main chat's background: the second side's
 * `chatBackground` (null) reached the main window as a shared setting, and the main window's ChatArea saved it to
 * its own chat (`PATCH /chats/<main>/metadata {"background":null}`). The main side's background went the other way
 * too, into the second side's chat. The background on screen is the open chat's, so it is a place (each window
 * keeps its own), and it is not synced to other devices either.
 *
 * Per-chat drafts had the same shape of problem: each window wrote its whole draft map, dropping the drafts the
 * other window saved since it loaded.
 */
import assert from "node:assert/strict";

function memoryStorage(stored: Map<string, string>) {
  return {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, String(value)),
    removeItem: (key: string) => void stored.delete(key),
    clear: () => stored.clear(),
    key: (index: number) => [...stored.keys()][index] ?? null,
    get length() {
      return stored.size;
    },
  };
}
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryStorage(stored) });
Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: memoryStorage(new Map()) });

const { SPLIT_PLACE_FIELDS, savedSettingsOver } = await import("../../../packages/client/src/lib/split-view-env.js");
const { useUIStore, pickSyncedSettings } = await import("../../../packages/client/src/stores/ui.store.js");
const { omitLocalOnlySettings } = await import("../../../packages/client/src/hooks/use-settings-sync.js");
const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");

const UI_KEY = "marinara-engine-ui";
const place = SPLIT_PLACE_FIELDS[UI_KEY]!;
assert.ok(place.test("chatBackground"), "the background on screen is each side's own");
for (const setting of [
  "chatBackgroundBlur",
  "chatBackgroundOverlays",
  "defaultRoleplayBackground",
  "recentChatBackgrounds",
])
  assert.ok(!place.test(setting), `${setting} is a setting, shared by both sides`);

// The second side opens a chat with no background: the main window's saved background stays as it was.
const main = JSON.stringify({
  state: { chatBackground: "/api/backgrounds/file/lake.jpg", chatBackgroundBlur: 0 },
  version: 1,
});
const side = JSON.stringify({ state: { chatBackground: null, chatBackgroundBlur: 0 }, version: 1 });
assert.equal(savedSettingsOver(UI_KEY, main, side), null, "nothing the main window takes has changed");
// A real setting changed on the second side still reaches the main window, with the main side's background.
const sideBlur = JSON.stringify({ state: { chatBackground: null, chatBackgroundBlur: 6 }, version: 1 });
const shared = JSON.parse(savedSettingsOver(UI_KEY, main, sideBlur) ?? "null");
assert.equal(shared?.state.chatBackground, "/api/backgrounds/file/lake.jpg");
assert.equal(shared?.state.chatBackgroundBlur, 6);

// Other devices: the background is neither sent nor taken.
assert.ok(!("chatBackground" in pickSyncedSettings(useUIStore.getState())), "the open chat's background is not sent");
assert.ok(
  !("chatBackground" in omitLocalOnlySettings({ chatBackground: "/api/backgrounds/file/lake.jpg" })),
  "an older settings blob's background is not taken",
);

// Drafts: another window saved chat A's draft after this one loaded; typing in chat B here keeps it.
stored.set("marinara-input-drafts", JSON.stringify([["chat-a", "typed on the other side"]]));
useChatStore.getState().setInputDraft("chat-b", "typed here");
assert.deepEqual(
  new Map(JSON.parse(stored.get("marinara-input-drafts") ?? "[]")),
  new Map([
    ["chat-a", "typed on the other side"],
    ["chat-b", "typed here"],
  ]),
);
useChatStore.getState().clearInputDraft("chat-b");
assert.deepEqual(JSON.parse(stored.get("marinara-input-drafts") ?? "[]"), [["chat-a", "typed on the other side"]]);

console.log("split-view chat background regression passed");
