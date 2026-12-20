import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useState, type ComponentProps } from "react";
import { preloadedLazy } from "../../lib/preloaded-lazy";
import type { SpriteSide } from "@marinara-engine/shared";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { ChevronUp, ChevronDown, Download, Layers, ListChecks, Trash2, X } from "lucide-react";
import type { PeekPromptData } from "./chat-area.types";
import type { LocalSpriteVisualSettings } from "./local-sprite-visual-settings";
import type { AvatarLayoutControls } from "./AvatarLayoutSettings";
import { cn } from "../../lib/utils";
import { Modal } from "../ui/Modal";
import {
  NEUTRAL_PANEL_SHELL,
  SHEET_BUTTON_SECONDARY,
  SHEET_CHOICE_GROUP_CLASS,
  SHEET_CHOICE_ROW_CLASS,
} from "../ui/neutral-surface-styles";
import { type ChatToolbarFloatingPanelAnchor } from "./ChatToolbarControls";
import { FloatingWindow } from "../ui/FloatingWindow";
import { PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import {
  CHAT_SETTINGS_WINDOW_ID,
  isPhoneWindowLayout,
  useFloatingWindowStore,
} from "../../stores/floating-window.store";
import { getDrawerWindowId } from "../../lib/floating-window-layout";
import { isPresetVariablesShortcut, shortcutKeyTypesText } from "../../lib/keyboard-shortcuts";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { useUIStore } from "../../stores/ui.store";
import { usePresetFull } from "../../hooks/use-presets";
import { getChatSettingsWindowProps } from "./chat-settings-window";
import { ChatBranchGraphWindow } from "./ChatBranchGraphWindow";
import { parseChatMetadata } from "../../lib/chat-display";
import { useHostHasDetachedDrawers } from "../ui/drawer-host";
import { useRoleplaySheetStore } from "../../stores/roleplay-sheet.store";
import { Spinner } from "../ui/Spinner";

// Renders straight away once its code is in. A plain lazy component suspends on its first render even
// when its code already loaded, so the loading pane showed for a moment on every first open.
const ChatSettingsDrawer = preloadedLazy(() =>
  import("../../features/chat-settings/ChatSettingsDrawer").then((module) => module.ChatSettingsDrawer),
);
let chatSettingsDrawerLoaded = false;

export function preloadChatSettingsDrawer() {
  return ChatSettingsDrawer.preload().then((component) => {
    chatSettingsDrawerLoaded = true;
    return component;
  });
}

/** Fetches Chat settings' code in the background once a chat opens, so opening it never waits on it. */
function preloadChatSettingsDrawerWhenIdle() {
  if (chatSettingsDrawerLoaded) return () => undefined;
  const run = () => void preloadChatSettingsDrawer().catch(() => undefined);
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 2_500 });
    return () => window.cancelIdleCallback(id);
  }
  const timer = window.setTimeout(run, 600);
  return () => window.clearTimeout(timer);
}

// The loading pane and the drawer that replaces it share one entrance: the drawer picks the entrance up
// where the loading pane left it instead of fading in again from nothing.
let chatSettingsEnterStartedAt = 0;
// Matches the 0.3 s message-in entrance: an older start than that only means the fade is already done.
const CHAT_SETTINGS_ENTER_MS = 300;
function markChatSettingsEnterStart() {
  const startedAt = performance.now();
  chatSettingsEnterStartedAt = startedAt;
  // A loading pane closed before the drawer arrived must not leave its start time for the next open.
  // React unmounts the pane before the drawer's layout effect reads the time in the same commit, so
  // clear it only after that commit, and only if nothing has used or replaced it.
  return () => {
    queueMicrotask(() => {
      if (chatSettingsEnterStartedAt === startedAt) chatSettingsEnterStartedAt = 0;
    });
  };
}
/** Rendered beside the drawer: when it replaces the loading pane, its window carries the entrance on. */
function ContinueChatSettingsEnter() {
  useLayoutEffect(() => {
    if (!chatSettingsEnterStartedAt) return;
    const elapsed = Math.min(
      CHAT_SETTINGS_ENTER_MS,
      Math.max(0, Math.round(performance.now() - chatSettingsEnterStartedAt)),
    );
    chatSettingsEnterStartedAt = 0;
    // Set on the drawer's own window, not as a variable on <html>, which would restyle the whole page.
    for (const element of document.querySelectorAll<HTMLElement>(".mari-cs-enter.animate-message-in")) {
      if (!element.style.animationDelay) element.style.animationDelay = `-${elapsed}ms`;
    }
  }, []);
  return null;
}

const ChatSetupWizard = lazy(async () => {
  const module = await import("./ChatSetupWizard");
  return { default: module.ChatSetupWizard };
});

const PeekPromptModal = lazy(async () => {
  const module = await import("./PeekPromptModal");
  return { default: module.PeekPromptModal };
});

// Game Mode's character sheet brings Game Mode's screen with it, so it loads only once a sheet opens.
const RoleplayRulesetSheet = lazy(async () => {
  const module = await import("./RoleplayRulesetSheet");
  return { default: module.RoleplayRulesetSheet };
});

const ChoiceSelectionModal = lazy(async () => {
  const module = await import("../presets/ChoiceSelectionModal");
  return { default: module.ChoiceSelectionModal };
});

type ChatData = ComponentProps<typeof ChatSettingsDrawer>["chat"];
export type ChatFloatingPanelAnchor = ChatToolbarFloatingPanelAnchor;
export type ChatSettingsInitialSection = ComponentProps<typeof ChatSettingsDrawer>["initialSection"];
export type ChatSettingsTools = NonNullable<ComponentProps<typeof ChatSettingsDrawer>["chatTools"]>;

type SharedSceneSettingsProps = {
  spriteArrangeMode: boolean;
  onToggleSpriteArrange: () => void;
  onResetSpritePlacements: () => void;
  onResetSpriteCharacterVisualSettings?: (characterId: string) => void;
  onSpriteSideChange: (side: SpriteSide, characterId?: string) => void;
  spriteVisualSettings?: LocalSpriteVisualSettings;
  onSpriteVisualSettingsChange?: (patch: Partial<LocalSpriteVisualSettings>) => void;
  /** The Avatars drawer's controls, in chats whose stage can show avatars. */
  avatarLayout?: AvatarLayoutControls;
};

type DeleteDialogProps = {
  messageId: string | null;
  canDeleteSwipe: boolean;
  canDeleteOtherSwipes: boolean;
  activeSwipeIndex: number;
  swipeCount: number;
  onConfirm: () => void;
  onDeleteSwipe: () => void;
  onDeleteOtherSwipes: () => void;
  onDeleteMore: () => void;
  onClose: () => void;
};

function DeleteConfirmationDialog({
  messageId,
  canDeleteSwipe,
  canDeleteOtherSwipes,
  activeSwipeIndex,
  swipeCount,
  onConfirm,
  onDeleteSwipe,
  onDeleteOtherSwipes,
  onDeleteMore,
  onClose,
}: DeleteDialogProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={!!messageId}
      onClose={onClose}
      title={t("chat.delete.dialog.title")}
      pullToClose={false}
      closeButtonClassName="max-sm:hidden"
      width="max-w-sm"
      panelClassName="mari-chat-style-surface mari-chat-action-panel"
      chatFloatingPanel
    >
      <p className="mb-4 text-sm leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
        {t("chat.delete.dialog.description")}
      </p>
      <div className="flex flex-col gap-2" data-component="MessageDeleteActions">
        <div className={SHEET_CHOICE_GROUP_CLASS}>
          {canDeleteSwipe && (
            <button type="button" onClick={onDeleteSwipe} className={SHEET_CHOICE_ROW_CLASS}>
              <Layers size="0.8rem" />
              <span>
                {t("chat.delete.dialog.swipe", {
                  current: activeSwipeIndex + 1,
                  total: swipeCount,
                })}
              </span>
            </button>
          )}
          {canDeleteOtherSwipes && (
            <button type="button" onClick={onDeleteOtherSwipes} className={SHEET_CHOICE_ROW_CLASS}>
              <Layers size="0.8rem" />
              <span>{t("chat.delete.dialog.otherSwipes")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onConfirm}
            className={`${SHEET_CHOICE_ROW_CLASS} font-semibold text-[var(--destructive)]`}
          >
            <Trash2 size="0.8rem" />
            <span>{t("chat.delete.dialog.message")}</span>
          </button>
          <button type="button" onClick={onDeleteMore} className={SHEET_CHOICE_ROW_CLASS}>
            <ListChecks size="0.8rem" />
            <span>{t("chat.delete.dialog.more")}</span>
          </button>
        </div>
        <button type="button" onClick={onClose} className={SHEET_BUTTON_SECONDARY}>
          <span>{t("chat.delete.dialog.cancel")}</span>
        </button>
      </div>
    </Modal>
  );
}

type MultiSelectBarProps = {
  open: boolean;
  selectedCount: number;
  /** A delete selection passes onDelete; a range-export selection passes onExport and never changes the chat. */
  onDelete?: () => void;
  onExport?: () => void;
  /** Shown instead of the count until a message is picked, in a range-export selection. */
  hint?: string;
  onCancel: () => void;
  onUnselectAll: () => void;
  onSelectAllAbove: () => void;
  onSelectAllBelow: () => void;
};

function MultiSelectBar({
  open,
  selectedCount,
  onDelete,
  onExport,
  hint,
  onCancel,
  onUnselectAll,
  onSelectAllAbove,
  onSelectAllBelow,
}: MultiSelectBarProps) {
  const { t } = useTranslation();
  const deleting = open && !!onDelete;
  // Tints the message selection in the danger colour while picking messages to delete.
  useEffect(() => {
    if (!deleting) return;
    const root = document.documentElement;
    root.dataset.messageDeleteSelect = "";
    return () => {
      delete root.dataset.messageDeleteSelect;
    };
  }, [deleting]);
  if (!open) return null;

  return (
    <div
      data-component="MessageMultiSelectBar"
      className={cn(
        NEUTRAL_PANEL_SHELL,
        "mari-chat-style-surface mari-chat-action-panel mari-chrome-token-scope fixed bottom-[max(1rem,var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] left-1/2 z-50 flex w-[min(30rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col gap-2 p-3",
      )}
    >
      <span className="text-center text-xs font-medium text-[var(--marinara-chat-chrome-panel-muted)]">
        {hint && selectedCount === 0 ? hint : t("chat.delete.selection.count", { count: selectedCount })}
      </span>
      <div className="grid grid-cols-2 gap-2">
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            disabled={selectedCount === 0}
            className="mari-chat-style-control mari-chrome-control min-h-10 w-full px-3 py-2 text-xs"
          >
            <Download size="0.75rem" />
            <span>{t("chat.rangeExport.export")}</span>
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={selectedCount === 0}
            className="mari-chat-style-control mari-chrome-control min-h-10 w-full px-3 py-2 text-xs mari-chrome-control--danger"
          >
            <Trash2 size="0.75rem" />
            <span>{t("chat.delete.selection.delete")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="mari-chat-style-control mari-chrome-control min-h-10 w-full px-3 py-2 text-xs"
        >
          <X size="0.75rem" />
          <span>{t("chat.delete.selection.cancel")}</span>
        </button>
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={onSelectAllAbove}
          disabled={selectedCount === 0}
          title={t("chat.delete.selection.above")}
          aria-label={t("chat.delete.selection.above")}
          className="mari-chat-style-control mari-chrome-control mari-chrome-control--small h-8 w-8 p-0"
        >
          <ChevronUp size="0.85rem" />
        </button>
        <button
          type="button"
          onClick={onUnselectAll}
          disabled={selectedCount === 0}
          className="mari-chat-style-control mari-chrome-control mari-chrome-control--small px-3 text-[0.6875rem]"
        >
          <span>{t("chat.delete.selection.unselectAll")}</span>
        </button>
        <button
          type="button"
          onClick={onSelectAllBelow}
          disabled={selectedCount === 0}
          title={t("chat.delete.selection.below")}
          aria-label={t("chat.delete.selection.below")}
          className="mari-chat-style-control mari-chrome-control mari-chrome-control--small h-8 w-8 p-0"
        >
          <ChevronDown size="0.85rem" />
        </button>
      </div>
    </div>
  );
}

function ChatSettingsLoadingFallback({
  anchor,
  onClose,
}: {
  anchor: ChatFloatingPanelAnchor;
  onClose: (options?: { force?: boolean }) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const phoneLayout = useMatchMedia(PHONE_LAYOUT_QUERY);
  useLayoutEffect(markChatSettingsEnterStart, []);

  return (
    <FloatingWindow
      id={CHAT_SETTINGS_WINDOW_ID}
      presentation={phoneLayout ? "sheet" : "window"}
      title={localizeUi("chat.toolbar.settings")}
      titleIcon={<Spinner size="sm" className="mari-chrome-accent-icon shrink-0" />}
      closeLabel={localizeUi("ui.chat.chatsettingsdrawer.closeChatSettings")}
      {...getChatSettingsWindowProps(anchor)}
      onRequestClose={() => onClose({ force: true })}
    >
      <div className="mari-chrome-text-muted flex min-h-32 items-center justify-center px-4 py-8 text-xs">
        {localizeUi("ui.chat.chatsettingsloadingfallback.loadingSettings")}
      </div>
    </FloatingWindow>
  );
}

type ChatCommonOverlaysProps = {
  chat: ChatData | null | undefined;
  settingsOpen: boolean;
  settingsAnchor: ChatFloatingPanelAnchor;
  settingsInitialSection?: ChatSettingsInitialSection;
  /** Drawers only the chat surface can fill (Roleplay's summary, notes, context and agent activity). */
  chatTools?: ChatSettingsTools;
  wizardOpen: boolean;
  peekPromptData: PeekPromptData | null;
  deleteDialogMessageId: string | null;
  deleteDialogCanDeleteSwipe: boolean;
  deleteDialogCanDeleteOtherSwipes: boolean;
  deleteDialogActiveSwipeIndex: number;
  deleteDialogSwipeCount: number;
  multiSelectMode: boolean;
  selectedMessageCount: number;
  sceneSettings: SharedSceneSettingsProps;
  onCloseSettings: (options?: { force?: boolean }) => void;
  onOpenScheduleEditor?: (characterId: string, options?: { initialDay?: string | null }) => void;
  onWizardFinish: (discarded?: boolean) => void;
  onClosePeekPrompt: () => void;
  onDeleteConfirm: () => void;
  onDeleteSwipe: () => void;
  onDeleteOtherSwipes: () => void;
  onDeleteMore: () => void;
  onCloseDeleteDialog: () => void;
  onBulkDelete?: () => void;
  onExportSelected?: () => void;
  multiSelectHint?: string;
  onCancelMultiSelect: () => void;
  onUnselectAllMessages: () => void;
  onSelectAllAboveSelection: () => void;
  onSelectAllBelowSelection: () => void;
};

export function ChatCommonOverlays({
  chat,
  settingsOpen,
  settingsAnchor,
  settingsInitialSection,
  chatTools,
  wizardOpen,
  peekPromptData,
  deleteDialogMessageId,
  deleteDialogCanDeleteSwipe,
  deleteDialogCanDeleteOtherSwipes,
  deleteDialogActiveSwipeIndex,
  deleteDialogSwipeCount,
  multiSelectMode,
  selectedMessageCount,
  sceneSettings,
  onCloseSettings,
  onOpenScheduleEditor,
  onWizardFinish,
  onClosePeekPrompt,
  onDeleteConfirm,
  onDeleteSwipe,
  onDeleteOtherSwipes,
  onDeleteMore,
  onCloseDeleteDialog,
  onBulkDelete,
  onExportSelected,
  multiSelectHint,
  onCancelMultiSelect,
  onUnselectAllMessages,
  onSelectAllAboveSelection,
  onSelectAllBelowSelection,
}: ChatCommonOverlaysProps) {
  // Popped-out sections render from inside Chat Settings, so it stays mounted (hidden) while any is out.
  // The setup wizard sits below floating windows, so they wait until it closes; their layout is kept.
  const settingsSectionsPoppedOut = useHostHasDetachedDrawers(CHAT_SETTINGS_WINDOW_ID) && !wizardOpen;
  const roleplaySheetChatId = useRoleplaySheetStore((state) => state.open?.chatId);
  const chatOpen = !!chat;
  const isRoleplayMode = chat?.mode === "roleplay";
  const parsedMetadata = useMemo(() => (chat ? parseChatMetadata(chat.metadata) : null), [chat]);
  const { data: currentPromptPresetFull } = usePresetFull(isRoleplayMode ? (chat?.promptPresetId ?? null) : null);
  const currentPromptPresetHasVariables = (currentPromptPresetFull?.choiceBlocks?.length ?? 0) > 0;
  const [choiceModalPresetId, setChoiceModalPresetId] = useState<string | null>(null);
  useEffect(() => {
    setChoiceModalPresetId(null);
  }, [chat?.id]);

  // Alt+V toggles the popped-out Preset Variables window, or opens/closes the Preset Variables modal (#10344).
  // Lives in ChatCommonOverlays so the shortcut works even when Chat Settings is closed.
  useEffect(() => {
    if (!isRoleplayMode || !chat?.promptPresetId || !currentPromptPresetHasVariables) return;
    const presetId = chat.promptPresetId;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || !isPresetVariablesShortcut(event)) return;
      if (shortcutKeyTypesText(event)) return;
      const ui = useUIStore.getState();
      if (ui.omnibarOpen || ui.modal) return;
      if (choiceModalPresetId) {
        event.preventDefault();
        setChoiceModalPresetId(null);
        return;
      }
      if (isModalOverlayOpen()) return;
      event.preventDefault();
      const windows = useFloatingWindowStore.getState();
      const windowId = getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, "preset-variables");
      if (windows.detached[windowId]) {
        if (windows.open[windowId]) {
          if (isPhoneWindowLayout()) windows.dismissWindow(windowId, { force: true });
          else windows.minimizeWindow(windowId);
        } else {
          windows.openWindow(windowId);
        }
      } else {
        setChoiceModalPresetId(presetId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chat?.promptPresetId, choiceModalPresetId, currentPromptPresetHasVariables, isRoleplayMode]);

  useEffect(() => (chatOpen ? preloadChatSettingsDrawerWhenIdle() : undefined), [chatOpen]);
  return (
    <>
      {chat && (settingsOpen || settingsSectionsPoppedOut) && (
        <Suspense
          fallback={
            settingsOpen ? <ChatSettingsLoadingFallback anchor={settingsAnchor} onClose={onCloseSettings} /> : null
          }
        >
          <ChatSettingsDrawer
            chat={chat}
            open={settingsOpen}
            onClose={onCloseSettings}
            anchor={settingsAnchor}
            showHelpLayout
            initialSection={settingsInitialSection}
            chatTools={chatTools ?? {}}
            spriteArrangeMode={sceneSettings.spriteArrangeMode}
            onToggleSpriteArrange={sceneSettings.onToggleSpriteArrange}
            onResetSpritePlacements={sceneSettings.onResetSpritePlacements}
            onResetSpriteCharacterVisualSettings={sceneSettings.onResetSpriteCharacterVisualSettings}
            onSpriteSideChange={sceneSettings.onSpriteSideChange}
            spriteVisualSettings={sceneSettings.spriteVisualSettings}
            onSpriteVisualSettingsChange={sceneSettings.onSpriteVisualSettingsChange}
            avatarLayout={sceneSettings.avatarLayout}
            onOpenScheduleEditor={onOpenScheduleEditor}
            onOpenChoiceModal={setChoiceModalPresetId}
          />
          <ContinueChatSettingsEnter />
        </Suspense>
      )}
      {chat && isRoleplayMode && choiceModalPresetId && (
        <Suspense fallback={null}>
          <ChoiceSelectionModal
            open
            onClose={() => setChoiceModalPresetId(null)}
            presetId={choiceModalPresetId}
            chatId={chat.id}
            existingChoices={parsedMetadata?.presetChoices ?? {}}
            chatFloatingPanel
          />
        </Suspense>
      )}
      {chat && <ChatBranchGraphWindow chatId={chat.id} groupId={chat.groupId ?? null} />}
      {chat?.mode === "roleplay" && roleplaySheetChatId === chat.id && (
        <Suspense fallback={null}>
          <RoleplayRulesetSheet chatId={chat.id} metadata={parseChatMetadata(chat.metadata)} />
        </Suspense>
      )}
      {chat && (
        <Suspense fallback={null}>{wizardOpen && <ChatSetupWizard chat={chat} onFinish={onWizardFinish} />}</Suspense>
      )}
      <Suspense fallback={null}>
        {peekPromptData && <PeekPromptModal data={peekPromptData} onClose={onClosePeekPrompt} />}
      </Suspense>
      <DeleteConfirmationDialog
        messageId={deleteDialogMessageId}
        canDeleteSwipe={deleteDialogCanDeleteSwipe}
        canDeleteOtherSwipes={deleteDialogCanDeleteOtherSwipes}
        activeSwipeIndex={deleteDialogActiveSwipeIndex}
        swipeCount={deleteDialogSwipeCount}
        onConfirm={onDeleteConfirm}
        onDeleteSwipe={onDeleteSwipe}
        onDeleteOtherSwipes={onDeleteOtherSwipes}
        onDeleteMore={onDeleteMore}
        onClose={onCloseDeleteDialog}
      />
      <MultiSelectBar
        open={multiSelectMode}
        selectedCount={selectedMessageCount}
        onDelete={onBulkDelete}
        onExport={onExportSelected}
        hint={multiSelectHint}
        onCancel={onCancelMultiSelect}
        onUnselectAll={onUnselectAllMessages}
        onSelectAllAbove={onSelectAllAboveSelection}
        onSelectAllBelow={onSelectAllBelowSelection}
      />
    </>
  );
}
