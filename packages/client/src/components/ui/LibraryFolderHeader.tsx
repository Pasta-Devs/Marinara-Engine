import { useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChevronRight, FolderInput, FolderPlus, Trash2 } from "lucide-react";
import {
  handleFolderRenameInputKeyDown,
  handleFolderRenameKeyDown,
  useFolderRenameGesture,
} from "../../hooks/use-folder-rename-gesture";
import { MAX_FOLDER_DEPTH } from "../../lib/folder-tree";
import { cn } from "../../lib/utils";
import { IconButton } from "./Button";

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
      className="group relative flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 transition-all hover:bg-[var(--sidebar-accent)]/40 max-md:pr-28 [@media(pointer:coarse)]:pr-28"
      onClick={(event) => handleFolderRenameGesture(folder.id, event, gesture)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        handleFolderRenameKeyDown(event, gesture);
      }}
    >
      <ChevronRight
        size="0.75rem"
        className={cn(
          "mari-chrome-accent-icon mari-accent-animated shrink-0 transition-transform duration-200 ease-out",
          expanded && "rotate-90",
        )}
      />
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
            className={`w-full rounded bg-transparent px-1 py-0.5 text-xs font-medium outline-none ring-1 ${styles.ring}`}
          />
        ) : (
          <div className={`truncate text-xs font-medium ${styles.name}`}>{folder.name}</div>
        )}
      </div>
      <LibraryFolderActions
        count={count}
        canAddSubfolder={depth < MAX_FOLDER_DEPTH - 1}
        onCreateSubfolder={onCreateSubfolder}
        onMove={onMove}
        onDelete={onDelete}
        deleteLabel={localizeUi("ui.panels.backgroundpicker.deleteFolder")}
      />
    </div>
  );
}

export function LibraryFolderActions({
  count,
  canAddSubfolder,
  onCreateSubfolder,
  onMove,
  onDelete,
  deleteLabel,
}: Pick<LibraryFolderHeaderProps, "count" | "onCreateSubfolder" | "onMove" | "onDelete"> & {
  canAddSubfolder: boolean;
  deleteLabel: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <>
      {count > 0 && (
        <span
          data-folder-item-count="inline"
          className="shrink-0 text-[0.5625rem] text-[var(--muted-foreground)] max-md:hidden [@media(pointer:coarse)]:hidden"
        >
          {count}
        </span>
      )}
      <div
        data-folder-actions
        className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 shrink-0 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] px-1 py-0.5 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
      >
        {count > 0 && (
          <span
            data-folder-item-count="actions"
            className="hidden px-1 text-[0.5625rem] text-[var(--muted-foreground)] max-md:inline [@media(pointer:coarse)]:inline"
          >
            {count}
          </span>
        )}
        {canAddSubfolder && (
          <IconButton
            size="small"
            onClick={(event) => {
              event.stopPropagation();
              onCreateSubfolder();
            }}
            className="p-1"
            label={localizeUi("ui.folders.newSubfolder")}
          >
            <FolderPlus size="0.6875rem" />
          </IconButton>
        )}
        <IconButton
          size="small"
          onClick={(event) => {
            event.stopPropagation();
            onMove();
          }}
          className="p-1"
          label={localizeUi("ui.folders.moveFolder")}
        >
          <FolderInput size="0.6875rem" />
        </IconButton>
        <IconButton
          size="small"
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
          className="p-1"
          label={deleteLabel}
        >
          <Trash2 size="0.6875rem" />
        </IconButton>
      </div>
    </>
  );
}
