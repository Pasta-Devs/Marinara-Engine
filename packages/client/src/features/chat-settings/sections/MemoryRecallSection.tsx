import { type Chat, type ChatMode, type GroupChatMode } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";
import { lazy, Suspense, useId } from "react";
import { SETTINGS_BUTTON_CLASS, SettingsSwitch } from "../../../components/panels/settings/SettingControls";
import { cn } from "../../../lib/utils";
import { Brain } from "lucide-react";
import { ChatSettingsSection } from "../ChatSettingsSection";

// Advanced Memory's settings are large and show only in this section's body: they load with it, not with Chat
// settings (panel 4 #12).
const AdvancedMemorySettings = lazy(() =>
  import("../../../components/chat/AdvancedMemorySettings").then((module) => ({
    default: module.AdvancedMemorySettings,
  })),
);
const AdvancedMemoryInspector = lazy(() =>
  import("../../../components/chat/AdvancedMemoryInspector").then((module) => ({
    default: module.AdvancedMemoryInspector,
  })),
);

interface MemoryRecallSectionProps {
  /** Its place in the list (CHAT_SETTINGS_ORDER.memoryRecall): with Memory, not after the last section. */
  order: number;
  chat: Chat;
  metadata: Record<string, any>;
  chatMode: ChatMode;
  isConversation: boolean;
  isRoleplayMode: boolean;
  isGame: boolean;
  /** Required, not optional: the "memory-recall" link opens this section in Roleplay and Game. */
  initialSection: string | null | undefined;
  groupChatMode: GroupChatMode;
  chatCharIds: string[];
  charNameMap: Map<string, string>;
  memoryView: "advanced" | "standard" | null;
  setMemoryView: React.Dispatch<React.SetStateAction<"advanced" | "standard" | null>>;
  advancedMemoryAvailable: boolean;
  advancedMemoryEnabled: boolean;
  advancedMemoryNeedsReview: boolean;
}

export function MemoryRecallSection({
  order,
  chat,
  metadata,
  chatMode,
  isConversation,
  isRoleplayMode,
  isGame,
  initialSection,
  groupChatMode,
  chatCharIds,
  charNameMap,
  memoryView,
  setMemoryView,
  advancedMemoryAvailable,
  advancedMemoryEnabled,
  advancedMemoryNeedsReview,
}: MemoryRecallSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const updateMeta = useUpdateChatMetadata();
  const advancedMemoryAttentionId = useId();
  const renderMemoryRecallControls = (defaultOn: boolean) => {
    const effectiveValue =
      !advancedMemoryEnabled &&
      (metadata.enableMemoryRecall !== undefined ? metadata.enableMemoryRecall === true : defaultOn);
    return (
      <div className="space-y-2">
        <SettingsSwitch
          label={localizeUi("ui.chat.chatsettingsdrawer.enableMemoryRecall")}
          // Where Advanced Memory Recall is offered too, the two are either/or: turning one on turns the other off (p2-02).
          description={localizeUi(
            advancedMemoryAvailable
              ? "chat.memoryRecall.enableEitherOrDescription"
              : "ui.chat.chatsettingsdrawer.recallRelevantFragmentsFromEarlierInThisChatAnd",
          )}
          checked={effectiveValue}
          onChange={(enableMemoryRecall) => updateMeta.mutate({ id: chat.id, enableMemoryRecall })}
          labelPosition="start"
          className={cn(
            "justify-between rounded-md px-3 py-2.5 text-left",
            effectiveValue
              ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
              : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
          )}
          labelClassName="text-[0.6875rem] font-medium"
        />
        {effectiveValue && (
          <SettingsSwitch
            label={localizeUi("chat.memoryRecall.wholeChat.label")}
            description={localizeUi("chat.memoryRecall.wholeChat.description")}
            checked={metadata.enableMemoryRecallWholeChat === true}
            onChange={(enableMemoryRecallWholeChat) => updateMeta.mutate({ id: chat.id, enableMemoryRecallWholeChat })}
            labelPosition="start"
            className={cn(
              "justify-between rounded-md px-3 py-2.5 text-left",
              metadata.enableMemoryRecallWholeChat === true
                ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30"
                : "bg-[var(--secondary)] hover:bg-[var(--accent)]",
            )}
            labelClassName="text-[0.6875rem] font-medium"
          />
        )}
        {advancedMemoryAvailable && (
          <Suspense fallback={null}>
            <AdvancedMemorySettings
              chatId={chat.id}
              metadataSettings={metadata.advancedMemory}
              gameMode={isGame}
              individual={!isGame && groupChatMode === "individual"}
              characters={chatCharIds.map((id) => ({ id, name: charNameMap.get(id) ?? id }))}
              hasHistory={!!chat.lastMessageAt}
            />
          </Suspense>
        )}
        <button
          type="button"
          onClick={() =>
            setMemoryView((current) =>
              advancedMemoryEnabled ? (current === "advanced" ? null : "advanced") : "standard",
            )
          }
          className={cn(SETTINGS_BUTTON_CLASS, "ov-hit-y relative disabled:opacity-50")}
          aria-expanded={advancedMemoryEnabled ? memoryView === "advanced" : undefined}
          aria-describedby={advancedMemoryEnabled && advancedMemoryNeedsReview ? advancedMemoryAttentionId : undefined}
        >
          <Brain size="0.75rem" />
          {localizeUi("ui.chat.chatsettingsdrawer.accessMemoriesForThisChat")}
          {advancedMemoryEnabled && advancedMemoryNeedsReview && (
            // The theme's accent held steady marks scenes that need attention.
            <span
              data-advanced-memory-attention
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--marinara-app-accent-static)]"
            />
          )}
        </button>
        {advancedMemoryEnabled && advancedMemoryNeedsReview && (
          <span id={advancedMemoryAttentionId} className="sr-only">
            {localizeUi("chat.advancedMemory.fix.scenesNeedAttention")}
          </span>
        )}
        {advancedMemoryEnabled && memoryView === "advanced" && (
          <Suspense fallback={null}>
            <AdvancedMemoryInspector
              chatId={chat.id}
              individual={!isGame && groupChatMode === "individual"}
              characters={chatCharIds.map((id) => ({ id, name: charNameMap.get(id) ?? id }))}
            />
          </Suspense>
        )}
      </div>
    );
  };
  return (
    <ChatSettingsSection
      id={`${chatMode}-memory-recall`}
      style={{ order }}
      // Only Roleplay and Game open on the memory-recall link; Conversation never did.
      forceOpen={isConversation ? undefined : initialSection === "memory-recall"}
      label={localizeUi("ui.chat.chatsettingsdrawer.memoryRecall")}
      icon={<Brain size="0.875rem" />}
      help={localizeUi(
        isRoleplayMode
          ? "chat.advancedMemory.recallHelp"
          : "ui.chat.chatsettingsdrawer.whenEnabledRelevantFragmentsFromThisChatAreAutomatically",
      )}
    >
      {/* Conversation recalls by default; Roleplay and Game only during an active scene. */}
      {renderMemoryRecallControls(isConversation ? true : metadata.sceneStatus === "active")}
    </ChatSettingsSection>
  );
}
