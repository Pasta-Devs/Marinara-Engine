// ──────────────────────────────────────────────
// UI overhaul, phones: "2 / 3" under the latest reply once it has swipes
//
// Phones show no swipe arrows on messages (all actions live in the long-press
// sheet), so this quiet line is the only sign that the reply can be swiped and
// which version is showing (panel 3, PP4). It looks like a control, so a tap
// opens the same sheet a hold does, where the swipes are (QC Nov 21, MOB4).
// ──────────────────────────────────────────────
import { ChevronLeft, ChevronRight, MoreHorizontal, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";

export function SwipeCountChip({ index, count, onOpen }: { index: number; count: number; onOpen?: () => void }) {
  const { t } = useTranslation();
  if (count < 2) return null;
  const current = Math.min(Math.max(index, 0), count - 1) + 1;
  const label = t("ui.overhaul.swipechip.replyOfCount", { current, count });
  const content = (
    <>
      <ChevronLeft size={12} aria-hidden="true" className={current === 1 ? "is-off" : undefined} />
      <span>
        {current} / {count}
      </span>
      <ChevronRight size={12} aria-hidden="true" />
    </>
  );
  if (!onOpen) {
    return (
      <div className="ov-swipe-chip" role="status" aria-label={label}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      className="ov-swipe-chip ov-swipe-chip--button"
      aria-label={t("ui.overhaul.swipechip.openReplyOfCount", { current, count })}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      {content}
    </button>
  );
}

/**
 * Phones and tablets: the bar under the newest reply. Regenerate, the swipe arrows (from the first reply when
 * "Show swipe arrows from the first reply" is on, as on a computer) and ⋯, which opens the same sheet a hold does.
 * A screen reader's double-tap is a click, so these keep every message action one tap away without the hold
 * (QC p2-15, p5-26, p7-09).
 */
export function TouchReplyBar({
  index,
  count,
  showSwipes,
  busy,
  onSetSwipe,
  onCreateSwipe,
  onRegenerate,
  onMore,
  who,
}: {
  /** Whose reply this is ("Wren, 9:13 PM"): the buttons name it, as the computer's message buttons do. */
  who?: string;
  index: number;
  count: number;
  /** The arrows show once there are two versions, or from the first reply with the setting on. */
  showSwipes: boolean;
  /** A reply is generating: the arrows and Regenerate wait. */
  busy?: boolean;
  onSetSwipe: (index: number) => void;
  onCreateSwipe?: () => void;
  onRegenerate?: () => void;
  onMore: () => void;
}) {
  const { t } = useTranslation();
  const total = Math.max(1, count);
  const current = Math.min(Math.max(index, 0), total - 1);
  const atLast = current >= total - 1;
  const named = (action: string) => (who ? t("ui.overhaul.ovrpmessagefooter.actionFor", { action, who }) : action);
  const nextLabel = atLast
    ? t("ui.overhaul.ovrpmessagefooter.generateAnotherSwipe")
    : t("ui.chat.swipejumpcontrol.nextSwipe");
  return (
    <div
      className="ov-touch-reply"
      role="group"
      aria-label={t("ui.overhaul.swipechip.replyOfCount", { current: current + 1, count: total })}
    >
      {onRegenerate ? (
        <button
          type="button"
          className="ov-rpf__btn is-accent"
          aria-label={named(t("ui.agents.secretplotpanel.regenerate"))}
          disabled={busy}
          onClick={onRegenerate}
        >
          <RefreshCw size={14} aria-hidden="true" />
        </button>
      ) : null}
      {showSwipes ? (
        <span className="ov-rpf__swipes">
          <button
            type="button"
            aria-label={t("ui.chat.swipejumpcontrol.previousSwipe")}
            disabled={busy || current <= 0}
            onClick={() => onSetSwipe(current - 1)}
          >
            <ChevronLeft size={15} aria-hidden="true" />
          </button>
          <span className="ov-touch-reply__count" aria-hidden="true">
            {current + 1} / {total}
          </span>
          <button
            type="button"
            aria-label={nextLabel}
            disabled={busy || (atLast && !onCreateSwipe)}
            onClick={() => (atLast ? onCreateSwipe?.() : onSetSwipe(current + 1))}
          >
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </span>
      ) : null}
      <button
        type="button"
        className="ov-rpf__btn"
        aria-label={named(t("ui.overhaul.ovrpmessagefooter.messageActions"))}
        aria-haspopup="dialog"
        onClick={onMore}
      >
        <MoreHorizontal size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
