import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  BookOpen,
  ChartColumn,
  Check,
  ChevronDown,
  Download,
  FileText,
  Hash,
  ListChecks,
  MessageSquare,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  chatKeys,
  useChatGroup,
  useDeleteChat,
  useDeleteChatGroup,
  useExportChat,
  useUpdateChatMetadata,
} from "../../hooks/use-chats";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { getChatDisplayName } from "../../lib/chat-display";
import { openChatStats } from "../../lib/chat-insights";
import { requestChatMessageRangeExport } from "../../lib/chat-floating-ui-events";
import { compareChatsByActivityDesc } from "../../lib/chat-recency";
import { api } from "../../lib/api-client";
import { useChatStore } from "../../stores/chat.store";
import { cn } from "../../lib/utils";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { ChatBranchGraphButton } from "../../components/chat/ChatBranchGraphWindow";
import { FloatPortal } from "../../components/ui/FloatPortal";
import { useWindowFloat, WINDOW_FLOAT_Z } from "../../components/ui/useWindowFloat";

type BranchRow = {
  id: string;
  name: string;
  createdAt?: string | null;
  updatedAt: string;
  lastMessageAt?: string | null;
};

interface ChatBranchesPanelProps {
  activeChatId: string;
  activeChatName?: string | null;
  groupId?: string | null;
  /** Offers "Export a range"; game chats leave it out, since their rows cannot be selected. */
  allowRangeExport?: boolean;
}

/** Switch, rename, export, import and delete a chat's branches (the Chat Branches drawer). */
export function ChatBranchesPanel({
  activeChatId,
  activeChatName,
  groupId,
  allowRangeExport = false,
}: ChatBranchesPanelProps) {
  const { t: localizeUi } = useUiTranslation();
  const localize = useLocalizedUiText();
  const { data: groupChats } = useChatGroup(groupId ?? null);
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const exportChat = useExportChat();
  const deleteChat = useDeleteChat();
  const deleteChatGroup = useDeleteChatGroup();
  const updateMetadata = useUpdateChatMetadata();
  const qc = useQueryClient();
  const [isImporting, setIsImporting] = useState(false);
  const overhaul = useOverhaulLook();
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportListRef = useRef<HTMLDivElement>(null);
  // In a popped-out window the menu floats over the chat instead of being cut off by the window.
  const exportFloat = useWindowFloat(exportMenuRef, exportMenuOpen);
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!exportMenuRef.current?.contains(target) && !exportListRef.current?.contains(target))
        setExportMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [exportMenuOpen]);
  const importInputRef = useRef<HTMLInputElement>(null);

  const branches = useMemo(() => {
    const rows = [...(groupChats ?? [])];
    rows.sort((left, right) => {
      if (left.id === activeChatId) return -1;
      if (right.id === activeChatId) return 1;
      return compareChatsByActivityDesc(left, right);
    });
    return rows;
  }, [activeChatId, groupChats]);

  const displayBranches = useMemo<BranchRow[]>(() => {
    if (branches.length > 0) return branches;
    if (!activeChatId) return [];
    return [
      {
        id: activeChatId,
        name: activeChatName || localizeUi("chat.branches.current"),
        updatedAt: new Date().toISOString(),
      },
    ];
  }, [activeChatId, activeChatName, branches, localizeUi]);

  const handleImportChat = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    setIsImporting(true);
    try {
      const formData = new FormData();
      formData.append("chatId", activeChatId);
      formData.append("file", file);
      const data = await api.upload<{
        success?: boolean;
        error?: string;
        messagesImported?: number;
        groupId?: string;
        chatId?: string;
      }>("/import/st-chat-into-group", formData);
      if (data.success === false || data.error) {
        toast.error(
          data.error
            ? localizeUi("chat.branches.importFailedWithReason", { reason: data.error })
            : localizeUi("chat.branches.importFailed"),
        );
        return;
      }
      toast.success(
        localizeUi("chat.branches.importedMessages", {
          count: data.messagesImported ?? 0,
        }),
      );
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      await qc.invalidateQueries({ queryKey: chatKeys.detail(activeChatId) });
      const newGroupId = data.groupId ?? groupId;
      if (newGroupId) {
        await qc.invalidateQueries({ queryKey: chatKeys.group(newGroupId) });
      }
      if (data.chatId) setActiveChatId(data.chatId);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? localizeUi("chat.branches.importFailedWithReason", { reason: err.message })
          : localizeUi("chat.branches.importFailed"),
      );
    } finally {
      setIsImporting(false);
    }
  };

  const handleRenameBranch = async (branch: BranchRow) => {
    const nextName = await showPromptDialog({
      title: localizeUi("ui.chat.chatbranchselector.renameBranch"),
      message: localizeUi("ui.chat.chatbranchselector.setADisplayNameForThisChatBranch"),
      defaultValue: getChatDisplayName(branch),
      placeholder: localizeUi("chat.branches.namePlaceholder"),
      confirmLabel: localizeUi("ui.chat.chatbranchselector.rename"),
    });
    if (nextName === null) return;
    const trimmed = nextName.trim();
    if (!trimmed || trimmed === getChatDisplayName(branch)) return;
    await updateMetadata.mutateAsync({ id: branch.id, branchName: trimmed });
  };

  const handleDeleteBranch = async (branchId: string) => {
    if (
      !(await showConfirmDialog({
        title: localizeUi("ui.chat.chatbranchselector.deleteBranch"),
        message: localizeUi("ui.chat.chatbranchselector.deleteThisBranchMessagesWillBeLost"),
        confirmLabel: localizeUi("lorebook.editor.batch.delete"),
        tone: "destructive",
      }))
    ) {
      return;
    }
    const deletingActiveBranch = branchId === activeChatId;
    const nextActiveChatId = deletingActiveBranch
      ? (displayBranches.find((branch) => branch.id !== branchId)?.id ?? null)
      : null;
    try {
      await deleteChat.mutateAsync({ id: branchId, groupId: groupId ?? null, force: true });
      if (deletingActiveBranch) setActiveChatId(nextActiveChatId);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? localizeUi("chat.branches.deleteFailedWithReason", { reason: err.message })
          : localizeUi("chat.branches.deleteFailed"),
      );
    }
  };

  return (
    <div data-chat-branches className="space-y-2">
      {overhaul ? null : <ChatBranchGraphButton />}
      <div>
        <input ref={importInputRef} type="file" accept=".jsonl" onChange={handleImportChat} className="hidden" />
        {overhaul ? (
          <div className="ov-cb-io">
            <ChatBranchGraphButton compact />
            <button
              type="button"
              className="ov-cb-io__btn"
              onClick={() => importInputRef.current?.click()}
              disabled={isImporting}
              title={localizeUi("ui.chat.chatbranchselector.import")}
            >
              <Download size="0.8125rem" />
              <span className="ov-cb-io__label">
                {isImporting ? "..." : localizeUi("ui.chat.chatbranchselector.import")}
              </span>
            </button>
            <div className="ov-menu-wrap" ref={exportMenuRef}>
              <button
                type="button"
                className="ov-cb-io__btn"
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                // Named when a narrow window drops the label too (QC panel 6, p2-04), and found by Find a setting.
                aria-label={localizeUi("chat.branches.exportChat")}
                title={localizeUi("chat.branches.exportChatTitle")}
                disabled={exportChat.isPending}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <Upload size="0.8125rem" />
                <span className="ov-cb-io__label">
                  {exportChat.isPending ? "..." : localizeUi("chat.advancedMemory.export")}
                </span>
                <ChevronDown size="0.75rem" />
              </button>
              {exportMenuOpen ? (
                <FloatPortal float={exportFloat}>
                  <div
                    ref={exportListRef}
                    className="ov-menu ov-cb-io__menu"
                    role="menu"
                    style={
                      exportFloat
                        ? {
                            position: "fixed",
                            top: exportFloat.bottom + 4,
                            right: window.innerWidth - exportFloat.right,
                            left: "auto",
                            zIndex: WINDOW_FLOAT_Z,
                          }
                        : undefined
                    }
                  >
                    {(
                      [
                        { format: "jsonl", label: "JSONL", ext: ".jsonl", hint: "Re-importable chat file" },
                        { format: "text", label: "Plain text", ext: ".txt", hint: "Messages as plain text" },
                        { format: "markdown", label: "Markdown", ext: ".md", hint: "Formatted for notes and docs" },
                        { format: "html", label: "Story", ext: ".html", hint: "Styled page to share or print" },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.format}
                        type="button"
                        role="menuitem"
                        title={localize(item.hint)}
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportChat.mutate({ chatId: activeChatId, format: item.format });
                        }}
                      >
                        <span>{localize(item.label)}</span>
                        <small>{item.ext}</small>
                      </button>
                    ))}
                    {allowRangeExport ? (
                      <button
                        type="button"
                        role="menuitem"
                        className="ov-cb-io__menu-range"
                        title={localizeUi("chat.rangeExport.openTitle")}
                        onClick={() => {
                          setExportMenuOpen(false);
                          requestChatMessageRangeExport(activeChatId);
                        }}
                      >
                        <span>{localizeUi("chat.rangeExport.open")}…</span>
                      </button>
                    ) : null}
                  </div>
                </FloatPortal>
              ) : null}
            </div>
            <button
              type="button"
              className="ov-cb-io__btn"
              onClick={() => openChatStats(activeChatId)}
              title={localizeUi("chatInsights.stats.open")}
            >
              <ChartColumn size="0.8125rem" />
              <span className="ov-cb-io__label">{localizeUi("chatInsights.stats.button")}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => exportChat.mutate({ chatId: activeChatId, format: "jsonl" })}
              disabled={exportChat.isPending}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <Upload size="0.75rem" />
              {localizeUi("ui.chat.chatbranchselector.jsonl")}
            </button>
            <button
              type="button"
              onClick={() => exportChat.mutate({ chatId: activeChatId, format: "text" })}
              disabled={exportChat.isPending}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <FileText size="0.75rem" />
              {localizeUi("ui.chat.chatbranchselector.text")}
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              disabled={isImporting}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <Download size="0.75rem" />
              {isImporting ? "..." : localizeUi("ui.chat.chatbranchselector.import")}
            </button>
            <button
              type="button"
              onClick={() => exportChat.mutate({ chatId: activeChatId, format: "markdown" })}
              disabled={exportChat.isPending}
              title={localizeUi("chatInsights.export.markdownTitle")}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <Hash size="0.75rem" />
              {localizeUi("chatInsights.export.markdown")}
            </button>
            <button
              type="button"
              onClick={() => exportChat.mutate({ chatId: activeChatId, format: "html" })}
              disabled={exportChat.isPending}
              title={localizeUi("chatInsights.export.htmlTitle")}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <BookOpen size="0.75rem" />
              {localizeUi("chatInsights.export.html")}
            </button>
            <button
              type="button"
              onClick={() => openChatStats(activeChatId)}
              title={localizeUi("chatInsights.stats.open")}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
            >
              <ChartColumn size="0.75rem" />
              {localizeUi("chatInsights.stats.button")}
            </button>
            {allowRangeExport && (
              <button
                type="button"
                onClick={() => requestChatMessageRangeExport(activeChatId)}
                title={localizeUi("chat.rangeExport.openTitle")}
                className="col-span-3 flex items-center justify-center gap-1.5 rounded-lg bg-[var(--secondary)] px-2 py-2 text-[0.6875rem] font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
              >
                <ListChecks size="0.75rem" />
                {localizeUi("chat.rangeExport.open")}
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        {displayBranches.map((branch) => {
          const isActive = branch.id === activeChatId;
          const updatedAt = new Date(branch.updatedAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });

          return (
            <div
              key={branch.id}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors",
                isActive ? "bg-[var(--accent)]/70 text-[var(--foreground)]" : "hover:bg-[var(--accent)]/45",
              )}
            >
              <button
                type="button"
                onClick={() => setActiveChatId(branch.id)}
                data-branch-row
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                    isActive
                      ? "bg-[var(--foreground)]/15 text-[var(--foreground)]"
                      : "bg-[var(--secondary)] text-[var(--muted-foreground)]",
                  )}
                >
                  {isActive ? <Check size="0.875rem" /> : <MessageSquare size="0.875rem" />}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{getChatDisplayName(branch)}</div>
                  <div className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {localizeUi("chat.branches.updatedAt", { date: updatedAt })}
                  </div>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleRenameBranch(branch)}
                  data-branch-action
                  className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
                  title={localizeUi("ui.chat.chatbranchselector.renameBranch_09bac0c")}
                  aria-label={localizeUi("chat.branches.renameLabel", {
                    name: getChatDisplayName(branch),
                  })}
                >
                  <Pencil size="0.75rem" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteBranch(branch.id)}
                  disabled={deleteChat.isPending}
                  data-branch-action
                  className="rounded-lg p-1.5 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:opacity-50"
                  title={localizeUi("ui.chat.chatbranchselector.deleteBranch_5478e60")}
                  aria-label={localizeUi("chat.branches.deleteLabel", {
                    name: getChatDisplayName(branch),
                  })}
                >
                  <Trash2 size="0.75rem" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {groupId && displayBranches.length > 1 && (
        <div>
          <button
            type="button"
            onClick={async () => {
              if (
                !(await showConfirmDialog({
                  title: localizeUi("ui.chat.chatbranchselector.deleteAllBranches"),
                  message: localizeUi("chat.branches.deleteAllConfirmation", {
                    count: displayBranches.length,
                  }),
                  confirmLabel: localizeUi("ui.characters.spritestab.deleteAll"),
                  tone: "destructive",
                }))
              ) {
                return;
              }
              deleteChatGroup.mutate({ groupId, force: true });
              setActiveChatId(null);
            }}
            disabled={deleteChatGroup.isPending}
            className="mari-chrome-control mari-chrome-control--primary w-full px-3 py-2 text-[0.6875rem] disabled:opacity-50"
          >
            <Trash2 size="0.75rem" />
            {localizeUi("ui.chat.chatbranchselector.deleteAllBranches")}
          </button>
        </div>
      )}
    </div>
  );
}
