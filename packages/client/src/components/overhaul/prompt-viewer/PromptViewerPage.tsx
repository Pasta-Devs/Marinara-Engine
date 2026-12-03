// ──────────────────────────────────────────────
// Prompt viewer page (its own tab)
//
// kolache's AIO Prompt Viewer and Editor, built in: pick a preset, lorebooks,
// characters and a persona, see them assemble in the order the engine sends
// them, and edit any piece in place. The console itself is plain DOM code
// (prompt-viewer-console.ts); this page gives it a place in the layout, the
// app's dialogs, the open chat, and refreshes the app's editors after a save.
// ──────────────────────────────────────────────
import { useEffect, useRef } from "react";
import { queryClient } from "../../../lib/query-client";
import { showChoiceDialog } from "../../../lib/app-dialogs";
import { useChatStore } from "../../../stores/chat.store";
import { useOverhaulStore } from "../../../stores/overhaul.store";
import { usePlaceHistory } from "../place-history";
import { followedOpenChat } from "./followed-chat";
import {
  configurePromptViewer,
  mountPromptViewer,
  requestPromptViewerClose,
  unmountPromptViewer,
} from "./prompt-viewer-console";
import { setPromptViewerCloseGuard } from "./close-guard";
import "./prompt-viewer.css";

/** Which of the app's cached lists a write to `path` (under /api) changes. */
function queryRootsFor(path: string): string[] {
  if (path.startsWith("/prompts")) return ["presets"];
  if (path.startsWith("/lorebooks")) return ["lorebooks"];
  if (path.startsWith("/characters")) return ["characters", "personas"];
  return [];
}

/** The open chat, or with none on screen (after Home) the chat tab you were on last. */
function openOrLastChat() {
  const { entries, index } = usePlaceHistory.getState();
  return followedOpenChat(
    useChatStore.getState().activeChatId,
    useOverhaulStore
      .getState()
      .tabs.filter((tab) => tab.kind === "chat")
      .map((tab) => tab.id),
    entries.slice(0, index + 1).flatMap((place) => (place?.kind === "chat" ? [place.id] : [])),
  );
}

let configured = false;
function configureOnce() {
  if (configured) return;
  configured = true;
  configurePromptViewer({
    activeChatId: () => openOrLastChat().id,
    openChatViaTab: () => openOrLastChat().viaTab,
    invalidate: (path: string) => {
      for (const root of queryRootsFor(path)) void queryClient.invalidateQueries({ queryKey: [root] });
    },
    choice: (options: Parameters<typeof showChoiceDialog>[0]) => showChoiceDialog(options),
  });
  // Closing the tab with unsaved edits asks first (Save / Revert / Stay).
  setPromptViewerCloseGuard(requestPromptViewerClose);
}

export function PromptViewerPage() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    configureOnce();
    mountPromptViewer(host);
    // The title bar's height places the Inspect / Summaries / Settings views under it.
    const bar = host.querySelector<HTMLElement>(".kaio-titlebar");
    const observer = bar
      ? new ResizeObserver(() => host.style.setProperty("--kaio-titlebar-h", `${bar.offsetHeight}px`))
      : null;
    if (bar) observer?.observe(bar);
    return () => {
      observer?.disconnect();
      unmountPromptViewer();
    };
  }, []);
  // A solid sheet, painted like the theme's Library tables (as Docs is): a see-through theme's backdrop (MARI to the
  // Moon's graph paper) made Sources, the prompt and the editor hard to read (owner, Dec 3).
  return <div ref={hostRef} className="ov-prompt-viewer ov-table-wrap" data-component="PromptViewer" />;
}
