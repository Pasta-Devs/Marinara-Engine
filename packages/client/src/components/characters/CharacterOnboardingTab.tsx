// A character's Onboarding section: the card's skeleton persona, the questions players answer and the preview.
import { CardProseSectionHeader as SectionHeader, CardProseTextarea as TextareaTab } from "../cards/CardProse";
import { VariableChip } from "../cards/VariableChip";
// ──────────────────────────────────────────────
// Character Editor — Full-page detail view
// Replaces the chat area when editing a character.
// Sections: Metadata, Card, Convo, Lorebook, Sprites, Gallery, Colors, Voice, Stats, Advanced
// ──────────────────────────────────────────────
import { useState, useEffect, useRef, useMemo } from "react";
import { ONBOARDING_FIELD_COPY } from "./onboarding-field-copy";
import { AlertTriangle, Sparkles } from "lucide-react";
import { PresetVariablesEditor } from "../presets/PresetVariablesEditor";
import { generateClientId } from "../../lib/utils";
import { readConvoBehaviorInstruction } from "@marinara-engine/shared";
import { EditorSectionAnchor } from "../ui/EditorSectionJumps";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import {
  characterOnboardingSchema,
  findPersonaVariableUses,
  getOnboardingVariables,
  getRelevantOnboardingVariables,
  hasOnboardingContent,
  MAX_CARD_VARIABLES,
  ONBOARDING_MAX_QUESTIONS,
  ONBOARDING_PERSONA_FIELDS,
  ONBOARDING_PLAYER_VARIABLE,
  resolveOnboardingPersona,
  resolveOnboardingQuestions,
  withUniqueOnboardingIds,
  validateOnboarding,
  type CharacterData,
  type CharacterOnboarding,
  type CharacterOnboardingVariable,
  type OnboardingAnswers,
  type OnboardingCardFields,
  type OnboardingIssue,
  type OnboardingPersonaField,
} from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";

const ONBOARDING_ISSUE_KEYS: Record<Exclude<OnboardingIssue["code"], "plainIf" | "unknownName">, string> = {
  emptyName: "ui.characters.onboarding.issueEmptyName",
  invalidName: "ui.characters.onboarding.issueInvalidName",
  reservedName: "ui.characters.onboarding.issueReservedName",
  duplicateName: "ui.characters.onboarding.issueDuplicateName",
  unused: "ui.characters.onboarding.issueUnused",
  unknownOptionName: "ui.characters.onboarding.issueUnknownOptionName",
};

/**
 * A new onboarding question: free text until the author adds options.
 * Both lists share one name space — the validator rejects a name used twice
 * across them, because the two are answered in one window — so the suggestion
 * has to consider the other list's names too.
 */
function createOnboardingVariable(
  existing: CharacterOnboardingVariable[],
  otherList: CharacterOnboardingVariable[] = [],
): CharacterOnboardingVariable {
  const names = new Set([...existing, ...otherList].map((variable) => variable.variableName));
  let index = existing.length + 1;
  while (names.has(`question_${index}`)) index++;
  return {
    id: generateClientId(),
    variableName: `question_${index}`,
    question: "",
    options: [],
    allowCustom: false,
    multiSelect: false,
    separator: ", ",
    displayMode: "auto",
    optionSort: "manual",
  };
}

/**
 * The card's skeleton persona: the persona Card fields, the questions players
 * answer, and a preview resolved with example answers. Turning it off keeps
 * everything written here; only `enabled` changes.
 */
export function OnboardingTab({
  characterId,
  formData,
  updateExtension,
}: {
  characterId: string | null;
  formData: CharacterData;
  updateExtension: (key: string, value: unknown) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const parsedOnboarding = useMemo(
    // Only a missing block means "empty"; a stored `null` is unreadable like any other bad value.
    () =>
      characterOnboardingSchema.safeParse(
        formData.extensions.onboarding === undefined ? {} : formData.extensions.onboarding,
      ),
    [formData.extensions.onboarding],
  );
  // A block the schema can't read is never shown as empty defaults: any edit
  // would then replace the author's data. It stays untouched until the author
  // explicitly starts over.
  const unreadable = !parsedOnboarding.success;
  const onboarding = useMemo(
    () =>
      // Unique ids: edits, deletes and reorders go by id (a hand-edited card may repeat one).
      (parsedOnboarding.success
        ? withUniqueOnboardingIds(parsedOnboarding.data as CharacterOnboarding)
        : characterOnboardingSchema.parse({})) as CharacterOnboarding,
    [parsedOnboarding],
  );
  // Edits can land in the same tick (e.g. two debounced option inputs), so each
  // one merges onto the latest value instead of this render's snapshot.
  const latestRef = useRef(onboarding);
  useEffect(() => {
    latestRef.current = onboarding;
  }, [onboarding]);
  const update = (
    patch: Partial<CharacterOnboarding> | ((latest: CharacterOnboarding) => Partial<CharacterOnboarding>),
  ) => {
    if (unreadable) return;
    const latest = latestRef.current;
    const next = { ...latest, ...(typeof patch === "function" ? patch(latest) : patch) };
    latestRef.current = next;
    updateExtension("onboarding", next);
  };
  const setVariables = (change: (variables: CharacterOnboardingVariable[]) => CharacterOnboardingVariable[]) =>
    update((latest) => ({ variables: change(latest.variables) }));
  const setCardVariables = (change: (variables: CharacterOnboardingVariable[]) => CharacterOnboardingVariable[]) =>
    update((latest) => ({ cardVariables: change(latest.cardVariables) }));

  // The text a card question's `{{name}}` has to appear in to be asked: what the
  // prompt macro-resolves for this character. Passing it lets the validator say
  // which card questions nothing uses yet.
  const cardFields: OnboardingCardFields = useMemo(
    () => ({
      description: formData.description,
      personality: formData.personality,
      backstory: (formData.extensions.backstory as string) ?? "",
      appearance: (formData.extensions.appearance as string) ?? "",
      scenario: formData.scenario,
      aboutMe: (formData.extensions.aboutMe as string) ?? "",
      convoBehavior: readConvoBehaviorInstruction(formData.extensions.convoBehavior),
    }),
    [
      formData.description,
      formData.personality,
      formData.scenario,
      formData.extensions.backstory,
      formData.extensions.appearance,
      formData.extensions.aboutMe,
      formData.extensions.convoBehavior,
    ],
  );
  const issues = useMemo(() => validateOnboarding(onboarding, cardFields), [onboarding, cardFields]);
  const plainIfFields = new Set<OnboardingPersonaField>();
  const unknownNames: Partial<Record<OnboardingPersonaField, string[]>> = {};
  for (const issue of issues) {
    if (issue.code === "plainIf") plainIfFields.add(issue.field);
    else if (issue.code === "unknownName") (unknownNames[issue.field] ??= []).push(issue.name);
  }
  // An issue carries its question's id and name but no list tag, and the two
  // lists may repeat an id (withUniqueOnboardingIds keeps ids unique per list, not
  // across them). The pair is therefore what says which list an issue is about,
  // bar a question typed identically into both — same id, same name, which
  // `duplicateName` reports anyway. ponytail: a `list` on OnboardingIssue would
  // make this exact, but that changes a shared result shape every caller reads.
  const questionKey = (variableId: string, name: string) => `${variableId}\u0000${name}`;
  const issuesByQuestion = (
    variables: CharacterOnboardingVariable[],
    unusedKey: string | undefined,
  ): Record<string, string> => {
    const keys = new Set(variables.map((variable) => questionKey(variable.id, variable.variableName)));
    const messages: Record<string, string> = {};
    // One message per question, and a real problem wins over the "unused" warning.
    for (const issue of [...issues].sort((a, b) => Number(a.code === "unused") - Number(b.code === "unused"))) {
      if (issue.code === "plainIf" || issue.code === "unknownName") continue;
      if (!keys.has(questionKey(issue.variableId, issue.name))) continue;
      const key = issue.code === "unused" && unusedKey ? unusedKey : ONBOARDING_ISSUE_KEYS[issue.code];
      messages[issue.variableId] ??= localizeUi(key, { value1: issue.name });
    }
    return messages;
  };
  const variableIssues = issuesByQuestion(onboarding.variables, undefined);
  // `unused` is the one code whose text differs: each list names its own fields.
  const cardVariableIssues = issuesByQuestion(
    onboarding.cardVariables ?? [],
    "ui.characters.onboarding.issueUnusedCard",
  );
  // A greeting that uses a persona question's name is filled in only when the
  // player creates that persona in the wizard; otherwise the tag shows as written.
  const greetingPersonaUses = useMemo(
    () =>
      findPersonaVariableUses(onboarding, [
        formData.first_mes,
        ...((formData.alternate_greetings as string[] | undefined) ?? []),
      ]),
    [onboarding, formData.first_mes, formData.alternate_greetings],
  );

  // Example answers, like the prompt-override preview: the first option of a
  // choice, the variable's own name for free text.
  const preview = useMemo(() => {
    // No prototype, so a question named `__proto__` or `toString` is just a key.
    const answers: OnboardingAnswers = Object.create(null);
    answers[ONBOARDING_PLAYER_VARIABLE] = { text: `‹${ONBOARDING_PLAYER_VARIABLE}›` };
    for (const variable of onboarding.variables) {
      const first = variable.options[0];
      answers[variable.variableName] = first ? { optionIds: [first.id] } : { text: `‹${variable.variableName}›` };
    }
    return {
      answers,
      persona: resolveOnboardingPersona(onboarding, answers),
      asked: getRelevantOnboardingVariables(onboarding, answers),
    };
  }, [onboarding]);
  const previewQuestions = useMemo(
    () => resolveOnboardingQuestions(onboarding, preview.answers, formData.name),
    [onboarding, preview.answers, formData.name],
  );
  const previewText = ONBOARDING_PERSONA_FIELDS.filter((field) => preview.persona[field])
    .map((field) => `${localizeUi(ONBOARDING_FIELD_COPY[field].title)}:\n${preview.persona[field]}`)
    .join("\n\n");
  const codeClass = "mari-editor-chip mari-editor-chip--accent rounded px-1 font-mono text-[0.625rem]";

  // Variable chips (like the prompt-override editor) show under the field last
  // focused; clicking one inserts it at the caret.
  const [activeField, setActiveField] = useState<OnboardingPersonaField | null>(null);
  const fieldRefs = useRef<Partial<Record<OnboardingPersonaField, HTMLTextAreaElement | null>>>({});
  const variableNames = [
    ...new Set(
      getOnboardingVariables(onboarding)
        .map((variable) => variable.variableName.trim())
        .filter(Boolean),
    ),
  ];
  const insertVariable = (field: OnboardingPersonaField, name: string) => {
    const token = "{{" + name + "}}";
    const textarea = fieldRefs.current[field];
    const current = latestRef.current[field];
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? current.length;
    update({ [field]: current.slice(0, start) + token + current.slice(end) });
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <div data-mari-field="extensions.onboarding">
      {unreadable && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-xs"
        >
          <AlertTriangle size="0.875rem" className="shrink-0 text-[var(--marinara-app-accent-static)]" aria-hidden />
          <span className="min-w-0 flex-1">{localizeUi("ui.characters.onboarding.unreadable")}</span>
          <button
            type="button"
            onClick={() => updateExtension("onboarding", characterOnboardingSchema.parse({}))}
            className="mari-editor-action mari-editor-action--compact px-2 py-1 text-[0.625rem]"
          >
            {localizeUi("ui.characters.onboarding.startOver")}
          </button>
        </div>
      )}
      <SettingsSwitch
        label={<span className="font-medium">{localizeUi("ui.characters.onboarding.enable")}</span>}
        description={localizeUi("ui.characters.onboarding.enableHelp")}
        checked={onboarding.enabled}
        disabled={unreadable}
        onChange={(enabled) => update({ enabled })}
        labelPosition="start"
        className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
      />
      {onboarding.enabled && (
        <>
          {!hasOnboardingContent(onboarding) && (
            <p
              role="status"
              className="mt-3 flex items-start gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-[0.6875rem] text-[var(--muted-foreground)]"
            >
              <AlertTriangle
                size="0.75rem"
                className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]"
                aria-hidden
              />
              <span>{localizeUi("ui.characters.onboarding.emptyOnboarding")}</span>
            </p>
          )}
          <div className="mari-editor-panel mt-4 space-y-2 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-semibold">
              <Sparkles size="0.875rem" className="mari-chrome-accent-icon mari-accent-animated" />
              {localizeUi("ui.characters.onboarding.tutorialTitle")}
            </p>
            <ol className="list-decimal space-y-1.5 pl-5 text-[var(--muted-foreground)]">
              <li>
                {localizeUi("ui.characters.onboarding.tutorialQuestionsBefore")}{" "}
                <code className={codeClass}>faction</code>
                {localizeUi("ui.characters.onboarding.tutorialQuestionsMiddle")}{" "}
                <code className={codeClass}>{"{{faction}}"}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialQuestionsAfter")}
              </li>
              <li>{localizeUi("ui.characters.onboarding.tutorialFields")}</li>
              <li>{localizeUi("ui.characters.onboarding.tutorialCardQuestions")}</li>
              <li>
                {localizeUi("ui.characters.onboarding.tutorialPlayerBefore")}{" "}
                <code className={codeClass}>{ONBOARDING_PLAYER_VARIABLE}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialPlayerAfter")}
              </li>
              <li>
                {localizeUi("ui.characters.onboarding.tutorialIfBefore")}{" "}
                <code className={codeClass}>{"{{#if met == yes}}…{{/if}}"}</code>{" "}
                {localizeUi("ui.characters.onboarding.tutorialIfAfter")}
              </li>
            </ol>
            <p className="text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.onboarding.tutorialResultBefore")}{" "}
              <code className={codeClass}>{localizeUi("ui.characters.onboarding.modalTitle")}</code>{" "}
              {localizeUi("ui.characters.onboarding.tutorialResultAfter")}
            </p>
          </div>
          <div className="mari-editor-grid mt-4">
            <div className="mari-editor-stack">
              <EditorSectionAnchor id="character-onboarding-card-questions">
                <p className="mb-2 text-xs text-[var(--muted-foreground)]">
                  {localizeUi("ui.characters.onboarding.cardQuestionsHelp")}
                </p>
                <PresetVariablesEditor
                  variant="onboarding-card"
                  variables={onboarding.cardVariables}
                  issues={cardVariableIssues}
                  maxCount={MAX_CARD_VARIABLES}
                  onCreate={() =>
                    setCardVariables((variables) =>
                      variables.length >= MAX_CARD_VARIABLES
                        ? variables
                        : [...variables, createOnboardingVariable(variables, latestRef.current.variables)],
                    )
                  }
                  onUpdate={(variableId, patch) =>
                    setCardVariables((variables) =>
                      variables.map((variable) => (variable.id === variableId ? { ...variable, ...patch } : variable)),
                    )
                  }
                  onDelete={(variableId) =>
                    setCardVariables((variables) => variables.filter((variable) => variable.id !== variableId))
                  }
                  onReorder={(variableIds) =>
                    setCardVariables((variables) => {
                      const pool = new Map(variables.map((variable) => [variable.id, variable]));
                      const ordered = variableIds.flatMap((id) => {
                        const variable = pool.get(id);
                        pool.delete(id);
                        return variable ? [variable] : [];
                      });
                      return [...ordered, ...pool.values()];
                    })
                  }
                />
              </EditorSectionAnchor>
              <EditorSectionAnchor id="character-onboarding-questions">
                <PresetVariablesEditor
                  variant="onboarding"
                  variables={onboarding.variables}
                  issues={variableIssues}
                  maxCount={ONBOARDING_MAX_QUESTIONS}
                  onCreate={() =>
                    setVariables((variables) =>
                      variables.length >= ONBOARDING_MAX_QUESTIONS
                        ? variables
                        : [...variables, createOnboardingVariable(variables, latestRef.current.cardVariables)],
                    )
                  }
                  onUpdate={(variableId, patch) =>
                    setVariables((variables) =>
                      variables.map((variable) => (variable.id === variableId ? { ...variable, ...patch } : variable)),
                    )
                  }
                  onDelete={(variableId) =>
                    setVariables((variables) => variables.filter((variable) => variable.id !== variableId))
                  }
                  onReorder={(variableIds) =>
                    // Each question is taken once, so a reorder can never grow the list.
                    setVariables((variables) => {
                      const pool = new Map(variables.map((variable) => [variable.id, variable]));
                      const ordered = variableIds.flatMap((id) => {
                        const variable = pool.get(id);
                        pool.delete(id);
                        return variable ? [variable] : [];
                      });
                      return [...ordered, ...pool.values()];
                    })
                  }
                />
                {greetingPersonaUses.size > 0 && (
                  <p role="status" className="mt-1.5 flex items-start gap-1 text-[0.625rem] text-[var(--foreground)]">
                    <AlertTriangle
                      size="0.625rem"
                      className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]"
                      aria-hidden
                    />
                    <span>
                      {localizeUi("ui.characters.onboarding.personaQuestionInGreeting", {
                        value1: [...greetingPersonaUses].map((name) => `{{${name}}}`).join(", "),
                      })}
                    </span>
                  </p>
                )}
              </EditorSectionAnchor>
            </div>
            <div className="mari-editor-stack">
              <EditorSectionAnchor id="character-onboarding-template">
                <SectionHeader
                  title={localizeUi("ui.characters.onboarding.personaTemplate")}
                  subtitle={localizeUi("ui.characters.onboarding.personaTemplateHelp")}
                />
              </EditorSectionAnchor>
              {ONBOARDING_PERSONA_FIELDS.map((field) => {
                const copy = ONBOARDING_FIELD_COPY[field];
                return (
                  <div key={field}>
                    <TextareaTab
                      cardId={characterId}
                      title={localizeUi(copy.title)}
                      subtitle={localizeUi(copy.subtitle)}
                      value={onboarding[field]}
                      onChange={(value) => update({ [field]: value })}
                      placeholder={localizeUi(copy.placeholder)}
                      rows={copy.rows}
                      textareaRef={(element) => {
                        fieldRefs.current[field] = element;
                      }}
                      onFocus={() => setActiveField(field)}
                      footer={
                        activeField === field && variableNames.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                              {localizeUi("ui.panels.promptoverrideseditorbody.availableVariables")}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {variableNames.map((name) => (
                                <VariableChip key={name} name={name} onInsert={(chip) => insertVariable(field, chip)} />
                              ))}
                            </div>
                          </div>
                        ) : undefined
                      }
                    />
                    {plainIfFields.has(field) && (
                      <p
                        role="status"
                        className="mt-1.5 flex flex-wrap items-center gap-1 text-[0.625rem] text-[var(--foreground)]"
                      >
                        <AlertTriangle
                          size="0.625rem"
                          className="shrink-0 text-[var(--marinara-app-accent-static)]"
                          aria-hidden
                        />
                        {localizeUi("ui.characters.onboarding.plainIfBefore")}{" "}
                        <code className={codeClass}>{"{{#if …}}"}</code>{" "}
                        {localizeUi("ui.characters.onboarding.plainIfAfter")}
                      </p>
                    )}
                    {unknownNames[field] && (
                      <p
                        role="status"
                        className="mt-1.5 flex flex-wrap items-center gap-1 text-[0.625rem] text-[var(--foreground)]"
                      >
                        <AlertTriangle
                          size="0.625rem"
                          className="shrink-0 text-[var(--marinara-app-accent-static)]"
                          aria-hidden
                        />
                        {localizeUi("ui.characters.onboarding.unknownNames", {
                          value1: unknownNames[field].join(", "),
                        })}
                      </p>
                    )}
                  </div>
                );
              })}
              <EditorSectionAnchor id="character-onboarding-preview">
                <div className="mari-editor-panel space-y-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {localizeUi("ui.panels.promptoverrideseditorbody.renderedPreview")}
                    </span>
                    <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.panels.promptoverrideseditorbody.exampleValues")}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
                    <span>{localizeUi("ui.characters.onboarding.questionsAsked")}</span>
                    {preview.asked.map((variable) => (
                      <span key={variable.id} className="mari-editor-chip px-1.5 py-0.5">
                        {previewQuestions.get(variable.id) ||
                          (variable.variableName === ONBOARDING_PLAYER_VARIABLE
                            ? localizeUi("ui.characters.onboarding.nameQuestion")
                            : variable.variableName)}
                      </span>
                    ))}
                  </div>
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--secondary)]/70 p-2 font-mono text-[0.6875rem] leading-relaxed text-[var(--foreground)]">
                    {previewText || localizeUi("ui.panels.promptoverrideseditorbody.nothingToPreview")}
                  </pre>
                </div>
              </EditorSectionAnchor>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Connects the character editor's unsaved card draft to Conversation profile controls. */

/** Card details: what identifies this card and its versions, and the creator's notes. */
