import { MapPin, Navigation } from "lucide-react";
import { MULTIPLAYER_LIMITS, type MultiplayerGameState } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";

type MapView = NonNullable<NonNullable<MultiplayerGameState["adventure"]>["map"]>;

/** A move is a proposal in this player's round, never a unilateral change to the party's position. */
export function MultiplayerGuestMap({
  map,
  labels,
  disabled,
  draft = "",
  onTravel,
}: {
  map: MapView;
  labels: MultiplayerGuestLabels;
  disabled: boolean;
  draft?: string;
  onTravel: (text: string) => void;
}) {
  const { points, party } = map;
  const here = party === null ? undefined : points[party];
  const grid = map.type === "grid";
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  const locations = points.map((point, index) => {
    const adjacent = here && Math.max(Math.abs(here.x - point.x), Math.abs(here.y - point.y)) === 1;
    const label = grid ? `${point.label} (${point.x}, ${point.y})` : point.label;
    const text = labels.gameTravel.replace("{{place}}", () => label);
    const blocked =
      disabled ||
      index === party ||
      (grid && !adjacent) ||
      draft.trimStart().startsWith("/") ||
      draft.length + text.length + (draft ? 1 : 0) > MULTIPLAYER_LIMITS.text;
    return {
      ...point,
      label,
      text,
      blocked,
      left: width ? ((point.x - x) / width) * 100 : 50,
      top: height ? ((point.y - y) / height) * 100 : 50,
    };
  });
  return (
    <section aria-label={labels.gameMap} className="space-y-2">
      <h2 className="flex items-center gap-1.5 font-semibold">
        <MapPin size={14} aria-hidden="true" />
        {here ? labels.gameMapHere.replace("{{place}}", () => here.label) : labels.gameMap}
      </h2>
      <div className="mx-auto max-w-xl overflow-auto rounded-lg bg-[var(--secondary)] p-6">
        <div
          className="relative"
          style={{
            height: grid ? Math.max(1, Math.min(height, 24) * 44) : 150,
            minWidth: grid ? Math.min(width, 24) * 44 : 180,
          }}
        >
          {!grid && (
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
              {map.edges.map(([from, to], i) => {
                const a = locations[from];
                const b = locations[to];
                return a && b ? (
                  <line
                    key={i}
                    x1={a.left + "%"}
                    y1={a.top + "%"}
                    x2={b.left + "%"}
                    y2={b.top + "%"}
                    stroke="currentColor"
                    strokeOpacity={0.4}
                    strokeWidth={2}
                  />
                ) : null;
              })}
            </svg>
          )}
          {locations.map((point, i) => (
            <button
              type="button"
              key={i}
              title={point.label}
              aria-label={point.label}
              aria-current={i === party ? "location" : undefined}
              disabled={point.blocked}
              className={cn(
                "absolute flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center border bg-[var(--card)] text-base focus-visible:z-10 focus-visible:outline-[var(--ring)]",
                grid ? "rounded-md" : "rounded-full",
                i === party
                  ? "z-[1] border-[var(--primary)] ring-2 ring-[var(--primary)]"
                  : "border-[var(--border)] enabled:hover:z-10 enabled:hover:bg-[var(--accent)]",
              )}
              style={{ left: point.left + "%", top: point.top + "%" }}
              onClick={() => onTravel(point.text)}
            >
              {i === party ? (
                <Navigation size={17} aria-hidden="true" />
              ) : (
                <span className="truncate">{point.emoji || i + 1}</span>
              )}
              {!grid && locations.length <= 8 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute max-w-24 truncate rounded bg-[var(--secondary)] px-1 text-xs font-medium",
                    point.top < 50 ? "top-11" : "bottom-11",
                    point.left < 25 ? "left-0" : point.left > 75 ? "right-0" : "",
                  )}
                >
                  {point.label}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[var(--muted-foreground)]">{grid ? labels.gameGridHelp : labels.gameMapHelp}</p>
      <div className="flex flex-wrap gap-1">
        {locations.map(
          (point, i) =>
            i !== party && (
              <button
                type="button"
                key={i}
                disabled={point.blocked}
                aria-label={labels.gameAddChoice.replace("{{choice}}", () => point.text)}
                className="min-h-10 rounded-md border border-[var(--border)] px-2 text-left enabled:hover:bg-[var(--accent)] disabled:opacity-60"
                onClick={() => onTravel(point.text)}
              >
                <span aria-hidden="true">{point.emoji || i + 1} · </span>
                {point.label}
              </button>
            ),
        )}
      </div>
    </section>
  );
}
