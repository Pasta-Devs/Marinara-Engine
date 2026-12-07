// ──────────────────────────────────────────────
// Game mode on a phone: the Actions button and its bottom sheet
//
// One labelled button under the narration in place of the icon-only tool row. It opens the phone stylesheet's
// bottom sheet (.ovm-sheet, the same as a held message's) listing Logs, Inventory, Combat, Map, Party, Journal, Roll dice and
// Collapse narration, each an icon, a word and one line on what it does (fix round 3, mockups A5 and A6).
// Picking a row closes the sheet and does what that control does; Escape, Back, the backdrop and Close close it.
// ──────────────────────────────────────────────
import { forwardRef, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Backpack,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Dices,
  LayoutGrid,
  Map as MapIcon,
  ScrollText,
  Sword,
  Users,
  X,
} from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { loadOverhaulStyles, overhaulStylesReady } from "../../lib/overhaul-styles";
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import type { GameActionId, GameActionRow } from "./game-actions";

export type GameActionHandlers = Partial<Record<GameActionId, () => void>>;

type Props = {
  rows: GameActionRow[];
  handlers: GameActionHandlers;
  /** The narration is folded: the last row says Expand instead of Collapse. */
  collapsed: boolean;
  className?: string;
};

/** The labelled Actions button; it owns the sheet it opens. */
export const GameActionsButton = forwardRef<HTMLButtonElement, Props>(function GameActionsButton(
  { rows, handlers, collapsed, className },
  ref,
) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-mari-part="game-actions"
        onClick={() => setOpen(true)}
      >
        <LayoutGrid size={14} aria-hidden="true" />
        <span>{localizeUi("ui.game.gameactions.actions")}</span>
      </button>
      {open ? (
        <GameActionsSheet rows={rows} handlers={handlers} collapsed={collapsed} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
});

const ICONS: Record<GameActionId, ReactNode> = {
  logs: <ScrollText size={18} aria-hidden="true" />,
  inventory: <Backpack size={18} aria-hidden="true" />,
  combat: <Sword size={18} aria-hidden="true" />,
  map: <MapIcon size={18} aria-hidden="true" />,
  party: <Users size={18} aria-hidden="true" />,
  journal: <BookOpen size={18} aria-hidden="true" />,
  dice: <Dices size={18} aria-hidden="true" />,
  collapse: null,
};

/** The sheet's styles live in the phone stylesheet, which a desktop layout only preloads: wait for it, unstyled never shows. */
function GameActionsSheet(props: Omit<Props, "className"> & { onClose: () => void }) {
  const [styled, setStyled] = useState(() => overhaulStylesReady("mobile"));
  useEffect(() => {
    if (styled) return;
    let live = true;
    void loadOverhaulStyles("mobile").then(() => {
      if (live) setStyled(true);
    });
    return () => {
      live = false;
    };
  }, [styled]);
  return styled ? <Sheet {...props} /> : null;
}

function Sheet({ rows, handlers, collapsed, onClose }: Omit<Props, "className"> & { onClose: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  // Focus moves into the sheet, Tab stays in it, Escape closes it and focus goes back to the Actions button.
  useOverlayFocus(sheetRef, { onEscape: onClose });
  // Back (Safari's swipe, Android's button) closes the sheet, not the game under it.
  useBackDismiss(true, onClose);

  const label = (row: GameActionRow): { name: string; hint: string } => {
    switch (row.id) {
      case "logs":
        return {
          name: localizeUi("ui.game.gamesurfacecomponent.logs"),
          hint: localizeUi(row.disabled ? "ui.game.gameactions.logsEmpty" : "ui.game.gameactions.logsHint"),
        };
      case "inventory":
        return {
          name: localizeUi("ui.game.gamecharactersheet.inventory"),
          hint: localizeUi("ui.game.gameactions.inventoryHint"),
        };
      case "combat":
        return {
          name: localizeUi("ui.game.gamenarration.combat"),
          hint: localizeUi(row.disabled ? "ui.game.gameactions.combatStarting" : "ui.game.gameactions.combatHint"),
        };
      case "map":
        return { name: localizeUi("ui.game.gameactions.map"), hint: localizeUi("ui.game.gameactions.mapHint") };
      case "party":
        return { name: localizeUi("ui.game.gameactions.party"), hint: localizeUi("ui.game.gameactions.partyHint") };
      case "journal":
        return {
          name: localizeUi("ui.game.gameactions.journal"),
          hint: localizeUi("ui.game.gameactions.journalHint"),
        };
      case "dice":
        return {
          name: localizeUi("ui.game.gameactions.rollDice"),
          hint: localizeUi(row.disabled ? "ui.game.gameactions.rollDiceLater" : "ui.game.gameactions.rollDiceHint"),
        };
      case "collapse":
        return collapsed
          ? {
              name: localizeUi("ui.game.gamenarration.expandNarration"),
              hint: localizeUi("ui.game.gameactions.expandHint"),
            }
          : {
              name: localizeUi("ui.game.gamenarration.collapseNarration"),
              hint: localizeUi("ui.game.gameactions.collapseHint"),
            };
    }
  };

  return createPortal(
    <>
      {/* data-game-skip-bg-nav: a tap here must not also step the narration (GameSurface's background tap). */}
      <div className="ovm-sheet-scrim" aria-hidden="true" data-game-skip-bg-nav="true" onClick={onClose} />
      <div
        ref={sheetRef}
        className="ovm-sheet ovm-actions-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ovm-actions-sheet-title"
        data-game-skip-bg-nav="true"
      >
        <div className="ovm-sheet__handle" aria-hidden="true" />
        <div className="ovm-actions-sheet__head">
          <h2 id="ovm-actions-sheet-title">{localizeUi("ui.game.gameactions.actions")}</h2>
          <button
            type="button"
            className="ovm-actions-sheet__close"
            onClick={onClose}
            aria-label={localizeUi("common.close")}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <ul className="ovm-actions-sheet__list">
          {rows.map((row) => {
            const { name, hint } = label(row);
            const run = handlers[row.id];
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={cn("ovm-actions-sheet__row", row.tone === "combat" && "is-combat")}
                  disabled={row.disabled || !run}
                  data-game-action={row.id}
                  onClick={() => {
                    onClose();
                    run?.();
                  }}
                >
                  <span className="ovm-actions-sheet__icon">
                    {row.id === "collapse" ? (
                      collapsed ? (
                        <ChevronUp size={18} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={18} aria-hidden="true" />
                      )
                    ) : (
                      ICONS[row.id]
                    )}
                    {row.count ? <span className="ovm-actions-sheet__count">{row.count}</span> : null}
                  </span>
                  <span className="ovm-actions-sheet__text">
                    <span className="ovm-actions-sheet__name">
                      {name}
                      {/* The badge is a picture of the number; screen readers hear it with the name. */}
                      {row.count ? <span className="sr-only"> ({row.count})</span> : null}
                    </span>
                    <span className="ovm-actions-sheet__hint">{hint}</span>
                  </span>
                  <ChevronRight size={16} className="ovm-actions-sheet__chev" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>,
    document.body,
  );
}
