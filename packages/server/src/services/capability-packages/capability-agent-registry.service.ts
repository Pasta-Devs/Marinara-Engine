import { replaceBuiltInAgentDefinitions, type BuiltInAgentManifest } from "@marinara-engine/shared";
import { capabilityPackageManager } from "./package-manager.service.js";

let turn: Promise<unknown> = Promise.resolve();

export async function initializeCapabilityAgentRegistry(): Promise<void> {
  await refreshCapabilityAgentRegistry();
}

export async function refreshCapabilityAgentRegistry(): Promise<readonly BuiltInAgentManifest[]> {
  // One at a time, so an older read can never replace a newer one.
  const next = turn.then(async () => {
    const definitions = await capabilityPackageManager.agentDefinitions();
    replaceBuiltInAgentDefinitions(definitions);
    return definitions;
  });
  turn = next.catch(() => undefined);
  return next;
}
