import { useEffect, useRef } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { findScrollParent } from "../../lib/panel-virtual-list";
import { Button } from "../ui/Button";

/** Calls onLoadMore when the returned sentinel nears the end of its scroll container. */
function useLoadMoreWhenNear(onLoadMore: () => void, disabled: boolean) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  });
  // A new observer per `disabled` change reports the current state, so a short list keeps
  // loading after each page instead of waiting for another scroll.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || disabled) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) onLoadMoreRef.current();
      },
      { root: findScrollParent(node), rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [disabled]);
  return sentinelRef;
}

interface PanelPagingFooterProps {
  /** No loaded row is on screen (a filter or folders hide them all), so no virtual list asks for the next page. */
  empty: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  onLoadMore: () => void;
}

/** The end of a paged library list: placeholders while the next page loads, and a retry after a failed one. */
export function PanelPagingFooter({
  empty,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore,
}: PanelPagingFooterProps) {
  const { t } = useUiTranslation();
  const sentinelRef = useLoadMoreWhenNear(onLoadMore, !empty || isFetchingNextPage || isFetchNextPageError);
  return (
    <>
      <div ref={sentinelRef} aria-hidden className="h-px" />
      {isFetchingNextPage ? (
        <div role="status" aria-label={t("ui.ui.panelstates.loading")}>
          {[0, 1, 2].map((row) => (
            <div key={row} aria-hidden className="flex h-16 items-center gap-2.5 px-2.5">
              <div className="shimmer h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="shimmer h-3 w-3/5 rounded-md" />
                <div className="shimmer h-2.5 w-2/5 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        isFetchNextPageError && (
          <div role="alert" className="flex flex-col items-center gap-2 px-3 py-4 text-center">
            <p className="text-xs text-[var(--muted-foreground)]">{t("panels.paging.failed")}</p>
            <Button onClick={onLoadMore} variant="chip" className="min-h-11 px-4 text-xs">
              {t("panels.paging.retry")}
            </Button>
          </div>
        )
      )}
    </>
  );
}
