import { Plus, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { isJsonRecord, TRACKING_NOTE_MAX, type CharacterTrackerCustomFieldDefault } from "@marinara-engine/shared";

const FIELD_CLASS = "min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input)] px-2 py-1 text-xs";

/** The tracker fields a card starts with, in either library. Only Persona Stats reads tracking notes (#11940). */
export function TrackerCustomFieldsCard({
  value,
  onChange,
  description,
  emptyText,
  withTrackingNotes = false,
}: {
  value: unknown;
  onChange: (fields: CharacterTrackerCustomFieldDefault[]) => void;
  description: string;
  emptyText: string;
  withTrackingNotes?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  // An imported card can carry rows that are not fields at all.
  const fields = Array.isArray(value)
    ? (value.filter(isJsonRecord) as Partial<CharacterTrackerCustomFieldDefault>[])
    : [];
  const save = (next: typeof fields) => onChange(next as CharacterTrackerCustomFieldDefault[]);
  const update = (index: number, patch: Partial<CharacterTrackerCustomFieldDefault>) =>
    save(fields.map((field, fieldIndex) => (fieldIndex === index ? { ...field, ...patch } : field)));

  return (
    <div className="space-y-3 border-t border-[var(--border)] pt-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{localizeUi("ui.characters.statstab.trackerCustomFields")}</h3>
          <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => save([...fields, { name: "", value: "" }])}
          className="mari-chrome-accent-surface mari-accent-animated flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[0.6875rem] font-medium transition-colors"
        >
          <Plus size="0.75rem" />
          {localizeUi("ui.characters.metadatatab.add")}
        </button>
      </div>

      {fields.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border)] px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">
          {emptyText}
        </p>
      ) : (
        <div className="space-y-2">
          {fields.map((field, index) => (
            <div
              key={index}
              className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-center"
            >
              <input
                value={field.name ?? ""}
                onChange={(event) => update(index, { name: event.target.value })}
                className={`${FIELD_CLASS} font-medium`}
                placeholder={localizeUi("ui.characters.statstab.trackerFieldName")}
                aria-label={localizeUi("ui.characters.statstab.trackerFieldName")}
              />
              <input
                value={field.value ?? ""}
                onChange={(event) => update(index, { value: event.target.value })}
                className={FIELD_CLASS}
                placeholder={localizeUi("ui.characters.statstab.initialValue")}
                aria-label={localizeUi("ui.characters.statstab.initialValue")}
              />
              {withTrackingNotes && (
                <textarea
                  value={field.trackingNote ?? ""}
                  onChange={(event) => update(index, { trackingNote: event.target.value || undefined })}
                  rows={2}
                  maxLength={TRACKING_NOTE_MAX}
                  className={`${FIELD_CLASS} resize-y sm:col-span-full sm:row-start-2`}
                  placeholder={localizeUi("ui.personas.personastatstab.trackingNotePlaceholder")}
                  aria-label={localizeUi("ui.personas.personastatstab.trackingNote")}
                />
              )}
              <button
                type="button"
                onClick={() => save(fields.filter((_, fieldIndex) => fieldIndex !== index))}
                className="rounded-lg p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--primary)]/15 hover:text-[var(--primary)]"
                title={localizeUi("ui.characters.statstab.removeTrackerField")}
                aria-label={localizeUi("ui.characters.statstab.removeTrackerField")}
              >
                <X size="0.75rem" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
