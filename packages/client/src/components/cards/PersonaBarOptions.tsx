import { useId } from "react";
import { ChevronRight, Plus, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  PERSONA_STAT_RANGE_EFFECT_MAX,
  PERSONA_STAT_RANGE_LABEL_MAX,
  PERSONA_STAT_RANGES_MAX,
  personaStatMin,
  TRACKING_NOTE_MAX,
  type PersonaStatBar,
  type PersonaStatBarDirection,
  type PersonaStatRange,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { ColorField } from "../ui/ColorPicker";
import { Input, Textarea } from "../ui/Input";
import { Select } from "../ui/Select";

const FIELD_CLASS = "mari-chrome-field h-11 w-full min-w-0 px-2 text-xs md:pointer-fine:h-9";
const LABEL_CLASS = "block space-y-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)]";

const BUTTON_CLASS =
  "inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-[0.6875rem] font-medium text-[var(--muted-foreground)] ring-1 ring-[var(--border)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] md:pointer-fine:min-h-8";

/** A bar holds at least 1, and at least one step above its own minimum. */
export function lowestPersonaBarMax(bar: PersonaStatBar): number {
  return Math.max(1, Math.floor(bar.min ?? 0) + 1);
}

/** One range of a bar. An end typed past the other one takes it along, so a range is never upside down. */
function PersonaBarRangeFields({
  range,
  barColor,
  onChange,
  onRemove,
}: {
  range: PersonaStatRange;
  barColor: string;
  onChange: (patch: Partial<PersonaStatRange>) => void;
  onRemove: () => void;
}) {
  const { t } = useUiTranslation();
  const name = range.label.trim() || t("ui.trackerPanel.statbar.bounds", { min: range.min, max: range.max });
  return (
    <div
      role="group"
      aria-label={name}
      className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--background)]/40 p-2"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[5rem_5rem_minmax(0,1fr)]">
        <label className={LABEL_CLASS}>
          <span>{t("ui.personas.personastatstab.rangeFrom")}</span>
          <DraftNumberInput
            value={range.min}
            integer={false}
            onCommit={(min) => onChange({ min, max: Math.max(min, range.max) })}
            className={FIELD_CLASS}
          />
        </label>
        <label className={LABEL_CLASS}>
          <span>{t("ui.personas.personastatstab.rangeTo")}</span>
          <DraftNumberInput
            value={range.max}
            integer={false}
            onCommit={(max) => onChange({ min: Math.min(range.min, max), max })}
            className={FIELD_CLASS}
          />
        </label>
        <label className={cn(LABEL_CLASS, "max-sm:col-span-2")}>
          <span>{t("ui.personas.personastatstab.rangeLabel")}</span>
          <Input
            value={range.label}
            onChange={(event) => onChange({ label: event.target.value })}
            maxLength={PERSONA_STAT_RANGE_LABEL_MAX}
            className="h-11 w-full min-w-0 px-2 text-xs md:pointer-fine:h-9"
          />
        </label>
      </div>
      <label className={LABEL_CLASS}>
        <span>{t("ui.personas.personastatstab.rangeEffect")}</span>
        <Textarea
          value={range.effect ?? ""}
          onChange={(event) => onChange({ effect: event.target.value || undefined })}
          maxLength={PERSONA_STAT_RANGE_EFFECT_MAX}
          rows={2}
          className="w-full px-2 py-1.5 text-xs"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {range.color ? (
          <>
            <ColorField
              value={range.color}
              onChange={(color) => onChange({ color })}
              label={t("ui.personas.personastatstab.value1Color", { value1: name })}
              className="h-11 md:pointer-fine:h-8"
            />
            <button type="button" onClick={() => onChange({ color: undefined })} className={BUTTON_CLASS}>
              {t("ui.personas.personastatstab.rangeUseBarColor")}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => onChange({ color: barColor })} className={BUTTON_CLASS}>
            {t("ui.personas.personastatstab.rangeOwnColor")}
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label={t("ui.personas.personastatstab.removeValue1", { value1: name })}
          className={cn(BUTTON_CLASS, "ml-auto min-w-11 justify-center md:pointer-fine:min-w-8")}
        >
          <X size="0.75rem" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** The optional parts of one status bar, folded away under its row. */
export function PersonaBarOptions({
  bar,
  open,
  onToggle,
  onChange,
}: {
  bar: PersonaStatBar;
  open: boolean;
  /** Without it the row that shows the bar has the toggle. */
  onToggle?: () => void;
  onChange: (patch: Partial<PersonaStatBar>) => void;
}) {
  const { t } = useUiTranslation();
  const id = useId();
  const ranges = bar.ranges ?? [];
  const saveRanges = (next: PersonaStatRange[]) => onChange({ ranges: next.length > 0 ? next : undefined });
  const updateRange = (index: number, patch: Partial<PersonaStatRange>) =>
    saveRanges(ranges.map((range, other) => (other === index ? { ...range, ...patch } : range)));
  // The next one starts where the last one ends: a whole step later, or right at a fraction, which stays the earlier
  // one's. A last one that leaves no room gives up its upper half.
  const addRange = () => {
    const last = ranges.at(-1);
    if (!last) return saveRanges([{ min: personaStatMin(bar, bar.max), max: bar.max, label: "" }]);
    const end = last.max < bar.max ? last.max : Math.max(last.min, Math.floor((last.min + bar.max) / 2));
    saveRanges([
      ...ranges.slice(0, -1),
      { ...last, max: end },
      { min: Math.min(Number.isInteger(end) ? end + 1 : end, bar.max), max: bar.max, label: "" },
    ]);
  };
  const directions: Array<{ value: PersonaStatBarDirection; label: string }> = [
    { value: "low_bad", label: t("ui.personas.personastatstab.directionLowBad") },
    { value: "high_bad", label: t("ui.personas.personastatstab.directionHighBad") },
    { value: "neutral", label: t("ui.personas.personastatstab.directionNeutral") },
  ];

  return (
    <div>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          className="-mb-1 flex min-h-11 items-center gap-1 rounded-lg px-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] md:pointer-fine:min-h-7"
        >
          <ChevronRight size="0.75rem" className={cn("transition-transform", open && "rotate-90")} aria-hidden />
          {t("ui.personas.personastatstab.moreOptions")}
        </button>
      ) : null}
      {open && (
        <div id={id} className={cn("space-y-3", onToggle && "pt-2")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={LABEL_CLASS}>
              <span>{t("ui.personas.personastatstab.minimum")}</span>
              <DraftNumberInput
                value={bar.min ?? null}
                integer={false}
                allowEmpty
                max={Number((bar.max - 0.01).toFixed(2))}
                placeholder="0"
                onCommit={(min) => onChange({ min: min ?? undefined, value: Math.max(min ?? 0, bar.value) })}
                className={FIELD_CLASS}
              />
            </label>
            <div className={LABEL_CLASS}>
              <span aria-hidden="true">{t("ui.personas.personastatstab.direction")}</span>
              <Select
                value={bar.direction ?? "low_bad"}
                options={directions}
                onChange={(direction) => onChange({ direction: direction === "low_bad" ? undefined : direction })}
                label={t("ui.personas.personastatstab.direction")}
                className={FIELD_CLASS}
              />
            </div>
          </div>
          <div className="space-y-1 text-[0.6875rem] text-[var(--muted-foreground)]">
            <label className={LABEL_CLASS}>
              <span>{t("ui.personas.personastatstab.trackingNote")}</span>
              <Textarea
                value={bar.trackingNote ?? ""}
                onChange={(event) => onChange({ trackingNote: event.target.value || undefined })}
                maxLength={TRACKING_NOTE_MAX}
                rows={3}
                aria-describedby={`${id}-note`}
                className="w-full px-2 py-1.5 text-xs"
              />
            </label>
            <p id={`${id}-note`}>{t("ui.personas.personastatstab.trackingNoteHelp")}</p>
          </div>
          <div className="space-y-2" role="group" aria-labelledby={`${id}-ranges`}>
            <div className="text-[0.6875rem] text-[var(--muted-foreground)]">
              <h4 id={`${id}-ranges`} className="font-medium">
                {t("ui.personas.personastatstab.ranges")}
              </h4>
              <p>{t("ui.personas.personastatstab.rangesHelp")}</p>
            </div>
            {ranges.map((range, index) => (
              <PersonaBarRangeFields
                key={index}
                range={range}
                barColor={bar.color}
                onChange={(patch) => updateRange(index, patch)}
                onRemove={() => saveRanges(ranges.filter((_, other) => other !== index))}
              />
            ))}
            {ranges.length < PERSONA_STAT_RANGES_MAX && (
              <button type="button" onClick={addRange} className={BUTTON_CLASS}>
                <Plus size="0.75rem" aria-hidden />
                {t("ui.personas.personastatstab.addRange")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
