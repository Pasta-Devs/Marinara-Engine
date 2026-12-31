import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ChevronUp } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { isInMessagePopover } from "../../lib/message-controls";
import { Spinner } from "../ui/Spinner";
import { HISTORY_PAGER_BUTTON_CLASS } from "./TranscriptWindowControls";

/** How many older pages a chat fetches by itself before it asks for a harder pull (see #4703). */
const AUTO_PAGES = 2;
/** Finger travel, and summed wheel distance, that fill the ring. */
const TOUCH_PULL_PX = 110;
const WHEEL_PULL_PX = 260;
/** A wheel that rests this long starts a new gesture, so the momentum of a fling never counts as a pull. */
const WHEEL_REST_MS = 160;

interface HistoryPullLoaderProps {
  scrollRef: RefObject<HTMLDivElement | null>;
  /** Loaded messages not drawn yet. They are revealed before anything is fetched. */
  hiddenCount: number;
  hasNextPage: boolean;
  /** How many pages are loaded. It grows when an older page arrives. */
  pageCount: number;
  isFetching: boolean;
  /** The last older page failed. Read from the query: a live reply can change the count in the same render. */
  isError: boolean;
  /** Reveals `step` hidden messages (a default step when omitted), or fetches the next older page. */
  onLoad: (step?: number) => void;
}

/**
 * The top of a transcript. Reaching it loads the first older pages by itself; after that a second push past the top
 * fills a ring and loads. The button stays for mouse and keyboard. Mount it with `key={chatId}`.
 */
export function HistoryPullLoader(props: HistoryPullLoaderProps) {
  const { scrollRef, hiddenCount, hasNextPage, pageCount, isFetching, isError } = props;
  const { t } = useUiTranslation();
  const [pull, setPull] = useState(0);
  const latest = useRef(props);
  latest.current = props;
  const autoPages = useRef(0);
  const awaitingPage = useRef(false);
  // The message the reader was on when a fetch started.
  const startedAt = useRef<Element | null>(null);
  // The first message on screen before a reveal, so the reader stays on it.
  const anchor = useRef<{ node: Element; top: number } | null>(null);
  const available = hasNextPage || hiddenCount > 0;

  // The first message the reader can see, which is not always the first one drawn.
  const firstVisible = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return null;
    const top = scroller.getBoundingClientRect().top;
    const node = Array.from(scroller.querySelectorAll("[data-message-id]")).find(
      (row) => row.getBoundingClientRect().bottom > top,
    );
    return node ? { node, top: node.getBoundingClientRect().top } : null;
  }, [scrollRef]);

  const load = useCallback(
    (step?: number) => {
      const { isFetching: busy, hiddenCount: hidden, onLoad } = latest.current;
      if (busy) return;
      setPull(0);
      if (hidden > 0) {
        anchor.current = firstVisible();
      } else {
        awaitingPage.current = true;
        startedAt.current = firstVisible()?.node ?? null;
      }
      onLoad(step);
    },
    [firstVisible],
  );

  useLayoutEffect(() => {
    const held = anchor.current;
    if (!held || !scrollRef.current) return;
    anchor.current = null;
    if (held.node.isConnected) scrollRef.current.scrollTop += held.node.getBoundingClientRect().top - held.top;
  }, [hiddenCount, scrollRef]);

  useEffect(() => {
    if (isFetching || !awaitingPage.current) return;
    awaitingPage.current = false;
    const scroller = scrollRef.current;
    // A fetch starts with nothing hidden, so what is hidden now is what it brought. Counting the loaded messages
    // instead would be off when one is deleted or a reply lands meanwhile.
    const { hiddenCount: brought, isError: failed } = latest.current;
    if (failed || brought <= 0 || !scroller) return;
    // Past the render window the new page arrives hidden: draw all of it, so one pull is enough. A reader who has
    // gone back down is left where they are.
    const from = startedAt.current;
    const left =
      from?.isConnected &&
      scroller.getBoundingClientRect().top - from.getBoundingClientRect().top > scroller.clientHeight;
    if (!left) load(brought);
    // A quick answer on a busy device arrives before `isFetching` was ever drawn as true. Then only the page count or
    // the error changes.
  }, [isFetching, pageCount, isError, load, scrollRef]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !available) return;
    let lastTop = scroller.scrollTop;
    let lastWheel = 0;
    let armed = false;
    let progress = 0;
    let touchStart: { x: number; y: number } | null = null;
    let release: ReturnType<typeof setTimeout> | undefined;
    const show = (value: number) => {
      progress = Math.max(0, Math.min(1, value));
      setPull(progress);
    };
    const finish = () => {
      if (progress >= 1) load();
      progress = 0;
      setPull(0);
    };
    const onScroll = () => {
      const goingUp = scroller.scrollTop < lastTop;
      lastTop = scroller.scrollTop;
      const { isFetching: busy, hiddenCount: hidden } = latest.current;
      if (!goingUp || scroller.scrollTop > 8 || busy || hidden > 0) return;
      if (autoPages.current >= AUTO_PAGES || awaitingPage.current) return;
      autoPages.current += 1;
      load();
    };
    const onWheel = (event: WheelEvent) => {
      const fresh = event.timeStamp - lastWheel > WHEEL_REST_MS;
      lastWheel = event.timeStamp;
      if (latest.current.isFetching) return;
      if (fresh) armed = scroller.scrollTop <= 0;
      // Once the reader leaves the top, the wheel only scrolls again.
      if (scroller.scrollTop > 0) armed = false;
      if (!armed || event.ctrlKey || (event.deltaY >= 0 && progress === 0)) return;
      // Sideways gestures and boxes that scroll by themselves (tables, the message editor) keep theirs.
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || inNestedScroller(event.target)) return;
      event.preventDefault();
      // Firefox reports lines, not pixels.
      const delta = event.deltaMode === 1 ? event.deltaY * 32 : event.deltaY;
      show(progress - delta / WHEEL_PULL_PX);
      clearTimeout(release);
      release = setTimeout(finish, 180);
    };
    const inNestedScroller = (target: EventTarget | null) => {
      if (isInMessagePopover(target)) return true;
      for (let node = target as Element | null; node && node !== scroller; node = node.parentElement) {
        if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return true;
      }
      return false;
    };
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const pulls = event.touches.length === 1 && scroller.scrollTop <= 0 && !inNestedScroller(event.target);
      touchStart = pulls && touch ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const onTouchMove = (event: TouchEvent) => {
      if (touchStart === null || latest.current.isFetching) return;
      const travel = event.touches[0]!.clientY - touchStart.y;
      // A sideways swipe is not a pull.
      if (progress === 0 && Math.abs(event.touches[0]!.clientX - touchStart.x) > Math.abs(travel)) {
        touchStart = null;
        return;
      }
      if (travel <= 0 && progress === 0) return;
      if (event.cancelable) event.preventDefault();
      show(travel / TOUCH_PULL_PX);
    };
    const onTouchEnd = () => {
      if (touchStart === null) return;
      touchStart = null;
      finish();
    };
    // The browser took the gesture over, so nothing was released: empty the ring without loading.
    const onTouchCancel = () => {
      touchStart = null;
      show(0);
    };
    // The browser's own pull-to-refresh must not take the same drag.
    const overscroll = scroller.style.overscrollBehaviorY;
    scroller.style.overscrollBehaviorY = "contain";
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("wheel", onWheel, { passive: false });
    scroller.addEventListener("touchstart", onTouchStart, { passive: true });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd);
    scroller.addEventListener("touchcancel", onTouchCancel);
    return () => {
      clearTimeout(release);
      scroller.style.overscrollBehaviorY = overscroll;
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("wheel", onWheel);
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [available, load, scrollRef]);

  if (!available) return null;
  return (
    <div className="mari-chat-load-more flex flex-col items-center px-3 py-3" style={{ paddingTop: 12 + pull * 32 }}>
      <button type="button" onClick={() => load()} disabled={isFetching} className={HISTORY_PAGER_BUTTON_CLASS}>
        {isFetching ? (
          <Spinner size="sm" />
        ) : pull > 0 ? (
          <span
            aria-hidden
            className="h-3.5 w-3.5 rounded-full [mask:radial-gradient(circle,#0000_4px,#000_5px)]"
            style={{ background: `conic-gradient(currentColor ${pull}turn, transparent 0)` }}
          />
        ) : (
          <ChevronUp size="0.75rem" />
        )}
        {pull >= 1
          ? t("chat.history.release")
          : pull > 0
            ? t("chat.history.keepPulling")
            : isError && !isFetching
              ? t("chat.history.retry")
              : t("ui.chat.chatroleplaysurface.loadMore")}
      </button>
      {isFetching && (
        <div aria-hidden className="mt-4 flex w-full max-w-6xl flex-col gap-5 px-1">
          {["w-4/5", "w-3/5", "w-11/12"].map((width) => (
            <div key={width} className="flex gap-3">
              <div className="shimmer h-10 w-10 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-1">
                <div className="shimmer h-3 w-28 rounded-md" />
                <div className={`shimmer h-3 rounded-md ${width}`} />
                <div className="shimmer h-3 w-2/5 rounded-md" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
