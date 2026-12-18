import { useEffect, useState } from "react";
import { Check, Gamepad2, KeyRound, LayoutGrid } from "lucide-react";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";

export interface ChallengeProps {
  labels: MultiplayerGuestLabels;
  disabled: boolean;
  onResult: (text: string) => Promise<boolean>;
}

export const challengeButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:bg-[var(--accent)] aria-pressed:bg-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:opacity-50 [overflow-wrap:anywhere]";

/** A local challenge produces an attributed action for the GM, never an authoritative roll. */
export function ChallengeResult({
  labels,
  disabled,
  onResult,
  result,
  tag,
}: ChallengeProps & { result: string; tag?: string }) {
  const [submitted, setSubmitted] = useState(false);
  const text = labels.gameChallengeReport.replace("{{result}}", () => result);
  return (
    <div className="space-y-2">
      <p role="status" className="font-medium [overflow-wrap:anywhere]">
        {text}
      </p>
      <button
        type="button"
        className={challengeButton}
        disabled={disabled || submitted}
        onClick={async () => setSubmitted(await onResult(tag ? text + " " + tag : text))}
      >
        {submitted ? labels.actionSubmitted : labels.gameChallengeSubmit}
      </button>
    </div>
  );
}

type Props = ChallengeProps & { roundId: string };

function MatchRunes({ roundId, ...props }: Props) {
  const { labels } = props;
  // The host's round ID is common to the party. A poll or reconnect deals the same board.
  const [tiles] = useState(() => {
    const deck = ["✦", "◇", "☽", "♧", "✦", "◇", "☽", "♧"];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = roundId.charCodeAt(roundId.length - i) % (i + 1);
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    return deck;
  });
  const [shown, setShown] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [tries, setTries] = useState(0);
  function flip(i: number) {
    if (shown.length !== 1) return setShown([i]);
    const pair = [...shown, i];
    setTries(tries + 1);
    if (tiles[shown[0]!] === tiles[i]) {
      setMatched([...matched, ...pair]);
      setShown([]);
    } else setShown(pair);
  }
  if (matched.length === tiles.length)
    return <ChallengeResult {...props} result={labels.gamePairResult.replace("{{count}}", String(tries))} />;
  return (
    <>
      <p>{labels.gamePairsHelp}</p>
      <div className="grid max-w-xs grid-cols-4 gap-2">
        {tiles.map((rune, i) => {
          const visible = shown.includes(i) || matched.includes(i);
          return (
            <button
              type="button"
              key={i}
              className={challengeButton + " aspect-square !text-2xl aria-pressed:!opacity-100"}
              aria-label={labels.gamePairTile.replace("{{number}}", String(i + 1)) + (visible ? " · " + rune : "")}
              aria-pressed={visible}
              disabled={props.disabled || visible}
              onClick={() => flip(i)}
            >
              {visible ? rune : <LayoutGrid size={18} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p role="status" className="text-[var(--muted-foreground)]">
        {labels.gamePairProgress.replace("{{count}}", String(tries))}
      </p>
    </>
  );
}

function PickLock({ roundId, ...props }: Props) {
  const { labels } = props;
  const [start, setStart] = useState<number | null>(null);
  const [position, setPosition] = useState(0);
  const [hits, setHits] = useState(0);
  const [tries, setTries] = useState(0);
  const finished = hits === 3 || tries === 5;
  const target = 16 + (roundId.charCodeAt(roundId.length - 1 - hits) % 69);
  useEffect(() => {
    if (start === null || finished || props.disabled) return;
    let frame = 0;
    const tick = (now: number) => {
      setPosition(100 - Math.abs(100 - (((now - start) / 16) % 200)));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, finished, props.disabled]);
  function stop() {
    setTries(tries + 1);
    if (Math.abs(position - target) <= 10) setHits(hits + 1);
    setPosition(0);
    setStart(performance.now());
  }
  if (finished)
    return (
      <ChallengeResult
        {...props}
        result={hits === 3 ? labels.gameLockHit.replace("{{count}}", String(tries)) : labels.gameLockMiss}
      />
    );
  return (
    <>
      <p>{labels.gameLockHelp}</p>
      <div aria-hidden="true" className="relative my-4 h-6 rounded-md bg-[var(--secondary)]">
        <div
          className="absolute inset-y-0 w-1/5 rounded border-2 border-[var(--primary)] bg-[var(--primary)]/30"
          style={{ left: target - 10 + "%" }}
        />
        <div
          className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-[var(--foreground)]"
          style={{ left: position + "%" }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={props.disabled}
          className={challengeButton}
          onClick={() => (start === null ? setStart(performance.now()) : stop())}
        >
          {start === null ? labels.gameChallengeStart : labels.gameLockStop}
        </button>
        <span role="status" className="inline-flex items-center gap-1">
          <Check size={16} aria-hidden="true" />
          {hits}/3 · {labels.gamePairProgress.replace("{{count}}", String(tries))}
        </span>
      </div>
    </>
  );
}

export function MultiplayerGuestChallenges(props: Props) {
  const { labels } = props;
  const [mode, setMode] = useState<"runes" | "lock" | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <details
      className="mx-auto mt-3 max-w-prose space-y-3 text-sm"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer py-3 font-medium">
        <Gamepad2 className="mr-2 inline" size={17} aria-hidden="true" />
        {labels.gameChallenges}
      </summary>
      <p className="text-[var(--muted-foreground)]">{labels.gameChallengesHelp}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={challengeButton}
          disabled={props.disabled}
          aria-pressed={mode === "runes"}
          onClick={() => setMode("runes")}
        >
          <LayoutGrid size={15} aria-hidden="true" />
          {labels.gamePairs}
        </button>
        <button
          type="button"
          className={challengeButton}
          disabled={props.disabled}
          aria-pressed={mode === "lock"}
          onClick={() => setMode("lock")}
        >
          <KeyRound size={15} aria-hidden="true" />
          {labels.gameLock}
        </button>
      </div>
      {mode === "runes" && <MatchRunes {...props} />}
      {mode === "lock" && <PickLock {...props} disabled={props.disabled || !open} />}
    </details>
  );
}
