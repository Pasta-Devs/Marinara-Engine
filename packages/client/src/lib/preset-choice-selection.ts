import type { ChoiceDisplayMode, ChoiceOption, ChoiceOptionSort } from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

export type PresetChoiceSelections = Record<string, string | string[]>;

export interface PresetVariableOptionData {
  id: string;
  variableName: string;
  question: string;
  options: ChoiceOption[];
  multiSelect: boolean;
  randomPick: boolean;
  displayMode: ChoiceDisplayMode;
  optionSort: ChoiceOptionSort;
}

interface PresetChoiceVariable {
  variableName: string;
  options: ReadonlyArray<{ value: string }>;
  multiSelect: boolean;
}

function readChoiceDisplayMode(value: unknown): ChoiceDisplayMode {
  return value === "buttons" || value === "listbox" ? value : "auto";
}

function readChoiceOptionSort(value: unknown): ChoiceOptionSort {
  return value === "alphabetical" ? "alphabetical" : "manual";
}

export function parsePresetChoiceBlocks(rawBlocks: unknown): PresetVariableOptionData[] {
  if (!Array.isArray(rawBlocks)) return [];
  return rawBlocks.map((cb: Record<string, unknown>) => {
    let opts: ChoiceOption[] = [];
    try {
      opts = typeof cb.options === "string" ? JSON.parse(cb.options) : ((cb.options as ChoiceOption[]) ?? []);
    } catch {
      // Malformed saved options: the block shows with none.
    }
    return {
      id: String(cb.id ?? ""),
      variableName: String(cb.variableName ?? cb.variable_name ?? "unknown"),
      question: String(cb.question ?? translate("ui.presets.sectionstab.chooseAnOption")),
      options: opts,
      multiSelect: cb.multiSelect === "true" || cb.multiSelect === true || cb.multi_select === "true",
      randomPick: cb.randomPick === "true" || cb.randomPick === true || cb.random_pick === "true",
      displayMode: readChoiceDisplayMode(cb.displayMode ?? cb.display_mode),
      optionSort: readChoiceOptionSort(cb.optionSort ?? cb.option_sort),
    };
  });
}

export function parsePresetDefaultChoices(preset: unknown): PresetChoiceSelections {
  if (!preset || typeof preset !== "object") return {};
  try {
    const record = preset as Record<string, unknown>;
    const raw = record.defaultChoices ?? record.default_choices;
    return typeof raw === "string" ? JSON.parse(raw) : ((raw as PresetChoiceSelections) ?? {});
  } catch {
    return {};
  }
}

export function sanitizeChoiceSelection(
  variable: Pick<PresetVariableOptionData, "options" | "multiSelect">,
  selection: string | string[] | undefined,
): string | string[] | undefined {
  const validValues = new Set(variable.options.map((opt) => opt.value));
  const candidates = Array.isArray(selection) ? selection : typeof selection === "string" ? [selection] : [];

  if (variable.multiSelect) {
    return candidates.filter((value, index) => validValues.has(value) && candidates.indexOf(value) === index);
  }

  return candidates.find((value) => validValues.has(value));
}

export function fallbackChoiceSelection(
  variable: Pick<PresetVariableOptionData, "options" | "multiSelect" | "randomPick">,
  random = Math.random,
): string | string[] | undefined {
  if (variable.multiSelect) return [];
  if (variable.randomPick && variable.options.length > 0) {
    return variable.options[Math.floor(random() * variable.options.length)]?.value;
  }
  return variable.options[0]?.value;
}

export interface ResolvePresetChoiceSelectionsOptions {
  /**
   * When true, single-select `randomPick` variables keep the preset's saved default
   * (matching server-side prompt assembly) instead of discarding it for a fresh roll.
   */
  useSavedDefaultsForRandomPick?: boolean;
}

function resolveSingleChoiceValue(
  variable: Pick<PresetVariableOptionData, "options" | "multiSelect">,
  value: string | string[],
  fallback: string | string[] | undefined,
): string | string[] {
  // Single-select variables treat explicit "" as OFF (matching server resolveChoiceVariableValue).
  if (value === "" && !variable.multiSelect) {
    return "";
  }
  return sanitizeChoiceSelection(variable, value) ?? fallback ?? "";
}

export function resolvePresetChoiceSelections(
  variables: readonly PresetVariableOptionData[],
  existingChoices: PresetChoiceSelections,
  defaultChoices: PresetChoiceSelections,
  fallbackSelections: PresetChoiceSelections,
  options?: ResolvePresetChoiceSelectionsOptions,
): PresetChoiceSelections {
  if (!variables.length) return {};
  const useSavedDefaultsForRandomPick = options?.useSavedDefaultsForRandomPick === true;
  const initial: PresetChoiceSelections = {};
  for (const v of variables) {
    const existing = existingChoices[v.variableName];
    const saved = defaultChoices[v.variableName];
    if (existing !== undefined) {
      initial[v.variableName] = resolveSingleChoiceValue(v, existing, fallbackSelections[v.variableName]);
    } else if (saved !== undefined && (useSavedDefaultsForRandomPick || !(v.randomPick && !v.multiSelect))) {
      initial[v.variableName] = resolveSingleChoiceValue(v, saved, fallbackSelections[v.variableName]);
    } else if (v.multiSelect) {
      initial[v.variableName] = [];
    } else {
      initial[v.variableName] = fallbackSelections[v.variableName] ?? "";
    }
  }
  return initial;
}

/**
 * Check whether every preset variable has a valid UI selection.
 *
 * An empty string is a valid single-select value: preset authors use blank
 * options to mean "insert nothing". Boolean variables and empty multi-select
 * arrays are also intentionally valid states.
 */
export function arePresetChoiceSelectionsComplete(
  variables: readonly PresetChoiceVariable[],
  selections: PresetChoiceSelections,
): boolean {
  return variables.every((variable) => {
    const selection = selections[variable.variableName];

    if (variable.multiSelect) return Array.isArray(selection);
    if (typeof selection !== "string") return false;
    if (variable.options.length === 1) return true;

    // Explicit "" is a valid OFF selection for single-select variables (matching resolveChoiceVariableValue).
    return selection === "" || variable.options.some((option) => option.value === selection);
  });
}
