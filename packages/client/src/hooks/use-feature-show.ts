// ──────────────────────────────────────────────
// "Show me" for a feature finder entry (lib/feature-finder.ts): runs the entry's first step
// (start a roleplay on Use a Profile, open a Library page or a setting, a chat tool) or opens
// its guide. Used by the "Coming from SillyTavern" guide's Show me links.
// ──────────────────────────────────────────────
import { useCallback } from "react";
import { JOBS_PAGE_ID } from "../components/connections/JobsPage";
import { featureShowStep, findFeature, type FeatureStep } from "../lib/feature-finder";
import { requestChatPeekPrompt, requestChatSettingsSectionOpen } from "../lib/chat-floating-ui-events";
import { executeStateNavigation } from "../lib/state-navigation";
import { useChatStore } from "../stores/chat.store";
import { useUIStore } from "../stores/ui.store";
import { useStartNewChatMode } from "./use-start-new-chat-mode";

/** Runs one feature step. False when it can't run here (a chat tool with no chat open). */
export function useRunFeatureStep() {
  const startNewChatMode = useStartNewChatMode();
  return useCallback(
    (step: FeatureStep): boolean => {
      const chatId = useChatStore.getState().activeChatId;
      switch (step.kind) {
        case "docs":
          useUIStore.getState().openModal("docs-viewer", { initialDoc: step.path });
          return true;
        case "start-chat":
          if (step.profile) useChatStore.getState().setShouldOpenWizardInShortcutMode(true);
          void startNewChatMode(step.mode).catch(() => undefined);
          return true;
        case "target":
          return executeStateNavigation(step.target);
        case "jobs":
          executeStateNavigation({ kind: "panel", panel: "connections" });
          useUIStore.getState().openConnectionDetail(JOBS_PAGE_ID);
          return true;
        case "chat-tool":
          if (!chatId) return false;
          // ST-9: from Docs (or any page in front of the chat) the chat comes forward first, or the tool
          // opens in the hidden chat. Two frames let the chat view take over before it hears the request.
          executeStateNavigation({ kind: "chat", chatId });
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (step.tool === "peek-prompt") requestChatPeekPrompt(chatId);
              else requestChatSettingsSectionOpen(chatId, step.tool);
            }),
          );
          return true;
      }
    },
    [startNewChatMode],
  );
}

export function useFeatureShow() {
  const runStep = useRunFeatureStep();
  return useCallback(
    (featureId: string): boolean => {
      const feature = findFeature(featureId);
      if (!feature) return false;
      const chatId = useChatStore.getState().activeChatId;
      return runStep(featureShowStep(feature, !!chatId));
    },
    [runStep],
  );
}
