import { randomBytes, createHash, scrypt, timingSafeEqual, X509Certificate } from "node:crypto";
import { isDeepStrictEqual, promisify } from "node:util";
import {
  base64ToBytes,
  bytesToBase64Url,
  characterDataSchema,
  createChatSchema,
  multiplayerInviteSchema,
  normalizeCharacterLookupName,
  normalizeGameInventoryStacks,
  gameInventoryBagKey,
  parseMultiplayerJson,
  MULTIPLAYER_LIMITS,
  type DirectedCombatView,
  type MultiplayerAction,
  type MultiplayerSnapshot,
  type MultiplayerErrorCode,
  type MultiplayerGuestSession,
  type MultiplayerGuestState,
  type MultiplayerHostAction,
  type MultiplayerHostState,
  type MultiplayerInvite,
  type MultiplayerPeerRequest,
  type MultiplayerPeerResponse,
  type MultiplayerPersona,
  type MultiplayerStoredRoom,
  type MultiplayerStatus,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import type { GenerationRunner } from "../generation/run-generation.js";
import { createGenerationEventSink } from "../../routes/generate/sse.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createChatsStorage, METADATA_WRITE_ORDINALS_KEY } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { newId, now } from "../../utils/id-generator.js";
import { logger } from "../../lib/logger.js";
import {
  createMultiplayerRoomStore,
  createRoomParticipant,
  MultiplayerError,
  assertRoomPersonaName,
  roomNameKey,
  type RoomClaim,
} from "./room-store.js";
import { record, projectRoomSnapshot, MultiplayerSnapshotTooLargeError } from "./room-projection.js";
import { requestMultiplayerPeer } from "../../platform/multiplayer/peer-client.js";
import { pendingGameReply, pendingGameWrite, savedGameMessage } from "./pending-game-reply.js";
import { startMultiplayerPeerServer, type MultiplayerPeerContext } from "../../platform/multiplayer/peer-server.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { projectRoomGameSheet, roomGameCard } from "./game-sheet.js";
import { roomBuildRules, roomGameBuild } from "./game-progression.js";
import { roomItemControl, roomItemBook } from "./game-items.js";
import { projectMultiplayerGame } from "./game-projection.js";
import { projectMultiplayerFight } from "./fight-projection.js";
import { withCombatDirectorLock } from "../game/combat-director-queue.js";
import type { RoomFightBridge } from "../game/combat-director-session.js";
import { filterRoomGamePartyCharacterIds, hostsLiveRoom } from "./generation-policy.js";

const deriveKey = promisify(scrypt);
/** A host's "disabled" means its room stopped serving, never that this Engine's own multiplayer is off. */
const peerError = (code: MultiplayerErrorCode): MultiplayerErrorCode => (code === "disabled" ? "room-ended" : code);
const secret = () => randomBytes(32).toString("base64url");
const hash = (value: string) => createHash("sha256").update(value).digest();
const matches = (value: string, expected: Buffer) => timingSafeEqual(hash(value), expected);
type Guest = {
  invitation: MultiplayerInvite;
  token: string;
  localChatId: string;
  state: MultiplayerGuestState;
  abort: AbortController;
  poll: Promise<void> | null;
  expiresAt: number;
  admittedSelfId: string | null;
  lastRevision: number;
  retryAt: number;
  pollFailures: number;
};
type Session = {
  id: string;
  participant: ReturnType<typeof createRoomParticipant>;
  status: "pending" | "approved" | "declined" | "revoked";
  expiresAt: number;
  lastSeen: number;
  polling: boolean;
  actions: number[];
  /** Hash of the rejoin key this request holds: the one it presented, or its own new session token. */
  seatKey: Buffer;
  /** Why the host's Approve could not seat it, told to the one waiting. */
  declinedFor?: "identity-conflict";
};
type Host = {
  chatId: string;
  lastHostSeen: number;
  store: ReturnType<typeof createMultiplayerRoomStore>;
  origin: string;
  fingerprint: string;
  passwordSalt: Buffer;
  passwordHash: Buffer;
  invite: MultiplayerInvite | null;
  inviteHash: Buffer | null;
  sessions: Map<string, Session>;
  /** Participant id to the hash of that seat's private rejoin key. Memory only: a room never outlives this process. */
  seatKeys: Map<string, Buffer>;
  proposals: MultiplayerHostState["proposals"];
  scene: NonNullable<MultiplayerSnapshot["scene"]>;
  abort: AbortController;
  listener: Awaited<ReturnType<typeof startMultiplayerPeerServer>> | null;
  waiters: Set<() => void>;
  generationAbort?: AbortController;
  joining: boolean;
  joinAttempts: number[];
};
type GameStartAction = Extract<MultiplayerHostAction, { type: "startGame" }>;
type RuntimeClaim = RoomClaim & { signal?: AbortSignal };

// Even a finished board owns its collecting round until the host sends the recap.
// A finished solo or older battle without a turn must never block the next round.
function fightOwnsRound(view: DirectedCombatView, room: MultiplayerStoredRoom) {
  return view.roomTurn
    ? view.roomTurn.roomId === room.roomId &&
        view.roomTurn.roundId === room.round?.id &&
        room.round.phase === "collecting"
    : !view.outcome && !view.ruleset?.summary;
}

function gameRoster(room: MultiplayerStoredRoom) {
  const gm = room.characters.find((character) => character.role === "gm");
  return {
    partyCharacterIds: room.characters.filter((character) => character.id !== gm?.id).map((character) => character.id),
    gmMode: gm ? ("character" as const) : ("standalone" as const),
    gmCharacterId: gm?.id ?? null,
  };
}

async function saveRoomCharacters(
  chats: ReturnType<typeof createChatsStorage>,
  chat: { id: string; mode: string },
  room: MultiplayerStoredRoom,
) {
  await chats.update(chat.id, { characterIds: room.characters.map((character) => character.id) });
  if (chat.mode === "game") {
    const metadata = record((await chats.getById(chat.id))?.metadata);
    const roster = gameRoster(room);
    if (metadata.gameSetupConfig)
      await chats.patchMetadata(
        chat.id,
        {
          gameSetupConfig: { ...record(metadata.gameSetupConfig), ...roster },
          gamePartyCharacterIds: [...roster.partyCharacterIds, ...filterRoomGamePartyCharacterIds(metadata, [])],
          gameGmMode: roster.gmMode,
          gameGmCharacterId: roster.gmCharacterId,
        },
        { metadataQueueHeld: true },
      );
  }
}

function addRoomCharacter(
  room: MultiplayerStoredRoom,
  character: MultiplayerStoredRoom["characters"][number],
  game: boolean,
) {
  if (room.generation === "running") throw new MultiplayerError("busy");
  const existing = room.characters.findIndex((entry) => entry.id === character.id);
  assertRoomPersonaName(
    { ...room, characters: room.characters.filter((entry) => entry.id !== character.id) },
    character.name,
  );
  if (game && character.role === "gm") for (const entry of room.characters) entry.role = "character";
  if (existing < 0) room.characters.push(character);
  else room.characters[existing] = character;
}

export interface MultiplayerGameRuntime {
  runGameStart(
    input: Omit<GameStartAction, "type"> & { chatId: string },
    claim: RuntimeClaim,
    runner: GenerationRunner,
    signal?: AbortSignal,
  ): Promise<unknown>;
  finishGameTurn(chatId: string, claim: RuntimeClaim, signal?: AbortSignal): Promise<unknown>;
}

/** One explicitly started room or joined session per Engine. Credentials live only until Stop/restart. */
export class MultiplayerService {
  private enabled = false;
  private savedSessionsCleared = false;
  private settingsRevision = 0;
  private tlsStatus: { available: boolean; expiresAt: number } | null = null;
  private host: Host | null = null;
  private guest: Guest | null = null;
  private controlTail: Promise<unknown> = Promise.resolve();
  private runner: GenerationRunner | null = null;
  private game: MultiplayerGameRuntime | null = null;
  private fights: RoomFightBridge | null = null;
  private jobs = new Set<Promise<void>>();
  private outbound = new Set<AbortController>();
  /**
   * The private rejoin key for each room this Engine joined, by host fingerprint and room. It outlives Leave
   * and a deleted joined chat, so the player can return to their seat, but not a restart: like every other
   * multiplayer credential it is never saved, exported or logged.
   */
  private seatKeys = new Map<string, string>();

  constructor(
    private options: {
      db: DB;
      available: boolean;
      tls: () => { cert: Buffer; key: Buffer } | null;
      abortGeneration: (chatId: string) => void;
    },
  ) {}
  setRunner(runner: GenerationRunner) {
    this.runner = runner;
  }
  setGameRuntime(runtime: MultiplayerGameRuntime) {
    this.game = runtime;
  }
  setFightBridge(bridge: RoomFightBridge) {
    this.fights = bridge;
  }
  /** The room's players other than the host not connected now: their characters fight on
   *  their own, as nobody is there to answer for them. Empty for any chat this Engine does not host. */
  fightAbsent(chatId: string): ReadonlySet<string> {
    const host = this.host;
    if (!host || host.chatId !== chatId) return new Set();
    const connected = this.connectedIds(host);
    return new Set(
      [...host.sessions.values()]
        // A player who pressed Leave keeps their seat (revoked session) and is as absent as one gone quiet.
        .filter((s) => (s.status === "approved" || s.status === "revoked") && !connected.has(s.participant.id))
        .map((s) => s.participant.id),
    );
  }
  /** A fight or session changed outside the room controls. Wake every waiting player. */
  gameChanged(chatId: string) {
    if (this.host?.chatId === chatId) this.wake(this.host);
  }

  /** Publish the new session and retire the old binding together. Keep the listener, seats and rejoin keys. */
  async continueGameSession<T extends { id: string }>(
    source: { id: string; metadata: string },
    create: (tx: DB, lobby: MultiplayerStoredRoom) => Promise<T>,
  ): Promise<T> {
    return this.controls(async () => {
      const host = this.host;
      const conflict = () =>
        Object.assign(new Error("The shared Game changed. Refresh the room and try again."), { statusCode: 409 });
      if (!host || host.chatId !== source.id) throw conflict();
      return withCombatDirectorLock(source.id, async () => {
        if (await this.playingFight(host)) throw conflict();
        const { session, roomId, epoch } = await host.store.change(async (room, chats, chat, tx) => {
          // A receipt can advance the room revision during recap. Copy the live room below, but never
          // overwrite a changed Game (including the party's sheets and bags) with the earlier snapshot.
          const {
            multiplayer: previous,
            [METADATA_WRITE_ORDINALS_KEY]: _previousOrdinals,
            ...before
          } = record(source.metadata);
          const metadata = record(chat.metadata);
          const { multiplayer: _room, [METADATA_WRITE_ORDINALS_KEY]: _ordinals, ...current } = metadata;
          if (
            chat.mode !== "game" ||
            !isDeepStrictEqual(before, current) ||
            record(record(previous).round).id !== room.round?.id ||
            metadata.gameSessionStatus !== "concluded" ||
            pendingGameWrite(metadata) ||
            room.generation !== "idle" ||
            room.round?.phase !== "collecting" ||
            room.round.effectsPending
          )
            throw conflict();
          await host.store.archiveSubmissions(room, chats);
          const session = await create(tx, {
            ...room,
            revision: room.revision + 1,
            status: "lobby",
            round: null,
            pendingResponse: false,
          });
          this.live(host);
          room.status = "ended";
          room.round.phase = "interrupted";
          return { session, roomId: room.roomId, epoch: room.epoch };
        });
        host.chatId = session.id;
        host.store = createMultiplayerRoomStore(this.options.db, session.id, roomId, epoch);
        this.wake(host);
        return session;
      });
    });
  }
  async initialize() {
    this.enabled =
      this.options.available && (await createAppSettingsStorage(this.options.db).get("multiplayer")) === "true";
    if (this.enabled) await this.clearSavedSessions();
  }
  private async clearSavedSessions(revision = this.settingsRevision) {
    if (this.savedSessionsCleared) return;
    // Never restore networking. Mark previous hosts interrupted and joined navigation entries disconnected.
    const chats = createChatsStorage(this.options.db);
    for (const chat of await chats.listIncludingTrashed()) {
      if (revision !== this.settingsRevision) return;
      const metadata = record(chat.metadata);
      const room = record(metadata.multiplayer);
      if (room.role === "host" && (room.status !== "ended" || pendingGameWrite(metadata))) {
        // Settle already-spent moves and end the saved room in one transaction.
        // Old host markers without a store identity have no seats to recover.
        const round = record(room.round);
        if (
          room.version === 1 &&
          typeof room.roomId === "string" &&
          typeof room.epoch === "string" &&
          Number.isSafeInteger(room.revision) &&
          Array.isArray(room.participants) &&
          (round.phase !== "collecting" || (round.submissions && typeof round.submissions === "object"))
        ) {
          try {
            await createMultiplayerRoomStore(this.options.db, chat.id, room.roomId, room.epoch).stop();
          } catch (error) {
            // The transaction retained the room's draft or recovery receipt. Other
            // rooms can still settle now, and the next startup retries this one.
            logger.error({ err: error, chatId: chat.id }, "[multiplayer] Could not recover the saved room");
          }
          continue;
        }
        await chats.patchMetadata(chat.id, {
          multiplayer: {
            ...room,
            status: "ended",
            generation: "failed",
            generationOperationId: null,
            pendingResponse: false,
            round: room.round ? { ...record(room.round), phase: "interrupted" } : null,
          },
        });
      }
      if (room.role === "guest" && room.status !== "ended")
        await chats.patchMetadata(chat.id, { multiplayer: { ...room, status: "disconnected" } });
    }
    if (revision === this.settingsRevision) this.savedSessionsCleared = true;
  }
  featureState(): Pick<MultiplayerStatus, "available" | "enabled"> {
    return { available: this.options.available, enabled: this.options.available && this.enabled };
  }
  status(): MultiplayerStatus {
    let tlsAvailable = false;
    if (this.options.available && this.enabled) {
      if (!this.tlsStatus || this.tlsStatus.expiresAt <= Date.now()) {
        try {
          tlsAvailable = !!this.options.tls();
        } catch {
          /* Invalid TLS remains unavailable. */
        }
        this.tlsStatus = { available: tlsAvailable, expiresAt: Date.now() + 30_000 };
      }
      tlsAvailable = this.tlsStatus.available;
    }
    return {
      ...this.featureState(),
      hosting: !!this.host,
      joined: !!this.guest,
      tlsAvailable,
    };
  }
  private gate() {
    if (!this.options.available || !this.enabled) throw new MultiplayerError("disabled");
  }
  private controls<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.controlTail.then(operation, operation);
    this.controlTail = next.catch(() => undefined);
    return next;
  }
  async settings(enabled: boolean) {
    const revision = ++this.settingsRevision;
    // Disabling is immediate, including an in-flight password/admission request.
    if (!enabled) {
      this.enabled = false;
      for (const abort of this.outbound) abort.abort();
      this.host?.abort.abort();
      this.guest?.abort.abort();
    }
    return this.controls(async () => {
      if (!this.options.available) throw new MultiplayerError("disabled");
      if (enabled) {
        if (revision !== this.settingsRevision) return this.status();
        await this.clearSavedSessions(revision);
        if (revision !== this.settingsRevision) return this.status();
      }
      this.enabled = enabled;
      if (!enabled) {
        await this.stopHost();
        await this.leaveGuest();
      }
      await createAppSettingsStorage(this.options.db).set("multiplayer", enabled ? "true" : "false");
      return this.status();
    });
  }
  async prepare(input: { chatId: string } | { mode: "conversation" | "roleplay" | "game"; name: string }) {
    this.gate();
    const chats = createChatsStorage(this.options.db);
    const source =
      "chatId" in input
        ? await chats.getById(input.chatId)
        : {
            ...input,
            characterIds: "[]",
            personaId: null,
            personaCharacterId: null,
            connectionId: null,
            promptPresetId: null,
          };
    if (!source) throw new MultiplayerError("invalid-message");
    // Clone only reviewed setup references, never a transcript, arbitrary metadata, notes or memories.
    const chat = await chats.create(
      createChatSchema.parse({
        name: source.name.slice(0, 80),
        mode: source.mode,
        characterIds: JSON.parse(source.characterIds),
        personaId: source.personaId,
        personaCharacterId: source.personaCharacterId,
        connectionId: source.connectionId,
        promptPresetId: source.promptPresetId,
      }),
    );
    await chats.patchMetadata(chat!.id, {
      multiplayerSetup: true,
      multiplayerSetupComplete: false,
      characterSchedules: {},
      conversationStatusOverrides: {},
      conversationSchedulesEnabled: false,
      activeLorebookIds: [],
      activeAgentIds: [],
      activeToolIds: [],
      crossChatAwareness: false,
    });
    return { chatId: chat!.id };
  }
  async startHost(input: {
    chatId: string;
    publicOrigin: string;
    password: string;
    displayName: string;
    persona: MultiplayerPersona;
  }) {
    return this.controls(async () => {
      this.gate();
      await this.clearFinishedGuest();
      if (this.host || this.guest) throw new MultiplayerError("busy");
      const tls = this.options.tls();
      if (!tls) throw new MultiplayerError("unavailable");
      const chats = createChatsStorage(this.options.db);
      const chat = await chats.getById(input.chatId);
      if (!chat || record(chat.metadata).multiplayerSetup !== true || (await chats.countMessages(chat.id)) > 0)
        throw new MultiplayerError("invalid-message");
      const origin = new URL(input.publicOrigin);
      const roomId = newId(),
        epoch = newId();
      const fingerprint = new X509Certificate(tls.cert).fingerprint256.replaceAll(":", "").toLowerCase();
      multiplayerInviteSchema.parse({
        version: 1,
        origin: origin.origin,
        roomId,
        invite: secret(),
        fingerprint,
        expiresAt: now(),
      });
      const salt = randomBytes(32);
      const passwordHash = (await deriveKey(input.password, salt, 32)) as Buffer;
      this.gate();
      const characters: MultiplayerStoredRoom["characters"] = [];
      const storage = createCharactersStorage(this.options.db);
      const gameSetup = chat.mode === "game" ? record(record(chat.metadata).gameSetupConfig) : {};
      const gmId =
        gameSetup.gmMode === "character" && typeof gameSetup.gmCharacterId === "string"
          ? gameSetup.gmCharacterId
          : null;
      const selectedIds = [
        ...new Set([
          ...(JSON.parse(chat.characterIds) as string[]),
          ...(Array.isArray(gameSetup.partyCharacterIds)
            ? gameSetup.partyCharacterIds.filter((id): id is string => typeof id === "string")
            : []),
          ...(gmId ? [gmId] : []),
        ]),
      ];
      for (const id of selectedIds) {
        const character = await storage.getById(id);
        if (character)
          characters.push({
            id,
            name: String(record(character.data).name || "AI").slice(0, 80),
            role: id === gmId ? "gm" : "character",
          });
      }
      const room: MultiplayerStoredRoom = {
        version: 1,
        role: "host",
        roomId,
        epoch,
        revision: 1,
        status: chat.mode === "game" ? "lobby" : "active",
        generation: "idle",
        generationOperationId: null,
        pendingResponse: false,
        automaticReplies: record(chat.metadata).groupResponseOrder !== "manual",
        generations: 0,
        maxGenerations: 100,
        participants: [createRoomParticipant(input.displayName, input.persona, true)],
        characters,
        round: null,
        receipts: [],
        lastActivityAt: now(),
      };
      assertRoomPersonaName(room, input.persona.name, room.participants[0]!.id);
      if (
        room.characters.some((c) => !normalizeCharacterLookupName(c.name)) ||
        new Set(room.characters.map((c) => normalizeCharacterLookupName(c.name))).size !== room.characters.length
      )
        throw new MultiplayerError("identity-conflict");
      await chats.patchMetadata(chat.id, (metadata) => {
        if (pendingGameWrite(metadata) || hostsLiveRoom(metadata)) throw new MultiplayerError("busy");
        return { multiplayer: room };
      });
      const host: Host = {
        chatId: chat.id,
        lastHostSeen: Date.now(),
        store: createMultiplayerRoomStore(this.options.db, chat.id, roomId, epoch),
        origin: origin.origin,
        fingerprint,
        passwordSalt: salt,
        passwordHash,
        invite: null,
        inviteHash: null,
        sessions: new Map(),
        seatKeys: new Map(),
        proposals: [],
        scene: { guests: false, current: null },
        abort: new AbortController(),
        listener: null,
        waiters: new Set(),
        joining: false,
        joinAttempts: [],
      };
      this.host = host;
      try {
        host.listener = await startMultiplayerPeerServer({
          tls,
          port: Number(origin.port || 443),
          enabled: () => this.options.available && this.enabled && this.host === host && !host.abort.signal.aborted,
          canUploadScene: (token) => {
            const session = host.sessions.get(hash(token).toString("hex"));
            return host.scene.guests && session?.status === "approved" && session.expiresAt > Date.now();
          },
          handle: (message, context) => this.receive(host, message, context),
        });
        this.replaceInvite(host, roomId);
      } catch (error) {
        try {
          await this.stopHost();
        } finally {
          // The room never opened. Remove it so the prepared setup can be hosted again on another port.
          await chats.patchMetadata(chat.id, (metadata) => {
            const saved = record(metadata.multiplayer);
            return saved.roomId === roomId && saved.epoch === epoch ? { multiplayer: null } : {};
          });
        }
        throw error;
      }
      logger.info("[multiplayer] Started room-only listener");
      return this.hostState();
    });
  }
  /** A joined session that has ended, or whose chat was deleted, must not block hosting or joining another room. */
  private async clearFinishedGuest() {
    const guest = this.guest;
    if (
      guest &&
      (guest.state.phase === "ended" || !(await createChatsStorage(this.options.db).getById(guest.localChatId)))
    )
      await this.leaveGuest();
  }
  private replaceInvite(host: Host, roomId: string) {
    const invitation: MultiplayerInvite = {
      version: 1,
      origin: host.origin,
      roomId,
      invite: secret(),
      fingerprint: host.fingerprint,
      expiresAt: new Date(Date.now() + MULTIPLAYER_LIMITS.inviteMs).toISOString(),
    };
    host.invite = invitation;
    host.inviteHash = hash(invitation.invite);
  }
  private wake(host: Host) {
    for (const resolve of host.waiters) resolve();
    host.waiters.clear();
  }
  private live(host: Host) {
    this.gate();
    if (this.host !== host || host.abort.signal.aborted) throw new MultiplayerError("room-ended");
  }
  private connectedIds(host: Host) {
    return new Set(
      [...host.sessions.values()]
        .filter((s) => s.status === "approved" && s.expiresAt > Date.now() && s.lastSeen > Date.now() - 45_000)
        .map((s) => s.participant.id),
    );
  }
  private async snapshot(
    host: Host,
    participantId: string,
    audience: "host" | "legacy" | "guest",
    turnNotices = true,
  ): Promise<MultiplayerSnapshot> {
    const forLocalHost = audience === "host";
    this.live(host);
    const { chat, room, metadata } = await host.store.read();
    const connected = this.connectedIds(host);
    if (host.lastHostSeen > Date.now() - 45_000) connected.add(room.participants.find((p) => p.isHost)!.id);
    const messages = await createChatsStorage(this.options.db).listMessagePreviews(
      chat.id,
      MULTIPLAYER_LIMITS.messages,
      { wordlessAnchors: chat.mode === "game" },
    );
    this.live(host);
    const guest = chat.mode === "game" && audience === "guest" ? roomGameCard(room, metadata, participantId) : null;
    const bag = guest && gameInventoryBagKey(guest.participant.persona.name);
    const buildRules = guest ? await roomBuildRules(this.options.db, metadata, guest.card) : undefined;
    const book =
      bag &&
      normalizeGameInventoryStacks(metadata.gameInventory).some(
        (stack) => stack.item && gameInventoryBagKey(stack.holder) === bag,
      )
        ? await roomItemBook(this.options.db, room, metadata)
        : undefined;
    const inspect =
      !!buildRules &&
      (!!buildRules.resolved.definition.items?.revealsFakes?.length ||
        !!book?.entries.some((entry) => entry.entry.item?.tells?.length));
    const game =
      chat.mode === "game"
        ? projectMultiplayerGame({
            room,
            metadata: chat.metadata,
            state: await createGameStateStorage(this.options.db).getLatest(chat.id),
            messages,
            viewerId: participantId,
            itemControl: guest ? (stack) => roomItemControl(stack, book, !!metadata.gameRuleset, inspect) : undefined,
          })
        : null;
    this.live(host);
    if (guest && game?.adventure) {
      const character = projectRoomGameSheet(metadata, participantId);
      if (character) game.adventure.character = character;
      const build = roomGameBuild(chat.id, room, metadata, participantId, buildRules);
      if (build) game.adventure.progression = build.projection;
    }
    // A guest is shown the room's fight as theirs to play; the host plays it on their own
    // screen, which this tells a fight is on. Read from the fight itself, not only the game's state, which
    // may not say combat yet while the party is set down.
    let fight = null;
    if (game && this.fights) {
      const viewer = forLocalHost ? { host: true } : { host: false, participantId };
      const shown = await this.fights.view(chat.id, viewer).catch((error: unknown) => {
        logger.warn({ err: error }, "[multiplayer] The room's fight could not be read for a player");
        return null;
      });
      if (shown && fightOwnsRound(shown.view, room))
        fight = projectMultiplayerFight(shown.anchor, shown.view, audience === "legacy");
      this.live(host);
    }
    if (chat.id !== host.chatId) return this.snapshot(host, participantId, audience, turnNotices);
    try {
      return projectRoomSnapshot({
        room:
          !forLocalHost && room.status === "active" && metadata.gameSessionStatus === "concluded"
            ? { ...room, status: "paused" }
            : room,
        chat,
        selfId: participantId,
        connected,
        messages,
        game,
        fight,
        scene: host.scene,
        forLocalHost,
        legacy: audience === "legacy",
        turnNotices,
      });
    } catch (error) {
      if (error instanceof MultiplayerSnapshotTooLargeError) throw new MultiplayerError("snapshot-too-large");
      throw error;
    }
  }
  async hostState(): Promise<MultiplayerHostState | null> {
    this.gate();
    const host = this.host;
    if (!host) return null;
    host.lastHostSeen = Date.now();
    const { room, chat, metadata } = await host.store.read();
    const seat = room.participants.find((p) => p.isHost)!;
    const bag = gameInventoryBagKey(seat.persona.name);
    const snapshot = await this.snapshot(host, seat.id, "host");
    if (chat.id !== host.chatId) return this.hostState();
    return {
      chatId: chat.id,
      snapshot,
      itemVersions:
        chat.mode === "game" && metadata.gameRuleset
          ? normalizeGameInventoryStacks(metadata.gameInventory)
              .filter((stack) => stack.item && (!stack.holder || gameInventoryBagKey(stack.holder) === bag))
              .map((stack) => ({ id: stack.id, version: roomItemControl(stack).version }))
          : undefined,
      pendingRequests: [...host.sessions.values()]
        .filter((s) => s.status === "pending" && s.expiresAt > Date.now())
        .map((s) => ({ id: s.id, displayName: s.participant.displayName, persona: s.participant.persona })),
      proposals: host.proposals,
      invite:
        host.invite && Date.parse(host.invite.expiresAt) > Date.now()
          ? {
              code: encodeMultiplayerInvite(host.invite),
              fingerprint: host.invite.fingerprint,
              expiresAt: host.invite.expiresAt,
            }
          : null,
    };
  }
  private async sessionState(
    host: Host,
    session: Session,
    legacy: boolean,
    turnNotices = false,
  ): Promise<MultiplayerGuestState> {
    this.live(host);
    if (session.expiresAt <= Date.now() || session.status === "revoked")
      return { phase: "ended", snapshot: null, error: "revoked" };
    if (session.status === "declined")
      return { phase: "ended", snapshot: null, error: session.declinedFor ?? "declined" };
    if (session.status === "pending") return { phase: "awaiting-approval", snapshot: null, error: null };
    const snapshot = await this.snapshot(host, session.participant.id, legacy ? "legacy" : "guest", turnNotices);
    this.live(host);
    // A concurrent Kick/Leave must win over asynchronous storage/projection reads.
    if ((session.status as Session["status"]) !== "approved" || session.expiresAt <= Date.now())
      return { phase: "ended", snapshot: null, error: "revoked" };
    return { phase: "connected", snapshot, error: null };
  }
  private async receive(
    host: Host,
    message: MultiplayerPeerRequest,
    context: MultiplayerPeerContext,
  ): Promise<MultiplayerPeerResponse> {
    let authenticated: Session | undefined;
    try {
      this.live(host);
      if (context.signal.aborted) throw new MultiplayerError("disconnected");
      const { room, chat } = await host.store.read();
      if (message.roomId !== room.roomId) throw new MultiplayerError("invalid-invite");
      if (message.type === "preview" || message.type === "join") {
        if (!host.invite || !host.inviteHash || !matches(message.invite, host.inviteHash))
          throw new MultiplayerError("invalid-invite");
        if (Date.parse(host.invite.expiresAt) <= Date.now()) throw new MultiplayerError("expired-invite");
        if (message.type === "preview")
          return {
            version: 1,
            type: "preview",
            roomId: room.roomId,
            name: chat.name.slice(0, 80),
            mode: chat.mode as "conversation" | "roleplay" | "game",
            expiresAt: host.invite.expiresAt,
          };
        host.joinAttempts = host.joinAttempts.filter((time) => time > Date.now() - 60_000);
        if (host.joining || host.joinAttempts.length >= 6) throw new MultiplayerError("rate-limited");
        host.joinAttempts.push(Date.now());
        host.joining = true;
        try {
          const candidate = (await deriveKey(message.password, host.passwordSalt, 32)) as Buffer;
          this.live(host);
          if (context.signal.aborted) throw new MultiplayerError("disconnected");
          if (
            !host.inviteHash ||
            !host.invite ||
            !matches(message.invite, host.inviteHash) ||
            Date.parse(host.invite.expiresAt) <= Date.now()
          )
            throw new MultiplayerError("expired-invite");
          if (!timingSafeEqual(candidate, host.passwordHash)) throw new MultiplayerError("wrong-password");
          for (const [key, value] of host.sessions)
            if (value.expiresAt <= Date.now() || value.status === "declined" || value.status === "revoked")
              host.sessions.delete(key);
          if ([...host.sessions.values()].filter((session) => session.status === "pending").length >= 8)
            throw new MultiplayerError("room-full");
          const token = secret();
          host.sessions.set(hash(token).toString("hex"), {
            id: newId(),
            participant: createRoomParticipant(message.displayName, message.persona),
            status: "pending",
            expiresAt: Date.now() + MULTIPLAYER_LIMITS.sessionMs,
            lastSeen: Date.now(),
            polling: false,
            actions: [],
            // A returning guest presents its seat's rejoin key as the bearer. A first join has none, so the
            // token in this admission reply becomes the key. Both fit the existing protocol unchanged.
            seatKey: hash(context.session ?? token),
          });
          this.wake(host);
          return { version: 1, type: "admission", session: token };
        } finally {
          host.joining = false;
        }
      }
      const session = context.session ? host.sessions.get(hash(context.session).toString("hex")) : undefined;
      if (!session || session.expiresAt <= Date.now()) throw new MultiplayerError("revoked");
      session.lastSeen = Date.now();
      // Revocation is session-scoped, including pending admission and stale UI sequences.
      // It never submits/passes a Game actor or reads a transcript.
      if (message.type === "action" && message.action.type === "leave") {
        session.status = "revoked";
        this.wake(host);
        return {
          version: 1,
          type: "accepted",
          operationId: message.action.operationId,
          state: { phase: "ended", snapshot: null, error: "revoked" },
        };
      }
      if (message.type === "poll") {
        if (session.polling) throw new MultiplayerError("busy");
        session.polling = true;
        try {
          if ((session.status === "approved" && message.revision === room.revision) || session.status === "pending")
            await new Promise<void>((resolve) => {
              const done = () => {
                clearTimeout(timer);
                host.waiters.delete(done);
                context.signal.removeEventListener("abort", done);
                host.abort.signal.removeEventListener("abort", done);
                resolve();
              };
              const timer = setTimeout(done, MULTIPLAYER_LIMITS.pollMs);
              timer.unref();
              host.waiters.add(done);
              context.signal.addEventListener("abort", done, { once: true });
              host.abort.signal.addEventListener("abort", done, { once: true });
              if (context.signal.aborted || host.abort.signal.aborted) done();
            });
          if (context.signal.aborted) throw new MultiplayerError("disconnected");
          return {
            version: 1,
            type: "state",
            state: await this.sessionState(host, session, context.legacy, context.notices),
          };
        } finally {
          session.polling = false;
        }
      }
      if (session.status !== "approved")
        throw new MultiplayerError(
          session.status === "pending" ? "awaiting-approval" : session.status === "declined" ? "declined" : "revoked",
        );
      authenticated = session;
      session.actions = session.actions.filter((time) => time > Date.now() - 60_000);
      if (session.actions.length >= 30) throw new MultiplayerError("rate-limited");
      session.actions.push(Date.now());
      await this.participantAction(
        host,
        session.participant.id,
        message.action,
        AbortSignal.any([context.signal, host.abort.signal]),
        () => session.status === "approved" && session.expiresAt > Date.now(),
      );
      if (message.action.type === "leave") session.status = "revoked";
      return {
        version: 1,
        type: "accepted",
        operationId: message.action.operationId,
        state: await this.sessionState(host, session, context.legacy, context.notices),
      };
    } catch (error) {
      // Domain errors only. Never disclose exception strings, file paths or provider responses to peers.
      const code = error instanceof MultiplayerError ? error.code : "unavailable";
      const state =
        code === "stale-action" && authenticated
          ? await this.sessionState(host, authenticated, context.legacy, context.notices).catch(() => undefined)
          : undefined;
      return { version: 1, type: "error", code, ...(state ? { state: { ...state, error: code } } : {}) };
    }
  }
  private async participantAction(
    host: Host,
    participantId: string,
    action: MultiplayerAction,
    signal?: AbortSignal,
    isActive?: () => boolean,
  ) {
    // Serialize the bounded proposal queue with its durable receipt, including retries at capacity.
    if (action.type === "propose-character" || action.type === "share-scene" || action.type === "scene-access")
      return this.controls(() => this.commitParticipantAction(host, participantId, action, signal, isActive));
    return this.commitParticipantAction(host, participantId, action, signal, isActive);
  }
  // The fight result closes this round. A player with an older room view cannot end it early.
  private async playingFight(host: Host) {
    const current = await this.fights?.view(host.chatId, { host: true });
    return !!current && fightOwnsRound(current.view, (await host.store.read()).room);
  }
  private async commitParticipantAction(
    host: Host,
    participantId: string,
    action: MultiplayerAction,
    signal?: AbortSignal,
    isActive?: () => boolean,
  ) {
    this.live(host);
    if (action.type === "share-scene" || action.type === "scene-access") {
      const { room } = await host.store.read();
      const hostSeat = room.participants.find((p) => p.isHost)?.id;
      if (!room.receipts.some((r) => r.operationId === action.operationId && r.participantId === participantId)) {
        if (
          hostSeat !== participantId &&
          (action.type === "scene-access" ||
            (action.media ? !host.scene.guests : host.scene.current?.sender !== participantId))
        )
          throw new MultiplayerError("restricted-command");
        if (action.type === "share-scene" && action.replaces !== (host.scene.current?.id ?? null))
          throw new MultiplayerError("stale-action");
      }
    }
    if (action.type === "fight-command" && !this.fights) throw new MultiplayerError("unavailable");
    const needsIdleFight =
      action.type === "gear-offer" ||
      action.type === "gear-response" ||
      action.type === "edit-sheet" ||
      action.type === "game-build" ||
      action.type === "game-item" ||
      action.type === "submit-action" ||
      action.type === "pass";
    const commit = async () => {
      this.live(host);
      if (
        (action.type === "propose-character" && host.proposals.length >= 8) ||
        (needsIdleFight && (await this.playingFight(host)))
      ) {
        const { room } = await host.store.read();
        if (!room.receipts.some((r) => r.operationId === action.operationId && r.participantId === participantId))
          throw new MultiplayerError("busy");
      }
      return host.store.action(participantId, action, signal, isActive);
    };
    // A fight may start before its combat flag is written. Hold the director's
    // queue from the live check through the edit and receipt, then release it
    // before commands (which take the same queue) or generation.
    const result = needsIdleFight ? await withCombatDirectorLock(host.chatId, commit) : await commit();
    // A room keeps one live preview. Never save a player's pixels or audio to a chat or pass them to a model.
    if (!result.duplicate && action.type === "scene-access") host.scene.guests = action.guests;
    if (!result.duplicate && action.type === "share-scene") {
      host.scene.current = action.media && { id: newId(), sender: participantId, media: action.media };
    }
    if (action.type === "fight-command" && !result.duplicate) {
      // The host's own Room screen commands as the host does on the game screen (the host's End turn there, and taking over a removed guest's character, did nothing).
      const { room } = await host.store.read();
      const isHost = room.participants.some((p) => p.isHost && p.id === participantId);
      const answered = await this.fights!.command(
        host.chatId,
        { ...action.fight, command: action.command },
        isHost ? { host: true } : { host: false, participantId },
      );
      this.wake(host);
      if (!answered.ok) throw new MultiplayerError(answered.stale ? "stale-action" : "restricted-command");
    }
    if (!result.duplicate && action.type === "propose-character" && (!isActive || isActive())) {
      const { room } = await host.store.read();
      host.proposals.push({
        id: action.operationId,
        participantId,
        displayName: room.participants.find((p) => p.id === participantId)!.displayName,
        character: action.character,
      });
    }
    // Leave disconnects; an unresolved Game slot still requires explicit host Pass/Kick.
    if (action.type === "leave")
      for (const session of host.sessions.values())
        if (session.participant.id === participantId) session.status = "revoked";
    this.wake(host);
    if (result.claim) this.launch(host, result.claim);
  }
  async hostParticipantAction(action: MultiplayerAction) {
    this.gate();
    const host = this.host;
    if (!host) throw new MultiplayerError("room-ended");
    const { room } = await host.store.read();
    await this.participantAction(host, room.participants.find((p) => p.isHost)!.id, action);
    return this.hostState();
  }
  async hostAction(action: MultiplayerHostAction) {
    return this.controls(async () => {
      this.gate();
      const host = this.host;
      if (!host) throw new MultiplayerError("room-ended");
      if (action.type === "stop") {
        await this.stopHost();
        return null;
      }
      if (action.type === "invite") this.replaceInvite(host, (await host.store.read()).room.roomId);
      else if (action.type === "revoke-invite") {
        host.invite = null;
        host.inviteHash = null;
      } else if (action.type === "approve" || action.type === "decline") {
        const session = [...host.sessions.values()].find((s) => s.id === action.requestId);
        if (!session || session.status !== "pending" || session.expiresAt <= Date.now())
          throw new MultiplayerError("stale-action");
        if (action.type === "approve") {
          const returning = await this.returningParticipant(host, session);
          if (returning) {
            // The same player came back after Leave or a restart: keep their seat, Game slot and sheet.
            for (const other of host.sessions.values())
              if (other.participant.id === returning.id) other.status = "revoked";
            session.participant = returning;
          } else {
            try {
              await host.store.admit(session.participant);
            } catch (error) {
              // Its name is taken (a seat kept for one who left, or the game's own): the one waiting is
              // told so instead of waiting on forever.
              if (error instanceof MultiplayerError && error.code === "identity-conflict") {
                session.status = "declined";
                session.declinedFor = "identity-conflict";
                this.wake(host);
              }
              throw error;
            }
            host.seatKeys.set(session.participant.id, session.seatKey);
          }
          session.status = "approved";
        } else session.status = "declined";
      } else if (action.type === "kick") {
        // Revoke access before waiting for a fight command or a storage write.
        host.seatKeys.delete(action.participantId);
        for (const session of host.sessions.values())
          if (session.participant.id === action.participantId) session.status = "revoked";
        this.wake(host);
        const claim = await withCombatDirectorLock(host.chatId, async () => {
          this.live(host);
          return host.store.kick(action.participantId, await this.playingFight(host));
        });
        if (claim) this.launch(host, claim);
      } else if (action.type === "pass") {
        const claim = await withCombatDirectorLock(host.chatId, async () => {
          this.live(host);
          if (await this.playingFight(host)) throw new MultiplayerError("busy");
          return host.store.hostPass(action.participantId);
        });
        if (claim) this.launch(host, claim);
      } else if (action.type === "pause") {
        await host.store.pause();
        host.generationAbort?.abort();
        this.options.abortGeneration(host.chatId);
      } else if (action.type === "resume") {
        const claim = await withCombatDirectorLock(host.chatId, async () => {
          this.live(host);
          return host.store.resume(await this.playingFight(host));
        });
        if (claim) this.launch(host, claim);
      } else if (action.type === "retry") {
        const claim = await host.store.retry();
        if (claim) this.launch(host, claim);
      } else if (action.type === "configure")
        await host.store.change((room) => {
          if (room.status !== "paused" && room.status !== "lobby") throw new MultiplayerError("busy");
          room.automaticReplies = action.automaticReplies;
          room.maxGenerations = action.maxGenerations;
        });
      else if (action.type === "add-character" || action.type === "remove-character") {
        await host.store.change(async (room, chats, chat, transaction) => {
          if (room.generation === "running") throw new MultiplayerError("busy");
          if (action.type === "add-character") {
            const character = await createCharactersStorage(transaction).getById(action.characterId);
            if (!character) throw new MultiplayerError("invalid-message");
            addRoomCharacter(
              room,
              {
                id: character.id,
                name: String(record(character.data).name || "AI").slice(0, 80),
                role: action.role,
              },
              chat.mode === "game",
            );
          } else room.characters = room.characters.filter((character) => character.id !== action.characterId);
          await saveRoomCharacters(chats, chat, room);
        });
      } else if (action.type === "proposal-approve" || action.type === "proposal-decline") {
        const proposal = host.proposals.find((p) => p.id === action.proposalId);
        if (!proposal) throw new MultiplayerError("stale-action");
        if (action.type === "proposal-approve")
          await host.store.change(async (room, chats, chat, transaction) => {
            if (room.generation === "running") throw new MultiplayerError("busy");
            assertRoomPersonaName(room, proposal.character.name);
            // The host explicitly reviews and saves these two text fields. No card import or peer assets.
            const character = await createCharactersStorage(transaction).create(
              characterDataSchema.parse({ name: proposal.character.name, description: proposal.character.description }),
            );
            if (!character) throw new MultiplayerError("unavailable");
            addRoomCharacter(
              room,
              { id: character.id, name: proposal.character.name, role: proposal.character.role },
              chat.mode === "game",
            );
            await saveRoomCharacters(chats, chat, room);
          });
        host.proposals = host.proposals.filter((p) => p.id !== action.proposalId);
      } else if (action.type === "fight-result" || action.type === "fight-retreat") {
        // The defeat notice can outlive a fight, a round or even this host. Don't let a
        // new battle replace the one we checked before its recap closes the round.
        const claim = await withCombatDirectorLock(host.chatId, async () => {
          if (!this.fights) throw new MultiplayerError("unavailable");
          if (action.type === "fight-retreat") {
            // A lost response is not a failed start. Never leave a saved or active battle this way.
            if (
              (await this.playingFight(host)) ||
              (await this.fights.view(host.chatId, { host: true }, action.origin.anchor))
            )
              throw new MultiplayerError("stale-action");
            return host.store.fightResult(null, action.origin);
          }
          const fight = await this.fights.view(host.chatId, { host: true });
          if (
            !fight ||
            fight.view.roomTurn?.roomId !== action.origin.roomId ||
            fight.view.roomTurn.roundId !== action.origin.roundId ||
            fight.anchor !== action.origin.anchor ||
            fight.view.instanceId !== action.origin.instanceId ||
            !(fight.view.outcome || fight.view.ruleset?.summary)
          )
            throw new MultiplayerError("stale-action");
          return host.store.fightResult(action.text, action.origin);
        });
        if (claim) this.launch(host, claim);
      } else if (action.type === "startGame") await this.startGame(host, action);
      this.wake(host);
      return this.hostState();
    });
  }
  /**
   * A seated guest with this display name and persona name whose own session is gone (left or silent for
   * 45 s), asked for by the Engine that holds that seat's rejoin key. Names are public, so they only pick the
   * seat; without the key, even an exact copy of both names gets identity-conflict, so Approve never hands one
   * player's seat, name or whispers to someone else.
   */
  private async returningParticipant(host: Host, request: Session) {
    const { room } = await host.store.read();
    const key = roomNameKey(request.participant.persona.name);
    const seated = room.participants.find(
      (p) => !p.isHost && [p.persona.name, p.pendingPersona?.name].some((name) => name && roomNameKey(name) === key),
    );
    if (!seated || roomNameKey(seated.displayName) !== roomNameKey(request.participant.displayName)) return null;
    // Every guest seat gets a key when it is first approved; a seat without one is never handed over by name.
    const seatKey = host.seatKeys.get(seated.id);
    if (!seatKey || !timingSafeEqual(seatKey, request.seatKey)) return null;
    const live = [...host.sessions.values()].some(
      (s) =>
        s !== request &&
        s.participant.id === seated.id &&
        s.status === "approved" &&
        s.expiresAt > Date.now() &&
        s.lastSeen > Date.now() - 45_000,
    );
    // A connected player keeps their name; approving a second request for it still fails.
    return live ? null : seated;
  }
  private async startGame(host: Host, action: GameStartAction) {
    if (!this.game || !this.runner) throw new MultiplayerError("unavailable");
    const claim = await host.store.change(async (room, chats, chat) => {
      const pending = pendingGameReply(record(chat.metadata));
      if (
        chat.mode !== "game" ||
        room.status !== "lobby" ||
        room.generation === "running" ||
        (!pending && room.generations >= room.maxGenerations)
      )
        throw new MultiplayerError("busy");
      // The Players roster is authoritative, including removals made after the setup wizard.
      action = { ...action, config: { ...action.config, ...gameRoster(room) } };
      room.status = "active";
      room.generation = "running";
      room.generationOperationId = newId();
      if (pending && !(await savedGameMessage(chats, host.chatId, pending)))
        throw new MultiplayerError("missing-reply");
      if (!pending) room.generations++;
      return { roomId: room.roomId, epoch: room.epoch, operationId: room.generationOperationId, roundId: null };
    });
    this.launch(host, claim, async (signal) => {
      await this.game!.runGameStart({ ...action, chatId: host.chatId }, { ...claim, signal }, this.runner!, signal);
    });
  }
  private launch(
    host: Host,
    claim: RoomClaim,
    run?: (signal: AbortSignal) => Promise<void>,
    request: Record<string, unknown> = {},
  ) {
    const generationAbort = new AbortController();
    host.generationAbort = generationAbort;
    const signal = AbortSignal.any([host.abort.signal, generationAbort.signal]);
    const job = (async () => {
      let success = false;
      let effectsPending = claim.effectsOnly === true;
      try {
        this.live(host);
        if (effectsPending) {
          if (!this.game) throw new MultiplayerError("unavailable");
          await this.game.finishGameTurn(host.chatId, { ...claim, signal }, signal);
          success = true;
        } else if (run) {
          await run(signal);
          signal.throwIfAborted();
          success = true;
        } else {
          if (!this.runner) throw new MultiplayerError("unavailable");
          let failed = false,
            done = false;
          const sink = createGenerationEventSink({
            onEvent: (event) => {
              if (event.type === "error") failed = true;
              if (event.type === "done") done = true;
            },
            onFinish: ({ statusCode }) => {
              if (statusCode >= 400) failed = true;
            },
          });
          await this.runner({ chatId: host.chatId, userMessage: null, ...request }, sink, { ...claim, signal });
          this.live(host);
          if (done && !failed && !signal.aborted) {
            if (claim.roundId && this.game) {
              effectsPending = true;
              await this.game.finishGameTurn(host.chatId, { ...claim, signal }, signal);
            }
            success = true;
          }
        }
      } catch (error) {
        if (!(error instanceof MultiplayerError))
          logger.warn({ err: error }, "[multiplayer] Room generation did not complete");
      } finally {
        if (host.generationAbort === generationAbort) host.generationAbort = undefined;
        if (this.host === host && !host.abort.signal.aborted) {
          const next = await host.store
            .finishGeneration(claim, success, effectsPending && !success)
            .catch(async (error) => {
              logger.error(error, "[multiplayer] Could not commit the room generation boundary");
              // Preserve committed provider work but expose an interrupted state instead of a stuck spinner.
              await host.store.finishGeneration(claim, false, effectsPending);
              return null;
            });
          this.wake(host);
          if (next) this.launch(host, next);
        }
      }
    })();
    this.jobs.add(job);
    void job.finally(() => this.jobs.delete(job)).catch(() => undefined);
    return job;
  }
  async autonomousEnabled(chatId: string) {
    if (!this.options.available || !this.enabled || !this.host || this.host.chatId !== chatId) return false;
    const { chat, room } = await this.host.store.read();
    const anyoneConnected =
      this.host.lastHostSeen > Date.now() - 45_000 ||
      [...this.host.sessions.values()].some(
        (s) => s.status === "approved" && s.lastSeen > Date.now() - 45_000 && s.expiresAt > Date.now(),
      );
    return (
      anyoneConnected &&
      chat.mode === "conversation" &&
      room.status === "active" &&
      room.generation === "idle" &&
      room.generations < room.maxGenerations
    );
  }
  async generateAutonomous(input: {
    chatId: string;
    characterId: string;
    autonomousIntentKey: string;
    userTimeZone: string;
  }) {
    if (!(await this.autonomousEnabled(input.chatId))) return false;
    const host = this.host!;
    if (!(await host.store.read()).room.characters.some((c) => c.id === input.characterId)) return false;
    const claim = await host.store.beginGeneration();
    if (!claim) return false;
    await this.launch(host, claim, undefined, {
      autonomous: true,
      forCharacterId: input.characterId,
      autonomousIntentKey: input.autonomousIntentKey,
      userTimeZone: input.userTimeZone,
    });
    return this.host === host && !host.abort.signal.aborted && (await host.store.read()).room.generation === "idle";
  }
  private async stopHost() {
    const host = this.host;
    if (!host) return;
    this.host = null;
    host.abort.abort();
    host.invite = null;
    host.inviteHash = null;
    this.options.abortGeneration(host.chatId);
    host.sessions.clear();
    host.seatKeys.clear();
    host.proposals = [];
    this.wake(host);
    await host.listener?.close();
    try {
      await host.store.stop();
    } finally {
      host.passwordHash.fill(0);
      host.passwordSalt.fill(0);
    }
    logger.info("[multiplayer] Stopped room and revoked participant sessions");
  }
  async preview(inviteCode: string) {
    this.gate();
    const invitation = decodeMultiplayerInvite(inviteCode);
    const reply = await this.connect(invitation, {
      version: 1,
      roomId: invitation.roomId,
      type: "preview",
      invite: invitation.invite,
    });
    this.gate();
    if (reply.type === "error") throw new MultiplayerError(peerError(reply.code));
    if (reply.type !== "preview") throw new MultiplayerError("invalid-message");
    return { name: reply.name, mode: reply.mode, expiresAt: reply.expiresAt, fingerprint: invitation.fingerprint };
  }
  async join(input: { inviteCode: string; password: string; displayName: string; persona: MultiplayerPersona }) {
    return this.controls(async () => {
      this.gate();
      await this.clearFinishedGuest();
      if (this.host || this.guest) throw new MultiplayerError("busy");
      const invitation = decodeMultiplayerInvite(input.inviteCode);
      const preview = await this.preview(input.inviteCode);
      const seatRoom = `${invitation.fingerprint}:${invitation.roomId}`;
      const seatKey = this.seatKeys.get(seatRoom);
      const response = await this.connect(
        invitation,
        {
          version: 1,
          roomId: invitation.roomId,
          type: "join",
          invite: invitation.invite,
          password: input.password,
          displayName: input.displayName,
          persona: input.persona,
        },
        seatKey,
      );
      this.gate();
      if (response.type === "error") throw new MultiplayerError(peerError(response.code));
      if (response.type !== "admission") throw new MultiplayerError("invalid-message");
      // The first admission's token is this Engine's rejoin key for the room; later joins keep presenting it.
      if (!seatKey) {
        this.seatKeys.set(seatRoom, response.session);
        // ponytail: memory only, last 32 rooms. After a guest restart the host removes the old seat first;
        // an unexported local key store is the upgrade if seats must survive that restart.
        if (this.seatKeys.size > 32) this.seatKeys.delete(this.seatKeys.keys().next().value!);
      }
      const chats = createChatsStorage(this.options.db);
      const chat = await chats.create(createChatSchema.parse({ name: preview.name, mode: preview.mode }));
      await chats.patchMetadata(chat!.id, {
        multiplayer: {
          version: 1,
          role: "guest",
          roomId: invitation.roomId,
          hostFingerprint: invitation.fingerprint,
          status: "joined",
        },
        characterSchedules: {},
        conversationStatusOverrides: {},
        conversationSchedulesEnabled: false,
        activeAgentIds: [],
        activeToolIds: [],
        activeLorebookIds: [],
      });
      this.guest = {
        invitation,
        token: response.session,
        localChatId: chat!.id,
        state: { phase: "awaiting-approval", snapshot: null, error: null },
        abort: new AbortController(),
        poll: null,
        expiresAt: Date.now() + MULTIPLAYER_LIMITS.sessionMs,
        admittedSelfId: null,
        lastRevision: -1,
        retryAt: 0,
        pollFailures: 0,
      };
      void this.guestState().catch(() => undefined);
      return { localChatId: chat!.id, state: this.guest.state };
    });
  }
  private applyGuestState(guest: Guest, state: MultiplayerGuestState) {
    if (this.guest !== guest || guest.abort.signal.aborted) return;
    if (state.snapshot) {
      if (guest.admittedSelfId && state.snapshot.selfId !== guest.admittedSelfId) {
        guest.state = { phase: "ended", snapshot: null, error: "invalid-message" };
        guest.abort.abort();
        return;
      }
      if (state.snapshot.revision < guest.lastRevision) return;
      guest.admittedSelfId = state.snapshot.selfId;
      guest.lastRevision = state.snapshot.revision;
    }
    const changedPhase = guest.state.phase !== state.phase;
    guest.state = state;
    if (changedPhase) {
      void createChatsStorage(this.options.db)
        .patchMetadata(guest.localChatId, (metadata) => {
          if (this.guest !== guest || guest.state.phase !== state.phase) return {};
          return {
            multiplayer: {
              ...record(metadata.multiplayer),
              status: state.phase === "ended" ? "ended" : state.phase === "reconnecting" ? "disconnected" : "joined",
            },
          };
        })
        .catch((error: unknown) => logger.debug({ err: error }, "[multiplayer] Could not save connection status"));
    }
  }
  private async connect(invitation: MultiplayerInvite, message: MultiplayerPeerRequest, session?: string) {
    this.gate();
    if (this.outbound.size >= 2) throw new MultiplayerError("busy");
    const abort = new AbortController();
    this.outbound.add(abort);
    try {
      return await requestMultiplayerPeer(invitation, message, { session, signal: abort.signal });
    } catch (error) {
      if (record(error).code === "MULTIPLAYER_IDENTITY_CHANGED") throw new MultiplayerError("identity-changed");
      throw error;
    } finally {
      this.outbound.delete(abort);
    }
  }
  async guestState(): Promise<MultiplayerGuestSession | null> {
    this.gate();
    const guest = this.guest;
    if (!guest) return null;
    // One connector poll per Engine even with several UI tabs. Viewers receive only the validated projection.
    if (!guest.poll && guest.state.phase !== "ended" && guest.retryAt <= Date.now())
      guest.poll = (async () => {
        const retryLater = () => {
          guest.pollFailures = Math.min(guest.pollFailures + 1, 6);
          guest.retryAt = Date.now() + Math.min(20_000, 1000 * 2 ** (guest.pollFailures - 1)) + Math.random() * 500;
        };
        try {
          if (guest.expiresAt <= Date.now()) {
            this.applyGuestState(guest, { phase: "ended", snapshot: null, error: "revoked" });
            return;
          }
          const response = await requestMultiplayerPeer(
            guest.invitation,
            {
              version: 1,
              type: "poll",
              roomId: guest.invitation.roomId,
              revision: guest.state.snapshot?.revision ?? 0,
            },
            { session: guest.token, signal: guest.abort.signal },
          );
          this.gate();
          if (response.type === "state") {
            guest.pollFailures = 0;
            guest.retryAt = 0;
            this.applyGuestState(guest, response.state);
          } else if (response.type === "error") {
            retryLater();
            // A closed host listener, or another room now on its address, means this room is over.
            const code = response.code === "invalid-invite" ? "room-ended" : peerError(response.code);
            const ended = ["revoked", "declined", "room-ended"].includes(code);
            this.applyGuestState(guest, {
              phase: ended ? "ended" : "reconnecting",
              snapshot: ended ? null : guest.state.snapshot,
              error: code,
            });
          }
        } catch (error) {
          retryLater();
          this.applyGuestState(
            guest,
            record(error).code === "MULTIPLAYER_IDENTITY_CHANGED"
              ? { phase: "ended", snapshot: null, error: "identity-changed" }
              : { ...guest.state, phase: "reconnecting", error: "disconnected" },
          );
        } finally {
          guest.poll = null;
          this.keepPolling(guest);
        }
      })();
    // Return cached safe state; the pending long poll wakes the next local UI refresh.
    return { localChatId: guest.localChatId, state: guest.state };
  }
  /** A joined Engine keeps its seat whether or not a tab shows the room: the next poll goes
   *  out as each one ends, so the host sees the player as here from the moment they join. */
  private keepPolling(guest: Guest) {
    if (this.guest !== guest || guest.abort.signal.aborted || guest.state.phase === "ended") return;
    const timer = setTimeout(
      () => {
        if (this.guest === guest) void this.guestState().catch(() => undefined);
      },
      Math.max(250, guest.retryAt - Date.now()),
    );
    timer.unref();
  }
  async guestAction(action: MultiplayerAction) {
    this.gate();
    const guest = this.guest;
    if (!guest) throw new MultiplayerError("disconnected");
    // The poll may have heard why it ended before this action could ask.
    if (guest.state.phase === "ended") throw new MultiplayerError(guest.state.error ?? "disconnected");
    const response = await requestMultiplayerPeer(
      guest.invitation,
      { version: 1, type: "action", roomId: guest.invitation.roomId, action },
      { session: guest.token, signal: guest.abort.signal },
    ).catch((error: unknown) => {
      if (record(error).code === "MULTIPLAYER_IDENTITY_CHANGED") {
        this.applyGuestState(guest, { phase: "ended", snapshot: null, error: "identity-changed" });
        throw new MultiplayerError("identity-changed");
      }
      throw error;
    });
    this.gate();
    if (this.guest !== guest) throw new MultiplayerError("disconnected");
    if (response.type === "error") {
      const code = peerError(response.code);
      if (response.state) this.applyGuestState(guest, { ...response.state, error: code });
      throw new MultiplayerError(code);
    }
    if (response.type !== "accepted") throw new MultiplayerError("invalid-message");
    guest.pollFailures = 0;
    guest.retryAt = 0;
    this.applyGuestState(guest, response.state);
    return { localChatId: guest.localChatId, state: guest.state };
  }
  /** With a chat id, leaves only when that chat owns the live session; an old joined chat cannot end a newer one. */
  async leaveGuest(localChatId?: string) {
    const guest = this.guest;
    if (!guest || (localChatId !== undefined && guest.localChatId !== localChatId)) return;
    // Best effort revoke, then always discard local authority; closing remains available offline.
    this.guest = null;
    guest.abort.abort();
    if (this.options.available && this.enabled) {
      const action: MultiplayerAction = {
        type: "leave",
        operationId: newId(),
        sequence: guest.state.snapshot?.nextSequence ?? 0,
      };
      void requestMultiplayerPeer(
        guest.invitation,
        { version: 1, type: "action", roomId: guest.invitation.roomId, action },
        { session: guest.token, signal: AbortSignal.timeout(2_000) },
      ).catch(() => undefined);
    }
    const chats = createChatsStorage(this.options.db);
    await chats.patchMetadata(guest.localChatId, {
      multiplayer: {
        version: 1,
        role: "guest",
        roomId: guest.invitation.roomId,
        hostFingerprint: guest.invitation.fingerprint,
        status: "ended",
      },
    });
    guest.token = "";
  }
  async close() {
    this.enabled = false;
    for (const abort of this.outbound) abort.abort();
    await this.stopHost();
    await this.leaveGuest();
  }
}

export function encodeMultiplayerInvite(invitation: MultiplayerInvite) {
  return `ME1.${bytesToBase64Url(new TextEncoder().encode(JSON.stringify(invitation)))}`;
}
export function decodeMultiplayerInvite(value: string): MultiplayerInvite {
  if (!/^ME1\.[A-Za-z0-9_-]{1,2048}$/u.test(value)) throw new MultiplayerError("invalid-invite");
  let result: MultiplayerInvite;
  try {
    result = parseMultiplayerJson(
      new TextDecoder("utf-8", { fatal: true }).decode(base64ToBytes(value.slice(4))),
      multiplayerInviteSchema,
      1536,
    );
  } catch {
    throw new MultiplayerError("invalid-invite");
  }
  if (Date.parse(result.expiresAt) <= Date.now()) throw new MultiplayerError("expired-invite");
  return result;
}
