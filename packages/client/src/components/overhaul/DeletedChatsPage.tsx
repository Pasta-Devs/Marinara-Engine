// ──────────────────────────────────────────────
// UI overhaul: Recently deleted chats (QC panel 4 #1)
//
// A deleted chat waits here for 30 days, like a deleted message in a chat's Trash, then the server removes it for
// good. One row per delete: the branches deleted together come back together. Opened from the chat list's tools and
// from Settings > Data.
// ──────────────────────────────────────────────
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { MESSAGE_TRASH_RETENTION_DAYS } from "@marinara-engine/shared";
import {
  useDeletedChats,
  useEmptyChatTrash,
  usePurgeDeletedChat,
  useRestoreDeletedChat,
  type DeletedChat,
} from "../../hooks/use-chats";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { getChatDisplayName, stripChatDateSuffix } from "../../lib/chat-display";
import { formatRelativeContact } from "../../lib/relative-time";

const MODE_LABEL_KEYS = {
  conversation: "home.recentChats.mode.conversation",
  roleplay: "home.recentChats.mode.roleplay",
  game: "home.recentChats.mode.game",
} as const;

const RETENTION_MS = MESSAGE_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

type TrashRow = { key: string; chat: DeletedChat; count: number };

/** Branches deleted together (one group, one delete time) are one row, named after the oldest of them. */
export function groupDeletedChats(chats: readonly DeletedChat[]): TrashRow[] {
  const rows = new Map<string, TrashRow>();
  for (const chat of chats) {
    const key = chat.groupId ? `${chat.groupId}\u0000${chat.deletedAt}` : chat.id;
    const row = rows.get(key);
    if (!row) {
      rows.set(key, { key, chat, count: 1 });
      continue;
    }
    row.count += 1;
    if ((chat.createdAt ?? "") < (row.chat.createdAt ?? "")) row.chat = chat;
  }
  return [...rows.values()];
}

function chatName(chat: DeletedChat) {
  return stripChatDateSuffix(getChatDisplayName(chat)) || chat.name;
}

export function DeletedChatsPage() {
  const { t } = useTranslation();
  const deleted = useDeletedChats();
  const restore = useRestoreDeletedChat();
  const purge = usePurgeDeletedChat();
  const emptyTrash = useEmptyChatTrash();
  const rows = useMemo(() => groupDeletedChats(deleted.data ?? []), [deleted.data]);
  const busy = restore.isPending || purge.isPending || emptyTrash.isPending;

  const onRestore = (row: TrashRow) => {
    const name = chatName(row.chat);
    restore.mutate(row.chat, {
      onSuccess: () => toast.success(t("chat.trash.restored", { name })),
      onError: () => toast.error(t("chat.trash.restoreFailed")),
    });
  };

  const onDeleteNow = async (row: TrashRow) => {
    const name = chatName(row.chat);
    const confirmed = await showConfirmDialog({
      title: t("chat.trash.deleteNowConfirmTitle"),
      message: t("chat.trash.deleteNowConfirm", { name }),
      confirmLabel: t("chat.trash.deleteNow"),
      tone: "destructive",
    });
    if (!confirmed) return;
    purge.mutate(row.chat, { onError: () => toast.error(t("chat.trash.deleteFailed")) });
  };

  const onEmpty = async () => {
    const count = deleted.data?.length ?? 0;
    if (count === 0) return;
    const confirmed = await showConfirmDialog({
      title: t("chat.trash.emptyConfirmTitle"),
      message: t("chat.trash.emptyConfirm", { count }),
      confirmLabel: t("chat.trash.emptyTrash"),
      tone: "destructive",
    });
    if (!confirmed) return;
    emptyTrash.mutate(undefined, { onError: () => toast.error(t("chat.trash.deleteFailed")) });
  };

  return (
    <section className="ov-list ov-deleted-chats" data-component="DeletedChatsPage">
      <header className="ov-gallery__head">
        <h1 data-mari-part="page-title">{t("chat.trash.title")}</h1>
        <button
          type="button"
          className="ov-btn ov-btn--danger"
          disabled={rows.length === 0 || busy}
          onClick={() => void onEmpty()}
        >
          <Trash2 size={14} aria-hidden="true" />
          {t("chat.trash.emptyTrash")}
        </button>
      </header>
      <p className="ov-deleted-chats__note">{t("chat.trash.description")}</p>
      {deleted.isError ? (
        <p className="ov-list__empty">{t("chat.trash.loadFailed")}</p>
      ) : deleted.isPending || (deleted.isFetching && rows.length === 0) ? (
        // Still asking the server: "No deleted chats." flashed here before the list came in (QC Dec 6, p1-02).
        <p className="ov-list__empty" role="status">
          {t("chat.trash.loading")}
        </p>
      ) : rows.length === 0 ? (
        <p className="ov-list__empty">{t("chat.trash.empty")}</p>
      ) : (
        <div className="ov-table-wrap">
          <table className="ov-table ov-deleted-chats__table">
            <thead>
              <tr>
                <th className="ov-table__name">{t("chat.trash.columns.name")}</th>
                <th className="ov-deleted-chats__mode">{t("chat.trash.columns.mode")}</th>
                <th>{t("chat.trash.columns.deleted")}</th>
                <th className="ov-deleted-chats__expires">{t("chat.trash.columns.removed")}</th>
                <th className="ov-deleted-chats__actions" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const name = chatName(row.chat);
                const deletedMs = Date.parse(row.chat.deletedAt);
                const expires = Number.isNaN(deletedMs)
                  ? ""
                  : new Date(deletedMs + RETENTION_MS).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    });
                return (
                  <tr key={row.key}>
                    <td className="ov-table__name">
                      <span className="ov-table__clip">{name}</span>
                      {row.count > 1 ? (
                        <span className="ov-table__scope">{t("chat.trash.branches", { count: row.count })}</span>
                      ) : null}
                    </td>
                    <td className="ov-deleted-chats__mode">
                      {t(MODE_LABEL_KEYS[row.chat.mode] ?? MODE_LABEL_KEYS.roleplay)}
                    </td>
                    {/* Dates, not counts: they start under their headings like the text columns (QC panel 6, p5-06). */}
                    <td>{formatRelativeContact(row.chat.deletedAt) ?? ""}</td>
                    <td className="ov-deleted-chats__expires">{expires}</td>
                    <td className="ov-deleted-chats__actions">
                      <button
                        type="button"
                        className="ov-btn"
                        disabled={busy}
                        onClick={() => onRestore(row)}
                        aria-label={t("chat.trash.restoreNamed", { name })}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        {t("chat.trash.restore")}
                      </button>
                      <button
                        type="button"
                        className="ov-icon-btn"
                        disabled={busy}
                        onClick={() => void onDeleteNow(row)}
                        title={t("chat.trash.deleteNow")}
                        aria-label={t("chat.trash.deleteNowNamed", { name })}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
