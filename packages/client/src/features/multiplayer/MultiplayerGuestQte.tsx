import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import type { MultiplayerGameState } from "@marinara-engine/shared";
import { ChallengeResult, type ChallengeProps, challengeButton } from "./MultiplayerGuestChallenges";

type Qte = NonNullable<NonNullable<MultiplayerGameState["adventure"]>["qte"]>;

/** Match GameSurface's modifier and tag. Polling must not restart a player's timer,
 * and a tag from a peer must never submit a message on its own. */
export function MultiplayerGuestQte({ qte, labels, disabled, onResult }: ChallengeProps & { qte: Qte }) {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(qte.timer);
  const [choice, setChoice] = useState<{ action: string; bonus: number } | null>(null);
  useEffect(() => {
    if (deadline === null || choice) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, (deadline - performance.now()) / 1000);
      setRemaining(left);
      if (!left) window.clearInterval(timer);
    }, 50);
    return () => window.clearInterval(timer);
  }, [choice, deadline]);
  function choose(action: string) {
    if (deadline === null || choice) return;
    const bonus = Math.min(5, Math.ceil((deadline - performance.now()) / 1000));
    if (bonus > 0) setChoice({ action, bonus });
    else setRemaining(0);
  }
  return (
    <section
      aria-label={labels.gameQte}
      className="mx-auto mt-4 max-w-prose space-y-3 border-l-2 border-[var(--primary)] pl-3 text-sm"
    >
      <h2 className="flex items-center gap-2 font-semibold">
        <Timer size={16} aria-hidden="true" />
        {labels.gameQte}
      </h2>
      {deadline === null ? (
        <button
          type="button"
          className={challengeButton}
          disabled={disabled}
          onClick={() => setDeadline(performance.now() + qte.timer * 1000)}
        >
          {labels.gameQteStart.replace("{{seconds}}", String(qte.timer))}
        </button>
      ) : choice || !remaining ? (
        <ChallengeResult
          labels={labels}
          disabled={disabled}
          onResult={onResult}
          result={
            choice
              ? labels.gameQteBonus
                  .replace("{{bonus}}", String(choice.bonus))
                  .replace("{{action}}", () => choice.action)
              : labels.gameQteTimedOut
          }
          tag={
            choice
              ? `[qte_result: status="success" modifier="+${choice.bonus}"]`
              : '[qte_result: status="fail" modifier="-5"]'
          }
        />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <progress
              aria-label={labels.gameQte}
              max={qte.timer}
              value={remaining}
              className="h-2 w-full accent-[var(--primary)]"
            />
            <span className="shrink-0 tabular-nums">
              {labels.gameSeconds.replace("{{seconds}}", remaining.toFixed(1))}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {qte.actions.map((action, i) => (
              <button
                key={i}
                type="button"
                disabled={disabled}
                className={challengeButton}
                onClick={() => choose(action)}
              >
                {action}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
