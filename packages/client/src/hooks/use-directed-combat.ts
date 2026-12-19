import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { generateClientId } from "../lib/utils";
import type {
  Combatant,
  CombatItemEffect,
  CombatMechanic,
  TacticalBattlefieldBrief,
  DirectedCommand,
  DirectedCombatView,
  RulesetLiveStates,
} from "@marinara-engine/shared";
import { ApiError, api } from "../lib/api-client";
import { rulesetRefusalText } from "../lib/ruleset-combat-log";
import { chatKeys } from "./use-chats";
import { useGameStateStore } from "../stores/game-state.store";
import { useUIStore } from "../stores/ui.store";

/** How long the screen holds between two turns nobody human is playing, so the log reads turn by
 *  turn instead of the whole fight arriving in one frame. */
const RULESET_TURN_PAUSE_MS = 900;
/** How often a step the screen has waited on for a while is looked in on. */
const RULESET_CATCH_UP_MS = 8000;
/** How often a shared room's fight is looked in on for the other players' moves. */
const ROOM_FIGHT_CATCH_UP_MS = 2000;

/** The code of a ruleset refusal: the rules saying no to a command, which changed nothing on the
 *  server. Anything else is the command failing, not being refused. */
function rulesetRefusalCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 400) return undefined;
  const payload = error.payload as { error?: unknown; code?: unknown } | undefined;
  const code = typeof payload?.code === "string" ? payload.code : undefined;
  return code?.startsWith("ruleset_combat_") ? code : undefined;
}

export function isRulesetRefusal(error: unknown): boolean {
  return rulesetRefusalCode(error) !== undefined;
}

/** The server already wrote the party's sheets inside the step it accepted, so this is the store
 *  catching up with what is on disk, never a second write: the in-game sheet is right the moment the
 *  blow lands, with no refetch behind it. */
function takeRulesetLive(chatId: string, rulesetLive: RulesetLiveStates | undefined) {
  if (!rulesetLive) return;
  const store = useGameStateStore.getState();
  const current = store.current;
  if (current?.chatId === chatId) store.setGameState({ ...current, rulesetLive });
}

export function useDirectedCombat(input: {
  chatId: string;
  anchor: string;
  style: "classic" | "tactical" | "ruleset";
  party: Combatant[];
  enemies: Combatant[];
  environment?: string;
  formation?: string;
  battlefield?: TacticalBattlefieldBrief;
  /** Whether a fight the ruleset resolves is fought on a board. Sent on the way in and never read
   *  back: what is on screen follows the grid the server sends, not what was asked for. */
  positioned?: boolean;
  mechanics?: CombatMechanic[];
  inventory?: Array<{ name: string; quantity: number }>;
  itemEffects?: CombatItemEffect[];
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const initial = useRef(input);
  initial.current = input;
  const key = ["directed-combat", input.chatId, input.anchor];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { chatId } = initial.current;
      const result = await api.post<{ session: DirectedCombatView; rulesetLive?: RulesetLiveStates }>(
        "/game/combat/director/start",
        initial.current,
      );
      takeRulesetLive(chatId, result.rulesetLive);
      return result.session;
    },
    staleTime: 0,
    retry: false,
  });
  /** The fight as the server has it now, taken when it is further on than the one on screen. True
   *  when it was (a player's reaction prompt that only showed after a
   *  reload, the fight sitting on "is taking their turn" meanwhile). */
  const catchUp = useCallback(async () => {
    const params = new URLSearchParams({ chatId: input.chatId, anchor: input.anchor });
    const latest = await api
      .get<{ session: DirectedCombatView }>(`/game/combat/director/state?${params}`)
      .catch(() => null);
    const session = latest?.session;
    const current = qc.getQueryData<DirectedCombatView>(key);
    if (
      !session ||
      !current ||
      session.id !== current.id ||
      session.instanceId !== current.instanceId ||
      session.revision < current.revision ||
      // Reconnecting hands a character back at the existing turn and revision.
      (session.revision === current.revision &&
        JSON.stringify(session.roomControls?.yours) === JSON.stringify(current.roomControls?.yours) &&
        session.ruleset?.controller === current.ruleset?.controller)
    )
      return false;
    qc.setQueryData<DirectedCombatView>(key, session);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc, input.chatId, input.anchor]);
  /** The revision a ruleset refusal was answered at, until the fight moves past it. */
  const refusedRevision = useRef<number | null>(null);
  /** How many commands were sent: a failed one clears its error only while no newer one is out, as
   *  clearing it then takes the screen off the newer one in flight, and the next `continue` and the
   *  queued switches would go out at a stale revision. */
  const sentCommands = useRef(0);
  const mutate = useMutation({
    onMutate: () => ++sentCommands.current,
    mutationFn: async (command: DirectedCommand) => {
      const current = qc.getQueryData<DirectedCombatView>(key);
      if (!current) throw new Error("Battle has not loaded.");
      const result = await api.post<{
        session: DirectedCombatView;
        rulesetLive?: RulesetLiveStates;
        stale?: boolean;
      }>("/game/combat/director/command", {
        chatId: input.chatId,
        anchor: input.anchor,
        id: current.id,
        instanceId: current.instanceId,
        revision: current.revision,
        requestId: generateClientId(),
        command,
        debugMode: useUIStore.getState().debugMode,
      });
      return result;
    },
    onSuccess: ({ session, rulesetLive, stale }) => {
      void qc.invalidateQueries({ queryKey: chatKeys.detail(input.chatId) });
      takeRulesetLive(input.chatId, rulesetLive);
      // The fight had moved on without this screen (a restart, another tab): what was sent did
      // nothing, so it is said, and the fight is shown as the server has it, older or not.
      if (stale) {
        toast.info(t("game.combat.staleCommand"));
        qc.setQueryData<DirectedCombatView>(key, session);
        return;
      }
      qc.setQueryData<DirectedCombatView>(key, (current) =>
        !current ||
        current.id !== session.id ||
        current.instanceId !== session.instanceId ||
        session.revision >= current.revision
          ? session
          : current,
      );
    },
    onError: (error, _command, sent) => {
      const clear = () => {
        if (sent === sentCommands.current) mutate.reset();
      };
      // A refusal is the rules saying no, not a broken battle: it changed nothing on the server, so
      // it is said once and the fight stays exactly where it was.
      const code = rulesetRefusalCode(error);
      if (!code) {
        // The answer was lost, not the step: the fight is read as the server has it, and one that
        // moved on is picked up from there instead of waiting for a reload.
        // One that did not is driven again after a pause all the same: an error left standing stops
        // every turn the screen plays by itself, and the fight would stand on "is taking their turn"
        // until a reload (a boss's turn).
        void catchUp().then((moved) => {
          if (moved) clear();
          else setTimeout(clear, RULESET_CATCH_UP_MS);
        });
        return;
      }
      toast.warning(rulesetRefusalText(code, (error as Error).message, t));
      // Remember WHICH state was refused before the error is cleared: a refusal changes nothing, so
      // the revision stays where it was, and autoplay must not send the same thing at it again
      // every pause (a toast a second, for ever). It picks up once the fight has moved.
      refusedRevision.current = qc.getQueryData<DirectedCombatView>(key)?.revision ?? null;
      clear();
    },
  });
  const send = mutate.mutate;
  // A `continue` the screen sends by itself (a turn played, a Game Master's window driven) is not
  // the player being busy: a choice made while one is in flight waits for it and then goes, rather
  // than landing on a button that was disabled for the moment the poll took ("Let it go by" that
  // needed a second click).
  const polling = mutate.isPending && mutate.variables?.type === "continue";
  // Every choice waiting, in order: switching several companions to AI while a turn plays keeps each
  // switch (all but the last were lost). A switch or an order sent while
  // anything is in flight waits too, so it goes out at the fight's newest revision.
  const queued = useRef<Array<Parameters<typeof send>>>([]);
  const [waiting, setWaiting] = useState(0);
  const choose = useCallback(
    (command: Parameters<typeof send>[0], options?: Parameters<typeof send>[1]) => {
      const keeps = command.type === "control" || command.type === "orders" || command.type === "spends";
      if ((polling && command.type !== "continue") || (keeps && (mutate.isPending || queued.current.length > 0))) {
        queued.current.push([command, options]);
        setWaiting(queued.current.length);
        return;
      }
      send(command, options);
    },
    [polling, send, mutate.isPending],
  );
  useEffect(() => {
    if (mutate.isPending || queued.current.length === 0) return;
    const [command, options] = queued.current.shift()!;
    setWaiting(queued.current.length);
    send(command, options);
  }, [mutate.isPending, send, waiting]);
  // A step the screen waits long on (a boss's decision the model is thinking over) is looked in on
  // meanwhile, so whatever the fight reached is shown even if its own answer never arrives.
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(() => void catchUp(), RULESET_CATCH_UP_MS);
    return () => clearInterval(timer);
  }, [polling, catchUp]);
  // A shared room's fight is moved from the other players' screens too, so it is looked in
  // on while nothing is on its way from this one.
  const roomFight = !!query.data?.ruleset?.players || !!query.data?.roomControls;
  useEffect(() => {
    if (!roomFight || query.data?.outcome || mutate.isPending) return;
    const timer = setInterval(() => void catchUp(), ROOM_FIGHT_CATCH_UP_MS);
    return () => clearInterval(timer);
  }, [roomFight, query.data?.outcome, mutate.isPending, catchUp]);
  useEffect(() => {
    if (queued.current.length) return;
    if (!query.data?.window || query.data.window.controller !== "gm" || mutate.isPending || mutate.isError) return;
    const timer = setTimeout(() => send({ type: "continue" }), query.data.window.requestedAt ? 1200 : 0);
    return () => clearTimeout(timer);
  }, [query.data, mutate.isPending, mutate.isError, send]);
  // A ruleset fight plays itself while nobody human holds the actor on turn: one `continue` is one
  // turn, and the pause between them is what makes the log readable. It stops the moment the turn
  // reaches a player, and it hands a boss over by opening its window, which the effect above then
  // drives exactly as it drives the other two styles.
  const ruleset = query.data?.style === "ruleset" ? query.data.ruleset : undefined;
  // Nobody takes a turn while the player sets the party down.
  const autoplay =
    !!ruleset && !ruleset.deploy && !query.data?.window && !query.data?.outcome && ruleset.controller !== "manual";
  useEffect(() => {
    if (queued.current.length || !autoplay || mutate.isPending || mutate.isError) return;
    if (refusedRevision.current !== null && refusedRevision.current === query.data?.revision) return;
    refusedRevision.current = null;
    const timer = setTimeout(() => send({ type: "continue" }), RULESET_TURN_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [autoplay, query.data?.revision, mutate.isPending, mutate.isError, send]);
  // A switch or an order shows the moment it is made, while it waits its turn to be sent ("Heal first" took five seconds to tick).
  const pending = [
    ...(mutate.isPending && mutate.variables ? [mutate.variables] : []),
    ...queued.current.map(([command]) => command),
  ];
  const session =
    query.data && pending.some((command) => command.type === "control" || command.type === "orders")
      ? {
          ...query.data,
          party: query.data.party.map((unit) =>
            pending.reduce((member, command) => {
              if (command.type === "control" && command.unitId === member.id)
                return { ...member, controller: command.controller };
              if (command.type === "orders" && command.unitId === member.id) {
                const { orders: _orders, ...rest } = member;
                return command.orders ? { ...rest, orders: command.orders } : rest;
              }
              return member;
            }, unit),
          ),
        }
      : query.data;
  return {
    session,
    error: query.error ?? mutate.error,
    loading: query.isPending,
    busy: mutate.isPending && !polling,
    /** When the view on screen arrived: a refetch or an accepted step, never a command failing. */
    viewedAt: query.dataUpdatedAt,
    send: choose,
    refresh: () => {
      mutate.reset();
      return query.refetch();
    },
  };
}
