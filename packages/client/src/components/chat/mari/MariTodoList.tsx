import { useTranslation as useUiTranslation } from "react-i18next";
import { Check, Circle, CircleStop } from "lucide-react";
import type { MariTodoItem, MariTodoStatus } from "@marinara-engine/shared";
import { Spinner } from "../../ui/Spinner";

/**
 * Whether the list's step "In progress" really stopped: the run ended (finished, stopped or failed) with it still
 * open. A run paused for your approval has not ended, so its step stays in progress (QC Dec 6, m-10).
 */
export function mariTodoStoppedAt(
  todos: readonly MariTodoItem[],
  { running, awaitingApproval }: { running: boolean; awaitingApproval: boolean },
): number | null {
  if (running || awaitingApproval) return null;
  const index = todos.findIndex((todo) => todo.status === "in_progress");
  return index < 0 ? null : index;
}

/**
 * The list she keeps for herself on a longer job, pinned under her newest message. It takes no input: one hairline
 * group in the frame of `MariList`, one quiet row per step. Once you write after it, it is muted and says so. When
 * the run ended on a step still in progress, the header says where it stopped and that step reads as stopped.
 */
export function MariTodoList({
  todos,
  stale,
  running,
  awaitingApproval = false,
}: {
  todos: readonly MariTodoItem[];
  /** You wrote after the reply that saved it. */
  stale: boolean;
  /** A run is going, so the step she is on may spin. */
  running: boolean;
  /** The run is paused for your approval: not over, so its step stays in progress. */
  awaitingApproval?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  if (todos.length === 0) return null;
  const done = todos.filter((todo) => todo.status === "completed").length;
  const stoppedAt = mariTodoStoppedAt(todos, { running, awaitingApproval });
  const statusLabel: Record<MariTodoStatus | "stopped", string> = {
    pending: localizeUi("ui.chat.homeprofessormarichat.todo.status.pending"),
    in_progress: localizeUi("ui.chat.homeprofessormarichat.todo.status.inProgress"),
    completed: localizeUi("ui.chat.homeprofessormarichat.todo.status.completed"),
    stopped: localizeUi("ui.chat.homeprofessormarichat.todo.status.stopped"),
  };
  return (
    <section className="mari-todo" data-component="HomeProfessorMariChat.Todo" data-stale={stale ? "true" : undefined}>
      <p className="mari-todo__head">
        {stale
          ? localizeUi("ui.chat.homeprofessormarichat.todo.stale")
          : stoppedAt !== null
            ? localizeUi("ui.chat.homeprofessormarichat.todo.stoppedAt", { at: stoppedAt + 1, total: todos.length })
            : localizeUi("ui.chat.homeprofessormarichat.todo.count", { done, total: todos.length })}
      </p>
      <ul className="mari-todo__list" aria-label={localizeUi("ui.chat.homeprofessormarichat.todo.label")}>
        {todos.map((todo, index) => {
          const status = index === stoppedAt ? "stopped" : todo.status;
          return (
            <li key={`${index}:${todo.content}`} className="mari-todo__item" data-status={status}>
              <span className="mari-todo__icon" aria-hidden="true">
                {status === "completed" ? (
                  <Check />
                ) : status === "stopped" ? (
                  <CircleStop />
                ) : status === "in_progress" ? (
                  running && !stale ? (
                    <Spinner size="sm" />
                  ) : (
                    <Circle className="fill-current" />
                  )
                ) : (
                  <Circle />
                )}
              </span>
              <span className="sr-only">{statusLabel[status]}: </span>
              <span className="mari-todo__text">{todo.content}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
