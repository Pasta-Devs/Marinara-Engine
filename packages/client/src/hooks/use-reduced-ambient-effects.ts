import { useUIStore } from "../stores/ui.store";
import { REDUCED_MOTION_QUERY, useMatchMedia } from "./use-match-media";

export function useReducedAmbientEffects(): boolean {
  const manualPreference = useUIStore((state) => state.reduceAmbientEffects);
  const systemPreference = useMatchMedia(REDUCED_MOTION_QUERY);

  return manualPreference || systemPreference;
}
