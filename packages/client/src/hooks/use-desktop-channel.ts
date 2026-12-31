import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DesktopChannelReply, DesktopChannelState } from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { desktopChannelKeys } from "../lib/query-keys";
import { useServerIsDesktopApp } from "./use-update-channel";

const PATH = "/desktop-channel";
const isRefused = (error: unknown) => error instanceof ApiError && error.status === 403;

/**
 * The installed desktop app's release channel, or undefined where a page has no say in it: only the app's own window
 * gets an answer, and any other client of that app's Engine is refused.
 */
export function useDesktopChannel({ followSince = null }: { followSince?: number | null } = {}) {
  const { data } = useQuery({
    queryKey: desktopChannelKeys.state,
    queryFn: () => api.get<DesktopChannelState>(PATH),
    enabled: useServerIsDesktopApp(),
    retry: (failures, error) => !isRefused(error) && failures < 1,
    retryOnMount: false,
    refetchInterval: ({ state }) => {
      // The first answer can fail to come, and the picker would stay away.
      if (!state.data) return state.error && !isRefused(state.error) ? 10_000 : false;
      if (!state.data.available) return false;
      if (state.data.work) return 5_000;
      // Following an open question: every 5 s, and after 10 minutes every 15 s, until a state read after the request
      // says that the question has closed.
      if (followSince === null) return false;
      if (state.data.asking === false && state.dataUpdatedAt > followSince) return false;
      return Date.now() - followSince < 10 * 60_000 ? 5_000 : 15_000;
    },
  });
  return data?.available ? data : undefined;
}

/** A switch to another channel. The app's own question decides, so an answer can take minutes. */
export function useSwitchDesktopChannel(
  onSuccess: (reply: DesktopChannelReply) => void,
  onError: (error: Error) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (channel: string) => api.post<DesktopChannelReply>(`${PATH}/switch`, { channel }),
    onSuccess,
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: desktopChannelKeys.state }),
  });
}
