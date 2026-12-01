// ──────────────────────────────────────────────
// The shared save-state pieces of a full-page editor: the header status, Revert and the failed-save banner.
// They read the result of `useEditorSaveState`; Save itself is `EditorSaveButton` in EditorHeader.tsx.
// ──────────────────────────────────────────────
import { AlertCircle, Check, CircleDot, Loader2, Undo2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { EditorSaveState, EditorSaveStatus } from "../../hooks/use-editor-save-state";

const STATUS_ICON = {
  dirty: CircleDot,
  saving: Loader2,
  saved: Check,
  failed: AlertCircle,
} as const;

const STATUS_LABEL_KEY = {
  dirty: "editor.saveState.status.dirty",
  saving: "editor.saveState.status.saving",
  saved: "editor.saveState.status.saved",
  failed: "editor.saveState.status.failed",
} as const;

/**
 * The header indicator. Icon and text carry the state; on narrow containers only the icon shows. An untouched item
 * shows nothing, but the live region stays so the first change is announced and the header keeps its height.
 */
export function EditorSaveStatus({ status }: { status: EditorSaveStatus }) {
  const { t } = useTranslation();
  if (status === "clean") {
    return <span className="mari-editor-status" data-state={status} role="status" aria-live="polite" />;
  }
  const Icon = STATUS_ICON[status];
  const label = t(STATUS_LABEL_KEY[status]);
  return (
    <span className="mari-editor-status" data-state={status} role="status" aria-live="polite" title={label}>
      <Icon size="0.8125rem" aria-hidden="true" className={status === "saving" ? "animate-spin" : undefined} />
      <span className="mari-editor-status-label">{label}</span>
    </span>
  );
}

/** A neutral header button that puts the form back to the last save, after a confirmation. */
export function EditorRevertButton({ state }: { state: EditorSaveState }) {
  const { t } = useTranslation();
  const label = t("editor.saveState.revert");
  return (
    <button
      type="button"
      onClick={() => void state.requestRevert()}
      disabled={!state.canRevert}
      className="mari-editor-action mari-editor-revert inline-flex disabled:opacity-50"
      aria-label={label}
      title={label}
    >
      <Undo2 size="0.8125rem" />
      <span className="mari-editor-save-label">{label}</span>
    </button>
  );
}

/** Shown while the last save failed. `message` is the editor's own reason, such as a validation error. */
export function EditorSaveFailedBanner({ state, message }: { state: EditorSaveState; message?: string | null }) {
  const { t } = useTranslation();
  if (state.status !== "failed") return null;
  return (
    <div className="mari-editor-save-banner" role="alert">
      <AlertCircle size="0.9375rem" aria-hidden="true" />
      <p className="mari-editor-save-banner-text">
        {t("editor.saveState.failedBanner")}
        {message ? <span className="mari-editor-save-banner-detail"> {message}</span> : null}
      </p>
      <button
        type="button"
        onClick={() => void state.requestSave()}
        disabled={!state.canSave}
        className="mari-editor-action mari-editor-action--compact disabled:opacity-50"
      >
        {t("editor.saveState.tryAgain")}
      </button>
      <button
        type="button"
        onClick={state.dismissFailure}
        className="mari-editor-action mari-editor-action--compact"
        aria-label={t("editor.save.dismissError")}
        title={t("editor.save.dismissError")}
      >
        <X size="0.8125rem" />
      </button>
    </div>
  );
}
