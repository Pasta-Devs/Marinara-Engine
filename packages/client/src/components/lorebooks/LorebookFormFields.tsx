// Lorebook Form Fields
// Shared by LorebookEditor (overview tab) and LorebookEntryRow (the per-entry inline drawer).
import { useId, useState } from "react";
import { ChevronDown, FileText } from "lucide-react";
import { cn } from "../../lib/utils";
import { HelpTooltip } from "../ui/HelpTooltip";
import { MacroTextarea } from "../ui/MacroTextarea";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { appendLorebookActivationKeys } from "../../lib/lorebook-keys";
import { useTranslation as useUiTranslation } from "react-i18next";

export function FieldGroup({
  label,
  icon: Icon,
  help,
  action,
  mariField,
  children,
}: {
  label: string;
  icon: typeof FileText;
  help?: string;
  /** At the right end of the label line. */
  action?: React.ReactNode;
  /** Professor Mari's `data-mari-field` id for this field. */
  mariField?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0" data-mari-field={mariField}>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--marinara-editor-muted)]">
        <Icon size="0.8125rem" className="mari-chrome-accent-icon mari-accent-animated" />
        {label}
        {help && <HelpTooltip text={help} />}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </div>
  );
}

/** Chips with a field to add more, for lorebook keywords and for other lists of texts, such as a tool's allowed values. */
export function KeysEditor({
  keys,
  onChange,
  label,
  placeholder,
  compact,
  show = (key) => key,
  append = appendLorebookActivationKeys,
}: {
  keys: string[];
  onChange: (keys: string[]) => void;
  /** The input's accessible name. */
  label?: string;
  placeholder?: string;
  /** The small size, for chat settings. */
  compact?: boolean;
  /** What a chip reads, when a key is not its own text. */
  show?: (key: string) => string;
  /** Adds the typed text to the keys, or refuses it with a message; the text then stays in the input. */
  append?: (keys: string[], input: string) => string[] | { refused: string };
}) {
  const { t: localizeUi } = useUiTranslation();
  const [input, setInput] = useState("");
  const [refused, setRefused] = useState("");
  const [expanded, setExpanded] = useState(false);
  const keywordListId = useId();
  const refusedId = useId();
  const hiddenCount = keys.length - 10;
  const visibleKeys = expanded ? keys : keys.slice(0, 10);

  const addKey = () => {
    const nextKeys = append(keys, input);
    if (!Array.isArray(nextKeys)) {
      setRefused(nextKeys.refused);
      return;
    }
    if (nextKeys.length !== keys.length) {
      setExpanded(true);
      onChange(nextKeys);
    }
    if (input.trim()) setInput("");
  };

  return (
    <div>
      <div id={keywordListId} className="flex flex-wrap gap-1.5">
        {visibleKeys.map((key, i) => (
          <span
            key={i}
            className="mari-editor-chip mari-editor-chip--accent px-2 py-1 text-[0.6875rem] [overflow-wrap:anywhere]"
          >
            {show(key)}
            <button
              type="button"
              aria-label={localizeUi("ui.lorebooks.keyseditor.remove", { key: show(key) })}
              onClick={() => onChange(keys.filter((_, j) => j !== i))}
              className="ml-0.5 rounded-sm text-[var(--marinara-editor-muted)] hover:text-[var(--destructive)]"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      {hiddenCount > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={keywordListId}
          // Keep mouse focus in the input without cancelling WebKit touch clicks.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setExpanded((value) => !value)}
          className="mari-editor-action mari-editor-action--compact mt-1.5 inline-flex items-center gap-1 px-2 py-1 text-[0.6875rem]"
        >
          <ChevronDown size="0.75rem" aria-hidden="true" className={expanded ? "rotate-180" : ""} />
          {expanded
            ? localizeUi("ui.lorebooks.keyseditor.collapse")
            : localizeUi("ui.lorebooks.keyseditor.showMore", { count: hiddenCount })}
        </button>
      )}
      <div className="mt-1.5 flex gap-1.5">
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setRefused("");
          }}
          onBlur={addKey}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addKey())}
          aria-label={label}
          aria-invalid={refused ? true : undefined}
          aria-describedby={refused ? refusedId : undefined}
          className={cn("mari-editor-field min-w-0 flex-1 text-ellipsis", compact && "mari-chrome-field--compact")}
          placeholder={placeholder ?? localizeUi("ui.lorebooks.keyseditor.typeKeywordsSeparatedByCommasThenPressEnter")}
        />
        <button
          type="button"
          onClick={addKey}
          className="mari-editor-action mari-editor-action--compact px-2 py-1.5 text-[0.6875rem]"
        >
          {localizeUi("ui.lorebooks.keyseditor.add")}
        </button>
      </div>
      {refused && (
        <p id={refusedId} role="alert" className="mt-1 text-[0.6875rem] text-[var(--destructive)]">
          {refused}
        </p>
      )}
    </div>
  );
}

export function ToggleButton({
  label,
  value,
  onChange,
  tooltip,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  tooltip?: string;
}) {
  return (
    <SettingsSwitch
      label={label}
      checked={value}
      onChange={onChange}
      title={tooltip}
      className={cn(
        "w-full justify-between rounded-lg px-2.5 py-2 text-xs font-medium ring-1",
        value
          ? "mari-chrome-accent-surface mari-accent-animated"
          : "mari-editor-field text-[var(--marinara-editor-muted)]",
      )}
      labelClassName="text-xs"
      labelPosition="start"
    />
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  compact,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  compact?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-[0.6875rem] text-[var(--muted-foreground)]">{label}</label>
      <DraftNumberInput
        value={value}
        onCommit={(nextValue) => onChange(nextValue)}
        min={min}
        max={max}
        selectOnFocus
        className={cn("mari-editor-field w-full", compact && "mari-chrome-field--compact")}
      />
    </div>
  );
}

/** Textarea with an expand button that opens a fullscreen modal editor. */
export function ExpandableTextarea({
  value,
  onChange,
  onBlur,
  onCommit,
  rows,
  placeholder,
  title,
  compact,
  showMacroReference = false,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  onCommit?: () => void;
  rows?: number;
  placeholder?: string;
  title?: string;
  compact?: boolean;
  showMacroReference?: boolean;
}) {
  return (
    <MacroTextarea
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onExpandedClose={onCommit}
      rows={rows ?? 6}
      placeholder={placeholder}
      title={title}
      showMacroReference={showMacroReference}
      showMarkdownPreview
      compact={compact}
      className="mari-editor-field"
    />
  );
}
