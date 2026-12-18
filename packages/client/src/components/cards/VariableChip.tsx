import { Code2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { SettingsButton } from "../panels/settings/SettingControls";

/** One `{{name}}` card variable to insert into a field. */
export function VariableChip({ name, onInsert }: { name: string; onInsert: (name: string) => void }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <SettingsButton
      variant="chip"
      onClick={() => onInsert(name)}
      title={name}
      aria-label={localizeUi("ui.characters.onboarding.insertCardVariable", { value1: `{{${name}}}` })}
      className="mari-chrome-control--regular-label font-mono text-[0.6rem]"
    >
      <Code2 size="0.625rem" />
      {"{{" + name + "}}"}
    </SettingsButton>
  );
}
