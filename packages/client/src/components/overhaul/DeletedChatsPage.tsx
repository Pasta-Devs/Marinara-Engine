// ──────────────────────────────────────────────
// UI overhaul: Recently deleted (QC panel 4 #1; Library items QC panel 7 p2-01)
//
// A deleted chat, character, persona, lorebook or preset waits here for 30 days, like a deleted message in a chat's
// Trash, then the server removes it for good. One row per delete: the branches deleted together come back together.
// Opened from the chat list's tools, Settings > Data and search (everything), and from each Library section (that
// section's items).
// ──────────────────────────────────────────────
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useMutation, useQuery } from "@tanstack/react-query";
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
import {
  emptyLibraryTrash,
  fetchLibraryTrash,
  libraryTrashKeys,
  purgeLibraryItem,
  refreshAfterLibraryTrashChange,
  restoreLibraryItem,
  type LibraryTrashItem,
} from "../../lib/library-trash";
import { formatRelativeContact } from "../../lib/relative-time";
import { ToolbarSelect } from "./ToolbarSelect";
import { useRecentlyDeletedFilter, type RecentlyDeletedFilter } from "./recently-deleted-filter";

const MODE_LABEL_KEYS = {
  conversation: "home.recentChats.mode.conversation",
  roleplay: "home.recentChats.mode.roleplay",
  game: "home.recentChats.mode.game",
} as const;

const RETENTION_MS = MESSAGE_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

type ChatTrashRow = { key: string; chat: DeletedChat; count: number };

type TrashRow =
  | { key: string; type: "chat"; name: string; deletedAt: string; chatRow: ChatTrashRow }
  | { key: string; type: "item"; name: string; deletedAt: string; item: LibraryTrashItem };

/** Branches deleted together (one group, one delete time) are one row, named after the oldest of them. */
export function groupDeletedChats(chats: readonly DeletedChat[]): ChatTrashRow[] {
  const rows = new Map<string, ChatTrashRow>();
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

const FILTERS: readonly RecentlyDeletedFilter[] = ["all", "chat", "character", "persona", "lorebook", "preset"];

export function DeletedChatsPage() {
  const { t } = useTranslation();
  const filter = useRecentlyDeletedFilter((state) => state.filter);
  const setFilter = useRecentlyDeletedFilter((state) => state.setFilter);
  const deleted = useDeletedChats();
  const items = useQuery({ queryKey: libraryTrashKeys.all, queryFn: fetchLibraryTrash, staleTime: 0 });
  const restore = useRestoreDeletedChat();
  const purge = usePurgeDeletedChat();
  const emptyTrash = useEmptyChatTrash();
  const restoreItem = useMutation({
    mutationFn: (item: LibraryTrashItem) => restoreLibraryItem(item.kind, item.id),
    onSettled: refreshAfterLibraryTrashChange,
  });
  const purgeItem = useMutation({
    mutationFn: (item: LibraryTrashItem) => purgeLibraryItem(item.kind, item.id),
    onSettled: refreshAfterLibraryTrashChange,
  });
  const emptyItems = useMutation({ mutationFn: emptyLibraryTrash, onSettled: refreshAfterLibraryTrashChange });

  const rows = useMemo(() => {
    const all: TrashRow[] = [
      ...groupDeletedChats(deleted.data ?? []).map((chatRow): TrashRow => ({
        key: `chat:${chatRow.key}`,
        type: "chat",
        name: chatName(chatRow.chat),
        deletedAt: chatRow.chat.deletedAt,
        chatRow,
      })),
      ...(items.data ?? []).map((item): TrashRow => ({
        key: `${item.kind}:${item.id}`,
        type: "item",
        name: item.name,
        deletedAt: item.deletedAt,
        item,
      })),
    ];
    return all
      .filter((row) => filter === "all" || (row.type === "chat" ? filter === "chat" : row.item.kind === filter))
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }, [deleted.data, filter, items.data]);
  const busy =
    restore.isPending ||
    purge.isPending ||
    emptyTrash.isPending ||
    restoreItem.isPending ||
    purgeItem.isPending ||
    emptyItems.isPending;
  const loading =
    deleted.isPending || items.isPending || ((deleted.isFetching || items.isFetching) && rows.length === 0);

  const typeLabel = (row: TrashRow) =>
    row.type === "chat"
      ? t("libraryTrash.chatType", { mode: t(MODE_LABEL_KEYS[row.chatRow.chat.mode] ?? MODE_LABEL_KEYS.roleplay) })
      : t(`libraryTrash.kind.${row.item.kind}`);

  const onRestore = (row: TrashRow) => {
    const done = {
      onSuccess: () => toast.success(t("chat.trash.restored", { name: row.name })),
      onError: () => toast.error(t(row.type === "chat" ? "chat.trash.restoreFailed" : "libraryTrash.restoreFailed")),
    };
    if (row.type === "chat") restore.mutate(row.chatRow.chat, done);
    else restoreItem.mutate(row.item, done);
  };

  const onDeleteNow = async (row: TrashRow) => {
    const confirmed = await showConfirmDialog({
      title: t("chat.trash.deleteNowConfirmTitle"),
      message: t(row.type === "chat" ? "chat.trash.deleteNowConfirm" : "libraryTrash.deleteNowConfirm", {
        name: row.name,
      }),
      confirmLabel: t("chat.trash.deleteNow"),
      tone: "destructive",
    });
    if (!confirmed) return;
    if (row.type === "chat")
      purge.mutate(row.chatRow.chat, { onError: () => toast.error(t("chat.trash.deleteFailed")) });
    else purgeItem.mutate(row.item, { onError: () => toast.error(t("libraryTrash.deleteFailed")) });
  };

  const onEmpty = async () => {
    const count = rows.length;
    if (count === 0) return;
    const confirmed = await showConfirmDialog({
      title: t("chat.trash.emptyConfirmTitle"),
      message: t("libraryTrash.emptyConfirm", { count }),
      confirmLabel: t("chat.trash.emptyTrash"),
      tone: "destructive",
    });
    if (!confirmed) return;
    const failed = () => toast.error(t("libraryTrash.deleteFailed"));
    if (filter === "all") {
      emptyTrash.mutate(undefined, { onError: failed });
      emptyItems.mutate(undefined, { onError: failed });
    } else if (filter === "chat") {
      emptyTrash.mutate(undefined, { onError: failed });
    } else {
      // Only the section's own items: one by one, so the rest of Recently deleted stays.
      void Promise.allSettled(
        rows.flatMap((row) => (row.type === "item" ? [purgeLibraryItem(row.item.kind, row.item.id)] : [])),
      ).then((results) => {
        refreshAfterLibraryTrashChange();
        if (results.some((result) => result.status === "rejected")) failed();
      });
    }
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
      <p className="ov-deleted-chats__note">{t("libraryTrash.description")}</p>
      <div className="ov-deleted-chats__filter">
        <ToolbarSelect<RecentlyDeletedFilter>
          value={filter}
          onChange={setFilter}
          label={t("libraryTrash.show")}
          options={FILTERS.map((value) => ({ value, label: t(`libraryTrash.filter.${value}`) }))}
        />
      </div>
      {deleted.isError && items.isError ? (
        <p className="ov-list__empty">{t("chat.trash.loadFailed")}</p>
      ) : loading ? (
        // Still asking the server: "Nothing here." flashed here before the list came in (QC Dec 6, p1-02).
        <p className="ov-list__empty" role="status">
          {t("libraryTrash.loading")}
        </p>
      ) : rows.length === 0 ? (
        <p className="ov-list__empty">{t(filter === "chat" ? "chat.trash.empty" : "libraryTrash.empty")}</p>
      ) : (
        <div className="ov-table-wrap">
          <table className="ov-table ov-deleted-chats__table">
            <thead>
              <tr>
                <th className="ov-table__name">{t("chat.trash.columns.name")}</th>
                <th className="ov-deleted-chats__mode">{t("libraryTrash.columns.type")}</th>
                <th>{t("chat.trash.columns.deleted")}</th>
                <th className="ov-deleted-chats__expires">{t("chat.trash.columns.removed")}</th>
                <th className="ov-deleted-chats__actions" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const deletedMs = Date.parse(row.deletedAt);
                const expires = Number.isNaN(deletedMs)
                  ? ""
                  : new Date(deletedMs + RETENTION_MS).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    });
                const type = typeLabel(row);
                return (
                  <tr key={row.key} data-trash-kind={row.type === "chat" ? "chat" : row.item.kind}>
                    <td className="ov-table__name">
                      <span className="ov-table__clip">{row.name}</span>
                      {row.type === "chat" && row.chatRow.count > 1 ? (
                        <span className="ov-table__scope">
                          {t("chat.trash.branches", { count: row.chatRow.count })}
                        </span>
                      ) : null}
                      {/* Phones hide the Type column; the row still says what it is. */}
                      <span className="ov-table__scope ov-deleted-chats__type-inline">{type}</span>
                    </td>
                    <td className="ov-deleted-chats__mode">{type}</td>
                    {/* Dates, not counts: they start under their headings like the text columns (QC panel 6, p5-06). */}
                    <td>{formatRelativeContact(row.deletedAt) ?? ""}</td>
                    <td className="ov-deleted-chats__expires">{expires}</td>
                    <td className="ov-deleted-chats__actions">
                      <button
                        type="button"
                        className="ov-btn"
                        disabled={busy}
                        onClick={() => onRestore(row)}
                        aria-label={t("chat.trash.restoreNamed", { name: row.name })}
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
                        aria-label={t("chat.trash.deleteNowNamed", { name: row.name })}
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
