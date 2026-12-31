import { useEffect, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { DecisionLocalSlot, DecisionModelOption, DecisionThinkingMode } from "@marinara-engine/shared";
import { DECISION_THINKING_MODES } from "@marinara-engine/shared";
import {
  useDecisionOptions,
  useDecisionPromptQuestionLimit,
  useDecisionSmartOrder,
  useSelectDecisionModel,
  useSetDecisionPromptQuestionLimit,
  useSetDecisionSmartOrder,
  useSetDecisionThinking,
  useSetThinkingPreGeneration,
  useTestDecisionSlot,
  useThinkingPreGeneration,
} from "../../hooks/use-decision-model";
import { useTestConnection } from "../../hooks/use-connections";
import { decisionConnectionTestMessage } from "../../lib/decision-test-message";
import { askAfterPermissionRefusal } from "../../lib/error-text";
import { openAddConnection } from "../../lib/add-connection";
import { builtInNamed } from "../../lib/connection-filters";
import { useUIStore } from "../../stores/ui.store";
import { ConnectionSelect } from "./ConnectionSelect";
import { Checkbox } from "../ui/Checkbox";
import { Select } from "../ui/Select";
import { Button } from "../ui/Button";

/** Why an entry cannot serve, in the user's language, with the detail the server gave. */
export function decisionUnavailableReason(t: TFunction, entry: DecisionModelOption) {
  return entry.unavailable
    ? t(`connections.decision.unavailable.${entry.unavailable}`, {
        defaultValue: t("connections.decision.unavailableSuffix"),
        detail: entry.detail ?? "",
      })
    : "";
}

/** A ready built-in slot reads like every built-in model ("Built-in model · Liquid d1 3B"); others keep theirs. */
export function decisionEntryLabel(t: TFunction, entry: DecisionModelOption) {
  return entry.group === "local" && !entry.unavailable && entry.modelLabel
    ? builtInNamed(t, entry.modelLabel, entry.label)
    : entry.label;
}

/**
 * One row of a Decision model Select, also used by Advanced Memory's own choice: an unavailable
 * entry is greyed out with its reason as the second line.
 */
export function decisionModelOption(t: TFunction, entry: DecisionModelOption) {
  return {
    value: entry.id,
    label: decisionEntryLabel(t, entry),
    disabledReason: entry.unavailable ? decisionUnavailableReason(t, entry) : undefined,
  };
}

/**
 * The one place the decision model is chosen.
 *
 * Three groups in one list: None, the local model slots, and the Decision connections.
 * Entries that cannot serve are greyed out with the reason rather than hidden — a user
 * who read that activation questions work with their own local model needs to see why
 * the entry is not selectable, not to wonder where it went.
 */
/** `settings` = the rest of the Decision job (test, thinking, order); without it, only the Model picker. */
export function DecisionDefaultControl({
  open = false,
  onOpenChange,
  settings = false,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  settings?: boolean;
}) {
  const { t } = useTranslation();
  const options = useDecisionOptions();
  const select = useSelectDecisionModel();
  const setThinking = useSetDecisionThinking();
  const testSlot = useTestDecisionSlot();
  const testConnection = useTestConnection();
  const preGeneration = useThinkingPreGeneration();
  const setPreGeneration = useSetThinkingPreGeneration();
  const smartOrder = useDecisionSmartOrder();
  const setSmartOrder = useSetDecisionSmartOrder();
  // What the user just clicked, shown until the saved value catches up. Query updates
  // reach the component a tick after the click, and a controlled checkbox re-renders
  // its old value in between, so without this it visibly bounces.
  const [smartOrderDraft, setSmartOrderDraft] = useState<boolean | null>(null);
  const smartOrderOn = smartOrderDraft ?? smartOrder.data?.enabled ?? false;
  const questionLimit = useDecisionPromptQuestionLimit();
  const setQuestionLimit = useSetDecisionPromptQuestionLimit();
  // Typed freely, saved on blur, so clearing the field to retype does not save a 1.
  const [questionLimitDraft, setQuestionLimitDraft] = useState<string | null>(null);
  const commitQuestionLimit = () => {
    if (questionLimitDraft === null) return;
    const next = Number(questionLimitDraft);
    const max = questionLimit.data?.maxLimit ?? 255;
    if (Number.isInteger(next) && next >= 1 && next <= max && next !== questionLimit.data?.limit)
      setQuestionLimit.mutate(next, { onSettled: () => setQuestionLimitDraft(null) });
    else setQuestionLimitDraft(null);
  };
  useEffect(() => {
    if (smartOrderDraft !== null && smartOrder.data?.enabled === smartOrderDraft) setSmartOrderDraft(null);
  }, [smartOrder.data?.enabled, smartOrderDraft]);
  const [feedback, setFeedback] = useState("");

  const entries = options.data?.options ?? [];
  const selected = entries.find((entry) => entry.selected) ?? null;
  const locals = entries.filter((entry) => entry.group === "local");
  const needsBuiltIn = entries.some((entry) => entry.slot === "primary" && entry.unavailable === "no_model");
  const busy = select.isPending || testSlot.isPending || testConnection.isPending;

  const reasonFor = (entry: DecisionModelOption) => decisionUnavailableReason(t, entry);

  const change = async (id: string) => {
    setFeedback("");
    testSlot.reset();
    testConnection.reset();
    try {
      await select.mutateAsync(id || null);
    } catch {
      setFeedback(t("connections.decision.saveFailed"));
    }
  };

  const runTest = () => {
    if (!selected) return;
    setFeedback("");
    if (selected.slot) {
      testSlot.mutate(selected.slot, {
        onSuccess: (result) =>
          setFeedback(
            result.success
              ? t("connections.decision.testSlotSuccess", {
                  probability: result.decisionProbability?.toFixed(3),
                  latency: result.latencyMs,
                  // The two things only a local slot can be unsure about.
                  logprobs: t(
                    result.logprobs ? "connections.decision.logprobsAvailable" : "connections.decision.logprobsMissing",
                  ),
                  style: t(
                    result.answersDirectly
                      ? "connections.decision.answersDirectly"
                      : "connections.decision.needsToThink",
                  ),
                })
              : t("connections.decision.testFailed", {
                  reason: t(`connections.decision.errors.${result.errorCode ?? "network"}`, {
                    defaultValue: t("connections.decision.errors.network"),
                  }),
                }),
          ),
        onError: () => setFeedback(t("connections.decision.errors.network")),
      });
      return;
    }
    testConnection.mutate(selected.id, {
      onSuccess: (result) => setFeedback(decisionConnectionTestMessage(t, result).message),
      onError: (error) => {
        if (!askAfterPermissionRefusal(error)) setFeedback(t("connections.decision.errors.network"));
      },
    });
  };

  if (!settings) {
    return (
      <ConnectionSelect
        jobKey="decision"
        variant="controlled"
        open={open}
        onOpenChange={onOpenChange}
        job={t("connections.picker.job.decision")}
        kind="decision"
        value={selected?.id ?? null}
        onChange={(id) => void change(id ?? "")}
        defaultLabel={t("connections.decision.none")}
        extraOptions={locals
          .filter((entry) => !entry.unavailable)
          .map((entry) => ({ value: entry.id, label: decisionEntryLabel(t, entry) }))}
        disabled={busy || options.isPending}
        title={t("connections.decision.defaultLabel")}
      />
    );
  }
  return (
    <div className="space-y-2 py-3">
      <div className="flex gap-2">
        {selected?.slot && (
          <button
            type="button"
            disabled={!selected || busy}
            onClick={runTest}
            className="rounded-lg px-3 py-2 text-xs ring-1 ring-[var(--border)] disabled:opacity-50"
          >
            {t(
              testSlot.isPending || testConnection.isPending
                ? "connections.decision.testing"
                : "connections.decision.test",
            )}
          </button>
        )}
      </div>
      {needsBuiltIn && (
        <Button onClick={() => openAddConnection({ category: "device", item: "local-model" })} className="self-start">
          <Download size="0.75rem" aria-hidden />
          {t("connections.builtin.setUp")}
        </Button>
      )}

      {/* Only with a model chosen: with None there is nothing to ask, and the chat
          model already picks who speaks. */}
      {selected && (
        <label className="flex items-start gap-2 text-xs">
          <Checkbox
            checked={smartOrderOn}
            disabled={smartOrder.isPending}
            onChange={(event) => {
              const next = event.target.checked;
              setSmartOrderDraft(next);
              setSmartOrder.mutate(next, { onError: () => setSmartOrderDraft(null) });
            }}
            className="mt-0.5 accent-[var(--primary)]"
          />
          <span>{t("connections.decision.smartOrder")}</span>
        </label>
      )}

      {selected && (
        <div className="space-y-1">
          <label htmlFor="decision-question-limit" className="block text-xs">
            {t("connections.decision.questionLimit")}
          </label>
          <input
            id="decision-question-limit"
            type="number"
            inputMode="numeric"
            min={1}
            max={questionLimit.data?.maxLimit ?? 255}
            value={questionLimitDraft ?? String(questionLimit.data?.limit ?? "")}
            disabled={questionLimit.isPending}
            onChange={(event) => setQuestionLimitDraft(event.target.value)}
            onBlur={commitQuestionLimit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commitQuestionLimit();
            }}
            className="w-24 rounded-lg bg-[var(--sidebar)] px-3 py-1.5 text-sm ring-1 ring-[var(--border)]"
          />
        </div>
      )}

      {/* A selected entry that has since become unusable stays selected; gates fail
          open and the reason is shown here rather than silently swapping the choice. */}
      {selected?.unavailable && (
        <p role="status" className="flex items-start gap-1.5 text-xs text-[var(--foreground)]">
          <AlertTriangle
            size="0.875rem"
            className="mt-px shrink-0 text-[var(--marinara-app-accent-static)]"
            aria-hidden
          />
          {reasonFor(selected)}
        </p>
      )}
      {selected?.unavailable === "needs_relinking" && (
        <button
          type="button"
          className="text-xs text-[var(--primary)] underline"
          onClick={() => useUIStore.getState().openConnectionDetail(selected.id)}
        >
          {t("connections.decision.relink")}
        </button>
      )}

      {/* Only an entry the server sends a Thinking value for has these settings: the
          two chat slots. The decision sidecar scores in one pass and has nothing to
          think with, and the server refuses a Thinking write for it. */}
      {selected?.slot && !selected.unavailable && selected.thinking && (
        <LocalSlotControls
          entry={selected}
          slot={selected.slot}
          onThinking={(thinking) => setThinking.mutate({ slot: selected.slot!, thinking })}
          preGeneration={preGeneration.data?.enabled ?? false}
          onPreGeneration={(enabled) => setPreGeneration.mutate(enabled)}
        />
      )}

      {feedback && (
        <p role="status" className="text-xs">
          {feedback}
        </p>
      )}
    </div>
  );
}

/**
 * The settings that only make sense for a local slot: how its model may reach an
 * answer, what the last probe concluded, and whether a reasoning model may also gate
 * the agents that run before the reply.
 */
function LocalSlotControls({
  entry,
  slot,
  onThinking,
  preGeneration,
  onPreGeneration,
}: {
  entry: DecisionModelOption;
  slot: DecisionLocalSlot;
  onThinking: (thinking: DecisionThinkingMode) => void;
  preGeneration: boolean;
  onPreGeneration: (enabled: boolean) => void;
}) {
  const { t } = useTranslation();
  // The same formula the backend defers on, so this checkbox only appears when
  // pre-generation gating is actually being skipped.
  const thinks = entry.thinking === "allowed" || (entry.thinking === "auto" && entry.answerStyle === "thinks");
  return (
    <div className="space-y-2 rounded-lg bg-[var(--sidebar)] p-2.5">
      <label htmlFor={`decision-thinking-${slot}`} className="block text-[0.6875rem] font-medium">
        {t("connections.decision.thinkingLabel")}
      </label>
      <Select
        id={`decision-thinking-${slot}`}
        label={t("connections.decision.thinkingLabel")}
        value={entry.thinking ?? "auto"}
        onChange={(next) => onThinking(next as DecisionThinkingMode)}
        className="w-full rounded-lg bg-foreground/[0.06] px-3 py-2 text-sm ring-1 ring-[var(--border)]"
        options={DECISION_THINKING_MODES.map((mode) => ({
          value: mode,
          label: t(`connections.decision.thinking.${mode}`),
        }))}
      />

      {entry.answerStyle !== "unknown" && (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">
          {t(
            entry.answerStyle === "direct"
              ? "connections.decision.answersDirectly"
              : "connections.decision.needsToThink",
          )}
        </p>
      )}

      {/* Reasoning takes seconds and a pre-generation gate sits in front of the reply,
          so this is opt-in and says what it costs. */}
      {thinks && (
        <label className="flex items-start gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
          <Checkbox
            checked={preGeneration}
            onChange={(event) => onPreGeneration(event.target.checked)}
            className="mt-0.5 accent-[var(--primary)]"
          />
          <span>{t("connections.decision.gatePreGeneration")}</span>
        </label>
      )}

      {entry.uncalibrated && (
        <p className="text-[0.625rem] text-[var(--muted-foreground)]">{t("connections.decision.uncalibrated")}</p>
      )}
    </div>
  );
}
