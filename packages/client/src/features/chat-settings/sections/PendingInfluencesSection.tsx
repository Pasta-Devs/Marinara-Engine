import { useMemo } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MessageSquareShare, Trash2 } from "lucide-react";
import type { PendingInfluence } from "@marinara-engine/shared";
import { useChatPendingInfluences, useClearChatInfluences, useDeleteChatInfluence } from "../../../hooks/use-chats";
import { showConfirmDialog } from "../../../lib/app-dialogs";
import { ChatSettingsSection as Section } from "../ChatSettingsSection";
import { formatMemoryDate } from "../lib/memory-format";

/**
 * Queued linked-chat influences waiting for the next Roleplay or Game reply (#10870).
 * Precedent: `ConversationNotesSection.tsx`. Hidden once loaded and empty so it adds zero clutter when nothing is queued.
 */
export function PendingInfluencesSection({ chatId }: { chatId: string }) {
  const { t: localizeUi } = useUiTranslation();
  const influencesQuery = useChatPendingInfluences(chatId);
  const deleteInfluence = useDeleteChatInfluence(chatId);
  const clearInfluences = useClearChatInfluences(chatId);
  const influences = useMemo<PendingInfluence[]>(() => influencesQuery.data ?? [], [influencesQuery.data]);

  if (!influencesQuery.error && influences.length === 0) return null;

  const handleDelete = async (influence: PendingInfluence) => {
    const ok = await showConfirmDialog({
      title: localizeUi("roleplay.linkedChat.deleteInfluenceConfirm"),
      message: localizeUi("roleplay.linkedChat.deleteInfluenceDescription"),
      confirmLabel: localizeUi("roleplay.linkedChat.deleteInfluence"),
      tone: "destructive",
    });
    if (ok) deleteInfluence.mutate({ influenceId: influence.id, pendingOnly: true });
  };

  const handleClear = async () => {
    const ok = await showConfirmDialog({
      title: localizeUi("roleplay.linkedChat.clearPendingInfluencesConfirm"),
      message: localizeUi("roleplay.linkedChat.clearPendingInfluencesDescription"),
      confirmLabel: localizeUi("roleplay.linkedChat.clearPendingInfluences"),
      tone: "destructive",
    });
    if (ok) clearInfluences.mutate();
  };

  return (
    <Section
      id="pending-influences"
      label={localizeUi("roleplay.linkedChat.pendingInfluences")}
      icon={<MessageSquareShare size="0.875rem" />}
      count={influences.length}
      help={localizeUi("roleplay.linkedChat.pendingInfluencesHelp")}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
          <span>
            {influencesQuery.error
              ? localizeUi("ui.chat.conversationnotessection.failedToLoad")
              : localizeUi("roleplay.linkedChat.pendingInfluencesCount", { count: influences.length })}
          </span>
          {influences.length > 0 && !influencesQuery.error && (
            <button
              type="button"
              onClick={() => void handleClear()}
              disabled={clearInfluences.isPending}
              className="flex items-center justify-center rounded-md p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--marinara-app-accent-static)]/15 hover:text-[var(--marinara-app-accent-static)] disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              title={localizeUi("roleplay.linkedChat.clearPendingInfluences")}
              aria-label={localizeUi("roleplay.linkedChat.clearPendingInfluences")}
            >
              <Trash2 size="0.75rem" />
            </button>
          )}
        </div>

        {influencesQuery.error ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--marinara-app-accent-static)]/10 px-3 py-2 text-[0.625rem] leading-relaxed text-[var(--marinara-app-accent-static)] ring-1 ring-[var(--marinara-app-accent-static)]/25">
            <span>{localizeUi("roleplay.linkedChat.failedToLoadPendingInfluences")}</span>
            <button
              type="button"
              onClick={() => void influencesQuery.refetch()}
              className="shrink-0 font-medium underline hover:opacity-80"
            >
              {localizeUi("roleplay.linkedChat.retry")}
            </button>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {influences.map((influence) => (
              <li
                key={influence.id}
                className="flex items-start gap-2 rounded-lg bg-[var(--card)] px-2.5 py-2 ring-1 ring-[var(--border)]"
              >
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-[0.6875rem] leading-relaxed text-[var(--foreground)]">
                    {influence.content}
                  </p>
                  <p className="mt-1 text-[0.5625rem] text-[var(--muted-foreground)]">
                    {formatMemoryDate(influence.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(influence)}
                  disabled={deleteInfluence.isPending}
                  className="flex shrink-0 items-center justify-center rounded-md p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--marinara-app-accent-static)]/15 hover:text-[var(--marinara-app-accent-static)] disabled:opacity-40 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                  title={localizeUi("roleplay.linkedChat.deleteInfluence")}
                  aria-label={localizeUi("roleplay.linkedChat.deleteInfluence")}
                >
                  <Trash2 size="0.6875rem" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
