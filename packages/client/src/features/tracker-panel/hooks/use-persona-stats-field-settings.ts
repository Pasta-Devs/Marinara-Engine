import { useMemo } from "react";
import { resolvePersonaStatsFieldSettings } from "@marinara-engine/shared";
import { useAgentConfigs } from "../../../hooks/use-agents";

export function usePersonaStatsFieldSettings() {
  const { data: agentConfigs } = useAgentConfigs();
  const settings = Array.isArray(agentConfigs)
    ? agentConfigs.find((agent) => agent.type === "persona-stats")?.settings
    : undefined;
  return useMemo(() => resolvePersonaStatsFieldSettings(settings), [settings]);
}
