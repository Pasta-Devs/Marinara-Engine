import type { ChatMode } from "@marinara-engine/shared";
import { useTranslation } from "react-i18next";
import { FilterChips } from "../ui/FilterChips";

export type AgentModeFilterValue = "all" | ChatMode;

const MODE_FILTERS = [
  ["all", "ui.agents.agentcatalogview.allModes"],
  ["conversation", "ui.agents.agentcatalogview.conversationMode"],
  ["roleplay", "ui.agents.agentcatalogview.roleplayMode"],
  ["game", "ui.agents.agentcatalogview.gameMode"],
] as const;

export function AgentModeFilter({
  value,
  onChange,
  className,
  modes,
}: {
  value: AgentModeFilterValue;
  onChange: (value: AgentModeFilterValue) => void;
  className?: string;
  /** Limit the pills to these modes (All always shows); the Profiles tab has no Game profiles. */
  modes?: readonly ChatMode[];
}) {
  const { t } = useTranslation();
  return (
    <FilterChips
      className={className}
      label={t("ui.agents.agentcatalogview.filterByChatMode")}
      value={value}
      onChange={onChange}
      items={MODE_FILTERS.filter(([mode]) => mode === "all" || !modes || modes.includes(mode)).map(
        ([mode, labelKey]) => ({ id: mode as AgentModeFilterValue, label: t(labelKey) }),
      )}
    />
  );
}
