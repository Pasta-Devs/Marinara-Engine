import { Component, Suspense, memo, useEffect, useLayoutEffect, useRef, type ErrorInfo, type ReactNode } from "react";
import { runBackgroundPreloadNow, scheduleBackgroundPreload } from "../../lib/background-preload";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { professorMariChatsQuery } from "../../hooks/use-chats";

import {
  DEFAULT_COMMAND_CENTER_SESSION_STATE,
  isApplePlatform,
  isAskMariShortcut,
  isOmnibarShortcut,
  readCommandCenterSessionState,
  writeCommandCenterSessionState,
} from "../../lib/command-center";
import { openProfessorMariChatPage } from "../../lib/state-navigation";
import {
  askMariKeyStaysInField,
  isShortcutsHelpKey,
  shortcutKeyTypesText,
  takesLetterKeys,
} from "../../lib/keyboard-shortcuts";
import { captureMariFieldDraft } from "../../hooks/use-mari-editor-fields";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { parseOmnibarScope } from "../../lib/omnibar-scope";
import {
  consumeProfessorMariOpenRequest,
  PROFESSOR_MARI_OPEN_EVENT,
  requestProfessorMariOpen,
  type ProfessorMariOpenDetail,
} from "../../lib/professor-mari-open";
import { useMariAppearancePack, useMariPackUnlocks } from "../../hooks/use-mari-appearance-pack";
import { useMariPresence } from "../../hooks/use-mari-presence";
import { warmMariSprite } from "../../lib/mari-sprite-ready";
import { mariAssetUrls } from "../../lib/mari-work-animations";
import { preloadedLazy } from "../../lib/preloaded-lazy";
import { startOmnibarKeyBuffer, stopOmnibarKeyBuffer, takeBootOmnibarOpenRequest } from "../../lib/omnibar-key-buffer";
import { useUIStore } from "../../stores/ui.store";

// The dialog carries the whole Command Center (search, browse, Mari panes), so it
// stays out of the eager app shell chunk until the user actually opens it.
// Preloaded at idle below; rendered directly once loaded, so the first open skips React's Suspense throttle.
const GlobalOmnibarDialog = preloadedLazy(() => import("./GlobalOmnibar").then((module) => module.GlobalOmnibarDialog));

/**
 * The Command Center session (pane, selected result, query) is persisted, so a
 * render failure in one pane would otherwise reappear on every open and take the
 * whole app down with it. Contain the failure to the panel, show what broke, and
 * drop the persisted session so the next open starts clean.
 */
class OmnibarErrorBoundary extends Component<
  { onClose: () => void; children: ReactNode },
  { error: unknown; hasError: boolean }
> {
  state: { error: unknown; hasError: boolean } = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("[GlobalOmnibar] Unhandled render error", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return <OmnibarErrorPanel error={this.state.error} onClose={this.props.onClose} />;
  }
}

function OmnibarErrorPanel({ error, onClose }: { error: unknown; onClose: () => void }) {
  const { t } = useTranslation();
  const message = error instanceof Error ? error.message : String(error);
  // Clear the saved session here, not in componentDidCatch: the crashed dialog's unmount effect flushes
  // its session after componentDidCatch runs, and this panel's mount effect runs after that flush.
  useEffect(() => {
    writeCommandCenterSessionState(DEFAULT_COMMAND_CENTER_SESSION_STATE);
  }, []);
  return (
    <div
      role="alertdialog"
      aria-label={t("commandCenter.error.title", "Search could not open")}
      className="fixed inset-0 z-(--mari-layer-omnibar) flex items-start justify-center bg-black/55 p-4 backdrop-blur-sm sm:pt-[10vh]"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl">
        <h2 className="text-base font-semibold">{t("commandCenter.error.title", "Search could not open")}</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          {t("commandCenter.error.description", "Its saved state was cleared. Opening it again should work.")}
        </p>
        <p className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-2 text-sm">{message}</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--primary)] px-3 text-sm font-semibold text-[var(--primary-foreground)] sm:min-h-9"
        >
          {t("commandCenter.error.close", "Close")}
        </button>
      </div>
    </div>
  );
}

/** Memo: no props; the shell drawing again for each chat it shows leaves it alone. */
export const GlobalOmnibar = memo(function GlobalOmnibar() {
  const open = useUIStore((state) => state.omnibarOpen);
  const setOpen = useUIStore((state) => state.setOmnibarOpen);
  // This host is mounted for the whole session while the dialog below it is
  // not, so the heartbeat lives here. Without it Professor Mari's state dies
  // with the dialog and a task that finishes after a close is never noticed.
  // The top-bar edge glow (useMariEdgeGlow) reads the same query.
  useMariPresence();

  // Fetch the dialog's code in the background (tier 1: after the first tap has settled, lib/background-preload),
  // so the first ⌘K opens without waiting on the network. A failed preload is retried by the real open.
  // The split view's second side skips it (tier 1 doesn't run there); ⌘K in it loads on demand.
  const queryClient = useQueryClient();
  useEffect(() => {
    scheduleBackgroundPreload("omnibar", () =>
      GlobalOmnibarDialog.preload()
        // Search's Continue row lists her last conversation; fetched now it is there on the first open
        // instead of pushing the rows down once it arrives (QC Nov 14 #3).
        .then(() => queryClient.prefetchQuery(professorMariChatsQuery))
        .then(() => import("./GlobalOmnibar"))
        // Her pane's code too, so the first ⌘J does not fetch and run it before her chat can load.
        .then((module) => module.OmnibarMariPane.preload()),
    );
    // Also on the first sign of a person at the keyboard or mouse, not only in the queue's turn: a busy start
    // never settles before the first Ctrl+K (QC Nov 21 A11Y10). On touch screens a finger also sends pointer
    // moves on every tap, so there only a key counts. Runs once, whichever comes first.
    const touch = window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      window.removeEventListener("pointermove", once);
      window.removeEventListener("keydown", once);
      runBackgroundPreloadNow("omnibar");
    };
    if (!touch) window.addEventListener("pointermove", once, { passive: true });
    window.addEventListener("keydown", once);
    return () => {
      window.removeEventListener("pointermove", once);
      window.removeEventListener("keydown", once);
    };
  }, [queryClient]);

  // M16 tier 2: once the page has loaded, warm the selected pack's omnibar sprites at idle, so the
  // first ⌘K, ⌘J or pull shows Mari at once. Only this pack; a switch warms the new one (its tier 1
  // sprites come from the Home <img> tags themselves).
  const pack = useMariAppearancePack();
  useMariPackUnlocks();
  useEffect(() => {
    // Decoded, not just fetched: a sheet counts as drawn only once it is decoded (mari-sprite-ready).
    // In the background queue (tier 1), so the pictures don't compete with the first tap's own loads.
    const urls = mariAssetUrls(pack, 2);
    if (urls.length)
      scheduleBackgroundPreload(`mari-sprites:${urls[0]}`, () => Promise.all(urls.map((url) => warmMariSprite(url))));
  }, [pack]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const ui = useUIStore.getState();
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      // On a Mac or an iPad, Ctrl works too while nothing is being typed in, for people who switch between a PC and an
      // Apple keyboard (QC panel 3, p6-18). In a text box Ctrl+K stays the box's "delete to end of line".
      const appleCtrlAlias = isApplePlatform() && !shortcutKeyTypesText(event);
      if (isOmnibarShortcut(event) || (appleCtrlAlias && isOmnibarShortcut(event, false))) {
        // L8: ⌘K opens on top of any dialog or the game setup wizard. While the
        // omnibar is open, a dialog opened above it (a confirm from Mari, say)
        // keeps the keyboard: ⌘K there does not close the omnibar beneath it.
        const dialog = event.target instanceof Element ? event.target.closest('[aria-modal="true"]') : null;
        if (ui.omnibarOpen && dialog && !dialog.closest('[data-component="GlobalOmnibar"]')) return;
        event.preventDefault();
        if (!ui.omnibarOpen) {
          captureMariFieldDraft();
          // Keys typed before the search field exists go into it, not to the page (A11Y10).
          startOmnibarKeyBuffer();
        }
        setOpen(!ui.omnibarOpen);
      } else if (
        (isAskMariShortcut(event) || (appleCtrlAlias && isAskMariShortcut(event, false))) &&
        !ui.omnibarOpen &&
        !askMariKeyStaysInField(event)
      ) {
        // M18: ⌘J opens Mari with this screen's context, over any dialog like ⌘K (L8). #9129: not while a
        // field is being typed in - there Ctrl+J is the IME's own key (SKK's on switch), so the field keeps it.
        event.preventDefault();
        // New layout: ⌘J opens her full chat page; her head and ⌘↵ in Search open the small window.
        if (openProfessorMariChatPage()) return;
        captureMariFieldDraft();
        requestProfessorMariOpen();
      } else if (
        isShortcutsHelpKey(event) &&
        !ui.omnibarOpen &&
        // A `Modal` (a confirm dialog, say) does not set `ui.modal`, so check
        // the overlay registry too.
        !ui.modal &&
        !isModalOverlayOpen() &&
        // A package shadow root retargets the event to its host; the path retains its editor.
        !event.composedPath().some(takesLetterKeys)
      ) {
        event.preventDefault();
        ui.openModal("keyboard-shortcuts");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  useEffect(() => {
    const openProfessorMari = (event: Event) => {
      const request = (event as CustomEvent<ProfessorMariOpenDetail>).detail;
      if ((request.destination ?? "omnibar") !== "omnibar") return;
      // M9: a request that brings nothing stays pending for the dialog, which arrives with the
      // context of the screen it opens over.
      if (request.context || request.draft) consumeProfessorMariOpenRequest("omnibar");
      if (!useUIStore.getState().omnibarOpen) {
        const current = readCommandCenterSessionState();
        writeCommandCenterSessionState({
          ...current,
          pane: "mari",
          mariHandoff: request.context
            ? {
                status: "pending",
                context: request.context,
                // A scope prefix like "faq:" is omnibar search syntax, not part
                // of the message text — strip it before it lands in the composer.
                draft: parseOmnibarScope(request.draft ?? request.context.query ?? "").query,
                submitDraft: request.submitDraft,
              }
            : current.mariHandoff,
        });
      }
      setOpen(true);
    };
    window.addEventListener(PROFESSOR_MARI_OPEN_EVENT, openProfessorMari);
    return () => window.removeEventListener(PROFESSOR_MARI_OPEN_EVENT, openProfessorMari);
  }, [setOpen]);

  // Opened another way (the top bar's Search, a pull): same buffering. Closed before it showed: give keys back.
  // Ctrl+K pressed before this mounted (main.tsx's boot listener, K17): open now, and keep the key buffer it
  // started running, so what was typed after it lands in the field.
  const bootChecked = useRef(false);
  useLayoutEffect(() => {
    if (!bootChecked.current) {
      bootChecked.current = true;
      if (takeBootOmnibarOpenRequest() && !open) {
        setOpen(true);
        return;
      }
    }
    // The store, not this render's `open`: right after the boot request opened Search, an effect re-run that still
    // saw the old `open` stopped the buffer and the restart dropped every key typed so far (QC panel 3 AX9: the
    // first letters of a cold Ctrl+K went missing).
    if (open || useUIStore.getState().omnibarOpen) startOmnibarKeyBuffer();
    else stopOmnibarKeyBuffer();
  }, [open, setOpen]);

  if (!open) return null;
  return (
    <OmnibarErrorBoundary key="omnibar" onClose={() => setOpen(false)}>
      <Suspense fallback={null}>
        <GlobalOmnibarDialog onClose={() => setOpen(false)} />
      </Suspense>
    </OmnibarErrorBoundary>
  );
});
