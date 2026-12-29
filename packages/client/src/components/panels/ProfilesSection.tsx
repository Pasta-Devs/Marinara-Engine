// Presets panel → Profiles tab. Game chats have no profiles.
import { LibrarySectionHeader } from "../ui/LibrarySectionHeader";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { LibraryRowActions } from "../ui/LibraryRowActions";
import { useContextMenu } from "../../hooks/use-context-menu";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, Download, FolderInput, SlidersHorizontal, Star, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { ChatMode, ChatPreset } from "@marinara-engine/shared";
import { AgentModeFilter, type AgentModeFilterValue } from "../agents/AgentModeFilter";
import { buildFolderCollapseActions, LibraryToolbar } from "../ui/LibraryToolbar";
import { SelectionActionBar } from "../ui/SelectionActionBar";
import { BuiltInPresetBadge } from "./BuiltInPresetBadge";
import {
  PausableLibraryFolder,
  ROW_ICON_ACTION,
  useLibraryMoveMenu,
  type EditingLibraryFolder,
} from "./PausableLibraryFolder";
import { api } from "../../lib/api-client";
import { promptMoveToFolder, promptNewFolderName, showConfirmDialog } from "../../lib/app-dialogs";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "../modals/ImportFileModal";
import { ImportExportModal } from "../modals/ImportExportModal";
import { folderTree } from "../../lib/folder-tree";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { isProfileMode, newProfileDetailId, PROFILE_MODES, type ProfileMode } from "../presets/profile-detail-id";
import {
  useChatPresets,
  useDeleteChatPreset,
  useDuplicateChatPreset,
  useImportChatPreset,
  useSetActiveChatPreset,
} from "../../hooks/use-chat-presets";
import {
  useCreateLibraryFolder,
  useDeleteLibraryFolder,
  useLibraryFolders,
  useMoveLibraryItem,
  useUpdateLibraryFolder,
  type LibraryFolder,
} from "../../hooks/use-library-folders";
import { Button, IconButton } from "../ui/Button";

interface ProfilesSectionProps {
  tabActive: boolean;
  selectionMode: boolean;
  setSelectionMode: (enabled: boolean) => void;
  /** The active chat's mode, used for a new profile while the filter shows All. */
  activeChatMode: ChatMode | null;
}

export function ProfilesSection({ tabActive, selectionMode, setSelectionMode, activeChatMode }: ProfilesSectionProps) {
  const { t: localizeUi } = useTranslation();
  const openProfileDetail = useUIStore((s) => s.openProfileDetail);
  const { data: allProfiles, isLoading } = useChatPresets();
  const deleteProfile = useDeleteChatPreset();
  const duplicateProfile = useDuplicateChatPreset();
  const importProfile = useImportChatPreset();
  const setActiveProfile = useSetActiveChatPreset();
  const { data: folders = [], isLoading: foldersLoading, isError: foldersError } = useLibraryFolders("profiles");
  const createFolder = useCreateLibraryFolder("profiles");
  const updateFolder = useUpdateLibraryFolder("profiles");
  const deleteFolder = useDeleteLibraryFolder("profiles");
  const moveProfiles = useMoveLibraryItem("profiles");
  const [editingFolder, setEditingFolder] = useState<EditingLibraryFolder>(null);
  const rowMenu = useContextMenu<ChatPreset>();
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState<AgentModeFilterValue>("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const selectionSessionRef = useRef(0);
  const [selectionModeSeen, setSelectionModeSeen] = useState(selectionMode);
  if (selectionModeSeen !== selectionMode) {
    setSelectionModeSeen(selectionMode);
    selectionSessionRef.current += 1;
    if (!selectionMode) setSelectedIds(new Set());
  }

  const profiles = useMemo(
    () =>
      ((allProfiles ?? []) as ChatPreset[])
        .filter((profile) => isProfileMode(profile.mode))
        // Each mode's built-in Default first, then A–Z.
        .sort(
          (left, right) =>
            PROFILE_MODES.indexOf(left.mode as ProfileMode) - PROFILE_MODES.indexOf(right.mode as ProfileMode) ||
            Number(right.isDefault) - Number(left.isDefault) ||
            left.name.localeCompare(right.name),
        ),
    [allProfiles],
  );
  const query = search.trim().toLowerCase();
  const visible = profiles.filter(
    (profile) =>
      (modeFilter === "all" || profile.mode === modeFilter) && (!query || profile.name.toLowerCase().includes(query)),
  );
  const folderByProfileId = new Map(folders.flatMap((folder) => folder.itemIds.map((id) => [id, folder.id] as const)));
  const rowsByFolder = new Map<string | null, ChatPreset[]>();
  for (const profile of visible) {
    const folderId = folderByProfileId.get(profile.id) ?? null;
    const rows = rowsByFolder.get(folderId);
    if (rows) rows.push(profile);
    else rowsByFolder.set(folderId, [profile]);
  }
  const rootProfiles = rowsByFolder.get(null) ?? [];
  const builtInProfiles = rootProfiles.filter((profile) => profile.isDefault);
  const otherRootProfiles = rootProfiles.filter((profile) => !profile.isDefault);
  // Nested folders (#10402): a folder shows when it or a subfolder would show on its own.
  const tree = folderTree(folders);
  const folderById = new Map(folders.map((folder) => [folder.id, folder]));
  const showsOwn = (folder: LibraryFolder) =>
    folder.id === editingFolder?.id ||
    rowsByFolder.has(folder.id) ||
    (!query && (modeFilter === "all" || folder.itemIds.length === 0));
  const isFolderVisible = (folder: LibraryFolder) =>
    [...tree.subtreeOf(folder.id)].some((id) => {
      const inside = folderById.get(id);
      return inside ? showsOwn(inside) : false;
    });
  const visibleFolders = tree.roots.filter(isFolderVisible);
  const reportFolderError = () => toast.error(localizeUi("ui.panels.profilessection.folderSaveFailed"));
  const { openMoveMenu, moveMenu } = useLibraryMoveMenu(folders, moveProfiles, reportFolderError);
  // The built-in Default profiles can't be deleted, so they are never selectable.
  const selectable = visible.filter((profile) => !profile.isDefault);
  const selected = profiles.filter((profile) => selectedIds.has(profile.id) && !profile.isDefault);

  const newProfileMode: ProfileMode =
    modeFilter !== "all" && isProfileMode(modeFilter)
      ? modeFilter
      : isProfileMode(activeChatMode)
        ? activeChatMode
        : "roleplay";

  const modeLabel = (mode: ChatMode) => localizeUi(`chat.settingsProfile.builder.mode.${mode}`);

  const toggleSelected = (id: string) => {
    if (busy) return;
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exportProfiles = async (rows: ChatPreset[]) => {
    // One file per profile: the server's export strips this install's local destinations.
    // A failed one doesn't stop the rest; a cancelled save-as returns a status and isn't counted.
    let failed = 0;
    for (const profile of rows) {
      try {
        await api.download(`/chat-presets/${profile.id}/export`, `${profile.name}.marinara-settings-profile.json`);
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) toast.error(localizeUi("ui.panels.profilessection.exportFailed", { count: failed }));
  };

  const handleImportFiles = async (files: File[]): Promise<ImportFileResult[]> => {
    const nextResults: ImportFileResult[] = [];
    const expandedFiles: File[] = [];
    for (const file of files) {
      if (isZipFile(file)) {
        try {
          const unpacked = await readFilesFromZip(file, [".json"]);
          if (unpacked.length === 0) {
            nextResults.push({
              filename: file.name,
              success: false,
              message: localizeUi("ui.modals.import.zipNoMatchingFiles"),
            });
          } else {
            expandedFiles.push(...unpacked);
          }
        } catch (error) {
          nextResults.push({
            filename: file.name,
            success: false,
            message: formatZipReadError(error, localizeUi),
          });
        }
      } else {
        expandedFiles.push(file);
      }
    }

    for (const file of expandedFiles) {
      try {
        const created = await importProfile.mutateAsync(JSON.parse(await file.text()));
        nextResults.push({
          filename: file.name,
          success: true,
          message: created?.name
            ? localizeUi("ui.panels.profilessection.imported", { name: created.name })
            : localizeUi("ui.modals.importlorebook.imported"),
        });
      } catch (error) {
        nextResults.push({
          filename: file.name,
          success: false,
          message: error instanceof Error ? error.message : localizeUi("chat.settingsProfile.import.invalidFile"),
        });
      }
    }
    return nextResults;
  };

  const handleCreateFolder = async () => {
    const name = await promptNewFolderName(localizeUi);
    if (!name) return;
    createFolder.mutate(
      { name },
      {
        onSuccess: () => {
          if (search.trim()) setSearch("");
        },
        onError: reportFolderError,
      },
    );
  };

  const handleMoveSelected = async () => {
    const ids = selected.map((profile) => profile.id);
    if (ids.length === 0 || busy) return;

    const session = selectionSessionRef.current;
    setBusy(true);
    try {
      const targetFolderId = await promptMoveToFolder({
        folders,
        message: localizeUi("ui.folders.chooseFolderForItems", { count: ids.length }),
      });
      if (targetFolderId === undefined || selectionSessionRef.current !== session) return;

      try {
        await moveProfiles.mutateAsync({ itemIds: ids, folderId: targetFolderId });
        if (selectionSessionRef.current === session) {
          setSelectedIds(new Set());
          setSelectionMode(false);
        }
      } catch {
        reportFolderError();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (profile: ChatPreset) => {
    if (profile.isDefault) return;
    const ok = await showConfirmDialog({
      title: localizeUi("chat.settingsProfile.action.delete"),
      message: localizeUi("dialog.delete.namedPermanent", { name: profile.name }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (ok) deleteProfile.mutate(profile.id);
  };

  const handleDeleteSelected = async () => {
    if (selected.length === 0 || busy) return;
    const ok = await showConfirmDialog({
      title: localizeUi("ui.panels.profilessection.deleteSelectedTitle"),
      message: localizeUi("ui.panels.profilessection.deleteSelectedMessage", { count: selected.length }),
      confirmLabel: localizeUi("lorebook.editor.batch.delete"),
      tone: "destructive",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const results = await Promise.allSettled(selected.map((profile) => deleteProfile.mutateAsync(profile.id)));
      const failedIds = new Set(
        selected.filter((_, index) => results[index]?.status === "rejected").map((profile) => profile.id),
      );
      // Keep the ones that failed selected, so a retry is one click.
      setSelectedIds(failedIds);
      if (failedIds.size > 0)
        toast.error(localizeUi("ui.panels.profilessection.deleteFailed", { count: failedIds.size }));
    } finally {
      setBusy(false);
    }
  };

  const rowMenuItems = (profile: ChatPreset): ContextMenuItem[] => [
    {
      label: localizeUi(
        profile.isActive ? "chat.settingsProfile.default.current" : "chat.settingsProfile.default.markForMode",
      ),
      icon: <Star size="0.75rem" />,
      disabled: profile.isActive,
      onSelect: () => setActiveProfile.mutate(profile.id),
    },
    ...(folders.length > 0
      ? [
          {
            label: localizeUi("ui.panels.backgroundpicker.moveToFolder"),
            icon: <FolderInput size="0.75rem" />,
            dividerBefore: true,
            onSelect: () => {
              const row = document.querySelector<HTMLButtonElement>(
                `[data-settings-profile-row="${profile.id}"] button`,
              );
              if (row) openMoveMenu(row, [profile.id]);
            },
          },
        ]
      : []),
    ...(profile.isDefault
      ? []
      : [
          {
            label: localizeUi("ui.panels.profilessection.duplicate"),
            icon: <Copy size="0.75rem" />,
            onSelect: () =>
              duplicateProfile.mutate({
                id: profile.id,
                name: localizeUi("ui.panels.profilessection.copyName", { name: profile.name }).slice(0, 120),
              }),
          },
          {
            label: localizeUi("chat.settingsProfile.action.export"),
            icon: <Download size="0.75rem" />,
            onSelect: () => void exportProfiles([profile]),
          },
          {
            label: localizeUi("chat.settingsProfile.action.delete"),
            icon: <Trash2 size="0.75rem" />,
            destructive: true,
            dividerBefore: true,
            onSelect: () => void handleDelete(profile),
          },
        ]),
  ];

  const renderRow = (profile: ChatPreset) => {
    const isBulkSelected = selectedIds.has(profile.id);
    const canSelect = !profile.isDefault;
    const open = () => {
      if (selectionMode) {
        if (canSelect) toggleSelected(profile.id);
      } else if (!profile.isDefault) openProfileDetail(profile.id);
    };
    return (
      <div
        key={profile.id}
        data-settings-profile-row={profile.id}
        onContextMenu={(event) => {
          if (!selectionMode) rowMenu.open(event, profile);
        }}
        className={cn(
          "mp-surface group relative flex items-center gap-3 p-2.5 transition-all max-md:flex-wrap max-md:gap-y-1 [@media(pointer:coarse)]:flex-wrap [@media(pointer:coarse)]:gap-y-1",
          selectionMode && isBulkSelected && "bg-[var(--mp-selected)]! ring-1 ring-[var(--mp-accent)]",
        )}
      >
        <button
          type="button"
          onClick={open}
          disabled={selectionMode ? !canSelect : profile.isDefault}
          aria-pressed={selectionMode && canSelect ? isBulkSelected : undefined}
          title={profile.isDefault ? localizeUi("ui.panels.profilessection.builtInHint") : undefined}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-[var(--mp-radius-control)] text-left disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:basis-40 [@media(pointer:coarse)]:basis-40"
        >
          {selectionMode && (
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                !canSelect && "opacity-30",
                isBulkSelected
                  ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)]"
                  : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
              )}
            >
              {isBulkSelected && <Check size="0.75rem" />}
            </span>
          )}
          <span className="mari-panel-gradient-surface mari-panel-gradient--presets relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--mp-radius-control)] shadow-sm">
            <SlidersHorizontal size="1rem" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-[0.8125rem] font-semibold leading-5" title={profile.name}>
                {profile.name}
              </span>
              {profile.isDefault && <BuiltInPresetBadge />}
            </span>
            <span className="flex min-w-0 items-center gap-2 text-[0.6875rem] leading-4 text-[var(--muted-foreground)]">
              <span className="shrink-0">{modeLabel(profile.mode)}</span>
              {profile.isActive && (
                <span className="flex min-w-0 items-center gap-0.5 truncate">
                  <Star size="0.5625rem" className="shrink-0 fill-yellow-500 text-yellow-500" aria-hidden />
                  {localizeUi("ui.panels.profilessection.newChatsDefault")}
                </span>
              )}
            </span>
          </span>
        </button>

        {!selectionMode && (
          <LibraryRowActions>
            {folders.length > 0 && (
              <IconButton
                onClick={(event) => openMoveMenu(event.currentTarget, [profile.id])}
                disabled={moveProfiles.isPending}
                size="small"
                className={ROW_ICON_ACTION}
                label={localizeUi("ui.panels.backgroundpicker.moveToFolder")}
              >
                <FolderInput size="0.75rem" />
              </IconButton>
            )}
            <IconButton
              onClick={() => {
                if (!profile.isActive) setActiveProfile.mutate(profile.id);
              }}
              disabled={setActiveProfile.isPending}
              aria-pressed={profile.isActive}
              size="small"
              selected={profile.isActive}
              className={ROW_ICON_ACTION}
              label={localizeUi(
                profile.isActive ? "chat.settingsProfile.default.current" : "chat.settingsProfile.default.markForMode",
              )}
            >
              <Star size="0.75rem" className={profile.isActive ? "fill-yellow-500" : ""} />
            </IconButton>
            {!profile.isDefault && (
              <>
                <IconButton
                  onClick={() =>
                    duplicateProfile.mutate({
                      id: profile.id,
                      name: localizeUi("ui.panels.profilessection.copyName", { name: profile.name }).slice(0, 120),
                    })
                  }
                  disabled={duplicateProfile.isPending}
                  size="small"
                  className={ROW_ICON_ACTION}
                  label={localizeUi("ui.panels.profilessection.duplicate")}
                >
                  <Copy size="0.75rem" />
                </IconButton>
                <IconButton
                  onClick={() => void exportProfiles([profile])}
                  size="small"
                  className={ROW_ICON_ACTION}
                  label={localizeUi("chat.settingsProfile.action.export")}
                >
                  <Download size="0.75rem" />
                </IconButton>
                <IconButton
                  data-row-delete=""
                  onClick={() => void handleDelete(profile)}
                  size="small"
                  className={ROW_ICON_ACTION}
                  label={localizeUi("chat.settingsProfile.action.delete")}
                >
                  <Trash2 size="0.75rem" />
                </IconButton>
              </>
            )}
          </LibraryRowActions>
        )}
      </div>
    );
  };

  const renderFolder = (folder: LibraryFolder): ReactNode => {
    const rows = rowsByFolder.get(folder.id) ?? [];
    // Its count covers its subfolders too.
    const subtree = [...tree.subtreeOf(folder.id)];
    const shown = subtree.reduce((total, id) => total + (rowsByFolder.get(id)?.length ?? 0), 0);
    const total = new Set(subtree.flatMap((id) => folderById.get(id)?.itemIds ?? [])).size;
    const subfolders = tree.childrenOf(folder.id).filter(isFolderVisible).map(renderFolder);
    return (
      <PausableLibraryFolder
        key={folder.id}
        folder={folder}
        folders={folders}
        tree={tree}
        subfolders={subfolders}
        dataAttribute="data-profile-folder"
        itemCount={folder.itemIds.length}
        itemCountLabel={
          shown === total
            ? localizeUi("ui.panels.profilessection.folderCount", { count: shown })
            : localizeUi("ui.panels.profilessection.folderFilteredCount", { count: shown, total })
        }
        deleteConfirmMessage={localizeUi("ui.panels.profilessection.deleteFolderConfirm", {
          name: folder.name,
        })}
        editingFolder={editingFolder}
        setEditingFolder={setEditingFolder}
        createFolder={createFolder}
        updateFolder={updateFolder}
        deleteFolder={deleteFolder}
        onError={reportFolderError}
        busy={busy}
        selectionMode={selectionMode}
        searching={Boolean(query)}
      >
        {rows.length > 0 ? (
          rows.map(renderRow)
        ) : subfolders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">
            {localizeUi("ui.panels.profilessection.emptyFolder")}
          </p>
        ) : null}
      </PausableLibraryFolder>
    );
  };

  return (
    <>
      <LibraryToolbar
        tabActive={tabActive}
        tone="presets"
        create={{
          label: localizeUi("ui.panels.profilessection.createProfile"),
          title: localizeUi("ui.panels.profilessection.createProfile"),
          onClick: () => openProfileDetail(newProfileDetailId(newProfileMode)),
        }}
        importAction={{
          label: localizeUi("ui.modals.importExport.profilesTitle"),
          title: localizeUi("ui.modals.importExport.profilesTitle"),
          unified: true,
          onClick: () => setImportExportOpen(true),
        }}
        select={{
          active: selectionMode,
          label: localizeUi(
            selectionMode ? "ui.panels.profilessection.exitSelection" : "ui.panels.profilessection.selectProfiles",
          ),
          title: localizeUi(
            selectionMode ? "ui.panels.profilessection.exitSelection" : "ui.panels.profilessection.selectProfiles",
          ),
          // Only entering select mode needs a deletable profile; leaving it must always work.
          disabled: busy || (!selectionMode && profiles.every((profile) => profile.isDefault)),
          onToggle: () => {
            setSelectionMode(!selectionMode);
            if (selectionMode) setSelectedIds(new Set());
          },
        }}
        search={{ value: search, placeholder: localizeUi("search.panels.profiles"), onChange: setSearch }}
        moreActions={{
          items: [
            {
              label: localizeUi("ui.panels.profilessection.exportAllProfiles"),
              icon: <Upload size="0.75rem" />,
              disabled: busy || profiles.every((profile) => profile.isDefault),
              onSelect: () => {
                const exportable = profiles.filter((profile) => !profile.isDefault);
                if (exportable.length === 0) return;
                setBusy(true);
                void exportProfiles(exportable).finally(() => setBusy(false));
              },
            },
            ...buildFolderCollapseActions(localizeUi, {
              hasFolders: folders.length > 0,
              allCollapsed: folders.every((folder) => folder.collapsed),
              allExpanded: folders.every((folder) => !folder.collapsed),
              forcedOpen: Boolean(query),
              onFoldAll: () => {
                for (const folder of folders) {
                  if (!folder.collapsed) {
                    updateFolder.mutate({ id: folder.id, collapsed: true }, { onError: reportFolderError });
                  }
                }
              },
              onOpenAll: () => {
                for (const folder of folders) {
                  if (folder.collapsed) {
                    updateFolder.mutate({ id: folder.id, collapsed: false }, { onError: reportFolderError });
                  }
                }
              },
            }),
          ],
        }}
        folder={{
          label: localizeUi("ui.panels.backgroundpicker.newFolder"),
          disabled: foldersLoading || foldersError || createFolder.isPending,
          onCreate: () => void handleCreateFolder(),
        }}
      >
        <AgentModeFilter value={modeFilter} onChange={setModeFilter} modes={PROFILE_MODES} />
      </LibraryToolbar>

      <div className="flex flex-col gap-2">
        <div className="px-1 text-[0.6875rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.panels.profilessection.hint")}
        </div>
        <LibrarySectionHeader
          title={localizeUi("ui.library.section.profiles")}
          onNewFolder={() => void handleCreateFolder()}
        />
        {foldersError && (
          <p className="mari-chrome-text-muted px-1 text-xs" role="status">
            {localizeUi("ui.panels.profilessection.folderLoadFailed")}
          </p>
        )}
        {isLoading || foldersLoading ? (
          <div className="flex flex-col gap-2 py-2">
            {[1, 2].map((i) => (
              <div key={i} className="shimmer h-16 rounded-[var(--mp-radius-surface)]" />
            ))}
          </div>
        ) : visible.length === 0 && visibleFolders.length === 0 ? (
          <p className="mari-chrome-text-muted px-3 py-2 text-[0.6875rem]">{localizeUi("search.panels.noMatches")}</p>
        ) : (
          <div data-settings-profile-list className="flex flex-col gap-2">
            {builtInProfiles.map(renderRow)}
            {builtInProfiles.length > 0 && (otherRootProfiles.length > 0 || visibleFolders.length > 0) && (
              <hr className="my-1 border-[var(--border)]" />
            )}
            {visibleFolders.map(renderFolder)}
            {otherRootProfiles.map(renderRow)}
          </div>
        )}
        {rowMenu.menu && (
          <ContextMenu
            x={rowMenu.menu.x}
            y={rowMenu.menu.y}
            targetDocument={rowMenu.menu.targetDocument}
            title={rowMenu.menu.data.name}
            onClose={rowMenu.close}
            items={rowMenuItems(rowMenu.menu.data)}
          />
        )}
        {moveMenu}
        <ImportExportModal
          open={importExportOpen}
          onClose={() => setImportExportOpen(false)}
          title={localizeUi("ui.modals.importExport.profilesTitle")}
          importDescription={localizeUi("ui.modals.importExport.profilesImportDescription")}
          exportDescription={localizeUi("ui.modals.importExport.profilesExportDescription")}
          items={profiles
            .filter((profile) => !profile.isDefault)
            .map((profile) => ({
              id: profile.id,
              name: profile.name,
              subtitle: localizeUi(`navigation.chatSidebar.tabs.${profile.mode}`),
            }))}
          folders={folders}
          onImport={() => setImportOpen(true)}
          onExport={(ids) => {
            const idSet = new Set(ids);
            const chosen = profiles.filter((profile) => !profile.isDefault && idSet.has(profile.id));
            if (chosen.length === 0) return;
            setBusy(true);
            void exportProfiles(chosen).finally(() => setBusy(false));
          }}
          exporting={busy}
        />
        <ImportFileModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          title={localizeUi("chat.settingsProfile.action.import")}
          prompt={localizeUi("ui.modals.import.dropProfileFiles")}
          accept=".json,.zip,application/json,application/zip"
          badges={[
            { label: localizeUi("ui.modals.importcharactermodal.json") },
            { label: localizeUi("ui.modals.import.zip") },
          ]}
          onImportFiles={handleImportFiles}
        />
        {selectionMode && (
          <SelectionActionBar
            placement="panel"
            selectedCount={selected.length}
            allSelected={selectable.length > 0 && selectable.every((profile) => selectedIds.has(profile.id))}
            onToggleSelectAll={() => {
              if (selectable.length > 0 && selectable.every((profile) => selectedIds.has(profile.id))) {
                setSelectedIds(new Set());
              } else {
                setSelectedIds(new Set(selectable.map((profile) => profile.id)));
              }
            }}
            extraAction={
              <Button
                onClick={() => void handleMoveSelected()}
                disabled={selected.length === 0 || folders.length === 0 || busy}
                className="flex-1 px-3 py-2 text-xs"
                title={localizeUi("lorebook.editor.batch.move")}
              >
                <FolderInput size="0.75rem" />
                {localizeUi("lorebook.editor.batch.move")}
              </Button>
            }
            onExport={() => {
              setBusy(true);
              void exportProfiles(selected).finally(() => setBusy(false));
            }}
            onDelete={() => void handleDeleteSelected()}
            onDone={() => {
              setSelectedIds(new Set());
              setSelectionMode(false);
            }}
            exporting={busy}
            busy={busy}
            deleteDisabled={busy}
          />
        )}
      </div>
    </>
  );
}
