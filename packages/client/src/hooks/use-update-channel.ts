import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { appUpdateKeys } from "../lib/query-keys";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { hasSetting } from "../lib/settings-registry";

/** The start script that runs the server, and what takes the place of that way of installing (#11682). */
export type ServerLauncher = {
  name: "start.bat" | "start.sh" | "start-termux.sh";
  app: "android" | "desktop" | "docker";
  url: string;
  /** How the names of the files to pick on the page at `url` end. Empty when `url` leads straight to what to get. */
  files: string[];
};

/** The release channel the server's build follows, read without asking GitHub. A phone's own core has none. */
export function useUpdateChannel() {
  return useQuery<{
    /** "stable", "staging" or another channel that release-channels.json lists. */
    channel: string;
    /** The channels the server offers, as its own copy of the list has them. */
    channels?: Array<{ id: string; label: string; branch: string; targetRef: string; warning?: string | null }>;
    /** Only the installed desktop app's server and one in Docker name themselves here. */
    installType?: "desktop-app" | "docker";
    /** Only the owner is told, and only when a start script runs the server. */
    launcher?: ServerLauncher;
  }>({
    queryKey: appUpdateKeys.channel,
    queryFn: () => api.get("/updates/channel"),
    // The phone apps draw their own Release Channel (PhoneChannelSettings), from the app and not from the core.
    enabled: hasSetting("release-channel") && !RUNS_ON_PHONE,
    staleTime: 30_000,
  });
}

/**
 * The server this page talks to is the installed desktop app, on this computer or another. The app updates itself from
 * its tray menu, so Settings offers no release channel and no update check.
 */
export const useServerIsDesktopApp = () => useUpdateChannel().data?.installType === "desktop-app";
