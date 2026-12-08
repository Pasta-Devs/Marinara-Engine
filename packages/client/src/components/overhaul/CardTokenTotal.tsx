// ──────────────────────────────────────────────
// The card's token total in the character and persona editors' header, on every size
//
// "~237 tokens" beside the name; a click, a tap or a hover shows the same field-by-field budget as the ultrawide
// Inspector's Tokens tab, so the total is not an ultrawide-only figure (QC panel 5, p3-01).
// ──────────────────────────────────────────────
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { cardTokenTotal, characterTokenRows, largestGreetingTokens, personaTokenRows } from "../../lib/card-inspector";
import { useOverhaulMobile } from "../../stores/overhaul.store";
import { CardTokenBreakdown } from "./ultrawide/CardInspector";

export function CardTokenTotal({ kind, data }: { kind: "character" | "persona"; data: Record<string, unknown> }) {
  const { t } = useTranslation();
  const mobile = useOverhaulMobile();
  const total = useMemo(() => {
    const rows = kind === "character" ? characterTokenRows(data) : personaTokenRows(data);
    return cardTokenTotal(rows, kind === "character" ? largestGreetingTokens(data) : 0);
  }, [kind, data]);
  const [open, setOpen] = useState(false);
  // Opened by a hover: the pointer leaving closes it again. A click or a tap keeps it open until the next one.
  const [byHover, setByHover] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useLayoutEffect(() => {
    const button = buttonRef.current;
    // Phones show it as a sheet along the bottom (the .ov-menu phone rule); elsewhere it drops from the figure.
    if (!open || !button || mobile) return;
    const box = button.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    const left = Math.max(8, Math.min(box.left, window.innerWidth - width - 8));
    setPlace({ position: "fixed", top: box.bottom + 6, left, right: "auto", width });
  }, [open, mobile]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const label = t("ui.overhaul.cardTokens.total", { value: total.toLocaleString() });
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="ov-token-total"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={t("ui.overhaul.cardTokens.show")}
        data-component="CardTokenTotal"
        onClick={() => {
          setOpen((was) => !(was && !byHover));
          setByHover(false);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse" || open) return;
          setByHover(true);
          setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse" || !byHover) return;
          // Moving onto the panel keeps it open.
          const next = event.relatedTarget as Node | null;
          if (next && panelRef.current?.contains(next)) return;
          setOpen(false);
        }}
      >
        {label}
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label={t("ui.overhaul.ultrawide.tokenBudget")}
              className="ov-menu uw-ins ov-token-pop"
              style={place}
              onPointerLeave={(event) => {
                if (event.pointerType !== "mouse" || !byHover) return;
                const next = event.relatedTarget as Node | null;
                if (next && buttonRef.current?.contains(next)) return;
                setOpen(false);
              }}
            >
              <CardTokenBreakdown kind={kind} data={data} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
