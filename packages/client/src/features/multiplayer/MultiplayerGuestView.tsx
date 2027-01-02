import { useEffect, useId, useRef, useState } from "react";
import { BookOpen, Bot, Check, Circle, Dices, LogOut, MapPin, Send, UserRound, Users, X } from "lucide-react";
import { MULTIPLAYER_LIMITS, type MultiplayerAction, type MultiplayerGuestState } from "@marinara-engine/shared";
import { ChatModeIcon } from "../../components/chat/ChatModeIcon";
import { getChatInputShellClass } from "../../components/chat/chat-input-styles";
import { cn, generateClientId } from "../../lib/utils";
import type { MultiplayerGuestLabels } from "./multiplayer-guest-labels";
import { MultiplayerGuestCharacter } from "./MultiplayerGuestCharacter";
import { MultiplayerGuestMap } from "./MultiplayerGuestMap";
import { MultiplayerGuestQte } from "./MultiplayerGuestQte";
import { MultiplayerGuestChallenges } from "./MultiplayerGuestChallenges";
import { MultiplayerRoomSurface, MultiplayerScenePanel, useRoomBackground } from "./MultiplayerScene";
import { MultiplayerGuestFight } from "./MultiplayerGuestFight";

interface MultiplayerGuestViewProps {
  state: MultiplayerGuestState;
  /** True means accepted by the host; failures must leave the draft intact. */
  onAction: (action: MultiplayerAction) => Promise<boolean>;
  labels: MultiplayerGuestLabels;
  onOpenPlayers?: () => void;
}

const BUTTON_CLASS =
  "mari-chrome-control flex !min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium !text-[var(--foreground)] hover:bg-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50";

function formatLabel(template: string, values: Record<string, string | number>) {
  return template.replace(/\{\{(\w+)\}\}/gu, (match, key: string) => String(values[key] ?? match));
}

/** Peer content is rendered only as React text; no rich renderer or local capabilities. */
export function MultiplayerGuestView({ state, onAction, labels, onOpenPlayers }: MultiplayerGuestViewProps) {
  const [draft, setDraft] = useState("");
  const [diceOpen, setDiceOpen] = useState(false);
  const [characterOpen, setCharacterOpen] = useState(false);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [usedItemRoundId, setUsedItemRoundId] = useState<string | null>(null);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const sendAttemptRef = useRef<{ signature: string; operationId: string; sequence: number } | null>(null);
  const transcriptRef = useRef<HTMLElement>(null);
  const followingLatestRef = useRef(true);
  const [actionFailed, setActionFailed] = useState(false);
  const composerId = useId();
  const playersId = useId();
  const snapshot = state.snapshot;
  const round = snapshot?.round;
  const game = snapshot?.game;
  const isGame = snapshot?.mode === "game";
  const fighting = isGame && !!snapshot.fight;
  const adventure = game?.adventure;
  const choices = isGame ? game?.choices : snapshot?.suggestions;
  const connected = state.phase === "connected" && snapshot?.status !== "ended";
  const background = useRoomBackground(snapshot, connected);
  const canAct = connected && snapshot?.status === "active";
  const ownSubmission = round?.ownSubmission;
  const offer = round?.offer;
  const receiving = offer?.recipient === snapshot?.selfId;
  const other = snapshot?.players.find((p) => p.id === (receiving ? offer?.sender : offer?.recipient));
  // The host can acknowledge a use before its updated snapshot reaches the guest.
  const itemUsed = ownSubmission?.itemUsed || round?.id === usedItemRoundId;
  const editing = !itemUsed && round?.id === editingRoundId;
  const canSubmitRound =
    canAct &&
    !itemUsed &&
    !fighting &&
    round?.phase === "collecting" &&
    round.requiredParticipantIds.includes(snapshot.selfId) &&
    (!ownSubmission || editing);
  const canSend = isGame ? canSubmitRound : canAct && snapshot?.generation !== "running";
  const ownPlayer = snapshot?.players.find((player) => player.id === snapshot.selfId);
  const hasCharacter =
    isGame && !!(adventure?.character || adventure?.progression || game?.bag.some((item) => item.control));
  const showingCharacter = characterOpen && hasCharacter && !playersOpen && !fighting;
  const canManage =
    canSubmitRound &&
    !ownSubmission &&
    !round.submittedParticipantIds.includes(snapshot.selfId) &&
    snapshot.generation === "idle" &&
    game?.state !== "combat" &&
    !!ownPlayer?.connected &&
    !ownPlayer.joinsNextRound;
  const eventLabels = {
    "host-pass": labels.eventHostPass,
    kick: labels.eventKick,
    pause: labels.eventPause,
    resume: labels.eventResume,
    "wordless-turn": labels.eventWordlessTurn,
  };
  const brokenTurnLabels = {
    cut: labels.brokenTurnCut,
    refusal: labels.brokenTurnRefusal,
    wordless: labels.brokenTurnWordless,
  };
  const waitingPlayers = snapshot?.players.filter(
    (player) => round?.requiredParticipantIds.includes(player.id) && !round.submittedParticipantIds.includes(player.id),
  );
  const phaseText =
    state.phase === "awaiting-approval"
      ? labels.awaitingApproval
      : state.phase === "reconnecting"
        ? labels.reconnecting
        : state.phase === "ended" || snapshot?.status === "ended"
          ? labels.ended
          : snapshot?.status === "lobby"
            ? labels.lobby
            : snapshot?.status === "paused"
              ? labels.paused
              : labels.connected;

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript && followingLatestRef.current) transcript.scrollTop = transcript.scrollHeight;
  }, [playersOpen, showingCharacter, snapshot?.revision]);
  useEffect(() => {
    if (state.error === "stale-action") sendAttemptRef.current = null;
  }, [state.error]);

  const dispatch = async (action: MultiplayerAction) => {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    setPending(true);
    setActionFailed(false);
    try {
      const accepted = await onAction(action);
      if (!accepted) setActionFailed(true);
      return accepted;
    } catch {
      setActionFailed(true);
      return false;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const submitText = async (submittedDraft: string) => {
    if (!canSend || pendingRef.current || !submittedDraft.trim()) return false;
    const payload =
      isGame && round
        ? {
            type: "submit-action" as const,
            roundId: round.id,
            submissionRevision: ownSubmission ? ownSubmission.revision + 1 : 0,
            text: submittedDraft,
          }
        : { type: "message" as const, text: submittedDraft };
    const signature = JSON.stringify(payload);
    // An acknowledgement can be lost after commit. Retrying the same draft
    // must retain its operation ID so the host can return the original result.
    const attempt =
      sendAttemptRef.current?.signature === signature
        ? sendAttemptRef.current
        : { signature, operationId: generateClientId(), sequence: snapshot?.nextSequence ?? 0 };
    sendAttemptRef.current = attempt;
    const accepted = await dispatch({ ...payload, operationId: attempt.operationId, sequence: attempt.sequence });
    if (accepted) {
      sendAttemptRef.current = null;
      setDraft((current) => (current === submittedDraft ? "" : current));
      setEditingRoundId(null);
    }
    return accepted;
  };

  // A suggestion can only extend an editable draft. Never turn peer text into a slash command.
  const canAppend = (text: string) =>
    canSend &&
    !pending &&
    !text.trimStart().startsWith("/") &&
    !draft.trimStart().startsWith("/") &&
    draft.length + text.length + (draft ? 1 : 0) <= MULTIPLAYER_LIMITS.text;
  const draftButton = (text: string, label: string, key: number) => (
    <button
      key={key}
      type="button"
      className={cn(BUTTON_CLASS, "!shrink max-w-full whitespace-normal text-left [overflow-wrap:anywhere]")}
      aria-label={formatLabel(labels.gameAddChoice, { choice: text })}
      disabled={!canAppend(text)}
      onClick={() => setDraft((current) => (current ? `${current}\n${text}` : text))}
    >
      {label}
    </button>
  );

  const answerOffer = (accept: boolean) => {
    if (snapshot && round && offer)
      void dispatch({
        type: "gear-response",
        roundId: round.id,
        offerId: offer.id,
        accept,
        operationId: generateClientId(),
        sequence: snapshot.nextSequence,
      });
  };

  const leave = async () => {
    // Leaving must remain possible while a send is pending or transport is down.
    try {
      if (!(await onAction({ type: "leave", operationId: generateClientId(), sequence: snapshot?.nextSequence ?? 0 })))
        setActionFailed(true);
    } catch {
      setActionFailed(true);
    }
  };

  return (
    <MultiplayerRoomSurface mode={snapshot?.mode} background={background.data}>
      {/* An obstacle for the host's Chat Settings bubble, which otherwise sat on Stop hosting. */}
      <header
        data-chat-window-top-obstacle
        className="sticky top-0 z-10 flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--marinara-editor-bg)] px-3 py-2"
      >
        {snapshot && <ChatModeIcon mode={snapshot.mode} size={18} className="shrink-0 text-[var(--primary)]" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{snapshot?.name ?? labels.title}</h1>
          <p className="truncate text-xs text-[var(--muted-foreground)]">
            {snapshot ? labels.modes[snapshot.mode] : phaseText}
          </p>
        </div>
        {hasCharacter && !fighting && (
          <button
            type="button"
            className={BUTTON_CLASS}
            aria-expanded={showingCharacter}
            aria-label={labels.character}
            onClick={() => {
              setPlayersOpen(false);
              setCharacterOpen(!showingCharacter);
            }}
          >
            {showingCharacter ? <X size={16} /> : <UserRound size={16} />}
            <span className="hidden sm:inline">{labels.character}</span>
          </button>
        )}
        {snapshot && (
          <button
            type="button"
            className={BUTTON_CLASS}
            aria-expanded={playersOpen}
            aria-controls={onOpenPlayers ? undefined : playersId}
            aria-label={playersOpen ? labels.closePlayers : labels.players}
            onClick={() => (onOpenPlayers ? onOpenPlayers() : setPlayersOpen((open) => !open))}
          >
            {playersOpen ? <X size={16} /> : <Users size={16} />}
            <span>{snapshot.players.length}</span>
          </button>
        )}
        <button type="button" onClick={() => void leave()} className={BUTTON_CLASS}>
          <LogOut size={16} />
          {labels.leave}
        </button>
      </header>

      <div role="status" aria-live="polite" className="shrink-0 border-b border-[var(--border)] px-3 py-2 text-xs">
        <p>{phaseText}</p>
        {snapshot?.generation === "running" && <p className="mt-1">{labels.generating}</p>}
        {state.error && <p className="mt-1 text-[var(--destructive)]">{labels.errors[state.error]}</p>}
        {ownPlayer?.personaChangeRejected && state.error !== "identity-conflict" && (
          <p className="mt-1 text-[var(--destructive)]">{labels.errors["identity-conflict"]}</p>
        )}
        {!state.error && snapshot?.generation === "failed" && (
          <p className="mt-1 text-[var(--destructive)]">{labels.errors["generation-failed"]}</p>
        )}
        {actionFailed && !state.error && <p className="mt-1 text-[var(--destructive)]">{labels.actionFailed}</p>}
        {/* Your own checks in the latest reply, rolled for you. */}
        {isGame &&
          game?.ownRolls.map((roll, index) => (
            <p key={index} className="mt-1 font-medium" data-own-roll>
              {formatLabel(labels.ownRoll, {
                skill: roll.skill,
                total: String(roll.total),
                dc: String(roll.dc),
                outcome: roll.success ? labels.ownRollSuccess : labels.ownRollFailure,
              })}
            </p>
          ))}
      </div>

      {snapshot && (
        <MultiplayerScenePanel
          background={background}
          key={snapshot.roomId}
          hidden={playersOpen || showingCharacter || !!fighting}
          snapshot={snapshot}
          labels={labels}
          disabled={!connected || pending}
          dispatch={dispatch}
        />
      )}

      {isGame && offer && other && !playersOpen && !fighting && (
        <section className="shrink-0 space-y-1 border-b border-[var(--border)] px-3 py-2 text-sm [overflow-wrap:anywhere]">
          <p role="status">
            {formatLabel(receiving ? labels.gearReceive : labels.gearSent, {
              name: other.personaName || other.displayName,
              item: offer.item,
              count: offer.count,
            })}
          </p>
          {receiving && <p className="text-xs text-[var(--muted-foreground)]">{labels.gearWarning}</p>}
          <div className="flex flex-wrap gap-2">
            {receiving && (
              <button
                type="button"
                className={BUTTON_CLASS}
                disabled={!canManage || pending}
                onClick={() => answerOffer(true)}
              >
                {labels.gearAccept}
              </button>
            )}
            <button
              type="button"
              className={BUTTON_CLASS}
              disabled={!canManage || pending}
              onClick={() => answerOffer(false)}
            >
              {receiving ? labels.gearDecline : labels.gearCancel}
            </button>
          </div>
        </section>
      )}
      <MultiplayerGuestCharacter
        visible={showingCharacter}
        snapshot={snapshot}
        labels={labels}
        canManage={canManage}
        pending={pending}
        dispatch={dispatch}
        inspect={(item) => {
          const text = formatLabel(labels.bagInspectMove, { item });
          if (!canAppend(text)) return;
          return () => {
            setDraft((current) => (current ? current + "\n" + text : text));
            setCharacterOpen(false);
          };
        }}
        onItemUsed={(roundId) => {
          setUsedItemRoundId(roundId);
          setCharacterOpen(false);
        }}
      />

      {isGame && game && !playersOpen && !showingCharacter && (
        <details className="shrink-0 border-b border-[var(--border)] bg-[var(--card)] px-3 text-xs">
          <summary className="cursor-pointer truncate py-3 font-semibold focus-visible:outline-[var(--ring)]">
            <BookOpen size={15} className="mr-2 inline" aria-hidden="true" />
            {labels.gameStatus}
            {game.location && (
              <span className="ml-3 font-normal">
                <MapPin size={14} className="mr-1 inline" aria-hidden="true" />
                {game.location}
              </span>
            )}
            {game.time && <span className="ml-2 font-normal text-[var(--muted-foreground)]">{game.time}</span>}
          </summary>
          <div className="max-h-[36dvh] space-y-3 overflow-y-auto overscroll-contain pb-3 [overflow-wrap:anywhere]">
            <p className="font-medium">
              {
                {
                  exploration: labels.gameExploration,
                  dialogue: labels.gameDialogue,
                  combat: labels.gameCombat,
                  travel_rest: labels.gameTravelRest,
                }[game.state]
              }
            </p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              {(
                [
                  [labels.gameLocation, game.location],
                  [labels.gameWeather, game.weather],
                  [labels.gameTime, game.time],
                  [labels.gameDate, adventure?.date],
                  [labels.gameTemperature, adventure?.temperature],
                ] as const
              ).map(
                ([label, value], index) =>
                  value && (
                    <div key={index} className="contents">
                      <dt className="text-[var(--muted-foreground)]">{label}</dt>
                      <dd className="break-words">{value}</dd>
                    </div>
                  ),
              )}
            </dl>
            {adventure?.sheet && (
              <section className="space-y-2" aria-label={labels.gameAbilities}>
                <h2 className="font-semibold">
                  {ownPlayer?.personaName} · {adventure.sheet.className || labels.gameAbilities}
                  {adventure.sheet.level && <> · {formatLabel(labels.gameLevel, { level: adventure.sheet.level })}</>}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {adventure.sheet.abilities.map((skill, i) =>
                    draftButton(formatLabel(labels.gameUse, { item: skill }), skill, i),
                  )}
                </div>
              </section>
            )}
            {game.rolls.length > 0 && (
              <section aria-label={labels.gameRolls}>
                <h2 className="mb-1 font-semibold">{labels.gameRolls}</h2>
                <ul className="space-y-1">
                  {game.rolls.map((roll, index) => (
                    <li key={index} className="break-words">
                      {roll.label}: {roll.total}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {game.trackers.length > 0 && (
              <section aria-label={labels.gameTrackers} className="space-y-2">
                <h2 className="font-semibold">{labels.gameTrackers}</h2>
                {game.trackers.map((tracker, index) => (
                  <div key={`${tracker.ownerId}-${index}`} className="break-words">
                    <h3 className="font-medium">{tracker.name}</h3>
                    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[var(--muted-foreground)]">
                      {tracker.values.map((value, valueIndex) => (
                        <li key={valueIndex}>
                          {value.label}: {value.value}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
            {game.bag.length > 0 && (
              <section aria-label={labels.bag} data-own-bag>
                <h2 className="mb-1 font-semibold">{labels.bag}</h2>
                <div className="flex flex-wrap gap-2">
                  {game.bag.map((item, index) =>
                    draftButton(
                      formatLabel(labels.gameUse, { item: item.name }),
                      [item.name, item.quantity > 1 && `×${item.quantity}`, item.equipped && labels.bagEquipped]
                        .filter(Boolean)
                        .join(" "),
                      index,
                    ),
                  )}
                </div>
              </section>
            )}
            {!!adventure?.quests.length && (
              <section aria-label={labels.gameQuests}>
                <h2 className="mb-1 font-semibold">{labels.gameQuests}</h2>
                <ul className="space-y-2">
                  {adventure.quests.map((quest, i) => (
                    <li key={i}>
                      <p className="font-medium">
                        {quest.name}
                        {quest.completed && <> · {labels.gameCompleted}</>}
                      </p>
                      <ul className="mt-1 space-y-1 text-[var(--muted-foreground)]">
                        {quest.objectives.map((objective, j) => (
                          <li key={j} className="flex gap-2">
                            {objective.completed ? (
                              <Check size={14} className="shrink-0" aria-label={labels.gameCompleted} />
                            ) : (
                              <Circle size={12} className="shrink-0" aria-hidden="true" />
                            )}
                            {objective.text}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {adventure?.map ? (
              <MultiplayerGuestMap
                map={adventure.map}
                labels={labels}
                disabled={!canSend || pending}
                draft={draft}
                onTravel={(text) => setDraft((current) => (current ? current + "\n" + text : text))}
              />
            ) : (
              !!adventure?.places.length && (
                <section aria-label={labels.gamePlaces}>
                  <h2 className="mb-1 font-semibold">{labels.gamePlaces}</h2>
                  <div className="flex flex-wrap gap-2">
                    {adventure.places.map((place, i) =>
                      draftButton(formatLabel(labels.gameTravel, { place }), place, i),
                    )}
                  </div>
                </section>
              )
            )}
          </div>
        </details>
      )}

      {isGame && snapshot?.fight && !playersOpen && (
        <MultiplayerGuestFight
          fight={snapshot.fight}
          labels={labels}
          disabled={!canAct || pending}
          onCommand={(command) =>
            dispatch({
              type: "fight-command",
              operationId: generateClientId(),
              sequence: snapshot.nextSequence,
              fight: {
                anchor: snapshot.fight!.anchor,
                id: snapshot.fight!.id,
                instanceId: snapshot.fight!.instanceId,
                revision: snapshot.fight!.revision,
              },
              command,
            })
          }
        />
      )}

      {playersOpen && snapshot && (
        <section id={playersId} aria-label={labels.players} className="min-h-0 flex-1 overflow-y-auto p-3">
          <h2 className="mb-3 text-sm font-semibold">{labels.players}</h2>
          <ul className="divide-y divide-[var(--border)]">
            {snapshot.players.map((player) => (
              <li key={player.id} className="flex min-w-0 items-start gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--secondary)] text-sm font-semibold">
                  {player.displayName.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1 break-words">
                  <p className="text-sm font-medium">
                    {player.displayName}
                    {player.isHost && (
                      <span className="ml-2 text-xs text-[var(--muted-foreground)]">{labels.host}</span>
                    )}
                    {player.id === snapshot.selfId && <span className="ml-2 text-xs">{labels.you}</span>}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {player.personaName ? formatLabel(labels.playing, { name: player.personaName }) : labels.noPersona}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                    {player.connected ? labels.connected : labels.offline}
                    {isGame && (
                      <>
                        <span aria-hidden="true">·</span>
                        {player.joinsNextRound ? labels.nextRound : player.ready ? labels.ready : labels.waiting}
                        {player.ready && <Check size={12} aria-hidden="true" />}
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <h2 className="mb-2 mt-5 text-sm font-semibold">{labels.aiManagedByHost}</h2>
          <ul className="space-y-2">
            {snapshot.characters.map((character) => (
              <li key={character.id} className="flex items-start gap-2 break-words text-sm">
                <Bot size={16} className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">{character.name}</span>
                <span className="shrink-0 text-xs text-[var(--muted-foreground)]">
                  {character.role === "gm" ? labels.gm : labels.ai}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-[var(--muted-foreground)]">{labels.textOnly}</p>
        </section>
      )}
      <section
        hidden={playersOpen || showingCharacter}
        ref={transcriptRef}
        aria-label={labels.modes[snapshot?.mode ?? "conversation"]}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4"
        onScroll={(event) => {
          const transcript = event.currentTarget;
          followingLatestRef.current = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 80;
        }}
      >
        {!snapshot?.messages.length && (
          <p className="mx-auto max-w-prose py-8 text-center text-sm text-[var(--muted-foreground)]">
            {snapshot ? labels.emptyMessages : phaseText}
          </p>
        )}
        <ol className={cn("space-y-4", isGame && "mx-auto max-w-prose")}>
          {snapshot?.messages.map((message) => {
            const isSelf = message.actorId === snapshot.selfId;
            // The server sets the host flag, so a look-alike persona name cannot borrow it.
            const fromHost =
              message.kind === "user" &&
              snapshot.players.some((player) => player.isHost && player.id === message.actorId);
            const bubble = snapshot.mode === "conversation" && message.kind !== "event";
            return (
              <li key={message.id} className={cn("flex min-w-0", isSelf && bubble && "justify-end")}>
                <article
                  className={cn(
                    "mari-message-body min-w-0 max-w-prose",
                    bubble
                      ? "max-w-[90%] rounded-2xl border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 sm:max-w-[80%]"
                      : "w-full py-1",
                    message.kind === "event" && "text-[var(--muted-foreground)]",
                  )}
                >
                  <p className="mari-message-meta mb-1 break-words text-xs font-semibold">
                    {message.actorName}
                    {fromHost && <span className="ml-2 font-normal text-[var(--muted-foreground)]">{labels.host}</span>}
                    {isSelf && <span className="ml-2 font-normal">{labels.you}</span>}
                  </p>
                  <p className="mari-message-content whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {message.kind === "event" && message.event ? (
                      <>
                        {eventLabels[message.event.type]}
                        {message.event.targetName && <> · {message.event.targetName}</>}
                      </>
                    ) : isGame && (message.kind === "narrator" || message.kind === "assistant") ? (
                      message.text.replace(
                        /^\[([^\]\n]+)\][ \t]*\[(?:main|side|extra|action)\][ \t]*(?:(?:\[[^\]\n]+\][ \t]*)?:[ \t]*)?/gimu,
                        (_, name: string) => (/^narrator$/iu.test(name) ? "" : `${name}: `),
                      )
                    ) : (
                      message.text
                    )}
                  </p>
                  {message.brokenTurn && (
                    <p className="mt-2 text-xs text-[var(--muted-foreground)]">
                      {brokenTurnLabels[message.brokenTurn]}
                    </p>
                  )}
                  {!!message.reactions?.length && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {message.reactions.map((reaction, index) => (
                        <span
                          key={index}
                          aria-label={formatLabel(labels.reactionBy, {
                            emoji: reaction.emoji,
                            names: reaction.by.join(", "),
                          })}
                          title={formatLabel(labels.reactionBy, {
                            emoji: reaction.emoji,
                            names: reaction.by.join(", "),
                          })}
                          className="inline-flex max-w-full items-center gap-1 break-words rounded-full border border-[var(--border)] px-2 py-1 text-xs"
                        >
                          <span className="min-w-0 break-words">{reaction.emoji}</span>
                          <span>{reaction.by.length}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
        {isGame &&
          round &&
          adventure &&
          !fighting &&
          !ownSubmission &&
          round.phase === "collecting" &&
          round.requiredParticipantIds.includes(snapshot.selfId) && (
            <div className="mx-auto mt-3 max-w-prose space-y-3">
              {adventure.qte && (
                <MultiplayerGuestQte
                  key={"qte-" + round.id}
                  qte={adventure.qte}
                  labels={labels}
                  disabled={!canSend || pending || !!draft.trim()}
                  onResult={submitText}
                />
              )}
              <MultiplayerGuestChallenges
                key={round.id}
                roundId={round.id}
                labels={labels}
                disabled={!canSend || pending || !!draft.trim()}
                onResult={submitText}
              />
            </div>
          )}
        {!!choices?.length && !fighting && (
          <section aria-label={labels.gameChoices} className="mx-auto mt-5 max-w-prose">
            <h2 className="mb-2 text-xs font-medium text-[var(--muted-foreground)]">{labels.gameChoices}</h2>
            <div className="flex flex-wrap gap-2">
              {choices.map((choice, index) => draftButton(choice, choice, index))}
            </div>
          </section>
        )}
      </section>

      {snapshot && !showingCharacter && (
        <div className="shrink-0 border-t border-[var(--border)] p-2 pb-[calc(0.5rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] sm:p-3">
          {isGame && round && (
            <div role="status" aria-live="polite" className="mb-2 space-y-1 text-xs">
              <p className="font-semibold">
                {formatLabel(labels.roundStatus, {
                  round: round.number,
                  ready: round.submittedParticipantIds.length,
                  total: round.requiredParticipantIds.length,
                })}
              </p>
              <p className="max-h-16 overflow-y-auto break-words text-[var(--muted-foreground)]">
                {fighting
                  ? labels.gameFighting
                  : round.phase === "resolving"
                    ? labels.resolving
                    : round.phase === "interrupted"
                      ? labels.interrupted
                      : ownPlayer?.joinsNextRound
                        ? labels.nextRound
                        : waitingPlayers?.length
                          ? formatLabel(labels.waitingFor, {
                              names: waitingPlayers.map((player) => player.displayName).join(", "),
                            })
                          : labels.ready}
              </p>
              {!fighting && round.phase === "collecting" && (
                <ul aria-label={labels.gameParty} className="flex gap-2 overflow-x-auto py-1">
                  {snapshot.players.map((player) => (
                    <li
                      key={player.id}
                      className="flex max-w-48 shrink-0 items-center gap-1.5 rounded-md bg-[var(--secondary)] px-2 py-1.5"
                    >
                      {player.ready && <Check size={14} className="shrink-0" aria-hidden="true" />}
                      <span className="truncate font-medium">{player.personaName || player.displayName}</span>
                      <span className="text-[var(--muted-foreground)]">
                        {player.joinsNextRound
                          ? labels.nextRound
                          : player.ready
                            ? labels.ready
                            : !player.connected
                              ? labels.offline
                              : labels.waiting}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {ownSubmission && !editing && (
                <div className="flex items-center gap-2">
                  <Check size={14} />
                  <span className="min-w-0 flex-1 truncate">
                    {ownSubmission.pass ? (
                      labels.passSubmitted
                    ) : (
                      <>
                        {labels.actionSubmitted} · {ownSubmission.text}
                      </>
                    )}
                  </span>
                  {!itemUsed && (
                    <button
                      type="button"
                      className={BUTTON_CLASS}
                      disabled={!canAct || !!fighting || round.phase !== "collecting" || pending}
                      onClick={() => {
                        setDraft(ownSubmission.pass ? "" : ownSubmission.text);
                        setEditingRoundId(round.id);
                      }}
                    >
                      {labels.editAction}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {diceOpen && (
            <section className="mb-2 space-y-2" aria-label={labels.dice}>
              <p className="text-xs text-[var(--muted-foreground)]">
                {draft.trim() ? labels.diceDraft : labels.diceHelp}
              </p>
              <div className="flex gap-2 overflow-x-auto">
                {["d4", "d6", "d8", "d10", "d12", "d20", "d100"].map((die) => (
                  <button
                    type="button"
                    key={die}
                    className={BUTTON_CLASS}
                    disabled={!!draft.trim() || !canSend || pending}
                    onClick={() => {
                      setDraft(`/roll 1${die}`);
                      setDiceOpen(false);
                    }}
                  >
                    {die}
                  </button>
                ))}
              </div>
            </section>
          )}
          <div className={getChatInputShellClass({ layout: snapshot.mode, hasContent: Boolean(draft) })}>
            <label htmlFor={composerId} className="sr-only">
              {isGame ? labels.actionPlaceholder : labels.messagePlaceholder}
            </label>
            <textarea
              id={composerId}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              disabled={state.phase === "ended" || snapshot.status === "ended"}
              placeholder={isGame ? labels.actionPlaceholder : labels.messagePlaceholder}
              maxLength={MULTIPLAYER_LIMITS.text}
              rows={2}
              // eslint-disable-next-line marinara/focus-visible-ring -- the composer shell (getChatInputShellClass) rings on focus-within
              className="min-h-12 min-w-0 flex-1 resize-none bg-transparent py-1 text-base leading-relaxed outline-none placeholder:text-[var(--muted-foreground)] disabled:opacity-50 sm:text-sm"
            />
            <button
              type="button"
              onClick={() => void submitText(draft)}
              disabled={!canSend || pending || !draft.trim()}
              className={BUTTON_CLASS}
            >
              <Send size={16} />
              <span className={isGame ? "max-w-24" : "sr-only sm:not-sr-only"}>
                {pending ? labels.sending : isGame ? (editing ? labels.saveAction : labels.submitAction) : labels.send}
              </span>
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {isGame && round ? (
              <button
                type="button"
                className={BUTTON_CLASS}
                disabled={!canSubmitRound || pending}
                onClick={() =>
                  void dispatch({
                    type: "pass",
                    operationId: generateClientId(),
                    sequence: snapshot.nextSequence,
                    roundId: round.id,
                    submissionRevision: ownSubmission ? ownSubmission.revision + 1 : 0,
                  }).then((accepted) => {
                    if (accepted) setEditingRoundId(null);
                  })
                }
              >
                {labels.pass}
              </button>
            ) : !isGame ? (
              <button
                type="button"
                className={BUTTON_CLASS}
                disabled={!canAct || pending || snapshot.generation === "running"}
                onClick={() =>
                  void dispatch({
                    type: "request-response",
                    operationId: generateClientId(),
                    sequence: snapshot.nextSequence,
                  })
                }
              >
                <Bot size={14} />
                {labels.requestResponse}
              </button>
            ) : null}
            <button
              type="button"
              className={BUTTON_CLASS}
              aria-expanded={diceOpen}
              onClick={() => setDiceOpen(!diceOpen)}
            >
              <Dices size={16} aria-hidden="true" />
              {labels.dice}
            </button>
            <details className="min-w-0 flex-1 text-xs text-[var(--muted-foreground)] open:basis-full">
              <summary className="cursor-pointer py-2">{labels.commands}</summary>
              <p className="leading-relaxed">{labels.commandsHelp}</p>
              <p className="mt-1 leading-relaxed">{labels.textOnly}</p>
            </details>
          </div>
        </div>
      )}
    </MultiplayerRoomSurface>
  );
}
