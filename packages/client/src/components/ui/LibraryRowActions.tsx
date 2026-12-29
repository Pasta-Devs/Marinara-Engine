import { useEffect, useRef, useState, type ComponentProps } from "react";
import { MessageCircle, MoreHorizontal, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useRowSwipe } from "../../hooks/use-row-swipe";
import { openRowMenu } from "../../lib/row-menu";
import { IconButton } from "./Button";
import { useUIStore } from "../../stores/ui.store";

/** One swipe tile. */
const TILE_WIDTH = 76;

/** The containing row is a relative group. Hidden buttons must not intercept clicks on the row. */
export function LibraryRowActions({ className, ...props }: ComponentProps<"div">) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [hasDelete, setHasDelete] = useState(false);
  const [hasChat, setHasChat] = useState(false);
  const { row, close } = useRowSwipe(ref, TILE_WIDTH * (1 + Number(hasChat) + Number(hasDelete)));
  const contextMenus = useUIStore((state) => state.contextMenusEnabled);
  useEffect(() => ref.current?.parentElement?.setAttribute("data-list-row", ""), []);
  // A row's own buttons (marked data-row-chat, data-row-delete) are what the swipe's Chat and Delete press.
  useEffect(() => {
    setHasChat(Boolean(ref.current?.querySelector("[data-row-chat]")));
    setHasDelete(Boolean(ref.current?.querySelector("[data-row-delete]")));
  }, [props.children]);
  return (
    <>
      <div
        ref={ref}
        data-row-actions=""
        className={cn(
          "pointer-events-none absolute right-2 top-1/2 z-10 flex w-auto -translate-y-1/2 items-center gap-0.5 rounded-(--mp-radius-control) bg-[var(--sidebar)] p-1 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity [@media(pointer:coarse)]:hidden",
          "group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:[&_button]:pointer-events-auto",
          // The right-click menu holds these. With context menus off in Settings, hover is the only way left.
          !contextMenus && "group-hover:opacity-100 group-hover:[&_button]:pointer-events-auto",
          className,
        )}
        {...props}
      />
      <IconButton
        label={t("ui.librarytoolbar.moreActions")}
        aria-haspopup="menu"
        className="absolute right-0.5 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center border-0! bg-transparent! [@media(pointer:coarse)]:flex [@media(pointer:fine)]:hidden!"
        onTouchStart={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          openRowMenu(event.currentTarget);
        }}
      >
        <MoreHorizontal className="h-4 w-4 shrink-0" />
      </IconButton>
      {row && (
        <div data-row-swipe-actions="">
          <button
            type="button"
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              close();
              openRowMenu(row);
            }}
          >
            <MoreHorizontal size="1.125rem" aria-hidden="true" />
            {t("ui.swipe.more")}
          </button>
          {hasChat && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(event) => {
                event.stopPropagation();
                close();
                ref.current?.querySelector<HTMLButtonElement>("[data-row-chat]")?.click();
              }}
            >
              <MessageCircle size="1.125rem" aria-hidden="true" />
              {t("ui.swipe.chat")}
            </button>
          )}
          {hasDelete && (
            <button
              type="button"
              tabIndex={-1}
              data-destructive=""
              onClick={(event) => {
                event.stopPropagation();
                close();
                ref.current?.querySelector<HTMLButtonElement>("[data-row-delete]")?.click();
              }}
            >
              <Trash2 size="1.125rem" aria-hidden="true" />
              {t("lorebook.editor.batch.delete")}
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function LibraryDeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <IconButton
      label={label}
      data-row-delete=""
      className="mari-library-row-action flex w-7 items-center justify-center max-md:w-6"
      onClick={(event) => {
        event.stopPropagation();
        onDelete();
      }}
    >
      <Trash2 className="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5" />
    </IconButton>
  );
}
