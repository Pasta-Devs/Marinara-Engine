import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LockKeyhole, MessagesSquare, Users, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useChats } from "../../hooks/use-chats";
import { storyThreads, type StoryThread } from "../../lib/story-phone";
import { cn } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";
import { Modal } from "../ui/Modal";
import type { StoryPhoneHistory } from "./StoryPhoneScope";

const control =
  "flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--foreground)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--foreground)]";

export function StoryPhone({
  chatId,
  messages,
  characterMap,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  start,
  onClose,
}: StoryPhoneHistory & { start: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: chats } = useChats({ refetchOnMount: false });
  const names = useMemo(() => new Map(chats?.map((chat) => [chat.id, chat.name?.trim()])), [chats]);
  const threads = useMemo(() => storyThreads(chatId, messages ?? []), [chatId, messages]);
  const [key, setKey] = useState(() =>
    start ? threads.find((item) => item.texts.some((text) => text.id === start))?.key : undefined,
  );
  const thread = threads.find((item) => item.key === key);
  const [anchor, setAnchor] = useState(start);
  const list = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const end = thread?.texts.at(-1)?.id;

  useLayoutEffect(() => {
    const scroller = list.current;
    if (!scroller) return;
    if (current.current) {
      // Open an oversized text at its first line. Keep the story behind the dialog in place.
      const here = current.current.getBoundingClientRect();
      scroller.scrollTop +=
        here.top - scroller.getBoundingClientRect().top - Math.max(0, (scroller.clientHeight - here.height) / 2);
    } else scroller.scrollTop = end ? scroller.scrollHeight : 0;
  }, [key, anchor, end]);

  function label(item: StoryThread) {
    const latest = item.texts.at(-1)!;
    return item.private ? latest.name : names.get(item.chatId) || latest.name;
  }

  function portrait(item: StoryThread) {
    const last = item.texts.at(-1)!;
    const person = last.characterId ? characterMap.get(last.characterId) : undefined;
    return (
      <Avatar
        src={person?.avatarUrl}
        crop={person?.avatarCrop}
        size="md"
        shape="circle"
        fallback={last.characterId ? last.name.trim().charAt(0).toUpperCase() : <Users size="1.125rem" aria-hidden />}
        fallbackFrameClassName="bg-[var(--primary)]/15 text-[var(--foreground)]"
      />
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t("roleplay.phone.title")}
      hideHeader
      opaque
      pullToClose={false}
      dataComponent="StoryPhone"
      initialFocusRef={close}
      width="max-w-[24rem]"
      panelClassName="h-[44rem] self-center overflow-hidden! rounded-[2.4rem]! border-[5px]! border-[color-mix(in_srgb,var(--foreground)_55%,var(--background))]! shadow-2xl max-sm:mb-[var(--mari-safe-area-inset-bottom,0px)] max-sm:max-h-[calc(100%-1rem-var(--mari-safe-area-inset-bottom,0px))]! max-sm:w-[calc(100%-1rem)]! max-sm:max-w-[24rem]! max-sm:pb-0!"
      contentClassName="flex flex-col overflow-hidden! p-0!"
    >
      <div className="flex min-h-0 flex-1 flex-col bg-[var(--background)] text-[var(--foreground)]">
        <div className="shrink-0 border-b border-[var(--border)] bg-[var(--card)] pb-2 pt-2">
          <div
            className="mx-auto flex h-4 w-20 items-center justify-center rounded-full bg-[var(--foreground)]/90"
            aria-hidden
          >
            <span className="h-1 w-8 rounded-full bg-[var(--background)]/40" />
          </div>
          <div className="mt-1 flex items-center gap-1 px-2">
            {thread ? (
              <>
                <button
                  type="button"
                  className={control}
                  aria-label={t("roleplay.phone.inbox")}
                  onClick={() => {
                    setKey(undefined);
                    setAnchor(null);
                    close.current?.focus();
                  }}
                >
                  <ChevronLeft size="1.5rem" aria-hidden />
                </button>
                {portrait(thread)}
              </>
            ) : (
              <MessagesSquare className="mx-3 shrink-0 text-[var(--foreground)]" size="1.3rem" aria-hidden />
            )}
            <div className="min-w-0 flex-1 px-1" aria-live="polite">
              <h2 className="truncate text-base font-semibold">{thread ? label(thread) : t("roleplay.phone.inbox")}</h2>
              <p className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                {thread?.private && <LockKeyhole size="0.75rem" aria-hidden />}
                {thread
                  ? t(thread.private ? "roleplay.phone.private" : "roleplay.phone.linked")
                  : t("roleplay.phone.subtitle")}
              </p>
            </div>
            <button
              type="button"
              ref={close}
              className={control}
              aria-label={t("roleplay.phone.close")}
              onClick={onClose}
            >
              <X size="1.2rem" aria-hidden />
            </button>
          </div>
        </div>
        <div
          ref={list}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-linear-to-b from-[var(--primary)]/5 to-transparent px-3 py-3"
          tabIndex={0}
          role="region"
          aria-label={thread ? label(thread) : t("roleplay.phone.inbox")}
        >
          {hasNextPage && (
            <button
              type="button"
              disabled={isFetchingNextPage}
              onClick={onLoadMore}
              className="mx-auto mb-2 flex min-h-11 items-center rounded-full bg-[var(--primary)]/10 px-4 text-sm text-[var(--foreground)] disabled:opacity-60"
            >
              {t(isFetchingNextPage ? "roleplay.phone.loading" : "roleplay.phone.earlier")}
            </button>
          )}
          {thread ? (
            <div className="space-y-3">
              {thread.texts.map((text) => (
                <div
                  key={text.id}
                  ref={text.id === anchor ? current : undefined}
                  className={cn("flex flex-col gap-1", text.sent ? "items-end" : "items-start")}
                >
                  <span className="mx-2 text-xs text-[var(--muted-foreground)]">
                    {text.sent ? t("roleplay.phone.you") : text.name}
                  </span>
                  <p
                    dir="auto"
                    className={cn(
                      "max-w-[88%] whitespace-pre-wrap rounded-[1.25rem] px-4 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere]",
                      text.sent
                        ? "rounded-br-md bg-[var(--primary)]/20 text-[var(--foreground)] ring-1 ring-inset ring-[var(--primary)]/20"
                        : "rounded-bl-md bg-[var(--secondary)] text-[var(--foreground)]",
                    )}
                  >
                    {text.text}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {threads.map((item) => {
                const last = item.texts.at(-1)!;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-4 text-start hover:bg-[var(--accent)] focus-visible:outline focus-visible:outline-[var(--foreground)]"
                    onClick={() => {
                      setAnchor(null);
                      setKey(item.key);
                      close.current?.focus();
                    }}
                  >
                    {portrait(item)}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{label(item)}</span>
                      <span className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
                        {item.private && <LockKeyhole size="0.75rem" aria-hidden />}
                        {t(item.private ? "roleplay.phone.private" : "roleplay.phone.linked")}
                      </span>
                      <span className="mt-1 block truncate text-sm text-[var(--muted-foreground)]">{last.text}</span>
                    </span>
                    <ChevronRight className="shrink-0 text-[var(--muted-foreground)]" size="1rem" aria-hidden />
                  </button>
                );
              })}
              {!threads.length && (
                <p className="px-5 py-10 text-center text-sm text-[var(--muted-foreground)]">
                  {t(hasNextPage ? "roleplay.phone.noRecent" : "roleplay.phone.empty")}
                </p>
              )}
            </div>
          )}
        </div>
        <div aria-hidden className="mx-auto my-3 h-1 w-24 shrink-0 rounded-full bg-[var(--foreground)]/35" />
      </div>
    </Modal>
  );
}
