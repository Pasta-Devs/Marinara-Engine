// ConnectionFolderGroup — "Group by: Folder" in the Connections list: one card per folder in the same box and well
// as a Connection's card (icon in the folder's colour, name, count, ⋯, fold), and "Not in a folder" last. A folder's
// subfolders (#10402) are cards inside its well, above its Models. Also the one folder chooser the row ⋯ menu and
// multi-select share.
import { useEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import {
  BookOpen,
  Briefcase,
  ChevronDown,
  Code,
  Folder,
  FolderInput,
  FolderPlus,
  Gamepad2,
  Heart,
  Image as ImageIcon,
  Moon,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  Shapes,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { ConnectionFolder } from "@marinara-engine/shared";
import {
  useConnectionFolders,
  useCreateConnectionFolder,
  useDeleteConnectionFolder,
  useMoveConnectionAccountToFolder,
  useMoveConnectionToFolder,
  useUpdateConnectionFolder,
} from "../../hooks/use-connection-folders";
import { useCachedCatalogFacts, type CachedCatalogFacts } from "../../hooks/use-connections";
import {
  promptFolderParent,
  promptNewSubfolderName,
  showChoiceDialog,
  showConfirmDialog,
  showPromptDialog,
} from "../../lib/app-dialogs";
import { folderPathLabel, folderTree, folderTreeRows, MAX_FOLDER_DEPTH, nestFolders } from "../../lib/folder-tree";
import { cn } from "../../lib/utils";
import { ContextMenu } from "../ui/ContextMenu";
import { Modal } from "../ui/Modal";
import { ROW_BUTTON, type ConnectionRowData } from "./ConnectionRow";
import { menuAt, type MenuAt } from "./ModelRow";
import { ConnectionHeading, ConnectionHeadingMeta } from "./ConnectionHeading";
import { Button } from "../ui/Button";

/** Dot colours a folder can wear; "" is the neutral dot. */
const FOLDER_COLOURS = {
  none: "",
  red: "#ef4444",
  amber: "#f59e0b",
  green: "#10b981",
  blue: "#3b82f6",
  purple: "#a855f7",
} as const;

/** Icons a folder can wear, by the name it stores; an unknown or missing name shows Folder. */
const FOLDER_ICONS: Record<string, LucideIcon> = {
  folder: Folder,
  star: Star,
  heart: Heart,
  briefcase: Briefcase,
  sparkles: Sparkles,
  image: ImageIcon,
  code: Code,
  wallet: Wallet,
  zap: Zap,
  moon: Moon,
  book: BookOpen,
  game: Gamepad2,
};

const NEW_FOLDER = "\u0000new";
const NO_FOLDER = "\u0000none";

/** What the folder dialog files: picked Models, or a whole account card (#10799). */
type FolderChoice =
  { kind: "rows"; rows: ConnectionRowData[] } | { kind: "account"; name: string; current: string | null };

/**
 * Asks which folder the Models go in (or none, or a new one) and moves them there; true once they moved.
 * `.account` asks the same for a whole account card: it moves with the Models that follow it (#10799).
 */
export function useFolderChooser() {
  const { t } = useTranslation();
  const { data: folders } = useConnectionFolders();
  const createFolder = useCreateConnectionFolder();
  const moveToFolder = useMoveConnectionToFolder();
  const moveAccount = useMoveConnectionAccountToFolder();
  const [pending, setPending] = useState<FolderChoice | null>(null);
  const resolveChoice = useRef<((key: string | null) => void) | null>(null);
  useEffect(() => () => resolveChoice.current?.(null), []);
  const pick = (key: string | null) => {
    resolveChoice.current?.(key);
    resolveChoice.current = null;
    setPending(null);
  };
  /** The chosen folder id (null: no folder), or undefined when the dialog closed without one. */
  const ask = async (choice: FolderChoice): Promise<string | null | undefined> => {
    resolveChoice.current?.(null);
    setPending(choice);
    const key = await new Promise<string | null>((resolve) => {
      resolveChoice.current = resolve;
    });
    if (key === null) return undefined;
    if (key === NO_FOLDER) return null;
    if (key !== NEW_FOLDER) return key;
    const name = (
      await showPromptDialog({
        title: t("connections.folders.newTitle"),
        message: t("connections.folders.newMessage"),
        placeholder: t("connections.folders.namePlaceholder"),
        confirmLabel: t("connections.folders.create"),
        cancelLabel: t("connections.accounts.editor.cancel"),
      })
    )?.trim();
    if (!name) return undefined;
    return (await createFolder.mutateAsync({ name })).id;
  };
  const choose = async (rows: ConnectionRowData[]): Promise<boolean> => {
    if (!rows.length) return false;
    try {
      const folderId = await ask({ kind: "rows", rows });
      if (folderId === undefined) return false;
      for (const row of rows) await moveToFolder.mutateAsync({ connectionId: row.id, folderId });
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      return false;
    }
  };
  const chooseForAccount = async (account: { id: string; name: string }, current: string | null) => {
    try {
      const folderId = await ask({ kind: "account", name: account.name, current });
      // Every choice is sent: the cached folder may be stale while or after an earlier move settles, and a move to the
      // card's own folder changes nothing.
      if (folderId === undefined) return false;
      await moveAccount.mutateAsync({ accountId: account.id, folderId, orderedConnectionIds: [] });
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      return false;
    }
  };
  const shared =
    pending?.kind === "account"
      ? pending.current
      : pending?.rows.every((row) => row.folderId === pending.rows[0]?.folderId)
        ? (pending.rows[0]?.folderId ?? null)
        : undefined;
  // Nested folders (#10402): the folders in tree order, each named by its path.
  const choices = useMemo(
    () => (pending ? folderTreeRows(folderTree(folders ?? [])).map(({ folder }) => folder) : []),
    [folders, pending],
  );
  return Object.assign(choose, {
    account: chooseForAccount,
    dialog: (
      <Modal
        open={!!pending}
        onClose={() => pick(null)}
        title={
          pending?.kind === "account"
            ? t("connections.folders.chooseAccountTitle", { name: pending.name })
            : t("connections.folders.chooseTitle", { count: pending?.rows.length ?? 0 })
        }
        opaque
      >
        <p className="mb-3 text-sm text-[var(--muted-foreground)]">
          {t(
            pending?.kind === "account"
              ? "connections.folders.chooseAccountMessage"
              : "connections.folders.chooseMessage",
          )}
        </p>
        <div className="flex flex-col gap-1">
          {[...choices, null].map((folder) => {
            const Icon = folder ? (FOLDER_ICONS[folder.icon ?? "folder"] ?? Folder) : Shapes;
            const name = folder ? folderPathLabel(folders ?? [], folder.id) : t("connections.folders.noFolder");
            return (
              <button
                key={folder?.id ?? NO_FOLDER}
                type="button"
                onClick={() => pick(folder?.id ?? NO_FOLDER)}
                className="flex min-h-11 w-full items-center gap-3 rounded-(--mp-radius-surface) px-2 py-2 text-left hover:bg-(--mp-surface-hover) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <Icon
                  aria-hidden
                  size="1.125rem"
                  className="shrink-0"
                  style={folder?.color ? { color: folder.color } : undefined}
                />
                <ConnectionHeading title={name}>
                  {shared === (folder?.id ?? null) && (
                    <ConnectionHeadingMeta>{t("connections.folders.current")}</ConnectionHeadingMeta>
                  )}
                </ConnectionHeading>
              </button>
            );
          })}
          <Button onClick={() => pick(NEW_FOLDER)} className="flex min-h-11 items-center gap-3 px-2">
            <Plus aria-hidden size="1.125rem" />
            {t("connections.folders.newFolder")}
          </Button>
        </div>
      </Modal>
    ),
  });
}

export function ConnectionFolderGroup({
  folder,
  rows,
  visibleRows,
  open,
  onToggle,
  renderRow,
  children,
  dragBindings,
  onExpand,
}: {
  /** null: the Models in no folder. */
  folder: ConnectionFolder | null;
  rows: ConnectionRowData[];
  visibleRows: ConnectionRowData[];
  open: boolean;
  onToggle: () => void;
  renderRow: (row: ConnectionRowData, catalog?: CachedCatalogFacts) => ReactNode;
  children?: ReactNode;
  dragBindings?: HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | undefined>;
  /** Opens a folder and every folder above it: the one a subfolder was made in or a folder moved into. */
  onExpand?: (folderId: string) => void;
}) {
  const { t } = useTranslation();
  const { data: folders = [] } = useConnectionFolders();
  const tree = useMemo(() => folderTree(folders), [folders]);
  const createFolder = useCreateConnectionFolder();
  const updateFolder = useUpdateConnectionFolder();
  const deleteFolder = useDeleteConnectionFolder();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  // Cost badges read each Connection's saved model list, one request per Connection, as on its own card.
  const groups = useMemo(() => {
    const byAccount = new Map<string, string[]>();
    for (const row of rows) {
      const key = row.accountId ?? row.id;
      byAccount.set(key, [...(byAccount.get(key) ?? []), row.id]);
    }
    return [...byAccount.values()];
  }, [rows]);
  const catalogs = useCachedCatalogFacts(groups);
  const catalogOf = (row: ConnectionRowData) => catalogs[groups.findIndex((group) => group.includes(row.id))];
  /** "Icon" opens a second menu at the first one's place. */
  const [iconMenu, setIconMenu] = useState<MenuAt | null>(null);
  const FolderIcon = (folder?.icon && FOLDER_ICONS[folder.icon]) || Folder;
  const name = folder?.name ?? t("connections.folders.none");
  const listId = `connection-folder-${folder?.id ?? "none"}`;

  const rename = async () => {
    if (!folder) return;
    const next = (
      await showPromptDialog({
        title: t("connections.folders.renameTitle"),
        message: t("connections.folders.newMessage"),
        defaultValue: folder.name,
        confirmLabel: t("connections.folders.rename"),
        cancelLabel: t("connections.accounts.editor.cancel"),
      })
    )?.trim();
    if (next && next !== folder.name) updateFolder.mutate({ id: folder.id, name: next });
  };
  const recolour = async () => {
    if (!folder) return;
    const key = await showChoiceDialog({
      title: t("connections.folders.colourTitle"),
      message: t("connections.folders.colourMessage"),
      choices: Object.keys(FOLDER_COLOURS).map((colour) => ({
        key: colour,
        label: t(`connections.folders.colours.${colour}`),
      })),
      cancelLabel: t("connections.accounts.editor.cancel"),
    });
    if (key) updateFolder.mutate({ id: folder.id, color: FOLDER_COLOURS[key as keyof typeof FOLDER_COLOURS] });
  };
  // Nested folders (#10402): a subfolder goes inside this one; Move folder puts this one inside another or at the top.
  // Each opens its destination once the server has saved it.
  const saveFailed = (error: unknown) =>
    toast.error(t("ui.folders.saveFailed", { error: error instanceof Error ? error.message : String(error) }));
  const addSubfolder = async () => {
    if (!folder) return;
    const name = await promptNewSubfolderName(folder.name);
    if (!name) return;
    try {
      await createFolder.mutateAsync({ name, parentId: folder.id });
      onExpand?.(folder.id);
    } catch (error) {
      saveFailed(error);
    }
  };
  const move = async () => {
    if (!folder) return;
    const parentId = await promptFolderParent({ folders, folderId: folder.id, folderName: folder.name });
    if (parentId === undefined) return;
    const saves: Array<Promise<unknown>> = [];
    const ok = nestFolders(folders, [folder.id], parentId, (id, next) => {
      saves.push(updateFolder.mutateAsync({ id, parentId: next }));
    });
    if (!ok) return;
    try {
      await Promise.all(saves);
      if (parentId) onExpand?.(parentId);
    } catch (error) {
      saveFailed(error);
    }
  };
  const remove = async () => {
    if (!folder) return;
    // Its Models and subfolders move to its parent; a top-level folder's subfolders move to the top level.
    const parent = folders.find((entry) => entry.id === tree.parentOf(folder.id));
    const hasSubfolders = tree.childrenOf(folder.id).length > 0;
    const ok = await showConfirmDialog({
      title:
        parent || hasSubfolders
          ? t("connections.folders.delete")
          : t("connections.folders.deleteTitle", { name: folder.name }),
      message: parent
        ? t("ui.folders.deleteNestedMessage", { name: folder.name, parent: parent.name })
        : hasSubfolders
          ? t("ui.folders.deleteTopWithSubfoldersMessage", { name: folder.name })
          : t("connections.folders.deleteMessage"),
      confirmLabel: t("connections.folders.delete"),
      cancelLabel: t("connections.accounts.editor.cancel"),
      tone: "destructive",
    });
    if (ok) deleteFolder.mutate(folder.id);
  };

  return (
    <div
      {...dragBindings}
      role="group"
      aria-label={name}
      data-connection-folder={folder?.id ?? "none"}
      data-connection-folder-id={folder?.id ?? ""}
      data-connection-folder-root={folder ? undefined : "true"}
      data-drag-id={folder?.id ?? undefined}
      data-drag-kind={folder ? "connection-folder" : undefined}
      className="mari-connection-group !rounded-(--mp-radius-surface) flex min-w-0 flex-col"
    >
      <div className="mari-connection-card-head flex min-w-0 items-center rounded-(--mp-radius-control) transition-colors hover:bg-(--mp-surface)">
        <button
          type="button"
          data-drag-surface
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={listId}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-(--mp-radius-control) py-1 ps-2 pe-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
        >
          {/* The folder's icon in its colour; muted without one. "Not in a folder" shows a quiet shapes mark. */}
          {folder ? (
            <FolderIcon
              aria-hidden
              size="1.125rem"
              className={cn("shrink-0", !folder.color && "text-[var(--muted-foreground)]")}
              style={folder.color ? { color: folder.color } : undefined}
            />
          ) : (
            <Shapes aria-hidden size="1.125rem" className="shrink-0 text-[var(--muted-foreground)]/70" />
          )}
          <ConnectionHeading title={name}>
            <ConnectionHeadingMeta>{t("connections.list.models", { count: rows.length })}</ConnectionHeadingMeta>
          </ConnectionHeading>
        </button>
        {folder && (
          <button
            type="button"
            onClick={(event) => setMenu(menuAt(event))}
            className={ROW_BUTTON}
            title={t("connections.folders.actions", { name })}
            aria-label={t("connections.folders.actions", { name })}
            aria-haspopup="menu"
            aria-expanded={!!menu}
          >
            <MoreHorizontal size="1rem" />
          </button>
        )}
        <button type="button" tabIndex={-1} aria-hidden onClick={onToggle} className={ROW_BUTTON}>
          <ChevronDown
            size="0.875rem"
            className={cn("transition-transform motion-reduce:transition-none", !open && "-rotate-90")}
          />
        </button>
        {menu && (
          <ContextMenu
            x={menu.x}
            y={menu.y}
            autoFocus={menu.keyboard}
            onClose={() => setMenu(null)}
            items={[
              {
                label: t("connections.folders.rename"),
                icon: <Pencil size="0.75rem" />,
                onSelect: () => void rename(),
              },
              {
                label: t("connections.folders.icon"),
                icon: <FolderIcon size="0.75rem" />,
                onSelect: () => setIconMenu(menu),
              },
              {
                label: t("connections.folders.colour"),
                icon: <Palette size="0.75rem" />,
                onSelect: () => void recolour(),
              },
              // A folder at the sixth level holds no more subfolders.
              ...(folder && tree.depthOf(folder.id) < MAX_FOLDER_DEPTH - 1
                ? [
                    {
                      label: t("ui.folders.newSubfolder"),
                      icon: <FolderPlus size="0.75rem" />,
                      onSelect: () => void addSubfolder(),
                    },
                  ]
                : []),
              {
                label: t("ui.folders.moveFolder"),
                icon: <FolderInput size="0.75rem" />,
                onSelect: () => void move(),
              },
              {
                label: t("connections.folders.delete"),
                icon: <Trash2 size="0.75rem" />,
                destructive: true,
                onSelect: () => void remove(),
              },
            ]}
          />
        )}
        {iconMenu && folder && (
          <ContextMenu
            x={iconMenu.x}
            y={iconMenu.y}
            autoFocus={iconMenu.keyboard}
            onClose={() => setIconMenu(null)}
            items={Object.entries(FOLDER_ICONS).map(([key, Icon]) => ({
              label: t(`connections.folders.icons.${key}`),
              icon: <Icon size="0.75rem" />,
              onSelect: () => updateFolder.mutate({ id: folder.id, icon: key === "folder" ? null : key }),
            }))}
          />
        )}
      </div>
      {open && children && (
        <div id={listId} className="mari-connection-model-well min-w-0">
          {children}
        </div>
      )}
      {open && !children && visibleRows.length > 0 && (
        <div id={listId} className="mari-connection-model-well min-w-0">
          {visibleRows.map((row) => (
            <div key={row.id} className="mari-connection-model-slot min-w-0">
              {renderRow(row, catalogOf(row))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
