import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { BookOpen, Eye, Maximize2, Pencil } from "lucide-react";
import { estimateTextTokens, SUPPORTED_MACROS } from "@marinara-engine/shared";

import { applyInlineMarkdown, renderMarkdownBlocks } from "../../lib/markdown";
import { resolveSelfCardAssets } from "../../lib/card-asset-links";
import { cn } from "../../lib/utils";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { handleTextareaTab } from "../../lib/textarea-editing";
import { isBrowserExtensionUi } from "../../lib/chat-floating-ui-events";
import { DecisionStatementNote } from "./DecisionStatementNote";
import { Modal } from "./Modal";
import { MacroCompletionGhost, useMacroCompletion } from "./MacroCompletionGhost";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";

type MacroDefinition = (typeof SUPPORTED_MACROS)[number];

const MACRO_REFERENCE = Array.from(
  SUPPORTED_MACROS.reduce<Map<string, MacroDefinition[]>>((groups, macro) => {
    const next = groups.get(macro.category) ?? [];
    next.push(macro);
    groups.set(macro.category, next);
    return groups;
  }, new Map()),
);

const EDITOR_MODAL_SURFACE_VARIABLES = [
  "[--accent:var(--marinara-editor-control-bg-hover)]",
  "[--accent-foreground:var(--marinara-editor-text)]",
  "[--background:var(--marinara-editor-bg)]",
  "[--border:var(--marinara-editor-border)]",
  "[--card:var(--marinara-editor-surface-bg)]",
  "[--foreground:var(--marinara-editor-text)]",
  "[--input:var(--marinara-editor-border)]",
  "[--muted:var(--marinara-editor-control-bg)]",
  "[--muted-foreground:var(--marinara-editor-muted)]",
  "[--popover:var(--marinara-editor-surface-bg)]",
  "[--popover-foreground:var(--marinara-editor-text)]",
  "[--primary:var(--marinara-editor-accent)]",
  "[--primary-foreground:var(--marinara-editor-bg)]",
  "[--ring:var(--marinara-editor-focus-ring)]",
  "[--secondary:var(--marinara-editor-control-bg)]",
].join(" ");

interface ExpandedMacroEditorProps {
  open: boolean;
  title: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  placeholder?: string;
  readOnly?: boolean;
  maxLength?: number;
  showTokenCount?: boolean;
  formatOnChange?: (textarea: HTMLTextAreaElement, inputEvent: InputEvent) => string;
  /** Font class for the expanded textarea, so it matches the inline field. */
  fontClassName: string;
  /** Grey in macro names after `{{`, Tab to accept. */
  macroCompletion: boolean;
  /** Focused on close when the field that opened the editor is gone by then. */
  restoreFocusRef?: RefObject<HTMLElement | null>;
}

export function ExpandedMacroEditor({
  open,
  title,
  value,
  onChange,
  onClose,
  placeholder,
  readOnly = false,
  maxLength,
  showTokenCount = false,
  formatOnChange,
  fontClassName,
  macroCompletion,
  restoreFocusRef,
}: ExpandedMacroEditorProps) {
  const { t: localizeUi } = useUiTranslation();
  const [localValue, setLocalValue] = useState(value);
  const {
    textareaRef,
    completion,
    refresh: refreshCompletion,
    clear: clearCompletion,
    accept: acceptCompletion,
    insert: insertCompletion,
  } = useMacroCompletion(open && macroCompletion && !readOnly, localValue);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    if (!open) {
      return;
    }

    setLocalValue(valueRef.current);
    const focusTimer = window.setTimeout(() => textareaRef.current?.focus(), 20);
    return () => window.clearTimeout(focusTimer);
    // textareaRef is a stable ref; only opening should initialize and focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // A browser extension's card (Grammarly's) closes on Escape; that Escape must not close this editor too.
  const extensionEscapeRef = useRef(false);
  useEffect(() => {
    if (!open) return;
    const markExtensionEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !isBrowserExtensionUi(event.target)) return;
      extensionEscapeRef.current = true;
      setTimeout(() => {
        extensionEscapeRef.current = false;
      }, 0);
    };
    document.addEventListener("keydown", markExtensionEscape, true);
    return () => document.removeEventListener("keydown", markExtensionEscape, true);
  }, [open]);
  // Escape, outside tap and the close button all keep the typed text.
  const handleClose = () => {
    if (extensionEscapeRef.current) return;
    if (!readOnly) onChange(localValue);
    onClose();
  };

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      const textarea = event.currentTarget;
      const nextValue = formatOnChange ? formatOnChange(textarea, event.nativeEvent as InputEvent) : textarea.value;
      onChange(nextValue);
      setLocalValue(textarea.value);
    },
    [formatOnChange, onChange],
  );

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (acceptCompletion(event)) return;
      handleTextareaTab(event);
    },
    [acceptCompletion],
  );

  return (
    <Modal
      dataComponent="ExpandedMacroEditor"
      open={open}
      onClose={handleClose}
      title={title}
      titleSlot={
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 title={title} className="truncate text-sm font-semibold text-[var(--foreground)]">
              {title}
            </h3>
            <p className="text-xs text-[var(--muted-foreground)]">
              {localizeUi("ui.ui.expandedmacroeditor.expandedEditor")}
            </p>
          </div>
          {showTokenCount && (
            <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
              {formatEstimatedTokens(estimateTextTokens(localValue), localizeUi)}
            </span>
          )}
        </div>
      }
      width="max-w-5xl"
      layer="omnibar"
      backdrop="dark"
      mobileFullscreen
      chatFloatingPanel
      restoreFocusRef={restoreFocusRef}
      panelClassName={cn("sm:h-[min(90dvh,52rem)]", EDITOR_MODAL_SURFACE_VARIABLES)}
      contentClassName="flex flex-col !overflow-hidden !p-0"
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
        <textarea
          ref={textareaRef}
          value={localValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onSelect={refreshCompletion}
          onScroll={refreshCompletion}
          onFocus={refreshCompletion}
          onBlur={clearCompletion}
          placeholder={placeholder}
          readOnly={readOnly}
          maxLength={maxLength}
          className={cn(
            "min-h-0 flex-1 resize-none bg-[var(--sidebar)] p-4 text-sm leading-6 text-[var(--foreground)] outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--primary)]/40 placeholder:text-[var(--muted-foreground)]",
            fontClassName,
          )}
          spellCheck={false}
        />
        <MacroCompletionGhost completion={completion} onAccept={insertCompletion} />
      </div>
    </Modal>
  );
}

interface MacrosReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

function MacrosReferenceModal({ open, onClose }: MacrosReferenceModalProps) {
  const { t: localizeUi } = useUiTranslation();

  return (
    <Modal
      dataComponent="MacroReference"
      open={open}
      onClose={onClose}
      title={localizeUi("ui.ui.macrosreferencemodal.macroReference")}
      titleSlot={
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            {localizeUi("ui.ui.macrosreferencemodal.macroReference")}
          </h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.ui.macrosreferencemodal.macrosAreReplacedWithLiveChatCharacterAndPreset")}
          </p>
        </div>
      }
      width="max-w-4xl"
      layer="omnibar"
      backdrop="dark"
      chatFloatingPanel
      panelClassName={EDITOR_MODAL_SURFACE_VARIABLES}
    >
      <div className="space-y-4">
        <section className="rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3 text-xs text-[var(--muted-foreground)]">
          <p>
            <Trans
              i18nKey="ui.ui.macrosreferencemodal.macroUsageGuidance"
              values={{ macroExample: "{{macro}}" }}
              components={{
                macroCode: <code className="text-[var(--foreground)]" />,
                or: <code className="text-[var(--foreground)]" />,
                and: <code className="text-[var(--foreground)]" />,
              }}
            />
          </p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2">
              <p className="font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.macrosreferencemodal.conditionalBlock")}
              </p>
              <code className="mt-1 block whitespace-pre-wrap text-[var(--primary)]">
                {
                  '{{#if character == "Dottore"}}\nWrite this for Dottore.\n{{else}}\nWrite this for anyone else.\n{{/if}}'
                }
              </code>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2">
              <p className="font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.macrosreferencemodal.comparisonsAndLogic")}
              </p>
              <code className="mt-1 block whitespace-pre-wrap text-[var(--primary)]">
                {
                  '{{#if character == "Maukie" || "Pantalone"}}\n...\n{{/if}}\n{{#if scenario && user contains "Mari"}}\n...\n{{/if}}'
                }
              </code>
            </div>
          </div>
        </section>
        {MACRO_REFERENCE.map(([category, macros]) => (
          <section key={category} className="rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3">
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted-foreground)]">
              {category}
            </h4>
            <div className="grid gap-2 md:grid-cols-2">
              {macros.map((macro) => (
                <div key={macro.syntax} className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2">
                  <code className="text-xs font-semibold text-[var(--foreground)]">{macro.syntax}</code>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {macro.descriptionKey
                      ? localizeUi(macro.descriptionKey, { defaultValue: macro.description })
                      : macro.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}

export interface MacroTextareaProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  onExpandedClose?: () => void;
  onKeyDown?: (event: ReactKeyboardEvent<HTMLTextAreaElement>) => void;
  rows?: number;
  title?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  placeholder?: string;
  className?: string;
  wrapperClassName?: string;
  buttonClassName?: string;
  toolbarClassName?: string;
  controlPaddingClassName?: string;
  toolbarExtra?: ReactNode;
  formatOnChange?: (textarea: HTMLTextAreaElement, inputEvent: InputEvent) => string;
  showMacroReference?: boolean;
  showExpand?: boolean;
  showMarkdownPreview?: boolean;
  /** Opt in only for model prompt/context fields; ordinary text inputs remain unchanged. */
  showTokenCount?: boolean;
  /** Optional controls to place beside the inline token count. */
  tokenCountFooter?: ReactNode;
  /** Align only the token label, leaving adjacent controls unchanged. */
  tokenCountAlign?: "center" | "start";
  /** Character the edited field belongs to — resolves card://self refs in the preview only. */
  selfCharacterId?: string | null;
  spellCheck?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  /** Optional ref to the underlying textarea (e.g. to insert emoji at the caret). */
  textareaRef?: Ref<HTMLTextAreaElement>;
}

export function MacroTextarea({
  value,
  onChange,
  onBlur,
  onFocus,
  onExpandedClose,
  onKeyDown,
  rows = 6,
  title: titleProp,
  ariaLabel,
  ariaInvalid,
  placeholder,
  className,
  wrapperClassName,
  buttonClassName,
  toolbarClassName,
  controlPaddingClassName,
  toolbarExtra,
  formatOnChange,
  showMacroReference = true,
  showExpand = true,
  showMarkdownPreview = false,
  showTokenCount = false,
  tokenCountFooter,
  tokenCountAlign = "center",
  selfCharacterId,
  spellCheck = true,
  readOnly = false,
  maxLength,
  textareaRef,
}: MacroTextareaProps) {
  const { t: localizeUi } = useUiTranslation();
  const title = titleProp ?? localizeUi("ui.ui.macrotextarea.editText");
  const [expanded, setExpanded] = useState(false);
  const [showMacroRef, setShowMacroRef] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const macroCompletionEnabled = showMacroReference && !readOnly;
  const {
    textareaRef: completionTextareaRef,
    completion,
    refresh: refreshCompletion,
    clear: clearCompletion,
    accept: acceptCompletion,
    insert: insertCompletion,
  } = useMacroCompletion(macroCompletionEnabled && !expanded && !(showMarkdownPreview && showPreview), value);
  const setTextareaRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      completionTextareaRef.current = node;
      if (typeof textareaRef === "function") textareaRef(node);
      else if (textareaRef) (textareaRef as MutableRefObject<HTMLTextAreaElement | null>).current = node;
    },
    [completionTextareaRef, textareaRef],
  );

  const handleExpandedClose = useCallback(() => {
    setExpanded(false);
    onExpandedClose?.();
  }, [onExpandedClose]);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      onChange(
        formatOnChange
          ? formatOnChange(event.currentTarget, event.nativeEvent as InputEvent)
          : event.currentTarget.value,
      );
    },
    [formatOnChange, onChange],
  );

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      onKeyDown?.(event);
      if (acceptCompletion(event) || event.defaultPrevented || event.key !== "Tab") {
        return;
      }

      handleTextareaTab(event);
    },
    [acceptCompletion, onKeyDown],
  );

  const handleFocus = useCallback(() => {
    refreshCompletion();
    onFocus?.();
  }, [onFocus, refreshCompletion]);

  const handleBlur = useCallback(() => {
    clearCompletion();
    onBlur?.();
  }, [clearCompletion, onBlur]);

  const affordanceButtonClassName = cn(
    "rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
    buttonClassName,
  );

  return (
    <>
      <div className={cn("relative", wrapperClassName)}>
        {showMarkdownPreview && showPreview ? (
          <div
            role="region"
            aria-label={ariaLabel ?? localizeUi("ui.ui.macrotextarea.markdownPreview")}
            style={{ minHeight: `${rows * 1.5 + 1.25}rem` }}
            className={cn(
              "mari-message-content w-full overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--secondary)] p-2.5 text-sm leading-6 text-[var(--foreground)] ring-1 ring-[var(--border)]",
              className,
              controlPaddingClassName ?? (toolbarExtra ? "pr-12" : "pr-8"),
            )}
          >
            {value.trim() ? (
              renderMarkdownBlocks(resolveSelfCardAssets(value, selfCharacterId), applyInlineMarkdown, "field-preview")
            ) : (
              <span className="text-[var(--muted-foreground)]">{placeholder}</span>
            )}
          </div>
        ) : (
          <textarea
            ref={setTextareaRef}
            value={value}
            onChange={handleChange}
            onBlur={handleBlur}
            onFocus={handleFocus}
            onKeyDown={handleKeyDown}
            onSelect={refreshCompletion}
            onScroll={refreshCompletion}
            rows={rows}
            aria-label={ariaLabel}
            aria-invalid={ariaInvalid || undefined}
            placeholder={placeholder}
            spellCheck={spellCheck}
            readOnly={readOnly}
            maxLength={maxLength}
            className={cn(
              "w-full resize-y rounded-lg bg-[var(--secondary)] p-2.5 text-sm leading-6 text-[var(--foreground)] ring-1 ring-[var(--border)] transition placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
              className,
              controlPaddingClassName ?? (toolbarExtra ? "pr-12" : "pr-8"),
            )}
          />
        )}
        <MacroCompletionGhost completion={completion} onAccept={insertCompletion} />
        {(showExpand || showMacroReference || showMarkdownPreview || toolbarExtra) && (
          <div className={cn("absolute right-1.5 top-1.5 flex flex-col gap-0.5", toolbarClassName)}>
            {showMarkdownPreview ? (
              <button
                type="button"
                onClick={() => setShowPreview((current) => !current)}
                className={affordanceButtonClassName}
                aria-pressed={showPreview}
                aria-label={localizeUi(
                  showPreview ? "ui.ui.macrotextarea.editMarkdownSource" : "ui.ui.macrotextarea.previewMarkdown",
                )}
                title={localizeUi(
                  showPreview ? "ui.ui.macrotextarea.editMarkdownSource" : "ui.ui.macrotextarea.previewMarkdown",
                )}
              >
                {showPreview ? <Pencil className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </button>
            ) : null}
            {showExpand ? (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className={affordanceButtonClassName}
                aria-label={localizeUi("ui.ui.macrotextarea.expandEditor")}
                title={localizeUi("ui.ui.macrotextarea.expandEditor")}
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            ) : null}
            {showMacroReference ? (
              <button
                type="button"
                onClick={() => setShowMacroRef(true)}
                className={affordanceButtonClassName}
                aria-label={localizeUi("ui.ui.macrosreferencemodal.macroReference")}
                title={localizeUi("ui.ui.macrosreferencemodal.macroReference")}
              >
                <BookOpen className="h-3 w-3" />
              </button>
            ) : null}
            {toolbarExtra}
          </div>
        )}
        {showTokenCount &&
          (tokenCountFooter ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              {tokenCountFooter}
              <p
                className={cn(
                  "ml-auto shrink-0 text-right text-[0.625rem] text-[var(--muted-foreground)]",
                  tokenCountAlign === "start" && "self-start",
                )}
              >
                {formatEstimatedTokens(estimateTextTokens(value), localizeUi)}
              </p>
            </div>
          ) : (
            <p className="mt-0.5 text-right text-[0.625rem] text-[var(--muted-foreground)]">
              {formatEstimatedTokens(estimateTextTokens(value), localizeUi)}
            </p>
          ))}
        <DecisionStatementNote text={value} />
      </div>
      <ExpandedMacroEditor
        open={expanded}
        title={title}
        value={value}
        onChange={onChange}
        onClose={handleExpandedClose}
        placeholder={placeholder}
        readOnly={readOnly}
        maxLength={maxLength}
        showTokenCount={showTokenCount}
        formatOnChange={formatOnChange}
        fontClassName={className?.split(/\s+/).includes("mari-prompt-font") ? "mari-prompt-font" : "font-mono"}
        macroCompletion={macroCompletionEnabled}
      />
      <MacrosReferenceModal open={showMacroRef} onClose={() => setShowMacroRef(false)} />
    </>
  );
}
