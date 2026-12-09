// ──────────────────────────────────────────────
// Picker parts: the pieces every picker list is made of: the search box, the rows, the folder
// headers, "Add all" and the keyboard. CharacterPickerList (personas, characters) and
// PickerFolderList (presets, lorebooks) only bring their data; a change here reaches all of them.
// ──────────────────────────────────────────────
import { useEffect, useReducer, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { Check, ChevronDown, ChevronRight, Folder, FolderOpen, Search, X } from "lucide-react";
import type { FolderTreeItem } from "@marinara-engine/shared";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { cn } from "../../lib/utils";
import { folderIndentStyle, folderTreeRows, type FolderTree } from "../../lib/folder-tree";

/** Items in no folder get their own "Ungrouped" folder only from this many; fewer sit loose under the folders. */
export const UNGROUPED_FOLDER_MIN = 8;

/** A folder's own rows, and the rows of it and its subfolders without repeats (#10402): its count and "Add all". */
export type PickerFolderContent<T> = { own: readonly T[]; all: readonly T[] };

/** Every folder's content, from the rows each one holds itself. A folder whose `all` is empty is left out of a list. */
export function pickerFolderContents<F extends FolderTreeItem, T extends { id: string }>(
  tree: FolderTree<F>,
  ownOf: (folder: F) => readonly T[],
): Map<string, PickerFolderContent<T>> {
  const contents = new Map<string, PickerFolderContent<T>>();
  const visit = (folder: F): readonly T[] => {
    const own = ownOf(folder);
    const all = new Map(own.map((item) => [item.id, item]));
    for (const child of tree.childrenOf(folder.id)) {
      for (const item of visit(child)) if (!all.has(item.id)) all.set(item.id, item);
    }
    const content = { own, all: [...all.values()] };
    contents.set(folder.id, content);
    return content.all;
  };
  tree.roots.forEach(visit);
  return contents;
}

/** The first folder in tree order that holds row `id` itself, then the folders it sits inside: those to open to show it. */
export function pickerFoldersToOpen<F extends FolderTreeItem>(
  tree: FolderTree<F>,
  contents: ReadonlyMap<string, PickerFolderContent<{ id: string }>>,
  id: string,
): string[] {
  const holder = folderTreeRows(tree).find(({ folder }) => contents.get(folder.id)?.own.some((row) => row.id === id));
  const open: string[] = [];
  for (let at = holder?.folder.id ?? null; at; at = tree.parentOf(at)) open.push(at);
  return open;
}

// Phone rows are 52 px, the S.O.U.P. list-row height.
const ROW = "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors max-md:min-h-13";
// The keyboard ring: the search keeps focus, so the highlighted row is marked, not focused.
const ACTIVE_RING =
  "data-[active=true]:ring-2 data-[active=true]:ring-[var(--marinara-chat-chrome-focus-ring,currentColor)]";

export function PickerSearch({
  inputRef,
  listId,
  label,
  value,
  onChange,
  onKeyDown,
  autoFocus,
  combobox,
}: {
  /** The list under it is a listbox of options: the box is its combobox, so the ringed row reads as the choice. */
  combobox?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  listId: string;
  /** Placeholder and accessible name. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className="mx-2 mt-2 flex items-center gap-2 rounded-lg border border-foreground/10 bg-foreground/[0.04] px-2.5 py-2 text-foreground/55 focus-within:border-foreground/25">
      <Search size="0.875rem" className="shrink-0" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        ref={inputRef}
        role={combobox ? "combobox" : undefined}
        aria-expanded={combobox ? true : undefined}
        aria-autocomplete={combobox ? "list" : undefined}
        aria-controls={listId}
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={label}
        className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-foreground/40 max-md:text-base"
      />
    </label>
  );
}

/**
 * The picker keyboard: the search keeps focus, arrows move a ring over the enabled
 * `[data-pick-row]` buttons in the list, Enter clicks the ringed one. Returns the search box's key handler.
 */
export function usePickerKeyboard({
  listRef,
  searchRef,
  listId,
  query,
}: {
  listRef: RefObject<HTMLElement | null>;
  /** The element holding focus: the search box, or the list itself when there is none. */
  searchRef: RefObject<HTMLElement | null>;
  listId: string;
  query: string;
}) {
  const [active, setActive] = useState(0);
  // The ring follows an element, not a number: virtual lists mount only the rows in view, so the
  // index of a row shifts while the list scrolls.
  const activeEl = useRef<HTMLButtonElement | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // A ring moved by the mouse never scrolls the list; only the arrow keys do.
  const fromPointer = useRef(false);
  // After a new search the ring returns to the first row, once the list has scrolled back to it.
  const ringFirst = useRef(true);
  const lastQuery = useRef(query);
  useEffect(() => {
    fromPointer.current = false;
    activeEl.current = null;
    ringFirst.current = true;
    listRef.current?.scrollTo?.({ top: 0 });
    setActive(0);
  }, [query]);
  const rows = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-pick-row]:not(:disabled)") ?? []);
  const activeIndex = (list: HTMLButtonElement[]) => {
    const at = activeEl.current ? list.indexOf(activeEl.current) : -1;
    if (at >= 0) return at;
    // The ringed row scrolled out of the mounted window: continue from the first row in view.
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    const inView = list.findIndex((row) => row.getBoundingClientRect().top >= top);
    return inView >= 0 ? inView : Math.min(active, list.length - 1);
  };
  // The ring follows the mouse, so arrows continue from the row under it. Touch is left out:
  // a scrolling finger would drag the ring along.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const row = (event.target as Element | null)?.closest?.("[data-pick-row]");
      const all = rows();
      const index = row ? all.indexOf(row as HTMLButtonElement) : -1;
      if (index < 0) return;
      fromPointer.current = true;
      activeEl.current = all[index]!;
      setActive(index);
    };
    list.addEventListener("pointermove", onPointerMove);
    return () => list.removeEventListener("pointermove", onPointerMove);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listRef]);
  // After every render, and whenever a virtual list mounts other rows: rows come and go as
  // folders open, searches change and the list scrolls.
  const mark = () => {
    const all = rows();
    // Like a native select, the keys start from the current choice when the list opens.
    const current =
      ringFirst.current && !query ? all.find((row) => row.getAttribute("aria-current") === "true") : undefined;
    if (current && !activeEl.current) {
      activeEl.current = current;
      ringFirst.current = false;
    } else if (
      !(activeEl.current && all.includes(activeEl.current)) &&
      all.length &&
      (listRef.current?.scrollTop ?? 0) <= 2
    ) {
      activeEl.current = all[ringFirst.current ? 0 : Math.min(active, all.length - 1)]!;
      ringFirst.current = false;
    }
    all.forEach((row, i) => {
      row.id = `${listId}-row-${i}`;
      if (row === activeEl.current) row.dataset.active = "true";
      else delete row.dataset.active;
    });
    const activeRow = activeEl.current && all.includes(activeEl.current) ? activeEl.current : null;
    if (activeRow) searchRef.current?.setAttribute("aria-activedescendant", activeRow.id);
    else searchRef.current?.removeAttribute("aria-activedescendant");
  };
  const markRef = useRef(mark);
  markRef.current = mark;
  useEffect(mark);
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => markRef.current());
    });
    observer.observe(list, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [listRef]);
  useEffect(() => {
    const searched = lastQuery.current !== query;
    lastQuery.current = query;
    if (fromPointer.current) {
      fromPointer.current = false;
      return;
    }
    if (!searched) activeEl.current?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, query]);
  // A virtual list mounts the far end only after it scrolls there, so a wrap waits for it.
  const wrapping = useRef(false);
  const wrapFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(wrapFrame.current), []);
  const ringRow = (end: "first" | "last") => {
    const all = rows();
    const row = end === "first" ? all[0] : all[all.length - 1];
    if (!row) return;
    activeEl.current = row;
    setActive(end === "first" ? 0 : all.length - 1);
    redraw();
    row.scrollIntoView?.({ block: "nearest" });
  };
  const wrapTo = (end: "first" | "last") => {
    const list = listRef.current;
    if (!list?.querySelector("[data-virtual-list]")) return ringRow(end);
    wrapping.current = true;
    let previous: Element | undefined;
    let frames = 0;
    const step = () => {
      list.scrollTop = end === "first" ? 0 : list.scrollHeight;
      const all = rows();
      const row = end === "first" ? all[0] : all[all.length - 1];
      const atEnd = end === "first" ? list.scrollTop <= 2 : list.scrollTop + list.clientHeight >= list.scrollHeight - 2;
      if ((row && row === previous && atEnd) || ++frames > 30) {
        wrapping.current = false;
        ringRow(end);
        return;
      }
      previous = row;
      wrapFrame.current = requestAnimationFrame(step);
    };
    wrapFrame.current = requestAnimationFrame(step);
  };
  // True when the virtual list holding this row has more rows past it that are not mounted.
  const moreBeyond = (row: HTMLElement, down: boolean) => {
    const box = row.closest("[data-virtual-list]")?.getBoundingClientRect();
    const wrapper = row.closest("[data-index]")?.getBoundingClientRect();
    if (!box || !wrapper) return false;
    return down ? box.bottom - wrapper.bottom > 2 : wrapper.top - box.top > 2;
  };
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const all = rows();
    const count = all.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      // A hover over the already-ringed row leaves the flag set; the keys always scroll.
      fromPointer.current = false;
      if (!count || wrapping.current) return;
      const down = event.key === "ArrowDown";
      const next = activeIndex(all) + (down ? 1 : -1);
      if (next < 0 || next >= count) {
        const list = listRef.current;
        if (list && moreBeyond(all[down ? count - 1 : 0]!, down)) {
          list.scrollBy({ top: (down ? 1 : -1) * list.clientHeight * 0.5 });
        } else wrapTo(down ? "first" : "last");
        return;
      }
      activeEl.current = all[next]!;
      setActive(next);
      redraw();
      // Not left to the effect: a recycled virtual row keeps its index, so `active` may not change.
      all[next]!.scrollIntoView?.({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      all[activeIndex(all)]?.click();
    }
  };
}

/**
 * Scrolls a picker list to its picked row, moving only the list itself (never the page or panel around it).
 * Run it once the list has its final height: a popover gets that only after it is placed.
 */
export function scrollPickedRow(list: HTMLElement | null) {
  if (!list) return;
  const row = list.querySelector<HTMLElement>('[aria-current="true"]');
  if (!row) return;
  const rowBox = row.getBoundingClientRect();
  const listBox = list.getBoundingClientRect();
  if (rowBox.top >= listBox.top && rowBox.bottom <= listBox.bottom) return;
  list.scrollTop += rowBox.top - listBox.top - (listBox.height - rowBox.height) / 2;
}

export type PickRowState = "off" | "include" | "exclude";

export type PickerSelectedPill = {
  id: string;
  label: string;
  /** Optional leading visual (avatar, icon, or exclude mark). */
  leading?: ReactNode;
  /** Visual tone: default neutral pill, primary include, or destructive exclude. */
  tone?: "default" | "include" | "exclude";
  removeLabel: string;
  onRemove: () => void;
};

/** Wrap strip of currently picked items at the top of a multi-pick window, shared by character, lorebook, and tag pickers. */
export function PickerSelectedPills({
  pills,
  disabled,
  trailing,
}: {
  pills: readonly PickerSelectedPill[];
  disabled?: boolean;
  trailing?: ReactNode;
}) {
  if (pills.length === 0 && !trailing) return null;
  return (
    <div className="flex max-h-24 shrink-0 flex-wrap items-center gap-1.5 overflow-y-auto px-2 py-2">
      {pills.map((pill) => (
        <span
          key={pill.id}
          className={cn(
            "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full text-[0.6875rem] max-sm:h-9 max-sm:text-[13px]",
            pill.leading ? "pl-0.5 pr-1" : "pl-2.5 pr-1",
            pill.tone === "include"
              ? "bg-[var(--primary)]/15 text-foreground ring-1 ring-[var(--primary)]/35"
              : pill.tone === "exclude"
                ? "bg-[var(--destructive)]/15 text-[var(--destructive)] ring-1 ring-[var(--destructive)]/35"
                : "bg-foreground/10",
          )}
        >
          {pill.leading}
          <span className="truncate">{pill.label}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={pill.onRemove}
            aria-label={pill.removeLabel}
            className="relative after:absolute after:-inset-3 after:content-[''] flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-foreground/55 hover:bg-foreground/10 hover:text-foreground disabled:opacity-50"
          >
            <X size="0.6875rem" />
          </button>
        </span>
      ))}
      {trailing}
    </div>
  );
}

export function PickRow({
  picked,
  pickState,
  multiple,
  onClick,
  art,
  title,
  subtitle,
  badge,
  action,
  indented,
  disabledReason,
  busy,
  option,
}: {
  picked: boolean;
  /** Tri-state override for multi-pick lists that support exclude (NOT). Defaults to include/off from `picked`. */
  pickState?: PickRowState;
  multiple?: boolean;
  onClick: () => void;
  /** The avatar or picture at the start of the row. */
  art?: ReactNode;
  title: string;
  subtitle?: string | null;
  badge?: ReactNode;
  /** Optional trailing sibling control (e.g. a subtle delete-tag button), kept outside the row button for valid HTML. */
  action?: ReactNode;
  indented?: boolean;
  /** Greys the row out, with this as the subtitle. */
  disabledReason?: string;
  busy?: boolean;
  /** A row of a `role="listbox"` list (no search box): an option, so the list's aria-activedescendant has a target. */
  option?: boolean;
}) {
  const { t } = useEngineTranslation();
  const disabled = disabledReason !== undefined;
  const state: PickRowState = pickState ?? (picked ? "include" : "off");
  const isIncluded = state === "include";
  const isExcluded = state === "exclude";
  const button = (
    <button
      type="button"
      data-pick-row
      title={title}
      disabled={disabled || busy}
      onClick={onClick}
      role={option ? "option" : undefined}
      aria-selected={option ? isIncluded : undefined}
      aria-pressed={multiple && !option ? (isExcluded ? "mixed" : isIncluded) : undefined}
      aria-current={!multiple && isIncluded ? "true" : undefined}
      className={cn(
        ROW,
        "relative",
        action && "min-w-0 flex-1",
        ACTIVE_RING,
        isIncluded && !multiple ? "bg-foreground/10 text-foreground" : "hover:bg-foreground/[0.06]",
        indented && "pl-6",
        disabled && "cursor-default opacity-45 hover:bg-transparent",
      )}
    >
      {multiple && (
        <span
          aria-hidden="true"
          className={cn(
            "flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border-[1.5px]",
            isIncluded
              ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
              : isExcluded
                ? "border-[var(--destructive)] bg-[var(--destructive)] text-[var(--destructive-foreground,white)]"
                : "border-foreground/35",
          )}
        >
          {isIncluded && <Check size="0.75rem" strokeWidth={3} />}
          {isExcluded && <X size="0.75rem" strokeWidth={3} />}
        </span>
      )}
      {art}
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          className={cn(
            "truncate text-xs font-medium",
            isIncluded && "text-foreground",
            isExcluded && "text-[var(--destructive)]",
          )}
        >
          {title}
        </span>
        {isExcluded && <span className="sr-only">{t("ui.tagfilter.stateExcluded")}</span>}
        {(disabledReason ?? subtitle) && (
          // Two lines before it cuts off, so a short hint (a sort's keyboard tip) reads in full.
          <span className="line-clamp-2 break-words text-[0.6875rem] leading-tight text-foreground/50">
            {disabledReason ?? subtitle}
          </span>
        )}
      </span>
      {badge}
      {isIncluded && !multiple && <Check size="0.875rem" className="ml-auto shrink-0 text-[var(--primary)]" />}
    </button>
  );
  if (!action) return button;
  return (
    <div className="group/pick-row flex items-center gap-0.5">
      {button}
      {action}
    </div>
  );
}

export function FolderToggle({
  open,
  onClick,
  label,
  count,
  icon,
}: {
  open: boolean;
  onClick: () => void;
  label: string;
  count: ReactNode;
  /** Replaces the folder icon (such as "Play as a character"). */
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      data-pick-row
      onClick={onClick}
      aria-expanded={open}
      className={cn(ROW, "text-xs hover:bg-foreground/[0.06]", ACTIVE_RING)}
    >
      {open ? (
        <ChevronDown size="0.75rem" className="shrink-0 text-foreground/40" />
      ) : (
        <ChevronRight size="0.75rem" className="shrink-0 text-foreground/40" />
      )}
      {icon ??
        (open ? (
          <FolderOpen size="0.875rem" className="shrink-0 text-foreground/45" />
        ) : (
          <Folder size="0.875rem" className="shrink-0 text-foreground/45" />
        ))}
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      <span className="text-[0.6875rem] tabular-nums text-foreground/45">{count}</span>
    </button>
  );
}

/** A folder that cannot collapse (the only one): a plain label instead of a toggle. */
export function FolderLabel({ label, count }: { label: string; count: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-2 px-2 text-xs">
      <FolderOpen size="0.875rem" className="shrink-0 text-foreground/45" />
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      <span className="text-[0.6875rem] tabular-nums text-foreground/45">{count}</span>
    </div>
  );
}

/**
 * A folder block: its header (toggle or label), "Add all (N)" when `addable` has ids, and its rows when open.
 * A subfolder goes among its parent's rows (above them), `nested`: each level sits one indent further in.
 */
export function PickerFolder({
  header,
  addable,
  onAdd,
  busy,
  open,
  nested,
  children,
}: {
  header: ReactNode;
  addable: readonly string[];
  onAdd?: (ids: string[]) => void;
  busy?: boolean;
  open: boolean;
  nested?: boolean;
  children: ReactNode;
}) {
  const { t } = useEngineTranslation();
  return (
    <div style={nested ? folderIndentStyle(1) : undefined}>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">{header}</div>
        {addable.length > 0 && onAdd && (
          <button
            type="button"
            data-pick-row
            disabled={busy}
            onClick={() => onAdd([...addable])}
            className={cn(
              "shrink-0 rounded-lg px-2 py-1.5 text-[0.6875rem] font-medium text-[var(--primary)] hover:bg-foreground/[0.06] max-md:min-h-12",
              ACTIVE_RING,
            )}
          >
            {t("ui.characterselect.addAll", { count: addable.length })}
          </button>
        )}
      </div>
      {open && children}
    </div>
  );
}

/** The thin line under leading rows such as None. */
export function PickerDivider() {
  return <div className="mx-2 my-1 h-px bg-foreground/10" />;
}
