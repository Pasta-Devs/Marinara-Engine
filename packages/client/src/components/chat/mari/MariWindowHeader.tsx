import { ProfessorMariAskContext, MariInstructionDetail, MariWorkspacePendingApproval } from "@marinara-engine/shared";
import { Sparkles, BookOpen, Brain, Eye, MessageCircle, ShieldAlert, Plus, X, Menu, History } from "lucide-react";
import { Dispatch, SetStateAction, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMariAppearancePack } from "../../../hooks/use-mari-appearance-pack";
import { MariWorkspaceContextItem } from "../../../hooks/use-mari-workspace-context";
import { CharacterPreviewModel } from "../../../lib/character-preview";
import { LorebookPreviewModel } from "../../../lib/lorebook-preview";
import { mariImgLoading, MARI_ASSET_TIER } from "../../../lib/mari-work-animations";
import { cn } from "../../../lib/utils";
import { useBackDismiss } from "../../../hooks/use-back-dismiss";
import { countBlockingReviews, professorMariContextCount } from "../../../lib/professor-mari-presentation";
import { ProfessorMariContextControl } from "../ProfessorMariContextControl";

/** The floating window's header (hidden in the omnibar, which has its own): name, destinations, review count, New and Close. Icons match the omnibar header's. */
type MariWindowHeaderProps = {
  activeMemoryCount: number;
  activeSkillCount: number;
  attachedContext: MariWorkspaceContextItem[] | undefined;
  chatHistoryOpen: boolean;
  closeChatWindow: () => void;
  embeddedTab: boolean;
  focusedCharacter: CharacterPreviewModel | null;
  focusedLorebook: LorebookPreviewModel | null;
  handleOpenContextViewer: () => Promise<void>;
  handoffContext: ProfessorMariAskContext | null;
  isBusy: boolean;
  /** UX-30: no model connection yet, so she is not ready to help. */
  noConnection?: boolean;
  memories: MariInstructionDetail[];
  memoriesMenuOpen: boolean;
  omnibarMode: boolean;
  openPendingApprovals: (reviewId?: string | null) => void;
  /** Her Changes page: every open change of this chat, with Undo and Keep. */
  changesOpen: boolean;
  toggleChangesPage: () => void;
  runRestart: () => Promise<void>;
  setConnectionMenuOpen: Dispatch<SetStateAction<boolean>>;
  setHandoffContext: Dispatch<SetStateAction<ProfessorMariAskContext | null>>;
  skillsMenuOpen: boolean;
  toggleChatHistory: () => void;
  toggleMemoriesMenu: () => void;
  toggleSkillsMenu: () => void;
  visiblePendingChangeReviews: MariWorkspacePendingApproval[];
  workspaceTimelineActive: boolean;
};

export function MariWindowHeader({
  activeMemoryCount,
  activeSkillCount,
  attachedContext,
  chatHistoryOpen,
  closeChatWindow,
  embeddedTab,
  focusedCharacter,
  focusedLorebook,
  handleOpenContextViewer,
  handoffContext,
  isBusy,
  noConnection = false,
  memories,
  memoriesMenuOpen,
  omnibarMode,
  openPendingApprovals,
  changesOpen,
  toggleChangesPage,
  runRestart,
  setConnectionMenuOpen,
  setHandoffContext,
  skillsMenuOpen,
  toggleChatHistory,
  toggleMemoriesMenu,
  toggleSkillsMenu,
  visiblePendingChangeReviews,
  workspaceTimelineActive,
}: MariWindowHeaderProps) {
  const appearance = useMariAppearancePack();
  const { t: localizeUi } = useTranslation();
  const { t } = useTranslation();
  // Narrow headers (phones, a tablet with a pane open): Chats, Skills, Memories, Context and New did not fit
  // beside her name and ran off the page, so they move into one ☰ menu (the omnibar's phone menu, same rows).
  const [menuOpen, setMenuOpen] = useState(false);
  // Back (swipe, hardware back) closes the menu and stays with Professor Mari.
  useBackDismiss(menuOpen, () => setMenuOpen(false));
  const [contextOpen, setContextOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (menuRef.current?.contains(target) || menuTriggerRef.current?.contains(target))) return;
      setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKey);
    menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);
  const contextCount = professorMariContextCount(attachedContext?.length ?? 0, handoffContext);
  // Only a change that waits on an answer "needs you"; a saved change with its Undo open is on the Changes page.
  const waitingCount = countBlockingReviews(visiblePendingChangeReviews);
  const menuItems = [
    {
      id: "chats",
      Icon: MessageCircle,
      label: localizeUi("navigation.common.chats"),
      count: 0,
      pressed: chatHistoryOpen,
      disabled: isBusy && !chatHistoryOpen,
      onSelect: toggleChatHistory,
    },
    {
      id: "skills",
      Icon: Brain,
      label: localizeUi("ui.chat.homeprofessormarichat.skills"),
      count: activeSkillCount,
      pressed: skillsMenuOpen,
      disabled: false,
      onSelect: toggleSkillsMenu,
    },
    {
      id: "memories",
      Icon: BookOpen,
      label: localizeUi("ui.chat.homeprofessormarichat.memories"),
      count: memories.length > 0 ? activeMemoryCount : 0,
      pressed: memoriesMenuOpen,
      disabled: false,
      onSelect: toggleMemoriesMenu,
    },
    {
      id: "changes",
      Icon: History,
      label: localizeUi("ui.chat.marichangespanel.title"),
      count: visiblePendingChangeReviews.length,
      pressed: changesOpen,
      disabled: false,
      onSelect: toggleChangesPage,
    },
    {
      id: "context",
      Icon: Eye,
      label: localizeUi("ui.chat.homeprofessormarichat.awareOf"),
      count: contextCount,
      pressed: contextOpen,
      disabled: false,
      onSelect: () => {
        setConnectionMenuOpen(false);
        setContextOpen(true);
      },
    },
    {
      id: "new",
      Icon: Plus,
      label: localizeUi("ui.chat.homeprofessormarichat.newChat"),
      count: 0,
      pressed: undefined,
      disabled: isBusy,
      onSelect: () => void runRestart(),
    },
  ];
  // Her tools are round icon buttons right after her name, whose box has a fixed width: opening a pane on the right
  // narrows her column but moves none of them (QC panel 5, L1/L2). A header too narrow for them (a phone, or a
  // tablet with a pane open) folds them into the ☰ menu.
  const toolTitles: Record<string, string> = {
    chats: t("home.professorMari.openPreviousChats"),
    skills: localizeUi("ui.chat.homeprofessormarichat.openSkills"),
    memories: localizeUi("ui.chat.homeprofessormarichat.openMemories"),
    changes: localizeUi("ui.chat.marichangespanel.open"),
    new: t("home.professorMari.newChat"),
  };
  return (
    <div
      data-mari-window-header=""
      className={cn(
        "@container/mari-header flex min-h-12 items-center justify-between gap-2 border-b border-[var(--border)]/60 px-2 pt-2 sm:px-3 sm:py-2",
        omnibarMode ? "hidden" : "bg-[var(--card)]/80",
      )}
    >
      {omnibarMode ? (
        <div />
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[color-mix(in_srgb,var(--mari-home-pink)_40%,transparent)] bg-[color-mix(in_srgb,var(--mari-home-pink)_10%,transparent)] text-[var(--primary)] shadow-[0_0_18px_color-mix(in_srgb,var(--mari-home-pink)_18%,transparent)]">
            {workspaceTimelineActive ? (
              <Sparkles size="0.9rem" aria-hidden="true" />
            ) : (
              <img
                src={appearance.portraits.idle}
                {...mariImgLoading(MARI_ASSET_TIER.portraits.idle)}
                alt=""
                className="h-full w-full object-cover object-top"
              />
            )}
          </span>
          {/* Her name and status. A fixed width beside the tools, so "Working on it..." doesn't move them. */}
          <span className="block min-w-0 @min-[25rem]/mari-header:w-[7rem] @min-[25rem]/mari-header:shrink-0">
            <span data-mari-header-name="" className="block truncate text-xs font-bold text-[var(--foreground)]">
              {localizeUi("ui.chat.homefaq.professorMari")}
            </span>
            <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">
              {isBusy
                ? localizeUi("ui.chat.homeprofessormarichat.workingOnIt")
                : localizeUi(
                    noConnection
                      ? "ui.chat.homeprofessormarichat.needsConnection"
                      : "ui.chat.homeprofessormarichat.readyToHelp",
                  )}
            </span>
          </span>
          <div className="hidden items-center gap-1 @min-[25rem]/mari-header:flex" data-mari-header-tools="">
            {menuItems.map(({ id, Icon, label, count, pressed, disabled, onSelect }) =>
              id === "context" ? (
                <ProfessorMariContextControl
                  key={id}
                  iconOnly
                  iconLabel={label}
                  triggerClassName="mari-window-header__tool"
                  open={contextOpen}
                  onOpenChange={setContextOpen}
                  context={handoffContext}
                  character={focusedCharacter}
                  lorebook={focusedLorebook}
                  attachedContextCount={attachedContext?.length ?? 0}
                  onOpen={() => {
                    setConnectionMenuOpen(false);
                  }}
                  onRemoveFocus={() => setHandoffContext(null)}
                  onViewAttachedContext={() => void handleOpenContextViewer()}
                />
              ) : (
                <button
                  key={id}
                  type="button"
                  onClick={onSelect}
                  disabled={disabled}
                  className="mari-chrome-control mari-chrome-control--compact mari-window-header__tool mari-accent-animated"
                  aria-label={label}
                  title={toolTitles[id] ?? label}
                  aria-expanded={pressed}
                >
                  <Icon size="0.875rem" aria-hidden="true" />
                  {/* Named in a header wide enough for it, as on the phone (QC panel 3 #5, p6-19). */}
                  <span className="mari-window-header__label" aria-hidden="true">
                    {label}
                  </span>
                  {count > 0 ? (
                    <b className="mari-window-header__count" aria-hidden="true">
                      {count}
                    </b>
                  ) : null}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      <div className="flex shrink-0 items-center gap-1">
        {waitingCount > 0 ? (
          <button
            type="button"
            onClick={() => openPendingApprovals()}
            className="mari-chrome-control mari-chrome-control--compact font-semibold"
          >
            <ShieldAlert size="0.75rem" />
            <span>{localizeUi("mari.needsYou.headerStatus", { count: waitingCount })}</span>
          </button>
        ) : null}
        <div className="relative @min-[25rem]/mari-header:hidden">
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => setMenuOpen((current) => !current)}
            className="mari-omnibar-header-menu__trigger"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={localizeUi("ui.chat.homeprofessormarichat.headerMenu")}
            title={localizeUi("ui.chat.homeprofessormarichat.headerMenu")}
          >
            <Menu size="1.125rem" aria-hidden="true" />
          </button>
          {menuOpen ? (
            <div
              ref={menuRef}
              role="menu"
              aria-label={localizeUi("ui.chat.homeprofessormarichat.headerMenu")}
              className="mari-omnibar-header-menu__popover"
              // --card is translucent in some themes, and this opens over the transcript.
              style={{ background: "linear-gradient(var(--card), var(--card)) var(--background)" }}
            >
              {menuItems.map(({ id, Icon, label, count, pressed, disabled, onSelect }) => (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  aria-current={pressed ? "true" : undefined}
                  disabled={disabled}
                  onClick={() => {
                    setMenuOpen(false);
                    onSelect();
                  }}
                >
                  <Icon size="0.875rem" aria-hidden="true" />
                  <span>{label}</span>
                  {count > 0 ? <b>{count}</b> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {!embeddedTab && (
          <button
            type="button"
            onClick={closeChatWindow}
            className="mari-editor-action mari-accent-animated inline-flex shrink-0"
            aria-label={t("home.professorMari.close")}
            title={t("home.professorMari.close")}
          >
            <X size="1.125rem" />
          </button>
        )}
      </div>
    </div>
  );
}
