import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api-client";
import { returnToSceneOrigin } from "../lib/scene-generation";
import { useChatStore } from "../stores/chat.store";
import { useUIStore } from "../stores/ui.store";
import { chatKeys } from "./use-chats";
import { invalidateChatMessages, invalidateChatRecords } from "../lib/chat-keys";
import type {
  SceneCreateRequest,
  SceneAbandonResponse,
  SceneCreateResponse,
  SceneConcludeRequest,
  SceneConcludeResponse,
  SceneForkMode,
  SceneForkRequest,
  SceneForkResponse,
  ScenePlanRequest,
  ScenePlanResponse,
  SceneFullPlan,
} from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

/** Provides scene lifecycle mutations and the scene-to-roleplay fork action. */
export function useScene() {
  const qc = useQueryClient();
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const isForkingRef = useRef(false);
  const [isForking, setIsForking] = useState(false);

  /** Plan a scene from a user prompt (used by /scene slash command). */
  const planScene = useCallback(
    async (prompt: string, connectionId?: string | null): Promise<ScenePlanResponse | null> => {
      if (!activeChatId) return null;
      try {
        return await api.post<ScenePlanResponse>("/scene/plan", {
          chatId: activeChatId,
          prompt,
          connectionId: connectionId ?? null,
        } satisfies ScenePlanRequest);
      } catch (err) {
        const msg = err instanceof Error ? err.message : translate("chat.scene.planFailed");
        toast.error(msg);
        return null;
      }
    },
    [activeChatId],
  );

  /** Create a scene branching from the current conversation using a full plan. */
  const createScene = useCallback(
    async (opts: {
      plan: SceneFullPlan;
      initiatorCharId?: string | null;
      connectionId?: string | null;
      promptPresetId?: string | null;
    }): Promise<SceneCreateResponse | null> => {
      if (!activeChatId) return null;
      try {
        const res = await api.post<SceneCreateResponse>("/scene/create", {
          originChatId: activeChatId,
          initiatorCharId: opts.initiatorCharId ?? null,
          plan: opts.plan,
          connectionId: opts.connectionId ?? null,
          promptPresetId: opts.promptPresetId ?? null,
        } satisfies SceneCreateRequest);

        // The new scene appears in the sidebar, and the origin now points at it
        invalidateChatRecords(qc, [activeChatId]);

        setActiveChatId(res.chatId);

        toast.success(translate("chat.scene.started", { name: res.chatName }), { icon: "🎬" });
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : translate("chat.scene.createFailed");
        toast.error(msg);
        return null;
      }
    },
    [activeChatId, qc, setActiveChatId],
  );

  /** Conclude an active scene — generates summary, injects memory, returns to origin. */
  const concludeScene = useCallback(
    async (sceneChatId: string, connectionId?: string | null): Promise<void> => {
      try {
        toast(translate("chat.scene.summarizing"), { icon: "✍️" });

        const res = await api.post<SceneConcludeResponse>("/scene/conclude", {
          sceneChatId,
          connectionId: connectionId ?? null,
          debugMode: useUIStore.getState().debugMode,
        } satisfies SceneConcludeRequest);

        // Invalidate both chats; the origin gets the summary as a message
        invalidateChatRecords(qc, [sceneChatId, res.originChatId]);
        qc.invalidateQueries({ queryKey: chatKeys.messages(sceneChatId) });
        if (res.originChatId) invalidateChatMessages(qc, res.originChatId);

        // Navigate back to the origin conversation or package thread
        returnToSceneOrigin(res);

        toast.success(translate("chat.scene.concluded"), { icon: "📖" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : translate("chat.scene.concludeFailed");
        toast.error(msg);
      }
    },
    [qc],
  );

  /** Abandon a scene — clean up and delete without generating a summary. */
  const abandonScene = useCallback(
    async (sceneChatId: string): Promise<void> => {
      try {
        const res = await api.post<SceneAbandonResponse>("/scene/abandon", { sceneChatId });

        // Optimistically clear scene pointer from the cached origin chat
        // so the banner disappears immediately (invalidation refetches async).
        if (res.originChatId)
          qc.setQueryData(chatKeys.detail(res.originChatId), (old: any) => {
            if (!old) return old;
            const meta = typeof old.metadata === "string" ? JSON.parse(old.metadata) : { ...(old.metadata ?? {}) };
            delete meta.activeSceneChatId;
            delete meta.sceneBusyCharIds;
            return { ...old, metadata: meta };
          });

        qc.removeQueries({ queryKey: chatKeys.detail(sceneChatId) });
        invalidateChatRecords(qc, [res.originChatId]);

        returnToSceneOrigin(res);

        toast.success(translate("chat.scene.discarded"), { icon: "🗑️" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : translate("chat.scene.discardFailed");
        toast.error(msg);
      }
    },
    [qc],
  );

  /**
   * Fork a scene into a standalone roleplay chat.
   *
   * The ref guard prevents duplicate clone/convert requests from rapid clicks
   * while `isForking` lets the UI disable the relevant controls.
   */
  const forkScene = useCallback(
    async (
      sceneChatId: string,
      mode: SceneForkMode,
      opts?: { upToMessageId?: string },
    ): Promise<SceneForkResponse | null> => {
      if (isForkingRef.current) return null;
      isForkingRef.current = true;
      setIsForking(true);
      try {
        const res = await api.post<SceneForkResponse>("/scene/fork", {
          sceneChatId,
          mode,
          upToMessageId: opts?.upToMessageId,
          includePreSceneSummary: true,
          includeParticipationGuide: true,
        } satisfies SceneForkRequest);

        invalidateChatRecords(qc, [res.originChatId, res.chatId]);
        qc.invalidateQueries({ queryKey: chatKeys.messages(sceneChatId) });
        invalidateChatMessages(qc, res.chatId);

        if (mode === "convert") {
          qc.removeQueries({ queryKey: chatKeys.detail(sceneChatId) });
        }

        setActiveChatId(res.chatId);
        toast.success(mode === "convert" ? translate("chat.scene.converted") : translate("chat.scene.cloned"), {
          icon: "RP",
        });
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : translate("chat.scene.forkFailed");
        toast.error(msg);
        return null;
      } finally {
        isForkingRef.current = false;
        setIsForking(false);
      }
    },
    [qc, setActiveChatId],
  );

  return { planScene, createScene, concludeScene, abandonScene, forkScene, isForking };
}
