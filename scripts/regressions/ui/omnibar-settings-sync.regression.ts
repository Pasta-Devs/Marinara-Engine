import assert from "node:assert/strict";
import { UI_PERSISTENCE } from "../../../packages/client/src/lib/ui-persistence.js";

// Omnibar and Professor Mari choices must follow the user to other browsers, so every one of them
// has to be in the server-synced set, and the old browser-only picks must be staged once for the server copy.
const LEGACY_MARI_CONNECTION_KEY = "marinara:home-professor-mari-connection-id";
const stored = new Map<string, string>([
  [
    UI_PERSISTENCE.name,
    JSON.stringify({
      state: { hasCompletedOnboarding: true, omnibarAsideConnectionId: "quick-model" },
      // v102: Mari's pick still lives under its own browser key (read only by migrations from <= v102).
      version: 102,
    }),
  ],
  [LEGACY_MARI_CONNECTION_KEY, "mari-connection"],
]);
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});

try {
  const { useUIStore, pickPersistedUIState, pickSyncedSettings } =
    await import("../../../packages/client/src/stores/ui.store.js");
  const { mergeUndatedSyncedSettings, omitLocalOnlySettings } =
    await import("../../../packages/client/src/hooks/use-settings-sync.js");

  const state = useUIStore.getState() as unknown as Record<string, unknown>;
  for (const key of ["mariConnectionId", "omnibarAsideConnectionId", "impersonateConnectionId"]) {
    assert.ok(!(key in state), `${key} lives in the server feature-model setting, not in the store`);
  }
  assert.deepEqual(
    JSON.parse(stored.get("marinara:legacy-feature-models") ?? "null"),
    {
      mariConnectionId: "mari-connection",
      mariFallbackConnectionId: null,
      omnibarAsideConnectionId: "quick-model",
      omnibarAsideFallbackConnectionId: null,
      impersonateConnectionId: null,
      impersonateFallbackConnectionId: null,
      visionConnectionId: null,
      visionFallbackConnectionId: null,
      scheduleConnectionId: null,
      scheduleFallbackConnectionId: null,
    },
    "the migration stages the old picks (Mari's old browser key included) for the one-time server copy",
  );

  const synced = pickSyncedSettings(useUIStore.getState());
  assert.equal(
    useUIStore.getState().notificationsWhenFocused,
    false,
    "older profiles keep background-only notifications",
  );
  useUIStore.getState().setNotificationsWhenFocused(true);
  assert.equal(pickPersistedUIState(useUIStore.getState()).notificationsWhenFocused, true);
  assert.equal(pickSyncedSettings(useUIStore.getState()).notificationsWhenFocused, true);
  const persistedKeys = Object.keys(pickPersistedUIState(useUIStore.getState()));
  // Device-local exceptions: Send on Enter follows the device's keyboard, not the user (#9389), and Prof. Mari's
  // floating window belongs to the screen it was placed on (#9818).
  const deviceLocalKeys = new Set([
    "enterToSendProfessorMari",
    "mariFloating",
    "mariFloatRect",
    "mariFloatZone",
    "mariFloatDockWidth",
  ]);
  // The holiday pick syncs under its own per-event key. An old UI snapshot cannot replace it on load.
  const separatelySyncedKeys = new Set(["mariSeasonChoices"]);
  for (const key of separatelySyncedKeys) assert.ok(!(key in synced), `${key} must stay out of the UI snapshot`);
  const stale = omitLocalOnlySettings({ mariSeasonChoices: { halloween: { year: 2026, packId: "office" } } });
  assert.ok(!("mariSeasonChoices" in stale));
  const omnibarOrMariKeys = persistedKeys.filter(
    (key) => /omnibar|mari/iu.test(key) && !deviceLocalKeys.has(key) && !separatelySyncedKeys.has(key),
  );
  for (const key of omnibarOrMariKeys) {
    assert.ok(key in synced, `${key} is a saved Omnibar or Professor Mari setting and must sync to the server`);
  }

  // A fresh browser has no local timestamp, so the server value must replace the local default.
  const fresh = mergeUndatedSyncedSettings(pickSyncedSettings(useUIStore.getInitialState()), {
    omnibarAsideEnabled: true,
  });
  assert.equal(fresh.omnibarAsideEnabled, true, "a server value wins over the default");

  useUIStore.getState().setMariCompanionDocked(false);
  useUIStore.getState().setMariCompanionWidthRem(29.5);
  const companionSettings = pickSyncedSettings(useUIStore.getState());
  assert.equal(companionSettings.mariCompanionDocked, false, "an undocked preference syncs");
  assert.equal(companionSettings.mariCompanionWidthRem, 29.5, "the resized companion width syncs");
  assert.ok(!("mariCompanionRoot" in companionSettings), "the editor DOM root stays local");
  assert.equal(
    omitLocalOnlySettings({ mariCompanionWidthRem: 100 }).mariCompanionWidthRem,
    32,
    "incoming companion widths stay within the supported bounds",
  );
  assert.ok(
    !("mariCompanionWidthRem" in omitLocalOnlySettings({})),
    "older server settings do not reset the local companion width",
  );
  // #9389: an older server blob still carries the Send on Enter toggles; they must not override this device's.
  const olderBlob = omitLocalOnlySettings({ enterToSendProfessorMari: false, enterToSendRP: true, sidebarOpen: true });
  assert.ok(!("enterToSendProfessorMari" in olderBlob), "a synced Mari Enter toggle no longer overrides this device");
  assert.ok(!("enterToSendRP" in olderBlob), "a synced Roleplay Enter toggle no longer overrides this device");
  assert.equal(olderBlob.sidebarOpen, true, "the rest of the blob still applies");

  // #10407: Roleplay Avatars and Message avatar scale stay local to the browser; older server blobs must not override them.
  useUIStore.getState().setRoleplayAvatarStyle("panel");
  useUIStore.getState().setRoleplayAvatarScale(1.2);
  const afterAvatarChange = useUIStore.getState();
  const syncedAfterAvatarChange = pickSyncedSettings(afterAvatarChange) as Record<string, unknown>;
  const persistedAfterAvatarChange = pickPersistedUIState(afterAvatarChange);
  assert.ok(!("roleplayAvatarStyle" in syncedAfterAvatarChange), "roleplayAvatarStyle stays off the synced blob");
  assert.ok(!("roleplayAvatarScale" in syncedAfterAvatarChange), "roleplayAvatarScale stays off the synced blob");
  assert.equal(persistedAfterAvatarChange.roleplayAvatarStyle, "panel", "roleplayAvatarStyle persists locally");
  assert.equal(persistedAfterAvatarChange.roleplayAvatarScale, 1.2, "roleplayAvatarScale persists locally");
  const olderAvatarBlob = omitLocalOnlySettings({
    roleplayAvatarStyle: "none",
    roleplayAvatarScale: 0.75,
    roleplaySpriteScale: 1.1,
  });
  assert.ok(
    !("roleplayAvatarStyle" in olderAvatarBlob),
    "a synced roleplayAvatarStyle no longer overrides this device",
  );
  assert.ok(
    !("roleplayAvatarScale" in olderAvatarBlob),
    "a synced roleplayAvatarScale no longer overrides this device",
  );
  assert.equal(olderAvatarBlob.roleplaySpriteScale, 1.1, "roleplaySpriteScale still syncs across devices");

  // Let the debounced browser-storage write land before the fake storage is removed.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  console.info("Omnibar and Professor Mari settings sync regression passed.");
} finally {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
}
