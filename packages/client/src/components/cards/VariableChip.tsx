import { Code2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { SETTINGS_BUTTON_CLASS } from "../panels/settings/SettingControls";

/** One `{{name}}` card variable to insert into a field. */
export function VariableChip({ name, onInsert }: { name: string; onInsert: (name: string) => void }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <button
      type="button"
      onClick={() => onInsert(name)}
      title={name}
      aria-label={localizeUi("ui.characters.onboarding.insertCardVariable", { value1: `{{${name}}}` })}
      className={cn(
        SETTINGS_BUTTON_CLASS,
        "mari-chrome-control--chip mari-chrome-control--regular-label font-mono text-[0.6rem]",
      )}
    >
      <Code2 size="0.625rem" />
      {"{{" + name + "}}"}
    </button>
  );
}
