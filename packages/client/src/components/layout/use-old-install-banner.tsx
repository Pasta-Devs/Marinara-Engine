// Version 3.0 is the last for the ways of installing that a start script runs (#11682): the banner that asks the owner
// to switch to an app, and the links it shares with Settings → Advanced → Server & Updates.
import { APP_VERSION } from "@marinara-engine/shared";
import { Download, ExternalLink } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useUpdateChannel, type ServerLauncher } from "../../hooks/use-update-channel";
import { cn } from "../../lib/utils";
import type { AppBannerCandidate } from "../ui/AppBanner";

const MOVE_GUIDE_URL =
  "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/UPGRADING.md#move-an-existing-install-into-an-app";
const CONTAINER_GUIDE_URL = "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/installation/containers.md";

const BODY_KEYS = {
  android: "ui.app.oldInstall.switchToAndroid",
  desktop: "ui.app.oldInstall.switchToDesktop",
  docker: "ui.app.oldInstall.switchToDocker",
} as const satisfies Record<ServerLauncher["app"], string>;
const GET_KEYS = {
  android: "ui.app.oldInstall.getAndroid",
  desktop: "ui.app.oldInstall.getDesktop",
  docker: "ui.app.oldInstall.getDocker",
} as const satisfies Record<ServerLauncher["app"], string>;

/**
 * Where to get what takes this install's place, and the guide to moving the data. A computer asked to switch to the
 * desktop app also gets the container guide, for people who run Marinara headless. Termux cannot run Docker.
 */
export function OldInstallLinks({ launcher }: { launcher: ServerLauncher }) {
  const { t: localizeUi } = useUiTranslation();
  const links = [
    { url: launcher.url, label: localizeUi(GET_KEYS[launcher.app]), Icon: Download },
    ...(launcher.app === "desktop"
      ? [{ url: CONTAINER_GUIDE_URL, label: localizeUi("ui.app.oldInstall.getDocker"), Icon: ExternalLink }]
      : []),
    { url: MOVE_GUIDE_URL, label: localizeUi("ui.app.oldInstall.moveData"), Icon: ExternalLink },
  ];
  return links.map(({ url, label, Icon }) => (
    <a
      key={url}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
    >
      {label}
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
    </a>
  ));
}

// On a phone the text and the links also use the width below the banner's icon and its close button: in AppBanner's
// middle column the text is so narrow that the last link ends up below the banner's largest height.
const PHONE_FULL_WIDTH = "max-sm:-mr-14 max-sm:-ml-7";

/** Null unless a start script runs the server and this page belongs to its owner. Put away, it stays away until the next version. */
export function useOldInstallBanner(): AppBannerCandidate | null {
  const { t: localizeUi } = useUiTranslation();
  const launcher = useUpdateChannel().data?.launcher;
  if (!launcher) return null;
  const [file, otherLinuxFile] = launcher.files;
  return {
    id: `old-install:${APP_VERSION}`,
    severity: "warning",
    tone: "accent",
    title: localizeUi("ui.app.oldInstall.title"),
    body: (
      <div className={PHONE_FULL_WIDTH}>
        {localizeUi(BODY_KEYS[launcher.app])}{" "}
        {otherLinuxFile
          ? localizeUi("ui.app.oldInstall.pickLinuxFile", { deb: file, appImage: otherLinuxFile })
          : file && localizeUi("ui.app.oldInstall.pickFile", { file })}{" "}
        {localizeUi("ui.app.oldInstall.headless")}
      </div>
    ),
    actions: (
      <div className={cn("flex flex-wrap gap-2 pt-1", PHONE_FULL_WIDTH)}>
        <OldInstallLinks launcher={launcher} />
      </div>
    ),
  };
}
