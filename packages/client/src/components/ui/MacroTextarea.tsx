import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { BookOpen, Eye, Maximize2, Pencil, X } from "lucide-react";
import { estimateTextTokens, SUPPORTED_MACROS } from "@marinara-engine/shared";

import { applyInlineMarkdown, renderMarkdownBlocks } from "../../lib/markdown";
import { resolveSelfCardAssets } from "../../lib/card-asset-links";
import { cn } from "../../lib/utils";
import { formatEstimatedTokens } from "../../lib/character-token-count";
import { handleTextareaTab } from "../../lib/textarea-editing";
import { isBrowserExtensionUi } from "../../lib/chat-floating-ui-events";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { DecisionStatementNote } from "./DecisionStatementNote";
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

/**
 * A text box that keeps the browser's undo steps. React writes a textarea's defaultValue (its text content) on every
 * render, controlled or not, and Chrome ends its undo step on that, so Ctrl+Z took back one character at a time (QC
 * panel 6, p3-02). The box gets neither prop, so React writes an empty defaultValue it already has, and takes `value`
 * here, only when it differs from what the box shows (a change made elsewhere). Returns the ref to attach.
 */
function useTextareaValue(value: string) {
  const nodeRef = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (node && node.value !== value) node.value = value;
  });
  return nodeRef;
}

interface MacroModalPortalProps {
  children: ReactNode;
}

function MacroModalPortal({ children }: MacroModalPortalProps) {
  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(children, document.body);
}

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
  /** Set when the field holds code, so its text stays monospace here too. */
  code?: boolean;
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
  code = false,
  macroCompletion,
  restoreFocusRef,
}: ExpandedMacroEditorProps) {
  const { t: localizeUi } = useUiTranslation();
  const tabHintId = useId();
  const [localValue, setLocalValue] = useState(value);
  const boxRef = useTextareaValue(localValue);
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
    return () => {
      window.clearTimeout(focusTimer);
      // After the close has settled, so a field that ended its edit has its resting control back.
      if (restoreFocusRef) window.setTimeout(() => restoreFocusRef.current?.focus(), 0);
    };
    // textareaRef is a stable ref; only opening should initialize and focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setBoxRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      boxRef.current = node;
      textareaRef.current = node;
    },
    [boxRef, textareaRef],
  );
  // Closing without an edit is no change: the card stays saved (QC panel 6, p3-03).
  const commit = useCallback(() => {
    if (!readOnly && localValue !== valueRef.current) onChange(localValue);
  }, [localValue, onChange, readOnly]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      // Escape in a browser extension's card (Grammarly's) closes that card, not this editor.
      if (event.key === "Escape" && !isBrowserExtensionUi(event.target)) {
        commit();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [commit, onClose, open]);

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

  if (!open) {
    return null;
  }

  return (
    <MacroModalPortal>
      <div
        data-component="ExpandedMacroEditor"
        data-macro-modal="true"
        className={cn(
          "fixed inset-0 z-(--mari-layer-omnibar) flex items-center justify-center bg-black/70 p-3 pb-[max(var(--mari-bottom-clearance),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur-sm sm:p-4 sm:pl-[max(1rem,var(--mari-safe-area-inset-left))] sm:pr-[max(1rem,var(--mari-safe-area-inset-right))]",
          EDITOR_MODAL_SURFACE_VARIABLES,
        )}
      >
        <div className="flex h-[min(92vh,56rem)] max-h-[calc(100vh-1.5rem)] w-full min-w-0 max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--sidebar)] shadow-2xl supports-[height:100dvh]:h-[min(92dvh,56rem)] supports-[height:100dvh]:max-h-[calc(100dvh-1.5rem)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div className="min-w-0 flex-1">
              <h3 title={title} className="truncate text-sm font-semibold text-[var(--foreground)]">
                {title}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.expandedmacroeditor.expandedEditor")}
              </p>
            </div>
            {showTokenCount && (
              <span className="mr-3 shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
                {formatEstimatedTokens(estimateTextTokens(localValue), localizeUi)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                commit();
                onClose();
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--secondary)] text-[var(--muted-foreground)] transition hover:border-[var(--primary)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              aria-label={localizeUi("ui.ui.expandedmacroeditor.closeExpandedEditor")}
              title={localizeUi("capabilities.actions.close")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col">
            <textarea
              ref={setBoxRef}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onSelect={refreshCompletion}
              onScroll={refreshCompletion}
              onFocus={refreshCompletion}
              onBlur={clearCompletion}
              aria-keyshortcuts={readOnly ? undefined : "Escape Tab"}
              aria-describedby={readOnly ? undefined : tabHintId}
              placeholder={placeholder}
              readOnly={readOnly}
              maxLength={maxLength}
              className={cn(
                "min-h-0 flex-1 resize-none bg-[var(--sidebar)] p-4 text-sm leading-6 text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)]",
                code && "font-mono",
              )}
              spellCheck={false}
            />
            <MacroCompletionGhost completion={completion} onAccept={insertCompletion} />
            {!readOnly && (
              <span id={tabHintId} hidden>
                {localizeUi("ui.macroTextarea.tabHint")}
              </span>
            )}
          </div>
        </div>
      </div>
    </MacroModalPortal>
  );
}

interface MacrosReferenceModalProps {
  open: boolean;
  onClose: () => void;
}

function MacrosReferenceModal({ open, onClose }: MacrosReferenceModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const overhaulActive = useOverhaulLook();
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  if (overhaulActive) {
    const needle = query.trim().toLowerCase();
    const groups = MACRO_REFERENCE.map(
      ([category, macros]) =>
        [
          category,
          needle
            ? macros.filter(
                (macro) =>
                  macro.syntax.toLowerCase().includes(needle) || macro.description.toLowerCase().includes(needle),
              )
            : macros,
        ] as const,
    ).filter(([, macros]) => macros.length > 0);
    return (
      <MacroModalPortal>
        <div
          data-component="MacroReference"
          data-macro-modal="true"
          className={cn("ov-mref-backdrop", EDITOR_MODAL_SURFACE_VARIABLES)}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <div className="ov-mref" role="dialog" aria-label={localizeUi("ui.ui.macrosreferencemodal.macroReference")}>
            <header className="ov-mref__head">
              <div className="ov-mref__title">
                <h3>{localizeUi("ui.ui.macrosreferencemodal.macroReference")}</h3>
                <p>{localizeUi("ui.ui.macrosreferencemodal.macrosAreReplacedWithLiveChatCharacterAndPreset")}</p>
              </div>
              <input
                // Not on touch: the keyboard would cover the list you opened to read.
                autoFocus={typeof window === "undefined" || !window.matchMedia("(pointer: coarse)").matches}
                className="ov-mref__search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={localizeUi("ui.overhaul.searchMacros", { defaultValue: "Search macros" })}
                aria-label={localizeUi("ui.overhaul.searchMacros", { defaultValue: "Search macros" })}
              />
              <button
                type="button"
                onClick={onClose}
                className="ov-mref__close"
                aria-label={localizeUi("ui.ui.macrosreferencemodal.closeMacroReference")}
                title={localizeUi("capabilities.actions.close")}
              >
                <X size="0.9375rem" />
              </button>
            </header>
            <div className="ov-mref__body">
              {needle ? null : (
                <section className="ov-mref__group">
                  <h4 className="ov-mref__cat">{localizeUi("ui.overhaul.macroSyntax", { defaultValue: "Syntax" })}</h4>
                  <p className="ov-mref__note">
                    <Trans
                      i18nKey="ui.ui.macrosreferencemodal.macroUsageGuidance"
                      values={{ macroExample: "{{macro}}" }}
                      components={{ macroCode: <code />, or: <code />, and: <code /> }}
                    />
                  </p>
                  <div className="ov-mref__row ov-mref__row--example">
                    <span className="ov-mref__label">{localizeUi("ui.ui.macrosreferencemodal.conditionalBlock")}</span>
                    <code className="ov-mref__code">
                      {
                        '{{#if character == "Dottore"}}\nWrite this for Dottore.\n{{else}}\nWrite this for anyone else.\n{{/if}}'
                      }
                    </code>
                  </div>
                  <div className="ov-mref__row ov-mref__row--example">
                    <span className="ov-mref__label">
                      {localizeUi("ui.ui.macrosreferencemodal.comparisonsAndLogic")}
                    </span>
                    <code className="ov-mref__code">
                      {
                        '{{#if character == "Maukie" || "Pantalone"}}\n...\n{{/if}}\n{{#if scenario && user contains "Mari"}}\n...\n{{/if}}'
                      }
                    </code>
                  </div>
                </section>
              )}
              {groups.map(([category, macros]) => (
                <section key={category} className="ov-mref__group">
                  <h4 className="ov-mref__cat">{category}</h4>
                  {macros.map((macro) => (
                    <div key={macro.syntax} className="ov-mref__row">
                      <code className="ov-mref__syntax">{macro.syntax}</code>
                      <span className="ov-mref__desc">{macro.description}</span>
                    </div>
                  ))}
                </section>
              ))}
              {groups.length === 0 ? (
                <p className="ov-mref__empty">
                  {localizeUi("ui.overhaul.noMacrosMatch", { defaultValue: "No macros match." })}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </MacroModalPortal>
    );
  }

  return (
    <MacroModalPortal>
      <div
        data-component="MacroReference"
        data-macro-modal="true"
        className={cn(
          "fixed inset-0 z-(--mari-layer-omnibar) flex items-center justify-center bg-black/70 p-3 pb-[max(var(--mari-bottom-clearance),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur-sm sm:p-4 sm:pl-[max(1rem,var(--mari-safe-area-inset-left))] sm:pr-[max(1rem,var(--mari-safe-area-inset-right))]",
          EDITOR_MODAL_SURFACE_VARIABLES,
        )}
      >
        <div className="max-h-[88vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)] shadow-2xl supports-[height:100dvh]:max-h-[88dvh]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                {localizeUi("ui.ui.macrosreferencemodal.macroReference")}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                {localizeUi("ui.ui.macrosreferencemodal.macrosAreReplacedWithLiveChatCharacterAndPreset")}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-2 text-[var(--muted-foreground)] transition hover:border-[var(--primary)] hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              aria-label={localizeUi("ui.ui.macrosreferencemodal.closeMacroReference")}
              title={localizeUi("capabilities.actions.close")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-[calc(88vh-4rem)] space-y-4 overflow-y-auto p-4 supports-[height:100dvh]:max-h-[calc(88dvh-4rem)]">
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
                    <div
                      key={macro.syntax}
                      className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-2"
                    >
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
        </div>
      </div>
    </MacroModalPortal>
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
  /** The small size, for side panels, chat settings and popovers. */
  compact?: boolean;
  /** Only what is special here, such as a minimum height. The box, text size and padding are the shared field's
      (`.mari-chrome-field`). `font-mono` marks a code field, also in the enlarged editor. */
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
  compact = false,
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
  const tabHintId = useId();
  const title = titleProp ?? localizeUi("ui.ui.macrotextarea.editText");
  const [expanded, setExpanded] = useState(false);
  const [showMacroRef, setShowMacroRef] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const macroCompletionEnabled = showMacroReference && !readOnly;
  // Before the macro completion, so it reads the box after a change made elsewhere is in.
  const boxRef = useTextareaValue(value);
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
      boxRef.current = node;
      completionTextareaRef.current = node;
      if (typeof textareaRef === "function") textareaRef(node);
      else if (textareaRef) (textareaRef as MutableRefObject<HTMLTextAreaElement | null>).current = node;
    },
    [boxRef, completionTextareaRef, textareaRef],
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

  // Short boxes (one or two lines) can't fit the buttons stacked: the second one spilled out
  // under the box onto its resize grip. There they sit in one row, centred on the first line.
  const toolCount =
    (showMarkdownPreview ? 1 : 0) + (showExpand ? 1 : 0) + (showMacroReference ? 1 : 0) + (toolbarExtra ? 1 : 0);
  const compactTools = rows <= 2 && toolCount > 1;
  const hasTools = toolCount > 0;
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  // The text keeps clear of the buttons: --macro-tools-room is the measured room they take from
  // the box's right edge (overhaul.css keeps it as the box's right padding even when a theme or a
  // page style pads the box), and --macro-tools-mid centres a one-row toolbar on the first line.
  useLayoutEffect(() => {
    const wrapper = fieldRef.current;
    const tools = toolsRef.current;
    if (!hasTools || !wrapper || !tools || typeof ResizeObserver === "undefined") return;
    const box = wrapper.firstElementChild as HTMLElement | null;
    if (!box || box === tools) return;
    const place = () => {
      const style = getComputedStyle(box);
      if (compactTools) {
        const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5 || 24;
        const firstLineMiddle =
          (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.paddingTop) || 0) + lineHeight / 2;
        wrapper.style.setProperty("--macro-tools-mid", `${Math.round(firstLineMiddle)}px`);
      }
      if (getComputedStyle(tools).position !== "absolute") {
        wrapper.style.removeProperty("--macro-tools-room");
        return;
      }
      const room = box.getBoundingClientRect().right - tools.getBoundingClientRect().left + 6;
      if (room > 0 && room < box.clientWidth / 2)
        wrapper.style.setProperty("--macro-tools-room", `${Math.ceil(room)}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    observer.observe(tools);
    return () => observer.disconnect();
  }, [hasTools, compactTools, showPreview]);
  const defaultControlPadding = compactTools
    ? toolCount >= 3
      ? "pr-[4.75rem]"
      : "pr-14"
    : toolbarExtra
      ? "pr-12"
      : "pr-8";

  const fieldClassName = cn(
    "mari-chrome-field w-full",
    compact && "mari-chrome-field--compact",
    className,
    controlPaddingClassName ?? defaultControlPadding,
  );
  const affordanceButtonClassName = cn(
    "rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
    buttonClassName,
  );

  return (
    <>
      <div ref={fieldRef} className={cn("relative", wrapperClassName)} data-macro-field>
        {showMarkdownPreview && showPreview ? (
          <div
            role="region"
            aria-label={ariaLabel ?? localizeUi("ui.ui.macrotextarea.markdownPreview")}
            style={{ minHeight: `calc(${rows}lh + ${compact ? 1 : 2}rem)` }}
            className={cn("mari-message-content overflow-auto whitespace-pre-wrap", fieldClassName)}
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
            onChange={handleChange}
            onBlur={handleBlur}
            onFocus={handleFocus}
            onKeyDown={handleKeyDown}
            onSelect={refreshCompletion}
            onScroll={refreshCompletion}
            rows={rows}
            // A field named only by its placeholder reads badly; the editor title names it (QC Nov 22 K9).
            aria-label={ariaLabel ?? titleProp}
            aria-invalid={ariaInvalid || undefined}
            aria-keyshortcuts={readOnly ? undefined : "Escape Tab"}
            aria-describedby={readOnly ? undefined : tabHintId}
            placeholder={placeholder}
            spellCheck={spellCheck}
            readOnly={readOnly}
            maxLength={maxLength}
            className={cn(
              "w-full resize-y rounded-lg bg-[var(--secondary)] p-2.5 text-sm leading-6 text-[var(--foreground)] ring-1 ring-[var(--border)] transition placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]",
              className,
              controlPaddingClassName ?? defaultControlPadding,
            )}
          />
        )}
        <MacroCompletionGhost completion={completion} onAccept={insertCompletion} />
        {!readOnly && (
          <span id={tabHintId} hidden>
            {localizeUi("ui.macroTextarea.tabHint")}
          </span>
        )}
        {(showExpand || showMacroReference || showMarkdownPreview || toolbarExtra) && (
          <div
            ref={toolsRef}
            className={cn(
              compactTools
                ? "absolute right-1.5 top-[var(--macro-tools-mid,1.375rem)] flex -translate-y-1/2 flex-row items-center gap-0.5"
                : "absolute right-1.5 top-1.5 flex flex-col gap-0.5",
              toolbarClassName,
            )}
            data-macro-tools
            data-macro-tools-row={compactTools || undefined}
          >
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
        code={className?.split(/\s+/).includes("font-mono")}
        macroCompletion={macroCompletionEnabled}
      />
      <MacrosReferenceModal open={showMacroRef} onClose={() => setShowMacroRef(false)} />
    </>
  );
}
