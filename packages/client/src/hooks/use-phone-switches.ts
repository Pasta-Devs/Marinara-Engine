import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PhoneSwitches } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { phoneSwitchKeys } from "../lib/query-keys";
import { toolKeys } from "./use-custom-tools";

const PATH = "/admin/phone-switches";
const switchesQuery = { queryKey: phoneSwitchKeys.all, queryFn: () => api.get<PhoneSwitches>(PATH) };

/** The switches of a phone's own Engine. A computer's Engine has none, so only a client on a phone may ask. */
export function usePhoneSwitches() {
  return useQuery(switchesQuery);
}

/** The switches as Settings last showed them, without asking: undefined before that, and always on a computer. */
export function useSavedPhoneSwitches() {
  return useQuery({ ...switchesQuery, enabled: false }).data;
}

/** Saves the switches given. One save at a time, so a quick second tap adds to the first. */
export function useSavePhoneSwitches(onError: (error: Error) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: PATH },
    mutationFn: (changed: Partial<PhoneSwitches>) => api.put<PhoneSwitches>(PATH, changed),
    onSuccess: (switches) => {
      queryClient.setQueryData(phoneSwitchKeys.all, switches);
      // Whether a script tool may run, which the tools' screens show.
      void queryClient.invalidateQueries({ queryKey: toolKeys.capabilities });
    },
    onError,
  });
}
