import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileText } from "lucide-react";
import type { TreeNode } from "../../hooks/use-game-assets";
import { useGameAssetFileContent, useSaveGameAssetFile } from "../../hooks/use-game-assets";
import { cn } from "../../lib/utils";
import { handleTextareaTab } from "../../lib/textarea-editing";
import { toast } from "sonner";
import { Modal } from "../ui/Modal";
import { renderMarkdownBlocks, applyInlineMarkdown } from "../../lib/markdown";
import { useTranslation as useUiTranslation } from "react-i18next";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { formatNumber } from "../../lib/format";

const MAX_TEXT_LENGTH = 10_000_000; // ~10 MB char limit

export interface FileEditorModalProps {
  /** Text file node to edit */
  node: TreeNode;
  /** Callback when modal should close */
  onClose: () => void;
  /** Start in edit or preview mode (default: "edit") */
  initialMode?: "edit" | "preview";
}

/**
 * Modal text editor with line numbers, tab-to-spaces, and Markdown preview.
 *
 * Keyboard shortcuts:
 * - Ctrl/Cmd+S → save
 * - Escape → close (with dirty-check confirm)
 */
export function useGameAssetFileEditor({
  node,
  onClose,
  initialMode = "edit",
  closeOnSave = true,
  pageEditor = false,
  requestClose,
}: FileEditorModalProps & {
  closeOnSave?: boolean;
  /** The Library page's pane: Ctrl+S and Escape go through the shared editor rules (useEditorLeaveSave) instead. */
  pageEditor?: boolean;
  /** Escape's close, when the caller asks its own way (the page pane's Save / Don't save / Keep editing). */
  requestClose?: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useGameAssetFileContent(node.path);
  const saveFile = useSaveGameAssetFile();
  const [content, setContent] = useState("");
  const [mode, setMode] = useState<"edit" | "preview">(initialMode);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLPreElement>(null);
  const didInitRef = useRef(false);

  const originalContent = data?.content ?? "";
  const isDirty = content !== originalContent;

  useEffect(() => {
    if (data && !didInitRef.current) {
      setContent(data.content);
      didInitRef.current = true;
    }
  }, [data]);

  const lines = useMemo(() => content.split("\n").length, [content]);
  const lineNumbers = useMemo(() => Array.from({ length: Math.max(lines, 1) }, (_, i) => i + 1).join("\n"), [lines]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLTextAreaElement>) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  }, []);

  const handleSave = useCallback(async () => {
    try {
      await saveFile.mutateAsync({ path: node.path, content });
      toast.success(localizeUi("ui.gameAssets.fileeditormodal.fileSaved"));
      if (closeOnSave) onClose();
      return true;
    } catch (err) {
      toast.error(
        localizeUi("ui.gameAssets.fileeditormodal.saveFailedValue1", {
          value1: err instanceof Error ? err.message : localizeUi("ui.gameAssets.fileeditormodal.unknownError"),
        }),
      );
    }
    return false;
  }, [saveFile, node.path, content, onClose, localizeUi, closeOnSave]);

  const handleRequestClose = useCallback(async () => {
    if (requestClose) return requestClose();
    if (isDirty) {
      const discard = await showConfirmDialog({
        title: localizeUi("ui.stateEditor.discard.title"),
        message: localizeUi("ui.gameAssets.fileeditormodal.youHaveUnsavedChangesDiscardThem"),
        confirmLabel: localizeUi("editor.saveState.revertConfirm.confirm"),
        cancelLabel: localizeUi("ui.stateEditor.discard.cancel"),
        tone: "destructive",
      });
      if (!discard) return;
    }
    onClose();
  }, [isDirty, onClose, localizeUi, requestClose]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (handleTextareaTab(e)) return;

      if (e.key === "s" && (e.metaKey || e.ctrlKey) && !pageEditor) {
        e.preventDefault();
        if (isDirty) {
          handleSave();
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        // The question opened below listens for Escape too: this same key press must not reach it and answer it.
        e.stopPropagation();
        handleRequestClose();
        return;
      }
    },
    [isDirty, handleSave, handleRequestClose, pageEditor],
  );

  const isMd = node.ext === ".md";
  return {
    localizeUi,
    fileName: node.name,
    isLoading,
    /** The saved file has loaded into the editor. */
    loaded: data !== undefined,
    saveFile,
    content,
    setContent,
    mode,
    setMode,
    textareaRef,
    lineNumbersRef,
    isDirty,
    lineNumbers,
    handleScroll,
    handleSave,
    handleRequestClose,
    handleKeyDown,
    isMd,
  };
}

export type GameAssetFileEditorState = ReturnType<typeof useGameAssetFileEditor>;

/** Markdown's Preview / Edit switch. */
export function FileEditorModeSwitch({ editor }: { editor: GameAssetFileEditorState }) {
  const { localizeUi, mode, setMode } = editor;
  return (
    <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5 ov-ga-mode">
      <button
        onClick={() => setMode("preview")}
        aria-pressed={mode === "preview"}
        className={cn(
          "rounded-md px-2.5 py-1 text-xs font-medium transition-colors touch:min-h-11 touch:px-4",
          mode === "preview"
            ? "bg-[var(--accent)] text-[var(--foreground)]/80"
            : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        )}
      >
        {localizeUi("settings.notifications.customSound.actions.preview")}
      </button>
      <button
        onClick={() => setMode("edit")}
        aria-pressed={mode === "edit"}
        className={cn(
          "rounded-md px-2.5 py-1 text-xs font-medium transition-colors touch:min-h-11 touch:px-4",
          mode === "edit"
            ? "bg-[var(--accent)] text-[var(--foreground)]/80"
            : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        )}
      >
        {localizeUi("ui.noodle.noodlepostcard.edit")}
      </button>
    </div>
  );
}

/** The editor itself: line numbers and the text, or the Markdown preview. */
export function FileEditorBody({ editor }: { editor: GameAssetFileEditorState }) {
  const {
    localizeUi,
    fileName,
    isLoading,
    mode,
    isMd,
    content,
    setContent,
    lineNumbers,
    lineNumbersRef,
    textareaRef,
    handleScroll,
    handleKeyDown,
  } = editor;
  return (
    <div className="flex-1 overflow-hidden">
      {isLoading ? (
        <div className="mari-chrome-text-muted flex h-full items-center justify-center text-sm">
          {localizeUi("ui.characters.characterlibraryview.loading")}
        </div>
      ) : mode === "preview" && isMd ? (
        <div className="h-full overflow-y-auto p-6">
          {/* ov-ga-preview: a wide table scrolls sideways instead of squeezing its words a letter per line. */}
          <div className="ov-ga-preview mari-message-content whitespace-pre-wrap break-words text-sm text-[var(--foreground)]">
            {renderMarkdownBlocks(content, applyInlineMarkdown, "editor-preview")}
          </div>
        </div>
      ) : (
        <div className="grid h-full grid-cols-[3rem_minmax(0,1fr)]">
          <pre
            ref={lineNumbersRef}
            className="h-full overflow-hidden border-r border-[var(--border)]/40 bg-[var(--accent)]/30 py-3 pr-2 text-right font-mono text-xs leading-relaxed text-[var(--muted-foreground)]"
          >
            {lineNumbers}
          </pre>
          {/* Lines don't wrap, so each gutter number is one line of the file; a long line scrolls sideways. */}
          <textarea
            ref={textareaRef}
            aria-label={fileName}
            wrap="off"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            maxLength={MAX_TEXT_LENGTH}
            className="h-full w-full resize-none overflow-auto whitespace-pre bg-[var(--card)] p-3 font-mono text-xs leading-relaxed text-[var(--foreground)] outline-none"
          />
        </div>
      )}
    </div>
  );
}

export function FileEditorModal(props: FileEditorModalProps) {
  const editor = useGameAssetFileEditor(props);
  const { node } = props;
  const { localizeUi, isDirty, isMd, content, saveFile, handleSave, handleRequestClose } = editor;

  return (
    <Modal
      open
      onClose={handleRequestClose}
      title={node.name}
      titleSlot={
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText size="1rem" className="text-[var(--foreground)]/80" />
            <span className="text-sm font-semibold text-[var(--foreground)]">
              {node.name}
              {isDirty && <span className="ml-1.5 text-[var(--muted-foreground)]">•</span>}
            </span>
          </div>
          <div className="flex items-center gap-2">{isMd && <FileEditorModeSwitch editor={editor} />}</div>
        </div>
      }
      width="max-w-4xl"
      mobileFullscreen
      panelClassName="sm:h-[85vh]"
      contentClassName="flex flex-col !overflow-hidden !p-0"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.ui.imagepromptreviewmodal.length", {
              count: content.length,
              length: formatNumber(content.length),
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRequestClose}
              className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]"
            >
              {localizeUi("chat.delete.dialog.cancel")}
            </button>
            <button
              onClick={handleSave}
              disabled={saveFile.isPending || !isDirty}
              className="rounded-lg bg-[var(--secondary)] px-4 py-2 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saveFile.isPending
                ? localizeUi("ui.noodle.stageprofileform.saving")
                : localizeUi("ui.noodle.noodlehome.save")}
            </button>
          </div>
        </div>
      }
    >
      <FileEditorBody editor={editor} />
    </Modal>
  );
}
