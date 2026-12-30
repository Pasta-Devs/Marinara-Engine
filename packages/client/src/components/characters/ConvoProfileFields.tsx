// Conversation-mode profile fields — display name, "about me",
// and behavior directive. Shared by the character and persona editors.
// These fields only affect Conversation mode; they are never read in RP/VN/Game.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarClock, RotateCcw, Smile, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { useWandResult } from "../../hooks/use-wand-result";
import {
  type ConvoBehaviorConfig,
  type ConvoBehaviorInsertionStrategy,
  type WeekSchedule,
} from "@marinara-engine/shared";
import { MacroTextarea } from "../ui/MacroTextarea";
import { EmojiPicker } from "../ui/EmojiPicker";
import { HelpTooltip } from "../ui/HelpTooltip";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { Checkbox } from "../ui/Checkbox";
import { Select } from "../ui/Select";
import { translate } from "../../localization/i18n";

const STRATEGY_OPTIONS: Array<{ value: ConvoBehaviorInsertionStrategy; label: string }> = [
  { value: "constant_after", label: "ui.characters.convoprofilefields.constantAfterTheCard" },
  { value: "constant_before", label: "ui.characters.convoprofilefields.constantBeforeTheCard" },
  { value: "post_history_after", label: "ui.characters.convoprofilefields.appendToPostHistory" },
  { value: "post_history_before", label: "ui.characters.convoprofilefields.prependToPostHistory" },
  { value: "post_history_replace", label: "ui.characters.convoprofilefields.replacePostHistory" },
  { value: "macro", label: "ui.characters.convoprofilefields.onlyWhereIsPlaced" },
];

/** One-line description of the saved schedule for the Convo tab panel. */
function scheduleSummary(schedule: WeekSchedule | undefined): string {
  if (!schedule) return translate("ui.characters.convoprofilefields.noScheduleYetCreateOneToGiveThis");
  const summary = schedule.routineSummary?.trim();
  if (summary) return summary;
  const dayCount = Object.values(schedule.days ?? {}).filter((blocks) => blocks?.length).length;
  return translate("ui.characters.convoprofilefields.daysPlanned", { count: dayCount });
}

interface ConvoProfileFieldsProps {
  kind: "character" | "persona";
  /** Stable edited entity key, used to reset transient UI state on switches. */
  entityKey?: string;
  /** Base name, used as the display-name placeholder. */
  baseName: string;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  /** When true, the display name is declared on the card in the convo prompt. */
  displayNameInCard?: boolean;
  onDisplayNameInCardChange?: (value: boolean) => void;
  aboutMe: string;
  onAboutMeChange: (value: string) => void;
  behavior: ConvoBehaviorConfig | null | undefined;
  onBehaviorChange: (value: ConvoBehaviorConfig) => void;
  generateConvoProfile?: (target: "aboutMe" | "behavior") => Promise<{ text: string } | null>;
  /**
   * The card's character-question chips, shown under About me or Behavior while
   * that field has the caret, like the Card tab's fields. `insert` puts
   * `{{name}}` at the caret. Omitted for personas and cards without questions.
   */
  renderVariableChips?: (insert: (name: string) => void) => ReactNode;
}

export function ConvoProfileFields({
  kind,
  entityKey,
  baseName,
  displayName,
  onDisplayNameChange,
  displayNameInCard,
  onDisplayNameInCardChange,
  aboutMe,
  onAboutMeChange,
  behavior,
  onBehaviorChange,
  generateConvoProfile,
  renderVariableChips,
}: ConvoProfileFieldsProps) {
  const { t: localizeUi } = useUiTranslation();
  const finish = useWandResult();
  const aboutMeRef = useRef<HTMLTextAreaElement>(null);
  const behaviorRef = useRef<HTMLTextAreaElement>(null);
  // Which field last had the caret, so its chips are the ones on screen.
  const [chipField, setChipField] = useState<"aboutMe" | "behavior" | null>(null);
  const emojiBtnRef = useRef<HTMLButtonElement>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [generating, setGenerating] = useState<"aboutMe" | "behavior" | null>(null);
  const aboutMeValueRef = useRef(aboutMe);
  const behaviorValueRef = useRef(behavior?.instruction ?? "");
  const behaviorStrategyRef = useRef(behavior?.insertionStrategy ?? "constant_after");

  // Snapshot the about-me right before the first manual edit so the user can
  // undo changes they do not like. Cleared once reverted.
  const [revertTo, setRevertTo] = useState<string | null>(null);
  useEffect(() => {
    aboutMeValueRef.current = aboutMe;
    behaviorValueRef.current = behavior?.instruction ?? "";
    behaviorStrategyRef.current = behavior?.insertionStrategy ?? "constant_after";
  }, [aboutMe, behavior]);
  useEffect(() => {
    setRevertTo(null);
    setEmojiOpen(false);
    setChipField(null);
  }, [entityKey, kind]);

  const captureRevert = () => setRevertTo((prev) => (prev === null ? aboutMe : prev));
  const changeAboutMe = (value: string) => {
    captureRevert();
    onAboutMeChange(value);
  };

  // Insert an emoji at the caret (or replace the selection), like the chat picker.
  const insertEmoji = (token: string) => {
    const el = aboutMeRef.current;
    if (!el) {
      changeAboutMe(aboutMe + token);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = el.value.slice(0, start) + token + el.value.slice(end);
    changeAboutMe(next);
    const caret = start + token.length;
    requestAnimationFrame(() => {
      el.focus();
      try {
        el.selectionStart = el.selectionEnd = caret;
      } catch {
        // The field may be gone by the next frame; the text was inserted either way.
      }
    });
  };

  const behaviorInstruction = behavior?.instruction ?? "";
  const behaviorStrategy: ConvoBehaviorInsertionStrategy = behavior?.insertionStrategy ?? "constant_after";

  const insertVariable = (field: "aboutMe" | "behavior", name: string) => {
    const token = "{{" + name + "}}";
    const el = field === "aboutMe" ? aboutMeRef.current : behaviorRef.current;
    const raw = field === "aboutMe" ? aboutMe : behaviorInstruction;
    // Text boxes report positions with plain line breaks: count in that form, then map back so CRLF stays.
    const current = raw.replace(/\r\n/g, "\n");
    const toRaw = (position: number) => {
      let index = 0;
      for (let seen = 0; seen < position && index < raw.length; seen++) index += raw.startsWith("\r\n", index) ? 2 : 1;
      return index;
    };
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? current.length;
    const next = raw.slice(0, toRaw(start)) + token + raw.slice(toRaw(end));
    if (field === "aboutMe") changeAboutMe(next);
    else onBehaviorChange({ instruction: next, insertionStrategy: behaviorStrategy });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };
  const chipsFor = (field: "aboutMe" | "behavior") =>
    renderVariableChips && chipField === field ? renderVariableChips((name) => insertVariable(field, name)) : null;

  /** Applies generated text only when the user has not changed the source field. */
  const generateProfile = async (target: "aboutMe" | "behavior") => {
    if (!generateConvoProfile || generating) return;
    setGenerating(target);
    try {
      const result = await generateConvoProfile(target);
      const text = result?.text.trim();
      if (result && !text) {
        toast.error(localizeUi("ui.characters.convoprofilefields.generationReturnedNoText"));
        return;
      }
      const label = localizeUi(
        target === "aboutMe"
          ? "ui.characters.convoprofilefields.aboutMe"
          : "ui.characters.convoprofilefields.convoBehavior",
      );
      finish(label, () => {
        if (!text) return false;
        if (target === "aboutMe") {
          if (aboutMeValueRef.current !== aboutMe) return false;
          captureRevert();
          onAboutMeChange(text);
          return true;
        }
        if (behaviorValueRef.current !== behaviorInstruction) return false;
        if (behaviorStrategyRef.current !== behaviorStrategy) return false;
        onBehaviorChange({ instruction: text, insertionStrategy: behaviorStrategy });
        return true;
      });
    } catch (error) {
      toastError(error, localizeUi("ui.characters.convoprofilefields.generationFailed"));
    } finally {
      setGenerating(null);
    }
  };

  return (
    <div className="space-y-4" data-component="ConvoProfileFields">
      <div className="mari-editor-panel space-y-2 p-3">
        <span className="inline-flex items-center gap-1 text-xs font-semibold">
          {localizeUi("ui.characters.convoprofilefields.convoDisplayName")}
          <HelpTooltip text={localizeUi("ui.characters.convoprofilefields.shownAsThisPersonSNameInConversationMode")} />
        </span>
        <input
          value={displayName}
          onChange={(e) => onDisplayNameChange(e.target.value)}
          placeholder={baseName || localizeUi("ui.noodle.noodleprofilesurface.displayName")}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-sm outline-none transition-colors placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
        />
        {kind === "character" && onDisplayNameInCardChange && (
          <label className="flex items-start gap-2 text-xs text-[var(--muted-foreground)]">
            <Checkbox
              checked={!!displayNameInCard}
              onChange={(e) => onDisplayNameInCardChange(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--primary)]"
            />
            <span className="inline-flex items-center gap-1">
              {localizeUi("ui.characters.convoprofilefields.declareThisNameOnTheCardInThePrompt")}
              <HelpTooltip
                text={localizeUi("ui.characters.convoprofilefields.prependsALineLikeConversationDisplayNameXTo")}
              />
            </span>
          </label>
        )}
      </div>

      <div className="mari-editor-panel space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold">
            {localizeUi("ui.characters.convoprofilefields.aboutMe")}
            <HelpTooltip
              text={localizeUi("ui.characters.convoprofilefields.aShortSelfAuthoredProfileBioShownInConversation")}
            />
          </span>
          {generateConvoProfile && (
            <button
              type="button"
              onClick={() => void generateProfile("aboutMe")}
              disabled={!!generating}
              aria-label={localizeUi("ui.characters.convoprofilefields.generateAboutMe")}
              title={localizeUi("ui.characters.convoprofilefields.generateAboutMe")}
              className="inline-flex items-center rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generating === "aboutMe" ? <Spinner size="sm" /> : <Wand2 className="h-3 w-3" />}
            </button>
          )}
        </div>
        <MacroTextarea
          value={aboutMe}
          onChange={changeAboutMe}
          textareaRef={aboutMeRef}
          onFocus={() => setChipField("aboutMe")}
          placeholder={localizeUi("ui.characters.convoprofilefields.aLineOrTwoAnEmojiAJokeOr")}
          rows={5}
          title={localizeUi("ui.characters.convoprofilefields.aboutMe")}
          className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed outline-none transition-colors placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          toolbarExtra={
            <button
              ref={emojiBtnRef}
              type="button"
              onClick={() => setEmojiOpen((v) => !v)}
              aria-label={localizeUi("ui.characters.convoprofilefields.insertEmoji")}
              title={localizeUi("ui.characters.convoprofilefields.insertEmoji")}
              className="rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <Smile className="h-3 w-3" />
            </button>
          }
        />
        <EmojiPicker
          open={emojiOpen}
          onClose={() => setEmojiOpen(false)}
          onSelect={insertEmoji}
          anchorRef={emojiBtnRef}
        />
        {chipsFor("aboutMe")}
        {revertTo !== null && revertTo !== aboutMe && (
          <button
            type="button"
            onClick={() => {
              onAboutMeChange(revertTo);
              setRevertTo(null);
            }}
            title={localizeUi("ui.characters.convoprofilefields.undoTheChangesToThisAboutMe")}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)]"
          >
            <RotateCcw size="0.8125rem" />
            {localizeUi("ui.characters.convoprofilefields.revert")}
          </button>
        )}
      </div>

      {kind === "character" && (
        <div className="mari-editor-panel space-y-3 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold">
              {localizeUi("ui.characters.convoprofilefields.convoBehavior")}
              <HelpTooltip
                wide
                text={localizeUi("ui.characters.convoprofilefields.aConversationModeOnlyInstructionForHowThisPerson")}
              />
            </span>
            {generateConvoProfile && (
              <button
                type="button"
                onClick={() => void generateProfile("behavior")}
                disabled={!!generating}
                aria-label={localizeUi("ui.characters.convoprofilefields.generateConvoBehavior")}
                title={localizeUi("ui.characters.convoprofilefields.generateConvoBehavior")}
                className="inline-flex items-center rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {generating === "behavior" ? <Spinner size="sm" /> : <Wand2 className="h-3 w-3" />}
              </button>
            )}
          </div>
          <MacroTextarea
            value={behaviorInstruction}
            onChange={(value) => onBehaviorChange({ instruction: value, insertionStrategy: behaviorStrategy })}
            textareaRef={behaviorRef}
            onFocus={() => setChipField("behavior")}
            placeholder={localizeUi("ui.characters.convoprofilefields.eGKeepRepliesShortAndLowercaseTextsLike")}
            rows={4}
            title={localizeUi("ui.characters.convoprofilefields.convoBehavior")}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm outline-none transition-colors placeholder:text-[var(--muted-foreground)]/40 focus:border-[var(--primary)]/40 focus:ring-1 focus:ring-[var(--primary)]/20"
          />
          {chipsFor("behavior")}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--muted-foreground)]">
              {localizeUi("ui.characters.convoprofilefields.insertion")}
            </span>
            <Select
              label={localizeUi("ui.characters.convoprofilefields.insertion")}
              value={behaviorStrategy}
              onChange={(next) =>
                onBehaviorChange({
                  instruction: behaviorInstruction,
                  insertionStrategy: next as ConvoBehaviorInsertionStrategy,
                })
              }
              className="max-w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs outline-none focus-visible:border-[var(--primary)]/40 focus-visible:ring-1 focus-visible:ring-[var(--primary)]/20"
              options={STRATEGY_OPTIONS.map((option) => ({
                ...option,
                label: localizeUi(option.label, { skipInterpolation: true }),
              }))}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** The character's weekly Conversation schedule (or the offer to create one), with the button that opens its editor. */
export function WeeklySchedulePanel({
  schedule,
  onEdit,
  sharedWith = [],
  outOfDateWith = [],
}: {
  schedule?: WeekSchedule;
  onEdit: () => void;
  /** Names of the characters this schedule is linked with (Shared time). */
  sharedWith?: string[];
  /** Names of linked characters whose schedule changed since this one was planned around it. */
  outOfDateWith?: string[];
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div className="mari-editor-card">
      <span className="mari-editor-label inline-flex items-center gap-1">
        <CalendarClock className="h-3.5 w-3.5" />
        {localizeUi("ui.characters.convoprofilefields.weeklySchedule")}
        <HelpTooltip
          wide
          text={localizeUi("ui.characters.convoprofilefields.thisCharacterSDailyRoutineItDrivesPresenceReply")}
        />
      </span>
      <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{scheduleSummary(schedule)}</p>
      {sharedWith.length > 0 && (
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("schedule.links.cardSummary", { names: sharedWith.join(", ") })}
        </p>
      )}
      {outOfDateWith.length > 0 && (
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("schedule.links.cardOutOfDate", { names: outOfDateWith.join(", ") })}
        </p>
      )}
      <button
        type="button"
        onClick={onEdit}
        className="self-start rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-1.5 text-xs font-medium transition-colors hover:border-[var(--primary)]/40"
      >
        {schedule
          ? localizeUi("ui.characters.convoprofilefields.editSchedule")
          : localizeUi("ui.chat.chatsettingsdrawer.createSchedule")}
      </button>
    </div>
  );
}
