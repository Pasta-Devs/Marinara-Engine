// ──────────────────────────────────────────────
// UI overhaul: Library landing pages as compact tables
//
// Lorebooks, Presets, Regex scripts, Connections and Agents each get a title
// with Import / New, one toolbar row (search, filter chips, List/Gallery where
// items have pictures, sort) and a dense table. Clicking a row opens its editor.
// ──────────────────────────────────────────────
import { ToolbarSelect } from "./ToolbarSelect";
import { RegexTookTooLongLabel } from "../agents/RegexTookTooLongLabel";
import { InlineModalContext } from "../ui/modal-context";
import { LibraryImportStrip } from "../layout/ModalRenderer";
import { placeholderArt } from "../../lib/placeholder-art";
import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileText,
  ChevronRight,
  LayoutGrid,
  List,
  Plus,
  Power,
  PowerOff,
  Search,
  Trash2,
  Upload,
  RotateCcw,
} from "lucide-react";
import {
  LibraryHeadActions,
  browseHeadAction,
  folderHeadAction,
  importHeadAction,
  newHeadPrimary,
  selectHeadAction,
  type HeadAction,
  type HeadPrimary,
} from "./HeadActions";
import { toast } from "sonner";
import { ImportRegexModal, type RegexImportFileResult } from "../modals/ImportRegexModal";
import {
  BUILT_IN_AGENTS,
  isAgentConfigDeleted,
  isRetiredBuiltInAgentId,
  isStockMarinaraUniversalPreset,
  parseTagList,
  type Lorebook,
} from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import { useOverhaulMobile } from "../../stores/overhaul.store";
import {
  useCreateLorebook,
  useDeleteLorebook,
  useLorebooks,
  useSetLorebooksEnabled,
  useUpdateLorebook,
} from "../../hooks/use-lorebooks";
import { useLibraryOrder } from "../../hooks/use-library-order";
import { useUpdateLibraryFolder } from "../../hooks/use-library-folders";
import { LorebookSetEditor } from "../panels/library/LorebookSetsSection";
import {
  getNextUnnamedLibraryFolderName,
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  type LibraryFolder,
} from "../../hooks/use-library-folders";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { onRovingTabsKeyDown } from "../../hooks/roving-tabs";
import { duplicateLorebook } from "../../lib/lorebook-duplicate";
import { api } from "../../lib/api-client";
import { useChats } from "../../hooks/use-chats";
import { parseChatMetadata } from "../../lib/chat-display";
import {
  useDeletePreset,
  useDuplicatePreset,
  usePresets,
  useRestorePresetDefaults,
  useUpdatePreset,
} from "../../hooks/use-presets";
import { useAgentConfigs, type AgentConfigRow } from "../../hooks/use-agents";
import { useCapabilityAgentRegistry } from "../../hooks/use-capability-packages";
import {
  useDeleteRegexScript,
  useImportRegexScripts,
  useRegexScripts,
  useReorderRegexScripts,
  useSetRegexEnabledMany,
  useUpdateRegexScript,
  type RegexScriptRow,
} from "../../hooks/use-regex-scripts";
import { downloadJsonFile } from "../../lib/download-json";
import { exportRegexScriptForSillyTavern } from "../../lib/sillytavern-export";
import { translate } from "../../localization/i18n";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { formatRelativeContact } from "../../lib/relative-time";
import { resolvePresetArtwork } from "../../lib/preset-artwork";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { keepSessionOrder, sortItemsByTokens } from "../../lib/panel-sort";
import type { AvatarCrop } from "@marinara-engine/shared";
import {
  describeImportProblem,
  getNextRegexOrderBase,
  getRegexImportEntries,
  normalizeRegexImportEntry,
  regexImportSkipReason,
  serializeRegexScript,
} from "../../lib/regex-script-transfer";
import { insertLibraryItems, type InsertEdge } from "../../lib/library-order";
import {
  KitBulkBar,
  KitCheck,
  KitFolderHead,
  KitFolderViewToggle,
  KitMoreButton,
  bulkTagsAction,
  folderActions,
  groupByFolder,
  KitEmpty,
  kitFolderDepthStyle,
  useKitFolderDrag,
  kitDelete,
  kitExport,
  kitToggleTag,
  moveToFolderAction,
  saveTagsEach,
  useKitMenu,
  useKitSelection,
  useLibraryFolderView,
  useScopeFolders,
  useLocalCollapsed,
  useKitRowDrag,
  useSuppressClick,
  toastDuplicated,
  type KitAction,
  type KitFolder,
  type KitFolders,
  type KitSelection,
} from "./LibraryKit";
import { TagFilter, countItemTags, matchesPickedTags } from "./TagFilter";
import { UwLayout, UwPanel, UwPanelHint, UwShowPanel, useUwPanelOn } from "./ultrawide/UwPanel";
import { useUwHoverPick, uwStep } from "./ultrawide/uw-select";
import { LorebookDetail, PresetDetail } from "./ultrawide/LibraryDetailPanels";
import { useTranslation as useUiTranslation } from "react-i18next";
import { isJsonRecord } from "@marinara-engine/shared";

// ── Shared pieces ──

type Column<T> = {
  key: string;
  label: string;
  className?: string;
  render: (row: T) => ReactNode;
  /** Full text for the hover tooltip when the cell is cut short. Long plain-text cells get one by themselves. */
  title?: (row: T) => string | undefined;
};

/** A long name must not stretch its column: the cell text is cut with "…" and the whole of it shows on hover. */
function tableCell<T>(column: Column<T>, row: T) {
  const content = column.render(row);
  const title = column.title?.(row) ?? (typeof content === "string" && content.length > 24 ? content : undefined);
  return (
    <td key={column.key} className={column.className} title={title}>
      <span className="ov-table__clip">{content}</span>
    </td>
  );
}

type Chip = { id: string; label: string };

/** Section and group orders can arrive as stored JSON text: count the ids, not the characters. */
function orderCount(order: unknown): number {
  if (Array.isArray(order)) return order.length;
  if (typeof order !== "string") return 0;
  try {
    const parsed: unknown = JSON.parse(order);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}
export function swatch(id: string) {
  return placeholderArt(id, 35, 160, [55, 55, 45, 30]);
}

/** `crop`: a saved square crop (lorebook pictures), shown as it is everywhere else. */
export function Thumb({ id, src, crop }: { id: string; src?: string | null; crop?: AvatarCrop | null }) {
  return (
    <span
      className={cn("ov-thumb", crop && "relative")}
      style={src ? undefined : { background: `var(--mari-card-art-placeholder, ${swatch(id)})` }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" loading="lazy" style={getAvatarCropStyle(crop)} /> : null}
    </span>
  );
}

/** `held`: switched on but not running right now (its regex folder is paused), so it shows greyed out. */
export function Toggle({
  on,
  onChange,
  label,
  held,
  title,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
  held?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={title}
      className={cn("ov-switch", on && "is-on", held && "is-held")}
      onClick={(event) => {
        event.stopPropagation();
        onChange(!on);
      }}
    >
      <span />
    </button>
  );
}

function relative(iso: string | null | undefined) {
  if (!iso) return "—";
  return formatRelativeContact(iso) ?? "—";
}

/** What a page hands ListPage to get Select, "⋯" menus, folders and My order (LibraryKit). */
export type ListKit<T> = {
  selection: KitSelection;
  menu: ReturnType<typeof useKitMenu>;
  rowTitle: (row: T) => string;
  rowActions: (row: T) => KitAction[];
  bulkActions: KitAction[];
  folders?: KitFolders | null;
  /** Manual order kind (shared with the classic panels) and its reorder; rows become draggable. */
  drag?: { kind: string; reorder?: (ids: string[], target: string, edge: InsertEdge, visibleIds: string[]) => void };
  /** Search or a filter is on: folders with no matching rows step aside. */
  filtering: boolean;
  /** The page's key for the Folders switch (folders or everything together); leave out to always show folders. */
  folderView?: string;
  /** A folder's own ⋯ menu (default: Rename and Delete). */
  folderMenu?: (folder: KitFolder) => KitAction[];
  /** A folder heading's count text and switch (Regex scripts: "3/12 on" and on/off for the folder). */
  folderExtra?: (folder: KitFolder) => { note?: string; trail?: ReactNode };
};

function ListPage<T extends { id: string }>({
  title,
  actions,
  primary,
  headExtra,
  searchPlaceholder,
  search,
  onSearch,
  searchExtra,
  chips,
  chip,
  onChip,
  toolsEnd,
  view,
  rows,
  columns,
  onOpen,
  leading,
  gallery,
  empty,
  kit,
  titleSlot,
  uw,
}: {
  /**
   * Ultrawide: the side panel for the picked row (wide main areas only). It shows the row the mouse rests on or the
   * keyboard moves to; a click or Enter opens the row, as on every other screen (ultrawide/uw-select.ts).
   */
  uw?: { pageKey: string; panel: (row: T) => ReactNode };
  title: string;
  /** Takes the title's place, such as Lorebooks' Books / Sets tabs. */
  titleSlot?: ReactNode;
  /** The header's actions (New folder and Select come from the kit), then the primary action (HeadActions.tsx). */
  actions: (HeadAction | null | false)[];
  primary?: HeadPrimary;
  /** Mounted beside the header but not in it: an import window, a hidden file input. */
  headExtra?: ReactNode;
  searchPlaceholder: string;
  search: string;
  onSearch: (value: string) => void;
  /** Right after the search box, such as the tag selector. */
  searchExtra?: ReactNode;
  chips?: Chip[];
  chip?: string;
  onChip?: (id: string) => void;
  toolsEnd?: ReactNode;
  /** The List / Gallery switch; on phones it moves up beside + New. */
  view?: ReactNode;
  rows: T[];
  columns: Column<T>[];
  onOpen: (row: T) => void;
  leading?: (row: T) => ReactNode;
  gallery?: { on: boolean; render: (row: T, extra?: GalleryExtra) => ReactNode };
  empty: string;
  kit?: ListKit<T>;
}) {
  const localize = useLocalizedUiText();
  const { t: localizeUi } = useUiTranslation();
  const mobile = useOverhaulMobile();
  const suppress = useSuppressClick();
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const openRowMenu = (row: T, at: { x: number; y: number }) =>
    kit?.menu.open(kit.rowTitle(row), kit.rowActions(row), at);
  const bindDrag = useKitRowDrag({
    kind: kit?.drag?.kind ?? "ov-none",
    reorder: kit?.drag?.reorder,
    folders: kit?.folders,
    selection: kit?.selection ?? NO_SELECTION,
    suppress,
    onHold: (id) => {
      const row = byId.get(id);
      const el = document.querySelector<HTMLElement>(`[data-drag-id="${CSS.escape(id)}"]`);
      const rect = el?.getBoundingClientRect();
      if (row) openRowMenu(row, { x: rect?.left ?? 0, y: rect?.bottom ?? 0 });
    },
  });
  const folderDrag = useKitFolderDrag(kit?.folders, (folder, element) => {
    const rect = element.getBoundingClientRect();
    kit?.menu.open(folder.name, kit.folderMenu?.(folder) ?? folderActions(kit.folders!, folder), {
      x: rect.left,
      y: rect.bottom,
    });
  });
  const uwOn = useUwPanelOn(uw?.pageKey ?? "") && !!uw;
  const [picked, setPicked] = useState<string | null>(null);
  const uwPicked = uwOn && !kit?.selection.on ? picked : null;
  const activate = (row: T, event?: { shiftKey: boolean }) => {
    if (suppress.blocked()) return;
    // Shift+click picks every row from the last one picked (selection mode).
    if (kit?.selection.on) kit.selection.toggle(row.id, event?.shiftKey === true);
    else onOpen(row);
  };
  /** With the panel showing: the row the mouse rests on is picked (not in select mode). */
  const hoverPick = useUwHoverPick(uwOn && !kit?.selection.on, setPicked);
  /** With the panel showing: a row the keyboard lands on is picked, and Up / Down (Home / End) walk the rows. */
  const pickOnKeyboardFocus = (row: T) => (event: ReactFocusEvent<HTMLElement>) => {
    if (
      uwOn &&
      !kit?.selection.on &&
      event.target === event.currentTarget &&
      event.currentTarget.matches(":focus-visible")
    )
      setPicked(row.id);
  };
  const stepRow = (event: ReactKeyboardEvent<HTMLElement>) => {
    const body = event.currentTarget.closest("tbody, .ov-gallery__grid");
    const items = body ? [...body.querySelectorAll<HTMLElement>("[data-uw-row]")] : [];
    const next = uwStep(items, event.currentTarget, event.key);
    if (!next || next === event.currentTarget) return;
    event.preventDefault();
    next.focus();
  };
  const rowProps = (row: T, folderId: string | null) => ({
    ...(kit?.drag ? bindDrag(row.id, folderId) : {}),
    onContextMenu: kit
      ? (event: ReactMouseEvent<HTMLElement>) => kit.menu.openFromEvent(event, kit.rowTitle(row), kit.rowActions(row))
      : undefined,
  });
  const folderView = useLibraryFolderView(kit?.folderView ?? "");
  const flat = !!kit?.folderView && folderView.flat;
  const { groups, loose } = groupByFolder(rows, flat ? null : (kit?.folders ?? null), !!kit?.filtering);
  // The kind filter is one dropdown on every page and device (like Connections' "All kinds"), never a row of pills.
  const chipSelect = chips?.length ? (
    <ToolbarSelect
      value={chip ?? "all"}
      onChange={(value) => onChip?.(value)}
      label={localize("Filter")}
      options={(chips ?? []).map((item) => ({
        value: item.id,
        label: item.id === "all" ? localize("All kinds") : localize(item.label),
      }))}
    />
  ) : null;
  const selecting = !!kit?.selection.on;
  const colCount = columns.length + (leading ? 1 : 0) + (selecting ? 1 : 0) + (kit ? 1 : 0);
  const folderHead = (folder: KitFolder, count: number, depth = 0) =>
    kit?.folders ? (
      <KitFolderHead
        folder={folder}
        count={count}
        depth={depth}
        drag={folderDrag}
        {...kit.folderExtra?.(folder)}
        dragKind={kit.drag?.kind}
        collapsed={kit.folders.isCollapsed(folder)}
        onToggle={() => kit.folders!.toggleCollapsed(folder)}
        onMenu={(event, anchor) =>
          kit.menu.openFromEvent(
            event,
            folder.name,
            kit.folderMenu?.(folder) ?? folderActions(kit.folders!, folder),
            anchor,
          )
        }
      />
    ) : null;
  const tableRow = (row: T, folderId: string | null, inFolder = !!folderId, depth = 0) => (
    <tr
      key={row.id}
      tabIndex={0}
      data-depth={depth > 0 ? depth : undefined}
      style={kitFolderDepthStyle(depth)}
      className={cn(
        inFolder && "is-in-folder",
        kit?.selection.has(row.id) && "is-selected",
        uwPicked === row.id && "uw-picked",
      )}
      aria-current={uwPicked === row.id ? "true" : undefined}
      // A focusable row is named by its item, so a screen reader says what Enter opens (panel 5, X16).
      aria-label={kit ? kit.rowTitle(row) : undefined}
      data-uw-row={uw ? row.id : undefined}
      onClick={(event) => activate(row, event)}
      onFocus={pickOnKeyboardFocus(row)}
      {...hoverPick(row.id)}
      onKeyDown={(event) => {
        // Only keys on the row itself: Enter on its ⋯ or a Get button inside belongs to that button.
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") activate(row);
        else if (uwOn) stepRow(event);
      }}
      {...rowProps(row, folderId)}
    >
      {selecting ? (
        <td className="ov-table__check">
          <KitCheck checked={kit!.selection.has(row.id)} label={kit!.rowTitle(row)} />
        </td>
      ) : null}
      {leading ? <td className="ov-table__lead">{leading(row)}</td> : null}
      {columns.map((column) => tableCell(column, row))}
      {kit ? (
        <td className="ov-table__more">
          <KitMoreButton
            label={localize("More actions for {{value1}}").replace("{{value1}}", kit.rowTitle(row))}
            title={localize("More actions")}
            onOpen={(event) => kit.menu.openFromEvent(event, kit.rowTitle(row), kit.rowActions(row), "button")}
          />
        </td>
      ) : null}
    </tr>
  );
  const galleryItem = (row: T, folderId: string | null) => {
    const extra: GalleryExtra = {
      selecting,
      selected: !!kit?.selection.has(row.id),
      picked: uwPicked === row.id,
      onActivate: (event) => activate(row, event),
      props: { ...rowProps(row, folderId), ...hoverPick(row.id) },
      more: kit ? (
        <KitMoreButton
          className="ov-card__more"
          label={localize("More actions for {{value1}}").replace("{{value1}}", kit.rowTitle(row))}
          title={localize("More actions")}
          onOpen={(event) => kit.menu.openFromEvent(event, kit.rowTitle(row), kit.rowActions(row), "button")}
        />
      ) : null,
    };
    return gallery!.render(row, extra);
  };
  const pickedRow = picked ? byId.get(picked) : undefined;
  const panel = uw ? (
    <UwPanel
      pageKey={uw.pageKey}
      title={
        pickedRow && kit ? (
          <>
            {kit.rowTitle(pickedRow)}
            <small>· {localizeUi("ui.overhaul.ultrawide.selected")}</small>
          </>
        ) : (
          title
        )
      }
    >
      {pickedRow ? uw.panel(pickedRow) : <UwPanelHint>{localizeUi("ui.overhaul.ultrawide.pickRow")}</UwPanelHint>}
    </UwPanel>
  ) : null;
  return (
    <UwLayout pageKey={uw?.pageKey ?? ""} panel={panel}>
      <section className="ov-list" data-component="OverhaulLibraryList">
        <header className="ov-gallery__head">
          {titleSlot ?? <h1 data-mari-part="page-title">{title}</h1>}
          <LibraryHeadActions
            menuTitle={title}
            lead={uw ? <UwShowPanel pageKey={uw.pageKey} /> : null}
            actions={[
              kit?.folders
                ? folderHeadAction(localize("New folder"), () => {
                    if (kit.folderView) folderView.setFlat(false);
                    kit.folders!.create();
                  })
                : null,
              kit ? selectHeadAction(localize("Select"), kit.selection) : null,
              ...actions,
            ]}
            primary={primary}
          />
          {mobile ? view : null}
        </header>
        {headExtra}
        <LibraryImportStrip types={["import-lorebook", "import-preset"]} />
        <LibraryToolbar
          search={<LibrarySearch value={search} onChange={onSearch} placeholder={searchPlaceholder} />}
          filters={searchExtra}
          kind={chipSelect}
          extras={kit?.folderView ? <KitFolderViewToggle folders={kit.folders} view={folderView} /> : null}
          view={view}
          sort={toolsEnd}
        />
        {rows.length === 0 && groups.length === 0 ? (
          <p className="ov-list__empty">{empty}</p>
        ) : gallery?.on ? (
          <div className="ov-gallery__grid">
            {groups.map(({ folder, rows: members, total, depth, hidden }) =>
              hidden ? null : (
                <Fragment key={`folder:${folder.id}`}>
                  <div className="ov-kit-folder-cell">{folderHead(folder, total, depth)}</div>
                  {kit?.folders?.isCollapsed(folder)
                    ? null
                    : members.map((row) => galleryItem(row, folder.virtual ? null : folder.id))}
                </Fragment>
              ),
            )}
            {groups.length > 0 && loose.length > 0 ? (
              <div className="ov-kit-folder-cell ov-kit-loose">{localize("Not in a folder")}</div>
            ) : null}
            {loose.map((row) => galleryItem(row, null))}
          </div>
        ) : (
          <div className="ov-table-wrap">
            <table className="ov-table">
              <thead>
                <tr>
                  {selecting ? (
                    <th className="ov-table__check">
                      <button
                        type="button"
                        onClick={kit!.selection.toggleAll}
                        aria-label={localize(kit!.selection.allSelected ? "Select none" : "Select all")}
                      >
                        <KitCheck checked={kit!.selection.allSelected} label={localize("Select all")} />
                      </button>
                    </th>
                  ) : null}
                  {leading ? <th className="ov-table__lead" aria-hidden="true" /> : null}
                  {columns.map((column) => (
                    <th key={column.key} className={column.className}>
                      {localize(column.label)}
                    </th>
                  ))}
                  {kit ? <th className="ov-table__more" aria-hidden="true" /> : null}
                </tr>
              </thead>
              <tbody>
                {groups.map(({ folder, rows: members, total, depth, hidden }) =>
                  hidden ? null : (
                    <Fragment key={`folder:${folder.id}`}>
                      <tr className="ov-table__folder">
                        <td colSpan={colCount}>{folderHead(folder, total, depth)}</td>
                      </tr>
                      {kit?.folders?.isCollapsed(folder)
                        ? null
                        : members.map((row) => tableRow(row, folder.virtual ? null : folder.id, true, depth))}
                    </Fragment>
                  ),
                )}
                {loose.map((row) => tableRow(row, null))}
              </tbody>
            </table>
          </div>
        )}
        {kit ? <KitBulkBar selection={kit.selection} actions={kit.bulkActions} /> : null}
        {kit?.menu.node}
      </section>
    </UwLayout>
  );
}

const NO_SELECTION = {
  on: false,
  has: () => false,
  list: [] as string[],
} as unknown as KitSelection;

/** Extra bits ListPage hands a gallery tile: selection state, drag/right-click props and the "⋯" button. */
export type GalleryExtra = {
  selecting: boolean;
  selected: boolean;
  /** Ultrawide: the tile the side panel shows. */
  picked?: boolean;
  /** The click (Shift picks a range in select mode), or nothing for the keyboard. */
  onActivate: (event?: { shiftKey: boolean }) => void;
  props: Record<string, unknown>;
  more: ReactNode;
};

export function ViewSwitch({
  gallery,
  onChange,
  className,
}: {
  gallery: boolean;
  onChange: (gallery: boolean) => void;
  className?: string;
}) {
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  if (mobile) {
    // Phones: two icon buttons, like the composer's toggles.
    return (
      <div className={cn("ovm-lp-view", className)} role="group" aria-label={localize("View")}>
        <button
          type="button"
          className={cn(!gallery && "is-on")}
          aria-pressed={!gallery}
          aria-label={localize("List")}
          onClick={() => onChange(false)}
        >
          <List size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(gallery && "is-on")}
          aria-pressed={gallery}
          aria-label={localize("Gallery")}
          onClick={() => onChange(true)}
        >
          <LayoutGrid size={18} aria-hidden="true" />
        </button>
      </div>
    );
  }
  // Computer: icon buttons in the same segment as Characters' card-size switch, whose first stop is the same List
  // icon, so every Library page shows one kind of view switch (QC panel 3, p9-03: text "List | Gallery" here,
  // icons there).
  return (
    <div className={cn("ov-seg ov-gallery__size", className)} role="group" aria-label={localize("View")}>
      <button
        type="button"
        className={cn(!gallery && "is-on")}
        aria-pressed={!gallery}
        title={localize("List")}
        aria-label={localize("List")}
        onClick={() => onChange(false)}
      >
        <List size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={cn(gallery && "is-on")}
        aria-pressed={gallery}
        title={localize("Gallery")}
        aria-label={localize("Gallery")}
        onClick={() => onChange(true)}
      >
        <LayoutGrid size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The search box every Library page starts its toolbar with.
 */
export function LibrarySearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="ov-search">
      <Search size={14} aria-hidden="true" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}

/**
 * The toolbar under a Library page's title. Every page (Characters, Personas, Lorebooks, Presets, Regex scripts,
 * Agents, Assets) lays it out in one order, so each control is in the same spot on every page:
 *
 * - Computer: search, the tag and other filters, the kind filter, then on the right any extras, List / Gallery and
 *   the sort.
 * - Phones and tablets: List / Gallery sits in the page header instead (the page passes it there too), and the kind
 *   filter moves after the sort. In a narrow column (a phone, a narrow split side) the search takes its own line
 *   and the rest share the next one; a narrow split side also shows List / Gallery here, after the filter
 *   (overhaul-mobile.css, "Library toolbar").
 */
export function LibraryToolbar({
  search,
  filters,
  kind,
  extras,
  view,
  sort,
  className,
}: {
  search: ReactNode;
  /** Right after the search: the tag selector and on/off filters. */
  filters?: ReactNode;
  /** The "All kinds" dropdown (or dropdowns, in a fragment), if the page has one. */
  kind?: ReactNode;
  /** Before List / Gallery, such as the Folders / All toggle. */
  extras?: ReactNode;
  view?: ReactNode;
  sort?: ReactNode;
  className?: string;
}) {
  const mobile = useOverhaulMobile();
  // Phones and tablets style the kind filters with the ovm-lp-filter rules (and size them in a narrow column).
  const kindList =
    isValidElement<{ children?: ReactNode }>(kind) && kind.type === Fragment ? kind.props.children : kind;
  const kindSelect = mobile
    ? Children.map(kindList, (child) =>
        isValidElement<{ className?: string }>(child)
          ? cloneElement(child, { className: cn(child.props.className, "ovm-lp-filter ovm-lp-filter--tools") })
          : child,
      )
    : kindList;
  return (
    <div className={cn("ov-gallery__tools ov-libbar", className)}>
      {search}
      {filters}
      {mobile ? null : kindSelect}
      <span className="ov-gallery__spacer" />
      {extras}
      {mobile ? null : view}
      {sort}
      {mobile ? kindSelect : null}
      {mobile && isValidElement<{ className?: string }>(view)
        ? cloneElement(view, { className: cn(view.props.className, "ovm-lp-view--tools") })
        : null}
    </div>
  );
}

function SortSelect<K extends string>({
  value,
  onChange,
  options,
}: {
  value: K;
  onChange: (value: K) => void;
  options: { id: K; label: string }[];
}) {
  const localize = useLocalizedUiText();
  return (
    <ToolbarSelect
      value={value}
      onChange={onChange}
      label={localize("Sort")}
      options={options.map((option) => ({ value: option.id, label: localize(option.label) }))}
    />
  );
}

type SortKey = "recent" | "name-asc" | "name-desc" | "tokens-desc" | "tokens-asc";
const SORTS: { id: SortKey; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "name-asc", label: "A to Z" },
  { id: "name-desc", label: "Z to A" },
];

/** Bulk "On or off ›": two choices in one button so the selection bar stays on one line. */
function onOffAction(set: (enabled: boolean) => void): KitAction {
  return {
    key: "onoff",
    label: "On or off",
    icon: <Power size={14} />,
    submenu: [
      { key: "on", label: "Turn on", icon: <Power size={14} />, onSelect: () => set(true) },
      { key: "off", label: "Turn off", icon: <PowerOff size={14} />, onSelect: () => set(false) },
    ],
  };
}

type OrderSortKey = SortKey | "custom";
/** Lorebooks and presets also sort by size (their estimated tokens), as in the classic panels. */
const SIZE_ORDER_SORTS: { id: OrderSortKey; label: string }[] = [
  ...SORTS,
  { id: "tokens-desc", label: "Most tokens" },
  { id: "tokens-asc", label: "Fewest tokens" },
  { id: "custom", label: "My order" },
];

function sortRows<T extends { name: string; updatedAt?: string; tokenEstimate?: number }>(rows: T[], sort: SortKey) {
  if (sort === "tokens-desc" || sort === "tokens-asc")
    return sortItemsByTokens(
      rows,
      sort,
      (row) => row.tokenEstimate,
      (row) => row.name,
    );
  const list = [...rows];
  if (sort === "name-asc") return list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "name-desc") return list.sort((a, b) => b.name.localeCompare(a.name));
  return list.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}

function GalleryTile({
  id,
  name,
  sub,
  src,
  crop,
  onOpen,
  extra,
}: {
  id: string;
  name: string;
  sub: string;
  src?: string | null;
  crop?: AvatarCrop | null;
  onOpen: () => void;
  extra?: GalleryExtra;
}) {
  const open = (event: ReactMouseEvent<HTMLElement>) => (extra ? extra.onActivate(event) : onOpen());
  return (
    <div
      key={id}
      className={cn("ov-card", extra?.selected && "is-selected", extra?.picked && "uw-picked")}
      {...(extra?.props ?? {})}
    >
      <button
        type="button"
        className="ov-card__art ov-card__art--square"
        onClick={open}
        style={src ? undefined : { background: swatch(id) }}
        aria-label={name}
        data-drag-surface
      >
        {src ? (
          <img
            src={src}
            alt=""
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover"
            style={getAvatarCropStyle(crop)}
          />
        ) : null}
        {extra?.selecting ? (
          <span className="ov-card__check">
            <KitCheck checked={extra.selected} label={name} />
          </span>
        ) : null}
      </button>
      {extra?.more}
      <button type="button" className="ov-card__name" onClick={open} data-drag-surface>
        {name}
      </button>
      <p className="ov-card__tags">{sub}</p>
    </div>
  );
}

// ── Lorebooks ──

const LOREBOOK_CATEGORY_LABEL: Record<string, string> = {
  world: "World",
  character: "Character",
  npc: "NPC",
  spellbook: "Spellbook",
  uncategorized: "Uncategorized",
};

type LorebooksTab = "books" | "sets";

/**
 * Library > Lorebooks has two tabs on its title line, like Assets: the lorebooks themselves and saved
 * lorebook sets (named lists New Roleplay and agents can pick in one go). Sets get a page, not a window.
 */
export function LorebooksLanding() {
  const [tab, setTab] = useState<LorebooksTab>("books");
  return tab === "sets" ? <LorebookSetsPage onTab={setTab} /> : <LorebookBooksPage onTab={setTab} />;
}

function LorebooksTitle({ tab, onTab }: { tab: LorebooksTab; onTab: (tab: LorebooksTab) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const mobile = useOverhaulMobile();
  const title = <h1 data-mari-part="page-title">{localize("Lorebooks")}</h1>;
  const tabs = (
    <div
      className="ov-seg ov-assets__tabs"
      role="tablist"
      aria-label={localize("Lorebooks")}
      data-component="LorebooksTabs"
      onKeyDown={(event) => onRovingTabsKeyDown(event)}
    >
      {(["books", "sets"] as const).map((each) => (
        <button
          key={each}
          type="button"
          role="tab"
          aria-selected={each === tab}
          tabIndex={each === tab ? 0 : -1}
          className={cn(each === tab && "is-on")}
          onClick={() => onTab(each)}
        >
          {localizeUi(each === "books" ? "lorebook.sets.tabBooks" : "lorebook.sets.tabSets")}
        </button>
      ))}
    </div>
  );
  if (mobile)
    return (
      <>
        {title}
        {tabs}
      </>
    );
  return (
    <div className="ov-assets__title">
      {title}
      {tabs}
    </div>
  );
}

/** Lorebook sets as a dense table; a row opens its name and lorebooks right under it. */
function LorebookSetsPage({ onTab }: { onTab: (tab: LorebooksTab) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { data: sets = [] } = useLibraryFolders("lorebook-sets");
  const createSet = useCreateLibraryFolder("lorebook-sets");
  const deleteSet = useDeleteLibraryFolder("lorebook-sets");
  const [openId, setOpenId] = useState<string | null>(null);
  const create = () =>
    createSet.mutate({ name: getNextUnnamedLibraryFolderName(sets) }, { onSuccess: (set) => setOpenId(set.id) });
  const remove = async (set: LibraryFolder) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("lorebook.sets.deleteTitle"),
      message: localizeUi("lorebook.sets.deleteMessage", { name: set.name }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!confirmed) return;
    deleteSet.mutate(set.id);
    if (openId === set.id) setOpenId(null);
  };
  return (
    <section className="ov-list" data-component="OverhaulLorebookSets">
      <header className="ov-gallery__head">
        <LorebooksTitle tab="sets" onTab={onTab} />
        <LibraryHeadActions
          menuTitle={localize("Lorebooks")}
          actions={[]}
          primary={newHeadPrimary(localizeUi("lorebook.sets.create"), localize("New"), create)}
        />
      </header>
      {sets.length === 0 ? (
        <KitEmpty
          title={localizeUi("lorebook.sets.emptyTitle")}
          text={localizeUi("lorebook.sets.emptyText")}
          action={
            <button type="button" className="ov-btn" onClick={create}>
              <Plus size={14} aria-hidden="true" />
              {localizeUi("lorebook.sets.create")}
            </button>
          }
        />
      ) : (
        <div className="ov-table-wrap">
          <table className="ov-table ov-lbsets">
            <thead>
              <tr>
                <th>{localizeUi("lorebook.sets.name")}</th>
                <th>{localize("Lorebooks")}</th>
                <th className="ov-table__more" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {sets.map((set) => {
                const open = openId === set.id;
                const toggle = () => setOpenId(open ? null : set.id);
                return (
                  <Fragment key={set.id}>
                    <tr
                      tabIndex={0}
                      aria-expanded={open}
                      className={cn(open && "is-selected")}
                      onClick={toggle}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && event.key === "Enter") toggle();
                      }}
                    >
                      <td className="ov-table__name">
                        <span className="ov-lbsets__name">
                          <ChevronRight size={14} aria-hidden="true" className={cn(open && "is-open")} />
                          <span className="ov-table__clip">{set.name}</span>
                        </span>
                      </td>
                      <td>{localizeUi("lorebook.sets.lorebookCount", { count: set.itemIds.length })}</td>
                      <td className="ov-table__more">
                        <button
                          type="button"
                          className="ov-icon-btn"
                          onClick={(event) => {
                            event.stopPropagation();
                            void remove(set);
                          }}
                          title={localizeUi("lorebook.sets.delete")}
                          aria-label={localizeUi("lorebook.sets.deleteNamed", { name: set.name })}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                    {open ? (
                      <tr className="ov-lbsets__detail">
                        <td colSpan={3}>
                          <LorebookSetEditor set={set} />
                          <div className="ov-lbsets__foot">
                            <button type="button" className="ov-btn ov-btn--danger" onClick={() => void remove(set)}>
                              <Trash2 size={14} aria-hidden="true" />
                              {localizeUi("lorebook.sets.delete")}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LorebookBooksPage({ onTab }: { onTab: (tab: LorebooksTab) => void }) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { data } = useLorebooks();
  // Chats that added a book in Chat settings › Lorebooks, for "Active in". The chat list is usually cached already.
  const { data: chatList } = useChats();
  // Book id -> the chats it is active in, so a chat's own book (book.chatId) that the chat also lists counts once.
  const chatsByBook = useMemo(() => {
    const chats = new Map<string, Set<string>>();
    for (const chat of chatList ?? []) {
      const ids = parseChatMetadata(chat.metadata).activeLorebookIds;
      if (!Array.isArray(ids)) continue;
      for (const id of ids) {
        if (typeof id !== "string") continue;
        const set = chats.get(id) ?? new Set<string>();
        set.add(chat.id);
        chats.set(id, set);
      }
    }
    return chats;
  }, [chatList]);
  const updateLorebook = useUpdateLorebook();
  const createLorebook = useCreateLorebook();
  const deleteLorebook = useDeleteLorebook();
  const setEnabled = useSetLorebooksEnabled();
  const openModal = useUIStore((s) => s.openModal);
  const openLorebookDetail = useUIStore((s) => s.openLorebookDetail);
  const openLorebookBrowser = useUIStore((s) => s.openLorebookBrowser);
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("all");
  const [gallery, setGallery] = useState(false);
  const order = useLibraryOrder("lorebook");
  const [baseSort, setBaseSort] = useState<SortKey>("recent");
  const sort: OrderSortKey = order.active ? "custom" : baseSort;
  const setSort = (next: OrderSortKey) => {
    if (next === "custom") order.setActive(true);
    else {
      if (order.active) order.setActive(false);
      setBaseSort(next);
    }
  };
  const folders = useScopeFolders("lorebooks", localize("lorebooks"));
  const menu = useKitMenu();

  // The tag selector beside search (several tags narrow to books with all of them).
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const tagCounts = useMemo(() => countItemTags((data ?? []).map((book) => ({ tags: book.tags ?? [] }))), [data]);
  const bookById = useMemo(() => new Map((data ?? []).map((book) => [book.id, book] as const)), [data]);
  const lorebookOrderRef = useRef<{ sortKey: string; ids: string[] } | null>(null);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const tagQuery = needle.startsWith("tag:") ? needle.slice(4).trim() : null;
    const list = (data ?? []).filter((book) => {
      if (!matchesPickedTags(book.tags ?? [], pickedTags)) return false;
      if (chip === "global" && !book.isGlobal) return false;
      if (chip !== "all" && chip !== "global" && book.category !== chip) return false;
      if (!needle) return true;
      if (tagQuery !== null) return (book.tags ?? []).some((tag) => tag.toLowerCase().includes(tagQuery));
      return (
        book.name.toLowerCase().includes(needle) ||
        book.description?.toLowerCase().includes(needle) ||
        book.tags?.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
    const sorted = sort === "custom" ? order.orderItems(sortRows(list, "name-asc")) : sortRows(list, sort);
    // Turning a book on or off doesn't move it in the list (panel 4 #49).
    return sort === "custom" ? sorted : keepSessionOrder(lorebookOrderRef.current, sorted, sort);
  }, [chip, data, order, pickedTags, search, sort]);
  useEffect(() => {
    lorebookOrderRef.current = { sortKey: sort, ids: rows.map((row) => row.id) };
  }, [rows, sort]);
  const selection = useKitSelection(rows.map((row) => row.id));
  const duplicate = async (book: Lorebook) => {
    try {
      const id = await duplicateLorebook(book, (input) => createLorebook.mutateAsync(input));
      toastDuplicated(book.name, () => openLorebookDetail(id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localize("Couldn't copy the lorebook."));
    }
  };
  const removeMany = async (ids: string[], names?: string) => {
    const failed = await kitDelete(ids, (id) => deleteLorebook.mutateAsync(id), {
      noun: localize("lorebooks"),
      localize,
      names,
      trash: "lorebook",
    });
    if (failed) selection.set(new Set(failed));
    if (failed && !failed.length) selection.stop();
  };
  const kit: ListKit<Lorebook> = {
    selection,
    menu,
    folders,
    filtering: !!search.trim() || chip !== "all" || pickedTags.length > 0,
    drag: { kind: "lorebook", reorder: order.reorder },
    folderView: "lorebooks",
    rowTitle: (book) => book.name,
    rowActions: (book) => [
      { key: "dup", label: "Duplicate", icon: <Copy size={14} />, onSelect: () => void duplicate(book) },
      // Tags › like Characters: the page already filters by tag, so a book can be tagged from its row (p2-05).
      ...bulkTagsAction(
        tagCounts.tags.map((entry) => entry.tag),
        [book.tags ?? []],
        (tag, add) =>
          void kitToggleTag(
            [book.id],
            tag,
            add,
            (id) => bookById.get(id)?.tags ?? [],
            (changes) => saveTagsEach(changes, (id, tags) => updateLorebook.mutateAsync({ id, tags })),
          ),
      ),
      moveToFolderAction(folders, () => [book.id], folders.folderOf(book.id)),
      {
        key: "export",
        label: "Export",
        icon: <Upload size={14} />,
        onSelect: () => void api.download(`/lorebooks/${book.id}/export?format=native`),
      },
      { key: "select", label: "Select", icon: <CheckSquare size={14} />, onSelect: () => selection.start(book.id) },
      {
        key: "delete",
        label: "Delete",
        icon: <Trash2 size={14} />,
        danger: true,
        onSelect: () => void removeMany([book.id], `"${book.name}"`),
      },
    ],
    bulkActions: [
      moveToFolderAction(folders, () => selection.list, null),
      onOffAction((enabled) => setEnabled.mutate({ ids: selection.list, enabled })),
      ...bulkTagsAction(
        tagCounts.tags.map((entry) => entry.tag),
        selection.list.map((id) => bookById.get(id)?.tags ?? []),
        (tag, add) =>
          void kitToggleTag(
            selection.list,
            tag,
            add,
            (id) => bookById.get(id)?.tags ?? [],
            (changes) => saveTagsEach(changes, (id, tags) => updateLorebook.mutateAsync({ id, tags })),
          ),
      ),
      {
        key: "export",
        label: "Export",
        icon: <Upload size={14} />,
        onSelect: () => void kitExport("/lorebooks/export-bulk", selection.list, "marinara-lorebooks.zip", localize),
      },
      {
        key: "delete",
        label: "Delete",
        icon: <Trash2 size={14} />,
        danger: true,
        onSelect: () => void removeMany(selection.list),
      },
    ],
  };

  const activeIn = (book: Lorebook) => {
    if (book.isGlobal) return localize("Global");
    const parts: string[] = [];
    const characters = book.characterIds?.length ?? (book.characterId ? 1 : 0);
    const personas = book.personaIds?.length ?? (book.personaId ? 1 : 0);
    if (characters) parts.push(`${characters} ${localize(characters === 1 ? "character" : "characters")}`);
    if (personas) parts.push(`${personas} ${localize(personas === 1 ? "persona" : "personas")}`);
    const listedIn = chatsByBook.get(book.id);
    const chats = (listedIn?.size ?? 0) + (book.chatId && !listedIn?.has(book.chatId) ? 1 : 0);
    if (chats) parts.push(`${chats} ${localize(chats === 1 ? "chat" : "chats")}`);
    return parts.join(" · ") || "—";
  };

  return (
    <ListPage
      title={localize("Lorebooks")}
      titleSlot={<LorebooksTitle tab="books" onTab={onTab} />}
      actions={[
        browseHeadAction(
          localizeUi("ui.overhaul.text.browseOnline"),
          openLorebookBrowser,
          localizeUi("ui.panels.resourceLibraryLauncher.downloadLorebooks"),
        ),
        importHeadAction(localize("Import"), () => openModal("import-lorebook", { inline: true })),
      ]}
      primary={newHeadPrimary(localize("New lorebook"), localize("New"), () => openModal("create-lorebook"))}
      searchPlaceholder={localize("Search lorebooks")}
      search={search}
      onSearch={setSearch}
      searchExtra={
        tagCounts.tags.length || pickedTags.length ? (
          <TagFilter tags={tagCounts.tags} untagged={tagCounts.untagged} picked={pickedTags} onChange={setPickedTags} />
        ) : null
      }
      chips={[
        { id: "all", label: "All" },
        { id: "global", label: "Global" },
        { id: "world", label: "World" },
        { id: "character", label: "Character" },
        { id: "npc", label: "NPC" },
        { id: "spellbook", label: "Spellbook" },
      ]}
      chip={chip}
      onChip={setChip}
      view={<ViewSwitch gallery={gallery} onChange={setGallery} />}
      toolsEnd={<SortSelect value={sort} onChange={setSort} options={SIZE_ORDER_SORTS} />}
      kit={kit}
      rows={rows}
      onOpen={(book) => openLorebookDetail(book.id)}
      uw={{
        pageKey: "library-lorebooks",
        panel: (book) => (
          <LorebookDetail
            key={book.id}
            book={book}
            category={localize(LOREBOOK_CATEGORY_LABEL[book.category] ?? book.category)}
            activeIn={activeIn(book)}
            onOpen={() => openLorebookDetail(book.id)}
          />
        ),
      }}
      leading={(book) => (
        <Toggle
          on={book.enabled}
          // The switch's state is its own (on/off); its name says which book (QC p7-17).
          label={localizeUi("ui.overhaul.librarytables.lorebookEnabled", { name: book.name })}
          onChange={(enabled) => {
            updateLorebook.mutate({ id: book.id, enabled });
            // Off is one tap away from a row on a phone, so it can be taken back (panel 5, X16).
            if (!enabled)
              toast(localizeUi("ui.overhaul.librarytables.lorebookTurnedOff", { name: book.name }), {
                action: {
                  label: localizeUi("ui.overhaul.text.undo"),
                  onClick: () => updateLorebook.mutate({ id: book.id, enabled: true }),
                },
              });
          }}
        />
      )}
      columns={[
        {
          key: "name",
          label: "Lorebook",
          className: "ov-table__name",
          title: (book) => book.name,
          render: (book) => (
            <span className="ov-table__title">
              <Thumb id={book.id} src={book.imagePath} crop={book.imageCrop} />
              <span>{book.name}</span>
            </span>
          ),
        },
        {
          key: "category",
          label: "Category",
          render: (book) => localize(LOREBOOK_CATEGORY_LABEL[book.category] ?? book.category),
        },
        {
          key: "entries",
          label: "Entries",
          className: "ov-table__num",
          render: (book) => (book.entryCount ?? "—").toLocaleString(),
        },
        // Optional columns: a narrow table (tablet held sideways, a 1024px window) drops them before it scrolls.
        { key: "active", label: "Active in", className: "ov-table__opt", render: activeIn },
        {
          key: "updated",
          label: "Updated",
          className: "ov-table__opt",
          render: (book) => relative(book.updatedAt),
        },
      ]}
      gallery={{
        on: gallery,
        render: (book, extra) => (
          <GalleryTile
            key={book.id}
            extra={extra}
            id={book.id}
            name={book.name}
            sub={`${localize(LOREBOOK_CATEGORY_LABEL[book.category] ?? book.category)} · ${localizeUi("ui.overhaul.ultrawide.entryCount", { count: book.entryCount ?? 0 })}`}
            src={book.imagePath}
            crop={book.imageCrop}
            onOpen={() => openLorebookDetail(book.id)}
          />
        ),
      }}
      empty={localize("No lorebooks yet.")}
    />
  );
}

// ── Presets ──

/** The server stores the flag as the text "true"/"false", so a plain truthy check marks every preset Default. */
function isDefaultPreset(preset: { isDefault?: unknown } | undefined) {
  return preset?.isDefault === true || preset?.isDefault === "true";
}

export function PresetsLanding() {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { data } = usePresets();
  const duplicatePreset = useDuplicatePreset();
  const deletePreset = useDeletePreset();
  const restorePresetDefaults = useRestorePresetDefaults();
  // The built-in preset is edited in place: its row offers its bundled version back instead of Delete.
  const restoreStockPreset = async (preset: { id: string; name: string }) => {
    const ok = await showConfirmDialog({
      title: localizeUi("presets.builtIn.restoreDefaults"),
      message: localizeUi("presets.builtIn.restoreConfirm", { name: preset.name }),
      confirmLabel: localizeUi("presets.builtIn.restoreDefaults"),
      tone: "destructive",
    });
    if (!ok) return;
    try {
      await restorePresetDefaults.mutateAsync(preset.id);
      toast.success(localizeUi("presets.builtIn.restored"));
    } catch {
      // The mutation shows the error.
    }
  };
  // Only bulk Tags saves through it here; it says in one summary which presets it couldn't tag.
  const updatePreset = useUpdatePreset({ quietErrors: true });
  const openModal = useUIStore((s) => s.openModal);
  const openPresetDetail = useUIStore((s) => s.openPresetDetail);
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("all");
  const [gallery, setGallery] = useState(false);
  const order = useLibraryOrder("preset");
  const [baseSort, setBaseSort] = useState<SortKey>("recent");
  const sort: OrderSortKey = order.active ? "custom" : baseSort;
  const setSort = (next: OrderSortKey) => {
    if (next === "custom") order.setActive(true);
    else {
      if (order.active) order.setActive(false);
      setBaseSort(next);
    }
  };
  const folders = useScopeFolders("presets", localize("presets"));
  const menu = useKitMenu();

  // The tag selector beside search, as on Lorebooks (imports tag presets "Imported" and "ST", for one).
  const [pickedTags, setPickedTags] = useState<string[]>([]);
  const presetTags = useMemo(
    () => new Map((data ?? []).map((preset) => [preset.id, parseTagList(preset.tags)] as const)),
    [data],
  );
  const tagCounts = useMemo(() => countItemTags([...presetTags.values()].map((tags) => ({ tags }))), [presetTags]);
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const tagQuery = needle.startsWith("tag:") ? needle.slice(4).trim() : null;
    const list = (data ?? []).filter((preset) => {
      const tags = presetTags.get(preset.id) ?? [];
      if (!matchesPickedTags(tags, pickedTags)) return false;
      if (chip === "defaults" && !isDefaultPreset(preset)) return false;
      if (!needle) return true;
      if (tagQuery !== null) return tags.some((tag) => tag.toLowerCase().includes(tagQuery));
      return (
        preset.name.toLowerCase().includes(needle) ||
        preset.description?.toLowerCase().includes(needle) ||
        tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
    return sort === "custom" ? order.orderItems(sortRows(list, "name-asc")) : sortRows(list, sort);
  }, [chip, data, order, pickedTags, presetTags, search, sort]);
  const selection = useKitSelection(rows.map((row) => row.id));
  type PresetRow = (typeof rows)[number];
  const removeMany = async (ids: string[], names?: string) => {
    const failed = await kitDelete(ids, (id) => deletePreset.mutateAsync(id), {
      noun: localize("presets"),
      localize,
      names,
      trash: "preset",
    });
    if (failed) selection.set(new Set(failed));
    if (failed && !failed.length) selection.stop();
  };
  const editableSelected = selection.list.filter(
    (id) => !isDefaultPreset((data ?? []).find((preset) => preset.id === id)),
  );
  const kit: ListKit<PresetRow> = {
    selection,
    menu,
    folders,
    filtering: !!search.trim() || chip !== "all" || pickedTags.length > 0,
    drag: { kind: "preset", reorder: order.reorder },
    folderView: "presets",
    rowTitle: (preset) => preset.name,
    rowActions: (preset) => [
      {
        key: "dup",
        label: "Duplicate",
        icon: <Copy size={14} />,
        onSelect: () =>
          void duplicatePreset
            .mutateAsync(preset.id)
            .then((copy) => toastDuplicated(preset.name, () => openPresetDetail(copy.id)))
            .catch((error: unknown) =>
              toast.error(error instanceof Error ? error.message : localize("Couldn't copy the preset.")),
            ),
      },
      moveToFolderAction(folders, () => [preset.id], folders.folderOf(preset.id)),
      {
        key: "export",
        label: "Export",
        icon: <Upload size={14} />,
        onSelect: () => void api.download(`/prompts/${preset.id}/export`),
      },
      {
        key: "export-st",
        label: "Export for SillyTavern",
        icon: <Upload size={14} />,
        onSelect: () => void api.download(`/prompts/${preset.id}/export?format=compatible`),
      },
      { key: "select", label: "Select", icon: <CheckSquare size={14} />, onSelect: () => selection.start(preset.id) },
      isStockMarinaraUniversalPreset(preset)
        ? {
            key: "restore",
            label: localizeUi("presets.builtIn.restoreDefaults"),
            icon: <RotateCcw size={14} />,
            onSelect: () => void restoreStockPreset(preset),
          }
        : {
            key: "delete",
            label: "Delete",
            icon: <Trash2 size={14} />,
            danger: true,
            disabled: isDefaultPreset(preset),
            onSelect: () => void removeMany([preset.id], `"${preset.name}"`),
          },
    ],
    bulkActions: [
      moveToFolderAction(folders, () => selection.list, null),
      // The stock presets are read-only, so Tags leaves them out (like Delete); only stock ones selected: no Tags.
      ...(editableSelected.length
        ? bulkTagsAction(
            tagCounts.tags.map((entry) => entry.tag),
            editableSelected.map((id) => presetTags.get(id) ?? []),
            (tag, add) =>
              void kitToggleTag(
                editableSelected,
                tag,
                add,
                (id) => presetTags.get(id) ?? [],
                (changes) => saveTagsEach(changes, (id, tags) => updatePreset.mutateAsync({ id, tags })),
              ),
          )
        : []),
      {
        key: "export",
        label: "Export",
        icon: <Upload size={14} />,
        onSelect: () => void kitExport("/prompts/export-bulk", selection.list, "marinara-presets.zip", localize),
      },
      {
        key: "delete",
        label: "Delete",
        icon: <Trash2 size={14} />,
        danger: true,
        onSelect: () =>
          // The default preset and the built-in one are never deleted from a selection (the built-in one would only
          // reset); the built-in one's row has Restore defaults.
          void removeMany(
            selection.list.filter((id) => {
              const preset = (data ?? []).find((p) => p.id === id);
              return !isDefaultPreset(preset) && !(preset && isStockMarinaraUniversalPreset(preset));
            }),
          ),
      },
    ],
  };

  return (
    <ListPage
      title={localize("Presets")}
      actions={[importHeadAction(localize("Import"), () => openModal("import-preset", { inline: true }))]}
      primary={newHeadPrimary(localize("New preset"), localize("New"), () => openModal("create-preset"))}
      searchPlaceholder={localize("Search presets")}
      search={search}
      onSearch={setSearch}
      searchExtra={
        tagCounts.tags.length || pickedTags.length ? (
          <TagFilter tags={tagCounts.tags} untagged={tagCounts.untagged} picked={pickedTags} onChange={setPickedTags} />
        ) : null
      }
      chips={[
        { id: "all", label: "All" },
        { id: "defaults", label: "Defaults" },
      ]}
      chip={chip}
      onChip={setChip}
      view={<ViewSwitch gallery={gallery} onChange={setGallery} />}
      toolsEnd={<SortSelect value={sort} onChange={setSort} options={SIZE_ORDER_SORTS} />}
      kit={kit}
      rows={rows}
      onOpen={(preset) => openPresetDetail(preset.id)}
      uw={{
        pageKey: "library-presets",
        panel: (preset) => (
          <PresetDetail
            key={preset.id}
            preset={preset}
            art={resolvePresetArtwork(preset) ?? null}
            sections={orderCount(preset.sectionOrder)}
            isDefault={isDefaultPreset(preset)}
            tags={presetTags.get(preset.id) ?? []}
            onOpen={() => openPresetDetail(preset.id)}
          />
        ),
      }}
      columns={[
        {
          key: "name",
          label: "Preset",
          className: "ov-table__name",
          title: (preset) => preset.name,
          render: (preset) => (
            <span className="ov-table__title">
              <Thumb id={preset.id} src={resolvePresetArtwork(preset)} />
              <span>{preset.name}</span>
            </span>
          ),
        },
        {
          key: "description",
          label: "Description",
          className: "ov-table__desc",
          render: (preset) => preset.description || "—",
        },
        {
          key: "sections",
          label: "Sections",
          className: "ov-table__num",
          render: (preset) => orderCount(preset.sectionOrder),
        },
        { key: "author", label: "Author", className: "ov-table__opt", render: (preset) => preset.author || "—" },
        {
          key: "default",
          label: "Default",
          render: (preset) => (isDefaultPreset(preset) ? localize("Default") : "—"),
        },
        {
          key: "updated",
          label: "Updated",
          className: "ov-table__opt",
          render: (preset) => relative(preset.updatedAt),
        },
      ]}
      gallery={{
        on: gallery,
        render: (preset, extra) => (
          <GalleryTile
            key={preset.id}
            extra={extra}
            id={preset.id}
            name={preset.name}
            sub={localizeUi("ui.overhaul.ultrawide.sectionCount", { count: orderCount(preset.sectionOrder) })}
            src={resolvePresetArtwork(preset)}
            onOpen={() => openPresetDetail(preset.id)}
          />
        ),
      }}
      empty={localize("No presets yet.")}
    />
  );
}

// ── Regex scripts ──

export function parseList(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export const REGEX_PLACEMENT_LABEL: Record<string, string> = {
  user_input: "User",
  ai_output: "AI",
  world_info: "Lore",
  reasoning: "Reasoning",
  slash_command: "Commands",
};

/**
 * Import regex scripts from JSON files (SillyTavern exports one file per script), appended after the current run
 * order. Returns one row per file, with what was left out and why, for the Import window to list.
 */
export function useRegexImport() {
  const localize = useLocalizedUiText();
  const { data } = useRegexScripts();
  const importRegex = useImportRegexScripts();
  return async (files: File[]): Promise<RegexImportFileResult[]> => {
    let base = getNextRegexOrderBase((data ?? []) as RegexScriptRow[]);
    const results: RegexImportFileResult[] = [];
    for (const file of files) {
      const result: RegexImportFileResult = { filename: file.name, imported: 0, skipped: [] };
      results.push(result);
      try {
        const entries = getRegexImportEntries(JSON.parse(await file.text()));
        if (entries.length === 0) result.skipped.push(localize("No valid regex scripts found in file."));
        const scripts: NonNullable<ReturnType<typeof normalizeRegexImportEntry>>[] = [];
        for (const [index, entry] of entries.entries()) {
          const normalized = normalizeRegexImportEntry(entry, base + index);
          const name = isJsonRecord(entry) ? String(entry.scriptName ?? entry.name ?? "") : "";
          if (!normalized) {
            const reason = regexImportSkipReason(entry) ?? localize("missing name or find pattern.");
            result.skipped.push(name ? `${name}: ${reason}` : reason);
            continue;
          }
          scripts.push(normalized);
        }
        // One request for the whole file, so a big bundle doesn't refresh the list once per script.
        const saved = scripts.length ? await importRegex.mutateAsync({ scripts }) : [];
        for (const [index, item] of saved.entries()) {
          if ("details" in item) result.skipped.push(`${scripts[index]!.name}: ${describeImportProblem(item)}`);
          else result.imported += 1;
        }
        base += entries.length;
      } catch (error) {
        result.skipped.push(
          error instanceof Error ? error.message : localize("Couldn't import the regex scripts. Try again."),
        );
      }
    }
    return results;
  };
}

/** Duplicate, export, delete and on/off for regex scripts: shared by the list page and the Regex viewer. */
export function useRegexKitActions(allScripts: RegexScriptRow[], selection: KitSelection, folders?: KitFolders | null) {
  const localize = useLocalizedUiText();
  const updateRegex = useUpdateRegexScript();
  const deleteRegex = useDeleteRegexScript();
  const importRegex = useImportRegexScripts();
  const exportScripts = exportRegexScripts;
  const setEnabledMany = (ids: string[], enabled: boolean) =>
    void Promise.all(ids.map((id) => updateRegex.mutateAsync({ id, enabled })));
  const removeMany = async (ids: string[], names?: string) => {
    const failed = await kitDelete(ids, (id) => deleteRegex.mutateAsync(id), {
      noun: localize("scripts"),
      localize,
      names,
    });
    // The open script went away: let the viewer open the first one left.
    const ui = useUIStore.getState();
    if (failed && ui.regexDetailId && ids.includes(ui.regexDetailId) && !failed.includes(ui.regexDetailId))
      ui.closeRegexDetail();
    if (failed) selection.set(new Set(failed));
    if (failed && !failed.length) selection.stop();
  };
  const rowActions = (script: RegexScriptRow): KitAction[] => [
    {
      key: "dup",
      label: "Duplicate",
      icon: <Copy size={14} />,
      onSelect: () => {
        const entry = normalizeRegexImportEntry(
          { ...serializeRegexScript(script), name: `${script.name} (Copy)` },
          getNextRegexOrderBase(allScripts),
        );
        if (entry)
          void importRegex.mutateAsync({ scripts: [entry] }).then(([copy]) => {
            if (!copy || "details" in copy) {
              toast.error(copy ? describeImportProblem(copy) : translate("ui.regex.failedToImport"));
              return;
            }
            toastDuplicated(script.name, () => useUIStore.getState().openRegexDetail(copy.id));
          });
      },
    },
    ...(folders ? [moveToFolderAction(folders, () => [script.id], folders.folderOf(script.id))] : []),
    { key: "export", label: "Export", icon: <Upload size={14} />, onSelect: () => exportScripts([script]) },
    {
      key: "export-st",
      label: "Export for SillyTavern",
      icon: <Upload size={14} />,
      onSelect: () => exportRegexScriptForSillyTavern({ ...serializeRegexScript(script), id: script.id }),
    },
    { key: "select", label: "Select", icon: <CheckSquare size={14} />, onSelect: () => selection.start(script.id) },
    {
      key: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void removeMany([script.id], `"${script.name}"`),
    },
  ];
  const bulkActions: KitAction[] = [
    onOffAction((enabled) => setEnabledMany(selection.list, enabled)),
    ...(folders ? [moveToFolderAction(folders, () => selection.list, null)] : []),
    {
      key: "export",
      label: "Export",
      icon: <Upload size={14} />,
      onSelect: () => exportScripts(allScripts.filter((script) => selection.has(script.id))),
    },
    {
      key: "delete",
      label: "Delete",
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void removeMany(selection.list),
    },
  ];
  return { rowActions, bulkActions, exportScripts };
}

/** Where an imported file's scripts land: a preset's folder (linked to it) or one of the user's folders. */
type RegexImportTarget = { presetId?: string; folderId?: string; members: RegexScriptRow[] };

/** Regex entries in any file people pass around: our export, a script list, a SillyTavern preset or a Marinara preset. */
function regexEntriesFromFile(parsed: unknown): unknown[] {
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const record = parsed as Record<string, unknown>;
    const extensions = record.extensions as Record<string, unknown> | undefined;
    if (Array.isArray(extensions?.regex_scripts)) return extensions.regex_scripts;
    const data = record.data as Record<string, unknown> | undefined;
    if (Array.isArray(data?.regexScripts)) return data.regexScripts;
  }
  return getRegexImportEntries(parsed);
}

/**
 * Import a file into a folder. A script with the same name as one already in the folder updates it in place
 * (its on/off switch and run order stay), so a preset's new version keeps landing in the same folder.
 * New scripts join the folder: linked to the preset, or filed into the user's folder.
 */
function useRegexFolderImport(allScripts: RegexScriptRow[], folders: KitFolders) {
  const localize = useLocalizedUiText();
  const importRegex = useImportRegexScripts();
  const updateRegex = useUpdateRegexScript();
  return async (file: File, target: RegexImportTarget) => {
    try {
      const entries = regexEntriesFromFile(JSON.parse(await file.text()));
      const byName = new Map(target.members.map((script) => [script.name, script]));
      const base = getNextRegexOrderBase(allScripts);
      let updated = 0;
      let added = 0;
      let failed = 0;
      let valid = 0;
      const newScripts: Record<string, unknown>[] = [];
      for (const [index, entry] of entries.entries()) {
        const normalized = normalizeRegexImportEntry(entry, base + index);
        if (!normalized) continue;
        valid += 1;
        const existing = byName.get(normalized.name);
        try {
          if (existing) {
            byName.delete(normalized.name);
            const current = serializeRegexScript(existing);
            const same =
              current.findRegex === normalized.findRegex &&
              current.replaceString === normalized.replaceString &&
              current.flags === normalized.flags &&
              current.applyMode === normalized.applyMode &&
              current.minDepth === normalized.minDepth &&
              current.maxDepth === normalized.maxDepth &&
              JSON.stringify(current.placement) === JSON.stringify(normalized.placement) &&
              JSON.stringify(current.trimStrings) === JSON.stringify(normalized.trimStrings) &&
              current.trimScope === normalized.trimScope;
            if (same) continue;
            await updateRegex.mutateAsync({
              id: existing.id,
              findRegex: normalized.findRegex,
              replaceString: normalized.replaceString,
              trimStrings: normalized.trimStrings,
              trimScope: normalized.trimScope,
              placement: normalized.placement,
              flags: normalized.flags,
              promptOnly: normalized.promptOnly,
              applyMode: normalized.applyMode,
              minDepth: normalized.minDepth,
              maxDepth: normalized.maxDepth,
            });
            updated += 1;
          } else {
            newScripts.push({
              ...normalized,
              order: base + index,
              ...(target.presetId ? { targetPromptPresetIds: [target.presetId], targetCharacterIds: [] } : {}),
            });
          }
        } catch {
          failed += 1;
        }
      }
      // The new ones go in one request.
      const saved = newScripts.length ? await importRegex.mutateAsync({ scripts: newScripts }) : [];
      const newIds = saved.flatMap((item) => ("details" in item ? [] : [item.id]));
      added = newIds.length;
      failed += saved.length - newIds.length;
      if (target.folderId && newIds.length) folders.move(newIds, target.folderId);
      if (!valid) {
        toast.error(localize("No valid regex scripts found in file."));
        return;
      }
      if (!updated && !added && !failed) {
        toast.success(localize("Already up to date"));
        return;
      }
      const parts = [
        updated ? `${localize("Updated")} ${updated}` : null,
        added ? `${localize("Added")} ${added}` : null,
      ].filter(Boolean);
      if (parts.length) toast.success(parts.join(" · "));
      if (failed) toast.error(translate("ui.overhaul.text.couldntImportNumber", { number: failed }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localize("Couldn't import the regex scripts. Try again."));
    }
  };
}

/**
 * Folders in Regex scripts: the user's own folders, then one folder per preset holding the scripts that come
 * with it (named after the preset, made by the app). Every folder has an on/off switch for all its scripts.
 * Shared by the viewer (computer) and the list page (phone and tablet).
 */
export function useRegexFolders(scripts: RegexScriptRow[]) {
  const localize = useLocalizedUiText();
  const { data: presets } = usePresets();
  const manual = useScopeFolders("regex", localize("scripts"));
  const local = useLocalCollapsed("regex");
  const setEnabledMany = useSetRegexEnabledMany();
  const updateFolder = useUpdateLibraryFolder("regex");
  const openPresetDetail = useUIStore((s) => s.openPresetDetail);
  const folderImport = useRegexFolderImport(scripts, manual);
  const fileRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<RegexImportTarget | null>(null);
  const byId = useMemo(() => new Map(scripts.map((script) => [script.id, script])), [scripts]);
  const presetName = useMemo(() => new Map((presets ?? []).map((preset) => [preset.id, preset.name])), [presets]);

  const presetFolders = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const script of scripts) {
      if (manual.folderOf(script.id)) continue;
      const presetId = parseList(script.targetPromptPresetIds)[0];
      if (presetId) groups.set(presetId, [...(groups.get(presetId) ?? []), script.id]);
    }
    return [...groups].map(([presetId, itemIds]): KitFolder => ({
      id: `${REGEX_PRESET_FOLDER}${presetId}`,
      name: presetName.get(presetId) ?? localize("Deleted preset"),
      itemIds,
      virtual: true,
    }));
    // manual.folders changes whenever folderOf does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localize, manual.folders, presetName, scripts]);

  const display: KitFolders = {
    ...manual,
    folders: [...manual.folders, ...presetFolders],
    isCollapsed: (folder) => (folder.virtual ? local.collapsed.has(folder.id) : manual.isCollapsed(folder)),
    toggleCollapsed: (folder) => (folder.virtual ? local.toggle(folder.id) : manual.toggleCollapsed(folder)),
  };
  const members = (folder: KitFolder) =>
    folder.itemIds.map((id) => byId.get(id)).filter((script): script is RegexScriptRow => !!script);
  const presetOf = (folder: KitFolder) => (folder.virtual ? folder.id.slice(REGEX_PRESET_FOLDER.length) : null);

  /**
   * Your folders: the switch pauses the whole folder (scripts keep their own on/off and come back as they were).
   * A preset's folder has no folder of its own to pause, so its switch turns all its scripts off or on.
   */
  const extra = (folder: KitFolder) => {
    const list = members(folder);
    const on = list.filter((script) => script.enabled === "true").length;
    const count = on === list.length ? String(list.length) : `${on}/${list.length} ${localize("on")}`;
    if (!folder.virtual) {
      const running = !folder.paused;
      return {
        icon: undefined,
        note: running ? count : translate("regex.library.paused"),
        trail: (
          <Toggle
            on={running}
            label={translate(running ? "ui.overhaul.text.turnOffName" : "ui.overhaul.text.turnOnName", {
              name: folder.name,
            })}
            onChange={(next) => updateFolder.mutate({ id: folder.id, paused: !next })}
          />
        ),
      };
    }
    return {
      // A preset's folder wears the Presets icon, so it reads as that preset's scripts, not one of yours.
      icon: <FileText size={14} className="ov-vw__gicon" aria-hidden="true" />,
      note: count,
      trail: list.length ? (
        <Toggle
          on={on > 0}
          label={translate(on > 0 ? "ui.overhaul.text.turnOffName" : "ui.overhaul.text.turnOnName", {
            name: folder.name,
          })}
          onChange={(next) => setEnabledMany.mutate({ ids: list.map((script) => script.id), enabled: next })}
        />
      ) : undefined,
    };
  };

  const menu = (folder: KitFolder): KitAction[] => {
    const list = members(folder);
    const presetId = presetOf(folder);
    const importInto = (target: RegexImportTarget): KitAction => ({
      key: "import",
      label: target.presetId ? "Update from file" : "Import into folder",
      icon: <Download size={14} aria-hidden="true" />,
      onSelect: () => {
        targetRef.current = target;
        fileRef.current?.click();
      },
    });
    const exportAction: KitAction = {
      key: "export",
      label: "Export",
      icon: <Upload size={14} aria-hidden="true" />,
      disabled: list.length === 0,
      onSelect: () => exportRegexScripts(list),
    };
    if (!presetId)
      return [importInto({ folderId: folder.id, members: list }), exportAction, ...folderActions(manual, folder)];
    if (!presetName.has(presetId)) return [exportAction];
    return [
      {
        key: "open",
        label: "Open preset",
        icon: <ExternalLink size={14} aria-hidden="true" />,
        onSelect: () => openPresetDetail(presetId),
      },
      importInto({ presetId, members: list }),
      exportAction,
    ];
  };

  const title = (folder: KitFolder) => {
    const presetId = presetOf(folder);
    if (!presetId) return folder.name;
    return `${folder.name}: ${localize(
      presetName.has(presetId)
        ? "scripts that come with this preset"
        : "this preset was deleted, so these scripts no longer run",
    )}`;
  };

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept=".json,application/json"
      multiple
      className="hidden"
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        const target = targetRef.current;
        targetRef.current = null;
        if (!target) return;
        void (async () => {
          for (const file of files) await folderImport(file, target);
        })();
      }}
    />
  );

  return { manual, display, members, extra, menu, title, fileInput };
}

/** Folder ids the app makes for a preset's scripts. */
const REGEX_PRESET_FOLDER = "preset:";

function exportRegexScripts(scripts: RegexScriptRow[]) {
  void downloadJsonFile(
    {
      kind: "marinara.regex-scripts",
      version: 1,
      exportedAt: new Date().toISOString(),
      regexScripts: scripts.map((script) => serializeRegexScript(script)),
    },
    scripts.length === 1 ? `${scripts[0]!.name || "regex"}.json` : "marinara-regexes.json",
  );
}

export function RegexLanding() {
  const localize = useLocalizedUiText();
  const { data } = useRegexScripts();
  const updateRegex = useUpdateRegexScript();
  const reorderRegex = useReorderRegexScripts();
  const menu = useKitMenu();
  const openRegexDetail = useUIStore((s) => s.openRegexDetail);
  const [search, setSearch] = useState("");
  const [chip, setChip] = useState("all");
  const [sort, setSort] = useState<"order" | SortKey>("order");

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = ((data ?? []) as RegexScriptRow[]).filter((script) => {
      const enabled = script.enabled === "true";
      if (chip === "on" && !enabled) return false;
      if (chip === "off" && enabled) return false;
      if (
        chip === "scoped" &&
        !parseList(script.targetCharacterIds).length &&
        !parseList(script.targetPromptPresetIds).length
      )
        return false;
      if (!needle) return true;
      return script.name.toLowerCase().includes(needle) || script.findRegex.toLowerCase().includes(needle);
    });
    if (sort === "order") return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return sortRows(list, sort);
  }, [chip, data, search, sort]);

  const handleImport = useRegexImport();
  const [importOpen, setImportOpen] = useState(false);
  const mobile = useOverhaulMobile();
  const scopeLabel = (script: RegexScriptRow) => {
    const characters = parseList(script.targetCharacterIds).length;
    const presets = parseList(script.targetPromptPresetIds).length;
    if (!characters && !presets) return localize("Everywhere");
    return [
      characters ? `${characters} ${localize(characters === 1 ? "character" : "characters")}` : null,
      presets ? `${presets} ${localize(presets === 1 ? "preset" : "presets")}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  };
  const selection = useKitSelection(rows.map((row) => row.id));
  const allScripts = useMemo(
    () => [...((data ?? []) as RegexScriptRow[])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [data],
  );
  const regexFolders = useRegexFolders(allScripts);
  const regexActions = useRegexKitActions(allScripts, selection, regexFolders.manual);
  const kit: ListKit<RegexScriptRow> = {
    selection,
    menu,
    folders: regexFolders.display,
    folderMenu: regexFolders.menu,
    folderExtra: regexFolders.extra,
    filtering: !!search.trim() || chip !== "all",
    // Run order is the scripts' own order: dragging a row changes it, like the classic panel.
    drag:
      sort === "order"
        ? {
            kind: "regex",
            reorder: (ids, target, edge) => {
              const next = insertLibraryItems(
                allScripts.map((script) => script.id),
                ids,
                target,
                edge,
              );
              reorderRegex.mutate(next);
            },
          }
        : undefined,
    rowTitle: (script) => script.name,
    rowActions: regexActions.rowActions,
    bulkActions: regexActions.bulkActions,
  };

  return (
    <ListPage
      title={localize("Regex scripts")}
      headExtra={
        <>
          <InlineModalContext.Provider value>
            <ImportRegexModal open={importOpen} onClose={() => setImportOpen(false)} onImport={handleImport} />
          </InlineModalContext.Provider>
          {regexFolders.fileInput}
        </>
      }
      actions={[importHeadAction(localize("Import"), () => setImportOpen(true))]}
      primary={newHeadPrimary(localize("New script"), localize("New"), () => openRegexDetail("__new__"))}
      searchPlaceholder={localize("Search scripts or patterns")}
      search={search}
      onSearch={setSearch}
      chips={[
        { id: "all", label: "All" },
        { id: "on", label: "On" },
        { id: "off", label: "Off" },
        { id: "scoped", label: "Scoped" },
      ]}
      chip={chip}
      onChip={setChip}
      toolsEnd={
        <SortSelect value={sort} onChange={setSort} options={[{ id: "order", label: "Run order" }, ...SORTS]} />
      }
      kit={kit}
      rows={rows}
      onOpen={(script) => openRegexDetail(script.id)}
      leading={(script) => {
        const enabled = script.enabled === "true";
        const held = enabled && !!script.pausedByFolder;
        return (
          <Toggle
            on={enabled}
            held={held}
            title={held ? translate("regex.library.pausedByFolder") : undefined}
            label={localize(enabled ? "Disable regex" : "Enable regex")}
            onChange={(next) => updateRegex.mutate({ id: script.id, enabled: next })}
          />
        );
      }}
      columns={[
        {
          key: "name",
          label: "Script",
          className: "ov-table__name",
          // A phone shows only this column, so the scope rides along: a global and a character's copy of the same
          // script otherwise read the same.
          render: (script) =>
            mobile ? (
              <span className="ov-table__title">
                <span>
                  {script.name}
                  <small className="ov-table__scope">{scopeLabel(script)}</small>{" "}
                  <RegexTookTooLongLabel findRegex={script.findRegex} flags={script.flags} />
                </span>
              </span>
            ) : (
              <>
                {script.name} <RegexTookTooLongLabel findRegex={script.findRegex} flags={script.flags} />
              </>
            ),
        },
        {
          key: "find",
          label: "Find",
          className: "ov-table__mono ov-table__desc",
          render: (script) => `/${script.findRegex}/${script.flags ?? ""}`,
        },
        {
          key: "applies",
          label: "Applies to",
          render: (script) =>
            parseList(script.placement)
              .map((place) => localize(REGEX_PLACEMENT_LABEL[place] ?? place))
              .join(" · ") || "—",
        },
        {
          key: "scope",
          label: "Scope",
          render: scopeLabel,
        },
        { key: "order", label: "Order", className: "ov-table__num", render: (script) => script.order ?? 0 },
      ]}
      empty={localize("No regex scripts yet.")}
    />
  );
}

// ── Connections ──

export type ConnectionKind = "text" | "image" | "video" | "audio" | "decision";

export function connectionKind(provider: string): ConnectionKind {
  if (provider === "image_generation") return "image";
  if (provider === "video_generation") return "video";
  if (provider === "audio") return "audio";
  if (provider === "decision") return "decision";
  return "text";
}

export const KIND_LABEL: Record<ConnectionKind, string> = {
  text: "Text",
  image: "Image",
  video: "Video",
  audio: "Audio",
  decision: "Decision",
};

export function flag(value: unknown) {
  return value === true || value === "true" || value === "1" || value === 1;
}

export { ConnectionsLanding } from "./ConnectionsLanding";

// ── Agents ──

export const PHASE_LABEL: Record<string, string> = {
  pre_generation: "Before reply",
  parallel: "With reply",
  post_processing: "After reply",
};

export interface OvAgentRow {
  /** What openAgentDetail takes: the type for an installed agent, the config id for a custom one. */
  id: string;
  name: string;
  description: string;
  phase: string;
  connectionId: string | null;
  imagePath: string | null;
  updatedAt?: string;
  /** App-like agents (Noodle…) open their own screen instead of running in chats. */
  app?: boolean;
  /** One the user made, not from a downloaded package. */
  own?: boolean;
}

/**
 * Installed agents (from capability packages) plus custom agents, the same
 * list the classic Agents panel shows. Agent configs alone only hold agents
 * the user has edited or created, so installed packages never appeared.
 */
export function useOvAgentRows() {
  const { data: configs, isLoading: configsLoading } = useAgentConfigs();
  const { data: registry, isLoading: registryLoading } = useCapabilityAgentRegistry();
  const rows = useMemo<OvAgentRow[]>(() => {
    const configRows = (configs ?? []) as AgentConfigRow[];
    const available = registry
      ? BUILT_IN_AGENTS.filter((agent) => registry.some((entry) => entry.id === agent.id))
      : [...BUILT_IN_AGENTS];
    const builtInIds = new Set(available.map((agent) => agent.id));
    const visibleConfigs = configRows.filter((config) => !isAgentConfigDeleted(config.settings));
    const deleted = new Set(
      configRows
        .filter((config) => builtInIds.has(config.type) && isAgentConfigDeleted(config.settings))
        .map((config) => config.type),
    );
    const configByType = new Map(visibleConfigs.map((config) => [config.type, config]));
    const builtIns = available
      .filter((agent) => !deleted.has(agent.id))
      .map((agent) => {
        const config = configByType.get(agent.id);
        return {
          id: agent.id,
          name: config?.name || agent.name,
          description: config?.description || agent.description,
          phase: config?.phase || agent.phase,
          connectionId: config?.connectionId ?? null,
          imagePath: config?.imagePath ?? null,
          updatedAt: config?.updatedAt,
          app: agent.execution === "feature",
        };
      });
    const custom = visibleConfigs
      .filter((config) => !builtInIds.has(config.type) && !isRetiredBuiltInAgentId(config.type))
      .map((config) => ({
        id: config.id,
        name: config.name,
        description: config.description,
        phase: config.phase,
        connectionId: config.connectionId,
        imagePath: config.imagePath,
        updatedAt: config.updatedAt,
      }));
    return [...builtIns, ...custom.map((row) => ({ ...row, own: true }))];
  }, [configs, registry]);
  return { rows, ready: !configsLoading && !registryLoading };
}
