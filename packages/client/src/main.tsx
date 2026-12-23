import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { App, AppRecoveryBoundary } from "./App";
import { startKeepAlive } from "./lib/keep-alive";
import { installCsrfFetchShim } from "./lib/csrf-fetch";
import { registerPreloadErrorRecovery } from "./lib/browser-runtime";
import { showAppUpdatePrompt } from "./lib/app-update-prompt";
import { initializeLocalization } from "./localization/i18n";
import { LocalizationProvider } from "./localization/LocalizationProvider";
import { shownMariAppearancePack, useUIStore } from "./stores/ui.store";
import { mariAssetUrls } from "./lib/mari-work-animations";
import { queryClient } from "./lib/query-client";
import { APP_VERSION } from "@marinara-engine/shared";
import { formatRuntimeBuild, runningBuildIsServed } from "./lib/runtime-build";
import { recordClientReload, registerClientRuntimeDiagnostics } from "./lib/client-runtime-diagnostics";
import "./styles/globals.css";
import { TOUCH_ONLY_QUERY, matchesMediaQuery } from "./hooks/use-match-media";
import { BUILD_COMMIT, RUNS_ON_PHONE } from "./lib/build-flags";

// Installed capability clients can outlive the Engine build that produced
// them. Older Conversation-game bundles contain classic JSX output that reads
// React from the global scope, so expose the host runtime before any package
// client is imported.
Object.assign(globalThis, { React, ReactDOM });

registerClientRuntimeDiagnostics(formatRuntimeBuild(APP_VERSION, BUILD_COMMIT));
// Prevent Chrome/Edge from sleeping this tab
startKeepAlive();
installCsrfFetchShim();
// Auto-recover from stale-chunk dynamic-import failures (e.g. a lazy route that
// 404s after an update) instead of surfacing "Failed to fetch dynamically
// imported module" to the user.
registerPreloadErrorRecovery();
// Home's first-paint Mari sprites start with the page instead of after the lazy Home
// chunk renders. Selected pack only. Kept referenced, so the <img> tags reuse these images instead of
// fetching (or revalidating) them again.
const firstPaintMariImages = mariAssetUrls(shownMariAppearancePack(useUIStore.getState()), 1).map((url) =>
  Object.assign(new Image(), { fetchPriority: "high", src: url }),
);
Object.assign(globalThis, { __marinaraFirstPaintMari: firstPaintMariImages });

function scheduleAfterFirstLoad(callback: () => void) {
  const schedule = () => {
    const requestIdleCallback = window.requestIdleCallback;
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(callback, { timeout: 3_000 });
      return;
    }

    globalThis.setTimeout(callback, 1_000);
  };

  if (document.readyState === "complete") {
    schedule();
    return;
  }

  window.addEventListener("load", schedule, { once: true });
}

function registerServiceWorker() {
  scheduleAfterFirstLoad(() => {
    void import("virtual:pwa-register")
      .then(({ registerSW }) => {
        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            // The page already runs what the server serves (loaded after a restart): the new worker
            // takes over quietly, with nothing to refresh.
            void runningBuildIsServed(APP_VERSION, formatRuntimeBuild(APP_VERSION, BUILD_COMMIT)).then((served) => {
              if (served) {
                void updateSW(false);
                return;
              }
              showAppUpdatePrompt(() => {
                recordClientReload("service-worker-update");
                return updateSW(true);
              });
            });
          },
          onRegisteredSW(_swUrl: string, registration?: ServiceWorkerRegistration) {
            if (!registration) {
              return;
            }

            const isMobile = matchesMediaQuery(TOUCH_ONLY_QUERY);
            const updateIntervalMs = isMobile ? 6 * 60 * 60_000 : 60 * 60_000;
            window.setInterval(() => {
              if (document.visibilityState === "visible") void registration.update();
            }, updateIntervalMs);
          },
        });
      })
      .catch(() => {
        // Service worker registration is a progressive enhancement.
      });
  });
}

async function renderApplication() {
  const requestedLanguage = useUIStore.getState().language;
  const activeLanguage = await initializeLocalization(requestedLanguage);
  if (activeLanguage !== requestedLanguage) {
    useUIStore.getState().setLanguage(activeLanguage);
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <LocalizationProvider>
          <AppRecoveryBoundary>
            <App />
          </AppRecoveryBoundary>
        </LocalizationProvider>
      </QueryClientProvider>
    </React.StrictMode>,
  );

  // The app carries its own files: there is no worker to serve, and none to keep a copy of the page.
  if (!RUNS_ON_PHONE) registerServiceWorker();
}

void renderApplication();
