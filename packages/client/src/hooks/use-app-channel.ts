import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { PHONE_APP, RUNS_ON_PHONE } from "../lib/build-flags";
import { appChannelKeys } from "../lib/query-keys";

const PATH = "/app-channel";

/** Why a channel cannot be picked, or why a switch was refused (ChannelBundles.java). */
export type AppChannelProblem =
  | "unsigned_build"
  /** Google Play installed this copy: it updates the app, and the app offers no channels. */
  | "store_install"
  | "no_bundle"
  | "offline"
  | "bad_bundle"
  | "needs_newer_app"
  | "needs_older_app"
  | "older_than_data"
  | "stable_too_old"
  | "not_listed"
  | "busy"
  | "no_room"
  | "download_failed"
  | "early_stops"
  | "missing"
  | "backup_failed";

export type AppChannel = {
  id: string;
  label: string;
  branch: string;
  warning?: string;
  /** The commit of the channel's newest bundle. */
  commit?: string;
  version?: string;
  /** The bundle's download, in bytes. */
  size?: number;
  /** The bundle stores data in a newer format than the app's own Engine: the app backs the data up first. */
  newerFormat?: boolean;
  unavailable?: AppChannelProblem;
};

/** What the Android app says of its release channels (ChannelBundles.state in mobile/android). */
export type AppChannelState = {
  available: boolean;
  reason?: AppChannelProblem;
  channels?: AppChannel[];
  /** Whether the list came from GitHub, not only the built-in channels. */
  online?: boolean;
  /** What the Engine runs now: the app's own files ("stable"), or a channel's bundle. */
  running?: { id: string; commit?: string; version?: string };
  chosen?: string;
  /** What the next start runs. */
  pending?: { id: string; commit?: string; backup?: boolean };
  problem?: { code: AppChannelProblem; detail: string | null };
  work?: { id: string; phase: "download" | "unpack"; done: number; total: number };
  update?: { id: string; commit: string };
};

export type AppChannelReply = { answer?: "restart" | "downloading" | "restarting"; refused?: AppChannelProblem };

/**
 * The Android app's release channels, when this page is the interface of the app's own Engine; undefined elsewhere.
 * The app answers these requests itself (ChannelApi.java), so they work whatever the core is doing.
 */
export function useAppChannel({ follow = false } = {}) {
  const { data } = useQuery({
    queryKey: appChannelKeys.state,
    queryFn: () => api.get<AppChannelState>(PATH),
    enabled: RUNS_ON_PHONE && PHONE_APP === "android",
    staleTime: 60_000,
    retry: 1,
    refetchInterval: ({ state }) => (state.data?.work ? 1_000 : follow && state.data?.available ? 30_000 : false),
  });
  return data;
}

/** Asks GitHub again for the list and the bundles. */
export function useRefreshAppChannel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.get<AppChannelState>(`${PATH}?fresh=1`),
    onSuccess: (state) => queryClient.setQueryData(appChannelKeys.state, state),
  });
}

/** One of the app's channel requests: switch, cancel or restart. */
export function useAppChannelAction(onSuccess: (reply: AppChannelReply) => void, onError: (error: Error) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, id }: { action: "switch" | "cancel" | "restart"; id?: string }) =>
      api.post<AppChannelReply>(`${PATH}/${action}${id ? `?id=${encodeURIComponent(id)}` : ""}`),
    onSuccess,
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: appChannelKeys.state }),
  });
}
