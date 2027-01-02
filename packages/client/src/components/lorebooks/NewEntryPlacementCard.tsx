import type { LorebookEntryPosition, LorebookNewEntryPlacement } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Select } from "../ui/Select";

export const DEFAULT_NEW_ENTRY_PLACEMENT: LorebookNewEntryPlacement = { position: 0, outletName: "", depth: 4 };

/** The lorebook's "New entries" setting: where entries go when whatever creates them names no position. */
export function NewEntryPlacementCard({
  value,
  onChange,
}: {
  value: LorebookNewEntryPlacement;
  onChange: (next: LorebookNewEntryPlacement) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const outletNameMissing = value.position === 7 && !value.outletName.trim();
  return (
    <div className="mari-editor-card" data-lorebook-field="new-entry-placement">
      <h3 className="mari-editor-card-title flex items-center gap-1">
        {localizeUi("ui.lorebooks.newentryplacementcard.title")}{" "}
        <HelpTooltip text={localizeUi("ui.lorebooks.newentryplacementcard.help")} />
      </h3>
      <div className="mari-editor-grid mari-editor-grid--fields">
        <div>
          <label htmlFor="lorebook-editor-new-entry-position" className="mari-editor-label mb-1.5 flex items-center">
            {localizeUi("ui.lorebooks.lorebookentryrow.position")}
          </label>
          <Select
            id="lorebook-editor-new-entry-position"
            value={String(value.position)}
            onChange={(next) => onChange({ ...value, position: Number(next) as LorebookEntryPosition })}
            label={localizeUi("ui.lorebooks.lorebookentryrow.position")}
            className="mari-editor-field w-full min-w-0"
            options={[
              { value: "0", label: localizeUi("ui.lorebooks.lorebookentryrow.beforeCharacter") },
              { value: "1", label: localizeUi("ui.lorebooks.lorebookentryrow.afterCharacter") },
              { value: "2", label: localizeUi("ui.lorebooks.lorebookentryrow.atDepth") },
              { value: "7", label: localizeUi("ui.lorebooks.lorebookentryrow.outlet") },
            ]}
          />
        </div>
        {value.position === 2 && (
          <div>
            <label
              htmlFor="lorebook-editor-new-entry-depth"
              className="mari-editor-label mb-1.5 flex items-center gap-1"
            >
              {localizeUi("ui.lorebooks.lorebookentryrow.depth")}{" "}
              <HelpTooltip
                text={localizeUi("ui.lorebooks.lorebookentryrow.depthMessagesBackFromTheLatestWhereThisEntry")}
              />
            </label>
            <DraftNumberInput
              id="lorebook-editor-new-entry-depth"
              min={0}
              max={9999}
              value={value.depth}
              allowEmpty
              commitOnValidChange
              onCommit={(next) => onChange({ ...value, depth: next ?? DEFAULT_NEW_ENTRY_PLACEMENT.depth })}
              className="mari-editor-field h-10 w-full"
            />
          </div>
        )}
        {value.position === 7 && (
          <div>
            <label
              htmlFor="lorebook-editor-new-entry-outlet"
              className="mari-editor-label mb-1.5 flex items-center gap-1"
            >
              {localizeUi("ui.lorebooks.expandeddrawer.outletName")}{" "}
              <HelpTooltip
                text={localizeUi("ui.lorebooks.expandeddrawer.outletNameHelp", { macro: "{{outlet::name}}" })}
              />
            </label>
            <input
              id="lorebook-editor-new-entry-outlet"
              type="text"
              value={value.outletName}
              onChange={(event) => onChange({ ...value, outletName: event.target.value })}
              maxLength={200}
              placeholder={localizeUi("ui.lorebooks.expandeddrawer.outletNamePlaceholder")}
              aria-describedby={outletNameMissing ? "lorebook-editor-new-entry-outlet-hint" : undefined}
              className="mari-editor-field h-10 w-full"
            />
            {outletNameMissing && (
              <p
                id="lorebook-editor-new-entry-outlet-hint"
                className="mt-1.5 text-xs text-[var(--marinara-editor-muted)]"
              >
                {localizeUi("ui.lorebooks.newentryplacementcard.outletNameMissing")}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
