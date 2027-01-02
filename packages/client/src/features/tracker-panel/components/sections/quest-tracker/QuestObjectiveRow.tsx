import { CheckCircle2, Circle, Lock, Unlock, X } from "lucide-react";
import { isTrackerFieldLocked, type QuestObjective } from "@marinara-engine/shared";
import { cn } from "../../../../../lib/utils";
import { visibleText } from "../../../lib/tracker-display";
import { InlineEdit } from "../../controls/InlineControls";
import { useTrackerLockContext } from "../../TrackerLockContext";
import { useTranslation as useUiTranslation } from "react-i18next";

const OBJECTIVE_ROW_CLASS =
  "relative grid min-h-4 gap-1 rounded-[2px] px-0.5 text-[0.6875rem] transition-colors hover:bg-[var(--accent)]/14";
const OBJECTIVE_ROW_WRAPPED_CLASS = "items-start py-0.5 leading-[1.15]";
const OBJECTIVE_ROW_SINGLE_LINE_CLASS = "items-center leading-4";
const OBJECTIVE_TOGGLE_BUTTON_CLASS =
  "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-emerald-400/60 transition-colors hover:bg-emerald-400/10 hover:text-emerald-300";
const OBJECTIVE_EDIT_CLASS = "w-full min-w-0 overflow-hidden px-0.5 py-0 text-[0.6875rem] hover:bg-[var(--accent)]/20";
const OBJECTIVE_EDIT_WRAPPED_CLASS = "min-h-4 py-0.5 leading-[1.15]";
const OBJECTIVE_EDIT_SINGLE_LINE_CLASS = "h-4 leading-4";
const OBJECTIVE_REMOVE_BUTTON_CLASS =
  "flex h-4 w-4 items-center justify-center rounded-sm text-[var(--destructive)] transition-all hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border)] active:scale-90";

export function QuestObjectiveRow({
  objective,
  deleteMode,
  objectiveGridColumns,
  previewLineCount,
  wrapClass,
  wrapsText,
  onToggle,
  onUpdateText,
  onRemove,
  textLockKey,
  completedLockKey,
}: {
  objective: QuestObjective;
  deleteMode: boolean;
  objectiveGridColumns: string;
  previewLineCount: 2 | 3 | undefined;
  wrapClass: string;
  wrapsText: boolean;
  onToggle?: () => void;
  onUpdateText?: (text: string) => void;
  onRemove?: () => void;
  textLockKey: string;
  completedLockKey: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { fieldLocks, lockMode, onToggleFieldLock } = useTrackerLockContext();
  const textLocked = isTrackerFieldLocked(fieldLocks, textLockKey);
  const completedLocked = isTrackerFieldLocked(fieldLocks, completedLockKey);
  return (
    <div
      className={cn(
        OBJECTIVE_ROW_CLASS,
        objectiveGridColumns,
        wrapsText ? OBJECTIVE_ROW_WRAPPED_CLASS : OBJECTIVE_ROW_SINGLE_LINE_CLASS,
      )}
    >
      {onToggle ? (
        <button
          type="button"
          onClick={lockMode ? () => onToggleFieldLock?.(completedLockKey) : onToggle}
          className={cn(
            OBJECTIVE_TOGGLE_BUTTON_CLASS,
            wrapsText && "mt-px",
            objective.completed && !lockMode && "text-emerald-300",
            completedLocked && "ring-1 ring-emerald-300/35",
          )}
          title={
            lockMode
              ? completedLocked
                ? localizeUi("ui.trackerPanel.questobjectiverow.unlockObjectiveCompletion")
                : localizeUi("ui.trackerPanel.questobjectiverow.lockObjectiveCompletion")
              : objective.completed
                ? localizeUi("ui.chat.questcardeditable.markIncomplete")
                : localizeUi("ui.chat.questcardeditable.markComplete")
          }
          aria-label={
            lockMode
              ? completedLocked
                ? localizeUi("ui.trackerPanel.questobjectiverow.unlockObjectiveCompletion")
                : localizeUi("ui.trackerPanel.questobjectiverow.lockObjectiveCompletion")
              : objective.completed
                ? localizeUi("ui.trackerPanel.questobjectiverow.markObjectiveIncomplete")
                : localizeUi("ui.trackerPanel.questobjectiverow.markObjectiveComplete")
          }
          aria-pressed={lockMode ? completedLocked : undefined}
        >
          {lockMode ? (
            completedLocked ? (
              <Lock size="0.6875rem" />
            ) : (
              <Unlock size="0.6875rem" />
            )
          ) : objective.completed ? (
            <CheckCircle2 size="0.6875rem" />
          ) : (
            <Circle size="0.6875rem" />
          )}
        </button>
      ) : objective.completed ? (
        <CheckCircle2 size="0.6875rem" className={cn("shrink-0 text-emerald-300", wrapsText && "mt-0.5")} />
      ) : (
        <Circle size="0.6875rem" className={cn("shrink-0 text-emerald-400/45", wrapsText && "mt-0.5")} />
      )}
      {onUpdateText ? (
        <InlineEdit
          value={objective.text}
          // A reply can put another objective in this row; an edit begun on this one must not land there.
          identifiedByText
          onSave={(text) => onUpdateText(text || localizeUi("ui.trackerPanel.questobjectiverow.objective"))}
          placeholder={localizeUi("ui.trackerPanel.questobjectiverow.objective")}
          expandTitle={localizeUi("ui.trackerPanel.questobjectiverow.objective")}
          title={localizeUi("ui.trackerPanel.questobjectiverow.objectiveValue1", {
            value1: visibleText(objective.text, localizeUi("ui.trackerPanel.questobjectiverow.objective")),
          })}
          showEditHint={false}
          previewLineCount={previewLineCount}
          className={cn(
            OBJECTIVE_EDIT_CLASS,
            wrapsText ? OBJECTIVE_EDIT_WRAPPED_CLASS : OBJECTIVE_EDIT_SINGLE_LINE_CLASS,
            objective.completed && "line-through opacity-60",
          )}
          locked={textLocked}
          lockMode={lockMode}
          onToggleLock={() => onToggleFieldLock?.(textLockKey)}
        />
      ) : (
        <span
          className={cn(
            "min-w-0",
            wrapsText ? cn(wrapClass, "leading-[1.15]") : "truncate",
            objective.completed ? "text-[var(--muted-foreground)] line-through" : "text-[var(--foreground)]",
          )}
        >
          {visibleText(objective.text, localizeUi("ui.trackerPanel.questobjectiverow.objective"))}
        </span>
      )}
      {onRemove && deleteMode && (
        <button
          type="button"
          onClick={onRemove}
          className={OBJECTIVE_REMOVE_BUTTON_CLASS}
          title={localizeUi("ui.trackerPanel.questobjectiverow.removeObjective")}
          aria-label={localizeUi("ui.trackerPanel.questobjectiverow.removeObjective")}
        >
          <X size="0.5rem" />
        </button>
      )}
    </div>
  );
}
