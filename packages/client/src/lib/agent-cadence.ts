import { translate } from "../localization/i18n";
export type AgentRunIntervalMeta = {
  label: string;
  help: string;
  defaultValue: number;
  min?: number;
  max: number;
};

function everyRunLabel(): string {
  return translate("agents.cadence.everyRun");
}

export function getAgentRunIntervalMeta(agentType: string, isBuiltIn = true): AgentRunIntervalMeta | null {
  switch (agentType) {
    case "illustrator":
      return {
        label: translate("ui.agents.agenteditor.imageRunInterval"),
        help: translate("agents.cadence.illustratorHelp"),
        defaultValue: 5,
        min: 0,
        max: 100,
      };
    case "lorebook-keeper":
      return {
        label: translate("ui.agents.agenteditor.runInterval"),
        help: translate("agents.cadence.keeperHelp"),
        defaultValue: 8,
        max: 100,
      };
    case "card-evolution-auditor":
      return {
        label: translate("ui.agents.agenteditor.runInterval"),
        help: translate("agents.cadence.auditorHelp"),
        defaultValue: 8,
        max: 100,
      };
    default:
      if (!isBuiltIn) {
        return {
          label: translate("agents.cadence.triggerCadence"),
          help: translate("agents.cadence.customHelp"),
          defaultValue: 1,
          max: 200,
        };
      }
      return null;
  }
}

export function getCadenceInputValue(value: number | ""): string {
  return value === 1 ? everyRunLabel() : String(value);
}

export function parseOptionalCadenceInputValue(value: string, max: number, min = 1): number | "" {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  if (everyRunLabel().toLowerCase().startsWith(trimmed.toLowerCase())) return 1;

  const parsed = parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : 1;
}

export function parseCadenceInputValue(value: string, fallback: number, max: number, min = 1): number {
  const parsed = parseOptionalCadenceInputValue(value, max, min);
  return parsed === "" ? fallback : parsed;
}

export function stepCadenceValue(value: number | "", delta: number, max: number, min = 1): number {
  const current = value === "" ? 1 : value;
  return Math.max(min, Math.min(max, current + delta));
}
