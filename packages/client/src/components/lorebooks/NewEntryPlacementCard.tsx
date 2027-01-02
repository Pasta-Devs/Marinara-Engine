import type { LorebookEntryPosition, LorebookNewEntryPlacement } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Select } from "../ui/Select";

export const DEFAULT_NEW_ENTRY_PLACEMENT: LorebookNewEntryPlacement = { position: 0, outletName: "", depth: 4 };

/**
 * The lorebook's "New entries" setting: where entries go when whatever creates them names no position. `overhaul` lays
 * it out as a section of the overhaul's book settings instead of the classic card.
 */
export function NewEntryPlacementCard({
  value,
  onChange,
  overhaul = false,
}: {
  value: LorebookNewEntryPlacement;
  onChange: (next: LorebookNewEntryPlacement) => void;
  overhaul?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const outletNameMissing = value.position === 7 && !value.outletName.trim();
  const fieldClass = overhaul ? "ov-bk__field" : "min-w-0";
  const labelClass = overhaul ? undefined : "mb-1.5 flex items-center gap-1 text-xs font-medium";
  const title = (
    <>
      {localizeUi("ui.lorebooks.newentryplacementcard.title")}{" "}
      <HelpTooltip text={localizeUi("ui.lorebooks.newentryplacementcard.help")} />
    </>
  );
  const fields = (
    <>
      <div className={fieldClass}>
        <span className={labelClass}>{localizeUi("ui.lorebooks.lorebookentryrow.position")}</span>
        <Select
          id="lorebook-editor-new-entry-position"
          value={String(value.position)}
          onChange={(next) => onChange({ ...value, position: Number(next) as LorebookEntryPosition })}
          label={localizeUi("ui.lorebooks.lorebookentryrow.position")}
          className={overhaul ? "ov-bk__select" : "mari-editor-field h-10 w-full min-w-0 px-3 text-sm"}
          options={[
            { value: "0", label: localizeUi("ui.lorebooks.lorebookentryrow.beforeCharacter") },
            { value: "1", label: localizeUi("ui.lorebooks.lorebookentryrow.afterCharacter") },
            { value: "2", label: localizeUi("ui.lorebooks.lorebookentryrow.atDepth") },
            { value: "7", label: localizeUi("ui.lorebooks.lorebookentryrow.outlet") },
          ]}
        />
      </div>
      {value.position === 2 && (
        <div className={fieldClass}>
          <span className={labelClass}>
            <label htmlFor="lorebook-editor-new-entry-depth">{localizeUi("ui.lorebooks.lorebookentryrow.depth")}</label>{" "}
            <HelpTooltip
              text={localizeUi("ui.lorebooks.lorebookentryrow.depthMessagesBackFromTheLatestWhereThisEntry")}
            />
          </span>
          <DraftNumberInput
            id="lorebook-editor-new-entry-depth"
            min={0}
            max={9999}
            value={value.depth}
            allowEmpty
            commitOnValidChange
            onCommit={(next) => onChange({ ...value, depth: next ?? DEFAULT_NEW_ENTRY_PLACEMENT.depth })}
            className={overhaul ? undefined : "mari-editor-field h-10 w-full px-3 text-sm"}
          />
        </div>
      )}
      {value.position === 7 && (
        <div className={fieldClass}>
          <span className={labelClass}>
            <label htmlFor="lorebook-editor-new-entry-outlet">
              {localizeUi("ui.lorebooks.expandeddrawer.outletName")}
            </label>{" "}
            <HelpTooltip
              text={localizeUi("ui.lorebooks.expandeddrawer.outletNameHelp", { macro: "{{outlet::name}}" })}
            />
          </span>
          <input
            id="lorebook-editor-new-entry-outlet"
            type="text"
            value={value.outletName}
            onChange={(event) => onChange({ ...value, outletName: event.target.value })}
            maxLength={200}
            placeholder={localizeUi("ui.lorebooks.expandeddrawer.outletNamePlaceholder")}
            aria-describedby={outletNameMissing ? "lorebook-editor-new-entry-outlet-hint" : undefined}
            className={overhaul ? undefined : "mari-editor-field h-10 w-full px-3 text-sm"}
          />
        </div>
      )}
    </>
  );
  const missing = outletNameMissing ? (
    <p
      id="lorebook-editor-new-entry-outlet-hint"
      className={cn("text-xs", overhaul ? "ov-bk__note" : "text-[var(--marinara-editor-muted)]")}
    >
      {localizeUi("ui.lorebooks.newentryplacementcard.outletNameMissing")}
    </p>
  ) : null;

  if (overhaul) {
    return (
      <>
        <p className="ov-bk__eyebrow inline-flex items-center gap-1" data-lorebook-field="new-entry-placement">
          {title}
        </p>
        <div className="ov-bk__grid ov-bk__grid--top">{fields}</div>
        {missing}
      </>
    );
  }
  return (
    <div className="mari-editor-panel space-y-3 p-4" data-lorebook-field="new-entry-placement">
      <h3 className="flex items-center gap-1 text-sm font-medium">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2">{fields}</div>
      {missing}
    </div>
  );
}
