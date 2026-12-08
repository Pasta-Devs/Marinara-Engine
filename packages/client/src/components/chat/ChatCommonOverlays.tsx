import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { useFeatureEnabled } from "../../hooks/use-feature-settings";
import { createPortal } from "react-dom";
import type { SpriteSide } from "@marinara-engine/shared";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronUp,
  ChevronDown,
  Download,
  Layers,
  ListChecks,
  Trash2,
  X,
} from "lucide-react";
import type { PeekPromptData } from "./chat-area.types";
import type { LocalSpriteVisualSettings } from "./local-sprite-visual-settings";
import type { AvatarLayoutControls } from "./AvatarLayoutSettings";
import { cn } from "../../lib/utils";
import { Modal } from "../ui/Modal";
import { NEUTRAL_PANEL_SHELL } from "../ui/neutral-surface-styles";
import { type ChatToolbarFloatingPanelAnchor } from "./ChatToolbarControls";
import { FloatingWindow } from "../ui/FloatingWindow";
import { useMatchMedia } from "../../hooks/use-match-media";
import { useChatSettingsReflow } from "../../hooks/use-chat-settings-reflow";
import { useStoryChoicesShortcut } from "../../hooks/use-story-choices-shortcut";
import { CHAT_SETTINGS_WINDOW_ID } from "../../stores/floating-window.store";
import { getChatSettingsWindowProps } from "./chat-settings-window";
import { ChatBranchGraphWindow } from "./ChatBranchGraphWindow";
import { parseChatMetadata } from "../../lib/chat-display";
import { useHostHasDetachedDrawers } from "../ui/drawer-host";
import { useOverhaulActive, useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { useRoleplaySheetStore } from "../../stores/roleplay-sheet.store";
import { Spinner } from "../ui/Spinner";
import { scheduleBackgroundPreload } from "../../lib/background-preload";
import { useWindowDockStore } from "../../stores/window-dock.store";
import { chatSettingsUsesDock } from "../ui/window-dock/dock-actions";

const loadChatSettingsDrawer = async () => {
  // The summary and the roleplay panels (Author's notes, active lorebook entries) come with it: opening
  // Chat settings used to fetch them in a second round 3 s after the tap (QC panel 3, speed H3).
  const [module] = await Promise.all([
    import("../../features/chat-settings/ChatSettingsDrawer"),
    import("./ChatSummaryPanel").catch(() => undefined),
    import("./ChatRoleplayPanels").catch(() => undefined),
  ]);
  return { default: module.ChatSettingsDrawer };
};

type ChatSettingsDrawerComponent = Awaited<ReturnType<typeof loadChatSettingsDrawer>>["default"];
let chatSettingsDrawerLoadPromise: ReturnType<typeof loadChatSettingsDrawer> | null = null;
// Once the code is in, the drawer renders straight away instead of suspending for a frame (a lazy
// component suspends on its first render even when its code already loaded).
let loadedChatSettingsDrawer: ChatSettingsDrawerComponent | null = null;

export function preloadChatSettingsDrawer() {
  chatSettingsDrawerLoadPromise ??= loadChatSettingsDrawer().then((module) => {
    loadedChatSettingsDrawer = module.default;
    return module;
  });
  return chatSettingsDrawerLoadPromise;
}

/**
 * Fetches Chat settings' code in the background once a chat is on screen (never at app start), so opening it never
 * waits on it. Tier 0: it starts once the tap that opened the chat has settled. In tier 1 it waited for the first tap
 * after that to settle too, so reloading, opening a chat and then Chat settings downloaded about 1 MB on that tap
 * (panel 4 #12). Tier 0 still yields to taps.
 */
export function preloadChatSettingsDrawerWhenIdle() {
  if (loadedChatSettingsDrawer || chatSettingsDrawerLoadPromise || typeof window === "undefined") return;
  scheduleBackgroundPreload(
    "chat-settings",
    () => preloadChatSettingsDrawer().catch(() => (chatSettingsDrawerLoadPromise = null)),
    0,
  );
}

const LazyChatSettingsDrawer = lazy(preloadChatSettingsDrawer);

// The loading pane and the drawer that replaces it share one entrance: the drawer picks the entrance
// up where the loading pane left it instead of starting over from invisible (QC Nov 14 #1).
let chatSettingsEnterStartedAt = 0;
// These custom properties live on <html>, so every write restyles the whole page: write only on change.
function setRootVariable(name: string, value: string | null) {
  const style = document.documentElement.style;
  if ((style.getPropertyValue(name) || null) === value) return;
  if (value === null) style.removeProperty(name);
  else style.setProperty(name, value);
}
function markChatSettingsEnterStart() {
  chatSettingsEnterStartedAt = performance.now();
}
// Phones and tablets: Chat settings opens as a bottom sheet as tall as its quick page. The loading pane
// takes the height the sheet had last time for this chat mode, so it never shows full screen and then
// shrinks (QC Nov 14 #1).
const SHEET_HEIGHTS_KEY = "marinara-chat-settings-sheet-heights";
function readSheetHeights(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(SHEET_HEIGHTS_KEY) ?? "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}
function applySheetHeight(mode: string) {
  const height = readSheetHeights()[mode];
  setRootVariable("--ovm-cs-sheet-h", height && Number.isFinite(height) ? `${height}px` : null);
}
function rememberSheetHeight(mode: string) {
  const sheet = document.querySelector<HTMLElement>(
    '.mari-window.ov-cs:not(.ov-cs--placeholder):has([data-ovm-cs-view="quick"])',
  );
  if (!sheet) return;
  const height = Math.round(sheet.getBoundingClientRect().height);
  if (height < 120) return;
  try {
    localStorage.setItem(SHEET_HEIGHTS_KEY, JSON.stringify({ ...readSheetHeights(), [mode]: height }));
  } catch {
    // Not remembered: the next loading pane uses the default height.
  }
}

// Set on the drawer's own window, never on <html>: a variable there restyled the whole page twice on
// every open. Sections popped out later are new windows, so they get their own entrance.
function continueChatSettingsEnter() {
  const elapsed = Math.max(0, Math.round(performance.now() - chatSettingsEnterStartedAt));
  for (const window of document.querySelectorAll<HTMLElement>(".mari-cs-enter.animate-message-in")) {
    if (!window.style.animationDelay) window.style.animationDelay = `-${elapsed}ms`;
  }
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

type ChatData = ComponentProps<typeof LazyChatSettingsDrawer>["chat"];
export type ChatFloatingPanelAnchor = ChatToolbarFloatingPanelAnchor;
export type ChatSettingsInitialSection = ComponentProps<typeof LazyChatSettingsDrawer>["initialSection"];
export type ChatSettingsTools = NonNullable<ComponentProps<typeof LazyChatSettingsDrawer>["chatTools"]>;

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

const DELETE_DIALOG_ACTION_CLASS =
  "mari-chat-style-control mari-chrome-control min-h-10 w-full justify-start px-3 py-2 text-left text-xs";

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
  const sheet = useOverhaulMobile();
  // With the trash off (the default) a delete is for good, so the dialog says so (QC panel 2, D6).
  const trashOn = useFeatureEnabled("messageTrash");

  // New layout on phones: an action sheet along the bottom, with Cancel on its own.
  if (sheet) {
    if (!messageId) return null;
    return createPortal(
      <>
        <div className="ovm-sheet-scrim ovm-action-sheet-scrim" aria-hidden="true" onClick={onClose} />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("chat.delete.dialog.title")}
          className="ovm-action-sheet"
          data-chat-floating-panel
          data-component="MessageDeleteActions"
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
          }}
        >
          <div className="ovm-action-sheet__group">
            <div className="ovm-action-sheet__head">
              <strong>{t("chat.delete.dialog.title")}</strong>
              <span>{t("chat.delete.dialog.description")}</span>
              {!trashOn ? <span>{t("chat.delete.dialog.permanent")}</span> : null}
            </div>
            {/* The same choices in the same order as the desktop window: the smaller deletes first. */}
            {canDeleteSwipe ? (
              <button type="button" className="is-danger" onClick={onDeleteSwipe}>
                {t("chat.delete.dialog.swipe", { current: activeSwipeIndex + 1, total: swipeCount })}
              </button>
            ) : null}
            {canDeleteOtherSwipes ? (
              <button type="button" className="is-danger" onClick={onDeleteOtherSwipes}>
                {t("chat.delete.dialog.otherSwipes")}
              </button>
            ) : null}
            <button type="button" className="is-danger" onClick={onConfirm}>
              {t("chat.delete.dialog.message")}
            </button>
            <button type="button" onClick={onDeleteMore}>
              {t("chat.delete.dialog.more")}
            </button>
          </div>
          <div className="ovm-action-sheet__group">
            <button type="button" className="is-cancel" onClick={onClose} autoFocus>
              {t("chat.delete.dialog.cancel")}
            </button>
          </div>
        </div>
      </>,
      document.body,
    );
  }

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
      confirm
    >
      <p className="mb-4 text-sm leading-relaxed text-[var(--marinara-chat-chrome-panel-muted)]">
        {t("chat.delete.dialog.description")}
        {!trashOn ? (
          <>
            {" "}
            <span data-delete-permanent>{t("chat.delete.dialog.permanent")}</span>
          </>
        ) : null}
      </p>
      <div className="grid gap-2" data-component="MessageDeleteActions">
        {canDeleteSwipe && (
          <button type="button" onClick={onDeleteSwipe} className={DELETE_DIALOG_ACTION_CLASS} data-tone="destructive">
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
          <button
            type="button"
            onClick={onDeleteOtherSwipes}
            className={DELETE_DIALOG_ACTION_CLASS}
            data-tone="destructive"
          >
            <Layers size="0.8rem" />
            <span>{t("chat.delete.dialog.otherSwipes")}</span>
          </button>
        )}
        <button type="button" onClick={onConfirm} className={DELETE_DIALOG_ACTION_CLASS} data-tone="destructive">
          <Trash2 size="0.8rem" />
          <span>{t("chat.delete.dialog.message")}</span>
        </button>
        <button type="button" onClick={onDeleteMore} className={DELETE_DIALOG_ACTION_CLASS}>
          <ListChecks size="0.8rem" />
          <span>{t("chat.delete.dialog.more")}</span>
        </button>
        {/* Focus starts on the least destructive choice, not the window's × (panel 3, PR7). */}
        <button
          type="button"
          onClick={onClose}
          className={DELETE_DIALOG_ACTION_CLASS}
          data-autofocus
          data-tone="cancel"
        >
          <X size="0.8rem" />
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

/**
 * New layout (desktop): the selection bar takes the composer's place. Finds the chat's composer and returns its
 * parent so the bar can render there; CSS hides the composer while `data-ov-selecting` is set.
 */
function useComposerSlot(active: boolean) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!active) {
      setSlot(null);
      return;
    }
    const composer =
      document.querySelector<HTMLElement>('[data-component^="ChatArea"] .mari-chat-input') ??
      document.querySelector<HTMLElement>(".mari-chat-input");
    setSlot(composer?.parentElement ?? null);
    if (!composer) return;
    document.documentElement.setAttribute("data-ov-selecting", "");
    return () => document.documentElement.removeAttribute("data-ov-selecting");
  }, [active]);
  return slot;
}

function OvSelectionBar({
  selectedCount,
  onDelete,
  onCancel,
  onUnselectAll,
  onSelectAllAbove,
  onSelectAllBelow,
}: Omit<MultiSelectBarProps, "open">) {
  const { t } = useTranslation();
  const none = selectedCount === 0;
  return (
    <div
      data-component="MessageMultiSelectBar"
      className="ov-selbar"
      role="toolbar"
      aria-label={t("chat.delete.selection.count", { count: selectedCount })}
    >
      <span className="ov-selbar__count">{t("chat.delete.selection.count", { count: selectedCount })}</span>
      <button type="button" className="ov-selbar__link" onClick={onSelectAllAbove} disabled={none}>
        <ArrowUpToLine size={13} aria-hidden="true" />
        {t("chat.delete.selection.ovAbove")}
      </button>
      <button type="button" className="ov-selbar__link" onClick={onSelectAllBelow} disabled={none}>
        <ArrowDownToLine size={13} aria-hidden="true" />
        {t("chat.delete.selection.ovBelow")}
      </button>
      <button type="button" className="ov-selbar__link" onClick={onUnselectAll} disabled={none}>
        {t("chat.delete.selection.unselectAll")}
      </button>
      <span className="ov-selbar__grow" />
      <button type="button" className="ov-btn" onClick={onCancel}>
        {t("chat.delete.selection.cancel")}
      </button>
      <button type="button" className="ov-btn ov-btn--primary" onClick={onDelete} disabled={none}>
        <Trash2 size={13} aria-hidden="true" />
        {t("chat.delete.selection.ovDelete", { count: selectedCount })}
      </button>
    </div>
  );
}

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
  const overhaulActive = useOverhaulActive();
  const ovSlot = useComposerSlot(open && overhaulActive);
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
  if (overhaulActive && ovSlot) {
    return createPortal(
      <OvSelectionBar
        selectedCount={selectedCount}
        onDelete={onDelete}
        onCancel={onCancel}
        onUnselectAll={onUnselectAll}
        onSelectAllAbove={onSelectAllAbove}
        onSelectAllBelow={onSelectAllBelow}
      />,
      ovSlot,
    );
  }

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
  chatMode,
}: {
  anchor: ChatFloatingPanelAnchor;
  onClose: (options?: { force?: boolean }) => void;
  chatMode: string;
}) {
  const gameMode = chatMode === "game";
  const { t: localizeUi } = useUiTranslation();
  const phoneLayout = useMatchMedia("(max-width: 767px)");
  // UI overhaul: while the drawer loads, show the same pane it opens as (the docked pane on computers,
  // the same-size sheet on phones and tablets), not the old floating window or a full-screen sheet.
  const overhaulDesktop = useOverhaulActive() && !phoneLayout;
  const overhaulMobile = useOverhaulMobile();
  const overhaulActive = overhaulDesktop || overhaulMobile;
  const ovFloating = useOverhaulStore((state) => state.chatSettingsFloating);
  // With docking on, the dock gives Chat settings its column (components/ui/window-dock), not the fixed side pane.
  const inWindowDock = useWindowDockStore(chatSettingsUsesDock);
  const ovDocked = overhaulDesktop && !ovFloating && !inWindowDock;
  useLayoutEffect(() => {
    markChatSettingsEnterStart();
    if (overhaulMobile) applySheetHeight(chatMode);
  }, [overhaulMobile, chatMode]);
  const windowProps = getChatSettingsWindowProps(anchor);
  // The docked pane makes room in the chat as soon as it shows, not once its code has loaded and
  // rendered (with a custom theme that was most of a second later, nitpick audit GV13). The loaded
  // pane takes the room over without the chat moving in between.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useChatSettingsReflow(bodyRef, ovDocked && !gameMode);

  return (
    <FloatingWindow
      id={CHAT_SETTINGS_WINDOW_ID}
      bodyRef={bodyRef}
      presentation={phoneLayout || overhaulMobile ? "sheet" : "window"}
      modalSheet
      title={localizeUi("chat.toolbar.settings")}
      titleIcon={<Spinner size="sm" className="mari-chrome-accent-icon shrink-0" />}
      closeLabel={localizeUi("ui.chat.chatsettingsdrawer.closeChatSettings")}
      {...windowProps}
      className={cn(
        windowProps.className,
        "mari-chat-settings-popover mari-chat-settings-drawer",
        overhaulActive && "ov-cs",
        ovDocked && "ov-cs--docked",
        overhaulMobile && "ov-cs--placeholder",
      )}
      rootFlag={ovDocked ? "data-ov-cs-docked" : undefined}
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
  onWizardFinish: (discarded?: boolean, chatId?: string) => void;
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
  useStoryChoicesShortcut(chat ?? null);
  // Popped-out sections render from inside Chat Settings, so it stays mounted (hidden) while any is out.
  // The setup wizard sits below floating windows, so they wait until it closes; their layout is kept.
  const settingsSectionsPoppedOut = useHostHasDetachedDrawers(CHAT_SETTINGS_WINDOW_ID) && !wizardOpen;
  const settingsMounted = !!chat && (settingsOpen || settingsSectionsPoppedOut);
  // Chat settings is a big render. Opening it shows the light loading pane for a frame first, so the
  // pane appears and the chat makes room at once, and the full drawer renders into it right after
  // (the click used to wait on that whole render; GV13).
  // The loading pane stays until the drawer's code is in, so it is never swapped for a second loading
  // pane (that swap blinked; QC Nov 14 #1).
  const [drawerReady, setDrawerReady] = useState(false);
  const [drawerCodeReady, setDrawerCodeReady] = useState(() => !!loadedChatSettingsDrawer);
  useEffect(() => {
    if (!settingsMounted || drawerCodeReady) return;
    let cancelled = false;
    preloadChatSettingsDrawer().then(
      () => !cancelled && setDrawerCodeReady(true),
      () => !cancelled && setDrawerCodeReady(true),
    );
    return () => {
      cancelled = true;
    };
  }, [settingsMounted, drawerCodeReady]);
  useEffect(() => {
    if (!settingsMounted) {
      setDrawerReady(false);
      return;
    }
    if (drawerReady || !drawerCodeReady) return;
    // Set in the frame that paints the loading pane (and the chat making room, use-chat-settings-reflow.ts): the
    // render it starts runs after that paint. A second frame of waiting held the drawer back for nothing.
    const frame = requestAnimationFrame(() => setDrawerReady(true));
    return () => cancelAnimationFrame(frame);
  }, [settingsMounted, drawerReady, drawerCodeReady]);
  // The drawer's window mounts in the commit that sets drawerReady; carry the entrance on before it paints.
  useLayoutEffect(() => {
    if (drawerReady) continueChatSettingsEnter();
  }, [drawerReady]);
  const sheetChatMode = String((chat as unknown as { mode?: unknown } | null | undefined)?.mode ?? "");
  useEffect(() => {
    if (!drawerReady || !settingsOpen) return;
    const timer = window.setTimeout(() => rememberSheetHeight(sheetChatMode), 600);
    return () => window.clearTimeout(timer);
  }, [drawerReady, settingsOpen, sheetChatMode]);
  // Kept-mounted for popped-out sections: the drawer opening again later starts its own entrance.
  useEffect(() => {
    if (settingsMounted && !settingsOpen) markChatSettingsEnterStart();
  }, [settingsMounted, settingsOpen]);
  const ChatSettingsDrawer = loadedChatSettingsDrawer ?? LazyChatSettingsDrawer;
  const chatOpen = !!chat;
  useEffect(() => {
    if (chatOpen) preloadChatSettingsDrawerWhenIdle();
  }, [chatOpen]);
  const settingsLoading =
    chat && settingsOpen ? (
      <ChatSettingsLoadingFallback
        anchor={settingsAnchor}
        onClose={onCloseSettings}
        chatMode={String((chat as unknown as { mode?: unknown }).mode ?? "")}
      />
    ) : null;
  const roleplaySheetChatId = useRoleplaySheetStore((state) => state.open?.chatId);
  return (
    <>
      {settingsMounted && !drawerReady && settingsLoading}
      {chat && settingsMounted && drawerReady && (
        <Suspense fallback={settingsLoading}>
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
        <Suspense fallback={null}>
          {wizardOpen && <ChatSetupWizard chat={chat} onFinish={(discarded) => onWizardFinish(discarded, chat.id)} />}
        </Suspense>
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
