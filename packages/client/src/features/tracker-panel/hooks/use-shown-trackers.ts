import { useMemo } from "react";
import {
  isExternallyImportedAgent,
  resolvePersonaStatsFieldSettings,
  resolveShownTrackers,
} from "@marinara-engine/shared";
import { useAgentConfigs, useAgentImportPolicy } from "../../../hooks/use-agents";
import { useChat } from "../../../hooks/use-chats";
import { normalizeStringArray, parseRecord } from "../lib/tracker-metadata";

/**
 * The trackers whose data a chat shows: the ones it has on, and the ones its custom agents stand in for (#11762).
 * Running one, or running it again, needs the tracker itself: that goes by `enabledAgentTypes`.
 */
export function useShownTrackers(chatId: string | null) {
  const { data: chat } = useChat(chatId);
  const { data: agentConfigs } = useAgentConfigs();
  const chatMode = chat?.mode;
  const metadata = chat?.metadata;
  const enabledAgentTypes = useMemo(() => {
    const meta = parseRecord(metadata);
    return new Set(meta.enableAgents ? normalizeStringArray(meta.activeAgentIds) : []);
  }, [metadata]);
  const configuredAgents = useMemo(() => (Array.isArray(agentConfigs) ? agentConfigs : []), [agentConfigs]);
  const { data: importPolicy, isError: importPolicyFailed } = useAgentImportPolicy(
    configuredAgents.some(
      (agent) => enabledAgentTypes.has(agent.type) && isExternallyImportedAgent(agent.type, agent.settings),
    ),
  );
  // Until the server answers, imports count as on: an imported agent in a chat got there while they were.
  const agentImportsEnabled = !importPolicyFailed && importPolicy?.enabled !== false;
  return useMemo(() => {
    const shown = resolveShownTrackers({
      chatMode,
      activeAgentIds: enabledAgentTypes,
      configuredAgents,
      agentImportsEnabled,
      personaFieldSettings: resolvePersonaStatsFieldSettings(
        configuredAgents.find((agent) => agent.type === "persona-stats")?.settings,
      ),
    });
    return {
      enabledAgentTypes,
      shownTrackerTypes: new Set(shown.activeAgentIds),
      personaFieldSettings: shown.personaFieldSettings,
    };
  }, [chatMode, enabledAgentTypes, configuredAgents, agentImportsEnabled]);
}
