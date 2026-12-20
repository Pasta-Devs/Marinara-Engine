/** Reasoning effort and verbosity levels with their own name in the catalog. */
const NAMED_LEVELS = new Set(["minimal", "low", "medium", "high", "xhigh", "max", "maximum"]);

/**
 * A reasoning effort or verbosity level as people read it: "Low" for the "low" that is saved and sent. A level
 * without a name of its own (a provider's own label) keeps its text with a capital first letter.
 */
export function generationLevelLabel(level: string, t: (key: string) => string): string {
  return NAMED_LEVELS.has(level)
    ? t(`generationParameters.level.${level}`)
    : level.charAt(0).toUpperCase() + level.slice(1);
}

type LevelChoice = {
  value: string | null;
  label: string | null;
  description?: string;
  providerDefault?: string;
  kind?: "off" | "default";
};

/**
 * The Reasoning Effort and Verbosity dropdown rows: each level named as people read it ("Extra high"), the unset
 * choice named by `unsetLabel`, and the provider's default level on the unset row's second line.
 */
export function generationLevelOptions(
  choices: readonly LevelChoice[],
  t: (key: string, options?: Record<string, unknown>) => string,
  unsetLabel: (choice: LevelChoice) => string,
  unsetValue: string,
): Array<{ value: string; label: string; description?: string }> {
  return choices.map((choice) => ({
    value: choice.value ?? unsetValue,
    label: choice.label !== null ? generationLevelLabel(choice.label, t) : unsetLabel(choice),
    description:
      (choice.providerDefault
        ? t("generationParameters.providerDefaultLevel", { level: generationLevelLabel(choice.providerDefault, t) })
        : choice.description) || undefined,
  }));
}
