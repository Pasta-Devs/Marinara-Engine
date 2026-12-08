// ──────────────────────────────────────────────
// Panel: library folder with optional pause controls
// ──────────────────────────────────────────────
import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, Folder, FolderInput, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { confirmNonEmptyFolderDelete, promptFolderParent, promptNewSubfolderName } from "../../lib/app-dialogs";
import { folderMoveOptions, MAX_FOLDER_DEPTH, nestFolders, type FolderTree } from "../../lib/folder-tree";
import { handleFolderRenameInputKeyDown } from "../../hooks/use-folder-rename-gesture";
import type {
  LibraryFolder,
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
} from "../../hooks/use-library-folders";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { SmoothFolderContent } from "../ui/SmoothFolderContent";
import { SettingsSwitch } from "./settings/SettingControls";

export type EditingLibraryFolder = { id: string; name: string } | null;

/** The "Move to folder" menu shared by the per-row button and the bulk action bar. */
export function useLibraryMoveMenu(
  folders: LibraryFolder[],
  moveItems: ReturnType<typeof useMoveLibraryItem>,
  onError: () => void,
) {
  const { t: localizeUi } = useTranslation();
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[] } | null>(null);
  const folderByItemId = new Map(folders.flatMap((folder) => folder.itemIds.map((id) => [id, folder.id] as const)));
  const openMoveMenu = (button: HTMLButtonElement, itemIds: string[]) => {
    const rect = button.getBoundingClientRect();
    const source = itemIds.length === 1 ? (folderByItemId.get(itemIds[0]!) ?? null) : undefined;
    setMenu({
      x: rect.left,
      y: rect.bottom,
      // Nested folders (#10402): tree order, each named by its path.
      items: [{ id: null, name: localizeUi("lorebook.editor.bulk.noFolder") }, ...folderMoveOptions(folders)].map(
        (folder) => ({
          label: folder.name,
          checked: source === folder.id,
          onSelect: () => moveItems.mutate({ itemIds, folderId: folder.id }, { onError }),
        }),
      ),
    });
  };
  const moveMenu = menu ? <ContextMenu {...menu} autoFocus onClose={() => setMenu(null)} /> : null;
  return { openMoveMenu, moveMenu };
}

/**
 * One library folder with collapse, rename, nest and delete controls; its subfolders render inside it (#10402).
 * Regex and tool folders also show a pause switch. A folder inside a paused one is paused with it (the server pauses
 * its items), so it shows as paused and its own switch waits for the folder above.
 */
export function PausableLibraryFolder({
  folder,
  folders,
  tree,
  subfolders,
  parentPaused = false,
  dataAttribute,
  itemCount,
  itemCountLabel,
  switchLabel,
  switchHint,
  deleteConfirmMessage,
  editingFolder,
  setEditingFolder,
  createFolder,
  updateFolder,
  deleteFolder,
  onError,
  busy,
  selectionMode,
  searching,
  children,
}: {
  folder: LibraryFolder;
  /** Every folder of the scope: Move folder's choices and the parent's name. */
  folders: LibraryFolder[];
  tree: FolderTree<LibraryFolder>;
  /** The rendered subfolders, shown above `children`. */
  subfolders?: ReactNode[];
  /** A folder above this one is paused. */
  parentPaused?: boolean;
  /** The `data-*` attribute that carries the folder id, e.g. `data-regex-folder`. */
  dataAttribute: string;
  /** The items directly in it: Delete asks first when it holds any or has subfolders. */
  itemCount: number;
  itemCountLabel: string;
  switchLabel?: string;
  switchHint?: string;
  deleteConfirmMessage: string;
  editingFolder: EditingLibraryFolder;
  setEditingFolder: Dispatch<SetStateAction<EditingLibraryFolder>>;
  createFolder: ReturnType<typeof useCreateLibraryFolder>;
  updateFolder: ReturnType<typeof useUpdateLibraryFolder>;
  deleteFolder: ReturnType<typeof useDeleteLibraryFolder>;
  onError: () => void;
  busy: boolean;
  selectionMode: boolean;
  searching: boolean;
  children: ReactNode;
}) {
  const { t: localizeUi } = useTranslation();
  const editing = editingFolder?.id === folder.id;
  const paused = Boolean(folder.paused) || parentPaused;
  const parentId = tree.parentOf(folder.id);
  const parent = parentId ? folders.find((candidate) => candidate.id === parentId) : undefined;
  const subfolderCount = tree.childrenOf(folder.id).length;
  // Saves, then opens `openId` and every folder above it so what went inside shows. One write at a time on
  // updateFolder; a failure says what went wrong.
  const saveThenOpen = async (save: () => Promise<unknown>, openId: string | null) => {
    try {
      await save();
      for (let at = openId; at; at = tree.parentOf(at)) {
        if (folders.find((candidate) => candidate.id === at)?.collapsed)
          await updateFolder.mutateAsync({ id: at, collapsed: false });
      }
    } catch (error) {
      toast.error(
        localizeUi("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }),
      );
    }
  };
  const createSubfolder = async () => {
    const name = await promptNewSubfolderName(folder.name);
    if (name) await saveThenOpen(() => createFolder.mutateAsync({ name, parentId: folder.id }), folder.id);
  };
  const moveFolder = async () => {
    const nextParentId = await promptFolderParent({ folders, folderId: folder.id, folderName: folder.name });
    if (nextParentId === undefined) return;
    nestFolders(folders, [folder.id], nextParentId, (id, to) => {
      void saveThenOpen(() => updateFolder.mutateAsync({ id, parentId: to }), to);
    });
  };
  const deleteMessage = parent
    ? localizeUi("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
    : subfolderCount > 0
      ? localizeUi("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
      : deleteConfirmMessage;
  return (
    <div className="rounded-lg border border-[var(--border)]" {...{ [dataAttribute]: folder.id }}>
      <div className="flex items-center gap-1.5 px-2 py-1">
        {editing ? (
          <input
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            aria-label={localizeUi("ui.panels.backgroundpicker.renameFolder")}
            maxLength={200}
            value={editingFolder.name}
            onChange={(event) => setEditingFolder({ id: folder.id, name: event.target.value })}
            onBlur={() => {
              const name = editingFolder.name.trim();
              setEditingFolder(null);
              if (name && name !== folder.name) updateFolder.mutate({ id: folder.id, name }, { onError });
            }}
            onKeyDown={(event) => handleFolderRenameInputKeyDown(event, () => setEditingFolder(null))}
            className="mari-chrome-field min-w-0 flex-1 px-2 py-1 text-xs"
          />
        ) : (
          <button
            type="button"
            aria-expanded={searching || !folder.collapsed}
            aria-label={folder.name}
            onClick={() => updateFolder.mutate({ id: folder.id, collapsed: !folder.collapsed }, { onError })}
            className="flex min-h-9 min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold"
          >
            {folder.collapsed && !searching ? (
              <ChevronRight size="0.75rem" className="shrink-0" />
            ) : (
              <ChevronDown size="0.75rem" className="shrink-0" />
            )}
            <Folder size="0.875rem" className="mari-chrome-accent-icon shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate" title={folder.name}>
                {folder.name}
              </span>
              <span className="flex flex-wrap gap-x-1.5 text-[0.625rem] font-normal text-[var(--muted-foreground)]">
                <span>{itemCountLabel}</span>
                {paused && <span>{localizeUi("regex.library.paused")}</span>}
              </span>
            </span>
          </button>
        )}
        {switchLabel && (
          <SettingsSwitch
            ariaLabel={switchLabel}
            title={switchHint}
            checked={!paused}
            disabled={busy || updateFolder.isPending || parentPaused}
            onChange={(checked) => updateFolder.mutate({ id: folder.id, paused: !checked }, { onError })}
            className="min-h-9 p-0 hover:bg-transparent"
          />
        )}
        {!selectionMode && (
          <>
            <button
              type="button"
              onClick={() => setEditingFolder({ id: folder.id, name: folder.name })}
              aria-label={localizeUi("ui.panels.backgroundpicker.renameFolder")}
              title={localizeUi("ui.panels.backgroundpicker.renameFolder")}
              className="mari-chrome-control mari-chrome-control--small min-h-8 shrink-0 p-1.5"
            >
              <Pencil size="0.75rem" />
            </button>
            {tree.depthOf(folder.id) < MAX_FOLDER_DEPTH - 1 && (
              <button
                type="button"
                onClick={() => void createSubfolder()}
                aria-label={localizeUi("ui.folders.newSubfolder")}
                title={localizeUi("ui.folders.newSubfolder")}
                className="mari-chrome-control mari-chrome-control--small min-h-8 shrink-0 p-1.5"
              >
                <FolderPlus size="0.75rem" />
              </button>
            )}
            <button
              type="button"
              onClick={() => void moveFolder()}
              aria-label={localizeUi("ui.folders.moveFolder")}
              title={localizeUi("ui.folders.moveFolder")}
              className="mari-chrome-control mari-chrome-control--small min-h-8 shrink-0 p-1.5"
            >
              <FolderInput size="0.75rem" />
            </button>
            <button
              type="button"
              onClick={async () => {
                if (
                  !(await confirmNonEmptyFolderDelete(itemCount + subfolderCount, {
                    title: localizeUi("ui.panels.backgroundpicker.deleteFolder"),
                    message: deleteMessage,
                    confirmLabel: localizeUi("lorebook.editor.batch.delete"),
                    tone: "destructive",
                  }))
                )
                  return;
                deleteFolder.mutate(folder.id, { onError });
              }}
              aria-label={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
              title={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
              className="mari-chrome-control mari-chrome-control--small min-h-8 shrink-0 p-1.5"
            >
              <Trash2 size="0.75rem" />
            </button>
          </>
        )}
      </div>
      {/* A search opens matching folders for the view only; the saved collapse state is untouched. */}
      <SmoothFolderContent open={searching || !folder.collapsed} innerClassName="px-1 pb-1">
        {subfolders && subfolders.length > 0 && <div className="flex flex-col gap-0.5 pb-0.5">{subfolders}</div>}
        {children}
      </SmoothFolderContent>
    </div>
  );
}
