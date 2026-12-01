import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Braces, CheckCircle2, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { findMissingGameSetupFields } from "@marinara-engine/shared";
import { api, type JsonRepairKind, type JsonRepairRequest } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import { GAME_DIALOG_CLASS } from "../../lib/chat-widget-colors";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY, SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

type GameJsonRepairModalProps = {
  request: JsonRepairRequest | null;
  onClose: () => void;
  onApplied: (result: unknown, request: JsonRepairRequest) => void;
  /**
   * Asks the model again. Offered first, with the hand-fix editor folded away behind "Fix the reply by
   * hand": a model that answers in prose needs another try, not a JSON editor (phone panel p8-04).
   */
  onRetry?: () => void;
};

function extractJsonCandidate(raw: string): string {
  let cleaned = raw
    .trim()
    .replace(/^```(?:json|markdown)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) cleaned = cleaned.slice(start, end + 1);
  return cleaned.trim();
}

type JsonCheck =
  | { valid: true; parsed: unknown }
  | { valid: false; error: string; parsed?: undefined; missing?: undefined }
  | { valid: false; parsed: unknown; missing: string[]; error?: undefined };

/**
 * Parses the draft and, for a game setup, checks the fields the server requires, so the dialog says what is
 * missing straight away instead of "JSON is valid" for a reply it then rejects (phone panel p8-09).
 */
function validateJson(raw: string, kind?: JsonRepairKind): JsonCheck {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonCandidate(raw));
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : "Invalid JSON" };
  }
  if (kind === "game_setup") {
    const missing = findMissingGameSetupFields(parsed);
    if (missing.length) return { valid: false, parsed, missing };
  }
  return { valid: true, parsed };
}

export function GameJsonRepairModal({ request, onClose, onApplied, onRetry }: GameJsonRepairModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const [draft, setDraft] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const lineNumbersRef = useRef<HTMLPreElement>(null);
  const [editorOpen, setEditorOpen] = useState(!onRetry);
  const showEditor = editorOpen || !onRetry;

  useEffect(() => {
    setDraft(request?.rawJson ?? "");
    setServerError(null);
    setIsApplying(false);
    setEditorOpen(false);
  }, [request]);

  const validation = useMemo(() => validateJson(draft, request?.kind), [draft, request?.kind]);
  /** Parsed, so Format still works while required fields are missing. */
  const parses = validation.valid || validation.parsed !== undefined;
  const lineNumbers = useMemo(
    () =>
      Array.from({ length: Math.max(1, draft.split(/\r\n|\r|\n/).length) }, (_, index) => String(index + 1)).join("\n"),
    [draft],
  );

  const handleFormat = () => {
    const next = validateJson(draft);
    if (next.parsed === undefined) {
      toast.error(localizeUi("ui.game.gamejsonrepairmodal.jsonIsStillInvalidSoICannotFormatIt"));
      return;
    }
    setDraft(JSON.stringify(next.parsed, null, 2));
  };

  const handleApply = async () => {
    if (!request || !validation.valid || isApplying) return;
    setIsApplying(true);
    setServerError(null);
    try {
      const result = await api.post(request.applyEndpoint, {
        ...(request.applyBody ?? {}),
        rawJson: draft,
      });
      toast.success(localizeUi("ui.game.gamejsonrepairmodal.repairedJsonApplied"));
      onApplied(result, request);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to apply repaired JSON.";
      setServerError(message);
      toast.error(message);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Modal
      footer={
        <>
          {onRetry ? (
            <button type="button" onClick={onRetry} disabled={isApplying} className={SHEET_BUTTON_PRIMARY}>
              <RotateCcw size="0.95rem" />
              {localizeUi("ui.game.gamejsonrepairmodal.tryAgain")}
            </button>
          ) : null}
          {showEditor ? (
            <>
              <button
                type="button"
                onClick={handleApply}
                disabled={!validation.valid || isApplying}
                className={onRetry ? SHEET_BUTTON_SECONDARY : SHEET_BUTTON_PRIMARY}
              >
                {isApplying ? <Spinner size="md" /> : <CheckCircle2 size="0.95rem" />}
                {localizeUi("ui.game.gamejsonrepairmodal.applyRepairedJson")}
              </button>
              <button
                type="button"
                onClick={handleFormat}
                disabled={!parses || isApplying}
                className={SHEET_BUTTON_SECONDARY}
              >
                <Wand2 size="0.95rem" />
                {localizeUi("ui.game.gamejsonrepairmodal.format")}
              </button>
            </>
          ) : null}
          <button type="button" onClick={onClose} disabled={isApplying} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
      closeButtonClassName="max-sm:hidden"
      open={!!request}
      onClose={onClose}
      pullToClose={false}
      closeDisabled={isApplying}
      title={request?.title ?? "Repair JSON"}
      width="max-w-5xl"
      panelClassName={GAME_DIALOG_CLASS}
    >
      <div className="flex min-h-0 flex-col gap-4">
        <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/60 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--foreground)]/75">
            <Braces size="1rem" />
          </div>
          <div className="min-w-0 text-sm text-[var(--muted-foreground)]">
            {onRetry
              ? localizeUi("ui.game.gamejsonrepairmodal.theReplyWasNotGameData")
              : localizeUi("ui.game.gamejsonrepairmodal.theModelReturnedJsonThatMarinaraCouldNotApply")}
          </div>
        </div>

        {!showEditor ? (
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            aria-expanded={false}
            className={cn(SHEET_BUTTON_QUIET, "self-start")}
          >
            <Braces size="0.95rem" />
            {localizeUi("ui.game.gamejsonrepairmodal.fixTheReplyByHand")}
          </button>
        ) : null}

        {showEditor ? (
          <>
            <div
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-xs",
                validation.valid
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-[var(--destructive)]/30 bg-[var(--destructive)]/10 text-[var(--destructive)]",
              )}
            >
              {validation.valid ? <CheckCircle2 size="0.95rem" /> : <AlertTriangle size="0.95rem" />}
              <span>
                {validation.valid
                  ? localizeUi("ui.game.gamejsonrepairmodal.jsonIsValid")
                  : validation.missing
                    ? localizeUi("ui.game.gamejsonrepairmodal.missingFields", { fields: validation.missing.join(", ") })
                    : validation.error}
              </span>
            </div>

            {serverError && (
              <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 px-3 py-2 text-xs text-[var(--destructive)]">
                {serverError}
              </div>
            )}

            <div className="grid min-h-[45vh] grid-cols-[3.25rem_minmax(0,1fr)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)] focus-within:border-[var(--primary)] max-md:min-h-[52vh]">
              <pre
                ref={lineNumbersRef}
                aria-hidden="true"
                className="select-none overflow-hidden border-r border-[var(--border)] bg-[var(--secondary)]/50 px-2 py-2 text-right font-mono text-xs max-sm:text-base leading-relaxed text-[var(--muted-foreground)]/70"
              >
                {lineNumbers}
              </pre>
              <textarea
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setServerError(null);
                }}
                onScroll={(event) => {
                  if (lineNumbersRef.current) {
                    lineNumbersRef.current.scrollTop = event.currentTarget.scrollTop;
                  }
                }}
                spellCheck={false}
                className="min-h-[45vh] w-full resize-y border-0 bg-transparent px-3 py-2 font-mono text-xs max-sm:text-base leading-relaxed text-[var(--foreground)] outline-none placeholder:text-[var(--muted-foreground)] max-md:min-h-[52vh]"
              />
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}
