import { cn } from "../../lib/utils";
import { translate } from "../../localization/i18n";

type PendingTypingDotsProps = {
  className?: string;
  dotClassName?: string;
  /** What a screen reader hears; null where the words beside the dots already say it. */
  label?: string | null;
  small?: boolean;
  /** Words show beside the dots already, so they need no motion. */
  still?: boolean;
};

/** Three dots for a reply that has no words yet. Their motion is in globals.css (mari-waiting-dots). */
export function PendingTypingDots({
  className,
  dotClassName,
  label = translate("ui.chat.pendingtypingdots.waitingForReply"),
  small = false,
  still = false,
}: PendingTypingDotsProps) {
  const sizeClass = small ? "h-1.5 w-1.5" : "h-2 w-2";

  return (
    <div
      className={cn("mari-pending-typing-dots flex items-center gap-1", className)}
      data-still={still || undefined}
      {...(label === null ? { "aria-hidden": true } : { role: "status", "aria-label": label })}
    >
      <span className={cn(sizeClass, "rounded-full opacity-45", dotClassName)} />
      <span className={cn(sizeClass, "rounded-full opacity-65", dotClassName)} />
      <span className={cn(sizeClass, "rounded-full opacity-85", dotClassName)} />
    </div>
  );
}
