import { useMemo } from "react";
import { resolveCharacterTrackerFieldSettings, type CharacterTrackerField } from "@marinara-engine/shared";
import { useAgentConfigs } from "../../../hooks/use-agents";

/** The fields switched off in the Character Tracker's settings (#10266); the cards leave them out. */
export function useCharacterTrackerFieldsOff(): ReadonlySet<CharacterTrackerField> {
  const { data: agentConfigs } = useAgentConfigs();
  const settings = agentConfigs?.find((agent) => agent.type === "character-tracker")?.settings;
  return useMemo(() => new Set(resolveCharacterTrackerFieldSettings(settings).fieldsOff), [settings]);
}
