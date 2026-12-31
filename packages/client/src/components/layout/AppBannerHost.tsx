// Single mount point for app-wide banners: the most severe one, with expandable access to queued banners
import { useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useAccessWarningBanner } from "../diagnostics/use-access-warning-banner";
import { useCsrfOriginBanner } from "../diagnostics/use-csrf-origin-banner";
import { useLostKeysBanner } from "../diagnostics/use-lost-keys-banner";
import { useRefusedDeviceBanners } from "../diagnostics/use-refused-device-banners";
import { useStorageHealthBanner } from "../diagnostics/use-storage-health-banner";
import { useUnfinishedImportBanner } from "../diagnostics/use-unfinished-import-banner";
import { APP_BANNER_BOTTOM_VARIABLE, AppBanner, type AppBannerCandidate } from "../ui/AppBanner";
import { useMarinaraNoticeBanners } from "./use-marinara-notice-banners";
import { useOldInstallBanner } from "./use-old-install-banner";

const DISMISS_KEY_PREFIX = "marinara:app-banner-dismissed:";

// Critical banners come back next session; warnings stay dismissed.
const dismissStorage = (candidate: AppBannerCandidate) =>
  candidate.severity === "critical" ? window.sessionStorage : window.localStorage;

function wasDismissed(candidate: AppBannerCandidate) {
  try {
    return dismissStorage(candidate).getItem(DISMISS_KEY_PREFIX + candidate.id) === "1";
  } catch {
    return false;
  }
}

function sortAppBanners(candidates: (AppBannerCandidate | null)[], dismissed: (c: AppBannerCandidate) => boolean) {
  return (
    candidates
      .filter((c): c is AppBannerCandidate => c !== null && (c.dismissible === false || !dismissed(c)))
      // Array.prototype.sort is stable, so equal severities keep their candidate order.
      .sort((a, b) => Number(b.severity === "critical") - Number(a.severity === "critical"))
  );
}

export function AppBannerHost() {
  const { t } = useTranslation();
  const candidates = [
    useStorageHealthBanner(),
    useUnfinishedImportBanner(),
    useLostKeysBanner(),
    useCsrfOriginBanner(),
    useAccessWarningBanner(),
    ...useRefusedDeviceBanners(),
    ...useMarinaraNoticeBanners(),
    useOldInstallBanner(),
  ];
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [showQueued, setShowQueued] = useState(false);
  const [banner, ...rest] = sortAppBanners(candidates, (c) => dismissedIds.includes(c.id) || wasDismissed(c));
  const hasQueued = rest.length > 0;
  const expanded = showQueued && hasQueued;
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const root = document.documentElement.style;
    const place = () =>
      root.setProperty(APP_BANNER_BOTTOM_VARIABLE, `${Math.round(host.getBoundingClientRect().bottom)}px`);
    const observer = new ResizeObserver(place);
    observer.observe(host);
    place();
    return () => {
      observer.disconnect();
      root.removeProperty(APP_BANNER_BOTTOM_VARIABLE);
    };
  }, [banner?.id, expanded, rest.length]);

  const dismiss = (candidate: AppBannerCandidate) => {
    setDismissedIds((ids) => [...ids, candidate.id]);
    try {
      dismissStorage(candidate).setItem(DISMISS_KEY_PREFIX + candidate.id, "1");
    } catch {
      /* storage unavailable — the in-memory dismissal still hides it */
    }
  };

  if (!banner) return null;

  const toggleQueued = () => setShowQueued((prev) => !prev);

  return (
    <div
      ref={hostRef}
      className="fixed left-[max(0.5rem,var(--mari-safe-area-inset-left))] right-[max(0.5rem,var(--mari-safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+3.5rem)] z-(--mari-layer-popup) max-h-[50dvh] space-y-2 overflow-y-auto md:right-auto md:left-4 md:w-[28rem]"
    >
      <AppBanner
        key={banner.id}
        {...banner}
        embedded
        more={rest.length}
        moreExpanded={expanded}
        onToggleMore={hasQueued ? toggleQueued : undefined}
        onDismiss={banner.dismissible === false ? undefined : () => dismiss(banner)}
      />
      {hasQueued && (
        <button
          type="button"
          onClick={toggleQueued}
          aria-expanded={expanded}
          className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 text-xs font-medium text-[var(--foreground)] shadow-md transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
        >
          <span>
            {expanded ? t("ui.app.banner.hideQueued") : t("ui.app.banner.showQueued", { count: rest.length })}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn("h-3.5 w-3.5 shrink-0 transition-transform", expanded && "rotate-180")}
          />
        </button>
      )}
      {expanded &&
        rest.map((queued) => (
          <AppBanner
            key={queued.id}
            {...queued}
            embedded
            onDismiss={queued.dismissible === false ? undefined : () => dismiss(queued)}
          />
        ))}
    </div>
  );
}
