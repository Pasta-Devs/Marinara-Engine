// An incomplete settings blob from the server is rewritten with the newly synced preferences. Reads hook source;
// replacing this needs a browser test.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const settingsSyncSource = readFileSync(
  new URL("../../../packages/client/src/hooks/use-settings-sync.ts", import.meta.url),
  "utf8",
);
assert.match(
  settingsSyncSource,
  /hadMissingSyncedSettings[\s\S]*putServerSettingsValue\(buildServerSettingsValue\(syncedPayload\(\), rewriteUpdatedAt\)\)/u,
  "Incomplete server settings blobs must be rewritten with newly synced preferences",
);
// syncedPayload() is pickSyncedSettings(useUIStore.getState()) with the shared look kept in place.
assert.match(
  settingsSyncSource,
  /function syncedPayload\(state = useUIStore\.getState\(\)\)[\s\S]*?pickSyncedSettings\(state\)/u,
);
// A setting changed while the rewrite is on its way is timestamped and pushed, not dropped.
assert.match(
  settingsSyncSource,
  /ready = true;\s*if \(hadLocalOnlySettings \|\| hadMissingSyncedSettings \|\| staleSyncedShape \|\| keptLocalBrowserKeys\) \{[\s\S]*?keepNewerLocalUpdatedAt\(rewriteUpdatedAt\)/u,
);
