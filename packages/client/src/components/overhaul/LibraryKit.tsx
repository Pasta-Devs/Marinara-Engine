// ──────────────────────────────────────────────
// UI overhaul: shared Library list tools
//
// The pieces every Library page uses for working with several items at once
// and keeping them tidy, so the new layout has what the classic panels had:
//   • Select: checkboxes, then one bar at the bottom (Move to, Export, Delete…)
//   • "⋯" on each row or card (and right-click / long-press): one shared order
//     (row-menu-order.ts): Open, Rename, Tags, Duplicate, Move to folder, …, Delete
//   • Folders: collapsible groups above the loose items, + New folder
//   • My order: drag rows into your own order (no grip handle: the whole row)
// Folder data stays where the classic panels keep it, so both layouts agree.
// ──────────────────────────────────────────────
import { isKeyboardContextMenu } from "../../hooks/use-menu-keyboard";
import { useUIStore } from "../../stores/ui.store";
import { useBackSteps } from "../../hooks/use-back-steps";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderInput,
  FolderPlus,
  FolderTree,
  ImageOff,
  ImagePlus,
  MinusSquare,
  MoreHorizontal,
  Palette,
  Pencil,
  Pipette,
  Plus,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import type { InsertEdge } from "../../lib/library-order";
import { RowActionSheet } from "./RowActionSheet";
import { orderRowMenu } from "./row-menu-order";
import { translate } from "../../localization/i18n";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { cn } from "../../lib/utils";
import { useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { confirmNonEmptyFolderDelete, showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { confirmSoftDelete } from "../../lib/soft-delete-confirm";
import { toastMovedToRecentlyDeleted, type LibraryTrashKind } from "../../lib/library-trash";
import { api } from "../../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../../lib/file-download";
import { toast } from "sonner";
import {
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
  type LibraryFolderScope,
} from "../../hooks/use-library-folders";
import {
  useCharacterGroups,
  useCreateGroup,
  useCreatePersonaGroup,
  useDeleteGroup,
  useDeletePersonaGroup,
  usePersonaGroups,
  useUpdateGroup,
  useUpdatePersonaGroup,
} from "../../hooks/use-characters";
import { useTranslation as useUiTranslation } from "react-i18next";
import { folderNestTargets, folderTree, MAX_FOLDER_DEPTH, nestFolders } from "../../lib/folder-tree";

// ── Actions ──

export type KitAction = {
  key: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** Opens a second list in the same place (Move to folder). */
  submenu?: KitAction[];
  onSelect?: () => void;
};

function isTouchScreen() {
  return typeof window !== "undefined" && window.matchMedia?.("(hover: none) and (any-pointer: coarse)").matches;
}

/**
 * One open menu at a time for a page: the "⋯" buttons, right-click and long-press all open it.
 * Touch screens get the bottom action sheet, pointers a small menu by the button.
 */
export function useKitMenu({ keepOrder = false }: { keepOrder?: boolean } = {}) {
  const localize = useLocalizedUiText();
  const [menu, setMenu] = useState<{
    title: string;
    actions: KitAction[];
    x: number;
    y: number;
    keyboard?: boolean;
  } | null>(null);
  const open = useCallback(
    (title: string, actions: KitAction[], at: { x: number; y: number }, keyboard = false) => {
      // Row menus share one order (row-menu-order.ts); a page header's overflow keeps its own (keepOrder).
      if (actions.length)
        setMenu({ title, actions: keepOrder ? actions : orderRowMenu(actions), x: at.x, y: at.y, keyboard });
    },
    [keepOrder],
  );
  const openFromEvent = useCallback(
    (event: MouseEvent<HTMLElement>, title: string, actions: KitAction[], anchor: "pointer" | "button" = "pointer") => {
      // Settings > Right-click context menus (Library panels): off, or Shift held, leaves the browser's own menu.
      if (event.type === "contextmenu" && !isTouchScreen() && !isKeyboardContextMenu(event)) {
        const ui = useUIStore.getState();
        if (event.shiftKey || !ui.contextMenusEnabled || !ui.contextMenuSurfaces.library) return;
      }
      event.preventDefault();
      event.stopPropagation();
      // A11Y3: opened from the keyboard (Enter on ⋯, Shift+F10 or the menu key on a row), focus starts on the
      // first item and comes back when the menu closes.
      const keyboard = event.type === "contextmenu" ? isKeyboardContextMenu(event) : event.detail === 0;
      if (anchor === "button" || keyboard) {
        const rect = event.currentTarget.getBoundingClientRect();
        open(
          title,
          actions,
          anchor === "button" ? { x: rect.right - 200, y: rect.bottom + 4 } : { x: rect.left + 16, y: rect.bottom },
          keyboard,
        );
      } else open(title, actions, { x: event.clientX, y: event.clientY });
    },
    [open],
  );
  const close = useCallback(() => setMenu(null), []);
  const pick = useCallback((action: KitAction) => {
    if (action.submenu) {
      // The menu closes itself after a pick; reopen in the same place with the submenu.
      setMenu((current) => {
        if (current) {
          const next = { ...current, title: action.label, actions: action.submenu! };
          window.setTimeout(() => setMenu(next), 0);
        }
        return current;
      });
      return;
    }
    setMenu(null);
    action.onSelect?.();
  }, []);
  const node = menu ? (
    isTouchScreen() ? (
      <RowActionSheet
        title={menu.title}
        onClose={close}
        actions={menu.actions
          .filter((action) => !action.disabled)
          .map((action) => ({
            key: action.key,
            label: localize(action.label),
            icon: action.icon ?? null,
            tone: action.danger ? "danger" : undefined,
            // The sheet closes itself first; a submenu reopens with the folder list.
            onSelect: () =>
              action.submenu
                ? window.setTimeout(() => setMenu({ ...menu, title: action.label, actions: action.submenu! }), 0)
                : action.onSelect?.(),
          }))}
      />
    ) : (
      <ContextMenu
        key={menu.title}
        x={menu.x}
        y={menu.y}
        autoFocus={menu.keyboard}
        onClose={close}
        items={menu.actions.map((action): ContextMenuItem => ({
          label: action.submenu ? `${localize(action.label)} ›` : localize(action.label),
          icon: action.icon,
          disabled: action.disabled,
          destructive: action.danger,
          onSelect: () => pick(action),
        }))}
      />
    )
  ) : null;
  return { open, openFromEvent, close, node };
}

/**
 * After Duplicate every Library section stays on its list and says so, with Open for the copy (QC panel 7, p2-03):
 * the copy shows up in the list, and nothing opens a tab the person didn't ask for.
 */
export function toastDuplicated(name: string, openCopy?: (() => void) | null) {
  toast.success(
    translate("ui.overhaul.text.copiedName", { name }),
    openCopy ? { action: { label: translate("ui.overhaul.text.openCopy"), onClick: openCopy } } : undefined,
  );
}

/** The "⋯" button at the end of a row or on a card. */
export function KitMoreButton({
  label,
  title,
  onOpen,
  className,
}: {
  label: string;
  /** Tooltip, when it should be shorter than the spoken name ("More actions" for "More actions for Default"). */
  title?: string;
  onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn("ov-kit-more", className)}
      aria-label={label}
      title={title ?? label}
      aria-haspopup="menu"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(event);
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <MoreHorizontal size={15} aria-hidden="true" />
    </button>
  );
}

// ── Selection ──

/** Open layers that take Escape before select mode does: windows, confirms and menus. */
const SELECTION_ESCAPE_LAYERS = '[role="dialog"], [role="alertdialog"], [role="menu"], [aria-modal="true"]';

/** Pure: the ids from `anchor` to `id` in the shown order, both included (one id when either is not shown). */
export function selectionRange(order: readonly string[], anchor: string | null, id: string): string[] {
  const from = anchor === null ? -1 : order.indexOf(anchor);
  const to = order.indexOf(id);
  if (from < 0 || to < 0) return [id];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}

export function useKitSelection(visibleIds: string[]) {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  // The last item picked on its own: Shift+click picks everything from it to the clicked one, as in a file list.
  const anchorRef = useRef<string | null>(null);
  const visibleRef = useRef(visibleIds);
  visibleRef.current = visibleIds;
  const start = useCallback((first?: string) => {
    setOn(true);
    setIds(first ? new Set([first]) : new Set());
    anchorRef.current = first ?? null;
  }, []);
  const stop = useCallback(() => {
    setOn(false);
    setIds(new Set());
    anchorRef.current = null;
  }, []);
  /** `range` (Shift+click): adds every item between the last one picked and this one. */
  const toggle = useCallback((id: string, range = false) => {
    if (range && anchorRef.current !== null) {
      const span = selectionRange(visibleRef.current, anchorRef.current, id);
      setIds((prev) => new Set([...prev, ...span]));
      return;
    }
    anchorRef.current = id;
    setIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => ids.has(id));
  const toggleAll = useCallback(() => {
    setIds(allSelected ? new Set() : new Set(visibleIds));
  }, [allSelected, visibleIds]);
  // Ctrl+A (⌘A) picks every item shown while selecting, unless the key is for a text field.
  useEffect(() => {
    if (!on) return;
    const onSelectAll = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "a" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey)
        return;
      if (event.defaultPrevented || document.querySelector(SELECTION_ESCAPE_LAYERS)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
      event.preventDefault();
      setIds(new Set(visibleRef.current));
    };
    window.addEventListener("keydown", onSelectAll);
    return () => window.removeEventListener("keydown", onSelectAll);
  }, [on]);
  // Escape leaves selection, like the chat list, but only when nothing sits on top: the first Escape closes an open
  // menu or window and keeps the selection (QC p6-08). Whether one was open is read before the key reaches it, since
  // a menu that closes on Escape is already gone by the time the key bubbles up here.
  useEffect(() => {
    if (!on) return;
    let layerWasOpen = false;
    const onKeyCapture = (event: KeyboardEvent) => {
      if (event.key === "Escape") layerWasOpen = !!document.querySelector(SELECTION_ESCAPE_LAYERS);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || layerWasOpen) return;
      if (document.querySelector(SELECTION_ESCAPE_LAYERS)) return;
      stop();
    };
    window.addEventListener("keydown", onKeyCapture, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKeyCapture, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [on, stop]);
  return {
    on,
    ids,
    list: [...ids],
    count: ids.size,
    has: (id: string) => ids.has(id),
    start,
    stop,
    toggle,
    set: setIds,
    allSelected,
    toggleAll,
  };
}
export type KitSelection = ReturnType<typeof useKitSelection>;

const GRID_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);

/**
 * Arrow keys in a card grid (QC p6-10): from a card's name, ←/→ go to the card before or after (mirrored in
 * right-to-left languages), ↑/↓ to the card above or below, Home/End to the first or last. Tab still goes
 * through each card's controls as before.
 */
export function moveInCardGrid(event: ReactKeyboardEvent<HTMLElement>) {
  if (!GRID_KEYS.has(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const from = event.target as HTMLElement;
  if (!from.matches(".ov-card__name")) return;
  const names = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(".ov-card__name")).filter(
    (name) => !name.closest("[hidden]") && name.getClientRects().length > 0,
  );
  const index = names.indexOf(from);
  if (index < 0) return;
  let next: HTMLElement | undefined;
  if (event.key === "Home") next = names[0];
  else if (event.key === "End") next = names[names.length - 1];
  else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = (event.key === "ArrowRight") !== rtl;
    next = names[index + (forward ? 1 : -1)];
  } else {
    // The nearest card in the next row up or down, by where the cards sit on screen.
    const here = from.closest(".ov-card")!.getBoundingClientRect();
    const centre = here.left + here.width / 2;
    const down = event.key === "ArrowDown";
    let best: { name: HTMLElement; rowGap: number; offset: number } | null = null;
    for (const name of names) {
      const rect = name.closest(".ov-card")!.getBoundingClientRect();
      const rowGap = down ? rect.top - here.top : here.top - rect.top;
      if (rowGap < here.height / 2) continue;
      const offset = Math.abs(rect.left + rect.width / 2 - centre);
      if (!best || rowGap < best.rowGap - 1 || (Math.abs(rowGap - best.rowGap) <= 1 && offset < best.offset)) {
        best = { name, rowGap, offset };
      }
    }
    next = best?.name;
  }
  event.preventDefault();
  if (!next || next === from) return;
  next.focus();
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function KitCheck({
  checked,
  label,
  decorative,
}: {
  checked: boolean;
  label: string;
  /** The look only: the button around it carries the state (aria-pressed), so it is hidden from screen readers. */
  decorative?: boolean;
}) {
  return (
    <span
      className={cn("ov-kit-check", checked && "is-on")}
      {...(decorative ? { "aria-hidden": true } : { role: "checkbox", "aria-checked": checked, "aria-label": label })}
    >
      {checked ? <CheckSquare size={16} aria-hidden="true" /> : <Square size={16} aria-hidden="true" />}
    </span>
  );
}

/** Toolbar button that turns selection on and off. */
export function KitSelectButton({ selection }: { selection: KitSelection }) {
  const localize = useLocalizedUiText();
  return (
    <button
      type="button"
      className={cn("ov-btn ov-btn--icon", selection.on && "is-on")}
      aria-pressed={selection.on}
      aria-label={localize("Select")}
      title={localize("Select")}
      onClick={() => (selection.on ? selection.stop() : selection.start())}
    >
      <CheckSquare size={15} aria-hidden="true" />
    </button>
  );
}

/**
 * One empty state for every Library page (audit C17): a dashed box with an icon, a short title, one
 * line that says what to do (never a copy of the page description) and, when there is one, the next step.
 */
export function KitEmpty({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ov-list__empty ov-kit-empty">
      {icon ? <span className="ov-kit-empty__icon">{icon}</span> : null}
      <p className="ov-kit-empty__title">{title}</p>
      {text ? <p className="ov-kit-empty__text">{text}</p> : null}
      {action}
    </div>
  );
}

/** The bar at the bottom while selecting: count, Select all, the page's actions, Done. */
export function KitBulkBar({ selection, actions }: { selection: KitSelection; actions: KitAction[] }) {
  const localize = useLocalizedUiText();
  const menu = useKitMenu();
  if (!selection.on) return null;
  return (
    <div className="ov-kit-bulk" role="toolbar" aria-label={localize("Selected items")}>
      <span className="ov-kit-bulk__count">
        {selection.count} {localize("selected")}
      </span>
      <button type="button" className="ov-btn" onClick={selection.toggleAll}>
        {localize(selection.allSelected ? "Select none" : "Select all")}
      </button>
      <span className="ov-kit-bulk__spacer" />
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          className={cn("ov-btn", action.danger && "ov-btn--danger")}
          // Named even where its caption is hidden (a narrow viewer list), so a reader never hears a bare "button".
          aria-label={localize(action.label)}
          title={localize(action.label)}
          disabled={selection.count === 0 || action.disabled}
          onClick={(event) =>
            action.submenu
              ? menu.openFromEvent(event, localize(action.label), action.submenu, "button")
              : action.onSelect?.()
          }
        >
          {action.icon}
          <span className="ov-kit-bulk__label">{localize(action.label)}</span>
        </button>
      ))}
      <button
        type="button"
        className="ov-btn ov-btn--icon"
        aria-label={localize("Done")}
        title={localize("Done")}
        onClick={selection.stop}
      >
        <X size={15} aria-hidden="true" />
      </button>
      {menu.node}
    </div>
  );
}

// ── Folders ──

/** `virtual`: a folder the app makes on its own (a preset's regex scripts); nothing can be dropped or filed into it. */
export type KitFolder = {
  id: string;
  name: string;
  itemIds: string[];
  collapsed?: boolean;
  virtual?: boolean;
  paused?: boolean;
  /** The folder icon's colour ("#rrggbb"); null/undefined = the theme's accent. */
  color?: string | null;
  /** A small picture (data URL) on the folder icon's front. */
  cover?: string | null;
  /** The folder it sits inside (nested folders, #10402); null/undefined at the top level. */
  parentId?: string | null;
};

export type KitFolderLook = { color?: string | null; cover?: string | null };

export type KitFolders = {
  folders: KitFolder[];
  create: () => void;
  rename: (folder: KitFolder) => void;
  remove: (folder: KitFolder) => void;
  move: (itemIds: string[], folderId: string | null) => void;
  /** Asks for a name, makes the folder and moves the items into it ("Move to folder › New folder…"). */
  createAndMove?: (itemIds: string[]) => void;
  isCollapsed: (folder: KitFolder) => boolean;
  toggleCollapsed: (folder: KitFolder) => void;
  folderOf: (itemId: string) => string | null;
  /** Colour and front picture of the folder icon (folders that store them). */
  setLook?: (folder: KitFolder, look: KitFolderLook) => void;
  /** Asks for a name and makes a folder inside `parent` (folders that nest). */
  createSub?: (parent: KitFolder) => void;
  /** Puts a folder inside another (null: the top level); refused moves say why and save nothing. */
  nest?: (folderId: string, parentId: string | null) => void;
};

export function useLocalCollapsed(key: string) {
  const storageKey = `marinara-ov-folders-collapsed:${key}`;
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });
  const toggle = useCallback(
    (id: string) => {
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify([...next]));
        } catch {
          /* private mode */
        }
        return next;
      });
    },
    [storageKey],
  );
  return { collapsed, toggle };
}

function useFolderBasics(folders: KitFolder[], kindLabel: string) {
  const localize = useLocalizedUiText();
  const folderOfMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const folder of folders) for (const id of folder.itemIds) if (!map.has(id)) map.set(id, folder.id);
    return map;
  }, [folders]);
  const askName = useCallback(
    async (current: string) => {
      const name = await showPromptDialog({
        title: localize("Rename folder"),
        message: localize("Folder name"),
        defaultValue: current,
        confirmLabel: localize("Rename"),
      });
      return name?.trim() || null;
    },
    [localize],
  );
  // A new folder asks for its name first, like Rename, instead of appearing at once as "unnamed" (QC panel 3,
  // p3-17a). Cancel makes no folder.
  const askNewName = useCallback(async () => {
    const name = await showPromptDialog({
      title: localize("New folder"),
      message: localize("Folder name"),
      // Opens empty: a typed name, not "New folder" to delete first (panel 4 #49).
      defaultValue: "",
      placeholder: localize("Folder name"),
      confirmLabel: localize("Create"),
    });
    return name?.trim() || null;
  }, [localize]);
  const confirmDelete = useCallback(
    (folder: KitFolder) => {
      // Nested folders (#10402): what a subfolder holds, and its own subfolders, move to the folder above it.
      const parent = folder.parentId ? folders.find((other) => other.id === folder.parentId) : undefined;
      const subfolders = folders.filter((other) => other.parentId === folder.id).length;
      if (parent || subfolders > 0)
        return showConfirmDialog({
          title: translate("ui.folders.deleteTitle"),
          message: parent
            ? translate("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
            : translate("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name }),
          confirmLabel: translate("ui.folders.delete"),
          tone: "destructive",
        });
      return confirmNonEmptyFolderDelete(folder.itemIds.length, {
        title: localize("Delete folder"),
        message: `${localize("Delete")} "${folder.name}"? ${folder.itemIds.length} ${kindLabel} ${localize(
          "stay in the library and move out of the folder.",
        )}`,
        confirmLabel: localize("Delete"),
        tone: "destructive",
      });
    },
    [folders, kindLabel, localize],
  );
  return { folderOf: (id: string) => folderOfMap.get(id) ?? null, askName, askNewName, confirmDelete };
}

/** Folders for Lorebooks, Presets and Agents (the shared library folder store). */
export function useScopeFolders(scope: LibraryFolderScope, kindLabel: string): KitFolders {
  const { data } = useLibraryFolders(scope);
  const create = useCreateLibraryFolder(scope);
  const update = useUpdateLibraryFolder(scope);
  const remove = useDeleteLibraryFolder(scope);
  const move = useMoveLibraryItem(scope);
  const folders = useMemo(
    () =>
      (data ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        itemIds: f.itemIds,
        collapsed: f.collapsed,
        paused: f.paused,
        color: f.color ?? null,
        cover: f.cover ?? null,
        parentId: f.parentId ?? null,
      })),
    [data],
  );
  const basics = useFolderBasics(folders, kindLabel);
  return {
    folders,
    folderOf: basics.folderOf,
    create: () => void basics.askNewName().then((name) => name && create.mutate({ name })),
    rename: (folder) => void basics.askName(folder.name).then((name) => name && update.mutate({ id: folder.id, name })),
    remove: (folder) => void basics.confirmDelete(folder).then((ok) => ok && remove.mutate(folder.id)),
    move: (itemIds, folderId) => move.mutate({ itemIds, folderId }),
    createAndMove: (itemIds) =>
      void basics.askNewName().then(async (name) => {
        if (!name) return;
        const folder = await create.mutateAsync({ name });
        if (folder?.id) move.mutate({ itemIds, folderId: folder.id });
      }),
    isCollapsed: (folder) => !!folder.collapsed,
    toggleCollapsed: (folder) => update.mutate({ id: folder.id, collapsed: !folder.collapsed }),
    setLook: (folder, look) => update.mutate({ id: folder.id, ...look }),
    createSub: (parent) =>
      void basics.askNewName().then((name) => {
        if (!name) return;
        create.mutate({ name, parentId: parent.id });
        // The parent opens, so the new folder shows where it was made.
        if (parent.collapsed) update.mutate({ id: parent.id, collapsed: false });
      }),
    nest: (folderId, parentId) =>
      void nestFolders(folders, [folderId], parentId, (id, next) => update.mutate({ id, parentId: next })),
  };
}

type GroupRow = {
  id: string;
  name: string;
  parentId?: string | null;
  characterIds?: string;
  personaIds?: string;
  color?: string | null;
  cover?: string | null;
};

function parseIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === "string");
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Folders for Characters (character groups) or Personas (persona groups), as the classic panels keep them. */
export function useCardFolders(kind: "characters" | "personas", kindLabel: string): KitFolders {
  const characterGroups = useCharacterGroups();
  const personaGroups = usePersonaGroups();
  const createCharacterGroup = useCreateGroup();
  const updateCharacterGroup = useUpdateGroup();
  const deleteCharacterGroup = useDeleteGroup();
  const createPersonaGroup = useCreatePersonaGroup();
  const updatePersonaGroup = useUpdatePersonaGroup();
  const deletePersonaGroup = useDeletePersonaGroup();
  const isCharacters = kind === "characters";
  const raw = ((isCharacters ? characterGroups.data : personaGroups.data) ?? []) as GroupRow[];
  const folders = useMemo(
    () =>
      raw
        .map((g) => ({
          id: g.id,
          name: g.name,
          itemIds: parseIds(isCharacters ? g.characterIds : g.personaIds),
          color: g.color ?? null,
          cover: g.cover ?? null,
          parentId: g.parentId ?? null,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [isCharacters, raw],
  );
  const basics = useFolderBasics(folders, kindLabel);
  const local = useLocalCollapsed(kind);
  const setMembers = (id: string, ids: string[]) =>
    isCharacters
      ? updateCharacterGroup.mutateAsync({ id, characterIds: ids })
      : updatePersonaGroup.mutateAsync({ id, personaIds: ids });
  return {
    folders,
    folderOf: basics.folderOf,
    create: () =>
      void basics.askNewName().then((name) => {
        if (!name) return;
        if (isCharacters) createCharacterGroup.mutate({ name, characterIds: [] });
        else createPersonaGroup.mutate({ name, personaIds: [] });
      }),
    rename: (folder) =>
      void basics.askName(folder.name).then((name) => {
        if (!name) return;
        if (isCharacters) updateCharacterGroup.mutate({ id: folder.id, name });
        else updatePersonaGroup.mutate({ id: folder.id, name });
      }),
    remove: (folder) =>
      void basics.confirmDelete(folder).then((ok) => {
        if (!ok) return;
        if (isCharacters) deleteCharacterGroup.mutate(folder.id);
        else deletePersonaGroup.mutate(folder.id);
      }),
    move: (itemIds, folderId) => {
      const moving = new Set(itemIds);
      const updates = folders.flatMap((folder) => {
        const kept = folder.itemIds.filter((id) => !moving.has(id));
        const next = folder.id === folderId ? [...kept, ...itemIds] : kept;
        const same = next.length === folder.itemIds.length && next.every((id, i) => id === folder.itemIds[i]);
        return same ? [] : [setMembers(folder.id, next)];
      });
      void Promise.all(updates);
    },
    // The new group is made with the items in it; any folder they were in lets them go, as Move does.
    createAndMove: (itemIds) =>
      void basics.askNewName().then(async (name) => {
        if (!name) return;
        const moving = new Set(itemIds);
        await Promise.all(
          folders.flatMap((folder) =>
            folder.itemIds.some((id) => moving.has(id))
              ? [
                  setMembers(
                    folder.id,
                    folder.itemIds.filter((id) => !moving.has(id)),
                  ),
                ]
              : [],
          ),
        );
        if (isCharacters) createCharacterGroup.mutate({ name, characterIds: itemIds });
        else createPersonaGroup.mutate({ name, personaIds: itemIds });
      }),
    isCollapsed: (folder) => local.collapsed.has(folder.id),
    toggleCollapsed: (folder) => local.toggle(folder.id),
    setLook: (folder, look) =>
      isCharacters
        ? updateCharacterGroup.mutate({ id: folder.id, ...look })
        : updatePersonaGroup.mutate({ id: folder.id, ...look }),
    createSub: (parent) =>
      void basics.askNewName().then((name) => {
        if (!name) return;
        if (isCharacters) createCharacterGroup.mutate({ name, characterIds: [], parentId: parent.id });
        else createPersonaGroup.mutate({ name, personaIds: [], parentId: parent.id });
        if (local.collapsed.has(parent.id)) local.toggle(parent.id);
      }),
    nest: (folderId, parentId) =>
      void nestFolders(folders, [folderId], parentId, (id, next) =>
        isCharacters
          ? updateCharacterGroup.mutate({ id, parentId: next })
          : updatePersonaGroup.mutate({ id, parentId: next }),
      ),
  };
}

/** "Move to folder" as a submenu: each folder, No folder, and New folder. */
export function moveToFolderAction(folders: KitFolders, itemIds: () => string[], current: string | null): KitAction {
  return {
    key: "move",
    label: "Move to folder",
    icon: <FolderInput size={14} aria-hidden="true" />,
    submenu: [
      // With no folders yet the submenu isn't a dead end: make one and move the items into it (panel 4 #49).
      ...(folders.createAndMove
        ? [
            {
              key: "new",
              label: "New folder…",
              icon: <FolderPlus size={14} aria-hidden="true" />,
              onSelect: () => folders.createAndMove?.(itemIds()),
            },
          ]
        : []),
      ...folders.folders
        .filter((folder) => !folder.virtual)
        .map((folder) => ({
          key: `f:${folder.id}`,
          label: folder.name,
          icon: <Folder size={14} aria-hidden="true" />,
          disabled: folder.id === current,
          onSelect: () => folders.move(itemIds(), folder.id),
        })),
      { key: "root", label: "No folder", disabled: current === null, onSelect: () => folders.move(itemIds(), null) },
    ],
  };
}

/** Colours offered for a folder icon (the first entry puts back the theme's own). */
export const FOLDER_COLORS: { key: string; label: string; value: string | null }[] = [
  { key: "theme", label: "Theme color", value: null },
  { key: "blue", label: "Blue", value: "#3b82f6" },
  { key: "teal", label: "Teal", value: "#14b8a6" },
  { key: "green", label: "Green", value: "#22c55e" },
  { key: "yellow", label: "Yellow", value: "#eab308" },
  { key: "orange", label: "Orange", value: "#f97316" },
  { key: "red", label: "Red", value: "#ef4444" },
  { key: "pink", label: "Pink", value: "#ec4899" },
  { key: "purple", label: "Purple", value: "#8b5cf6" },
  { key: "grey", label: "Gray", value: "#78716c" },
];

/** Opens the system colour picker and resolves with the picked "#rrggbb" (null if closed unchanged). */
function pickCustomColor(current: string | null | undefined): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "color";
    input.value = current ?? "#3b82f6";
    input.style.cssText = "position:fixed;left:50%;top:50%;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(input);
    const done = (value: string | null) => {
      input.remove();
      resolve(value);
    };
    input.addEventListener("change", () => done(/^#[0-9a-f]{6}$/i.test(input.value) ? input.value : null), {
      once: true,
    });
    input.addEventListener("cancel", () => done(null), { once: true });
    input.click();
  });
}

/** Asks for a picture and shrinks it to a small front-of-folder image (5:3, centre-cropped, WebP or JPEG). */
export function pickFolderPicture(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp,image/gif";
    input.addEventListener(
      "change",
      () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
          const width = 300;
          const height = 180;
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext("2d");
          if (!context) {
            URL.revokeObjectURL(url);
            return resolve(null);
          }
          const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
          const drawWidth = image.naturalWidth * scale;
          const drawHeight = image.naturalHeight * scale;
          context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
          URL.revokeObjectURL(url);
          const webp = canvas.toDataURL("image/webp", 0.85);
          resolve(webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85));
        };
        image.onerror = () => {
          URL.revokeObjectURL(url);
          toast.error(translate("ui.overhaul.kit.pictureUnreadable"));
          resolve(null);
        };
        image.src = url;
      },
      { once: true },
    );
    input.click();
  });
}

/** Colour and Picture entries for a folder's menu, when its folders store a look. */
function folderLookActions(folders: KitFolders, folder: KitFolder): KitAction[] {
  const setLook = folders.setLook;
  if (!setLook || folder.virtual) return [];
  return [
    {
      key: "color",
      label: "Color",
      icon: <Palette size={14} aria-hidden="true" />,
      submenu: [
        ...FOLDER_COLORS.map((color) => ({
          key: `c:${color.key}`,
          label: color.label,
          icon: (
            <span
              className={cn("ov-kit-swatch", !color.value && "is-theme")}
              style={color.value ? { background: color.value } : undefined}
              aria-hidden="true"
            />
          ),
          disabled: (folder.color ?? null) === color.value,
          onSelect: () => setLook(folder, { color: color.value }),
        })),
        {
          key: "c:custom",
          label: "Custom color…",
          icon: <Pipette size={14} aria-hidden="true" />,
          onSelect: () =>
            void pickCustomColor(folder.color).then((value) => value && setLook(folder, { color: value })),
        },
      ],
    },
    {
      key: "picture",
      label: folder.cover ? "Change picture…" : "Add picture…",
      icon: <ImagePlus size={14} aria-hidden="true" />,
      onSelect: () => void pickFolderPicture().then((cover) => cover && setLook(folder, { cover })),
    },
    ...(folder.cover
      ? [
          {
            key: "picture-remove",
            label: "Remove picture",
            icon: <ImageOff size={14} aria-hidden="true" />,
            onSelect: () => setLook(folder, { cover: null }),
          },
        ]
      : []),
  ];
}

/** New subfolder and Move folder, for folders that nest (#10402). */
function folderNestActions(folders: KitFolders, folder: KitFolder): KitAction[] {
  if (folder.virtual || !folders.nest) return [];
  const real = folders.folders.filter((other) => !other.virtual);
  const depth = folderTree(real).depthOf(folder.id);
  const targets = folderNestTargets(real, folder.id);
  const atTop = !folder.parentId;
  return [
    ...(folders.createSub && depth < MAX_FOLDER_DEPTH - 1
      ? [
          {
            key: "new-subfolder",
            label: "New subfolder",
            icon: <FolderPlus size={14} aria-hidden="true" />,
            onSelect: () => folders.createSub?.(folder),
          },
        ]
      : []),
    ...(targets.length > 0 || !atTop
      ? [
          {
            key: "move-folder",
            label: "Move folder",
            icon: <FolderInput size={14} aria-hidden="true" />,
            submenu: [
              ...(atTop ? [] : [{ key: "top", label: "Top level", onSelect: () => folders.nest?.(folder.id, null) }]),
              ...targets.map((target) => ({
                key: `f:${target.id}`,
                label: target.name,
                icon: <Folder size={14} aria-hidden="true" />,
                onSelect: () => folders.nest?.(folder.id, target.id),
              })),
            ],
          },
        ]
      : []),
  ];
}

export function folderActions(folders: KitFolders, folder: KitFolder): KitAction[] {
  return [
    {
      key: "rename",
      label: "Rename",
      icon: <Pencil size={14} aria-hidden="true" />,
      onSelect: () => folders.rename(folder),
    },
    ...folderNestActions(folders, folder),
    ...folderLookActions(folders, folder),
    {
      key: "delete",
      label: "Delete folder",
      icon: <Trash2 size={14} aria-hidden="true" />,
      danger: true,
      onSelect: () => folders.remove(folder),
    },
  ];
}

export function KitNewFolderButton({ folders, onCreate }: { folders: KitFolders; onCreate?: () => void }) {
  const localize = useLocalizedUiText();
  return (
    <button
      type="button"
      className="ov-btn ov-btn--icon"
      aria-label={localize("New folder")}
      title={localize("New folder")}
      onClick={() => {
        onCreate?.();
        folders.create();
      }}
    >
      <FolderPlus size={15} aria-hidden="true" />
    </button>
  );
}

/**
 * Folders or everything together, per Library page and remembered on this device: with folders off, the page
 * lists every item in one run, so a sort such as Newest reaches across folders.
 */
export function useLibraryFolderView(page: string) {
  const flat = useOverhaulStore((state) => state.libraryFlatPages.includes(page));
  const setFlat = useOverhaulStore((state) => state.setLibraryFlat);
  return { flat, setFlat: (next: boolean) => setFlat(page, next) };
}

/** The "Folders" switch on a Library page's toolbar; only shown while the page has folders. */
export function KitFolderViewToggle({
  folders,
  view,
}: {
  folders: KitFolders | null | undefined;
  view: ReturnType<typeof useLibraryFolderView>;
}) {
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  if (!folders || !folders.folders.some((folder) => !folder.virtual)) return null;
  const on = !view.flat;
  const title = localize(on ? "Showing folders. Turn off to list everything together" : "Show folders");
  return (
    <button
      type="button"
      className={cn("ov-btn ov-kit-folderview", on && "is-on", mobile && "ov-btn--icon")}
      aria-pressed={on}
      aria-label={localize("Folders")}
      title={title}
      data-folder-view={on ? "folders" : "all"}
      onClick={() => view.setFlat(on)}
    >
      <FolderTree size={14} aria-hidden="true" />
      {mobile ? null : localize("Folders")}
    </button>
  );
}

/** A small folder mark in the folder's colour (the theme's accent unless picked), for rows, lines and badges. */
export function KitFolderIcon({ folder }: { folder: KitFolder }) {
  return (
    <svg
      className="ov-folder-icon"
      viewBox="0 0 64 52"
      aria-hidden="true"
      style={folder.color ? ({ "--ov-folder-color": folder.color } as CSSProperties) : undefined}
    >
      <path
        className="ov-folder-icon__back"
        d="M3 7.5A4.5 4.5 0 0 1 7.5 3h14.2a3 3 0 0 1 2.1.9L28 8h28.5A4.5 4.5 0 0 1 61 12.5v34a4.5 4.5 0 0 1-4.5 4.5h-49A4.5 4.5 0 0 1 3 46.5z"
      />
      <path
        className="ov-folder-icon__front"
        d="M1.5 18.5A4.5 4.5 0 0 1 6 14h52a4.5 4.5 0 0 1 4.5 4.5v28A4.5 4.5 0 0 1 58 51H6a4.5 4.5 0 0 1-4.5-4.5z"
      />
      <path className="ov-folder-icon__shine" d="M6 15.5h52" />
    </svg>
  );
}

/**
 * The Folders view's folder: the same size and box as the cards beside it, with a folder tab on top in
 * the folder's colour. The folder's picture fills the box, or else up to four of the things inside peek
 * through. The colour also runs along the top edge and tints the folder mark in the count badge.
 */
export function KitFolderTile({
  folder,
  count,
  dragKind,
  previews,
  onOpen,
  onMenu,
  drag,
}: {
  /** Dragging this folder into another (useKitFolderDrag). */
  drag?: KitFolderDrag;
  folder: KitFolder;
  count: number;
  dragKind?: string;
  /** Up to four of the folder's members, drawn as a 2 × 2 peek when the folder has no picture. */
  previews?: ReactNode[];
  onOpen: () => void;
  onMenu: (event: MouseEvent<HTMLElement>, anchor: "pointer" | "button") => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const peek = (previews ?? []).slice(0, 4);
  // The coloured edge sits outside the box (themes may tint card art, e.g. Gutterlight's ink print, and the
  // folder colour should stay true), so it copies the box's top-right corner to follow its curve.
  const boxRef = useRef<HTMLSpanElement>(null);
  const tileRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const tile = tileRef.current;
    if (!box || !tile) return;
    tile.style.setProperty("--ov-folder-r", getComputedStyle(box).borderTopRightRadius);
    // The ⋯ button goes just under the colour strip, wherever a theme puts it on the card.
    const more = tile.querySelector<HTMLElement>(".ov-card__more");
    if (!more) return;
    more.style.marginTop = "0px";
    const gap = box.getBoundingClientRect().top + 9 - more.getBoundingClientRect().top;
    more.style.marginTop = `${Math.max(0, Math.round(gap))}px`;
  });
  return (
    <div
      ref={tileRef}
      className="ov-card ov-folder-tile"
      data-component="FolderTile"
      style={folder.color ? ({ "--ov-folder-color": folder.color } as CSSProperties) : undefined}
      {...(folder.virtual
        ? {}
        : {
            "data-ov-folder-id": folder.id,
            ...(dragKind ? { [`data-${dragKind}-folder-id`]: folder.id } : {}),
          })}
      onContextMenu={(event) => onMenu(event, "pointer")}
      {...drag?.bind(folder)}
    >
      <button
        type="button"
        className="ov-folder-tile__art"
        // The picture is where a folder is picked up to drag it into another folder.
        data-drag-surface=""
        aria-label={localizeUi("ui.overhaul.kit.openFolder", { name: folder.name })}
        onClick={() => {
          if (!drag?.blocked()) onOpen();
        }}
      >
        <span className="ov-folder-tile__tab" aria-hidden="true" />
        <span ref={boxRef} className="ov-card__art ov-folder-tile__box">
          {folder.cover ? (
            <img className="ov-folder-tile__cover" src={folder.cover} alt="" draggable={false} />
          ) : peek.length ? (
            <span className="ov-folder-tile__peek" data-count={peek.length} aria-hidden="true">
              {peek.map((node, index) => (
                <span key={index} className="ov-folder-tile__peek-cell">
                  {node}
                </span>
              ))}
            </span>
          ) : (
            <span className="ov-folder-tile__empty" aria-hidden="true">
              <KitFolderIcon folder={folder} />
            </span>
          )}
          <span className="ov-folder-tile__badge" aria-hidden="true">
            <KitFolderIcon folder={folder} />
            {count}
          </span>
        </span>
        <span className="ov-folder-tile__edge" aria-hidden="true" />
      </button>
      <KitMoreButton
        className="ov-card__more"
        label={localize("Folder actions")}
        onOpen={(event) => onMenu(event, "button")}
      />
      <button
        type="button"
        className="ov-card__name"
        onClick={() => {
          if (!drag?.blocked()) onOpen();
        }}
      >
        {folder.name}
      </button>
      <p className="ov-card__tags">{localizeUi("ui.overhaul.kit.itemCount", { count })}</p>
    </div>
  );
}

/** A folder's heading: arrow, name and count. Dropping a dragged row on it files the row there. */
export function KitFolderHead({
  folder,
  count,
  collapsed,
  onToggle,
  onMenu,
  dragKind,
  note,
  trail,
  icon,
  mode = "toggle",
  depth = 0,
  drag,
}: {
  /** Dragging this folder into another (useKitFolderDrag). */
  drag?: KitFolderDrag;
  /** Levels down from the top (nested folders): the heading steps in by this much. */
  depth?: number;
  /** Replaces the folder icon (Regex scripts: a preset's own folder shows the preset icon). */
  icon?: ReactNode;
  dragKind?: string;
  folder: KitFolder;
  count: number;
  /** Shown instead of the count, such as "3/12 on". */
  note?: string;
  /** A control before the ⋯ button, such as the folder's on/off switch. */
  trail?: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  onMenu: (event: MouseEvent<HTMLElement>, anchor: "pointer" | "button") => void;
  /** "open": the Folders view, where a click opens the folder on its own page instead of expanding it. */
  mode?: "toggle" | "open";
}) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const opens = mode === "open";
  return (
    <div
      className={cn("ov-kit-folder", opens && "ov-kit-folder--opens")}
      data-depth={depth > 0 ? depth : undefined}
      style={kitFolderDepthStyle(depth)}
      {...drag?.bind(folder)}
      {...(folder.virtual
        ? {}
        : {
            "data-ov-folder-id": folder.id,
            ...(dragKind ? { [`data-${dragKind}-folder-id`]: folder.id } : {}),
          })}
      role="button"
      tabIndex={0}
      aria-expanded={opens ? undefined : !collapsed}
      aria-label={opens ? localizeUi("ui.overhaul.kit.openFolder", { name: folder.name }) : undefined}
      onClick={() => {
        if (!drag?.blocked()) onToggle();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onToggle();
        }
      }}
      onContextMenu={(event) => onMenu(event, "pointer")}
    >
      {opens ? null : (
        <ChevronRight size={14} className={cn("ov-kit-folder__arrow", !collapsed && "is-open")} aria-hidden="true" />
      )}
      {icon ?? <KitFolderIcon folder={folder} />}
      <span className="ov-kit-folder__name">{folder.name}</span>
      <span className="ov-kit-folder__count">{note ?? count}</span>
      {trail ? (
        <span
          className="ov-kit-folder__trail"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {trail}
        </span>
      ) : null}
      <KitMoreButton label={localize("Folder actions")} onOpen={(event) => onMenu(event, "button")} />
      {opens ? <ChevronRight size={14} className="ov-kit-folder__arrow" aria-hidden="true" /> : null}
    </div>
  );
}

/**
 * The Folders view works like a file browser: the page lists its folders (closed) and the items in no folder;
 * opening a folder shows its items alone, under a "back" line. Not remembered: the page opens on the list.
 */
export function useOpenFolder(folders: KitFolders | null | undefined) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? (folders?.folders.find((folder) => folder.id === openId) ?? null) : null;
  // Nested folders (#10402): the open folder's parent, where its back line leads (null: the page's own list).
  const parent = open?.parentId ? (folders?.folders.find((folder) => folder.id === open.parentId) ?? null) : null;
  let depth = 0;
  for (let at: KitFolder | null = open; at && depth <= MAX_FOLDER_DEPTH; depth++)
    at = at.parentId ? (folders?.folders.find((folder) => folder.id === at!.parentId) ?? null) : null;
  // Back (mouse, browser, swipe) goes up one folder, like the back line.
  useBackSteps(depth, () => setOpenId((id) => folders?.folders.find((folder) => folder.id === id)?.parentId ?? null));
  return {
    open,
    parent,
    openFolder: (folder: KitFolder) => setOpenId(folder.id),
    /** Up one level: the parent folder, or the page's list from a top-level folder. */
    close: () => setOpenId(parent?.id ?? null),
  };
}

/** The open folder's line: back to every folder, then the folder's name, count and actions. */
export function KitFolderCrumb({
  backLabel,
  folder,
  count,
  onBack,
  onMenu,
  upTarget,
}: {
  /** A folder dragged onto the back line moves here (the level it leads to; null: the top level). */
  upTarget?: string | null;
  backLabel: string;
  folder: KitFolder;
  count: number;
  onBack: () => void;
  onMenu: (event: MouseEvent<HTMLElement>, anchor: "pointer" | "button") => void;
}) {
  const localize = useLocalizedUiText();
  return (
    <div className="ov-kit-crumb" data-component="FolderCrumb" onContextMenu={(event) => onMenu(event, "pointer")}>
      <button
        type="button"
        className="ov-kit-crumb__back"
        onClick={onBack}
        data-ov-folder-up={upTarget === undefined ? undefined : (upTarget ?? "")}
      >
        <ChevronLeft size={15} aria-hidden="true" />
        {backLabel}
      </button>
      <ChevronRight size={13} className="ov-kit-crumb__sep" aria-hidden="true" />
      <KitFolderIcon folder={folder} />
      <span className="ov-kit-folder__name">{folder.name}</span>
      <span className="ov-kit-folder__count">{count}</span>
      <KitMoreButton label={localize("Folder actions")} onOpen={(event) => onMenu(event, "button")} />
    </div>
  );
}

/** A folder's run of rows, as groupByFolder hands it to a page. */
export type KitFolderGroup<T> = {
  folder: KitFolder;
  /** The rows directly in this folder, in the page's sort. */
  rows: T[];
  /** Levels down from the top (0 for a top-level folder). */
  depth: number;
  /** The rows in this folder and every folder inside it: the count its heading shows. */
  total: number;
  /** A folder above it is closed, so it doesn't show (it still counts toward that folder). */
  hidden: boolean;
};

/**
 * Splits rows into folders and the loose rows after them. Folders come in tree order (#10402): each folder, then the
 * folders inside it, siblings in the folders' own order; a folder whose parent is gone shows at the top level.
 */
export function groupByFolder<T extends { id: string }>(rows: T[], folders: KitFolders | null, filtering: boolean) {
  if (!folders || folders.folders.length === 0) return { groups: [] as KitFolderGroup<T>[], loose: rows };
  const byId = new Map(rows.map((row) => [row.id, row]));
  const used = new Set<string>();
  const rank = new Map(rows.map((row, index) => [row.id, index]));
  const own = new Map(
    folders.folders.map((folder) => {
      const members = folder.itemIds.map((id) => byId.get(id)).filter((row): row is T => !!row && !used.has(row.id));
      members.forEach((row) => used.add(row.id));
      // Inside a folder, rows keep the page's sort.
      members.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
      return [folder.id, members] as const;
    }),
  );
  const tree = folderTree(folders.folders);
  const groups: KitFolderGroup<T>[] = [];
  const visit = (folder: KitFolder, depth: number, hidden: boolean): number => {
    const group: KitFolderGroup<T> = { folder, rows: own.get(folder.id) ?? [], depth, total: 0, hidden };
    groups.push(group);
    const closed = hidden || folders.isCollapsed(folder);
    group.total =
      group.rows.length + tree.childrenOf(folder.id).reduce((sum, child) => sum + visit(child, depth + 1, closed), 0);
    return group.total;
  };
  for (const root of tree.roots) visit(root, 0, false);
  return {
    // While searching or filtering, folders with nothing to show (in them or below them) step aside.
    groups: groups.filter((group) => !filtering || group.total > 0),
    loose: rows.filter((row) => !used.has(row.id)),
  };
}

/** The style that steps a nested folder's heading (and its rows) in by its depth. */
export function kitFolderDepthStyle(depth: number): CSSProperties | undefined {
  return depth > 0 ? ({ "--ov-folder-depth": depth } as CSSProperties) : undefined;
}

/** Keeps a click that ends a drag from also opening the row. */
export function useSuppressClick() {
  const ref = useRef(false);
  return {
    arm: () => {
      ref.current = true;
    },
    release: () => window.setTimeout(() => (ref.current = false), 0),
    blocked: () => ref.current,
  };
}

// ── Dragging folders into folders (nested folders, #10402) ──

/** The drag kind folder headings and tiles carry; rows and cards keep their page's own kind. */
const KIT_FOLDER_DRAG_KIND = "ov-folder";

/**
 * Press and drag a folder heading or tile onto another folder to put it inside (the middle of the other folder's
 * heading or picture), onto an open folder's back line to move it up a level, or onto a row in no folder (or the
 * "Not in a folder" line) to take it to the top level. Like rows, touch screens pick it up after a short hold, and
 * holding still then lifting opens its menu. Folders that don't nest (and virtual ones) don't drag.
 */
export function useKitFolderDrag(
  folders: KitFolders | null | undefined,
  onHold?: (folder: KitFolder, element: HTMLElement) => void,
) {
  const suppress = useSuppressClick();
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const { startTouchDrag } = useTouchFolderDrag({
    onActivate: () => suppress.arm(),
    onNest: (ids, parentId) => {
      for (const id of ids) if (id !== parentId) foldersRef.current?.nest?.(id, parentId);
      suppress.release();
    },
    onDrop: (id, x, y) => {
      const hit = document.elementFromPoint(x, y);
      const up = hit?.closest<HTMLElement>("[data-ov-folder-up]");
      const row = hit?.closest<HTMLElement>("[data-drag-kind]");
      const looseRow = !!row && row.dataset.dragKind !== KIT_FOLDER_DRAG_KIND && !row.hasAttribute("data-ov-folder-id");
      if (up) foldersRef.current?.nest?.(id, up.dataset.ovFolderUp || null);
      else if (looseRow || hit?.closest(".ov-kit-loose")) foldersRef.current?.nest?.(id, null);
      suppress.release();
    },
    onCancel: () => suppress.release(),
    onHoldRelease: (id) => {
      const folder = foldersRef.current?.folders.find((entry) => entry.id === id);
      const element = document.querySelector<HTMLElement>(
        `[data-drag-kind="${KIT_FOLDER_DRAG_KIND}"][data-drag-id="${CSS.escape(id)}"]`,
      );
      if (folder && element) onHold?.(folder, element);
    },
  });
  return {
    /** Spread on the folder's heading or tile. */
    bind: (folder: KitFolder) =>
      folder.virtual || !folders?.nest
        ? {}
        : {
            "data-drag-id": folder.id,
            "data-drag-kind": KIT_FOLDER_DRAG_KIND,
            "data-folder-nestable": "",
            onMouseDown: (event: MouseEvent<HTMLElement>) => startTouchDrag(event, folder.id),
            onTouchStart: (event: TouchEvent<HTMLElement>) => startTouchDrag(event, folder.id),
          },
    /** True while the click that ends a drag arrives: it must not also open or toggle the folder. */
    blocked: suppress.blocked,
  };
}

export type KitFolderDrag = ReturnType<typeof useKitFolderDrag>;

// ── Dragging rows: My order, and into folders ──

/**
 * Press and drag a row (no grip handle): drop it between rows to put it in your own order,
 * or on a folder to file it. Touch screens pick the row up after a short hold; holding
 * still and lifting opens the row's actions instead.
 */
export function useKitRowDrag({
  kind,
  reorder,
  folders,
  selection,
  suppress,
  onHold,
}: {
  kind: string;
  reorder?: (ids: string[], target: string, edge: InsertEdge, visibleIds: string[]) => void;
  folders?: KitFolders | null;
  selection: KitSelection;
  suppress: ReturnType<typeof useSuppressClick>;
  onHold?: (id: string) => void;
}) {
  const { startTouchDrag } = useTouchFolderDrag({
    getDragIds: (id) => (selection.on && selection.has(id) ? selection.list : [id]),
    onReorder: reorder,
    onActivate: () => suppress.arm(),
    onDrop: (id, x, y, ids) => {
      const dragged = ids.length ? ids : [id];
      if (folders) {
        const hit = document.elementFromPoint(x, y);
        const folderEl = hit?.closest<HTMLElement>("[data-ov-folder-id]");
        const target = folderEl?.dataset.ovFolderId ?? (hit?.closest(`[data-drag-kind="${kind}"]`) ? null : undefined);
        if (target !== undefined) {
          const moving = dragged.filter((itemId) => folders.folderOf(itemId) !== target);
          if (moving.length) folders.move(moving, target);
        }
      }
      suppress.release();
    },
    onCancel: () => suppress.release(),
    onHoldRelease: onHold,
  });
  return (id: string, folderId: string | null) => ({
    "data-drag-id": id,
    "data-drag-kind": kind,
    ...(folderId ? { "data-ov-folder-id": folderId, [`data-${kind}-folder-id`]: folderId } : {}),
    onMouseDown: (event: MouseEvent<HTMLElement>) => startTouchDrag(event, id),
    onTouchStart: (event: TouchEvent<HTMLElement>) => startTouchDrag(event, id),
  });
}

// ── Export and delete helpers ──

/** Download one or many items as Marinara files (a .zip when there are several). */
export async function kitExport(
  path: string,
  ids: string[],
  filename: string,
  localize: (text: string) => string,
  body: Record<string, unknown> = { format: "native" },
) {
  if (!ids.length) return;
  try {
    const status = await api.downloadPost(path, { ids, ...body }, filename);
    if (status === "saved") toast.success(translate("ui.overhaul.text.exportedNumber", { number: ids.length }));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : localize("Export failed"), { id: EXPORT_FAILED_TOAST_ID });
  }
}

/** Ask once, delete each, and report what failed. Resolves to the ids that could not be deleted. */
/** True when the tag list holds this tag (tags compare without case, as the tag selector does). */
function hasTag(tags: string[], tag: string) {
  const key = tag.trim().toLowerCase();
  return tags.some((own) => own.trim().toLowerCase() === key);
}

/**
 * Bulk "Tags ›": every tag the page already uses, each a toggle for the selection. When every selected item has
 * the tag, picking it takes it off them; otherwise it goes on the ones without it. "New tag…" (first) asks for a
 * name and puts it on the selection; a name that matches an existing tag in another case uses that tag.
 */
export function bulkTagsAction(
  tags: string[],
  selectedTags: string[][],
  onToggle: (tag: string, add: boolean) => void,
): KitAction[] {
  const newTag: KitAction = {
    key: "tag:new",
    label: "New tag…",
    icon: <Plus size={14} aria-hidden="true" />,
    onSelect: () =>
      void showPromptDialog({
        title: translate("ui.overhaul.text.newTag"),
        message: "",
        confirmLabel: translate("ui.overhaul.text.addTag"),
      }).then((name) => {
        const typed = name?.trim().replace(/^#/, "").trim();
        if (!typed) return;
        onToggle(tags.find((tag) => tag.toLowerCase() === typed.toLowerCase()) ?? typed, true);
      }),
  };
  return [
    {
      key: "tags",
      label: "Tags",
      icon: <Tag size={14} aria-hidden="true" />,
      submenu: [
        newTag,
        ...tags.map((tag): KitAction => {
          const have = selectedTags.filter((own) => hasTag(own, tag)).length;
          const all = selectedTags.length > 0 && have === selectedTags.length;
          return {
            key: `tag:${tag}`,
            label: `#${tag}`,
            icon: all ? (
              <CheckSquare size={14} aria-hidden="true" />
            ) : have ? (
              <MinusSquare size={14} aria-hidden="true" />
            ) : (
              <Square size={14} aria-hidden="true" />
            ),
            onSelect: () => onToggle(tag, !all),
          };
        }),
      ],
    },
  ];
}

/**
 * Puts a tag on (or takes it off) the selected items. Only items that change are saved; `save` gets each one's new
 * tag list and returns the ids it couldn't save. Says what happened in a toast.
 */
/** Tag toggles run one after another, so a second pick waits for the first one's saves. */
let tagToggleQueue: Promise<void> = Promise.resolve();
/**
 * The tag lists the last toggles saved, for a moment: the page's data may not have refetched yet when the next pick
 * runs, and saving a whole list built from it would drop the tag the first pick just added.
 */
const recentlySavedTags = new Map<string, { tags: string[]; at: number }>();
const RECENT_TAGS_MS = 30_000;

export function kitToggleTag(
  ids: string[],
  tag: string,
  add: boolean,
  tagsOf: (id: string) => string[],
  save: (changes: Array<{ id: string; tags: string[] }>) => Promise<string[]>,
): Promise<void> {
  const run = tagToggleQueue.then(() => toggleTagNow(ids, tag, add, tagsOf, save));
  tagToggleQueue = run.catch(() => undefined);
  return run;
}

async function toggleTagNow(
  ids: string[],
  tag: string,
  add: boolean,
  tagsOf: (id: string) => string[],
  save: (changes: Array<{ id: string; tags: string[] }>) => Promise<string[]>,
) {
  const now = Date.now();
  const changes = ids.flatMap((id) => {
    const recent = recentlySavedTags.get(id);
    const own = recent && now - recent.at < RECENT_TAGS_MS ? recent.tags : tagsOf(id);
    if (hasTag(own, tag) === add) return [];
    const key = tag.trim().toLowerCase();
    return [{ id, tags: add ? [...own, tag] : own.filter((item) => item.trim().toLowerCase() !== key) }];
  });
  if (!changes.length) return;
  let failed: string[];
  try {
    failed = await save(changes);
  } catch {
    failed = changes.map((change) => change.id);
  }
  const saved = Date.now();
  for (const change of changes)
    if (!failed.includes(change.id)) recentlySavedTags.set(change.id, { tags: change.tags, at: saved });
  const done = changes.length - failed.length;
  if (done)
    toast.success(
      translate(add ? "ui.overhaul.text.tagAddedItems" : "ui.overhaul.text.tagRemovedItems", { tag, count: done }),
    );
  if (failed.length) toast.error(translate("ui.overhaul.text.couldntTagItems", { count: failed.length }));
}

/** Saves tag lists one item at a time with the page's own update call. */
export async function saveTagsEach(
  changes: Array<{ id: string; tags: string[] }>,
  update: (id: string, tags: string[]) => Promise<unknown>,
) {
  const failed: string[] = [];
  for (const change of changes) {
    try {
      await update(change.id, change.tags);
    } catch {
      failed.push(change.id);
    }
  }
  return failed;
}

export async function kitDelete(
  ids: string[],
  remove: (id: string) => Promise<unknown>,
  {
    noun,
    localize,
    names,
    trash,
  }: {
    noun: string;
    localize: (text: string) => string;
    names?: string;
    /** The items go to Recently deleted (QC panel 7 p2-01): the dialog and toast say so, and the toast offers Undo. */
    trash?: LibraryTrashKind;
  },
): Promise<string[] | null> {
  if (!ids.length) return null;
  // Into Recently deleted: asks only when "Confirm deletes you can undo" is on (QC panel 8, O-02). Gone for good: asks.
  const ok = trash
    ? await confirmSoftDelete({ name: names ?? `${ids.length} ${noun}`, count: ids.length })
    : await showConfirmDialog({
        title: translate("ui.overhaul.text.deleteNameQuestion", { name: names ?? `${ids.length} ${noun}` }),
        message: localize(
          ids.length === 1
            ? "This can't be undone. Export first if you might want it back."
            : "This can't be undone. Export first if you might want them back.",
        ),
        confirmLabel: localize("Delete"),
        tone: "destructive",
      });
  if (!ok) return null;
  const results = await Promise.allSettled(ids.map((id) => remove(id)));
  const failed = ids.filter((_, index) => results[index]?.status === "rejected");
  const done = ids.length - failed.length;
  if (done && trash) {
    const doneIds = ids.filter((id) => !failed.includes(id));
    toastMovedToRecentlyDeleted(trash, doneIds, !failed.length && names ? names : `${done} ${noun}`);
  }
  // The toast names what went, as the dialog did: Deleted "Wren", or Deleted 3 characters (QC panel 7, p3-12).
  else if (done)
    toast.success(
      !failed.length && names
        ? translate("ui.overhaul.text.deletedName", { name: names })
        : done > 1
          ? translate("ui.overhaul.text.deletedName", { name: `${done} ${noun}` })
          : translate("ui.overhaul.text.deletedNumber", { number: done }),
    );
  if (failed.length) toast.error(translate("ui.overhaul.text.couldntDeleteNumber", { number: failed.length }));
  return failed;
}
