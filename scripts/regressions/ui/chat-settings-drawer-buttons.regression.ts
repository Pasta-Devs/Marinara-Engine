// Chat settings' buttons match (panel 4, owner call): in the Agent activity section, Clear Trackers and the other
// actions are the drawer's standard button (the same one Settings uses), while the Tracker Panel and the tracker window
// keep the same actions as menu rows.
import assert from "node:assert/strict";

const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};

const { hudActionClass, hudActionsFooterClass } =
  await import("../../../packages/client/src/components/chat/hud-action-style.js");
const { SETTINGS_BUTTON_CLASS } =
  await import("../../../packages/client/src/components/panels/settings/SettingControls.js");

const ROW = "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem]";
const words = (value: string) => value.split(/\s+/u).filter(Boolean);

// In Chat settings: exactly the drawer's standard button, in one wrapping line.
assert.deepEqual(words(hudActionClass(ROW, { actionButtons: true })), words(SETTINGS_BUTTON_CLASS));
assert.deepEqual(
  words(hudActionClass(ROW, { actionButtons: true, trackerPanel: true })),
  words(SETTINGS_BUTTON_CLASS),
  "the drawer look wins",
);
assert.ok(words(hudActionsFooterClass({ actionButtons: true })).includes("flex-wrap"));
assert.ok(!words(hudActionsFooterClass({ actionButtons: true })).includes("divide-y"));

// Elsewhere: the full-width menu rows, as before.
for (const trackerPanel of [false, true]) {
  const row = words(hudActionClass(ROW, { trackerPanel }));
  assert.ok(row.includes("w-full"), "a menu row spans the menu");
  assert.ok(!row.includes("mari-chrome-control"), "a menu row is not a drawer button");
  assert.ok(words(hudActionsFooterClass({ trackerPanel })).includes("divide-y"));
}
assert.ok(words(hudActionClass(ROW, { trackerPanel: true })).includes("min-h-7"), "Tracker Panel rows stay compact");

console.log("chat-settings-drawer-buttons: ok");
