/**
 * #7760: Professor Mari reads and writes a card's interactive onboarding
 * (`data.extensions.onboarding`) through `character.onboarding.get|update`.
 * The server does the parts a model is bad at (ids, option values, list
 * merging) and refuses a block the editor couldn't read or that wouldn't work,
 * with messages she can fix and retry.
 */
import {
  characterOnboardingSchema,
  characterOnboardingVariableSchema,
  ONBOARDING_MAX_QUESTIONS,
  readConvoBehaviorInstruction,
  resolveOnboardingPersona,
  validateOnboarding,
  withUniqueOnboardingIds,
  type CharacterOnboarding,
  type OnboardingAnswers,
  type OnboardingCardFields,
  type OnboardingIssue,
} from "@marinara-engine/shared";
import { newId } from "../../utils/id-generator.js";
import { assertOnboardingMacros } from "./macro-lint.js";

type Row = Record<string, unknown>;

const isRecord = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" ? value : "");

const ONBOARDING_KEYS = Object.keys(characterOnboardingSchema.shape);
const QUESTION_LISTS = ["variables", "cardVariables"] as const;
// Zod drops unknown keys, so a typo like `allowcustom` would save without taking effect. `name` is
// accepted as an alias for `variableName`.
const QUESTION_KEYS = new Set([...Object.keys(characterOnboardingVariableSchema.shape), "name"]);
const OPTION_KEYS = new Set(["id", "label", "value", "description"]);

/** Unknown keys inside each question and option of the lists sent, as fixable messages. */
function unknownNestedKeys(patch: Row): string[] {
  const problems: string[] = [];
  for (const list of QUESTION_LISTS) {
    const questions = patch[list];
    if (!Array.isArray(questions)) continue;
    questions.forEach((question, index) => {
      if (!isRecord(question)) return;
      const where = `${list}[${index}]${typeof question.variableName === "string" ? ` (${question.variableName})` : ""}`;
      const bad = Object.keys(question).filter((key) => !QUESTION_KEYS.has(key));
      if (bad.length > 0) problems.push(`${where} has unknown key(s): ${bad.join(", ")}.`);
      if (!Array.isArray(question.options)) return;
      for (const option of question.options) {
        const badOption = isRecord(option) ? Object.keys(option).filter((key) => !OPTION_KEYS.has(key)) : [];
        if (badOption.length > 0) problems.push(`An option in ${where} has unknown key(s): ${badOption.join(", ")}.`);
      }
    });
  }
  return problems;
}

/** The card text character questions feed, read the way the editor reads it. */
export function onboardingCardFields(data: Row): OnboardingCardFields {
  const extensions = isRecord(data.extensions) ? data.extensions : {};
  return {
    description: text(data.description),
    personality: text(data.personality),
    backstory: text(extensions.backstory),
    appearance: text(extensions.appearance),
    scenario: text(data.scenario),
    aboutMe: text(extensions.aboutMe),
    convoBehavior: readConvoBehaviorInstruction(extensions.convoBehavior),
  };
}

/** The stored block; `unreadable` when one exists that the schema rejects (the editor shows "Start over"). */
function readStoredOnboarding(data: Row): { onboarding: CharacterOnboarding | null; unreadable: boolean } {
  const extensions = isRecord(data.extensions) ? data.extensions : {};
  if (extensions.onboarding === undefined) return { onboarding: null, unreadable: false };
  const parsed = characterOnboardingSchema.safeParse(extensions.onboarding);
  return parsed.success ? { onboarding: parsed.data, unreadable: false } : { onboarding: null, unreadable: true };
}

/** A plain string is a label; a blank option value means "same as the label", like in the editor. */
function normalizeOption(option: unknown): unknown {
  if (typeof option === "string") {
    const label = option.trim();
    return label ? { id: newId(), label, value: label } : null;
  }
  if (!isRecord(option)) return option;
  const label = text(option.label);
  return { ...option, id: text(option.id) || newId(), label, value: text(option.value) || label };
}

function normalizeQuestion(question: unknown): unknown {
  if (!isRecord(question)) return question;
  const options = Array.isArray(question.options)
    ? question.options.map(normalizeOption).filter((option) => option !== null)
    : question.options;
  return {
    ...question,
    id: text(question.id) || newId(),
    variableName: question.variableName ?? question.name,
    options,
  };
}

function describeIssue(issue: OnboardingIssue, onboarding: CharacterOnboarding): string {
  switch (issue.code) {
    case "emptyName":
      return `A question has no variableName (id ${issue.variableId}).`;
    case "invalidName":
      return `"${issue.name}" is not a valid variableName: use letters, digits and _, starting with a letter or _.`;
    case "reservedName":
      return `"${issue.name}" is a built-in macro name, so its answer would never show. Pick another name.`;
    case "duplicateName":
      return `More than one question is named "${issue.name}". Names must be unique across both question lists.`;
    case "unknownOptionName":
      return `An option value uses {{${issue.name}}}, but no question has that name.`;
    case "plainIf":
      return `The ${issue.field} field has {{if ...}}. Conditions need a #: {{#if name == value}}...{{/if}}.`;
    case "unknownName":
      return `The ${issue.field} field uses {{${issue.name}}}, but no question has that name (names are case-sensitive). When removing this question, send the corrected template field in onboarding alongside questionOps.`;
    case "unused": {
      const isCard = onboarding.cardVariables.some(
        (variable) => variable.id === issue.variableId && variable.variableName === issue.name,
      );
      return isCard
        ? `Character question "${issue.name}" isn't used in the card's description, personality, backstory, appearance, scenario, About me or behavior, so it is skipped. Add {{${issue.name}}} there with character.update.`
        : `Question "${issue.name}" isn't used in any of the five template fields, so players won't be asked it.`;
    }
  }
}

function checkOnboarding(onboarding: CharacterOnboarding, card: OnboardingCardFields) {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const issue of validateOnboarding(onboarding, card)) {
    (issue.code === "unused" ? warnings : errors).push(describeIssue(issue, onboarding));
  }
  return { errors, warnings };
}

/** Each choice question answered with its first option, free text with `[name]`: shows where answers land. */
function samplePersona(onboarding: CharacterOnboarding) {
  const answers: OnboardingAnswers = {};
  for (const variable of onboarding.variables) {
    if (!variable.variableName) continue;
    const first = variable.options[0];
    answers[variable.variableName] = first ? { optionIds: [first.id] } : { text: `[${variable.variableName}]` };
  }
  return resolveOnboardingPersona(onboarding, answers);
}

/** `character.onboarding.get` output. */
export function describeCharacterOnboarding(data: Row) {
  const { onboarding, unreadable } = readStoredOnboarding(data);
  if (!onboarding) {
    return {
      onboarding: null,
      note: unreadable
        ? "The card has an onboarding block the editor can't read. character.onboarding.update with a full block replaces it."
        : "The card has no onboarding yet.",
    };
  }
  const { errors, warnings } = checkOnboarding(onboarding, onboardingCardFields(data));
  return { onboarding, errors, warnings, samplePersona: samplePersona(onboarding) };
}

/** Operations are scoped to one question list. Unknown input is checked before merging. */
function mergeQuestionOps(stored: CharacterOnboarding, patch: Row, input: unknown) {
  const counts = { added: 0, updated: 0, removed: 0 };
  const lists: Row = {};
  if (input === undefined) return { lists, counts };
  if (
    !isRecord(input) ||
    Object.keys(input).some((key) => !QUESTION_LISTS.includes(key as (typeof QUESTION_LISTS)[number]))
  ) {
    throw new Error("questionOps must contain only variables and cardVariables.");
  }
  for (const list of QUESTION_LISTS) {
    const ops = input[list];
    if (ops === undefined) continue;
    if (list in patch) throw new Error(`Send either the whole list or questionOps for ${list}, not both.`);
    if (!isRecord(ops) || Object.keys(ops).some((key) => !["add", "update", "remove", "after"].includes(key))) {
      throw new Error(`questionOps.${list} accepts add, update, remove and after.`);
    }
    for (const key of ["add", "update", "remove"]) {
      if (ops[key] !== undefined && !Array.isArray(ops[key])) throw new Error(`${list}.${key} must be an array.`);
    }
    const questions: Row[] = stored[list].map((question) => ({ ...question }));
    const find = (selector: unknown) => {
      if (typeof selector !== "string" || !selector)
        throw new Error("Question selector must be a nonempty id or variableName.");
      const byId = questions.filter((question) => question.id === selector);
      const matches = byId.length ? byId : questions.filter((question) => question.variableName === selector);
      if (matches.length !== 1) {
        throw new Error(
          `Unknown or ambiguous question "${selector}" in ${list}. Available names: ${questions.map((question) => question.variableName).join(", ")}.`,
        );
      }
      return questions.indexOf(matches[0]!);
    };
    for (const update of (ops.update ?? []) as unknown[]) {
      if (!isRecord(update)) throw new Error("Each question update must be an object.");
      const problems = unknownNestedKeys({ [list]: [update] });
      if (problems.length) throw new Error(problems.join("\n"));
      const index = find(update.id ?? update.variableName ?? update.name);
      const fields = { ...update };
      if (fields.variableName === undefined && fields.name !== undefined) fields.variableName = fields.name;
      questions[index] = normalizeQuestion({ ...questions[index], ...fields }) as Row;
      counts.updated++;
    }
    for (const selector of (ops.remove ?? []) as unknown[]) {
      questions.splice(find(selector), 1);
      counts.removed++;
    }
    const additions = (ops.add ?? []) as unknown[];
    const problems = unknownNestedKeys({ [list]: additions });
    if (problems.length) throw new Error(problems.join("\n"));
    const index = ops.after === undefined ? questions.length : find(ops.after) + 1;
    questions.splice(index, 0, ...additions.map((question) => normalizeQuestion(question) as Row));
    counts.added += additions.length;
    lists[list] = questions;
  }
  return { lists, counts };
}

const WRAPPER_KEYS = ["onboarding", "patch", "data"];

/**
 * `character.onboarding.update`: keys in `patch` replace, omitted keys stay, and
 * a question list sent replaces the whole list. Throws with every problem when
 * the result would be unreadable or broken; `unused` questions are warnings.
 */
export function buildOnboardingUpdate(
  data: Row,
  patch: unknown,
  questionOps?: unknown,
): {
  onboarding: CharacterOnboarding;
  warnings: string[];
  counts: { added: number; updated: number; removed: number };
} {
  if (patch === undefined && questionOps !== undefined) patch = {};
  if (!isRecord(patch)) throw new Error("character.onboarding.update needs an onboarding object.");
  const unknownKeys = Object.keys(patch).filter((key) => !ONBOARDING_KEYS.includes(key));
  if (unknownKeys.length > 0) {
    // A model that escapes a closing quote turns the rest of its string into keys ("}}",backstory").
    // Say that out loud, or the model keeps "fixing" the field names it never got wrong.
    const cut = unknownKeys.some(
      (key) => key.includes('"') || key.includes("{") || key.includes("}") || key.includes("\\"),
    );
    // A wrapper key holding an object means the whole block went one level too deep.
    const wrapped = unknownKeys.some((key) => WRAPPER_KEYS.includes(key) && isRecord(patch[key]));
    const hint =
      (cut
        ? ' A key containing a quote or a brace usually means a string value was cut by an unescaped " — resend each value as one plain JSON string, with no escaped quotes.'
        : "") +
      (wrapped
        ? " The block is nested one level too deep: send its fields directly as the `onboarding` argument."
        : "");
    throw new Error(
      `Unknown onboarding key(s): ${unknownKeys.join(", ")}. Use ${ONBOARDING_KEYS.join(", ")} (variables = persona questions, cardVariables = character questions).${hint}`,
    );
  }
  assertOnboardingMacros(patch);
  const nested = unknownNestedKeys(patch);
  if (nested.length > 0) {
    throw new Error(
      `Onboarding not saved. Fix and retry:\n- ${nested.join("\n- ")}\nQuestion keys: variableName, question, options, allowCustom, multiSelect, separator, displayMode, optionSort. Option keys: label, value, description.`,
    );
  }
  const existing = readStoredOnboarding(data).onboarding;
  if (questionOps !== undefined && !existing)
    throw new Error("questionOps needs a stored onboarding block. Send a full block first.");
  const stored = existing ?? characterOnboardingSchema.parse({});
  const { lists, counts } = mergeQuestionOps(stored, patch, questionOps);
  const merged: Row = { ...stored, ...patch };
  for (const list of QUESTION_LISTS) {
    if (Array.isArray(patch[list])) merged[list] = patch[list].map(normalizeQuestion);
  }
  Object.assign(merged, lists);
  assertOnboardingMacros(merged);
  const parsed = characterOnboardingSchema.safeParse(merged);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join(".") || "onboarding"}: ${issue.message}`);
    throw new Error(`Onboarding not saved, the block doesn't match the shape:\n- ${problems.join("\n- ")}`);
  }
  for (const list of QUESTION_LISTS) {
    if (parsed.data[list].length > ONBOARDING_MAX_QUESTIONS) {
      throw new Error(`Onboarding not saved: ${list} has more than ${ONBOARDING_MAX_QUESTIONS} questions.`);
    }
  }
  const onboarding = withUniqueOnboardingIds(parsed.data);
  const { errors, warnings } = checkOnboarding(onboarding, onboardingCardFields(data));
  if (errors.length > 0) throw new Error(`Onboarding not saved. Fix and retry:\n- ${errors.join("\n- ")}`);
  return { onboarding, warnings, counts };
}
