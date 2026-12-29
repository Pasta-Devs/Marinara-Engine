import { useState, useMemo, useCallback, useRef, useEffect, type ReactNode } from "react";
import { useBackSteps } from "../../hooks/use-back-steps";
import { createPortal } from "react-dom";
import { Check, Folder, Upload, Pencil, Info, FileText, Move, Copy, Minus, RotateCcw, Trash2, X } from "lucide-react";
import {
  useGameAssetTree,
  useCreateGameAssetFolder,
  useDeleteGameAssetFolder,
  useRenameGameAsset,
  useMoveGameAsset,
  useCopyGameAsset,
  useDeleteGameAsset,
  useOpenGameAssetsFolder,
  useRescanGameAssets,
  useUploadGameAsset,
  useUpdateFolderDescription,
  useSaveGameAssetFile,
  useMoveGameAssetsBulk,
  useCopyGameAssetsBulk,
  useDeleteGameAssetsBulk,
  type TreeNode,
} from "../../hooks/use-game-assets";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { shouldYieldNativeContextMenu } from "../../hooks/use-context-menu";
import { Modal } from "../ui/Modal";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { cn } from "../../lib/utils";
import { toast } from "sonner";

import { FolderTree } from "./FolderTree";
import { Toolbar } from "./Toolbar";
import { AssetGrid } from "./AssetGrid";
import { ImagePreviewModal } from "./ImagePreviewModal";
import { AudioPlayerModal } from "./AudioPlayerModal";
import { ImageInfoPopover } from "./ImageInfoPopover";
import { FileEditorModal } from "./FileEditorModal";
import { GameAssetFileEditorPane, GameAssetsPageHead } from "./GameAssetsPageParts";
import { ActionDropdown } from "./ActionDropdown";
import { DEFAULT_DESCRIPTIONS } from "./constants";
import { isImage, isAudio, isEditableText, countItems } from "./utils";
import { resolveGameAssetFileUrl } from "../../lib/game-asset-urls";
import { saveExportUrl } from "../../lib/file-download";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { useDismiss } from "../../hooks/use-dismiss";
import { gameArtFamily } from "@marinara-engine/shared";
import { useChat, useUpdateChatMetadata } from "../../hooks/use-chats";
import { parseChatMetadata } from "../../lib/chat-display";
import {
  excludeGameAssetFolder,
  getGameAssetFolderSelectionStatus,
  includeGameAssetFolder,
  parseGameAssetExcludedFolders,
  serializeGameAssetSelection,
  type GameAssetSelectionStatus,
} from "../../lib/game-asset-selection";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Checkbox } from "../ui/Checkbox";
import { pickFiles } from "../../lib/pick-files";

const PROTECTED_PATHS = new Set(["", "music", "sfx", "ambient", "sprites", "backgrounds"]);

// The dialogs' titles, except Delete's, which names a file or a folder. The bulk titles count the selected files.
const MODAL_TITLE_KEYS = {
  "create-folder": "ui.gameAssets.gameassetsbrowserview.createFolderTitle",
  "new-text-file": "ui.gameAssets.gameassetsbrowserview.newTextFileTitle",
  "new-markdown-file": "ui.gameAssets.gameassetsbrowserview.newMarkdownFileTitle",
  rename: "ui.gameAssets.gameassetsbrowserview.renameTitle",
  move: "ui.gameAssets.gameassetsbrowserview.moveToFolderTitle",
  "bulk-move": "ui.gameAssets.gameassetsbrowserview.moveFilesTitle",
  "bulk-copy": "ui.gameAssets.gameassetsbrowserview.copyFilesTitle",
  "bulk-delete": "ui.gameAssets.gameassetsbrowserview.deleteFilesTitle",
} as const;

const MODAL_ACTION_KEYS = {
  "create-folder": "ui.gameAssets.gameassetsbrowserview.createFolderTitle",
  "new-text-file": "ui.gameAssets.gameassetsbrowserview.createFile",
  "new-markdown-file": "ui.gameAssets.gameassetsbrowserview.createFile",
  rename: "ui.gameAssets.gameassetsbrowserview.renameTitle",
  move: "lorebook.editor.batch.move",
  "bulk-move": "lorebook.editor.batch.move",
  "bulk-copy": "lorebook.editor.batch.copy",
  delete: "lorebook.editor.batch.delete",
  "bulk-delete": "lorebook.editor.batch.delete",
} as const;

function AssetSelectionIcon({ status }: { status: GameAssetSelectionStatus }) {
  if (status === "included") return <Check size="0.75rem" />;
  if (status === "partial") return <Minus size="0.75rem" />;
  return null;
}

function sameFolderSelection(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((folder, index) => folder === b[index]);
}

function AssetMenuPortal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

/** Browser for previewing and managing game assets. */
export function GameAssetsBrowserView({
  embedded = false,
  onClose,
  selectFoldersByDefault = false,
  variant,
}: {
  embedded?: boolean;
  onClose?: () => void;
  selectFoldersByDefault?: boolean;
  /** "page": Library > Assets > Game assets in the new layout: its own header, no Toolbar or close, and a
   *  text file opens as an editor in the right pane instead of a window. `embedded` stays as it is. */
  variant?: "page";
} = {}) {
  const page = variant === "page";
  const fileCloseRef = useRef<((proceed: () => void) => void) | null>(null);
  const { t: localizeUi } = useUiTranslation();
  const { data: tree, isLoading } = useGameAssetTree();
  const createFolder = useCreateGameAssetFolder();
  const deleteFolder = useDeleteGameAssetFolder();
  const renameAsset = useRenameGameAsset();
  const moveAsset = useMoveGameAsset();
  const copyAsset = useCopyGameAsset();
  const deleteAsset = useDeleteGameAsset();
  const openFolder = useOpenGameAssetsFolder();
  const rescan = useRescanGameAssets();
  const upload = useUploadGameAsset();
  const moveBulk = useMoveGameAssetsBulk();
  const copyBulk = useCopyGameAssetsBulk();
  const deleteBulk = useDeleteGameAssetsBulk();
  const updateChatMetadata = useUpdateChatMetadata();

  const [selectedPath, setSelectedPath] = useState("");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [expanded, setExpanded] = useState<Set<string>>(new Set(Object.keys(DEFAULT_DESCRIPTIONS)));
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; node: TreeNode } | null>(null);
  const [actionMenu, setActionMenu] = useState<{ node: TreeNode; x: number; y: number } | null>(null);
  const [previewImage, setPreviewImage] = useState<TreeNode | null>(null);
  const [previewAudio, setPreviewAudio] = useState<TreeNode | null>(null);
  const [editingFile, setEditingFile] = useState<{ node: TreeNode; mode: "edit" | "preview" } | null>(null);
  // The Library page: Back (mouse, browser, swipe) first closes an open file (asking about unsaved edits), then goes
  // up one folder at a time, back to Game assets.
  useBackSteps(page ? (selectedPath ? selectedPath.split("/").length : 0) + (editingFile ? 1 : 0) : 0, () => {
    if (editingFile) {
      const close = () => setEditingFile(null);
      if (fileCloseRef.current) fileCloseRef.current(close);
      else close();
      return;
    }
    setSelectedPath((path) => path.split("/").slice(0, -1).join("/"));
  });
  const [imageInfoNode, setImageInfoNode] = useState<TreeNode | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [listColumns, setListColumns] = useState({ size: true, modified: false });
  const [assetSelectionMode, setAssetSelectionMode] = useState(selectFoldersByDefault);
  const [optimisticAssetExcludedFolders, setOptimisticAssetExcludedFolders] = useState<string[] | null>(null);
  const [folderSelectionMenu, setFolderSelectionMenu] = useState<{
    node: TreeNode;
    x: number;
    y: number;
  } | null>(null);

  // Multi-select state (files only)
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  const [modal, setModal] = useState<
    | null
    | { type: "create-folder"; parent: string }
    | { type: "rename"; node: TreeNode }
    | { type: "move"; node: TreeNode }
    | { type: "delete"; node: TreeNode }
    | { type: "new-text-file" }
    | { type: "new-markdown-file" }
    | { type: "bulk-move" }
    | { type: "bulk-copy" }
    | { type: "bulk-delete" }
  >(null);
  const [modalValue, setModalValue] = useState("");
  const [deleteRecursive, setDeleteRecursive] = useState(false);
  const saveFile = useSaveGameAssetFile();
  const closeGameAssetsBrowser = useUIStore((s) => s.closeGameAssetsBrowser);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const { data: activeChat } = useChat(activeChatId);
  const showGameCloseButton = activeChat?.mode === "game";
  const canSelectGameAssets = activeChat?.mode === "game" && !!activeChatId;
  const activeChatMeta = useMemo(() => parseChatMetadata(activeChat?.metadata), [activeChat?.metadata]);
  const persistedGameAssetExcludedFolders = useMemo(
    () => parseGameAssetExcludedFolders(activeChatMeta.gameAssetSelection),
    [activeChatMeta.gameAssetSelection],
  );
  const gameAssetExcludedFolders = optimisticAssetExcludedFolders ?? persistedGameAssetExcludedFolders;
  // The open game's setting family: other families' folders are left out of it.
  const gameArtFamilyName = useMemo(() => gameArtFamily(activeChatMeta), [activeChatMeta]);
  const folderSelectionMenuRef = useRef<HTMLDivElement>(null);

  const persistGameAssetSelection = useCallback(
    (excludedFolders: string[]) => {
      if (!activeChatId) return;
      const metadata = serializeGameAssetSelection(excludedFolders);
      const normalizedExcludedFolders = metadata?.excludedFolders ?? [];
      setOptimisticAssetExcludedFolders(normalizedExcludedFolders);
      updateChatMetadata.mutate(
        {
          id: activeChatId,
          gameAssetSelection: metadata,
        },
        {
          onError: () => setOptimisticAssetExcludedFolders(null),
        },
      );
    },
    [activeChatId, updateChatMetadata],
  );

  const getFolderSelectionStatus = useCallback(
    (node: TreeNode) => getGameAssetFolderSelectionStatus(node.path, gameAssetExcludedFolders),
    [gameAssetExcludedFolders],
  );

  const handleOpenFolderSelection = useCallback((node: TreeNode, anchorEl: HTMLElement) => {
    const rect = anchorEl.getBoundingClientRect();
    setFolderSelectionMenu({
      node,
      x: Math.max(8, Math.min(rect.left, window.innerWidth - 288)),
      y: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 360)),
    });
  }, []);

  const handleIncludeFolder = useCallback(
    (node: TreeNode) => {
      persistGameAssetSelection(includeGameAssetFolder(node.path, gameAssetExcludedFolders));
    },
    [gameAssetExcludedFolders, persistGameAssetSelection],
  );

  const handleExcludeFolder = useCallback(
    (node: TreeNode) => {
      persistGameAssetSelection(excludeGameAssetFolder(node.path, gameAssetExcludedFolders));
    },
    [gameAssetExcludedFolders, persistGameAssetSelection],
  );

  const handleExcludeSubfolders = useCallback(
    (nodes: TreeNode[]) => {
      const nextExcludedFolders = nodes.reduce(
        (folders, node) => excludeGameAssetFolder(node.path, folders),
        gameAssetExcludedFolders,
      );
      persistGameAssetSelection(nextExcludedFolders);
    },
    [gameAssetExcludedFolders, persistGameAssetSelection],
  );

  const handleIncludeSubfolders = useCallback(
    (nodes: TreeNode[]) => {
      const nextExcludedFolders = nodes.reduce(
        (folders, node) => includeGameAssetFolder(node.path, folders),
        gameAssetExcludedFolders,
      );
      persistGameAssetSelection(nextExcludedFolders);
    },
    [gameAssetExcludedFolders, persistGameAssetSelection],
  );

  useEffect(() => {
    if (!canSelectGameAssets) {
      setAssetSelectionMode(false);
      setFolderSelectionMenu(null);
      return;
    }
    if (selectFoldersByDefault) setAssetSelectionMode(true);
  }, [canSelectGameAssets, selectFoldersByDefault]);

  useEffect(() => {
    setOptimisticAssetExcludedFolders(null);
  }, [activeChatId]);

  useEffect(() => {
    if (!optimisticAssetExcludedFolders) return;
    if (sameFolderSelection(optimisticAssetExcludedFolders, persistedGameAssetExcludedFolders)) {
      setOptimisticAssetExcludedFolders(null);
    }
  }, [optimisticAssetExcludedFolders, persistedGameAssetExcludedFolders]);

  const selectedNode = useMemo(() => {
    if (!tree) return null;
    if (selectedPath === "") return tree;
    function find(node: TreeNode): TreeNode | null {
      if (node.path === selectedPath) return node;
      if (node.children) {
        for (const child of node.children) {
          const found = find(child);
          if (found) return found;
        }
      }
      return null;
    }
    return find(tree);
  }, [tree, selectedPath]);

  const currentChildren = useMemo(() => {
    if (!selectedNode?.children) return [];
    const children = selectedNode.children;
    if (!search) return children;
    const q = search.toLowerCase();
    return children.filter((c) => c.name.toLowerCase().includes(q));
  }, [selectedNode, search]);

  // Visible file nodes (for select-all)
  const visibleFileNodes = useMemo(() => currentChildren.filter((n) => n.type === "file"), [currentChildren]);

  const breadcrumb = useMemo(() => {
    const root = localizeUi("library.sections.gameAssets");
    if (!selectedPath) return [root];
    return [root, ...selectedPath.split("/")];
  }, [selectedPath, localizeUi]);

  const toggleExpanded = useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  // Selection handlers
  const handleToggleSelect = useCallback((node: TreeNode) => {
    if (node.type !== "file") return;
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(node.path)) next.delete(node.path);
      else next.add(node.path);
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(() => {
    const all = new Set(visibleFileNodes.map((n) => n.path));
    setSelectedPaths(all);
  }, [visibleFileNodes]);

  const handleClearSelection = useCallback(() => {
    setSelectedPaths(new Set());
  }, []);

  const isBrowserVisible = useUIStore((s) => s.gameAssetsBrowserOpen) || embedded || page;

  const closeModal = useCallback(() => {
    setModal(null);
    setModalValue("");
    setDeleteRecursive(false);
  }, []);

  // Keyboard shortcuts for selection (only when browser is visible, ignore inputs)
  useEffect(() => {
    if (!isBrowserVisible) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable) {
        return;
      }
      if (e.key === "a" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handleSelectAll();
      }
      if (e.key === "Escape" && selectedPaths.size > 0) {
        e.preventDefault();
        handleClearSelection();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isBrowserVisible, handleSelectAll, handleClearSelection, selectedPaths.size]);

  // A press outside the folder menu, or Escape, closes it. A press on the folder's mark closes it and the click opens
  // it again. It stays where the mark was, so a scroll closes it too.
  useDismiss(folderSelectionMenuRef, !!folderSelectionMenu, () => setFolderSelectionMenu(null), { back: false });
  useEffect(() => {
    if (!folderSelectionMenu) return;
    const onScroll = () => setFolderSelectionMenu(null);
    const raf = requestAnimationFrame(() => window.addEventListener("scroll", onScroll, true));
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [folderSelectionMenu]);

  // Clear selection when changing folders
  useEffect(() => {
    handleClearSelection();
  }, [selectedPath, handleClearSelection]);

  const handleContextMenu = useCallback((e: React.MouseEvent, node: TreeNode) => {
    if (!useUIStore.getState().contextMenusEnabled || shouldYieldNativeContextMenu(e.nativeEvent)) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  }, []);

  const getUploadErrorMessage = useCallback(
    (err: unknown, file: File, _category: string): string => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("File too large")) return msg;
      if (msg.includes("Can't upload"))
        return localizeUi("ui.gameAssets.gameassetsbrowserview.uploadOnlyTextHere", { message: msg });
      if (msg.includes("Invalid category"))
        return localizeUi("ui.gameAssets.gameassetsbrowserview.uploadOpenCategoryFirst");
      if (msg.includes("Invalid upload"))
        return localizeUi("ui.gameAssets.gameassetsbrowserview.uploadInvalidFile", { name: file.name });
      return localizeUi("ui.gameAssets.gameassetsbrowserview.uploadFailed", {
        name: file.name,
        message: msg || localizeUi("ui.gameAssets.fileeditormodal.unknownError"),
      });
    },
    [localizeUi],
  );

  const handleUpload = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      if (selectedPath === "") {
        toast.error(localizeUi("ui.gameAssets.gameassetsbrowserview.pleaseNavigateToACategoryFolderBeforeUploading"));
        return;
      }
      const parts = selectedPath.split("/").filter(Boolean);
      const category = parts[0] ?? "sfx";
      const subcategory = parts.slice(1).join("/");

      const fileArray = Array.from(files);
      const uploads = fileArray.map(async (file) => {
        try {
          await upload.mutateAsync({ file, category, subcategory });
          return { file, ok: true as const, err: null as unknown };
        } catch (err) {
          return { file, ok: false as const, err };
        }
      });

      const results = await Promise.all(uploads);
      for (const { file, ok, err } of results) {
        if (ok) {
          toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.uploadedValue1", { value1: file.name }));
        } else {
          toast.error(getUploadErrorMessage(err, file, category));
        }
      }
    },
    [selectedPath, upload, getUploadErrorMessage, localizeUi],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
      handleUpload(e.dataTransfer.files);
    },
    [handleUpload],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleCopy = useCallback(
    async (node: TreeNode) => {
      const targetFolder = selectedPath;
      try {
        await copyAsset.mutateAsync({ path: node.path, targetFolder });
        toast.success(localizeUi("ui.panels.manualupdatecommand.copied"));
      } catch (err) {
        toast.error(
          localizeUi("ui.gameAssets.gameassetsbrowserview.copyFailedValue1", {
            value1: err instanceof Error ? err.message : localizeUi("ui.gameAssets.fileeditormodal.unknownError"),
          }),
        );
      }
    },
    [copyAsset, selectedPath, localizeUi],
  );

  const handleDownload = useCallback(async (node: TreeNode) => {
    const assetUrl = await resolveGameAssetFileUrl(node.path);
    if (!assetUrl) return;
    await saveExportUrl(assetUrl, node.name);
  }, []);

  const getActionItems = useCallback(
    (node: TreeNode): ContextMenuItem[] => {
      const items: ContextMenuItem[] = [];

      if (node.type === "folder") {
        items.push({
          label: localizeUi("ui.gameAssets.gameassetsbrowserview.createSubfolder"),
          onSelect: () => setModal({ type: "create-folder", parent: node.path }),
        });
        if (!RUNS_ON_PHONE) {
          items.push({
            label: localizeUi("ui.gameAssets.toolbar.openInSystemFolder"),
            onSelect: () => openFolder.mutate(node.path),
          });
        }
        if (node.path !== "" && !PROTECTED_PATHS.has(node.path) && !node.native) {
          items.push({
            label: localizeUi("connections.folders.delete"),
            onSelect: () => setModal({ type: "delete", node }),
            destructive: true,
          });
        }
      } else {
        if (isEditableText(node.ext)) {
          items.push({
            label: localizeUi("chat.input.picture.edit"),
            icon: <Pencil size="0.875rem" />,
            onSelect: () => setEditingFile({ node, mode: node.ext === ".md" ? "preview" : "edit" }),
          });
        }
        if (isImage(node.ext)) {
          items.push({
            label: localizeUi("serverConsole.level.info"),
            icon: <Info size="0.875rem" />,
            onSelect: () => setImageInfoNode(node),
          });
        }
        items.push(
          { label: localizeUi("connections.builtin.downloadPlain"), onSelect: () => void handleDownload(node) },
          {
            label: localizeUi("ui.gameAssets.gameassetsbrowserview.renameTitle"),
            onSelect: () => {
              setModal({ type: "rename", node });
              setModalValue(node.name);
            },
          },
          { label: localizeUi("connections.move.confirm"), onSelect: () => setModal({ type: "move", node }) },
          { label: localizeUi("settings.notifications.push.topic.copy"), onSelect: () => handleCopy(node) },
          {
            label: localizeUi("chat.advancedMemory.recollections.delete"),
            onSelect: () => setModal({ type: "delete", node }),
            destructive: true,
          },
        );
      }
      return items;
    },
    [openFolder, handleDownload, handleCopy, localizeUi],
  );

  const contextMenuItems = useMemo((): ContextMenuItem[] => {
    if (!contextMenu) return [];
    return getActionItems(contextMenu.node);
  }, [contextMenu, getActionItems]);

  const handleModalConfirm = useCallback(async () => {
    if (!modal) return;
    try {
      if (modal.type === "create-folder") {
        const newPath = modal.parent ? `${modal.parent}/${modalValue}` : modalValue;
        await createFolder.mutateAsync(newPath);
        toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.folderCreated"));
      } else if (modal.type === "new-text-file" || modal.type === "new-markdown-file") {
        const ext = modal.type === "new-text-file" ? ".txt" : ".md";
        const filename = modalValue.endsWith(ext) ? modalValue : `${modalValue}${ext}`;
        const filePath = selectedPath ? `${selectedPath}/${filename}` : filename;
        await saveFile.mutateAsync({ path: filePath, content: "" });
        toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.fileCreated"));
        const newNode: TreeNode = { name: filename, path: filePath, type: "file", ext };
        setEditingFile({ node: newNode, mode: ext === ".md" ? "preview" : "edit" });
      } else if (modal.type === "rename") {
        await renameAsset.mutateAsync({ path: modal.node.path, newName: modalValue });
        toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.renamed"));
      } else if (modal.type === "move") {
        await moveAsset.mutateAsync({ path: modal.node.path, targetFolder: modalValue });
        toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.moved"));
      } else if (modal.type === "delete") {
        if (modal.node.type === "folder") {
          await deleteFolder.mutateAsync({ path: modal.node.path, recursive: deleteRecursive });
          toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.folderDeleted"));
        } else {
          await deleteAsset.mutateAsync(modal.node.path);
          toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.fileDeleted"));
        }
      } else if (modal.type === "bulk-move") {
        const paths = Array.from(selectedPaths);
        const result = await moveBulk.mutateAsync({ paths, targetFolder: modalValue });
        const succeeded = result.succeeded.length;
        const failed = result.failed.length;
        if (succeeded > 0) {
          toast.success(
            localizeUi("ui.gameAssets.gameassetsbrowserview.movedValue1FileValue2", {
              value1: succeeded,
              value2: succeeded !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        if (failed > 0) {
          toast.error(
            localizeUi("ui.gameAssets.gameassetsbrowserview.value1FileValue2FailedToMove", {
              value1: failed,
              value2: failed !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        handleClearSelection();
      } else if (modal.type === "bulk-copy") {
        const paths = Array.from(selectedPaths);
        const result = await copyBulk.mutateAsync({ paths, targetFolder: modalValue });
        const succeeded = result.succeeded.length;
        const failed = result.failed.length;
        if (succeeded > 0) {
          toast.success(
            localizeUi("ui.gameAssets.gameassetsbrowserview.copiedValue1FileValue2", {
              value1: succeeded,
              value2: succeeded !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        if (failed > 0) {
          toast.error(
            localizeUi("ui.gameAssets.gameassetsbrowserview.value1FileValue2FailedToCopy", {
              value1: failed,
              value2: failed !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        handleClearSelection();
      } else if (modal.type === "bulk-delete") {
        const paths = Array.from(selectedPaths);
        const result = await deleteBulk.mutateAsync(paths);
        const succeeded = result.succeeded.length;
        const failed = result.failed.length;
        if (succeeded > 0) {
          toast.success(
            localizeUi("ui.gameAssets.gameassetsbrowserview.deletedValue1FileValue2", {
              value1: succeeded,
              value2: succeeded !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        if (failed > 0) {
          toast.error(
            localizeUi("ui.gameAssets.gameassetsbrowserview.value1FileValue2FailedToDelete", {
              value1: failed,
              value2: failed !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
            }),
          );
        }
        handleClearSelection();
      }
    } catch (err) {
      toast.error(
        localizeUi("ui.gameAssets.gameassetsbrowserview.actionFailedValue1", {
          value1: err instanceof Error ? err.message : localizeUi("ui.gameAssets.fileeditormodal.unknownError"),
        }),
      );
      return;
    }
    setModal(null);
    setModalValue("");
    setDeleteRecursive(false);
  }, [
    modal,
    modalValue,
    selectedPath,
    deleteRecursive,
    selectedPaths,
    createFolder,
    saveFile,
    renameAsset,
    moveAsset,
    deleteFolder,
    deleteAsset,
    moveBulk,
    copyBulk,
    deleteBulk,
    handleClearSelection,
    localizeUi,
  ]);

  const moveTargetFolders = useMemo(() => {
    if (!tree) return [];
    const folders: { path: string; name: string }[] = [];
    function collect(node: TreeNode, prefix: string) {
      if (node.type === "folder") {
        folders.push({ path: node.path, name: prefix ? `${prefix} / ${node.name}` : node.name });
        if (node.children) {
          for (const child of node.children) {
            if (child.type === "folder") collect(child, prefix ? `${prefix} / ${node.name}` : node.name);
          }
        }
      }
    }
    if (tree.children) {
      for (const child of tree.children) {
        if (child.type === "folder") collect(child, "");
      }
    }
    return folders;
  }, [tree]);

  const updateDescription = useUpdateFolderDescription();
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState("");

  const handleSelectFile = useCallback((node: TreeNode) => {
    if (isImage(node.ext)) {
      setPreviewImage(node);
    } else if (isAudio(node.ext)) {
      setPreviewAudio(node);
    } else if (isEditableText(node.ext)) {
      setEditingFile({ node, mode: node.ext === ".md" ? "preview" : "edit" });
    }
  }, []);

  const currentDescription =
    selectedNode?.description ??
    (DEFAULT_DESCRIPTIONS[selectedPath] ? localizeUi(DEFAULT_DESCRIPTIONS[selectedPath]) : "");

  const handleSaveDescription = useCallback(async () => {
    try {
      await updateDescription.mutateAsync({ path: selectedPath, description: descriptionValue });
      setEditingDescription(false);
      toast.success(localizeUi("ui.gameAssets.gameassetsbrowserview.descriptionSaved"));
    } catch (err) {
      toast.error(
        localizeUi("ui.gameAssets.gameassetsbrowserview.failedToSaveDescriptionValue1", {
          value1: err instanceof Error ? err.message : localizeUi("ui.gameAssets.fileeditormodal.unknownError"),
        }),
      );
    }
  }, [updateDescription, selectedPath, descriptionValue, localizeUi]);

  const closeAction = onClose ?? (showGameCloseButton ? closeGameAssetsBrowser : undefined);
  const modalTitle = !modal
    ? ""
    : modal.type === "delete"
      ? localizeUi(
          modal.node.type === "folder"
            ? "ui.gameAssets.gameassetsbrowserview.deleteFolderTitle"
            : "ui.gameAssets.gameassetsbrowserview.deleteFileTitle",
        )
      : localizeUi(MODAL_TITLE_KEYS[modal.type], { count: selectedPaths.size });

  return (
    <div
      className={cn(
        "flex h-full flex-col",
        page ? "ov-ga" : embedded ? "bg-transparent" : "bg-[var(--background)]",
        page && editingFile && "has-file",
      )}
      data-component={page ? "OverhaulGameAssetsPage" : undefined}
    >
      {page ? (
        <GameAssetsPageHead
          crumbs={breadcrumb}
          onCrumb={(index) => {
            const go = () => {
              setEditingFile(null);
              setSelectedPath(index === 0 ? "" : selectedPath.split("/").slice(0, index).join("/"));
            };
            // An open file with unsaved edits asks first (the pane's own close).
            if (editingFile && fileCloseRef.current) fileCloseRef.current(go);
            else go();
          }}
          search={search}
          onSearch={setSearch}
          viewMode={viewMode}
          onViewMode={setViewMode}
          onUpload={() => pickFiles({ multiple: true, onSelect: (files) => void handleUpload(files) })}
          onNew={(type) => {
            setModal(type === "create-folder" ? { type, parent: selectedPath } : { type });
            setModalValue("");
          }}
          onRescan={() => rescan.mutate()}
          rescanning={rescan.isPending}
          onOpenFolder={RUNS_ON_PHONE ? undefined : () => openFolder.mutate(selectedPath || undefined)}
          guardLeave={(go) => {
            if (editingFile && fileCloseRef.current) fileCloseRef.current(go);
            else go();
          }}
        />
      ) : (
        <Toolbar
          breadcrumb={breadcrumb}
          search={search}
          onSearch={setSearch}
          viewMode={viewMode}
          onViewMode={setViewMode}
          onUploadClick={() => pickFiles({ multiple: true, onSelect: (files) => void handleUpload(files) })}
          onNewFolder={() => {
            setModal({ type: "create-folder", parent: selectedPath });
            setModalValue("");
          }}
          onNewTextFile={() => {
            setModal({ type: "new-text-file" });
            setModalValue("");
          }}
          onNewMarkdownFile={() => {
            setModal({ type: "new-markdown-file" });
            setModalValue("");
          }}
          onRescan={() => rescan.mutate()}
          onOpenFolder={RUNS_ON_PHONE ? undefined : () => openFolder.mutate(selectedPath || undefined)}
          onBreadcrumbClick={(path) => setSelectedPath(path)}
          listColumns={listColumns}
          onToggleColumn={(col) => setListColumns((prev) => ({ ...prev, [col]: !prev[col] }))}
          onClose={closeAction}
          assetSelection={
            canSelectGameAssets
              ? {
                  active: assetSelectionMode,
                  excludedCount: gameAssetExcludedFolders.length,
                  onToggle: () => {
                    setAssetSelectionMode((active) => !active);
                    setFolderSelectionMenu(null);
                  },
                }
              : undefined
          }
        />
      )}

      {canSelectGameAssets && assetSelectionMode && (
        <div className="flex min-h-[36px] items-center gap-3 border-b border-[var(--border)]/40 bg-[var(--foreground)]/5 px-4 py-1.5">
          <span className="text-xs font-medium text-[var(--primary)]">
            {localizeUi("ui.gameAssets.gameassetsbrowserview.gameAssetSelection")}
          </span>
          <span className="text-xs text-[var(--muted-foreground)]">
            {gameAssetExcludedFolders.length === 0
              ? localizeUi("ui.gameAssets.gameassetsbrowserview.allFoldersIncluded")
              : localizeUi("ui.gameAssets.gameassetsbrowserview.value1FolderValue2Excluded", {
                  value1: gameAssetExcludedFolders.length,
                  value2: gameAssetExcludedFolders.length !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : "",
                })}
          </span>
          {gameArtFamilyName && (
            <span className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.gameAssets.gameassetsbrowserview.settingFamily", { family: gameArtFamilyName })}
            </span>
          )}
          {gameAssetExcludedFolders.length > 0 && (
            <button
              type="button"
              onClick={() => persistGameAssetSelection([])}
              className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
            >
              <RotateCcw size="0.75rem" />
              {localizeUi("ui.gameAssets.gameassetsbrowserview.resetToAll")}
            </button>
          )}
        </div>
      )}

      {/* Folder Description (hidden when selections exist) */}
      {selectedPaths.size === 0 && selectedNode?.type === "folder" && !(page && editingFile) && (
        <div className="flex min-h-[28px] items-center border-b border-[var(--border)]/40 bg-[var(--card)]/30 px-4 py-1">
          {editingDescription ? (
            <div className="flex w-full items-center gap-2">
              <input
                autoFocus
                type="text"
                value={descriptionValue}
                onChange={(e) => setDescriptionValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveDescription();
                  if (e.key === "Escape") setEditingDescription(false);
                }}
                placeholder={localizeUi("ui.gameAssets.gameassetsbrowserview.whatIsThisFolderFor")}
                className="flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs text-[var(--foreground)] outline-none focus:border-[var(--foreground)]/30/50"
                maxLength={500}
              />
              <button
                onClick={handleSaveDescription}
                className="rounded-md bg-[var(--secondary)] px-2 py-1 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)]"
              >
                {localizeUi("ui.noodle.noodlehome.save")}
              </button>
              <button
                onClick={() => setEditingDescription(false)}
                className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
              >
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
            </div>
          ) : PROTECTED_PATHS.has(selectedPath) ? (
            <div className="flex w-full items-center gap-1.5 text-left text-xs">
              <FileText size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
              <span className="text-[var(--foreground)]">{currentDescription}</span>
            </div>
          ) : (
            <button
              onClick={() => {
                setDescriptionValue(currentDescription);
                setEditingDescription(true);
              }}
              className="flex w-full items-center gap-1.5 text-left text-xs transition-colors"
            >
              <FileText size="0.75rem" className="shrink-0 text-[var(--muted-foreground)]" />
              <span className={currentDescription ? "text-[var(--foreground)]" : "text-[var(--muted-foreground)]"}>
                {currentDescription || localizeUi("ui.gameAssets.gameassetsbrowserview.addDescription")}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Bulk action bar */}
      {selectedPaths.size > 0 && (
        <div className="flex min-h-[36px] items-center gap-3 border-b border-[var(--border)]/40 bg-[var(--foreground)]/5 px-4 py-1.5">
          <span className="text-xs font-medium text-[var(--foreground)]/80">
            {selectedPaths.size} {localizeUi("ui.gameAssets.gameassetsbrowserview.file")}
            {selectedPaths.size !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : ""}{" "}
            {localizeUi("ui.agents.agenteditor.selected")}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              onClick={handleSelectAll}
              className="rounded-md px-2 py-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
            >
              {localizeUi("lorebook.editor.batch.selectAll")}
            </button>
            <div className="mx-1 h-3 w-px bg-[var(--border)]" />
            <button
              onClick={() => {
                setModal({ type: "bulk-move" });
                setModalValue("");
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
            >
              <Move size="0.75rem" />
              {localizeUi("lorebook.editor.batch.move")}
            </button>
            <button
              onClick={() => {
                setModal({ type: "bulk-copy" });
                setModalValue("");
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
            >
              <Copy size="0.75rem" />
              {localizeUi("lorebook.editor.batch.copy")}
            </button>
            <button
              onClick={() => setModal({ type: "bulk-delete" })}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10"
            >
              <Trash2 size="0.75rem" />
              {localizeUi("lorebook.editor.batch.delete")}
            </button>
            <div className="mx-1 h-3 w-px bg-[var(--border)]" />
            <button
              onClick={handleClearSelection}
              className="rounded-md p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
              title={localizeUi("ui.gameAssets.gameassetsbrowserview.clearSelection")}
            >
              <X size="0.875rem" />
            </button>
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar tree */}
        <div className="w-56 overflow-y-auto border-r border-[var(--border)]/40 bg-[var(--card)]/30 p-2 max-md:hidden">
          {isLoading ? (
            <div className="mari-chrome-text-muted p-4 text-sm">
              {localizeUi("ui.characters.characterlibraryview.loading")}
            </div>
          ) : tree ? (
            <FolderTree
              node={tree}
              depth={0}
              selectedPath={selectedPath}
              expanded={expanded}
              onToggle={toggleExpanded}
              onSelect={setSelectedPath}
              assetSelectionMode={canSelectGameAssets && assetSelectionMode}
              getFolderSelectionStatus={getFolderSelectionStatus}
              onOpenFolderSelection={handleOpenFolderSelection}
            />
          ) : null}
        </div>

        {/* Main grid */}
        <div
          className={cn(
            "relative flex flex-1 flex-col overflow-hidden transition-colors",
            dragOver && "bg-[var(--foreground)]/5",
          )}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          {page && editingFile ? (
            <GameAssetFileEditorPane
              key={editingFile.node.path}
              node={editingFile.node}
              initialMode={editingFile.mode}
              crumbs={breadcrumb}
              onClose={() => setEditingFile(null)}
              closeRef={fileCloseRef}
            />
          ) : isLoading ? (
            <div className="mari-chrome-text-muted flex flex-1 items-center justify-center text-sm">
              {localizeUi("ui.gameAssets.gameassetsbrowserview.loadingAssets")}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto pb-(--mari-bottom-clearance)">
              <AssetGrid
                nodes={currentChildren}
                viewMode={viewMode}
                selectedPaths={selectedPaths}
                onToggleSelect={handleToggleSelect}
                onContextMenu={handleContextMenu}
                onSelectFile={handleSelectFile}
                onNavigateFolder={setSelectedPath}
                onOpenActionMenu={(node, anchorEl) => {
                  const rect = anchorEl.getBoundingClientRect();
                  setActionMenu({ node, x: rect.right - 160, y: rect.bottom + 4 });
                }}
                listColumns={listColumns}
                assetSelectionMode={canSelectGameAssets && assetSelectionMode}
                getFolderSelectionStatus={getFolderSelectionStatus}
                onOpenFolderSelection={handleOpenFolderSelection}
                kitFolders={page}
              />
            </div>
          )}
          {dragOver && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="rounded-2xl border-2 border-dashed border-[var(--foreground)]/25 bg-[var(--foreground)]/5 px-8 py-6 text-center">
                <Upload size="2rem" className="mx-auto mb-2 text-[var(--foreground)]/80" />
                <p className="text-sm font-medium text-[var(--foreground)]/80">
                  {localizeUi("ui.gameAssets.gameassetsbrowserview.dropFilesToUpload")}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {canSelectGameAssets && assetSelectionMode && folderSelectionMenu && (
        <AssetMenuPortal>
          <div
            data-chat-floating-panel
            ref={folderSelectionMenuRef}
            className="mari-menu fixed z-[calc(var(--mari-layer-dialog)+2)] w-72 py-1"
            style={{ left: folderSelectionMenu.x, top: folderSelectionMenu.y }}
          >
            {(() => {
              const status = getFolderSelectionStatus(folderSelectionMenu.node);
              const subfolders = folderSelectionMenu.node.children?.filter((child) => child.type === "folder") ?? [];
              return (
                <>
                  <div className="border-b border-[var(--border)]/50 px-3 py-2">
                    <div className="truncate text-xs font-semibold text-[var(--foreground)]">
                      {folderSelectionMenu.node.name}
                    </div>
                    <div className="mt-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
                      {status === "included" && localizeUi("ui.gameAssets.gameassetsbrowserview.includedInThisGame")}
                      {status === "partial" && localizeUi("ui.gameAssets.gameassetsbrowserview.someSubfoldersExcluded")}
                      {status === "excluded" && localizeUi("ui.gameAssets.gameassetsbrowserview.excludedFromThisGame")}
                    </div>
                  </div>
                  {subfolders.length > 0 && (
                    <div className="max-h-56 overflow-y-auto py-1">
                      <div className="px-3 py-1 text-[0.625rem] font-medium uppercase text-[var(--muted-foreground)]">
                        {localizeUi("ui.gameAssets.gameassetsbrowserview.subfolders")}
                      </div>
                      {subfolders.map((child) => {
                        const childStatus = getFolderSelectionStatus(child);
                        const childIncluded = childStatus !== "excluded";
                        return (
                          <button
                            key={child.path}
                            type="button"
                            onClick={() => {
                              if (childIncluded) handleExcludeFolder(child);
                              else handleIncludeFolder(child);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[var(--foreground)] transition-colors hover:bg-foreground/[0.06]"
                          >
                            <span
                              className={
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border " +
                                (childIncluded
                                  ? "border-[var(--primary)]/35 bg-[var(--primary)]/10 text-[var(--primary)]"
                                  : "border-[var(--border)] text-[var(--muted-foreground)]")
                              }
                            >
                              <AssetSelectionIcon status={childStatus} />
                            </span>
                            <span className="min-w-0 flex-1 truncate">{child.name}</span>
                            <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                              {childIncluded
                                ? localizeUi("ui.gameAssets.gameassetsbrowserview.included")
                                : localizeUi("ui.gameAssets.gameassetsbrowserview.excluded")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="border-t border-[var(--border)]/50 py-1">
                    {subfolders.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleExcludeSubfolders(subfolders)}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/10"
                        >
                          {localizeUi("ui.gameAssets.gameassetsbrowserview.removeAllSubfoldersFromGame")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleIncludeSubfolders(subfolders)}
                          className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-medium text-[var(--foreground)]/80 transition-colors hover:bg-foreground/[0.06]"
                        >
                          {localizeUi("ui.gameAssets.gameassetsbrowserview.includeAllSubfolders")}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (status === "excluded") handleIncludeFolder(folderSelectionMenu.node);
                        else handleExcludeFolder(folderSelectionMenu.node);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-medium transition-colors hover:bg-[var(--accent)]",
                        status === "excluded" ? "text-[var(--foreground)]/80" : "text-[var(--primary)]",
                      )}
                    >
                      {status === "excluded"
                        ? localizeUi("ui.gameAssets.gameassetsbrowserview.includeThisFolder")
                        : localizeUi("ui.gameAssets.gameassetsbrowserview.removeThisFolderFromGame")}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </AssetMenuPortal>
      )}

      {/* Context menu (desktop right-click) */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenuItems}
          onClose={() => setContextMenu(null)}
          destructiveTone="accent"
        />
      )}

      {/* Action dropdown (3-dot menu) */}
      {actionMenu && (
        <ActionDropdown
          items={getActionItems(actionMenu.node)}
          x={actionMenu.x}
          y={actionMenu.y}
          onClose={() => setActionMenu(null)}
        />
      )}

      {previewImage && <ImagePreviewModal node={previewImage} onClose={() => setPreviewImage(null)} />}

      {previewAudio && (
        <AudioPlayerModal path={previewAudio.path} name={previewAudio.name} onClose={() => setPreviewAudio(null)} />
      )}

      {/* File editor */}
      {editingFile && !page && (
        <FileEditorModal node={editingFile.node} initialMode={editingFile.mode} onClose={() => setEditingFile(null)} />
      )}

      {imageInfoNode && <ImageInfoPopover node={imageInfoNode} onClose={() => setImageInfoNode(null)} />}

      {modal && (
        <Modal
          open
          onClose={closeModal}
          title={modalTitle}
          titleSlot={<h3 className="text-sm font-semibold text-[var(--foreground)]">{modalTitle}</h3>}
          width="max-w-sm"
          chatFloatingPanel
          pullToClose={false}
        >
          {modal.type === "delete" ? (
            <div className="mb-4 text-sm text-[var(--muted-foreground)]">
              <p>
                {localizeUi("ui.gameAssets.gameassetsbrowserview.areYouSureYouWantToDelete")}{" "}
                <strong className="text-[var(--foreground)]">{modal.node.name}</strong>?
              </p>
              {modal.node.type === "folder" && (
                <div className="mt-2">
                  {(() => {
                    const itemCount = countItems(modal.node);
                    if (itemCount === 0) {
                      return <p>{localizeUi("ui.gameAssets.gameassetsbrowserview.thisFolderIsEmpty")}</p>;
                    }
                    return (
                      <>
                        <p className="text-[var(--primary)]">
                          {localizeUi("ui.gameAssets.gameassetsbrowserview.thisFolderContains")} {itemCount}{" "}
                          {localizeUi("ui.gameAssets.gameassetsbrowserview.item")}
                          {itemCount !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : ""}.
                        </p>
                        <label className="mt-2 flex items-center gap-2">
                          <Checkbox
                            checked={deleteRecursive}
                            onChange={(e) => setDeleteRecursive(e.target.checked)}
                            className="rounded border-[var(--border)]"
                          />
                          <span className="text-xs">
                            {localizeUi("ui.gameAssets.gameassetsbrowserview.deleteEverythingInside")}
                          </span>
                        </label>
                        {!deleteRecursive && (
                          <p className="mt-1 text-xs text-[var(--primary)]">
                            {localizeUi("ui.gameAssets.gameassetsbrowserview.youMustCheckTheBoxToDeleteANon")}
                          </p>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          ) : modal.type === "move" || modal.type === "bulk-move" || modal.type === "bulk-copy" ? (
            <div className="mb-4 max-h-48 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--background)]">
              {moveTargetFolders.map((f) => (
                <button
                  key={f.path}
                  onClick={() => setModalValue(f.path)}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors",
                    modalValue === f.path
                      ? "bg-[var(--foreground)]/10 text-[var(--foreground)]/80"
                      : "text-[var(--foreground)] hover:bg-[var(--accent)]",
                  )}
                >
                  <Folder size="0.875rem" />
                  {f.name}
                </button>
              ))}
            </div>
          ) : modal.type === "bulk-delete" ? (
            <div className="mb-4 text-sm text-[var(--muted-foreground)]">
              <p>
                {localizeUi("ui.gameAssets.gameassetsbrowserview.areYouSureYouWantToDelete")}{" "}
                <strong className="text-[var(--foreground)]">
                  {selectedPaths.size} {localizeUi("ui.gameAssets.gameassetsbrowserview.file")}
                  {selectedPaths.size !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : ""}
                </strong>
                ?
              </p>
              <p className="mt-1 text-xs text-[var(--primary)]">
                {localizeUi("ui.gameAssets.gameassetsbrowserview.thisActionCannotBeUndone")}
              </p>
            </div>
          ) : (
            <input
              autoFocus
              type="text"
              value={modalValue}
              onChange={(e) => setModalValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && modalValue.trim() && handleModalConfirm()}
              placeholder={
                modal.type === "create-folder"
                  ? localizeUi("ui.gameAssets.gameassetsbrowserview.folderName")
                  : localizeUi("ui.gameAssets.gameassetsbrowserview.newName")
              }
              className="mb-4 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] outline-none transition-colors focus:border-[var(--foreground)]/30/50 focus:ring-1 focus:ring-[var(--foreground)]/20/20"
            />
          )}

          <div className="flex justify-end gap-2">
            <button
              onClick={closeModal}
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
            >
              {localizeUi("chat.delete.dialog.cancel")}
            </button>
            <button
              onClick={handleModalConfirm}
              disabled={
                (modal.type === "delete" &&
                  modal.node.type === "folder" &&
                  countItems(modal.node) > 0 &&
                  !deleteRecursive) ||
                ((modal.type === "create-folder" ||
                  modal.type === "new-text-file" ||
                  modal.type === "new-markdown-file") &&
                  !modalValue.trim()) ||
                ((modal.type === "move" || modal.type === "bulk-move" || modal.type === "bulk-copy") && !modalValue)
              }
              className={cn(
                "rounded-lg px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90",
                modal.type === "delete" || modal.type === "bulk-delete"
                  ? "mari-chrome-control--danger border font-semibold"
                  : "bg-[var(--secondary)] text-[var(--foreground)] ring-1 ring-[var(--border)]",
                modal.type === "delete" &&
                  modal.node.type === "folder" &&
                  countItems(modal.node) > 0 &&
                  !deleteRecursive &&
                  "cursor-not-allowed opacity-50",
              )}
            >
              {localizeUi(MODAL_ACTION_KEYS[modal.type])}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
