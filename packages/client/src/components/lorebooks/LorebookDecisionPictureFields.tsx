// A lorebook entry's decision statement, read with the chat's newest pictures
import { MAX_DECISION_MEDIA_WITHIN, MAX_DECISION_PICTURES } from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { useDecisionReadsPictures } from "../../hooks/use-decision-model";
import { cn } from "../../lib/utils";
import { Select } from "../ui/Select";
import { VisionDecisionHint } from "../ui/VisionDecisionHint";

interface Props {
  pictures: number;
  mediaWithin: number | null;
  onChange: (patch: { decisionPictures?: number; decisionMediaWithin?: number | null }) => void;
  /** "overhaul" uses the entry editor's own field styles; "classic" the older editor's. */
  variant: "overhaul" | "classic";
  /** Small fields, for chat settings. */
  compact?: boolean;
}

/**
 * Off unless asked: a picture costs the decision model time, and most statements are
 * about what was written. Greyed out, with an ⓘ that says why, unless the selected
 * decision model reads pictures.
 */
export function LorebookDecisionPictureFields({ pictures, mediaWithin, onChange, variant, compact }: Props) {
  const { t } = useTranslation();
  const readsPictures = useDecisionReadsPictures();
  const off = !readsPictures && pictures === 0 && mediaWithin === null;
  const overhaul = variant === "overhaul";
  const selectClass = overhaul ? undefined : cn("mari-editor-field w-full", compact && "mari-chrome-field--compact");
  const labelClass = overhaul
    ? "ov-lf"
    : "flex min-w-0 flex-col gap-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)]";

  return (
    <div className="mt-2">
      {/* The ⓘ stays outside the greyed-out settings so it can still be opened. */}
      <span
        className={cn(
          "mb-1 flex items-center gap-1",
          overhaul ? "ov-lentry__label" : "text-[0.6875rem] font-medium text-[var(--muted-foreground)]",
        )}
      >
        {t("ui.lorebooks.decisionPictures.title")}
        {!readsPictures && <VisionDecisionHint size="0.6875rem" />}
      </span>
      {/* Greyed out for a model that cannot see, but a saved count or window can still be cleared. */}
      {/* A field that is switched off greys itself, so only usable ones are greyed here. */}
      <fieldset disabled={off} className={!readsPictures && !off ? "opacity-50" : undefined}>
        <div className={overhaul ? "grid gap-2" : "grid grid-cols-2 gap-2"}>
          <label className={labelClass}>
            <span>{t("agents.activation.picturesLabel")}</span>
            <Select
              label={t("agents.activation.picturesLabel")}
              className={selectClass}
              value={String(pictures)}
              onChange={(next) => {
                const count = Number(next);
                // No pictures, nothing to wait for: the ask-within window goes with them.
                onChange(
                  count === 0 ? { decisionPictures: 0, decisionMediaWithin: null } : { decisionPictures: count },
                );
              }}
              options={Array.from({ length: (readsPictures ? MAX_DECISION_PICTURES : pictures) + 1 }, (_, count) => ({
                value: String(count),
                label: count === 0 ? t("agents.activation.noPictures") : t("agents.activation.pictures", { count }),
              }))}
            />
          </label>
          <label className={labelClass}>
            <span>{t("ui.lorebooks.decisionPictures.withinLabel")}</span>
            <Select
              label={t("ui.lorebooks.decisionPictures.withinLabel")}
              className={selectClass}
              value={mediaWithin === null ? "" : String(mediaWithin)}
              // Kept open while a window is saved, even with no pictures, so it can be set back to every turn.
              disabled={pictures === 0 && mediaWithin === null}
              onChange={(next) => onChange({ decisionMediaWithin: next === "" ? null : Number(next) })}
              options={[
                { value: "", label: t("agents.activation.mediaAlways") },
                ...[...new Set([1, 2, 3, 5, 10, 20, ...(mediaWithin === null ? [] : [mediaWithin])])]
                  // Without a model that sees, only the saved window and "every turn" are offered.
                  .filter((count) => count <= MAX_DECISION_MEDIA_WITHIN && (readsPictures || count === mediaWithin))
                  .sort((a, b) => a - b)
                  .map((count) => ({ value: String(count), label: t("agents.activation.mediaWithin", { count }) })),
              ]}
            />
          </label>
        </div>
      </fieldset>
      <p className={cn("mt-1", overhaul ? "ov-lentry__hint" : "text-[0.625rem] text-[var(--muted-foreground)]")}>
        {t("ui.lorebooks.decisionPictures.help")}
      </p>
    </div>
  );
}
