// Split view: the second side's frame keeps where it is to itself (must run before any store loads).
import { SPLIT_PANE } from "./lib/split-view-env";
// Before any schema is used: no eval probe for the CSP to block (lib/zod-jitless.ts).
import "./lib/zod-jitless";
// Split view: only the side you clicked last plays sound. Installed before anything can start a sound.
import "./lib/split-sound-gate";
import { followSavedSettings } from "./lib/follow-saved-settings";
import { preloadSharedBrowserKeys } from "./lib/shared-browser-keys";
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { App, AppRecoveryBoundary } from "./App";
import { startKeepAlive } from "./lib/keep-alive";
import { installCsrfFetchShim } from "./lib/csrf-fetch";
import { registerPreloadErrorRecovery } from "./lib/browser-runtime";
import { initializeLocalization } from "./localization/i18n";
import { LocalizationProvider } from "./localization/LocalizationProvider";
import { shownMariAppearancePack, useUIStore } from "./stores/ui.store";
import { mariAssetUrls } from "./lib/mari-work-animations";
import { queryClient } from "./lib/query-client";
import { APP_VERSION } from "@marinara-engine/shared";
import { formatRuntimeBuild } from "./lib/runtime-build";
import { registerClientRuntimeDiagnostics } from "./lib/client-runtime-diagnostics";
import { isIosWebKitBrowser } from "./lib/generation-stream-policy";
import { installUiCheckHook } from "./lib/ui-check-hook";
import { installBootOmnibarShortcut } from "./lib/omnibar-key-buffer";
import { installKeyboardDetection } from "./lib/hardware-keyboard";
import "@fontsource/gloock/400.css";
import "@fontsource-variable/figtree";
import "./styles/globals.css";
import { prepareLiveRegion } from "./lib/live-announcer";
import { installChatModalFlag } from "./lib/root-flags";
import { matchesMediaQuery } from "./hooks/use-match-media";
import { BUILD_COMMIT, IS_DEV_BUILD, RUNS_ON_PHONE } from "./lib/build-flags";

// Installed capability clients can outlive the Engine build that produced
// them. Older Conversation-game bundles contain classic JSX output that reads
// React from the global scope, so expose the host runtime before any package
// client is imported.
Object.assign(globalThis, { React, ReactDOM });

registerClientRuntimeDiagnostics(formatRuntimeBuild(APP_VERSION, BUILD_COMMIT));
installUiCheckHook();
// Ctrl+K before the app has drawn still opens Search, with what you type after it (QC Nov 22 K17).
installBootOmnibarShortcut();
// Phones and tablets: Home's stars hold still (battery). Set once before the first render, because the
// media query alone missed iPads with a keyboard or trackpad attached (they report hover and a fine pointer).
if (
  isIosWebKitBrowser(navigator.userAgent, navigator.platform, navigator.maxTouchPoints) ||
  /Android|Mobi/u.test(navigator.userAgent) ||
  matchesMediaQuery("(hover: none) and (pointer: coarse)")
) {
  document.documentElement.dataset.marinaraTouchDevice = "true";
  // Settings shows its Shortcuts tab on a tablet once a keyboard shows up (lib/hardware-keyboard.ts).
  installKeyboardDetection();
}
// Prevent Chrome/Edge from sleeping this tab
if (!SPLIT_PANE) startKeepAlive();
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
// Things to try: notices tasks the app itself can see (tabs, a split, a font), wherever they happen.
scheduleAfterFirstLoad(() => {
  void import("./lib/things-to-try-watch").then(({ watchThingsToTry }) => watchThingsToTry());
  // Guide quests: an Explorer achievement the moment a quest finishes its group, wherever it was finished.
  void import("./lib/guide-quests-awards").then(({ watchGuideQuestAwards }) => watchGuideQuestAwards());
});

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

/** public/sw.js, which shows message notifications where a page may not. Vite's dev server runs without it. */
function registerServiceWorker() {
  if (IS_DEV_BUILD || !("serviceWorker" in navigator)) return;
  scheduleAfterFirstLoad(() => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // The app works without it.
    });
  });
}

async function renderApplication() {
  // Preferences saved in browser storage that follow you (What's new seen, tours, Home widgets...): taken from the
  // server before the first paint, alongside the language load (lib/shared-browser-keys.ts).
  const sharedKeysReady = SPLIT_PANE ? null : preloadSharedBrowserKeys();
  const requestedLanguage = useUIStore.getState().language;
  const activeLanguage = await initializeLocalization(requestedLanguage);
  await sharedKeysReady;
  if (activeLanguage !== requestedLanguage) {
    useUIStore.getState().setLanguage(activeLanguage);
  }

  // Settings changed in another window of the Engine (split view's other side, another tab) apply here too.
  followSavedSettings();

  // Split view's second side: open the page it was made for before the first paint.
  if (SPLIT_PANE) {
    try {
      (await import("./components/overhaul/SplitView")).startSplitPane();
    } catch {
      /* the frame still shows the app */
    }
  }

  // The screen reader announcements' live region exists before the first one (lib/live-announcer.ts).
  prepareLiveRegion();

  // A modal dialog inside a chat hides the chat's other windows (globals.css, lib/root-flags.ts).
  installChatModalFlag();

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

  // The main window looks after the service worker; the split view's second side does not. The phone app leaves the
  // worker out: a web view shows no notifications.
  if (!SPLIT_PANE && !RUNS_ON_PHONE) registerServiceWorker();
}

void renderApplication();
