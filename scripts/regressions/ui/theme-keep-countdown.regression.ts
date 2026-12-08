// "Keep this theme?" gives the person 30 seconds, and the countdown waits while they point at the bar or use the
// app. It only runs again once nothing holds it, with the time that was left.
import assert from "node:assert/strict";

const { useThemeSafetyStore, KEEP_THEME_SECONDS } =
  await import("../../../packages/client/src/lib/theme-safety.js");

assert.equal(KEEP_THEME_SECONDS, 30);

const store = useThemeSafetyStore;
store.getState().askToKeep({ themeId: "t1", themeName: "Night", previousId: null });
const asked = store.getState().pendingKeep!;
assert.ok(asked.deadline - Date.now() > 29_000);
assert.equal(asked.pausedRemaining, null);

// Using the app holds it.
store.getState().pauseKeep(true, "activity");
assert.ok(store.getState().pendingKeep!.pausedRemaining! > 29_000);
// Pointing at the bar as well, then the app goes quiet: still held by the bar.
store.getState().pauseKeep(true, "bar");
store.getState().pauseKeep(false, "activity");
assert.notEqual(store.getState().pendingKeep!.pausedRemaining, null);
// The pointer leaves the bar: it runs again with the time that was left.
store.getState().pauseKeep(false, "bar");
const resumed = store.getState().pendingKeep!;
assert.equal(resumed.pausedRemaining, null);
assert.ok(resumed.deadline - Date.now() > 29_000);

// Releasing a reason that never held it changes nothing.
store.getState().pauseKeep(false, "activity");
assert.equal(store.getState().pendingKeep!.pausedRemaining, null);

store.getState().settleKeep();
assert.equal(store.getState().pendingKeep, null);
