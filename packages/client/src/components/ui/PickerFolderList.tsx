// PickerFolderList: the body of a preset / lorebook picker window. A search box over rows
// grouped by library folders, built from the same PickerParts as CharacterPickerList. The
// window around it (PickerWindow) and the data (useLibraryFolders) belong to the caller.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { includesTextForMatch } from "@marinara-engine/shared";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { cn } from "../../lib/utils";
import { groupSelectOptions } from "../../lib/select-options";
import { folderTree } from "../../lib/folder-tree";
import type { LibraryFolder } from "../../hooks/use-library-folders";
import {
  FolderToggle,
  PickerDivider,
  PickerFolder,
  pickerFolderContents,
  pickerFoldersToOpen,
  PickerSearch,
  PickerSelectedPills,
  PickRow,
  scrollPickedRow,
  UNGROUPED_FOLDER_MIN,
  usePickerKeyboard,
  type PickerSelectedPill,
} from "./PickerParts";

export type PickerFolderItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Second line under the label. */
  subtitle?: string | null;
  /** Greys the row out, with this as its second line. */
  disabledReason?: string;
  /** Extra text the search matches besides the label (such as a description). */
  searchText?: string;
  /** A small mark after the label (such as "OFF"). */
  badge?: ReactNode;
  /** Consecutive rows with the same group sit under a header (flat lists only, such as a Select's). */
  group?: string;
};

// "portugues" finds "Português": both sides drop combining marks before matching.
const foldAccents = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "");

const matches = (item: PickerFolderItem, query: string) =>
  includesTextForMatch(
    foldAccents(item.searchText ? item.label + " " + item.searchText : item.label),
    foldAccents(query),
  );

export type PickerFolderListProps = {
  /** Already in display order. */
  items: readonly PickerFolderItem[];
  folders: readonly LibraryFolder[];
  selectedIds: readonly string[];
  /** Multi-pick lists with a NOT / exclude state pass excluded ids here. */
  excludedIds?: readonly string[];
  multiple?: boolean;
  /** Single pick: picks the row. Multiple: toggles or cycles it. */
  onToggle: (id: string) => void;
  /** Multiple only: "Add all (N)" on a folder header, with the ids in that folder and its subfolders not yet selected. */
  onPickGroup?: (ids: string[]) => void;
  /** Placeholder and aria-label of the search box. */
  searchLabel: string;
  /** Shown when there are no items at all. */
  emptyLabel: string;
  /** Shown when the search matches nothing. */
  noMatchesLabel: string;
  /** Rows above the folders, never grouped (such as "None" for presets). */
  leadingItems?: readonly PickerFolderItem[];
  /** The search box (default on). Off, the list itself takes focus and the arrow keys. */
  searchable?: boolean;
  /** Names the list when it has no search box (the field's label). */
  listLabel?: string;
  /** Optional control bar rendered below the search box and above the list (e.g. All/Any toggle). */
  headerSlot?: ReactNode;
  /** Dynamic header builder receiving the currently matching visible item IDs (e.g. filtered Select all). */
  renderHeader?: (visibleIds: string[]) => ReactNode;
  /** Show a selected-pills strip above the list (matches CharacterPickerList). */
  showSelectedPills?: boolean;
  /** Custom pills strip (used when callers need custom tones/clear button, such as TagFilterPicker). */
  selectedPills?: readonly PickerSelectedPill[];
  /** Optional trailing control inside the selected-pills strip (e.g. Clear). */
  selectedPillsTrailing?: ReactNode;
  /** Optional trailing sibling action rendered next to each row (e.g. delete tag). */
  renderRowAction?: (item: PickerFolderItem) => ReactNode;
  /** What the search box starts with. */
  initialSearch?: string;
  /** A last row made from the typed text, for a list that also takes values it does not hold; null for none. */
  typedItem?: (query: string) => PickerFolderItem | null;
};

type Group = { id: string; name: string };

const UNGROUPED_ID = "__ungrouped__";
const VIRTUAL_MIN = 60;

// The panels' folder order, at every level.
const sortByOrder = (siblings: LibraryFolder[]) =>
  siblings.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

export function PickerFolderList({
  items,
  folders,
  selectedIds,
  excludedIds,
  multiple = false,
  onToggle,
  onPickGroup,
  searchLabel,
  emptyLabel,
  noMatchesLabel,
  leadingItems,
  searchable = true,
  listLabel,
  headerSlot,
  renderHeader,
  showSelectedPills = false,
  selectedPills,
  selectedPillsTrailing,
  renderRowAction,
  initialSearch = "",
  typedItem,
}: PickerFolderListProps) {
  const { t } = useEngineTranslation();
  const [search, setSearch] = useState(initialSearch);
  const query = search.trim();
  const [touchedExpanded, setTouchedExpanded] = useState<Set<string> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const excludedSet = useMemo(() => new Set(excludedIds ?? []), [excludedIds]);
  // Without a search box the list holds focus and the keyboard ring.
  const onSearchKey = usePickerKeyboard({ listRef, searchRef: searchable ? searchRef : listRef, listId, query });

  // Open on the current choice: a long list scrolls the picked row into view.
  useEffect(() => {
    scrollPickedRow(listRef.current);
  }, []);

  const visibleLeading = useMemo(
    () => (query ? (leadingItems ?? []).filter((item) => matches(item, query)) : (leadingItems ?? [])),
    [leadingItems, query],
  );
  const visibleItems = useMemo(() => (query ? items.filter((item) => matches(item, query)) : items), [items, query]);

  // The folder tree (#10402), each level by sort order, with the items each folder and its subfolders hold. A folder
  // shows while anything in it or its subfolders is listed. Items in no folder sit loose under the folders, like the
  // panels show them; only a long tail of them collapses into "Ungrouped".
  const tree = useMemo(() => folderTree(folders, sortByOrder), [folders]);
  const { contents, hasFolders, ungrouped, loose } = useMemo(() => {
    const contents = pickerFolderContents(tree, (folder) => {
      const members = new Set(folder.itemIds);
      return items.filter((item) => members.has(item.id));
    });
    const grouped = new Set([...contents.values()].flatMap(({ own }) => own.map((item) => item.id)));
    const hasFolders = grouped.size > 0;
    if (!hasFolders) return { contents, hasFolders, ungrouped: null, loose: [] };
    const rest = items.filter((item) => !grouped.has(item.id));
    if (rest.length < UNGROUPED_FOLDER_MIN) return { contents, hasFolders, ungrouped: null, loose: rest };
    contents.set(UNGROUPED_ID, { own: rest, all: rest });
    const ungrouped: Group = { id: UNGROUPED_ID, name: t("ui.chat.personapicker.ungrouped") };
    return { contents, hasFolders, ungrouped, loose: [] };
  }, [items, tree, t]);

  // Folders start collapsed, except that a single pick opens the folder holding the current choice
  // (and the folders it sits inside), so the window shows what is picked. That start follows the
  // folder data until the user opens or closes a folder, since folders may load late.
  const picked = !multiple && selectedIds[0] ? selectedIds[0] : null;
  const initialExpanded = useMemo(() => {
    if (!picked) return new Set<string>();
    const open = pickerFoldersToOpen(tree, contents, picked);
    if (open.length === 0 && contents.get(UNGROUPED_ID)?.own.some((item) => item.id === picked))
      open.push(UNGROUPED_ID);
    return new Set(open);
  }, [picked, tree, contents]);
  const expanded = touchedExpanded ?? initialExpanded;

  const toggleFolder = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setTouchedExpanded(next);
  };

  const itemRow = (item: PickerFolderItem, indented: boolean) => {
    const isIncluded = selectedSet.has(item.id);
    const isExcluded = excludedSet.has(item.id);
    return (
      <PickRow
        key={item.id}
        picked={isIncluded}
        pickState={excludedIds ? (isExcluded ? "exclude" : isIncluded ? "include" : "off") : undefined}
        multiple={multiple}
        onClick={() => onToggle(item.id)}
        art={item.icon}
        title={item.label}
        subtitle={item.subtitle}
        disabledReason={item.disabledReason}
        badge={item.badge}
        action={renderRowAction?.(item)}
        indented={indented}
        option={!searchable}
      />
    );
  };

  // Flat rows, with a header over each run that has a group. Grouped after the search, so a header
  // shows only while one of its rows matches. Large ungrouped flat lists virtualize so 400+ tags stay instant.
  const flatRows = (rows: readonly PickerFolderItem[]) => {
    const runs = groupSelectOptions(rows);
    if (runs.length === 1 && runs[0]!.group === undefined && rows.length >= VIRTUAL_MIN) {
      const pickedIndex = picked ? rows.findIndex((item) => item.id === picked) : -1;
      return (
        <PanelVirtualList
          asList={false}
          listKey={`picker-folder:${listId}`}
          count={rows.length}
          getItemKey={(index) => rows[index]!.id}
          renderRow={(index) => itemRow(rows[index]!, false)}
          estimateSize={36}
          scrollToIndex={pickedIndex >= 0 ? pickedIndex : undefined}
        />
      );
    }
    return runs.map((run, index) =>
      run.group === undefined ? (
        run.options.map((item) => itemRow(item, false))
      ) : (
        <div key={`${index}:${run.group}`} role="group" aria-label={run.group}>
          <div
            aria-hidden="true"
            className="px-2 pb-0.5 pt-2 text-[0.625rem] font-semibold uppercase tracking-wide text-foreground/45"
          >
            {run.group}
          </div>
          {run.options.map((item) => itemRow(item, false))}
        </div>
      ),
    );
  };

  // A folder: its subfolders above its own rows; the count and "Add all" cover them too. Closed, it hides them all.
  const groupBlock = (group: Group, nested = false): ReactNode => {
    const content = contents.get(group.id);
    if (!content?.all.length) return null;
    const open = expanded.has(group.id);
    const addable =
      multiple && onPickGroup && group.id !== UNGROUPED_ID
        ? content.all.filter((item) => !selectedSet.has(item.id) && !item.disabledReason).map((item) => item.id)
        : [];
    return (
      <PickerFolder
        key={group.id}
        header={
          <FolderToggle
            open={open}
            onClick={() => toggleFolder(group.id)}
            label={group.name}
            count={content.all.length}
          />
        }
        addable={addable}
        onAdd={onPickGroup}
        open={open}
        nested={nested}
      >
        {tree.childrenOf(group.id).map((child) => groupBlock(child, true))}
        {content.own.map((item) => itemRow(item, true))}
      </PickerFolder>
    );
  };

  const typedRow = query ? typedItem?.(query) : null;
  const nothingMatches = query !== "" && !typedRow && visibleLeading.length === 0 && visibleItems.length === 0;
  const empty = !typedRow && items.length === 0 && (leadingItems?.length ?? 0) === 0;
  const derivedPills = useMemo((): readonly PickerSelectedPill[] => {
    if (selectedPills) return selectedPills;
    if (!showSelectedPills || !multiple) return [];
    const byId = new Map(items.map((item) => [item.id, item]));
    return selectedIds
      .map((id) => byId.get(id))
      .filter((item): item is PickerFolderItem => Boolean(item))
      .map((item) => ({
        id: item.id,
        label: item.label,
        removeLabel: t("ui.characterselect.remove", { name: item.label }),
        onRemove: () => onToggle(item.id),
      }));
  }, [selectedPills, showSelectedPills, multiple, items, selectedIds, t, onToggle]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {searchable && (
        <PickerSearch
          inputRef={searchRef}
          listId={listId}
          label={searchLabel}
          value={search}
          onChange={setSearch}
          onKeyDown={onSearchKey}
        />
      )}

      {headerSlot}
      {renderHeader?.(visibleItems.map((item) => item.id))}
      <PickerSelectedPills pills={derivedPills} trailing={selectedPillsTrailing} />

      <div
        ref={listRef}
        id={listId}
        data-picker-list
        // Without search the list itself is the focused listbox (Select passes no folders, so its rows are all options).
        role={searchable ? undefined : "listbox"}
        aria-label={searchable ? undefined : listLabel}
        tabIndex={searchable ? undefined : 0}
        data-picker-keys={searchable ? undefined : ""}
        // Only keys aimed at the list itself: a row reached with Tab handles its own Enter.
        onKeyDown={searchable ? undefined : (event) => event.target === event.currentTarget && onSearchKey(event)}
        // eslint-disable-next-line marinara/focus-visible-ring -- the listbox rings its active row (usePickerKeyboard)
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none",
          (searchable || headerSlot || renderHeader || derivedPills.length > 0) && "mt-2 border-t border-foreground/10",
        )}
      >
        {empty ? (
          <div className="px-5 py-8 text-center text-xs text-foreground/55">{emptyLabel}</div>
        ) : nothingMatches ? (
          <div className="flex flex-col items-center gap-2 px-5 py-8 text-center text-xs text-foreground/55">
            {noMatchesLabel}
            <button
              type="button"
              onClick={() => setSearch("")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-foreground/20 px-3 text-xs text-foreground hover:bg-foreground/[0.06]"
            >
              <X size="0.875rem" />
              {t("ui.characterselect.clearSearch")}
            </button>
          </div>
        ) : query !== "" || !hasFolders ? (
          <>
            {visibleLeading.map((item) => itemRow(item, false))}
            {flatRows(visibleItems)}
            {typedRow && itemRow(typedRow, false)}
          </>
        ) : (
          <>
            {visibleLeading.length > 0 && (
              <>
                {visibleLeading.map((item) => itemRow(item, false))}
                <PickerDivider />
              </>
            )}
            {tree.roots.map((folder) => groupBlock(folder))}
            {ungrouped && groupBlock(ungrouped)}
            {loose.map((item) => itemRow(item, false))}
          </>
        )}
      </div>
    </div>
  );
}
