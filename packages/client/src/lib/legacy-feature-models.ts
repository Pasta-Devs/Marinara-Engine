import type { FeatureModelConnections } from "@marinara-engine/shared";
import { readLegacyMariConnectionId } from "./omnibar-aside-text";
import { readStoredJson, removeStoredValue, writeStoredJson } from "./stored-settings";

// The feature Model picks used to live in ui.store (per browser). The store migration stages them here
// until useMigrateFeatureModels has copied them to the server.
const STAGED_KEY = "marinara:legacy-feature-models";

/** Moves the old picks out of a persisted ui.store snapshot (version <= 103) and into the staging key. */
export function stageLegacyFeatureModels(persisted: Record<string, unknown>, version: number) {
  const str = (value: unknown) => (typeof value === "string" && value ? value : null);
  const staged: FeatureModelConnections = {
    // Before v103 Mari's pick lived under its own browser key.
    mariConnectionId: str(persisted.mariConnectionId) ?? (version <= 102 ? readLegacyMariConnectionId() : null),
    omnibarAsideConnectionId: str(persisted.omnibarAsideConnectionId),
    impersonateConnectionId: str(persisted.impersonateConnectionId),
    visionConnectionId: null,
    scheduleConnectionId: null,
    mariFallbackConnectionId: null,
    omnibarAsideFallbackConnectionId: null,
    impersonateFallbackConnectionId: null,
    visionFallbackConnectionId: null,
    scheduleFallbackConnectionId: null,
  };
  delete persisted.mariConnectionId;
  delete persisted.omnibarAsideConnectionId;
  delete persisted.impersonateConnectionId;
  // Where storage is unavailable, the picks fall back to the server defaults.
  if (Object.values(staged).some(Boolean)) writeStoredJson(STAGED_KEY, staged);
}

export function readStagedFeatureModels(): FeatureModelConnections | null {
  return (readStoredJson(STAGED_KEY) as FeatureModelConnections | undefined) ?? null;
}

export function clearStagedFeatureModels() {
  removeStoredValue(STAGED_KEY);
}
