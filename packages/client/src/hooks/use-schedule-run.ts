// Drafts schedules for a set of characters, the way the Schedule Manager and the schedule editor's redraft both do:
// group plan (two or more rows) -> one request per row, leaders first -> restamp (two or more drafted). The run
// aborts when its owner unmounts or the chat changes, and refreshes the character list afterwards.
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslation as useUiTranslation } from "react-i18next";
import { orderScheduleGeneration } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { useUIStore } from "../stores/ui.store";
import { rosterScheduleLinkCards, type ScheduleLinkRosterEntry } from "../lib/character-schedule-links";
import { characterKeys, useCharacters } from "./use-characters";
import { personaCacheKeys } from "../lib/persona-cache";
import { chatKeys, conversationStatusKeys } from "./use-chats";

export type ScheduleRunState = "planning" | "queued" | "generating" | "generated" | "failed" | "skipped";

export type ScheduleRunResult = { generated: number; failed: number; aborted: boolean };

type Options = {
  roster: ReadonlyMap<string, ScheduleLinkRosterEntry>;
  chatId?: string;
  timeZone?: string;
};

export function useScheduleRun({ roster, chatId, timeZone }: Options) {
  const { t: localizeUi } = useUiTranslation();
  const queryClient = useQueryClient();
  // Disabled: only its refetch is used, to settle the list the Manager and the editor read.
  const { refetch: refetchCharacters } = useCharacters(false);
  const abortRef = useRef<AbortController | null>(null);
  const preferences = useUIStore((state) => state.scheduleGenerationPreferences);
  const [states, setStates] = useState<Record<string, ScheduleRunState>>({});
  const [running, setRunning] = useState(false);
  const latest = useRef({ roster, chatId, timeZone, preferences });
  latest.current = { roster, chatId, timeZone, preferences };

  const stop = useCallback(() => abortRef.current?.abort(), []);
  const reset = useCallback(() => setStates({}), []);
  useEffect(() => stop, [stop, chatId]);

  const run = useCallback(
    async (
      characterIds: readonly string[],
      { anchorId }: { anchorId?: string } = {},
    ): Promise<ScheduleRunResult | null> => {
      const {
        roster: currentRoster,
        chatId: runChatId,
        timeZone: runTimeZone,
        preferences: runPreferences,
      } = latest.current;
      // The app-wide schedule guidance, as Generate in Chat Settings sends it.
      const guidance = runPreferences?.trim() ? { scheduleGenerationPreferences: runPreferences.trim() } : {};
      // One request per character, so leaders go first and their followers plan around the new schedule.
      const ids = orderScheduleGeneration(characterIds, rosterScheduleLinkCards(currentRoster));
      if (!ids.length || abortRef.current) return null;
      const controller = new AbortController();
      abortRef.current = controller;
      setRunning(true);
      setStates(Object.fromEntries(ids.map((id) => [id, "queued" as const])));
      let generated = 0;
      let failed = 0;
      const draftedIds: string[] = [];
      const attemptedIds: string[] = [];
      let restampFailed = false;
      try {
        // Linked groups settle their shared plans once, so every row drafts against the same ones.
        let sharedPlans: unknown[] | undefined;
        // Members of the groups the server planned; a group whose plan failed keeps its saved plans.
        let plannedIds = new Set<string>();
        if (ids.length >= 2) {
          setStates(Object.fromEntries(ids.map((id) => [id, "planning" as const])));
          try {
            const planned = await api.post<{ sharedPlans?: unknown[]; plannedIds?: string[] }>(
              "/conversation/schedule/group-plan",
              {
                ...(runChatId ? { chatId: runChatId } : {}),
                characterIds: ids,
                timeZone: runTimeZone,
                ...guidance,
              },
              { signal: controller.signal },
            );
            if (Array.isArray(planned.sharedPlans)) sharedPlans = planned.sharedPlans;
            if (Array.isArray(planned.plannedIds)) plannedIds = new Set(planned.plannedIds);
          } catch {
            // A failed group plan falls back to drafting each row without shared plans.
          }
          if (controller.signal.aborted) return { generated, failed, aborted: true };
          setStates(Object.fromEntries(ids.map((id) => [id, "queued" as const])));
        }
        for (const id of ids) {
          if (controller.signal.aborted) return { generated, failed, aborted: true };
          attemptedIds.push(id);
          setStates((current) => ({ ...current, [id]: "generating" }));
          try {
            const response = await api.post<{ results?: Record<string, { status?: string }> }>(
              "/conversation/schedule/generate",
              {
                ...(runChatId ? { chatId: runChatId } : {}),
                characterIds: [id],
                forceRefresh: !!currentRoster.get(id)?.schedule,
                timeZone: runTimeZone,
                ...guidance,
                ...(sharedPlans && plannedIds.has(id) ? { sharedPlans } : {}),
              },
              { signal: controller.signal },
            );
            if (controller.signal.aborted) return { generated, failed, aborted: true };
            const resultStatus = response.results?.[id]?.status ?? "error: missing result";
            if (resultStatus === "generated") draftedIds.push(id);
            if (resultStatus === "generated" || resultStatus === "fresh" || resultStatus === "shared") {
              setStates((current) => ({ ...current, [id]: "generated" }));
              generated += 1;
            } else if (resultStatus === "renewal_disabled") {
              setStates((current) => ({ ...current, [id]: "skipped" }));
            } else {
              setStates((current) => ({ ...current, [id]: "failed" }));
              failed += 1;
            }
          } catch {
            if (controller.signal.aborted) return { generated, failed, aborted: true };
            setStates((current) => ({ ...current, [id]: "failed" }));
            failed += 1;
          }
        }
        // Each row was stamped against partners drafted before it; stamp the run against its final weeks. An anchor
        // (the character whose editor started the run) joins the list, so it stops reading as out of date.
        if (draftedIds.length >= (anchorId ? 1 : 2)) {
          try {
            await api.post(
              "/conversation/schedule/restamp",
              { characterIds: anchorId ? [anchorId, ...draftedIds.filter((id) => id !== anchorId)] : draftedIds },
              { signal: controller.signal },
            );
          } catch {
            restampFailed = true;
          }
          if (controller.signal.aborted) return { generated, failed, aborted: true };
        }
        if (restampFailed) toast.warning(localizeUi("ui.characters.schedulemanager.restampFailed"));
        else {
          toast[failed > 0 ? "error" : "success"](
            failed > 0
              ? localizeUi("ui.characters.schedulemanager.generationSummary", { generated, failed })
              : localizeUi("ui.characters.schedulemanager.schedulesGenerated"),
          );
        }
        return { generated, failed, aborted: false };
      } finally {
        if (attemptedIds.length > 0) {
          await refetchCharacters();
          void queryClient.invalidateQueries({ queryKey: personaCacheKeys.cardRows, exact: true });
          for (const id of anchorId && !ids.includes(anchorId) ? [...ids, anchorId] : ids)
            void queryClient.invalidateQueries({ queryKey: characterKeys.detail(id) });
          if (runChatId) {
            void queryClient.invalidateQueries({ queryKey: chatKeys.detail(runChatId) });
            void queryClient.invalidateQueries({ queryKey: conversationStatusKeys.detail(runChatId) });
          }
        }
        if (controller.signal.aborted) setStates({});
        abortRef.current = null;
        setRunning(false);
      }
    },
    [localizeUi, queryClient, refetchCharacters],
  );

  return { run, stop, reset, running, states };
}
