// The windows of a Choose Your Action fight: who acts next, the commands, notices and the end.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";
import { formatNumber } from "../../lib/format";
import { takesLetterKeys } from "../../lib/keyboard-shortcuts";
import { isAnyLayerOpen } from "../../lib/layer-stack";
import { cn } from "../../lib/utils";
import { TokenPicture } from "./TokenPicture";

export interface CyaFighter {
  id: string;
  name: string;
  foe: boolean;
  picture?: string;
}

/** A fight's keys sleep while something is typed in or a window is over it. */
function fightTakesKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (isAnyLayerOpen() || takesLetterKeys(event.target)) return false;
  return !(event.target instanceof Element && event.target.closest("[role='dialog'], [data-chat-floating-panel]"));
}

function FightKey({ name }: { name: string | number }) {
  return (
    <kbd className="gm-key" aria-hidden="true">
      {name}
    </kbd>
  );
}

/** Somebody's picture, or their first letter. */
export function FightPortrait({ who }: { who: CyaFighter }) {
  const letter = <span aria-hidden="true">{[...who.name.trim()][0]?.toUpperCase() ?? "?"}</span>;
  return (
    <span className={cn("gm-portrait", who.foe ? "is-foe" : "is-ally")} title={who.name}>
      {who.picture ? <TokenPicture src={who.picture} alt="" fallback={letter} /> : letter}
    </span>
  );
}

/** Who acts next, first to last. */
export function FightOrder({ order, label }: { order: CyaFighter[]; label: string }) {
  const { t } = useTranslation();
  if (order.length < 2) return null;
  return (
    <div className="gm-order">
      <b>{t("game.cya.next")}</b>
      <ol aria-label={label}>
        {order.map((one, index) => (
          <li key={`${one.id}-${index}`} aria-label={one.name}>
            <FightPortrait who={one} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export interface FightCommand {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Beside the label: how likely it is, what it costs. */
  note?: ReactNode;
  /** Under the label: what it does, or why it can't be used. */
  detail?: ReactNode;
  disabled?: boolean;
  /** Stays in sight at the end of the list. */
  main?: boolean;
  /** Takes the whole row where the others stand side by side. */
  wide?: boolean;
  onPick: () => void;
}

/**
 * The command window. Arrows (or W and S, Q and E) move through it, a number picks a row at once, Enter picks the
 * marked one, Escape goes back. It keeps no focus of its own, so the keys work wherever the player last clicked.
 */
export function FightMenu({
  title,
  note,
  commands,
  onBack,
  children,
}: {
  title: string;
  note?: ReactNode;
  commands: FightCommand[];
  onBack?: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const ready = commands.filter((one) => !one.disabled);
  const marked = ready.find((one) => one.id === at) ?? ready[0];
  const now = useRef({ commands, ready, marked, onBack });
  now.current = { commands, ready, marked, onBack };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!fightTakesKey(event)) return;
      const { commands, ready, marked, onBack } = now.current;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const take = (run: () => void) => {
        event.preventDefault();
        run();
      };
      const step = /^(ArrowDown|ArrowRight|s|e)$/.test(key) ? 1 : /^(ArrowUp|ArrowLeft|w|q)$/.test(key) ? -1 : 0;
      if (step && marked) {
        const to = ready[(ready.indexOf(marked) + step + ready.length) % ready.length]!;
        return take(() => {
          setAt(to.id);
          // Focus that is on one of the buttons goes along, so Enter picks the marked one.
          if (list.current?.contains(document.activeElement))
            list.current.querySelectorAll("button")[commands.indexOf(to)]?.focus();
        });
      }
      if (/^[1-9]$/.test(key)) {
        const one = commands[Number(key) - 1];
        if (one && !one.disabled) take(one.onPick);
        return;
      }
      if ((key === "Escape" || key === "Backspace") && onBack) return take(onBack);
      if ((key === "Enter" || key === " ") && marked) {
        // A button reached with Tab keeps Enter for itself.
        if (event.target instanceof Element && event.target.closest("button, a, summary, [role='button']")) return;
        take(marked.onPick);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(() => {
    list.current?.querySelector(".is-on")?.scrollIntoView({ block: "nearest" });
  }, [marked?.id]);
  return (
    <section className="gm-window gm-fightmenu">
      <header>
        <h3>{title}</h3>
        {note ? <small>{note}</small> : null}
        {onBack ? (
          <button type="button" className="gm-back" onClick={onBack}>
            {t("game.cya.back")}
            <FightKey name="Esc" />
          </button>
        ) : null}
      </header>
      {children}
      <ul ref={list}>
        {commands.map((one, index) => (
          <li key={one.id} className={cn(one.main && "is-main", one.wide && "is-wide")}>
            <button
              type="button"
              disabled={one.disabled}
              className={cn(one === marked && "is-on")}
              // A window that opens under a resting mouse marks nothing: only a mouse that moves does.
              onPointerMove={(event) =>
                event.pointerType === "mouse" &&
                (event.movementX || event.movementY) &&
                !one.disabled &&
                one !== marked &&
                setAt(one.id)
              }
              onFocus={() => setAt(one.id)}
              onClick={one.onPick}
            >
              {one.icon ? <one.icon size={18} aria-hidden="true" /> : null}
              <span>
                {one.label}
                {one.detail ? <small>{one.detail}</small> : null}
              </span>
              {one.note ? <em>{one.note}</em> : null}
              {index < 9 ? <FightKey name={index + 1} /> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Something the fight says or waits for, with the way on. */
export function FightNotice({ text, alert, children }: { text: string; alert?: boolean; children?: ReactNode }) {
  return (
    <section className="gm-window gm-notice" role={alert ? "alert" : "status"}>
      <p>{text}</p>
      {children}
    </section>
  );
}

export function FightEnd({
  title,
  note,
  onContinue,
  children,
}: {
  title: string;
  note?: string;
  onContinue: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <section className="gm-window gm-fightend" aria-label={title}>
      <h2>{title}</h2>
      {note ? <p>{note}</p> : null}
      {children}
      <button ref={button} type="button" className="gm-button is-primary" onClick={onContinue}>
        {t("game.cya.continue")}
      </button>
    </section>
  );
}

export function FightBar({
  label,
  value,
  max,
  className,
}: {
  label: string;
  value: number;
  max: number;
  className: string;
}) {
  return (
    <span className={cn("gm-bar", className)}>
      <span>
        <em>{label}</em>
        <b>
          {formatNumber(value)}/{formatNumber(max)}
        </b>
      </span>
      <i aria-hidden="true">
        <i style={{ width: `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%` }} />
      </i>
    </span>
  );
}
