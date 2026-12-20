import { useMemo } from "react";
import type { CharacterTrackerField } from "@marinara-engine/shared";
import { useAgentConfigs } from "../../../hooks/use-agents";
import { resolveLoadedCharacterTrackerFieldsOff } from "../lib/character-tracker-data";

/** The fields switched off in the Character Tracker's settings (#10266); the cards leave them out. */
export function useCharacterTrackerFieldsOff(): ReadonlySet<CharacterTrackerField> {
  const { data: agentConfigs } = useAgentConfigs();
  const hasLoaded = Array.isArray(agentConfigs);
  const settings = hasLoaded ? agentConfigs.find((agent) => agent.type === "character-tracker")?.settings : undefined;
  return useMemo(
    () => resolveLoadedCharacterTrackerFieldsOff(hasLoaded ? [{ type: "character-tracker", settings }] : undefined),
    [hasLoaded, settings],
  );
}
