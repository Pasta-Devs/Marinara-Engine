import { useChatStore } from "../../../stores/chat.store";
import { useShownTrackers } from "./use-shown-trackers";

/** The persona fields the open chat shows. */
export function usePersonaStatsFieldSettings() {
  return useShownTrackers(useChatStore((state) => state.activeChatId)).personaFieldSettings;
}
