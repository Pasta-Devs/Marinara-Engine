// ──────────────────────────────────────────────
// PickerFolderList: the body of a preset / lorebook picker window. A search box over rows
// grouped by library folders, built from the same PickerParts as CharacterPickerList. The
// window around it (PickerWindow) and the data (useLibraryFolders) belong to the caller.
// ──────────────────────────────────────────────
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { includesTextForMatch } from "@marinara-engine/shared";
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
  PickRow,
  scrollPickedRow,
  UNGROUPED_FOLDER_MIN,
  usePickerKeyboard,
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
  multiple?: boolean;
  /** Single pick: picks the row. Multiple: toggles it. */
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
};

type Group = { id: string; name: string };

const UNGROUPED_ID = "__ungrouped__";

// The panels' folder order, at every level.
const sortByOrder = (siblings: LibraryFolder[]) =>
  siblings.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

export function PickerFolderList({
  items,
  folders,
  selectedIds,
  multiple = false,
  onToggle,
  onPickGroup,
  searchLabel,
  emptyLabel,
  noMatchesLabel,
  leadingItems,
  searchable = true,
  listLabel,
}: PickerFolderListProps) {
  const { t } = useEngineTranslation();
  const [search, setSearch] = useState("");
  const query = search.trim();
  const [touchedExpanded, setTouchedExpanded] = useState<Set<string> | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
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

  // A single pick from a plain list (Select, no folders) is a listbox of options, with or without its search box, so
  // the current choice is "selected", not only "current" (QC p7-18).
  const listbox = !searchable || (!multiple && !hasFolders);
  const itemRow = (item: PickerFolderItem, indented: boolean) => (
    <PickRow
      key={item.id}
      picked={selectedSet.has(item.id)}
      multiple={multiple}
      onClick={() => onToggle(item.id)}
      art={item.icon}
      title={item.label}
      subtitle={item.subtitle}
      disabledReason={item.disabledReason}
      badge={item.badge}
      indented={indented}
      option={listbox}
    />
  );

  // Flat rows, with a header over each run that has a group. Grouped after the search, so a header
  // shows only while one of its rows matches.
  const flatRows = (rows: readonly PickerFolderItem[]) =>
    groupSelectOptions(rows).map((run, index) =>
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

  const nothingMatches = query !== "" && visibleLeading.length === 0 && visibleItems.length === 0;
  const empty = items.length === 0 && (leadingItems?.length ?? 0) === 0;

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
          combobox={listbox}
        />
      )}

      <div
        ref={listRef}
        id={listId}
        data-picker-list
        // Without search the list itself is the focused listbox (Select passes no folders, so its rows are all options).
        role={listbox ? "listbox" : undefined}
        aria-label={listbox ? listLabel : undefined}
        tabIndex={searchable ? undefined : 0}
        data-picker-keys={searchable ? undefined : ""}
        // Only keys aimed at the list itself: a row reached with Tab handles its own Enter.
        onKeyDown={searchable ? undefined : (event) => event.target === event.currentTarget && onSearchKey(event)}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none",
          searchable && "mt-2 border-t border-foreground/10",
        )}
      >
        {empty ? (
          <div className="px-5 py-8 text-center text-xs text-foreground/55">{emptyLabel}</div>
        ) : nothingMatches ? (
          <div className="px-5 py-8 text-center text-xs text-foreground/55">{noMatchesLabel}</div>
        ) : query !== "" || !hasFolders ? (
          <>
            {visibleLeading.map((item) => itemRow(item, false))}
            {flatRows(visibleItems)}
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
