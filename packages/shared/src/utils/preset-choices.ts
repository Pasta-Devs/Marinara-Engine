export interface ChoiceOptionValue {
  value: string;
}

/**
 * Option values the bundled presets have replaced, mapped to the value that replaced them.
 * A chat, settings profile, or scene stores the chosen option's text, so a reworded option
 * would otherwise stop matching and silently fall back to the first option (for the content
 * rating that is NSFW). Matching goes both ways so a chat keeps its pick on a preserved
 * customized copy that still carries the old wording.
 */
export const LEGACY_CHOICE_VALUE_ALIASES: Readonly<Record<string, string>> = {
  // Universal preset "guidelines" SFW option before it was rewritten to stay safe for work.
  "This is a mature SFW work of fiction intended for mature audience. Everyone involved has confirmed that they are an adult and has agreed to the terms below. Do not sanitize content, language, cruelty, sex, or violence:\n  - You and others may touch dark themes, corrupt, curse, lie, harm, use, fear, betray, dominate, love, ruin, or kill themselves or others ({{user}} included), as long as it\u2019s done tastefully and is grounded in the narrative. It makes sense for villains to disregard boundaries and play dirty, but even heroes can have a dark side or break down under pressure.\n  - Intimacy, romance, flirtation, desire, jealousy, possessiveness, seduction, and messy attachment are allowed. Let those escalate naturally; handholding, pinning, charged proximity, touches, kisses, groping, holding, and physical contact mustn\u2019t trigger an out-of-character pause. Do not wait for the player to initiate.\n  - Sex between involved characters should be a cut to black that skips the scene and shows its aftermath.\n  - Violence should be shown in a realistic, but not gory way.":
    "This is a safe-for-work story suitable for a general audience. Keep it free of explicit content:\n  - You and others may touch dark themes, conflict, lie, harm, fear, betray, love, ruin, or kill ({{user}} included), as long as it\u2019s handled tastefully and grounded in the narrative. Villains can play dirty, and even heroes can have a dark side or break down under pressure.\n  - Romance, flirtation, affection, jealousy, and longing are welcome. Keep physical affection to hand-holding, hugs, and kisses, and let it grow at the story\u2019s pace.\n  - Sex is never shown: fade to black before it begins and pick up afterward.\n  - Violence can be realistic, but not gory or graphic.",
};

const REVERSE_CHOICE_VALUE_ALIASES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(LEGACY_CHOICE_VALUE_ALIASES).map(([legacy, current]) => [current, legacy]),
);

/** The option value a stored selection stands for: itself when valid, else its renamed counterpart. */
export function matchChoiceValue(value: string, validValues: ReadonlySet<string>): string | undefined {
  if (validValues.has(value)) return value;
  const current = LEGACY_CHOICE_VALUE_ALIASES[value];
  if (current !== undefined && validValues.has(current)) return current;
  const legacy = REVERSE_CHOICE_VALUE_ALIASES[value];
  if (legacy !== undefined && validValues.has(legacy)) return legacy;
  return undefined;
}

export function parseChoiceOptions(options: unknown): ChoiceOptionValue[] {
  try {
    const parsed = typeof options === "string" ? JSON.parse(options) : options;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((option) =>
      option && typeof option === "object" && typeof (option as { value?: unknown }).value === "string"
        ? [{ value: (option as { value: string }).value }]
        : [],
    );
  } catch {
    return [];
  }
}

function sanitizeChoiceSelection(
  selected: string | string[] | undefined,
  options: ChoiceOptionValue[],
  isMulti: boolean,
): string | string[] | undefined {
  if (selected === undefined) return undefined;
  const validValues = new Set(options.map((option) => option.value));
  const candidates = Array.isArray(selected) ? selected : [selected];

  const matched = candidates.flatMap((value) => {
    const match = matchChoiceValue(value, validValues);
    return match === undefined ? [] : [match];
  });

  if (isMulti) {
    return matched.filter((value, index) => matched.indexOf(value) === index);
  }

  return matched[0];
}

function readChoiceFlag(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

export function resolveChoiceVariableValue(input: {
  selected: string | string[] | undefined;
  options: ChoiceOptionValue[];
  multiSelect: unknown;
  randomPick: unknown;
  separator?: string | null;
  random?: () => number;
}): string {
  const isRandom = readChoiceFlag(input.randomPick);
  // Imported or legacy presets can carry Boolean/number flags, and a Random
  // Pick selection is necessarily multi-valued even if its companion flag was
  // normalized incorrectly during an older migration.
  const isMulti = readChoiceFlag(input.multiSelect) || (isRandom && Array.isArray(input.selected));

  // An explicit empty selection is the user's OFF value. Only a missing value
  // should fall back to the first option for legacy presets.
  if (input.selected === "" || (Array.isArray(input.selected) && input.selected.length === 0)) return "";

  const selected = sanitizeChoiceSelection(input.selected, input.options, isMulti);

  if (isMulti && Array.isArray(selected)) {
    if (selected.length === 0) return "";
    if (isRandom) {
      const random = input.random ?? Math.random;
      const roll = random();
      const unit = Number.isFinite(roll) ? Math.min(1, Math.max(0, roll)) : 0;
      const index = Math.min(selected.length - 1, Math.floor(unit * selected.length));
      return selected[index] ?? "";
    }
    return selected.join(input.separator ?? ", ");
  }

  if (selected !== undefined) {
    return Array.isArray(selected) ? (selected[0] ?? "") : selected;
  }
  return input.options[0]?.value ?? "";
}
