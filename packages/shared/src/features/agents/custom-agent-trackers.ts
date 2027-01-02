/**
 * A custom agent of a tracker result type shows what it saves without the matching downloadable tracker (#11762).
 * This is the one rule for it: the server's prompts and the client's HUD both ask here. It is for display only. What
 * runs, reruns or counts as a built-in tracker still goes by the chat's own agent list.
 */
import { isAgentManifestAvailableInChatMode } from "../../constants/chat-mode-agent-policy.js";
import type { ChatMode } from "../../types/chat.js";
import {
  BUILT_IN_AGENTS,
  customAgentHasCapability,
  isAgentConfigDeleted,
  isExternallyImportedAgent,
  parseAgentSettingsRecord,
  type AgentResultType,
} from "../../types/agent.js";
import {
  resolvePersonaStatsFieldSettings,
  serializePersonaStatsFieldSettings,
  type PersonaStatsFieldSettings,
} from "./tracker-persona-fields.js";

/** The tracker whose section shows what a custom agent of each result type saves. */
export const TRACKER_BY_CUSTOM_AGENT_RESULT_TYPE: ReadonlyMap<unknown, string> = new Map<AgentResultType, string>([
  ["game_state_update", "world-state"],
  ["character_tracker_update", "character-tracker"],
  ["persona_stats_update", "persona-stats"],
  ["inventory_tracker_update", "inventory-tracker"],
  ["custom_tracker_update", "custom-tracker"],
]);

export interface ShownTrackers {
  /** The chat's active agents, plus each tracker a custom agent of the chat stands in for. */
  activeAgentIds: string[];
  /** The trackers the chat's custom agents stand in for. */
  customAgentTrackers: string[];
  /** The persona fields the Persona Stats section shows. */
  personaFieldSettings: PersonaStatsFieldSettings;
}

/**
 * Which trackers' data a chat shows. An active custom agent counts for its result type's tracker when it may use Edit
 * trackers, and only in the chat modes where that tracker itself can be on.
 */
export function resolveShownTrackers(args: {
  chatMode: ChatMode | null | undefined;
  activeAgentIds: Iterable<string>;
  configuredAgents: Iterable<{ type: string; settings?: unknown }>;
  /** With custom agent imports off, an imported agent does not run, so it does not count. */
  agentImportsEnabled: boolean;
  /** The Persona Stats agent's own field settings. They decide while it is on. */
  personaFieldSettings: PersonaStatsFieldSettings;
}): ShownTrackers {
  const active = new Set(args.activeAgentIds);
  const settingsByTracker = new Map<string, Record<string, unknown>[]>();
  for (const agent of args.configuredAgents) {
    if (!active.has(agent.type) || BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agent.type)) continue;
    const settings = parseAgentSettingsRecord(agent.settings);
    const tracker = TRACKER_BY_CUSTOM_AGENT_RESULT_TYPE.get(settings.resultType);
    if (!tracker || !isAgentManifestAvailableInChatMode(args.chatMode, { id: tracker })) continue;
    if (!customAgentHasCapability(settings, "edit_trackers") || isAgentConfigDeleted(settings)) continue;
    if (!args.agentImportsEnabled && isExternallyImportedAgent(agent.type, settings)) continue;
    settingsByTracker.set(tracker, [...(settingsByTracker.get(tracker) ?? []), settings]);
  }

  const personaAgents = active.has("persona-stats") ? [] : (settingsByTracker.get("persona-stats") ?? []);
  const personaFields = personaAgents.map(resolvePersonaStatsFieldSettings);
  return {
    activeAgentIds: [...new Set([...active, ...settingsByTracker.keys()])],
    customAgentTrackers: [...settingsByTracker.keys()],
    // Without the Persona Stats agent the custom agents' own switches decide: a field any of them has on shows.
    personaFieldSettings:
      personaFields.length === 0
        ? args.personaFieldSettings
        : resolvePersonaStatsFieldSettings(
            serializePersonaStatsFieldSettings({
              fieldsOn: personaFields.flatMap((fields) => fields.fieldsOn),
              customFields: personaFields.flatMap((fields) => fields.customFields),
            }),
          ),
  };
}
