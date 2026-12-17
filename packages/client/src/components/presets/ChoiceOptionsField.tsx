// Choice Options Field
// The options of one preset-style variable as the player sees them: radio
// rows, checkbox rows (scrolling in a box when long), the app's dropdown, or a one-option on/off switch.
// Shared by the preset choice modal and character onboarding.
// ──────────────────────────────────────────────
import { CheckCircle2, Circle, CheckSquare2, Square } from "lucide-react";
import { cn } from "../../lib/utils";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { Select } from "../ui/Select";

export interface ChoiceFieldOption {
  id: string;
  label: string;
  value: string;
  /** Optional help text under the label (onboarding options). */
  description?: string;
}

export interface ChoiceFieldVariable {
  options: ChoiceFieldOption[];
  multiSelect: boolean;
  displayMode: "auto" | "buttons" | "listbox";
  optionSort: "manual" | "alphabetical";
}

const CHOICE_LISTBOX_AUTO_THRESHOLD = 8;

function getPresentedOptions(variable: ChoiceFieldVariable) {
  if (variable.optionSort !== "alphabetical") return variable.options;
  // A hand-edited imported option can lack a label.
  return [...variable.options].sort((a, b) =>
    String(a.label ?? "").localeCompare(String(b.label ?? ""), undefined, { sensitivity: "base" }),
  );
}

function shouldUseListbox(variable: ChoiceFieldVariable) {
  if (variable.options.length <= 1 && !variable.multiSelect) return false;
  if (variable.displayMode === "buttons") return false;
  if (variable.displayMode === "listbox") return true;
  return variable.options.length >= CHOICE_LISTBOX_AUTO_THRESHOLD;
}

/** The option's help text, then its value unless the value only repeats the label. */
function OptionDetails({ option, show }: { option: ChoiceFieldOption; show: (text: string) => string }) {
  // A hand-edited imported preset option can lack a value or label.
  const value = String(option.value ?? "");
  const repeatsLabel =
    value.trim().toLowerCase() ===
    String(option.label ?? "")
      .trim()
      .toLowerCase();
  return (
    <>
      {option.description && (
        <span className="mt-0.5 block text-[0.6875rem] text-[var(--foreground)]/80">{option.description}</span>
      )}
      {value && !repeatsLabel && (
        <span className="mt-0.5 block line-clamp-2 text-[0.625rem] text-[var(--muted-foreground)]">
          {show(value).slice(0, 150)}
          {value.length > 150 ? "…" : ""}
        </span>
      )}
    </>
  );
}

/**
 * Two columns of question cards in a wide dialog (card-packing, flow order: a later question can name an earlier
 * answer). Each `[data-question-grid]` is one list of cards; globals.css lays it out under `[data-question-columns]`.
 */
/** A question dialog with more than one question opens wide enough for two columns on a computer. */
export const QUESTION_DIALOG_WIDE = "max-w-lg sm:max-w-[52rem]";

export const QUESTION_CARD_PACKING = {
  gridSelector: "[data-question-grid]",
  isCard: () => true,
  order: "flow",
  packedAttribute: "data-cards-packed",
} as const;

/** Longer help text than this under an option (OptionDetails) needs a wide tile, or it wraps into a tall strip. */
const SHORT_DETAILS_CHARS = 48;

const detailsLength = (option: ChoiceFieldOption) =>
  Math.max(option.description?.length ?? 0, Math.min(String(option.value ?? "").length, 150));

/**
 * Short options sit side by side when their card has room (Woman · Man · Non-binary); options with longer help text
 * take a wider tile, so a narrow card keeps one per row. A phone's card has room for one, as before.
 */
function optionGridClass(options: readonly ChoiceFieldOption[]) {
  return cn(
    "grid gap-1.5",
    options.some((option) => detailsLength(option) > SHORT_DETAILS_CHARS)
      ? "grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))]"
      : "grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))]",
  );
}

/**
 * `selection` holds option keys: a string for single choice, an array for
 * multi-select. `optionKey` says what identifies an option — preset choices
 * store the option value, onboarding stores the option id.
 */
export function ChoiceOptionsField({
  variable,
  selection,
  optionKey,
  onChange,
  allowBooleanToggle = true,
  ariaLabel,
  displayText,
  placeholder,
}: {
  variable: ChoiceFieldVariable;
  selection: string | string[] | undefined;
  optionKey: (option: ChoiceFieldOption) => string;
  onChange: (next: string | string[]) => void;
  /** A single non-multi option renders as an on/off switch (preset variables only). */
  allowBooleanToggle?: boolean;
  /** Accessible name for the dropdown/list, usually the question. */
  ariaLabel?: string;
  /** How option text reads on screen (e.g. macros as words); the stored values stay as they are. */
  displayText?: (text: string) => string;
  /** Text of the blank row a dropdown shows while nothing is picked. */
  placeholder?: string;
}) {
  const show = (text: string) => (displayText ? displayText(String(text ?? "")) : text);
  const presentedOptions = getPresentedOptions(variable);
  const listboxMode = shouldUseListbox(variable);
  const selectedKeys = Array.isArray(selection) ? selection : [];
  // A multi-pick value follows the list it was picked from, not the order of clicks (the native select it replaced
  // did too), drops keys no option carries any more, and holds each key once even when an imported list repeats one.
  const inOptionOrder = (keys: readonly string[]) =>
    [...new Set(presentedOptions.map(optionKey))].filter((key) => keys.includes(key));
  const toggle = (key: string) =>
    onChange(
      inOptionOrder(selectedKeys.includes(key) ? selectedKeys.filter((v) => v !== key) : [...selectedKeys, key]),
    );

  return (
    <div className="space-y-1.5">
      {listboxMode && !variable.multiSelect ? (
        // The app's dropdown, like the other fields of the new-chat form and Chat settings (QC panel 7, p9-06). With
        // nothing picked (e.g. "Write your own") it shows the placeholder instead of the first option as the answer.
        <Select
          label={ariaLabel ?? placeholder ?? ""}
          value={typeof selection === "string" ? selection : null}
          placeholder={placeholder}
          onChange={(next) => onChange(next)}
          options={presentedOptions.map((opt) => ({ value: optionKey(opt), label: show(opt.label) }))}
          className="mari-preset-native-select w-full rounded-lg bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        />
      ) : variable.multiSelect ? (
        // ── Multi-select: checkboxes ── A long list (list box mode) scrolls in its own box; it was a native multiple
        // select, the one native control left in the story choices (QC panel 7, p9-06).
        <div
          role="group"
          aria-label={ariaLabel}
          className={cn(
            listboxMode
              ? "space-y-1.5 max-h-64 overflow-y-auto rounded-lg p-1 ring-1 ring-[var(--border)]"
              : optionGridClass(presentedOptions),
          )}
        >
          {presentedOptions.map((opt) => {
            const isSelected = selectedKeys.includes(optionKey(opt));
            return (
              <button
                type="button"
                key={opt.id}
                aria-pressed={isSelected}
                onClick={() => toggle(optionKey(opt))}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition-all",
                  isSelected ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30" : "hover:bg-[var(--accent)]",
                )}
              >
                {isSelected ? (
                  <CheckSquare2 size="0.875rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                ) : (
                  <Square size="0.875rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
                )}
                <div className="min-w-0 flex-1">
                  <span className={cn("text-xs font-medium", isSelected && "text-[var(--primary)]")}>
                    {show(opt.label)}
                  </span>
                  <OptionDetails option={opt} show={show} />
                </div>
              </button>
            );
          })}
        </div>
      ) : allowBooleanToggle && presentedOptions.length === 1 ? (
        // Boolean toggle: single option
        (() => {
          const opt = presentedOptions[0];
          if (!opt) return null;
          const isOn = selection === optionKey(opt);
          return (
            <SettingsSwitch
              checked={isOn}
              onChange={(checked) => onChange(checked ? optionKey(opt) : "")}
              label={
                <span className="min-w-0 flex-1">
                  <span className={cn("text-xs font-medium", isOn && "text-[var(--primary)]")}>{show(opt.label)}</span>
                  <OptionDetails option={opt} show={show} />
                </span>
              }
              labelPosition="start"
              className={cn(
                "w-full justify-between gap-2.5 rounded-lg p-2.5 text-left transition-all",
                isOn ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30" : "hover:bg-[var(--accent)]",
              )}
              labelClassName="min-w-0 flex-1"
            />
          );
        })()
      ) : (
        // Single-select: radio-style
        <div className={optionGridClass(presentedOptions)}>
          {presentedOptions.map((opt) => {
            const isSelected = selection === optionKey(opt);
            return (
              <button
                type="button"
                key={opt.id}
                aria-pressed={isSelected}
                onClick={() => onChange(optionKey(opt))}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition-all",
                  isSelected ? "bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30" : "hover:bg-[var(--accent)]",
                )}
              >
                {isSelected ? (
                  <CheckCircle2 size="0.875rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                ) : (
                  <Circle size="0.875rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
                )}
                <div className="min-w-0 flex-1">
                  <span className={cn("text-xs font-medium", isSelected && "text-[var(--primary)]")}>
                    {show(opt.label)}
                  </span>
                  <OptionDetails option={opt} show={show} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
