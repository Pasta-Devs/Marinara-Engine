import { useLayoutEffect, useState, type ReactNode } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useChatStore } from "../../stores/chat.store";

/**
 * Why a reply is held back: packages that are still starting, or a rate limit, with the seconds counted down, in place of the words that stand there
 * while it is not (`children`). `role="timer"` keeps a screen reader from reading out every second.
 */
export function RateLimitPause({ children = null, className }: { children?: ReactNode; className?: string }) {
  const { t: localizeUi, i18n } = useUiTranslation();
  const pause = useChatStore((s) => (typeof s.generationPhase === "object" ? s.generationPhase : null));
  const [seconds, setSeconds] = useState(0);

  // Before the first paint, or a new pause would show the old seconds for one frame.
  useLayoutEffect(() => {
    if (!pause || pause.reason === "packages") return;
    const count = () => {
      const left = Math.max(0, Math.ceil((pause.resumesAt - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) window.clearInterval(timer);
    };
    const timer = window.setInterval(count, 1000);
    count();
    return () => window.clearInterval(timer);
  }, [pause]);

  if (pause?.reason === "packages") {
    return (
      <span role="status" className={className}>
        {localizeUi("generation.packagesStarting", {
          names: new Intl.ListFormat(i18n.language).format(pause.names),
        })}
      </span>
    );
  }
  if (!pause || seconds === 0) return children;
  return (
    <span role="timer" className={className}>
      {pause.reason === "throttled"
        ? localizeUi("generation.rateLimit.pacing", { seconds })
        : localizeUi("generation.rateLimit.retrying", {
            seconds,
            attempt: pause.attempt,
            maxAttempts: pause.maxAttempts,
          })}
    </span>
  );
}
