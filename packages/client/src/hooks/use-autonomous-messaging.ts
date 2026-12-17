// Hook: Autonomous Messaging
// Polls the server to check if any character should send an
// unprompted message based on user inactivity and character schedules.
// Also handles busy delays and triggers generation.

import { useEffect, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { recordUserMessageActivity } from "../lib/user-presence-activity";
import { shouldSuppressAutonomousMessages, toAutonomousPresenceStatus } from "../lib/user-status";
import { useChatStore } from "../stores/chat.store";
import { useUIStore, type UserStatus } from "../stores/ui.store";
import { useGenerate } from "./use-generate";
import { chatKeys } from "./use-chats";

interface AutonomousCheckResult {
  shouldTrigger: boolean;
  characterIds: string[];
  reason: string;
  inactivityMs: number;
  generationStartedAt?: number;
  autonomousIntent?: string;
  autonomousIntentKey?: string;
  chainExchangeReplies?: boolean;
}

interface BusyDelayResult {
  delayMs: number;
  status: string;
  activity: string;
}

/**
 * Polls the autonomous messaging endpoint and triggers generation
 * when a character wants to send a message unprompted (only while `enabled`).
 * With `exchangesEnabled`, other characters may answer what was just said: after
 * a check-in, and after the answers to the user's own message (#10936).
 *
 * Returns helpers to record user & assistant activity.
 */
export function useAutonomousMessaging(
  chatId: string | null,
  enabled: boolean,
  exchangesEnabled: boolean,
  onAutonomousMessage?: (characterId: string) => void,
) {
  const { generate } = useGenerate();
  const qc = useQueryClient();
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyGenerationStartedAtRef = useRef<number | undefined>(undefined);
  const generatingRef = useRef(false);
  const onAutonomousMessageRef = useRef(onAutonomousMessage);
  onAutonomousMessageRef.current = onAutonomousMessage;
  // Bumped by every user message: a pending exchange reply from before it doesn't go out.
  const userTurnRef = useRef(0);
  const afterUserTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startAfterUserTurnRef = useRef<((lastSpeakerCharId: string) => void) | null>(null);

  // Record that the user sent a message
  const recordUserActivity = useCallback(async () => {
    if (!chatId) return;
    userTurnRef.current += 1;
    if (afterUserTimerRef.current) {
      clearTimeout(afterUserTimerRef.current);
      afterUserTimerRef.current = null;
    }
    await recordUserMessageActivity(chatId, {
      preserveGenerationInProgress: useChatStore.getState().abortControllers.has(chatId),
    });
  }, [chatId]);

  // Record that an assistant message was received
  const recordAssistantActivity = useCallback(
    async (characterId?: string) => {
      if (!chatId) return;
      try {
        await api.post("/conversation/activity/assistant", { chatId, characterId });
      } catch {
        // non-critical
      }
    },
    [chatId],
  );

  const recordClientPresence = useCallback(
    async (userStatus: UserStatus) => {
      if (!chatId) return;
      try {
        await api.post("/conversation/activity/presence", {
          chatId,
          userStatus: toAutonomousPresenceStatus(userStatus),
        });
      } catch {
        // non-critical
      }
    },
    [chatId],
  );

  // After the characters answered the user's message, another may answer them (#10936).
  const startExchangeAfterUserTurn = useCallback((lastSpeakerCharId: string) => {
    startAfterUserTurnRef.current?.(lastSpeakerCharId);
  }, []);

  // Polling logic (check-ins) and exchange reply chains
  useEffect(() => {
    if (!chatId || (!enabled && !exchangesEnabled)) return;
    // Set by cleanup: a check still in flight when the chat or the switches change must not start a generation.
    let cancelled = false;
    const releaseClaim = (startedAt?: number) => {
      if (typeof startedAt !== "number") return;
      void api.post("/conversation/autonomous/clear-in-progress", { chatId, startedAt }).catch(() => {});
    };

    const poll = async () => {
      if (cancelled) return;
      // Skip API calls while tab is hidden to prevent a burst of requests on return.
      // Server-side inactivity tracking is unaffected; the next visible poll picks up correctly.
      if (document.hidden) {
        schedulePoll();
        return;
      }

      // Don't poll if already generating or streaming this chat
      if (generatingRef.current || useChatStore.getState().abortControllers.has(chatId)) {
        schedulePoll();
        return;
      }

      const userStatus = useUIStore.getState().userStatus;

      // Don't trigger autonomous messages when user is DND
      if (shouldSuppressAutonomousMessages(userStatus)) {
        await recordClientPresence(userStatus);
        schedulePoll();
        return;
      }

      try {
        const result = await api.post<AutonomousCheckResult>("/conversation/autonomous/check", {
          chatId,
          userStatus: toAutonomousPresenceStatus(userStatus),
        });
        if (cancelled) {
          releaseClaim(result.generationStartedAt);
          return;
        }

        // No per-tick character-list invalidation here (#4704): it refetched
        // the full character list every 30s but never served its stated
        // purpose — the sidebar status dots read ["characters","summaries"],
        // which this key doesn't match. Dot freshness actually comes from
        // chat-metadata status snapshots/overrides plus the summaries query's
        // staleTime and focus refetches (ConversationPresenceCard's signature
        // invalidation targets the same mismatched list() key, so it doesn't
        // refresh the dots either); generation completions invalidate the
        // character list independently.

        if (result.shouldTrigger && result.characterIds.length > 0) {
          const characterId = result.characterIds[0]!;

          const isExchange =
            result.autonomousIntentKey === "exchange_opener" || result.autonomousIntentKey === "exchange_reply";
          // Exchange participants are already filtered for availability by the server.
          const delayMs = isExchange
            ? 0
            : (await api.post<BusyDelayResult>("/conversation/busy-delay", { chatId, characterId })).delayMs;
          if (cancelled) {
            releaseClaim(result.generationStartedAt);
            return;
          }

          if (delayMs > 0) {
            busyGenerationStartedAtRef.current = result.generationStartedAt;
            // Wait for the busy delay, then generate
            busyTimerRef.current = setTimeout(() => {
              const generationStartedAt = busyGenerationStartedAtRef.current;
              busyTimerRef.current = null;
              busyGenerationStartedAtRef.current = undefined;
              const currentUserStatus = useUIStore.getState().userStatus;
              if (shouldSuppressAutonomousMessages(currentUserStatus)) {
                void recordClientPresence(currentUserStatus);
                if (typeof generationStartedAt === "number") {
                  void api
                    .post("/conversation/autonomous/clear-in-progress", { chatId, startedAt: generationStartedAt })
                    .catch(() => {});
                }
                schedulePoll();
                return;
              }
              // Re-check guards after delay — user may have started a manual generation
              if (generatingRef.current || useChatStore.getState().abortControllers.has(chatId)) {
                if (typeof generationStartedAt === "number") {
                  void api
                    .post("/conversation/autonomous/clear-in-progress", { chatId, startedAt: generationStartedAt })
                    .catch(() => {});
                }
                schedulePoll();
                return;
              }
              triggerAutonomousGeneration(
                characterId,
                result.autonomousIntentKey,
                true,
                generationStartedAt,
                result.chainExchangeReplies,
              );
            }, delayMs);
            return; // Don't schedule next poll until generation completes
          }

          await triggerAutonomousGeneration(
            characterId,
            result.autonomousIntentKey,
            isExchange,
            result.generationStartedAt,
            result.chainExchangeReplies,
          );
          return; // Generation will schedule next poll when done
        }
      } catch {
        // non-critical — keep polling
      }

      schedulePoll();
    };

    const triggerAutonomousGeneration = async (
      characterId: string,
      autonomousIntentKey?: string,
      skipPresenceDelay = false,
      generationStartedAt?: number,
      chainExchangeReplies?: boolean,
    ) => {
      const currentUserStatus = useUIStore.getState().userStatus;
      const suppressed = shouldSuppressAutonomousMessages(currentUserStatus);
      if (suppressed) {
        await recordClientPresence(currentUserStatus);
      }
      if (suppressed || generatingRef.current || useChatStore.getState().abortControllers.has(chatId)) {
        if (typeof generationStartedAt === "number") {
          await api
            .post("/conversation/autonomous/clear-in-progress", { chatId, startedAt: generationStartedAt })
            .catch(() => {});
        }
        schedulePoll();
        return;
      }

      generatingRef.current = true;
      let produced: boolean | undefined = false;
      let shouldSchedulePoll = true;
      const afterUser = autonomousIntentKey === "exchange_after_user";
      // A message you send while this reply generates ends the chain, even if the reply still finishes.
      const userTurn = userTurnRef.current;
      // Stop ends the chain, even when the stopped reply was already partly saved.
      let generationController: AbortController | undefined;
      const unsubscribe = useChatStore.subscribe((state) => {
        generationController ??= state.abortControllers.get(chatId);
      });
      try {
        produced = await generate({
          chatId,
          connectionId: null,
          forCharacterId: characterId,
          autonomous: true,
          autonomousIntentKey,
          skipPresenceDelay,
        });
        if (produced) {
          // Re-sort sidebar so this chat floats to the top
          qc.invalidateQueries({ queryKey: chatKeys.list() });
          // The open chat's metadata carries the unseen exchange count, which AppShell clears once it shows up.
          qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
          // Fire notification callback; a reply in the chain after your own message is part of the chat you're in.
          if (!afterUser) onAutonomousMessageRef.current?.(characterId);
        }
      } catch {
        // generation failed — non-critical
      } finally {
        unsubscribe();
        // Successful generations are recorded by the server when it saves the
        // assistant message. On failure/empty response, clear the in-progress
        // autonomous flag so polling does not get stuck until timeout.
        if (!produced) {
          await recordAssistantActivity(undefined);
        }
        generatingRef.current = false;
      }

      // In group chats: check if another character wants to reply to what was just said
      const stopped = generationController?.signal.aborted === true;
      if (
        produced &&
        !stopped &&
        userTurnRef.current === userTurn &&
        exchangesEnabled &&
        chainExchangeReplies !== false
      ) {
        try {
          const exchange = await api.post<AutonomousCheckResult>("/conversation/autonomous/exchange", {
            chatId,
            lastSpeakerCharId: characterId,
            afterUserMessage: afterUser,
          });
          if (cancelled) {
            releaseClaim(exchange.generationStartedAt);
            return;
          }
          if (exchange.shouldTrigger && exchange.characterIds.length > 0) {
            // Short delay to feel natural, then trigger the exchange
            shouldSchedulePoll = false;
            busyGenerationStartedAtRef.current = exchange.generationStartedAt;
            busyTimerRef.current = setTimeout(
              () => {
                busyTimerRef.current = null;
                busyGenerationStartedAtRef.current = undefined;
                if (
                  userTurnRef.current === userTurn &&
                  !shouldSuppressAutonomousMessages(useUIStore.getState().userStatus) &&
                  !generatingRef.current &&
                  !useChatStore.getState().abortControllers.has(chatId)
                ) {
                  triggerAutonomousGeneration(
                    exchange.characterIds[0]!,
                    exchange.autonomousIntentKey,
                    true,
                    exchange.generationStartedAt,
                    exchange.chainExchangeReplies,
                  );
                } else {
                  if (typeof exchange.generationStartedAt === "number") {
                    void api
                      .post("/conversation/autonomous/clear-in-progress", {
                        chatId,
                        startedAt: exchange.generationStartedAt,
                      })
                      .catch(() => {});
                  }
                  schedulePoll();
                }
              },
              2000 + Math.random() * 3000,
            );
          }
        } catch {
          // non-critical
        }
      }

      if (shouldSchedulePoll) {
        schedulePoll();
      }
    };

    const schedulePoll = () => {
      // A finished generation from an earlier effect must not replace the newer effect's timer.
      if (cancelled || !enabled) return;
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      pollTimerRef.current = setTimeout(poll, 30_000); // Poll every 30 seconds
    };

    // The chain after the user's message: a short pause after the last answer, then maybe a reply to it (#10936).
    startAfterUserTurnRef.current = exchangesEnabled
      ? (lastSpeakerCharId) => {
          if (afterUserTimerRef.current) clearTimeout(afterUserTimerRef.current);
          const userTurn = userTurnRef.current;
          afterUserTimerRef.current = setTimeout(
            async () => {
              afterUserTimerRef.current = null;
              if (
                cancelled ||
                userTurnRef.current !== userTurn ||
                generatingRef.current ||
                useChatStore.getState().abortControllers.has(chatId) ||
                shouldSuppressAutonomousMessages(useUIStore.getState().userStatus)
              ) {
                return;
              }
              try {
                const exchange = await api.post<AutonomousCheckResult>("/conversation/autonomous/exchange", {
                  chatId,
                  lastSpeakerCharId,
                  afterUserMessage: true,
                });
                if (cancelled || userTurnRef.current !== userTurn) {
                  releaseClaim(exchange.generationStartedAt);
                  return;
                }
                if (exchange.shouldTrigger && exchange.characterIds.length > 0) {
                  await triggerAutonomousGeneration(
                    exchange.characterIds[0]!,
                    exchange.autonomousIntentKey,
                    true,
                    exchange.generationStartedAt,
                    exchange.chainExchangeReplies,
                  );
                }
              } catch {
                // non-critical
              }
            },
            2000 + Math.random() * 3000,
          );
        }
      : null;

    // Start polling after a short initial delay
    if (enabled) pollTimerRef.current = setTimeout(poll, 10_000);

    return () => {
      cancelled = true;
      startAfterUserTurnRef.current = null;
      if (afterUserTimerRef.current) {
        clearTimeout(afterUserTimerRef.current);
        afterUserTimerRef.current = null;
      }
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (busyTimerRef.current) {
        clearTimeout(busyTimerRef.current);
        if (typeof busyGenerationStartedAtRef.current === "number") {
          void api
            .post("/conversation/autonomous/clear-in-progress", {
              chatId,
              startedAt: busyGenerationStartedAtRef.current,
            })
            .catch(() => {});
        }
        busyTimerRef.current = null;
        busyGenerationStartedAtRef.current = undefined;
      }
    };
  }, [chatId, enabled, exchangesEnabled, generate, recordAssistantActivity, recordClientPresence, qc]);

  return {
    recordUserActivity,
    recordAssistantActivity,
    startExchangeAfterUserTurn,
  };
}
