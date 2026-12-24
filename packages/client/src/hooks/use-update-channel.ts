import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { appUpdateKeys } from "../lib/query-keys";
import { hasSetting } from "../lib/settings-registry";

/** The release channel the server's build follows, read without asking GitHub. A phone's own core has none. */
export function useUpdateChannel() {
  return useQuery<{
    channel: "stable" | "staging" | "overhaul";
    /** Only the installed desktop app's server names itself here. */
    installType?: "desktop-app";
  }>({
    queryKey: appUpdateKeys.channel,
    queryFn: () => api.get("/updates/channel"),
    enabled: hasSetting("release-channel"),
    staleTime: 30_000,
  });
}

/**
 * The server this page talks to is the installed desktop app, on this computer or another. The app updates itself from
 * its tray menu, so Settings offers no release channel and no update check.
 */
export const useServerIsDesktopApp = () => useUpdateChannel().data?.installType === "desktop-app";
