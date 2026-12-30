import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  ArrowUpDown,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  FolderPlus,
  MoreHorizontal,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { librarySortOptions } from "../../lib/library-sort-options";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { SearchInput } from "./SearchInput";
import { Select } from "./Select";
import { Button, IconButton } from "./Button";

/** Which panel's gradient the create button uses (`mari-panel-gradient--<tone>`). */
export type LibraryToolbarTone = "characters" | "personas" | "lorebooks" | "agents" | "presets" | "connections";

interface LibraryRowButton {
  label: string;
  title?: string;
  icon: LucideIcon;
  onClick: () => void;
  /** Why it can't be used here: greyed and announced as unavailable, but a click still reaches `onClick` to say so. */
  disabledReason?: string;
}

type ImportAction = { label: string; title: string; disabledReason?: string; unified?: boolean; onClick: () => void };

interface LibraryToolbarProps {
  /** A hidden tab has no width. Measure again before its first visible frame. */
  tabActive?: boolean;
  tone: LibraryToolbarTone;
  /**
   * The full-width button above the actions (Download, or the Agents panel's Agent Organizer).
   */
  library?: {
    download: LibraryRowButton & { badge?: string };
    /** The row's data-component, for e2e and theme hooks (CharacterLibraryActions …). */
    dataComponent?: string;
  };
  create: { label: string; title: string; onClick: () => void };
  importAction: ImportAction;
  select?: { active: boolean; label: string; title: string; onToggle: () => void; disabled?: boolean };
  search: { value: string; placeholder: string; onChange: (value: string) => void };
  /**
   * The sort menu next to the search field. It always offers Manual order, A–Z, Z–A, Newest and Oldest;
   * `extraOptions` adds panel-specific ones after them (Characters' Favorites), and `tokenSort` the size pair
   * (Most tokens, Fewest tokens) after those.
   */
  sort?: {
    value: string;
    label: string;
    onChange: (value: string) => void;
    extraOptions?: { value: string; label: string }[];
    tokenSort?: boolean;
  };
  /** Overflow menu (`⋯`) anchored in the trailing square button slot after Search / Sort. */
  moreActions?: {
    label?: string;
    items: ContextMenuItem[];
  };
  folder?: {
    label: string;
    onCreate: () => void;
    disabled?: boolean;
    /** A view toggle next to New Folder (the Regexes tab's Execution order, the Functions tab's Manual order). */
    toggle?: { label: string; active: boolean; onToggle: () => void };
    helper?: string;
  };
  /** Panel-specific filters under the folder row (Characters' favorite and tag pills, Agents' mode filter). */
  children?: ReactNode;
}

// The action row (Add, Import, Select): equal-width cells so dividers align with the 3-tab and 2-tab segmented
// rows above them, shrinking alike when words do not fit. `!`: the unlayered .mari-chrome-control sets flex-shrink 0
// (which .mari-panel-gradient-button does not, so Add alone would shrink) and the unlayered .mari-chrome-control--primary
// and .mari-panel-gradient-button padding beat plain utilities.
export const ACTION_BUTTON_LAYOUT = "min-w-0 flex-1 !shrink !px-2 text-xs";
const FOLDER_BUTTON_LAYOUT = "flex-1 justify-start text-[0.6875rem]";
/** Grey, as a button that can't be used here, though a click still says why. */
const UNAVAILABLE_BUTTON = "cursor-not-allowed grayscale opacity-45";
const SEGMENTED_BUTTON =
  "mari-chrome-segmented__button min-w-0 justify-center gap-1 overflow-hidden px-1.5 py-2 text-[0.6875rem] leading-normal";

interface SegmentedButton {
  id?: string;
  panelId?: string;
  label: string;
  title?: string;
  icon?: LucideIcon;
  onClick: () => void;
  /** See LibraryRowButton. */
  disabledReason?: string;
  /** A tab or toggle button's selected state. */
  pressed?: boolean;
  /** Small attention dot next to the label (e.g. broken jobs on Connections' Jobs tab). */
  attention?: boolean;
  /** `data-tour`: the name the introduction to AI roleplay finds the button by. */
  tour?: string;
}

/** A compact cell's icon and the gap after it, in rem (the Presets panel's four tabs). */
const COMPACT_ICON_REM = 0.75;
const COMPACT_GAP_REM = 0.125;
/** An action button's icon (0.8125rem) and the .mari-chrome-control gap after it (0.375rem). */
const ACTION_ICON_REM = 0.8125;
const ACTION_BESIDE_REM = ACTION_ICON_REM + 0.375;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Whether every label (`[data-fit-label]`) in a row still shows whole with an icon of `besideRem` (the icon and its
 * gap) before it. The font (the system's, or the one picked in Appearance) and the language set the labels' widths,
 * so this measures the text instead of guessing a cut-off width. It reads the room as if the icons were there, so
 * hiding them never changes the answer.
 * - `cells`: the row is a grid of equal cells, and each label must fit its own cell.
 * - `content`: the row is a flex row of buttons sized to their content, and the labelled buttons together, with the
 *   other buttons and the gaps between them, must fit the row's width.
 */
export function useIconsFit(
  rowRef: RefObject<HTMLElement | null>,
  {
    enabled,
    labels,
    besideRem,
    layout,
  }: { enabled: boolean; labels: string; besideRem: number; layout: "cells" | "content" },
) {
  const [fit, setFit] = useState(true);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!enabled || !row) return;
    const range = document.createRange();
    const textWidth = (label: Element) => {
      range.selectNodeContents(label);
      return range.getBoundingClientRect().width;
    };
    const check = () => {
      if (!row.clientWidth) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const beside = rem * besideRem;
      if (layout === "cells") {
        setFit(
          Array.from(row.querySelectorAll("[data-fit-label]")).every((label) => {
            const cell = label.parentElement!;
            const style = getComputedStyle(cell);
            const room = cell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - beside;
            return textWidth(label) <= room + 0.5;
          }),
        );
        return;
      }
      // Hidden children (the file inputs) take no room.
      const items = Array.from(row.children).filter((child) => child.getClientRects().length > 0);
      const needed = sum(
        items.map((item) => {
          const label = item.querySelector("[data-fit-label]");
          if (!label) return item.getBoundingClientRect().width;
          const style = getComputedStyle(item);
          const frame = ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"] as const;
          return textWidth(label) + beside + sum(frame.map((side) => parseFloat(style[side]) || 0));
        }),
      );
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      setFit(needed + gap * Math.max(0, items.length - 1) <= row.clientWidth + 0.5);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(row);
    // A font picked in Appearance changes the labels' sizes even when the row keeps its own.
    row.querySelectorAll("[data-fit-label]").forEach((label) => observer.observe(label));
    // A web font that arrives late changes the labels' widths.
    void document.fonts?.ready.then(check);
    return () => observer.disconnect();
  }, [rowRef, enabled, labels, besideRem, layout]);
  return fit;
}

/** Whether an action row's icons fit beside their labels (see useIconsFit); Chats' row and LibraryToolbar's share it. */
export function useActionIconsFit(rowRef: RefObject<HTMLElement | null>, labels: string, enabled = true) {
  return useIconsFit(rowRef, { enabled, labels, besideRem: ACTION_BESIDE_REM, layout: "cells" });
}

/** An action button's content: its icon, while the row has room for it (useActionIconsFit), and its short label. */
export function ActionContent({
  icon: Icon,
  label,
  showIcon,
  iconClassName,
}: {
  icon: LucideIcon;
  label: string;
  showIcon: boolean;
  iconClassName?: string;
}) {
  return (
    <>
      {showIcon ? <Icon size={`${ACTION_ICON_REM}rem`} className={cn("shrink-0", iconClassName)} /> : null}
      <span data-fit-label="" className="min-w-0 truncate">
        {label}
      </span>
    </>
  );
}

/**
 * One long button split by "|": the library Download row, and the Presets panel's Prompts | Regexes | Tools |
 * Profiles, so every panel's top row has the same height and look.
 */
export function SegmentedButtons({
  buttons,
  dataComponent,
  groupLabel,
  mode = "group",
}: {
  buttons: SegmentedButton[];
  dataComponent?: string;
  /** Names the row as a group of tabs or action buttons. */
  groupLabel?: string;
  /** Use `"tabs"` when buttons switch content panels (`role="tablist"` / `role="tab"` + arrow-key navigation). */
  mode?: "group" | "tabs";
}) {
  // Narrower cells (the Presets panel's four tabs) get a smaller icon and tighter spacing. Where a label would still
  // be cut short beside its icon, every icon of the row steps aside, so the labels always show whole.
  const compact = buttons.length > 2;
  const isTabs = mode === "tabs";
  const rowRef = useRef<HTMLDivElement>(null);
  const iconsFit = useIconsFit(rowRef, {
    enabled: compact && buttons.some((button) => button.icon),
    labels: buttons.map((button) => button.label).join("\n"),
    besideRem: COMPACT_ICON_REM + COMPACT_GAP_REM,
    layout: "cells",
  });
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!isTabs || buttons.length === 0) return;
    let nextIndex = -1;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % buttons.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = buttons.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    buttons[nextIndex]?.onClick();
    const tabs = rowRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIndex]?.focus();
  };
  return (
    <div
      ref={rowRef}
      className={cn("mari-chrome-segmented", buttons.length === 2 && "mari-chrome-segmented--two")}
      data-component={dataComponent}
      role={isTabs ? "tablist" : groupLabel ? "group" : undefined}
      aria-label={groupLabel}
      // The unlayered .mari-chrome-segmented rule beats grid-cols-* utilities.
      style={{ gridTemplateColumns: `repeat(${buttons.length}, minmax(0, 1fr))` }}
    >
      {buttons.map(
        ({ id, panelId, label, title, icon: Icon, onClick, disabledReason, pressed, attention, tour }, index) => (
          <button
            key={id ?? label}
            id={id}
            type="button"
            role={isTabs ? "tab" : undefined}
            onClick={onClick}
            onKeyDown={isTabs ? (event) => handleTabKeyDown(event, index) : undefined}
            tabIndex={isTabs ? (pressed ? 0 : -1) : undefined}
            // `!`: the unlayered .mari-chrome-segmented__button gap beats a plain gap utility.
            className={cn(SEGMENTED_BUTTON, compact && "!gap-0.5 px-0.5", disabledReason && UNAVAILABLE_BUTTON)}
            title={disabledReason ?? title ?? label}
            aria-disabled={disabledReason ? true : undefined}
            aria-pressed={isTabs ? undefined : pressed}
            aria-selected={isTabs ? Boolean(pressed) : undefined}
            aria-controls={isTabs ? panelId : undefined}
            data-tour={tour}
          >
            {Icon && (!compact || iconsFit) ? (
              <span className="shrink-0 leading-none">
                <Icon size={compact ? `${COMPACT_ICON_REM}rem` : "0.875rem"} />
              </span>
            ) : null}
            <span data-fit-label="" className="min-w-0 truncate pb-px leading-normal">
              {label}
            </span>
            {attention ? (
              <span
                aria-hidden="true"
                data-segmented-attention=""
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--warning)]"
              />
            ) : null}
          </button>
        ),
      )}
    </div>
  );
}

/** Shared folder expansion state for library panels (single toggle + Fold all / Open all). */
export function useFolderExpansion(folderIds: readonly string[]) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const isExpanded = useCallback((id: string) => expandedIds.has(id), [expandedIds]);
  const toggle = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const expand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);
  const collapse = useCallback((id: string) => {
    setExpandedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);
  const openAll = useCallback(() => setExpandedIds(new Set(folderIds)), [folderIds]);
  const foldAll = useCallback(() => setExpandedIds(new Set()), []);
  const singleId = useMemo(
    () => (expandedIds.size === 1 ? (expandedIds.values().next().value ?? null) : null),
    [expandedIds],
  );
  const allExpanded = folderIds.length > 0 && folderIds.every((id) => expandedIds.has(id));
  const allCollapsed = folderIds.every((id) => !expandedIds.has(id));
  return { expandedIds, singleId, isExpanded, toggle, expand, collapse, openAll, foldAll, allExpanded, allCollapsed };
}

/** Shared "Fold all folders" / "Open all folders" items for `LibraryToolbar`'s `moreActions` menu. */
export function buildFolderCollapseActions(
  localizeUi: (key: string) => string,
  {
    hasFolders,
    allCollapsed,
    allExpanded,
    forcedOpen = false,
    onFoldAll,
    onOpenAll,
  }: {
    hasFolders: boolean;
    allCollapsed: boolean;
    allExpanded: boolean;
    /** Active search/filter forces matching folders open, so bulk fold/open cannot take effect. */
    forcedOpen?: boolean;
    onFoldAll: () => void;
    onOpenAll: () => void;
  },
): ContextMenuItem[] {
  return [
    {
      label: localizeUi("ui.librarytoolbar.foldAllFolders"),
      icon: <ChevronsDownUp size="0.75rem" />,
      disabled: !hasFolders || forcedOpen || allCollapsed,
      onSelect: onFoldAll,
    },
    {
      label: localizeUi("ui.librarytoolbar.openAllFolders"),
      icon: <ChevronsUpDown size="0.75rem" />,
      disabled: !hasFolders || forcedOpen || allExpanded,
      onSelect: onOpenAll,
    },
  ];
}

/**
 * The toolbar every library panel shares (Characters, Personas, Lorebooks, Agents, Connections and Presets tabs):
 * an optional library row, create / import / select, search with sort and optional `⋯` menu, New Folder, then filters.
 * Rows are typed props rather than slots so a new panel gets the same markup instead of a drifting copy.
 */
export function LibraryToolbar({
  tabActive = true,
  tone,
  library,
  create,
  importAction,
  select,
  search,
  sort,
  moreActions,
  folder,
  children,
}: LibraryToolbarProps) {
  const { t: localizeUi } = useUiTranslation();
  const importBlocked = Boolean(importAction.disabledReason);
  // A library filling the window has the width for one row of controls; stacked full-width bars would push the cards down.
  const full = useUIStore((s) => s.libraryFullscreen === tone);
  const actionRowRef = useRef<HTMLDivElement>(null);
  const [moreMenu, setMoreMenu] = useState<{ x: number; y: number; keyboard: boolean } | null>(null);
  const isUnified = importAction.unified === true;
  const actionLabels = {
    add: localizeUi("ui.librarytoolbar.add"),
    import: isUnified ? localizeUi("ui.librarytoolbar.importExport") : localizeUi("ui.librarytoolbar.import"),
  };
  // The second argument only tells the fit check when to measure again: when a word changes (the language) or a
  // button comes or goes. The words themselves are read from the row.
  const showIcons = useActionIconsFit(actionRowRef, [actionLabels.add, actionLabels.import].join("\n"), tabActive);
  const moreLabel = moreActions?.label ?? localizeUi("ui.librarytoolbar.moreActions");
  const allMoreItems: ContextMenuItem[] = [
    ...(select
      ? [
          {
            label: select.label,
            icon: <Check size="0.75rem" />,
            disabled: select.disabled,
            onSelect: select.onToggle,
          },
        ]
      : []),
    ...(moreActions?.items ?? []),
  ];

  return (
    <div className={full ? "contents md:flex md:shrink-0 md:flex-wrap md:items-center md:gap-2" : "contents"}>
      {library && (
        <Button
          onClick={library.download.onClick}
          variant="primary"
          className={cn(
            "w-full whitespace-nowrap text-xs",
            full && "md:order-3 md:w-auto",
            library.download.disabledReason && UNAVAILABLE_BUTTON,
          )}
          data-component={library.dataComponent}
          data-tour={`download-${tone}`}
          // aria-disabled, not disabled: the click still reaches the handler, which says why.
          aria-disabled={library.download.disabledReason ? true : undefined}
          title={library.download.disabledReason ?? library.download.title}
        >
          <library.download.icon size="0.875rem" />
          {library.download.label}
          {library.download.badge && (
            <span className="rounded-md bg-[var(--marinara-chat-chrome-accent,var(--primary))] px-1.5 py-0.5 text-[0.625rem] font-semibold leading-none text-[var(--primary-foreground)]">
              {library.download.badge}
            </span>
          )}
        </Button>
      )}

      {/* Add and Import / Export: two equal halves aligned with the Download row above. */}
      <div ref={actionRowRef} className={cn("flex gap-2", full && "md:order-2 md:w-80")}>
        <button
          type="button"
          onClick={create.onClick}
          className={`mari-panel-gradient-button mari-panel-gradient--${tone} ${ACTION_BUTTON_LAYOUT}`}
          aria-label={create.label}
          title={create.title}
          data-tour={`add-${tone}`}
        >
          <ActionContent icon={Plus} label={actionLabels.add} showIcon={showIcons} />
        </button>
        <Button
          // aria-disabled, not disabled: the title stays reachable, and the click still reaches the panel's
          // handler so it can say why (Agents shows a toast, the only explanation on touch screens).
          onClick={() => importAction.onClick()}
          data-library-toolbar-secondary=""
          variant="primary"
          className={cn(ACTION_BUTTON_LAYOUT, importBlocked && UNAVAILABLE_BUTTON)}
          aria-label={importAction.label}
          aria-disabled={importBlocked || undefined}
          title={importAction.disabledReason ?? importAction.title}
          data-tour={`import-${tone}`}
        >
          <ActionContent icon={isUnified ? ArrowUpDown : Download} label={actionLabels.import} showIcon={showIcons} />
        </Button>
      </div>

      <div className={cn("flex gap-1.5", full && "md:order-1 md:min-w-72 md:flex-1")}>
        <SearchInput
          value={search.value}
          onChange={search.onChange}
          label={search.placeholder}
          placeholder={search.placeholder}
          size="compact"
          className="h-10 flex-1 md:h-9"
        />
        {sort && (
          <div className="relative" title={localizeUi("ui.panels.agentspanel.sortOrder")}>
            {/* The sort icon below stands in for the Select's own chevron, so that one is hidden. */}
            <Select
              value={sort.value}
              options={[
                {
                  value: "custom",
                  label: localizeUi("dragDrop.manualOrder"),
                  description: localizeUi("dragDrop.manualOrderHelp"),
                },
                ...librarySortOptions(localizeUi, {
                  az: "name-asc",
                  za: "name-desc",
                  newest: "newest",
                  oldest: "oldest",
                }),
                ...(sort.extraOptions ?? []).map((option) => ({ value: option.value, label: option.label })),
                ...(sort.tokenSort
                  ? librarySortOptions(localizeUi, { mostTokens: "tokens-desc", fewestTokens: "tokens-asc" })
                  : []),
              ]}
              onChange={sort.onChange}
              searchable={false}
              className="mari-chrome-field mari-chrome-sort-field mari-accent-animated h-10 py-0 pl-2.5 pr-7 text-[0.6875rem] md:h-9 [&>svg]:hidden"
              label={sort.label}
            />
            <ArrowUpDown
              size="0.625rem"
              className="mari-chrome-field-icon mari-chrome-sort-icon mari-accent-animated pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
            />
          </div>
        )}
        {allMoreItems.length > 0 && (
          <>
            <IconButton
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setMoreMenu({ x: rect.right, y: rect.bottom + 4, keyboard: event.detail === 0 });
              }}
              size="small"
              selected={select?.active}
              className="h-10 w-10 shrink-0 justify-center p-0! md:h-9 md:w-9"
              label={moreLabel}
              aria-haspopup="menu"
              aria-expanded={Boolean(moreMenu)}
            >
              <MoreHorizontal size="0.875rem" aria-hidden="true" />
            </IconButton>
            {moreMenu && (
              <ContextMenu
                x={moreMenu.x}
                y={moreMenu.y}
                align="end"
                autoFocus={moreMenu.keyboard}
                onClose={() => setMoreMenu(null)}
                items={allMoreItems}
              />
            )}
          </>
        )}
      </div>

      {folder && (
        <div className={cn("flex flex-col gap-0.5", full && "md:order-4")}>
          <div className="flex items-center gap-1">
            <Button size="small" onClick={folder.onCreate} disabled={folder.disabled} className={FOLDER_BUTTON_LAYOUT}>
              <FolderPlus size="0.75rem" />
              {folder.label}
            </Button>
            {folder.toggle && (
              <Button
                size="small"
                selected={folder.toggle.active}
                aria-pressed={folder.toggle.active}
                onClick={folder.toggle.onToggle}
                className={FOLDER_BUTTON_LAYOUT}
              >
                <ArrowUpDown size="0.75rem" />
                {folder.toggle.label}
              </Button>
            )}
          </div>
          {folder.helper && <p className="mari-folder-helper">{folder.helper}</p>}
        </div>
      )}

      <div className={full ? "contents md:order-5 md:flex md:basis-full md:flex-col md:gap-2" : "contents"}>
        {children}
      </div>
    </div>
  );
}
