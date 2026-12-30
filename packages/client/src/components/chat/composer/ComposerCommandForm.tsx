// Chat: the form a composer menu row opens (shared by ChatInput and ConversationInput)
//
// The shell is ChatCharacterDropOptions' chat dialog: a Modal (a bottom sheet on phones) with the main action and
// Cancel in its footer. The fields come from the command's spec (composer-command-forms.ts); the form shows the line
// it will run and hands it to the composer, which runs it as if typed. Closing keeps what you entered, per chat and
// command, until it runs: no "Discard changes?", and every way out behaves the same.
import { useCallback, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { UserRound, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUIStore } from "../../../stores/ui.store";
import { cn } from "../../../lib/utils";
import { CharacterPickerList } from "../../characters/CharacterPickerList";
import { DraftNumberInput } from "../../ui/DraftNumberInput";
import { MessageRangeField } from "../../ui/MessageRangeField";
import { StoryInboxButton } from "../StoryPhoneScope";
import { Modal } from "../../ui/Modal";
import { PickRow } from "../../ui/PickerParts";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../../ui/neutral-surface-styles";
import { Input, Textarea } from "../../ui/Input";
import {
  buildComposerCommandLine,
  composerFormErrors,
  composerFormFields,
  currentCast,
  currentWho,
  DEFAULT_DICE,
  DICE_PRESETS,
  getComposerFormSpec,
  initialComposerFormValues,
  ME,
  meIsNamable,
  whoHasAnyoneRow,
  REMIND_PRESETS,
  unreachableCharacters,
  type UnreachableReason,
  type ComposerFormContext,
  type ComposerFormField,
  type ComposerFormSpec,
  type ComposerFormValues,
  type FormCharacter,
} from "./composer-command-forms";
import type { ComposerMenuMode } from "./composer-menu-commands";
import { CONVERSATION_STATUS_COMPLETIONS, type ConversationStatusChoice } from "./conversation-slash-completions";
import { NARROW_TOUCH_PHONE_QUERY, matchesMediaQuery } from "../../../hooks/use-match-media";

/** What each form held when it closed without running, by chat, mode and command, until the app reloads. */
const savedForms = new Map<string, ComposerFormValues>();

// The forms' text styles, which ComposerPictureForm uses too.
export const COMPOSER_FORM_LABEL = "mb-1.5 block text-xs font-medium text-[var(--foreground)]";
export const COMPOSER_FORM_HINT =
  "mt-1 text-[0.6875rem] leading-snug text-[var(--muted-foreground)] max-sm:text-[13px]";
// Errors take the theme's accent held steady: --destructive follows --primary, which Accent Pulse animates.
export const COMPOSER_FORM_ERROR =
  "mt-1 text-[0.6875rem] leading-snug text-[var(--marinara-app-accent-static)] max-sm:text-[13px]";
// CharacterScheduleEditorModal's choice chips, with a thumb-sized height on phones.
export const COMPOSER_FORM_CHIP =
  "rounded-md px-2.5 py-1.5 text-[0.6875rem] font-semibold ring-1 ring-[var(--border)] transition-colors max-sm:min-h-11 max-sm:text-[13px]";
export const COMPOSER_FORM_CHIP_ON = "bg-[var(--primary)] text-[var(--primary-foreground)]";
export const COMPOSER_FORM_CHIP_OFF =
  "bg-[var(--background)] text-[var(--muted-foreground)] hover:bg-[var(--accent)] hover:text-[var(--foreground)]";
// The presence names and colours of ConversationPresenceScheduleSection; "clear" hands the status back to the schedule.
const STATUS_TITLE_KEYS: Record<ConversationStatusChoice, string> = {
  online: "chat.presence.status.online",
  idle: "chat.presence.status.away",
  dnd: "chat.presence.status.busy",
  offline: "chat.presence.status.offline",
  clear: "chat.input.forms.status.clear",
};
const STATUS_DOT: Record<string, string> = {
  online: "bg-green-500",
  idle: "bg-yellow-500",
  dnd: "bg-red-500",
  offline: "bg-gray-400",
};

const UNREACHABLE_KEYS: Record<UnreachableReason, string> = {
  sharedName: "chat.input.forms.sharedName",
  unnamable: "chat.input.forms.unnamable",
};

const NO_CHARACTERS: readonly FormCharacter[] = [];

interface ComposerCommandFormProps {
  /** The command whose form is open; null when none is. */
  command: string | null;
  mode: ComposerMenuMode;
  chatId: string | null;
  /** The chat's active characters; none until the chat has loaded. */
  characters?: readonly FormCharacter[];
  persona?: { name: string } | null;
  requiresGuideTarget?: boolean;
  /** A Roleplay with a linked Conversation (Text a character). */
  hasLinkedChat?: boolean;
  /** That Conversation is out of character. */
  linkedChatOutOfCharacter?: boolean;
  /** The chat's own impersonate prompt, if it has one: where the Impersonate prompt form starts. */
  impersonatePrompt?: string;
  /** A reply is still coming: the form waits for it, as a typed command does. */
  busy?: boolean;
  /** Files attached in the box are still being read, and this form's command takes them (Speak as): it waits too. */
  readingFiles?: boolean;
  /** Resolves false when the command failed or was refused: the form's values are then kept for the next opening. */
  onRun: (commandLine: string) => void | Promise<boolean | void>;
  onClose: () => void;
  /** Where focus goes when the form closes on a computer: the message box. A phone keeps its keyboard shut. */
  restoreFocusRef?: RefObject<HTMLElement | null>;
}

export function ComposerCommandForm({ command, chatId, ...props }: ComposerCommandFormProps) {
  // Each opening starts from what was saved; the last form stays mounted while it fades out.
  const [previous, setPrevious] = useState(command);
  const [opening, setOpening] = useState({ command, count: 0 });
  if (command !== previous) {
    setPrevious(command);
    if (command) setOpening((current) => ({ command, count: current.count + 1 }));
  }
  const spec = opening.command ? getComposerFormSpec(props.mode, opening.command) : null;
  if (!spec || !chatId) return null;
  const savedKey = `${chatId}:${props.mode}:${spec.command}`;
  return (
    <ComposerCommandFormDialog
      key={`${savedKey}:${opening.count}`}
      open={command !== null}
      spec={spec}
      savedKey={savedKey}
      {...props}
    />
  );
}

function ComposerCommandFormDialog({
  open,
  spec,
  savedKey,
  mode,
  characters = NO_CHARACTERS,
  persona = null,
  requiresGuideTarget = false,
  hasLinkedChat = false,
  linkedChatOutOfCharacter = false,
  impersonatePrompt,
  busy = false,
  readingFiles = false,
  onRun,
  onClose,
  restoreFocusRef,
}: Omit<ComposerCommandFormProps, "command" | "chatId"> & {
  open: boolean;
  spec: ComposerFormSpec;
  savedKey: string;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const context: ComposerFormContext = {
    mode,
    characters,
    persona,
    requiresGuideTarget,
    impersonatePrompt,
    hasLinkedChat,
    linkedChatOutOfCharacter,
  };
  const [values, setValues] = useState<ComposerFormValues>(
    () => savedForms.get(savedKey) ?? initialComposerFormValues(spec, context),
  );
  // The latest values for submit: a number field commits on blur, which comes just before the submit it triggers.
  const valuesRef = useRef(values);
  // Once the form has run, a late blur commit must not save it again for the next opening.
  const ranRef = useRef(false);
  const update = useCallback(
    (patch: Partial<ComposerFormValues>) => {
      if (ranRef.current) return;
      const next = { ...valuesRef.current, ...patch };
      valuesRef.current = next;
      savedForms.set(savedKey, next);
      setValues(next);
    },
    [savedKey],
  );
  const [showErrors, setShowErrors] = useState(false);
  // A multi-line field takes Enter as the message box does, by the chat's Send on Enter setting.
  const enterToSend = useUIStore((state) => (mode === "roleplay" ? state.enterToSendRP : state.enterToSendConvo));
  // A touch phone, as ComposerMenu tells one: closing leaves focus off the message box, so the keyboard stays shut.
  const [phone] = useState(() => matchesMediaQuery(NARROW_TOUCH_PHONE_QUERY));

  const fields = composerFormFields(spec, context);
  // The pick the picker shows is the one the line names.
  const pickedWho = currentWho(spec, values.who, context);
  const errors = showErrors ? composerFormErrors(spec, values, context) : [];
  const errorFor = (field: ComposerFormField) => {
    const error = errors.find((candidate) => candidate.field === field);
    return error ? t(error.key, error.params) : null;
  };
  const line = buildComposerCommandLine(spec, values, context);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (busy || readingFiles) return;
    const current = valuesRef.current;
    if (composerFormErrors(spec, current, context).length > 0) {
      setShowErrors(true);
      return;
    }
    ranRef.current = true;
    // The form closes first: the command can take minutes (a picture, a clip), and its feedback shows in the composer.
    onClose();
    // The values stay saved until the command has run: a failed one opens the form again as it was.
    void Promise.resolve(onRun(buildComposerCommandLine(spec, current, context))).then((ok) => {
      // Only this send's values: a draft written while it ran stays.
      if (ok !== false && savedForms.get(savedKey) === current) savedForms.delete(savedKey);
    });
  };

  const field = (
    name: ComposerFormField,
    label: string,
    control: (ids: FieldIds) => ReactNode,
    { hint, group = false }: { hint?: string; group?: boolean } = {},
  ) => {
    const id = `${formId}-${name}`;
    const error = errorFor(name);
    const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
    return (
      <div key={name} data-composer-form-field={name}>
        {group ? (
          <p id={`${id}-label`} className={COMPOSER_FORM_LABEL}>
            {label}
          </p>
        ) : (
          <label htmlFor={id} id={`${id}-label`} className={COMPOSER_FORM_LABEL}>
            {label}
          </label>
        )}
        {control({ id, labelId: `${id}-label`, describedBy, invalid: error !== null })}
        {error ? (
          <p id={`${id}-error`} className={COMPOSER_FORM_ERROR}>
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className={COMPOSER_FORM_HINT}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  };

  const renderField = (name: ComposerFormField): ReactNode => {
    switch (name) {
      case "status":
        return field(
          "status",
          t("chat.input.forms.status.label"),
          ({ labelId, describedBy }) => (
            <div role="group" aria-labelledby={labelId} aria-describedby={describedBy} className="flex flex-col">
              {CONVERSATION_STATUS_COMPLETIONS.map((status) => (
                <PickRow
                  key={status.value}
                  picked={values.status === status.value}
                  onClick={() => update({ status: status.value })}
                  art={
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center" aria-hidden="true">
                      <span
                        className={cn(
                          "h-2.5 w-2.5 rounded-full",
                          STATUS_DOT[status.value] ?? "border border-dashed border-foreground/45",
                        )}
                      />
                    </span>
                  }
                  title={t(STATUS_TITLE_KEYS[status.value])}
                  subtitle={status.value === "clear" ? t("chat.input.forms.status.clearHint") : null}
                />
              ))}
            </div>
          ),
          { group: true },
        );
      case "time":
        return field(
          "time",
          t("chat.input.forms.remind.time"),
          ({ id, labelId, describedBy, invalid }) => (
            <div role="group" aria-labelledby={labelId} aria-describedby={describedBy} className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)] max-sm:text-[13px]">
                <DraftNumberInput
                  id={id}
                  commitOnValidChange
                  min={0}
                  max={99}
                  value={values.hours ?? 0}
                  onCommit={(hours) => update({ hours })}
                  ariaLabel={t("chat.input.forms.remind.hours")}
                  ariaDescribedBy={describedBy}
                  ariaInvalid={invalid}
                  className="mari-chrome-field mari-chrome-field--compact w-16 text-center tabular-nums pointer-coarse:min-h-10"
                />
                <span aria-hidden="true">{t("chat.input.forms.remind.hoursShort")}</span>
                <DraftNumberInput
                  commitOnValidChange
                  min={0}
                  max={59}
                  value={values.minutes ?? 0}
                  onCommit={(minutes) => update({ minutes })}
                  ariaLabel={t("chat.input.forms.remind.minutes")}
                  ariaDescribedBy={describedBy}
                  ariaInvalid={invalid}
                  className="mari-chrome-field mari-chrome-field--compact w-16 text-center tabular-nums pointer-coarse:min-h-10"
                />
                <span aria-hidden="true">{t("chat.input.forms.remind.minutesShort")}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {REMIND_PRESETS.map(([hours, minutes]) => {
                  const on = (values.hours ?? 0) === hours && (values.minutes ?? 0) === minutes;
                  return (
                    <button
                      key={`${hours}:${minutes}`}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ hours, minutes })}
                      className={cn(COMPOSER_FORM_CHIP, on ? COMPOSER_FORM_CHIP_ON : COMPOSER_FORM_CHIP_OFF)}
                    >
                      {hours > 0
                        ? t("chat.input.forms.remind.presetHours", { hours })
                        : t("chat.input.forms.remind.presetMinutes", { minutes })}
                    </button>
                  );
                })}
              </div>
            </div>
          ),
          { group: true },
        );
      case "range": {
        const range = typeof spec.range === "object" ? spec.range : null;
        return field(
          "range",
          t(range?.labelKey ?? "chat.input.forms.illustrate.range"),
          ({ id, describedBy, invalid }) => (
            <MessageRangeField
              id={id}
              value={{ from: values.rangeFrom, to: values.rangeTo }}
              onChange={({ from, to }) => update({ rangeFrom: from, rangeTo: to })}
              fromLabel={t("chat.input.forms.illustrate.rangeFrom")}
              toLabel={t("chat.input.forms.illustrate.rangeTo")}
              describedBy={describedBy}
              invalid={invalid}
            />
          ),
          { hint: t(range?.hintKey ?? "chat.input.forms.illustrate.rangeHint") },
        );
      }
      case "number":
        return field(
          "number",
          t(spec.number!.labelKey),
          ({ id, describedBy, invalid }) => (
            <DraftNumberInput
              id={id}
              allowEmpty
              commitOnValidChange
              min={1}
              value={values.number}
              onCommit={(number) => update({ number })}
              ariaLabel={t(spec.number!.labelKey)}
              ariaDescribedBy={describedBy}
              ariaInvalid={invalid}
              className="mari-chrome-field mari-chrome-field--compact w-28 text-center tabular-nums pointer-coarse:min-h-10"
            />
          ),
          { hint: spec.number!.hintKey ? t(spec.number!.hintKey) : undefined },
        );
      case "who": {
        const who = spec.who!;
        const unreachable = unreachableCharacters(spec, context);
        const meChoice = persona && (who.multi ? meIsNamable(spec, context) : who.me);
        const long = characters.length > 6;
        // A multi-pick toggles people in and out of the cast; the single pick swaps the one.
        const cast = who.multi ? currentCast(spec, values, context) : [];
        const toggleCast = (id: string) =>
          update({ cast: cast.includes(id) ? cast.filter((picked) => picked !== id) : [...cast, id] });
        return field(
          "who",
          t(who.labelKey),
          ({ labelId, describedBy }) => (
            // Only a long list scrolls, under its search. Its height ends partway through a row (search ~3rem, rows
            // 2.75rem, 3.5rem on phones), so the cut row shows there is more: at 15rem nine characters ended on a
            // whole row and looked complete. A short list shows every row.
            <div
              role="group"
              aria-labelledby={labelId}
              aria-describedby={describedBy}
              className={cn("flex min-h-0 flex-col", long && "max-h-[min(16.25rem,36dvh)]")}
            >
              <CharacterPickerList
                kind="character"
                only={characters.map((character) => character.id)}
                searchable={long}
                multiple={who.multi}
                characterIds={
                  who.multi ? cast.filter((id) => id !== ME) : pickedWho && pickedWho !== ME ? [pickedWho] : []
                }
                onPickCharacter={(id) => (who.multi ? toggleCast(id) : update({ who: id }))}
                unavailable={Object.fromEntries(
                  [...unreachable].map(([id, reason]) => [id, t(UNREACHABLE_KEYS[reason])]),
                )}
                defaultChoice={
                  meChoice
                    ? {
                        label: t("chat.input.forms.me"),
                        subtitle: persona.name,
                        icon: <UserRound size="0.8rem" />,
                        picked: who.multi ? cast.includes(ME) : pickedWho === ME,
                        onPick: () => (who.multi ? toggleCast(ME) : update({ who: ME })),
                      }
                    : whoHasAnyoneRow(spec, context)
                      ? {
                          label: t(who.anyoneKeys?.label ?? "chat.input.forms.anyone"),
                          subtitle: t(
                            (linkedChatOutOfCharacter && who.anyoneKeys?.outOfCharacterHint) ||
                              (who.anyoneKeys?.hint ?? "chat.input.forms.anyoneHint"),
                          ),
                          icon: <Users size="0.8rem" />,
                          picked: pickedWho === null,
                          onPick: () => update({ who: null }),
                        }
                      : undefined
                }
              />
            </div>
          ),
          { group: true, hint: who.hintKey ? t(who.hintKey) : undefined },
        );
      }
      case "where":
        return field(
          "where",
          t("chat.input.forms.dm.where"),
          ({ labelId, describedBy }) => (
            <div
              role="group"
              aria-labelledby={labelId}
              aria-describedby={describedBy}
              className="flex flex-wrap gap-1.5"
            >
              {([false, true] as const).map((isPrivate) => {
                const on = values.dmPrivate === isPrivate;
                return (
                  <button
                    key={String(isPrivate)}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update({ dmPrivate: isPrivate })}
                    className={cn(COMPOSER_FORM_CHIP, on ? COMPOSER_FORM_CHIP_ON : COMPOSER_FORM_CHIP_OFF)}
                  >
                    {t(isPrivate ? "chat.input.forms.dm.private" : "chat.input.forms.dm.linked")}
                  </button>
                );
              })}
            </div>
          ),
          { group: true, hint: t("chat.input.forms.dm.whereHint") },
        );
      case "dice":
        return field(
          "dice",
          t("chat.input.forms.roll.dice"),
          ({ id, describedBy }) => (
            <div className="space-y-2">
              <Input
                compact
                id={id}
                type="text"
                value={values.dice}
                onChange={(event) => update({ dice: event.target.value })}
                aria-describedby={describedBy}
                autoComplete="off"
                spellCheck={false}
                placeholder={DEFAULT_DICE}
                className="w-full font-mono pointer-coarse:min-h-10"
              />
              <div className="flex flex-wrap gap-1.5">
                {DICE_PRESETS.map((preset) => {
                  const on = values.dice.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ dice: preset })}
                      className={cn(COMPOSER_FORM_CHIP, on ? COMPOSER_FORM_CHIP_ON : COMPOSER_FORM_CHIP_OFF)}
                    >
                      {preset.slice(1)}
                    </button>
                  );
                })}
              </div>
            </div>
          ),
          { hint: t("chat.input.forms.roll.hint") },
        );
      case "text": {
        const text = spec.text!;
        const control = ({ id, describedBy, invalid }: FieldIds) =>
          text.multiline ? (
            <Textarea
              compact
              id={id}
              value={values.text}
              onChange={(event) => update({ text: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                if (enterToSend ? !event.shiftKey : event.metaKey || event.ctrlKey) submit(event);
              }}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              aria-required={text.required || undefined}
              placeholder={t(text.placeholderKey)}
              rows={3}
              className="w-full resize-y"
            />
          ) : (
            <Input
              compact
              id={id}
              type="text"
              value={values.text}
              onChange={(event) => update({ text: event.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              aria-required={text.required || undefined}
              placeholder={t(text.placeholderKey)}
              autoComplete="off"
              className="w-full pointer-coarse:min-h-10"
            />
          );
        const quickButtons = [
          ...(text.starters ?? []).map((starter) => ({
            key: starter.labelKey,
            label: t(starter.labelKey),
            on: values.text === t(starter.textKey),
            disabled: false,
            onClick: () => update({ text: t(starter.textKey) }),
          })),
          ...(text.reset
            ? [
                {
                  key: "reset",
                  label: t(text.reset.labelKey),
                  on: false,
                  // It changes the chat as a command does, so it waits for a reply, as Run does.
                  disabled: busy,
                  onClick: () => {
                    // It runs at once and leaves nothing to save, as Run does.
                    ranRef.current = true;
                    savedForms.delete(savedKey);
                    onClose();
                    onRun(text.reset!.line);
                  },
                },
              ]
            : []),
        ];
        return field(
          "text",
          t(text.labelKey),
          (ids) => (
            <div className="space-y-2">
              {control(ids)}
              {quickButtons.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickButtons.map((button) => (
                    <button
                      key={button.key}
                      type="button"
                      aria-pressed={text.starters ? button.on : undefined}
                      onClick={button.onClick}
                      disabled={button.disabled}
                      className={cn(COMPOSER_FORM_CHIP, button.on ? COMPOSER_FORM_CHIP_ON : COMPOSER_FORM_CHIP_OFF)}
                    >
                      {button.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
          { hint: text.hintKey ? t(text.hintKey) : undefined },
        );
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t(spec.titleKey)}
      width="max-w-md"
      chatFloatingPanel
      closeButtonClassName="max-sm:hidden"
      dataComponent="ComposerCommandForm"
      restoreFocusRef={phone ? undefined : restoreFocusRef}
      footer={
        <>
          <button type="submit" form={formId} disabled={busy || readingFiles} className={SHEET_BUTTON_PRIMARY}>
            {t(spec.actionKey)}
          </button>
          <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
            {t("chat.input.forms.cancel")}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4" data-composer-form={spec.command}>
        {spec.command === "dm" && <StoryInboxButton />}
        {/* Everyone has no private form: the Send to chips go while it is picked. */}
        {fields.filter((name) => !(name === "where" && !pickedWho && whoHasAnyoneRow(spec, context))).map(renderField)}
        <div className="space-y-1">
          {busy ? (
            <p role="status" className="text-xs font-medium text-[var(--foreground)]">
              {t("chat.input.menu.waitForReply")}
            </p>
          ) : (
            readingFiles && (
              <p role="status" className="text-xs font-medium text-[var(--foreground)]">
                {t("chat.input.forms.readingFiles")}
              </p>
            )
          )}
          <p className="min-w-0 text-[0.6875rem] text-[var(--muted-foreground)] [overflow-wrap:anywhere] max-sm:text-[13px]">
            {t("chat.input.forms.sameAsTyping")}{" "}
            <code data-composer-form-line className="font-mono text-[var(--foreground)]">
              {line}
            </code>
          </p>
        </div>
      </form>
    </Modal>
  );
}

interface FieldIds {
  id: string;
  labelId: string;
  describedBy: string | undefined;
  invalid: boolean;
}
