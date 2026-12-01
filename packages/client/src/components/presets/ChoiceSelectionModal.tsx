// ──────────────────────────────────────────────
// Choice Selection Modal
// Shows when a preset with variables is assigned
// to a chat — user picks option(s) per variable.
// Supports single-select and multi-select modes.
// ──────────────────────────────────────────────
import { scrollBehavior } from "../../lib/reduced-motion";
import type { ChoiceDisplayMode, ChoiceOptionSort, ChoiceOption } from "@marinara-engine/shared";
import { matchChoiceValue } from "@marinara-engine/shared";
import { forwardRef, useState, useMemo, useCallback, useRef, useEffect, useImperativeHandle } from "react";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { usePresetFull, useUpdatePreset } from "../../hooks/use-presets";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { ListChecks, Shuffle, Save } from "lucide-react";
import { arePresetChoiceSelectionsComplete } from "../../lib/preset-choice-selection";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { ChoiceOptionsField } from "./ChoiceOptionsField";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";
import { OvRow } from "../overhaul/EditorChrome";

interface ChoiceSelectionModalProps {
  open: boolean;
  onClose: () => void;
  presetId: string | null;
  chatId?: string;
  /** Draft setup has no chat yet; return choices without writing chat metadata. */
  onConfirm?: (choices: Record<string, string | string[]>) => void;
  /** Existing selections to pre-populate (variableName → value or values) */
  existingChoices?: Record<string, string | string[]>;
  chatFloatingPanel?: boolean;
}

interface VariableData {
  id: string;
  variableName: string;
  question: string;
  options: ChoiceOption[];
  multiSelect: boolean;
  randomPick: boolean;
  displayMode: ChoiceDisplayMode;
  optionSort: ChoiceOptionSort;
}

function readChoiceDisplayMode(value: unknown): ChoiceDisplayMode {
  return value === "buttons" || value === "listbox" ? value : "auto";
}

function readChoiceOptionSort(value: unknown): ChoiceOptionSort {
  return value === "alphabetical" ? "alphabetical" : "manual";
}

function sanitizeChoiceSelection(
  variable: VariableData,
  selection: string | string[] | undefined,
): string | string[] | undefined {
  const validValues = new Set(variable.options.map((opt) => opt.value));
  const candidates = Array.isArray(selection) ? selection : typeof selection === "string" ? [selection] : [];

  // A stored pick made before a bundled option was reworded still selects that option.
  const matched = candidates.flatMap((value) => {
    const match = matchChoiceValue(value, validValues);
    return match === undefined ? [] : [match];
  });

  if (variable.multiSelect) {
    return matched.filter((value, index) => matched.indexOf(value) === index);
  }

  return matched[0];
}

/** A content-rating question (an NSFW option next to a SFW one). A new chat asks it rather than preselecting either. */
function isContentRatingVariable(variable: VariableData): boolean {
  if (variable.multiSelect || variable.randomPick) return false;
  const labels = variable.options.map((opt) => `${opt.label ?? ""} ${opt.value ?? ""}`);
  return labels.some((label) => /\bNSFW\b/i.test(label)) && labels.some((label) => /\bSFW\b/i.test(label));
}

/** Macros read as words in the question a person answers ({{char}} is "the character", {{user}} is "you"). */
function readableChoiceText(text: string, localize: (key: string) => string): string {
  return text
    .replace(/\{\{\s*char\s*\}\}/giu, localize("ui.presets.choiceselectionmodal.theCharacter"))
    .replace(/\{\{\s*user\s*\}\}/giu, localize("ui.presets.choiceselectionmodal.you"));
}

/**
 * The stock preset's questions in plain words on the setup page (QC panel 2, D4). Keyed by the stock question text,
 * so copies of the stock preset get them and custom presets keep their own words. The preset text stays what the
 * model is sent; the original question is the row's tooltip.
 */
const STOCK_ROLE_QUESTION = "Choose what you want the model to be.";

const PLAIN_STOCK_CHOICES: Record<
  string,
  { labelKey: string; options?: Record<string, { labelKey?: string; hintKey: string }> }
> = {
  [STOCK_ROLE_QUESTION]: {
    labelKey: "chat.setupPage.plain.role",
    options: {
      "Game Master": { hintKey: "chat.setupPage.plain.role.gameMasterHint" },
      Roleplayer: { hintKey: "chat.setupPage.plain.role.roleplayerHint" },
      Writer: { hintKey: "chat.setupPage.plain.role.writerHint" },
    },
  },
  "Choose between NSFW and SFW.": {
    labelKey: "chat.setupPage.plain.rating",
    options: {
      SFW: { hintKey: "chat.setupPage.plain.rating.sfwHint" },
      NSFW: { hintKey: "chat.setupPage.plain.rating.nsfwHint" },
    },
  },
  "Choose the narration style.": { labelKey: "chat.setupPage.plain.narration" },
  "Choose the narrative perspective.": {
    labelKey: "chat.setupPage.plain.pov",
    options: {
      Omniscient: { hintKey: "chat.setupPage.plain.pov.omniscientHint" },
      "Character's": { hintKey: "chat.setupPage.plain.pov.characterHint" },
      "User's": { labelKey: "chat.setupPage.plain.pov.yours", hintKey: "chat.setupPage.plain.pov.yoursHint" },
    },
  },
  "Choose the tense for the writing.": { labelKey: "chat.setupPage.plain.tense" },
  "Choose the response length.": { labelKey: "chat.setupPage.plain.length" },
  "Choose the response language.": { labelKey: "chat.setupPage.plain.language" },
};

/**
 * "Remember these choices" with a content rating picked: the next new chat on this device starts with that rating
 * instead of asking again. The preset's shipped default choices carry a rating too, which must never be picked for
 * someone, so only a rating the person chose (marked here) is reused.
 */
const REMEMBERED_RATING_KEY = "marinara-setup-rating-remembered:";

function readRememberedRating(presetId: string | null): boolean {
  if (!presetId) return false;
  try {
    return localStorage.getItem(REMEMBERED_RATING_KEY + presetId) === "1";
  } catch {
    return false;
  }
}

function writeRememberedRating(presetId: string, variables: VariableData[], selections: Record<string, unknown>) {
  const rating = variables.find(isContentRatingVariable);
  if (!rating || typeof selections[rating.variableName] !== "string" || !selections[rating.variableName]) return;
  try {
    localStorage.setItem(REMEMBERED_RATING_KEY + presetId, "1");
  } catch {
    /* private mode: it asks again next time */
  }
}

/**
 * The content rating the person picked when they last started a roleplay with this preset, on this device. A new
 * setup starts on it instead of asking every time (panel p1-05). It is always a rating they chose themselves, never
 * the preset's shipped default.
 */
const LAST_RATING_KEY = "marinara-setup-last-rating:";

function readLastRating(presetId: string | null): string | null {
  if (!presetId) return null;
  try {
    return localStorage.getItem(LAST_RATING_KEY + presetId);
  } catch {
    return null;
  }
}

function writeLastRating(presetId: string, variables: VariableData[], selections: Record<string, unknown>) {
  const rating = variables.find(isContentRatingVariable);
  const value = rating ? selections[rating.variableName] : undefined;
  if (typeof value !== "string" || !value) return;
  try {
    localStorage.setItem(LAST_RATING_KEY + presetId, value);
  } catch {
    /* private mode: it asks again next time */
  }
}

/** The setup page keeps its picks for the tab's life, so a reload mid-setup doesn't lose them. */
const SETUP_CHOICES_KEY = "marinara-setup-choices:";

function readSetupOverrides(chatId: string): Record<string, string | string[]> {
  try {
    const raw = sessionStorage.getItem(SETUP_CHOICES_KEY + chatId);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Whether the setup page's story choices hold a pick the person made (kept until the chat starts). */
export function setupStoryChoicesPicked(chatId: string): boolean {
  return Object.keys(readSetupOverrides(chatId)).length > 0;
}

function writeSetupOverrides(chatId: string, overrides: Record<string, string | string[]> | null) {
  try {
    if (overrides && Object.keys(overrides).length > 0) {
      sessionStorage.setItem(SETUP_CHOICES_KEY + chatId, JSON.stringify(overrides));
    } else sessionStorage.removeItem(SETUP_CHOICES_KEY + chatId);
  } catch {
    /* storage blocked: picks last until a reload */
  }
}

function fallbackChoiceSelection(variable: VariableData): string | string[] | undefined {
  if (variable.multiSelect) return [];
  if (variable.randomPick && variable.options.length > 0) {
    return variable.options[Math.floor(Math.random() * variable.options.length)].value;
  }
  return variable.options[0]?.value;
}

function parseChoiceVariables(choiceBlocks: unknown): VariableData[] {
  if (!Array.isArray(choiceBlocks)) return [];
  return (choiceBlocks as any[]).map((cb: any) => {
    let opts: ChoiceOption[] = [];
    try {
      opts = typeof cb.options === "string" ? JSON.parse(cb.options) : (cb.options ?? []);
    } catch {
      /* empty */
    }
    return {
      id: cb.id,
      variableName: cb.variableName ?? cb.variable_name ?? "unknown",
      question: cb.question ?? "Choose an option",
      options: opts,
      multiSelect: cb.multiSelect === "true" || cb.multiSelect === true || cb.multi_select === "true",
      randomPick: cb.randomPick === "true" || cb.randomPick === true || cb.random_pick === "true",
      displayMode: readChoiceDisplayMode(cb.displayMode ?? cb.display_mode),
      optionSort: readChoiceOptionSort(cb.optionSort ?? cb.option_sort),
    };
  });
}

function parseDefaultChoices(preset: unknown): Record<string, string | string[]> {
  if (!preset) return {};
  try {
    const raw = (preset as any).defaultChoices ?? (preset as any).default_choices;
    return typeof raw === "string" ? JSON.parse(raw) : (raw ?? {});
  } catch {
    return {};
  }
}

function buildFallbackSelections(variables: VariableData[]): Record<string, string | string[]> {
  return Object.fromEntries(
    variables.map((variable) => [variable.variableName, fallbackChoiceSelection(variable) ?? ""]),
  );
}

function buildBaseSelections(
  variables: VariableData[],
  existingChoices: Record<string, string | string[]>,
  defaultChoices: Record<string, string | string[]>,
  fallbackSelections: Record<string, string | string[]>,
  /** The person chose the saved rating ("Remember these choices"), so it may be reused. */
  ratingRemembered = false,
  /**
   * A new roleplay's character count (the setup page only): with none picked yet or one, the stock "The AI plays"
   * starts on Roleplayer, the Roleplay mode's own role, rather than Game Master (panel p1-05).
   */
  characterCount?: number,
  /** The rating the person picked when they last started a roleplay with this preset. */
  lastRating?: string | null,
): Record<string, string | string[]> {
  const initial: Record<string, string | string[]> = {};
  for (const v of variables) {
    const existing = existingChoices[v.variableName];
    const saved = defaultChoices[v.variableName];
    const roleplayer =
      characterCount !== undefined && characterCount <= 1 && v.question === STOCK_ROLE_QUESTION
        ? v.options.find((opt) => opt.label === "Roleplayer")?.value
        : undefined;
    if (
      existing === undefined &&
      roleplayer !== undefined &&
      (saved === undefined || sanitizeChoiceSelection(v, saved) === undefined)
    ) {
      // A roleplay with one character (or none picked yet): the AI plays the character. Game Master (runs the world
      // and everyone in it) is the start for a group, and a role the person saved as the preset's default still
      // wins (CA-8).
      initial[v.variableName] = roleplayer;
    } else if (existing !== undefined) {
      initial[v.variableName] = sanitizeChoiceSelection(v, existing) ?? fallbackSelections[v.variableName] ?? "";
    } else if (isContentRatingVariable(v) && !(ratingRemembered && saved !== undefined)) {
      // Never pick mature content for someone: they choose it themselves (Confirm waits for the pick). A rating
      // they asked to remember is theirs, so it is used (QC panel 2, D4: daily users were asked every time), and so
      // is the one they picked when they last started a roleplay with this preset (panel p1-05).
      const last = lastRating ? sanitizeChoiceSelection(v, lastRating) : undefined;
      initial[v.variableName] = typeof last === "string" ? last : "";
    } else if (saved !== undefined && !(v.randomPick && !v.multiSelect)) {
      initial[v.variableName] = sanitizeChoiceSelection(v, saved) ?? fallbackSelections[v.variableName] ?? "";
    } else if (v.multiSelect) {
      initial[v.variableName] = [];
    } else {
      initial[v.variableName] = fallbackSelections[v.variableName] ?? "";
    }
  }
  return initial;
}

export function ChoiceSelectionModal(props: ChoiceSelectionModalProps) {
  return <ChatChoiceSelectionModal key={`${props.chatId}:${props.presetId}`} {...props} />;
}

function ChatChoiceSelectionModal({
  open,
  onClose,
  presetId,
  chatId,
  onConfirm,
  existingChoices = {},
  chatFloatingPanel = false,
}: ChoiceSelectionModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const { data } = usePresetFull(presetId);
  const isLoading = !data && !!presetId;
  const updateMetadata = useUpdateChatMetadata();
  const updatePreset = useUpdatePreset();

  const [saveAsDefault, setSaveAsDefault] = useState(false);

  const variables = useMemo(() => parseChoiceVariables(data?.choiceBlocks), [data?.choiceBlocks]);
  const defaultChoices = useMemo(() => parseDefaultChoices(data?.preset), [data?.preset]);
  const fallbackSelections = useMemo(() => buildFallbackSelections(variables), [variables]);
  // Base selections derived from existing choices / defaults / first option.
  // Pure derivation — no setState, no flicker on open.
  const ratingRemembered = useMemo(() => readRememberedRating(presetId), [presetId]);
  const baseSelections = useMemo(
    () => buildBaseSelections(variables, existingChoices, defaultChoices, fallbackSelections, ratingRemembered),
    [variables, existingChoices, defaultChoices, fallbackSelections, ratingRemembered],
  );

  // User overrides (only written when user clicks an option).
  // Reset when modal re-opens so stale overrides don't persist.
  const [overrides, setOverrides] = useState<Record<string, string | string[]>>({});
  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setOverrides({});
    }
    prevOpenRef.current = open;
  }, [open]);

  const autoClosedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      autoClosedRef.current = false;
      return;
    }
    if (isLoading || autoClosedRef.current) return;
    if (!presetId || variables.length === 0) {
      // Closing can advance the setup wizard; do it only once, including StrictMode effects.
      autoClosedRef.current = true;
      if (onConfirm) onConfirm({});
      else onClose();
    }
  }, [open, isLoading, onClose, onConfirm, presetId, variables.length]);

  // Merged view: base + user overrides
  const selections = useMemo(() => ({ ...baseSelections, ...overrides }), [baseSelections, overrides]);

  const allSelected = arePresetChoiceSelectionsComplete(variables, selections);
  // Questions still waiting for a pick (the content rating is never picked for you), so a grey Confirm
  // says why, and pressing it goes to the first one (keyboard QC round 2, PN22).
  const unanswered = variables.filter((variable) => !arePresetChoiceSelectionsComplete([variable], selections));
  const groupRefs = useRef(new Map<string, HTMLDivElement>());
  const showFirstUnanswered = useCallback(() => {
    const first = unanswered[0];
    const el = first ? groupRefs.current.get(first.id) : null;
    el?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    el?.querySelector<HTMLElement>("button, input, select")?.focus({ preventScroll: true });
  }, [unanswered]);

  const handleConfirm = useCallback(() => {
    // Save selections to chat metadata
    if (onConfirm) onConfirm(selections);
    else if (chatId) updateMetadata.mutate({ id: chatId, presetChoices: selections }, { onSuccess: () => onClose() });
    // Optionally save as default for this preset
    if (saveAsDefault && presetId) {
      updatePreset.mutate({ id: presetId, defaultChoices: selections });
      writeRememberedRating(presetId, variables, selections);
    }
  }, [chatId, presetId, selections, saveAsDefault, updateMetadata, updatePreset, onClose, onConfirm, variables]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.presets.choiceselectionmodal.storyChoices")}
      width="max-w-lg"
      chatFloatingPanel={chatFloatingPanel}
      closeDisabled={updateMetadata.isPending}
      footer={
        variables.length > 0 ? (
          <>
            {!allSelected ? (
              <span className="self-center text-xs text-[var(--muted-foreground)]" role="status">
                {localizeUi("ui.presets.choiceselectionmodal.answersLeft", { count: unanswered.length })}
              </span>
            ) : null}
            <button
              onClick={allSelected ? handleConfirm : showFirstUnanswered}
              disabled={updateMetadata.isPending}
              aria-disabled={!allSelected || undefined}
              className={cn(SHEET_BUTTON_PRIMARY, !allSelected && "opacity-50")}
            >
              {updateMetadata.isPending
                ? localizeUi("chat.settings.inlineEditor.saving")
                : localizeUi("ui.presets.choiceselectionmodal.confirmChoices")}
            </button>
            <button
              onClick={() => (onConfirm ? onConfirm(baseSelections) : onClose())}
              disabled={updateMetadata.isPending}
              className={SHEET_BUTTON_QUIET}
            >
              {localizeUi("onboarding.actions.skip")}
            </button>
          </>
        ) : undefined
      }
    >
      {variables.length === 0 ? (
        isLoading ? (
          <div className="flex items-center justify-center p-8">
            <Spinner size="lg" className="text-[var(--primary)]" />
          </div>
        ) : null
      ) : (
        <fieldset disabled={updateMetadata.isPending} className="min-w-0 space-y-4 p-4">
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.presets.choiceselectionmodal.storyChoicesHelp")}
          </p>

          {variables.map((v) => {
            return (
              <div
                key={v.id}
                ref={(el) => {
                  if (el) groupRefs.current.set(v.id, el);
                  else groupRefs.current.delete(v.id);
                }}
                className="rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3"
              >
                <h4
                  className="mb-1 text-xs font-semibold text-[var(--foreground)]"
                  title={"{{" + v.variableName + "}}"}
                >
                  {readableChoiceText(v.question, localizeUi)}
                </h4>
                <div className="mb-2 flex items-center gap-2 empty:hidden">
                  {v.options.length === 1 && !v.multiSelect && (
                    <span className="flex items-center gap-0.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--foreground)]">
                      {localizeUi("ui.presets.choiceselectionmodal.booleanToggle")}
                    </span>
                  )}
                  {(v.multiSelect || v.randomPick) && (
                    <span className="flex items-center gap-0.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--foreground)]">
                      {v.randomPick ? (
                        <>
                          <Shuffle size="0.5625rem" /> {localizeUi("ui.presets.choiceselectionmodal.randomPick")}
                        </>
                      ) : (
                        <>
                          <ListChecks size="0.5625rem" /> {localizeUi("ui.presets.choiceselectionmodal.multiSelect")}
                        </>
                      )}
                    </span>
                  )}
                </div>
                <ChoiceOptionsField
                  variable={v}
                  selection={selections[v.variableName]}
                  optionKey={(opt) => opt.value}
                  onChange={(next) => setOverrides((prev) => ({ ...prev, [v.variableName]: next }))}
                  ariaLabel={readableChoiceText(v.question, localizeUi)}
                  displayText={(text) => readableChoiceText(text, localizeUi)}
                />
              </div>
            );
          })}

          <div className="flex items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
              <SettingsSwitch
                ariaLabel={saveAsDefault ? "Do not save choices as default" : "Save choices as default"}
                checked={saveAsDefault}
                onChange={setSaveAsDefault}
                className="p-0 hover:bg-transparent"
              />
              <Save size="0.75rem" />
              {localizeUi("ui.presets.choiceselectionmodal.saveAsDefault")}
            </div>
          </div>
        </fieldset>
      )}
    </Modal>
  );
}

export interface InlineStoryChoicesHandle {
  /** Saves the picks to the chat (and to the preset when "Save as default" is on). False while a choice is unanswered. */
  commit: () => Promise<boolean>;
  /** Scrolls to the first question still waiting for a pick and focuses it. */
  showFirstUnanswered: () => void;
}

/**
 * The preset's story choices as rows on the new-chat setup page, right under the preset: one dropdown per
 * question (several picks stay a checkbox list, one option an on/off switch). Picks are kept on the page and
 * written when the chat starts, like Confirm in the choices window.
 */
export const InlineStoryChoices = forwardRef<
  InlineStoryChoicesHandle,
  {
    presetId: string | null;
    chatId: string;
    existingChoices?: Record<string, string | string[]>;
    /** How many questions still wait for a pick (the content rating is never picked for you). */
    onUnansweredChange?: (count: number) => void;
    /**
     * A running chat (Chat settings): every pick is saved to the chat at once, like the rest of Chat settings,
     * instead of waiting for the chat to start.
     */
    saveOnChange?: boolean;
    /** A new chat's character count, for the stock "The AI plays" start (Roleplayer with one character). */
    characterCount?: number;
  }
>(function InlineStoryChoices(
  { presetId, chatId, existingChoices = EMPTY_CHOICES, onUnansweredChange, saveOnChange = false, characterCount },
  ref,
) {
  const { t: localizeUi } = useUiTranslation();
  const { data } = usePresetFull(presetId);
  const updateMetadata = useUpdateChatMetadata();
  const updatePreset = useUpdatePreset();
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [overrides, setOverridesState] = useState<Record<string, string | string[]>>(() =>
    saveOnChange ? {} : readSetupOverrides(chatId),
  );
  const setOverrides = useCallback(
    (update: (prev: Record<string, string | string[]>) => Record<string, string | string[]>) =>
      setOverridesState((prev) => {
        const next = update(prev);
        if (!saveOnChange) writeSetupOverrides(chatId, next);
        return next;
      }),
    [chatId, saveOnChange],
  );
  const variables = useMemo(() => parseChoiceVariables(data?.choiceBlocks), [data?.choiceBlocks]);
  const defaultChoices = useMemo(() => parseDefaultChoices(data?.preset), [data?.preset]);
  const fallbackSelections = useMemo(() => buildFallbackSelections(variables), [variables]);
  const ratingRemembered = useMemo(() => readRememberedRating(presetId), [presetId]);
  // Only a new chat's setup page starts on the last rating; Chat settings shows what the chat has.
  const lastRating = useMemo(() => (saveOnChange ? null : readLastRating(presetId)), [presetId, saveOnChange]);
  const baseSelections = useMemo(
    () =>
      buildBaseSelections(
        variables,
        existingChoices,
        defaultChoices,
        fallbackSelections,
        ratingRemembered,
        saveOnChange ? undefined : characterCount,
        lastRating,
      ),
    [
      variables,
      existingChoices,
      defaultChoices,
      fallbackSelections,
      ratingRemembered,
      saveOnChange,
      characterCount,
      lastRating,
    ],
  );
  const selections = useMemo(() => ({ ...baseSelections, ...overrides }), [baseSelections, overrides]);
  const unanswered = variables.filter((variable) => !arePresetChoiceSelectionsComplete([variable], selections));
  const unansweredCount = unanswered.length;
  useEffect(() => {
    onUnansweredChange?.(unansweredCount);
  }, [onUnansweredChange, unansweredCount]);
  useEffect(() => () => onUnansweredChange?.(0), [onUnansweredChange]);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  // Chat settings: save the answered questions now. An unanswered one (the content rating) stays out of the chat.
  const saveNow = (picked: Record<string, string | string[]>, asDefault: boolean) => {
    if (!saveOnChange || !presetId) return;
    const answered = Object.fromEntries(Object.entries(picked).filter(([, value]) => value !== ""));
    updateMetadata.mutate({ id: chatId, presetChoices: answered });
    if (asDefault) {
      updatePreset.mutate({ id: presetId, defaultChoices: answered });
      writeRememberedRating(presetId, variables, answered);
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      commit: async () => {
        if (!presetId || variables.length === 0) return true;
        if (!arePresetChoiceSelectionsComplete(variables, selections)) return false;
        await updateMetadata.mutateAsync({ id: chatId, presetChoices: selections });
        writeLastRating(presetId, variables, selections);
        if (saveAsDefault) {
          updatePreset.mutate({ id: presetId, defaultChoices: selections });
          writeRememberedRating(presetId, variables, selections);
        }
        writeSetupOverrides(chatId, null);
        return true;
      },
      showFirstUnanswered: () => {
        const first = unanswered[0];
        const el = first ? rowRefs.current.get(first.id) : null;
        el?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
        el?.querySelector<HTMLElement>("button, input, select")?.focus({ preventScroll: true });
      },
    }),
    [chatId, presetId, saveAsDefault, selections, unanswered, updateMetadata, updatePreset, variables],
  );

  if (!presetId || variables.length === 0) return null;
  return (
    <div
      className="ov-setup__choices"
      role="group"
      aria-label={localizeUi("ui.presets.choiceselectionmodal.storyChoices")}
    >
      {variables.map((v) => {
        const plain = PLAIN_STOCK_CHOICES[v.question.trim()];
        const question = plain ? localizeUi(plain.labelKey) : readableChoiceText(v.question, localizeUi);
        const waiting = unanswered.includes(v);
        const asDropdown = !v.multiSelect && v.options.length > 1;
        const picked = selections[v.variableName];
        const pickedOption =
          typeof picked === "string" ? v.options.find((option) => option.value === picked) : undefined;
        const pickedHintKey = pickedOption ? plain?.options?.[pickedOption.label]?.hintKey : undefined;
        const optionText = (text: string) => {
          const plainOption = plain?.options?.[text];
          return plainOption?.labelKey ? localizeUi(plainOption.labelKey) : readableChoiceText(text, localizeUi);
        };
        return (
          <div
            key={v.id}
            ref={(el) => {
              if (el) rowRefs.current.set(v.id, el);
              else rowRefs.current.delete(v.id);
            }}
            className={cn("ov-setup__choice", waiting && "is-waiting")}
          >
            <OvRow
              label={
                <span title={plain ? readableChoiceText(v.question, localizeUi) : "{{" + v.variableName + "}}"}>
                  {question}
                </span>
              }
              hint={
                waiting
                  ? localizeUi(
                      saveOnChange
                        ? "chat.settings.promptPreset.storyChoices.notPicked"
                        : "chat.setupPage.choiceRequired",
                    )
                  : pickedHintKey
                    ? localizeUi(pickedHintKey)
                    : v.multiSelect
                      ? localizeUi("ui.presets.choiceselectionmodal.multiSelect")
                      : v.randomPick
                        ? localizeUi("ui.presets.choiceselectionmodal.randomPick")
                        : undefined
              }
              top={!asDropdown}
            >
              <div className="ov-grow ov-setup__field">
                <ChoiceOptionsField
                  variable={asDropdown ? { ...v, displayMode: "listbox" } : v}
                  selection={selections[v.variableName]}
                  optionKey={(opt) => opt.value}
                  onChange={(next) => {
                    setOverrides((prev) => ({ ...prev, [v.variableName]: next }));
                    saveNow({ ...selections, [v.variableName]: next }, saveAsDefault);
                  }}
                  ariaLabel={question}
                  displayText={optionText}
                  placeholder={localizeUi("chat.setupPage.chooseOne")}
                />
              </div>
            </OvRow>
          </div>
        );
      })}
      <OvRow label="">
        <SettingsSwitch
          checked={saveAsDefault}
          onChange={(on) => {
            setSaveAsDefault(on);
            if (on) saveNow(selections, true);
          }}
          label={localizeUi("chat.setupPage.rememberChoices")}
          labelPosition="end"
          className="ov-setup__remember p-0 text-xs text-[var(--muted-foreground)] hover:bg-transparent"
        />
      </OvRow>
    </div>
  );
});

const EMPTY_CHOICES: Record<string, string | string[]> = {};
