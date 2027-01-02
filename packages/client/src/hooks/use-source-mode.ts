import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SourceModeReply, SourceModeState } from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { useAppIcon } from "../lib/app-icon";
import { sourceModeKeys } from "../lib/query-keys";
import { useAppChannel } from "./use-app-channel";
import { useDesktopChannel } from "./use-desktop-channel";
import { useServerIsDesktopApp } from "./use-update-channel";

const PATH = "/source-mode";
type Press = "on" | "off" | "rebuild";
const isRefused = (error: unknown) => error instanceof ApiError && error.status === 403;

/**
 * How the installed desktop app's source mode is (#11632), or undefined where a page has no say in it: only the app's
 * own window gets an answer, and any other client of that app's Engine is refused. `follow` keeps it up to date.
 */
export function useSourceMode({ follow = false } = {}) {
  const { data } = useQuery({
    queryKey: sourceModeKeys.state,
    queryFn: () => api.get<SourceModeState>(PATH),
    enabled: useServerIsDesktopApp(),
    retry: (failures, error) => !isRefused(error) && failures < 1,
    retryOnMount: false,
    // Professor Mari may start a build while this is open.
    refetchInterval: ({ state }) => {
      // The first answer can fail to come, and the section would stay away.
      if (!state.data) return state.error && !isRefused(state.error) ? 10_000 : false;
      if (!follow || !state.data.available) return false;
      return state.data.work ? 1_500 : 10_000;
    },
  });
  return data?.available ? data : undefined;
}

/** A press of the switch or of Build again. The app's own question decides, so an answer can take minutes. */
export function useAskForSourceMode(
  onSuccess: (reply: SourceModeReply, press: Press) => void,
  onError: (error: Error) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (press: Press) => api.post<SourceModeReply>(`${PATH}/${press}`),
    onSuccess,
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: sourceModeKeys.state }),
  });
}

/** What the settings registry lists but this page does not have, by the id of the section or the control. */
export function useHiddenSettings(): ReadonlySet<string> {
  const serverIsDesktopApp = useServerIsDesktopApp();
  const hasSourceMode = useSourceMode() !== undefined;
  // The desktop app has release channels of its own once its shell says so (DesktopChannelSettings).
  const hasDesktopChannels = useDesktopChannel() !== undefined;
  const hasAppIcon = useAppIcon() !== "";
  // A copy of the Android app from Google Play has none (PhoneChannelSettings draws nothing for it).
  const storeInstall = useAppChannel()?.reason === "store_install";
  return useMemo(
    () =>
      new Set([
        ...((serverIsDesktopApp && !hasDesktopChannels) || storeInstall ? ["release-channel"] : []),
        ...(hasSourceMode ? [] : ["source-mode"]),
        ...(hasAppIcon ? [] : ["app-icon"]),
      ]),
    [serverIsDesktopApp, hasDesktopChannels, storeInstall, hasSourceMode, hasAppIcon],
  );
}
