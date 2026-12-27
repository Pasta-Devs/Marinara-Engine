import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  gameCombatStyleInPlay,
  multiplayerErrorCodeSchema,
  multiplayerHostBodySchema,
  type Chat,
  type MultiplayerAction,
  type MultiplayerGuestState,
  type MultiplayerHostState,
  type MultiplayerHostAction,
  type MultiplayerPersona,
} from "@marinara-engine/shared";
import {
  multiplayerActionError,
  useMultiplayerGuest,
  useMultiplayerHost,
  useMultiplayerMutation,
  useMultiplayerParticipantAction,
  useMultiplayerStatus,
} from "../../hooks/use-multiplayer";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { chatKeys, useUpdateChatMetadata } from "../../hooks/use-chats";
import { useCardDetails } from "../../hooks/use-chat-cards";
import { CardDetailsError } from "../../components/characters/CardDetailsError";
import { useGameRuleset } from "../../hooks/use-game-ruleset";
import { parseCharacterDisplayData } from "../../lib/character-display";
import { readChatMetadata } from "../../lib/chat-wizard-defaults";
import { showAlertDialog, showConfirmDialog } from "../../lib/app-dialogs";
import { generateClientId } from "../../lib/utils";
import { HostGameTurn, type HostTurn } from "./host-game-turn";
import { MultiplayerGuestFrame } from "./MultiplayerGuestFrame";
import { MultiplayerGuestView } from "./MultiplayerGuestView";
import {
  MULTIPLAYER_GUEST_LABEL_KEYS,
  multiplayerGuestErrorLabelKey,
  type MultiplayerGuestLabels,
} from "./multiplayer-guest-labels";
import {
  MultiplayerHostingHelp,
  MultiplayerPasswordField,
  MultiplayerPersonaFields,
  MULTIPLAYER_BUTTON_CLASS,
  MULTIPLAYER_INPUT_CLASS,
} from "./MultiplayerFields";
import {
  MultiplayerAwayPlayers,
  MultiplayerGenerationFailed,
  MultiplayerHostControls,
  type MultiplayerGameStart,
} from "./MultiplayerHostControls";
import { MultiplayerBlankSheets } from "./MultiplayerBlankSheets";
import { MultiplayerParticipantControls } from "./MultiplayerParticipantControls";
import { useHostHasDetachedDrawers } from "../../components/ui/drawer-host";
import { Checkbox } from "../../components/ui/Checkbox";

const ChatSetupWizard = lazy(() =>
  import("../../components/chat/ChatSetupWizard").then((module) => ({ default: module.ChatSetupWizard })),
);
const ChatSettingsDrawer = lazy(() =>
  import("../chat-settings/ChatSettingsDrawer").then((module) => ({ default: module.ChatSettingsDrawer })),
);
const PreparedMultiplayerGameSetup = lazy(() =>
  import("./PreparedMultiplayerGameSetup").then((module) => ({ default: module.PreparedMultiplayerGameSetup })),
);

/** `renderGame` draws the host's own Game screen, which a shared room's fight is played on. */
export function MultiplayerChat({ chat, renderGame }: { chat: Chat; renderGame?: () => ReactNode }) {
  const metadata = readChatMetadata(chat);
  const room =
    metadata.multiplayer && typeof metadata.multiplayer === "object"
      ? (metadata.multiplayer as { role?: unknown; status?: unknown })
      : null;
  if (
    room?.role === "host" &&
    chat.mode === "game" &&
    room.status === "ended" &&
    metadata.gameId &&
    (metadata.gameSessionStatus === "active" || metadata.gameSessionStatus === "concluded") &&
    !metadata.multiplayerGamePending &&
    renderGame
  )
    return renderGame();
  return room?.role === "guest" ? (
    <JoinedMultiplayerChat chat={chat} />
  ) : (
    <HostedMultiplayerChat chat={chat} renderGame={renderGame} />
  );
}

function useGuestLabels(): MultiplayerGuestLabels {
  const { t } = useTranslation();
  return useMemo(
    () =>
      ({
        ...Object.fromEntries(MULTIPLAYER_GUEST_LABEL_KEYS.map((key) => [key, t(`multiplayer.guest.${key}`)])),
        errors: Object.fromEntries(
          multiplayerErrorCodeSchema.options.map((key) => [key, t(multiplayerGuestErrorLabelKey(key))]),
        ),
        modes: {
          conversation: t("multiplayer.guest.modes.conversation"),
          roleplay: t("multiplayer.guest.modes.roleplay"),
          game: t("multiplayer.guest.modes.game"),
        },
      }) as MultiplayerGuestLabels,
    [t],
  );
}

function JoinedMultiplayerChat({ chat }: { chat: Chat }) {
  const { t } = useTranslation();
  const labels = useGuestLabels();
  const status = useMultiplayerStatus();
  const enabled = status.data?.available === true && status.data.enabled;
  const guest = useMultiplayerGuest();
  const action = useMultiplayerParticipantAction(false);
  // Scoped to this chat: leaving an old joined chat must not end the session another chat owns.
  const disconnect = useMultiplayerMutation<unknown, void>(
    `/multiplayer/guest?chatId=${encodeURIComponent(chat.id)}`,
    "delete",
  );
  const mode = useUIStore((state) => state.theme);
  const accent = useUIStore((state) => state.appAccentColor);
  const [participantOpen, setParticipantOpen] = useState(false);
  const session = guest.data?.localChatId === chat.id ? guest.data : null;
  const state: MultiplayerGuestState = session
    ? guest.isError
      ? { ...session.state, phase: "reconnecting", error: "disconnected" }
      : { ...session.state, error: multiplayerActionError(action.error) ?? session.state.error }
    : {
        phase: guest.isLoading ? "reconnecting" : "ended",
        snapshot: null,
        error: guest.isLoading ? null : "unavailable",
      };
  const leave = async () => {
    // A misclick must not drop a player out of the room.
    if (
      enabled &&
      !(await showConfirmDialog({
        title: t("multiplayer.guest.leave"),
        message: t("multiplayer.guest.leaveConfirm"),
        confirmLabel: t("multiplayer.guest.leave"),
        tone: "destructive",
      }))
    )
      return;
    try {
      if (enabled) await disconnect.mutateAsync();
    } finally {
      useChatStore.getState().setActiveChatId(null);
    }
  };
  const onAction = async (value: MultiplayerAction) => {
    if (value.type === "leave") {
      await leave();
      return true;
    }
    try {
      await action.mutateAsync(value);
      return true;
    } catch {
      return false;
    }
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-[var(--border)] p-2">
        {state.snapshot && (
          <button
            type="button"
            className={MULTIPLAYER_BUTTON_CLASS}
            aria-expanded={participantOpen}
            onClick={() => setParticipantOpen((open) => !open)}
          >
            {t(participantOpen ? "multiplayer.closeControls" : "multiplayer.yourCharacters")}
          </button>
        )}
        {/* Keep a local exit if the guest frame cannot connect or its controls are covered. */}
        {(!enabled || !state.snapshot || state.phase !== "connected" || participantOpen) && (
          <button
            type="button"
            className={MULTIPLAYER_BUTTON_CLASS}
            onClick={() => void leave().catch(() => useChatStore.getState().setActiveChatId(null))}
          >
            {t("multiplayer.guest.leave")}
          </button>
        )}
      </div>
      {participantOpen && state.snapshot && (
        <div className="max-h-[50dvh] shrink-0 overflow-y-auto border-b border-[var(--border)]">
          <MultiplayerParticipantControls snapshot={state.snapshot} onAction={onAction} />
        </div>
      )}
      {"MarinaraAndroidNative" in window ? (
        <div className="space-y-3 p-4">
          <p>{t("multiplayer.nativeUnavailable")}</p>
          <button
            type="button"
            className={MULTIPLAYER_BUTTON_CLASS}
            onClick={() => void leave().catch(() => useChatStore.getState().setActiveChatId(null))}
          >
            {t("multiplayer.guest.leave")}
          </button>
        </div>
      ) : !enabled ? (
        <p role="status" className="p-4 text-sm">
          {t(
            status.isLoading
              ? "multiplayer.loading"
              : status.data?.available
                ? "multiplayer.settingDisabled"
                : "multiplayer.environmentDisabled",
          )}
        </p>
      ) : (
        <MultiplayerGuestFrame
          key={chat.id}
          state={state}
          labels={labels}
          title={t("multiplayer.title")}
          theme={{ mode, accent: /^#[0-9a-f]{6}$/iu.test(accent) ? accent : "#ec4b97" }}
          onAction={onAction}
          onProtocolError={() => {
            void disconnect.mutateAsync().catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}

function HostedMultiplayerChat({ chat, renderGame }: { chat: Chat; renderGame?: () => ReactNode }) {
  const { t } = useTranslation();
  const labels = useGuestLabels();
  const status = useMultiplayerStatus();
  const hostQuery = useMultiplayerHost(status.data?.enabled === true);
  const host = hostQuery.data?.chatId === chat.id ? hostQuery.data : null;
  const metadata = readChatMetadata(chat);
  const [setupComplete, setSetupComplete] = useState(metadata.multiplayerSetupComplete === true);
  const settingsOpen = useFloatingWindowStore((state) => state.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const settingsSectionsPoppedOut = useHostHasDetachedDrawers(CHAT_SETTINGS_WINDOW_ID);
  // A hosted chat shows Chat Settings, so the topbar offers its button.
  const hosting = Boolean(host);
  useEffect(() => {
    if (!hosting) return;
    return useFloatingWindowStore.getState().registerHost(CHAT_SETTINGS_WINDOW_ID);
  }, [hosting]);
  const [initialSection, setInitialSection] = useState<"multiplayer" | null>(null);
  // Players opens Chat Settings at its Multiplayer section; the next open, from the topbar, starts at the top.
  useEffect(() => {
    if (!settingsOpen) setInitialSection(null);
  }, [settingsOpen]);
  // Back from a surface opened in Chat Settings reopens it here too: this host renders the drawer, not ChatArea.
  const chatSettingsRequest = useUIStore((state) => state.chatSettingsRequest);
  useEffect(() => {
    if (!hosting || chatSettingsRequest?.chatId !== chat.id) return;
    const windows = useFloatingWindowStore.getState();
    if (!windows.open[CHAT_SETTINGS_WINDOW_ID]) {
      setInitialSection(chatSettingsRequest.section === "multiplayer" ? "multiplayer" : null);
      windows.openWindow(CHAT_SETTINGS_WINDOW_ID);
    }
    useUIStore.getState().consumeChatSettingsRequest();
  }, [chat.id, chatSettingsRequest, hosting]);
  const [participantOpen, setParticipantOpen] = useState(false);
  // Starting the room returns before the Game exists. The lobby, a guest's action and the
  // GM's reply all advance the room independently of the local chat query.
  const queryClient = useQueryClient();
  const round = host?.snapshot.round;
  const cachedRoom = chat.metadata.multiplayer;
  const savedRevision = cachedRoom?.role === "host" ? cachedRoom.revision : 0;
  const roomRevision = host?.snapshot.revision;
  const generating = host?.snapshot.generation === "running";
  useEffect(() => {
    if (chat.mode !== "game" || generating || !roomRevision || roomRevision <= savedRevision) return;
    // A layout save can cancel this read. Retry on the next host poll even when the room hasn't
    // advanced again, without interrupting a slower read that's still in flight.
    void queryClient.invalidateQueries({ queryKey: chatKeys.detail(chat.id), exact: true }, { cancelRefetch: false });
  }, [chat.id, chat.mode, generating, hostQuery.dataUpdatedAt, queryClient, roomRevision, savedRevision]);
  // An interrupted turn can already have saved narration without moving on to a new round.
  const interrupted = round?.phase === "interrupted";
  useEffect(() => {
    if (chat.mode === "game" && round?.id) void queryClient.invalidateQueries({ queryKey: chatKeys.messages(chat.id) });
  }, [chat.id, chat.mode, queryClient, round?.id, interrupted]);
  // An unmade game would open the solo setup wizard and could even drop the empty chat on exit.
  const gameOpenable =
    chat.mode === "game" &&
    !!host &&
    !!round &&
    !!metadata.gameId &&
    (metadata.gameSessionStatus === "active" || metadata.gameSessionStatus === "concluded") &&
    !!renderGame;
  // A narrated fight has no battle to play on the Game screen: the round goes on in the room as ever.
  const gameRuleset = useGameRuleset(metadata);
  const fightsNarrated =
    gameCombatStyleInPlay(metadata, gameRuleset.status === "ok" ? gameRuleset.definition : null) === "narrated";
  const fighting =
    gameOpenable &&
    ((host.snapshot.game?.state === "combat" && !fightsNarrated) ||
      (!!host.snapshot.fight && !host.snapshot.fight.over));
  // Outside a fight the host can open the Game screen too, for the party's sheets. A fight starting or ending goes back to the screen it belongs on.
  const [screen, setScreen] = useState<"auto" | "room" | "game">("auto");
  useEffect(() => {
    setScreen("auto");
  }, [fighting]);
  const gameShown = gameOpenable && (screen === "game" || (screen === "auto" && fighting));
  // Once opened, keep the game's pending roll, challenge deadline and board until
  // the session closes. In Room the hidden game has no turn sender.
  const gameMounted = fighting || (gameOpenable && screen !== "auto");
  const [gameStart, setGameStart] = useState<MultiplayerGameStart | undefined>(() =>
    chat.metadata.gameSetupConfig && chat.metadata.multiplayerGameSetup
      ? { type: "startGame", config: chat.metadata.gameSetupConfig, ...chat.metadata.multiplayerGameSetup }
      : undefined,
  );
  const [setupSaving, setSetupSaving] = useState(false);
  // A connection the host picks in Chat Settings before the start is the Game Master's from then on
  // (Start game went back to the one the setup was made with).
  const chatConnectionId = chat.connectionId ?? null;
  const seenConnectionId = useRef(chatConnectionId);
  useEffect(() => {
    if (seenConnectionId.current === chatConnectionId) return;
    seenConnectionId.current = chatConnectionId;
    if (!chatConnectionId) return;
    setGameStart((start) => (start ? { ...start, gmConnectionId: chatConnectionId } : start));
    const saved = chat.metadata.multiplayerGameSetup;
    if (saved && saved.gmConnectionId !== chatConnectionId)
      updateMetadataRef.current.mutate({
        id: chat.id,
        multiplayerGameSetup: { ...saved, gmConnectionId: chatConnectionId },
      });
  }, [chat.id, chat.metadata.multiplayerGameSetup, chatConnectionId]);
  const rosterAction = useMultiplayerMutation<unknown, MultiplayerHostAction>("/multiplayer/host/actions");
  const updateMetadata = useUpdateChatMetadata();
  const updateMetadataRef = useRef(updateMetadata);
  updateMetadataRef.current = updateMetadata;
  const action = useMultiplayerParticipantAction(true);
  const canAct =
    gameShown &&
    metadata.gameSessionStatus === "active" &&
    !fighting &&
    !hostQuery.isError &&
    !generating &&
    !action.isPending &&
    host.snapshot.status === "active" &&
    cachedRoom?.role === "host" &&
    cachedRoom.round?.id === round.id &&
    round.phase === "collecting" &&
    round.requiredParticipantIds.includes(host.snapshot.selfId) &&
    !round.ownSubmission;
  const pendingTurn = useRef(false);
  const attempt = useRef<{ signature: string; operationId: string } | null>(null);
  const submitTurn = async (turn?: HostTurn) => {
    if (!canAct || pendingTurn.current) return false;
    const sequence = host.snapshot.nextSequence;
    const roundId = round.id;
    // A reply may be lost after the host saved the action. Retry the same operation in that round.
    const version =
      typeof turn === "object" ? host.itemVersions?.find((item) => item.id === turn.stackId)?.version : undefined;
    const signature = JSON.stringify([roundId, sequence, turn, version]);
    if (attempt.current?.signature !== signature) attempt.current = { signature, operationId: generateClientId() };
    const submission = { operationId: attempt.current.operationId, sequence, roundId };
    pendingTurn.current = true;
    try {
      if (typeof turn === "object") {
        if (!version) return false;
        await action.mutateAsync({
          ...submission,
          type: "game-item",
          version,
          command: { op: "use", more: turn.more, lasts: turn.lasts },
        });
      } else {
        await action.mutateAsync(
          turn === undefined
            ? { ...submission, type: "pass", submissionRevision: 0 }
            : { ...submission, type: "submit-action", text: turn, submissionRevision: 0 },
        );
      }
      attempt.current = null;
      return true;
    } catch {
      return false;
    } finally {
      pendingTurn.current = false;
    }
  };
  const stop = useMultiplayerMutation<unknown, { type: "stop" }>("/multiplayer/host/actions");
  const finishSetup = async (setup?: MultiplayerGameStart) => {
    if (setupSaving) return;
    setSetupSaving(true);
    try {
      if (setup && host) {
        const current = (await hostQuery.refetch()).data;
        if (
          !current ||
          current.chatId !== chat.id ||
          current.snapshot.status !== "lobby" ||
          current.snapshot.generation === "running"
        )
          throw new Error("Shared game setup is no longer editable");
        const selected = new Map<string, "character" | "gm">(
          setup.config.partyCharacterIds.map((id) => [id, "character"]),
        );
        if (setup.config.gmMode === "character" && setup.config.gmCharacterId)
          selected.set(setup.config.gmCharacterId, "gm");
        for (const character of current.snapshot.characters) {
          if (selected.get(character.id) !== character.role)
            await rosterAction.mutateAsync({ type: "remove-character", characterId: character.id });
        }
        for (const [characterId, role] of selected) {
          if (!current.snapshot.characters.some((character) => character.id === characterId && character.role === role))
            await rosterAction.mutateAsync({ type: "add-character", characterId, role });
        }
      }
      await updateMetadata.mutateAsync({
        id: chat.id,
        multiplayerSetupComplete: true,
        ...(setup
          ? {
              // A world's snapshot is kept with the room's setup until the game starts, so a host
              // who reloads first still starts it as made; creating the game writes the setup without it.
              gameSetupConfig: setup.config,
              multiplayerGameSetup: {
                preferences: setup.preferences,
                gmConnectionId: setup.gmConnectionId,
                gameName: setup.gameName,
              },
            }
          : {}),
      });
      if (setup) setGameStart(setup);
      setSetupComplete(true);
    } catch {
      void showAlertDialog({ title: t("multiplayer.host.review"), message: t("multiplayer.actionFailed") });
    } finally {
      setSetupSaving(false);
    }
  };
  const openSettings = (section: "multiplayer" | null, opener?: HTMLElement) => {
    setInitialSection(section);
    useFloatingWindowStore.getState().openWindow(CHAT_SETTINGS_WINDOW_ID, opener);
  };
  const closeSettings = (options?: { force?: boolean }) => {
    useFloatingWindowStore.getState().dismissWindow(CHAT_SETTINGS_WINDOW_ID, options);
  };
  const openPlayers = () => openSettings("multiplayer");
  if (status.isLoading || hostQuery.isLoading || (!host && hostQuery.isFetching && cachedRoom?.status === "lobby"))
    return (
      <p role="status" className="p-4 text-sm">
        {t("multiplayer.loading")}
      </p>
    );
  if (!status.data?.available || !status.data.enabled)
    return (
      <div className="space-y-3 p-4">
        <p className="text-sm">
          {t(status.data?.available ? "multiplayer.settingDisabled" : "multiplayer.environmentDisabled")}
        </p>
        <button
          type="button"
          className={MULTIPLAYER_BUTTON_CLASS}
          onClick={() => useChatStore.getState().setActiveChatId(null)}
        >
          {t("multiplayer.back")}
        </button>
      </div>
    );
  if (!host && metadata.multiplayer)
    return (
      <div className="space-y-3 p-4">
        <p>{t("multiplayer.host.stopped")}</p>
        <button
          type="button"
          className={MULTIPLAYER_BUTTON_CLASS}
          onClick={() => useChatStore.getState().setActiveChatId(null)}
        >
          {t("multiplayer.back")}
        </button>
      </div>
    );
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {!setupComplete ? (
        <Suspense
          fallback={
            <p role="status" className="p-4">
              {t("multiplayer.loading")}
            </p>
          }
        >
          {chat.mode === "game" ? (
            <PreparedMultiplayerGameSetup
              chat={chat}
              players={host?.snapshot.players ?? []}
              busy={setupSaving}
              onPrepared={(setup) => {
                void finishSetup({ type: "startGame", ...setup });
              }}
              onCancel={() => useChatStore.getState().setActiveChatId(null)}
            />
          ) : (
            <ChatSetupWizard
              chat={chat}
              onFinish={() => {
                void finishSetup();
              }}
            />
          )}
        </Suspense>
      ) : !host ? (
        <MultiplayerHostReview
          chat={chat}
          tlsAvailable={status.data.tlsAvailable}
          onEditSetup={() => setSetupComplete(false)}
          onHosted={() => {
            if (chat.mode !== "game") openPlayers();
          }}
        />
      ) : (
        <>
          <div
            data-multiplayer-room-header
            data-chat-window-top-obstacle
            className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-[var(--border)] px-3 py-1"
          >
            {gameShown && !fighting && (
              <>
                <div role="status" className="mr-auto min-w-0 text-xs">
                  <p className="font-medium">
                    {t("multiplayer.guest.roundStatus", {
                      round: round.number,
                      ready: round.submittedParticipantIds.length,
                      total: round.requiredParticipantIds.length,
                    })}
                  </p>
                  <p className="text-[var(--muted-foreground)]">
                    {hostQuery.isError
                      ? labels.reconnecting
                      : host.snapshot.status === "paused"
                        ? labels.paused
                        : generating
                          ? labels.resolving
                          : round.ownSubmission
                            ? round.ownSubmission.pass
                              ? labels.passSubmitted
                              : labels.actionSubmitted
                            : null}
                  </p>
                </div>
                {!round.ownSubmission && (
                  <button
                    type="button"
                    className={MULTIPLAYER_BUTTON_CLASS}
                    disabled={!canAct}
                    onClick={() => void submitTurn()}
                  >
                    {labels.pass}
                  </button>
                )}
              </>
            )}
            {fighting && (
              <p className="mr-auto min-w-0 truncate text-xs text-[var(--muted-foreground)]">
                {t("multiplayer.host.fightOnScreen")}
              </p>
            )}
            {gameOpenable && (
              <button
                type="button"
                className={MULTIPLAYER_BUTTON_CLASS}
                aria-pressed={!gameShown}
                onClick={() => setScreen(gameShown ? "room" : "game")}
              >
                {t(
                  gameShown
                    ? "multiplayer.host.showRoom"
                    : fighting
                      ? "multiplayer.host.showFight"
                      : "multiplayer.host.showGame",
                )}
              </button>
            )}
            <button
              type="button"
              className={MULTIPLAYER_BUTTON_CLASS}
              aria-expanded={participantOpen}
              onClick={() => setParticipantOpen((open) => !open)}
            >
              {t(participantOpen ? "multiplayer.closeControls" : "multiplayer.yourCharacters")}
            </button>
            {/* Chat Settings opens from the topbar. */}
          </div>
          {participantOpen && (
            <div className="max-h-[50dvh] shrink-0 overflow-y-auto border-b border-[var(--border)]">
              <MultiplayerParticipantControls
                host
                snapshot={host.snapshot}
                onAction={async (value) => {
                  try {
                    await action.mutateAsync(value);
                    return true;
                  } catch {
                    return false;
                  }
                }}
              />
            </div>
          )}
          {gameShown && action.isError && (
            <p role="alert" className="px-3 py-2 text-xs text-[var(--destructive)]">
              {labels.errors[multiplayerActionError(action.error) ?? "unavailable"]}
            </p>
          )}
          <MultiplayerGenerationFailed host={host} />
          <MultiplayerAwayPlayers host={host} />
          {gameOpenable && !fighting && (
            <MultiplayerBlankSheets metadata={metadata} onOpen={gameShown ? undefined : () => setScreen("game")} />
          )}
          {/* Kept mounted while the room is shown, so going back finds the board as it was (drawn again at the deploy, it came back without its board). */}
          {gameMounted && (
            <div className={`relative min-h-0 flex-1 flex-col ${gameShown ? "flex" : "hidden"}`}>
              <HostGameTurn value={canAct ? submitTurn : null}>{renderGame!()}</HostGameTurn>
            </div>
          )}
          {gameShown ? null : host.snapshot.status === "lobby" && chat.mode === "game" ? (
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <h1 className="mb-3 text-base font-semibold">{chat.name}</h1>
              <p className="mb-4 text-sm">{t("multiplayer.host.reviewParty")}</p>
              <MultiplayerHostControls host={host} gameStart={gameStart} />
              <button type="button" className={MULTIPLAYER_BUTTON_CLASS} onClick={() => setSetupComplete(false)}>
                {t("multiplayer.editSetup")}
              </button>
            </div>
          ) : (
            <MultiplayerGuestView
              state={{
                phase: hostQuery.isError ? "reconnecting" : "connected",
                snapshot: host.snapshot,
                error: hostQuery.isError ? "disconnected" : multiplayerActionError(action.error),
              }}
              labels={{ ...labels, leave: t("multiplayer.host.stop") }}
              onOpenPlayers={openPlayers}
              onAction={async (value: MultiplayerAction) => {
                if (value.type === "leave") {
                  if (
                    !(await showConfirmDialog({
                      title: t("multiplayer.host.stop"),
                      message: t("multiplayer.host.stopConfirm"),
                      tone: "destructive",
                    }))
                  )
                    return false;
                  try {
                    await stop.mutateAsync({ type: "stop" });
                    return true;
                  } catch {
                    return false;
                  }
                }
                try {
                  await action.mutateAsync(value);
                  return true;
                } catch {
                  return false;
                }
              }}
            />
          )}
          {(settingsOpen || settingsSectionsPoppedOut) && (
            <Suspense fallback={null}>
              <ChatSettingsDrawer
                chat={chat}
                open={settingsOpen}
                onClose={closeSettings}
                initialSection={initialSection}
                multiplayerGameStart={gameStart}
              />
            </Suspense>
          )}
        </>
      )}
      {updateMetadata.isError && (
        <p role="alert" className="p-3 text-xs text-[var(--destructive)]">
          {t("multiplayer.actionFailed")}
        </p>
      )}
    </div>
  );
}

function MultiplayerHostReview({
  chat,
  tlsAvailable,
  onEditSetup,
  onHosted,
}: {
  chat: Chat;
  tlsAvailable: boolean;
  onEditSetup: () => void;
  onHosted: () => void;
}) {
  const { t } = useTranslation();
  const status = useMultiplayerStatus();
  const setup = chat.mode === "game" ? chat.metadata.gameSetupConfig : null;
  const gmId = setup?.gmMode === "character" ? setup.gmCharacterId : null;
  const selectedIds = [...chat.characterIds, ...(setup?.partyCharacterIds ?? []), ...(gmId ? [gmId] : [])].filter(
    (id) => typeof id === "string" && id.length > 0,
  );
  const { data: characters, isLoading, failed } = useCardDetails(selectedIds);
  const retryable = failed.filter((card) => !card.missing);
  const cardsReady = !isLoading && retryable.length === 0;
  const [publicOrigin, setPublicOrigin] = useState("");
  const validOrigin = multiplayerHostBodySchema.shape.publicOrigin.safeParse(publicOrigin).success;
  const invalidOrigin = !!publicOrigin && !validOrigin;
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [persona, setPersona] = useState<MultiplayerPersona>({ name: "", description: "" });
  const [consent, setConsent] = useState(false);
  const host = useMultiplayerMutation<
    MultiplayerHostState,
    {
      chatId: string;
      publicOrigin: string;
      password: string;
      displayName: string;
      persona: MultiplayerPersona;
      consent: boolean;
    }
  >("/multiplayer/host");
  const hostError = multiplayerActionError(host.error);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-base font-semibold">{t("multiplayer.host.review")}</h1>
        <p className="break-words text-sm">
          {chat.name} · {t(`multiplayer.guest.modes.${chat.mode}`)}
        </p>
        <p className="text-xs leading-relaxed">{t("multiplayer.host.disclosure")}</p>
        <div className="space-y-2">
          <h2 className="text-sm font-semibold">{t("multiplayer.host.selectedCharacters")}</h2>
          {retryable.length > 0 && (
            <CardDetailsError onRetry={() => retryable.forEach((card) => void card.refetch())} />
          )}
          {failed.map(({ id, missing }) =>
            missing ? (
              <p key={id} className="text-xs text-[var(--muted-foreground)]">
                {t("multiplayer.host.characterUnavailable")} ·{" "}
                {t(id === gmId ? "multiplayer.guest.gm" : "multiplayer.guest.ai")}
              </p>
            ) : null,
          )}
          {characters.map((character) => {
            const data = parseCharacterDisplayData(character);
            return (
              <details key={character.id} className="border-b border-[var(--border)] py-2">
                <summary className="cursor-pointer break-words text-xs font-medium">
                  {data.name} · {t(character.id === gmId ? "multiplayer.guest.gm" : "multiplayer.guest.ai")}
                </summary>
                <p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-xs">
                  {data.description}
                </p>
              </details>
            );
          })}
          {cardsReady && failed.length === 0 && characters.length === 0 && (
            <p className="text-xs text-[var(--muted-foreground)]">
              {t(chat.mode === "game" ? "multiplayer.host.standaloneGm" : "multiplayer.host.noCharacters")}
            </p>
          )}
        </div>
        <p className="text-xs leading-relaxed">{t("multiplayer.warning")}</p>
        <MultiplayerHostingHelp tlsAvailable={tlsAvailable} />
        <label className="block space-y-1 text-xs font-medium">
          <span>{t("multiplayer.host.origin")}</span>
          <input
            type="url"
            value={publicOrigin}
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={invalidOrigin}
            aria-describedby="multiplayer-origin-help"
            maxLength={256}
            placeholder={t("multiplayer.host.originPlaceholder")}
            onChange={(event) => setPublicOrigin(event.target.value)}
            className={MULTIPLAYER_INPUT_CLASS}
          />
        </label>
        <p
          id="multiplayer-origin-help"
          className={`break-words text-xs leading-relaxed ${invalidOrigin ? "text-[var(--destructive)]" : "text-[var(--muted-foreground)]"}`}
        >
          {t(invalidOrigin ? "multiplayer.host.invalidOrigin" : "multiplayer.host.originHelp")}
        </p>
        <MultiplayerPasswordField value={password} onChange={setPassword} creating />
        <label className="block space-y-1 text-xs font-medium">
          <span>{t("multiplayer.displayName")}</span>
          <input
            maxLength={80}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={MULTIPLAYER_INPUT_CLASS}
          />
        </label>
        <MultiplayerPersonaFields value={persona} onChange={setPersona} game={chat.mode === "game"} />
        <label className="flex items-start gap-2 text-xs leading-relaxed">
          <Checkbox className="mt-0.5" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          {t("multiplayer.host.consent")}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={MULTIPLAYER_BUTTON_CLASS} onClick={onEditSetup}>
            {t("multiplayer.editSetup")}
          </button>
          <button
            type="button"
            className={MULTIPLAYER_BUTTON_CLASS}
            disabled={
              !tlsAvailable ||
              !cardsReady ||
              !consent ||
              !multiplayerHostBodySchema.shape.password.safeParse(password).success ||
              !displayName.trim() ||
              !persona.name.trim() ||
              !validOrigin ||
              host.isPending
            }
            onClick={() =>
              host.mutate(
                { chatId: chat.id, publicOrigin, password, displayName, persona, consent },
                {
                  onSuccess: () => {
                    setPassword("");
                    onHosted();
                  },
                },
              )
            }
          >
            {t("multiplayer.host.start")}
          </button>
        </div>
        {host.isError && (
          <p role="alert" className="text-xs text-[var(--destructive)]">
            {t(
              hostError === "busy" && (status.data?.joined || status.data?.hosting)
                ? "multiplayer.leaveCurrentFirst"
                : hostError === "identity-conflict"
                  ? multiplayerGuestErrorLabelKey(hostError)
                  : "multiplayer.host.failed",
            )}
          </p>
        )}
      </div>
    </div>
  );
}
