// Game: Quick-Time Event Overlay
//
// Timed choice overlay for combat/chase scenes.
// GM emits [qte: action1 | action2, timer: 5s]
// Picking fast gives a bonus modifier; timing out sends a penalty.
import { useState, useEffect, useRef, useCallback } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import { GAME_SECTION_CLASS } from "../../lib/chat-widget-colors";
import { useTranslation as useUiTranslation } from "react-i18next";

interface QteAction {
  label: string;
}

interface GameQteOverlayProps {
  actions: QteAction[];
  timerSeconds: number;
  deadline: number;
  immediate?: boolean;
  onSelect: (action: string, timeRemaining: number) => void;
  onTimeout: () => void;
  onDismiss?: () => void;
}

export function GameQteOverlay({
  actions,
  timerSeconds,
  deadline,
  immediate = false,
  onSelect,
  onTimeout,
  onDismiss,
}: GameQteOverlayProps) {
  const { t: localizeUi } = useUiTranslation();
  const remaining = useCallback(() => Math.max(0, (deadline - Date.now()) / 1000), [deadline]);
  const [timeLeft, setTimeLeft] = useState(remaining);
  const [selected, setSelected] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const resolved = useRef(false);

  useEffect(() => {
    const tick = () => {
      if (resolved.current) return;
      const left = remaining();
      setTimeLeft(left);
      if (left <= 0) {
        resolved.current = true;
        onTimeout();
      }
    };
    tick();
    if (resolved.current) return;
    const interval = setInterval(tick, 50);
    return () => clearInterval(interval);
  }, [remaining, onTimeout]);

  const handleSelect = useCallback(
    (action: string, index: number) => {
      if (resolved.current) return;
      resolved.current = true;
      const left = remaining();
      if (left <= 0) return onTimeout();
      if (immediate) return onSelect(action, left);
      setSelected(index);
      setFlash(true);

      setTimeout(() => {
        onSelect(action, left);
      }, 400);
    },
    [remaining, onSelect, onTimeout, immediate],
  );

  const handleDismiss = useCallback(() => {
    if (resolved.current) return;
    resolved.current = true;
    onDismiss?.();
  }, [onDismiss]);

  const progress = (timeLeft / timerSeconds) * 100;
  const isUrgent = timeLeft < timerSeconds * 0.3;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center">
      {/* Dramatic overlay */}
      <div
        className={cn(
          "absolute inset-0 backdrop-blur-[2px] transition-colors duration-300",
          isUrgent ? "bg-red-950/75" : "bg-black/75",
          flash && "bg-white/30",
        )}
      />

      {/* Screen edge pulse */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 border-4 transition-all duration-200",
          isUrgent ? "animate-pulse border-red-500/60" : "border-amber-400/30",
        )}
      />

      <div
        data-game-section="qte"
        className={cn(
          GAME_SECTION_CLASS,
          "relative z-10 w-full max-w-lg rounded-lg border border-white/20 bg-black/80 px-5 py-5 shadow-2xl shadow-black/60 ring-1 ring-amber-300/30 backdrop-blur-md",
        )}
      >
        {onDismiss && (
          <button
            type="button"
            onClick={handleDismiss}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-white/55 transition-colors hover:bg-white/10 hover:text-white"
            title={localizeUi("ui.game.gameqteoverlay.closeQuickTimeEvent")}
            aria-label={localizeUi("ui.game.gameqteoverlay.closeQuickTimeEvent")}
          >
            <X size="1rem" />
          </button>
        )}

        {/* Timer bar */}
        <div className="mb-4 overflow-hidden rounded-full bg-white/20 ring-1 ring-white/15">
          <div
            className={cn("h-2 rounded-full transition-all duration-100", isUrgent ? "bg-red-500" : "bg-amber-400")}
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Timer text */}
        <div className="mb-3 text-center">
          <span
            className={cn(
              "font-mono text-2xl font-bold tabular-nums",
              isUrgent ? "text-red-400 animate-pulse" : "text-amber-300",
            )}
          >
            {timeLeft.toFixed(1)}
            {localizeUi("ui.noodle.stageprofileview.s")}
          </span>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-white/60">
            {localizeUi("ui.game.gameqteoverlay.reactQuickly")}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap justify-center gap-3">
          {actions.map((action, i) => (
            <button
              key={i}
              onClick={() => handleSelect(action.label, i)}
              disabled={selected !== null}
              className={cn(
                "relative overflow-hidden rounded-xl border-2 px-6 py-3 text-sm font-bold uppercase tracking-wide transition-all duration-150",
                selected === i
                  ? "scale-110 border-[var(--primary)] bg-[var(--primary)]/30 text-white ring-4 ring-[var(--primary)]/40"
                  : selected !== null
                    ? "scale-90 border-white/5 bg-white/5 text-white/20 opacity-30"
                    : "border-amber-300/50 bg-white/15 text-white shadow-lg shadow-black/30 hover:scale-105 hover:border-amber-300 hover:bg-amber-400/25 active:scale-95",
              )}
            >
              {action.label}

              {/* Key hint */}
              <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[0.5rem] font-mono text-white/50">
                {i + 1}
              </span>
            </button>
          ))}
        </div>

        {/* Bonus indicator */}
        {selected !== null && timeLeft > 0 && (
          <div className="mt-3 text-center">
            <span className="text-xs font-semibold text-emerald-400">
              {localizeUi("ui.game.gameqteoverlay.quickReflexes")}
              {Math.ceil(timeLeft)} {localizeUi("ui.game.gameqteoverlay.bonus")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
