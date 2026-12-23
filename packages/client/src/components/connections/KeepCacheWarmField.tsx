import { useTranslation as useUiTranslation } from "react-i18next";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { DraftNumberInput } from "../ui/DraftNumberInput";

const DEFAULT_TIMES = 3;

/** How often an open chat's prompt cache is kept warm. `value`: 0 = off, -1 = no limit. */
export function KeepCacheWarmField({
  value,
  onChange,
  subscription,
}: {
  value: number;
  onChange: (value: number) => void;
  subscription: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mt-2 space-y-2">
      <SettingsSwitch
        label={localizeUi("ui.connections.connectioneditor.keepCacheWarm")}
        description={localizeUi(
          subscription
            ? "ui.connections.connectioneditor.keepCacheWarmSubscriptionDescription"
            : "ui.connections.connectioneditor.keepCacheWarmDescription",
        )}
        checked={value !== 0}
        onChange={(checked) => onChange(checked ? DEFAULT_TIMES : 0)}
      />
      {value !== 0 && (
        <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2">
          <div className="min-w-0">
            <span className="block text-sm font-medium">
              {localizeUi("ui.connections.connectioneditor.keepCacheWarmTimes")}
            </span>
            <span className="block text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("ui.connections.connectioneditor.keepCacheWarmTimesDescription")}
            </span>
          </div>
          <DraftNumberInput
            allowEmpty
            value={value === -1 ? null : value}
            min={1}
            max={999}
            onCommit={(times) => onChange(times ?? -1)}
            placeholder={localizeUi("ui.connections.connectioneditor.keepCacheWarmNoLimit")}
            className="mari-chrome-field mari-chrome-field--compact h-8 w-20 px-2 text-right text-xs"
            selectOnFocus
            commitOnValidChange
          />
        </label>
      )}
    </div>
  );
}
