import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChevronRight, Folder, FolderInput, FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import {
  handleFolderRenameInputKeyDown,
  handleFolderRenameKeyDown,
  useFolderRenameGesture,
} from "../../hooks/use-folder-rename-gesture";
import { MAX_FOLDER_DEPTH } from "../../lib/folder-tree";
import { cn } from "../../lib/utils";
import { IconButton } from "./Button";
import { ContextMenu } from "./ContextMenu";
import { useUIStore } from "../../stores/ui.store";

/**
 * What still differs between the panels' folder rows: the folder name's color, the rename field's ring, and the rename
 * field's keys. Presets' field uses handleFolderRenameInputKeyDown, which also stops Enter's default and keeps Escape
 * from the listeners above the field; the other panels' Escape still reaches them.
 */
const FOLDER_HEADER_TONES = {
  characters: {
    name: "text-[var(--muted-foreground)]",
    ring: "ring-[var(--marinara-chat-chrome-input-border-focus)]",
    sharedRenameKeys: false,
  },
  personas: { name: "text-[var(--muted-foreground)]", ring: "ring-emerald-400/30", sharedRenameKeys: false },
  lorebooks: { name: "mari-chrome-text-muted", ring: "ring-amber-400/30", sharedRenameKeys: false },
  agents: { name: "text-[var(--muted-foreground)]", ring: "ring-[var(--border)]", sharedRenameKeys: false },
  presets: {
    name: "mari-chrome-text",
    ring: "ring-[var(--marinara-chat-chrome-input-border-focus)]",
    sharedRenameKeys: true,
  },
};

export type LibraryFolderTone = keyof typeof FOLDER_HEADER_TONES;

interface LibraryFolderHeaderProps {
  /** The panel it sits in, like `LibraryToolbar`'s `tone`. */
  tone: LibraryFolderTone;
  folder: { id: string; name: string };
  expanded: boolean;
  onToggle: () => void;
  /** What the folder holds, subfolders included; 0 shows no count. */
  count: number;
  /** Its depth in the folder tree. New subfolder shows while one more level fits under MAX_FOLDER_DEPTH. */
  depth: number;
  /** Saves a new name, already trimmed and never empty. */
  onRename: (name: string) => void;
  onCreateSubfolder: () => void;
  onMove: () => void;
  onDelete: () => void;
  /** A few pictures of what is inside, shown while closed. */
  faces?: ReactNode;
}

/**
 * The header row of a library folder in the Characters, Personas, Lorebooks, Agents and Presets panels: click or Enter
 * opens and closes it, a double-click, double-tap or F2 renames it, and its buttons add a subfolder (#10402), move it
 * or delete it. The panel's folder element around it carries the drag and drop, and this row is its drag surface.
 */
export function LibraryFolderHeader({
  tone,
  folder,
  expanded,
  onToggle,
  count,
  depth,
  onRename,
  onCreateSubfolder,
  onMove,
  onDelete,
  faces,
}: LibraryFolderHeaderProps) {
  const { t: localizeUi } = useUiTranslation();
  const handleFolderRenameGesture = useFolderRenameGesture();
  const [draftName, setDraftName] = useState<string | null>(null);
  const styles = FOLDER_HEADER_TONES[tone];
  const gesture = { onSingleClick: onToggle, onRename: () => setDraftName(folder.name) };

  return (
    <div
      data-drag-surface
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      aria-label={localizeUi("ui.panels.agentspanel.value1FolderValue2DoubleTapOrPressF2To", {
        value1: expanded
          ? localizeUi("ui.panels.ttsconfigcard.collapse")
          : localizeUi("ui.panels.ttsconfigcard.expand"),
        value2: folder.name,
      })}
      title={localizeUi("ui.panels.backgroundpicker.doubleClickDoubleTapOrPressF2ToRename")}
      className="group relative flex cursor-pointer items-center min-h-(--mp-height) gap-2 rounded-(--mp-radius-control) px-2 transition-colors hover:bg-(--mp-surface-hover) focus-visible:outline-2 focus-visible:outline-[var(--mp-accent)] "
      onClick={(event) => handleFolderRenameGesture(folder.id, event, gesture)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        handleFolderRenameKeyDown(event, gesture);
      }}
    >
      <FolderTile />
      <div className="min-w-0 flex-1">
        {draftName !== null ? (
          <input
            autoFocus
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            onKeyDown={(event) => {
              if (styles.sharedRenameKeys) {
                handleFolderRenameInputKeyDown(event, () => setDraftName(null));
                return;
              }
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") {
                event.preventDefault();
                setDraftName(null);
              }
            }}
            onClick={(event) => event.stopPropagation()}
            onBlur={() => {
              const name = draftName.trim();
              if (name) onRename(name);
              setDraftName(null);
            }}
            // eslint-disable-next-line marinara/focus-visible-ring -- shown only while focused (blur ends the rename), so ring-1 is its focus ring
            className={`w-full rounded-(--mp-radius-control) bg-transparent px-2 py-1 text-[0.8125rem] font-semibold outline-none ring-1 ${styles.ring}`}
          />
        ) : (
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className={`truncate text-sm font-bold ${styles.name}`}>{folder.name}</span>
            <FolderCount count={count} />
          </div>
        )}
      </div>
      {!expanded && faces}
      <LibraryFolderActions
        expanded={expanded}
        onStartRename={() => setDraftName(folder.name)}
        canAddSubfolder={depth < MAX_FOLDER_DEPTH - 1}
        onCreateSubfolder={onCreateSubfolder}
        onMove={onMove}
        onDelete={onDelete}
        deleteLabel={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
      />
    </div>
  );
}

export function FolderTile() {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--mp-radius-control) bg-(--mp-selected) text-(--mp-accent)"
    >
      <Folder size="1rem" />
    </span>
  );
}

export function FolderCount({ count }: { count: number }) {
  return count > 0 ? (
    <span data-folder-item-count="" className="shrink-0 text-xs font-medium text-[var(--muted-foreground)]">
      {count}
    </span>
  ) : null;
}

/** The overlapping pictures a closed folder shows. */
export function FolderFaces({ urls }: { urls: Array<string | null | undefined> }) {
  const shown = urls.filter(Boolean).slice(0, 3) as string[];
  if (!shown.length) return null;
  return (
    <span aria-hidden="true" className="flex shrink-0 -space-x-2">
      {shown.map((url) => (
        <img
          key={url}
          src={url}
          alt=""
          loading="lazy"
          className="h-6 w-6 rounded-full border-2 border-[var(--sidebar)] object-cover"
        />
      ))}
    </span>
  );
}

/** A folder's ⋯ menu (also on right-click) and its open/closed arrow. */
export function LibraryFolderActions({
  expanded,
  onToggle,
  onStartRename,
  canAddSubfolder,
  onCreateSubfolder,
  onMove,
  onDelete,
  deleteLabel,
}: Pick<LibraryFolderHeaderProps, "expanded" | "onCreateSubfolder" | "onMove" | "onDelete"> & {
  /** Only where the arrow sits outside the row's own toggle. */
  onToggle?: () => void;
  onStartRename: () => void;
  canAddSubfolder: boolean;
  deleteLabel: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; doc: Document } | null>(null);
  const contextMenus = useUIStore((state) => state.contextMenusEnabled);

  useEffect(() => {
    const row = ref.current?.parentElement;
    if (!row || !contextMenus) return;
    const open = (event: globalThis.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setAt({ x: event.clientX, y: event.clientY, doc: row.ownerDocument });
    };
    row.addEventListener("contextmenu", open);
    return () => row.removeEventListener("contextmenu", open);
  }, [contextMenus]);

  const items = [
    ...(canAddSubfolder
      ? [
          {
            label: localizeUi("ui.folders.newSubfolder"),
            icon: <FolderPlus size="0.75rem" />,
            onSelect: onCreateSubfolder,
          },
        ]
      : []),
    { label: localizeUi("ui.folders.renameFolder"), icon: <Pencil size="0.75rem" />, onSelect: onStartRename },
    { label: localizeUi("ui.folders.moveFolder"), icon: <FolderInput size="0.75rem" />, onSelect: onMove },
    { label: deleteLabel, icon: <Trash2 size="0.75rem" />, destructive: true, onSelect: onDelete, dividerBefore: true },
  ];

  return (
    <div
      ref={ref}
      data-folder-actions
      className="flex shrink-0 items-center"
      // The menu is drawn elsewhere but its events still bubble here: none of them may fold or rename the folder.
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <IconButton
        size="tool"
        className="h-8! w-8! p-0!"
        label={localizeUi("ui.librarytoolbar.moreActions")}
        aria-haspopup="menu"
        aria-expanded={Boolean(at)}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setAt({ x: box.right, y: box.bottom + 4, doc: event.currentTarget.ownerDocument });
        }}
      >
        <MoreHorizontal size="0.875rem" />
      </IconButton>
      <span
        aria-hidden="true"
        data-folder-chevron=""
        className="flex h-8 w-6 cursor-pointer items-center justify-center text-[var(--muted-foreground)]"
        onClick={() => {
          if (onToggle) onToggle();
          else ref.current?.parentElement?.click();
        }}
      >
        <ChevronRight
          size="0.875rem"
          className={cn("transition-transform duration-200 ease-out", expanded && "rotate-90")}
        />
      </span>
      {at && (
        <ContextMenu
          x={at.x}
          y={at.y}
          targetDocument={at.doc}
          align="end"
          autoFocus
          onClose={() => setAt(null)}
          items={items}
        />
      )}
    </div>
  );
}
