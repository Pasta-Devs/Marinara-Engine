// ──────────────────────────────────────────────
// UI overhaul: the Library page-header actions
//
// One rule for every Library page on every device: the title, then one row of actions at the end of the
// header, secondary actions first and the primary action (+ New, Upload) last. Each action keeps its label.
// When the row runs out of room the secondary actions move into a ⋯ menu (with their labels) one by one,
// the least important first (head-actions-fit.ts); when even the most important one, the ⋯ and the primary
// action don't fit beside the title, the whole row takes the line under the title, never a lone button.
// ──────────────────────────────────────────────
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ArchiveRestore, CheckSquare, Download, FolderPlus, Globe, MoreHorizontal, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { useKitMenu, type KitAction, type KitSelection } from "./LibraryKit";
import { fitHeadActions, headActionsMinWidth } from "./head-actions-fit";

export type HeadAction = {
  key: string;
  /** Shown on the button (unless iconOnly), as its accessible name and in the ⋯ menu. */
  label: string;
  icon: ReactNode;
  onSelect?: (event: MouseEvent<HTMLElement>) => void;
  /** A menu of its own (Game assets' New): the button opens it, the ⋯ lists it as a submenu. */
  submenu?: KitAction[];
  /** A small tool (New folder, Select) that shows only its icon in the row; the ⋯ still names it. */
  iconOnly?: boolean;
  /** How long it stays in the row as room runs out: higher stays longer (Import 3, Browse online 2, tools 1). */
  keep?: number;
  /** A switch (Select): drawn on and announced as pressed. */
  pressed?: boolean;
  disabled?: boolean;
  /** Tooltip, when it should say more than the label. */
  title?: string;
  anchor?: string;
  className?: string;
};

export type HeadPrimary = {
  label: string;
  /** Used only when even with everything else in the ⋯ the full label doesn't fit. */
  shortLabel?: string;
  icon: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  anchor?: string;
  /** Extra attributes some pages look the button up by (Connections' data-ov-add-account). */
  data?: Record<string, string>;
};

// The actions most pages share, so each reads, looks and collapses the same everywhere.
export function folderHeadAction(label: string, create: () => void): HeadAction {
  return { key: "folder", label, icon: <FolderPlus size={15} aria-hidden="true" />, iconOnly: true, onSelect: create };
}

export function selectHeadAction(label: string, selection: KitSelection): HeadAction {
  return {
    key: "select",
    label,
    icon: <CheckSquare size={15} aria-hidden="true" />,
    iconOnly: true,
    pressed: selection.on,
    onSelect: () => (selection.on ? selection.stop() : selection.start()),
  };
}

export function browseHeadAction(label: string, open: () => void, title?: string): HeadAction {
  return { key: "browse", label, title, icon: <Globe size={14} aria-hidden="true" />, keep: 2, onSelect: open };
}

/**
 * Recently deleted, showing this section's items (QC panel 7 p2-01): a small tool like the chat list's, the first to
 * move into the ⋯ when room runs out.
 */
export function trashHeadAction(label: string, open: () => void): HeadAction {
  return {
    key: "trash",
    label,
    icon: <ArchiveRestore size={15} aria-hidden="true" />,
    iconOnly: true,
    keep: 0,
    onSelect: open,
  };
}

/** Import keeps its word longest: a file to bring in is what a new user arrives with. */
export function importHeadAction(label: string, open: () => void): HeadAction {
  return { key: "import", label, icon: <Download size={14} aria-hidden="true" />, keep: 3, onSelect: open };
}

export function newHeadPrimary(label: string, shortLabel: string, onSelect: () => void): HeadPrimary {
  return { label, shortLabel, icon: <Plus size={14} aria-hidden="true" />, onSelect };
}

type Fit = { hidden: string; short: boolean };

export function LibraryHeadActions({
  actions,
  primary,
  lead,
  menuTitle,
  menuActions,
}: {
  actions: (HeadAction | null | false | undefined)[];
  primary?: HeadPrimary | null;
  /** Not collapsible, before the actions (the ultrawide "Show panel"). */
  lead?: ReactNode;
  /** The ⋯ menu's title on touch screens (the page title). */
  menuTitle?: string;
  /** The page's own actions, always in the ⋯ after any that didn't fit (Agents: Install all, Refresh). */
  menuActions?: KitAction[];
}) {
  const localize = useLocalizedUiText();
  const menu = useKitMenu({ keepOrder: true });
  const list = actions.filter((action): action is HeadAction => !!action);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const leadRef = useRef<HTMLSpanElement | null>(null);
  const [fit, setFit] = useState<Fit>({ hidden: "", short: false });
  const keepsRef = useRef<number[]>([]);
  keepsRef.current = list.map((action) => action.keep ?? 1);
  const alwaysMore = !!menuActions?.length;
  const shortLabel = primary?.shortLabel && primary.shortLabel !== primary.label ? primary.shortLabel : undefined;
  const signature = [
    ...list.map((action) => `${action.key}:${action.label}:${action.iconOnly ? 1 : 0}:${action.keep ?? 1}`),
    primary?.label ?? "",
    shortLabel ?? "",
    alwaysMore ? "more" : "",
  ].join("|");

  useLayoutEffect(() => {
    const row = rowRef.current;
    const ruler = rulerRef.current;
    if (!row || !ruler) return;
    const measure = () => {
      const keeps = keepsRef.current;
      const widths = Array.from(ruler.children, (child) => child.getBoundingClientRect().width);
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const items = keeps.map((keep, index) => ({ width: widths[index] ?? 0, keep }));
      const more = widths[keeps.length] ?? 0;
      const full = widths[keeps.length + 1] ?? 0;
      const short = widths[keeps.length + 2] ?? full;
      const leadBox = leadRef.current?.getBoundingClientRect().width ?? 0;
      const leadWidth = leadBox > 0 ? leadBox + gap : 0;
      const sizes = { gap, more, items, primary: full, primaryShort: short, alwaysMore };
      row.style.minWidth = `min(${Math.ceil(headActionsMinWidth(sizes) + leadWidth)}px, 100%)`;
      const next = fitHeadActions({ ...sizes, available: row.clientWidth - leadWidth });
      const hidden = keeps.map((_, index) => (next.shown[index] ? "1" : "0")).join("");
      setFit((was) => (was.hidden === hidden && was.short === next.short ? was : { hidden, short: next.short }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(ruler);
    if (leadRef.current) observer.observe(leadRef.current);
    return () => observer.disconnect();
  }, [signature]);

  const shownAt = (index: number) => fit.hidden[index] !== "0";
  const hidden = list.filter((_, index) => !shownAt(index));
  const button = (action: HeadAction, measuring = false) => (
    <button
      key={action.key}
      type="button"
      className={cn("ov-btn", action.iconOnly && "ov-btn--icon", action.pressed && "is-on", action.className)}
      disabled={action.disabled}
      aria-pressed={action.pressed === undefined ? undefined : action.pressed}
      aria-label={action.iconOnly ? action.label : undefined}
      aria-haspopup={action.submenu ? "menu" : undefined}
      title={action.title ?? (action.iconOnly ? action.label : undefined)}
      data-ov-anchor={measuring ? undefined : action.anchor}
      tabIndex={measuring ? -1 : undefined}
      onClick={(event) => {
        if (action.submenu) menu.openFromEvent(event, action.label, action.submenu, "button");
        else action.onSelect?.(event);
      }}
    >
      {action.icon}
      {action.iconOnly ? null : <span>{action.label}</span>}
    </button>
  );
  const moreLabel = localize("More actions");
  const moreButton = (measuring = false) => (
    <button
      key="more"
      type="button"
      className="ov-btn ov-btn--icon"
      aria-label={moreLabel}
      title={moreLabel}
      aria-haspopup="menu"
      tabIndex={measuring ? -1 : undefined}
      onClick={(event) =>
        menu.openFromEvent(
          event,
          menuTitle ?? moreLabel,
          [
            ...hidden.map((action): KitAction => ({
              key: action.key,
              label: action.label,
              icon: action.icon,
              disabled: action.disabled,
              submenu: action.submenu,
              onSelect: action.submenu ? undefined : () => action.onSelect?.(event),
            })),
            ...(menuActions ?? []),
          ],
          "button",
        )
      }
    >
      <MoreHorizontal size={15} aria-hidden="true" />
    </button>
  );
  const primaryButton = (short: boolean, measuring = false) =>
    primary ? (
      <button
        key={short ? "primary-short" : "primary"}
        type="button"
        className="ov-btn ov-btn--primary"
        disabled={primary.disabled}
        aria-label={primary.label}
        data-ov-anchor={measuring ? undefined : primary.anchor}
        tabIndex={measuring ? -1 : undefined}
        onClick={primary.onSelect}
        {...(measuring ? {} : primary.data)}
      >
        {primary.icon}
        <span>{short && shortLabel ? shortLabel : primary.label}</span>
      </button>
    ) : null;

  return (
    <div className="ov-head-actions" ref={rowRef} data-component="LibraryHeadActions">
      {/* Every button at its natural width, out of sight, so the row knows what fits. */}
      <div className="ov-head-actions__ruler" ref={rulerRef} aria-hidden="true" inert>
        {list.map((action) => button(action, true))}
        {moreButton(true)}
        {primary ? primaryButton(false, true) : <span />}
        {primary && shortLabel ? primaryButton(true, true) : null}
      </div>
      {lead ? (
        <span className="ov-head-actions__lead" ref={leadRef}>
          {lead}
        </span>
      ) : null}
      {list.map((action, index) => (shownAt(index) ? button(action) : null))}
      {hidden.length || alwaysMore ? moreButton() : null}
      {primaryButton(fit.short)}
      {menu.node}
    </div>
  );
}
