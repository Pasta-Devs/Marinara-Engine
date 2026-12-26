import {
  parseAgentSettingsRecord,
  resolveShownTrackers,
  type ChatMode,
  type ShownTrackers,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { getCustomAgentImportPolicy } from "../agents/custom-agent-import-policy.service.js";
import { loadPersonaStatsFieldSettings } from "../agents/agent-tracker-context.js";
import { roomAgentAllowed } from "../multiplayer/generation-policy.js";
import { createAgentsStorage } from "../storage/agents.storage.js";

/** `resolveShownTrackers` (#11762) for a route that has not read the chat's agents: previews and reruns. */
export async function loadShownTrackers(
  db: DB,
  args: { chatMode: ChatMode | null | undefined; activeAgentIds: Iterable<string> },
): Promise<ShownTrackers> {
  const agentsStore = createAgentsStorage(db);
  return resolveShownTrackers({
    ...args,
    // A generation leaves out the agents a multiplayer room blocks as well.
    configuredAgents: (await agentsStore.list()).filter((agent) =>
      roomAgentAllowed(agent.type, parseAgentSettingsRecord(agent.settings)),
    ),
    agentImportsEnabled: (await getCustomAgentImportPolicy(db)).enabled,
    personaFieldSettings: await loadPersonaStatsFieldSettings(agentsStore),
  });
}
