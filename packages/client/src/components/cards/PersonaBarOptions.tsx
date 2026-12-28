import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  PERSONA_STAT_TRACKING_NOTE_MAX,
  type PersonaStatBar,
  type PersonaStatBarDirection,
} from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { Textarea } from "../ui/Input";
import { Select } from "../ui/Select";

const FIELD_CLASS = "mari-chrome-field min-h-11 w-full min-w-0 px-2 text-xs md:pointer-fine:min-h-9";
const LABEL_CLASS = "block space-y-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)]";

/** A bar holds at least 1, and at least one step above its own minimum. */
export function lowestPersonaBarMax(bar: PersonaStatBar): number {
  return Math.max(1, Math.floor(bar.min ?? 0) + 1);
}

/** The optional parts of one status bar, folded away under its row. */
export function PersonaBarOptions({
  bar,
  onChange,
}: {
  bar: PersonaStatBar;
  onChange: (patch: Partial<PersonaStatBar>) => void;
}) {
  const { t } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const directions: Array<{ value: PersonaStatBarDirection; label: string }> = [
    { value: "low_bad", label: t("ui.personas.personastatstab.directionLowBad") },
    { value: "high_bad", label: t("ui.personas.personastatstab.directionHighBad") },
    { value: "neutral", label: t("ui.personas.personastatstab.directionNeutral") },
  ];

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="-mb-1 flex min-h-11 items-center gap-1 rounded-lg px-1 text-[0.6875rem] font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ring)] md:pointer-fine:min-h-7"
      >
        <ChevronRight size="0.75rem" className={cn("transition-transform", open && "rotate-90")} aria-hidden />
        {t("ui.personas.personastatstab.moreOptions")}
      </button>
      {open && (
        <div id={id} className="space-y-3 pt-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={LABEL_CLASS}>
              <span>{t("ui.personas.personastatstab.minimum")}</span>
              <DraftNumberInput
                value={bar.min ?? null}
                allowEmpty
                max={Math.ceil(bar.max) - 1}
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
          <label className={LABEL_CLASS}>
            <span>{t("ui.personas.personastatstab.trackingNote")}</span>
            <Textarea
              value={bar.trackingNote ?? ""}
              onChange={(event) => onChange({ trackingNote: event.target.value || undefined })}
              maxLength={PERSONA_STAT_TRACKING_NOTE_MAX}
              rows={3}
              aria-describedby={`${id}-note`}
              className="w-full px-2 py-1.5 text-xs"
            />
            <span id={`${id}-note`} className="block font-normal">
              {t("ui.personas.personastatstab.trackingNoteHelp")}
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
