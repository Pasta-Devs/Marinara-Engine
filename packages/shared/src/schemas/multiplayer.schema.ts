import { z } from "zod";
import { MARINARA_ARCHETYPES, MARINARA_STATS } from "../features/marinara-classes.js";
import { utf8ByteLength } from "../utils/bytes.js";

export const MULTIPLAYER_PROTOCOL_VERSION = 1 as const;
export const MULTIPLAYER_LIMITS = {
  messages: 100,
  actionBytes: 16_384,
  sceneBytes: 114_688,
  snapshotBytes: 262_144,
  text: 8_000,
  description: 4_000,
  pollMs: 20_000,
  inviteMs: 30 * 60_000,
  sessionMs: 12 * 60 * 60_000,
} as const;

const id = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/u);
const name = z.string().trim().min(1).max(80);
const text = z.string().max(MULTIPLAYER_LIMITS.text);
const revision = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const mode = z.enum(["conversation", "roleplay", "game"]);

/** Reviewed text only. Never accept card extensions, image URLs or library records. */
export const multiplayerPersonaSchema = z
  .object({
    name,
    description: z.string().max(MULTIPLAYER_LIMITS.description),
    /** The persona's MRPG picks from its Game Mode section (a guest builds their
     *  character as any player would): starting tree, up to two strong stats and one weak one. */
    classic: z
      .object({
        tree: z.enum(MARINARA_ARCHETYPES).optional(),
        strong: z.array(z.enum(MARINARA_STATS)).max(2).optional(),
        weak: z.enum(MARINARA_STATS).optional(),
        built: z.literal(true).optional(),
      })
      .strict()
      .optional(),
    /** The player's character concept for the Game Master, to fit them into the story. */
    concept: z.string().max(MULTIPLAYER_LIMITS.description).optional(),
  })
  .strict();

export const multiplayerCharacterProposalSchema = z
  .object({ name, description: z.string().max(MULTIPLAYER_LIMITS.description), role: z.enum(["character", "gm"]) })
  .strict();

export const multiplayerPlayerSchema = z
  .object({
    id,
    displayName: name,
    personaName: name.nullable(),
    isHost: z.boolean(),
    connected: z.boolean(),
    ready: z.boolean(),
    joinsNextRound: z.boolean(),
    personaChangeRejected: z.boolean().optional(),
  })
  .strict();

export const multiplayerMessageSchema = z
  .object({
    id,
    actorId: id.nullable(),
    actorName: name,
    kind: z.enum(["user", "assistant", "narrator", "event"]),
    text,
    createdAt: z.string().datetime(),
    event: z
      .object({
        type: z.enum(["host-pass", "kick", "pause", "resume", "wordless-turn"]),
        targetName: name.optional(),
      })
      .strict()
      .optional(),
    reactions: z
      .array(z.object({ emoji: z.string().min(1).max(64), by: z.array(name) }).strict())
      .max(12)
      .optional(),
    /** Why a Game reply tells no usable story, for the guest's own notice. Never the reply's raw metadata. */
    brokenTurn: z.enum(["wordless", "refusal", "cut"]).optional(),
  })
  .strict();

export const multiplayerRoundSchema = z
  .object({
    id,
    number: revision,
    phase: z.enum(["collecting", "resolving", "interrupted"]),
    requiredParticipantIds: z.array(id),
    submittedParticipantIds: z.array(id),
    offer: z
      .object({
        id,
        sender: id,
        recipient: id,
        item: z.string().min(1).max(120),
        count: z.number().int().min(1).max(1_000_000),
      })
      .strict()
      .optional(),
    ownSubmission: z
      // Any length: the host's own copy holds the whole result of a fight, which the Game Master reads.
      .object({ revision, text: z.string(), pass: z.boolean(), itemUsed: z.literal(true).optional() })
      .strict()
      .nullable(),
  })
  .strict();

const editVersion = z.string().regex(/^[A-Za-z0-9_-]{43}$/u);
const sheetEntries = z.array(z.string().trim().min(1).max(140)).max(16);
/** The player's editable text. Identity, computed stats and progression stay on the host. */
export const multiplayerGameSheetSchema = z
  .object({
    shortDescription: z.string().max(1600),
    class: z.string().max(100),
    abilities: sheetEntries,
    strengths: sheetEntries,
    weaknesses: sheetEntries,
  })
  .strict()
  .refine((sheet) => utf8ByteLength(JSON.stringify(sheet)) <= 12_000);
export type MultiplayerGameSheet = z.infer<typeof multiplayerGameSheetSchema>;

/** Field and choice offsets refer only to this revision of the player's own build. */
const gameBuildValue = z.union([z.number().finite(), z.string().max(800)]);
export const multiplayerGameProgressionSchema = z
  .object({
    version: editVersion,
    level: z.number().int().optional(),
    xp: z.number().int().optional(),
    fields: z
      .array(
        z
          .object({
            kind: z.enum(["tree", "class", "row", "skill", "companion", "weapon", "armor", "accessory", "ruleset"]),
            label: z.string().max(160).optional(),
            value: gameBuildValue,
            multiline: z.literal(true).optional(),
            integer: z.literal(true).optional(),
            choices: z.array(z.string().max(160)).min(1).max(512).optional(),
            min: z.number().finite().optional(),
            max: z.number().finite().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(128),
  })
  .strict()
  .refine((value) => utf8ByteLength(JSON.stringify(value)) <= 48_000);
export type MultiplayerGameProgression = z.infer<typeof multiplayerGameProgressionSchema>;
const usePick = {
  more: z.number().int().min(1).max(16).optional(),
  lasts: z.number().int().min(1).max(8).optional(),
};

/** References are offsets into the discovered points, never internal node or story location IDs. */
const mapIndex = z.number().int().min(0).max(143);
export const multiplayerQteSchema = z
  .object({
    actions: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(160)
          .regex(/^[^[\]\r\n]+$/u),
      )
      .min(1)
      .max(8),
    timer: z.number().int().min(1).max(120),
  })
  .strict();
const multiplayerMapSchema = z
  .object({
    type: z.enum(["grid", "node"]),
    points: z
      .array(
        z
          .object({
            x: z.number().finite().min(0).max(255),
            y: z.number().finite().min(0).max(255),
            label: z.string().min(1).max(120),
            emoji: z.string().max(16),
          })
          .strict(),
      )
      .min(1)
      .max(144),
    party: mapIndex.nullable(),
    edges: z.array(z.tuple([mapIndex, mapIndex])).max(288),
  })
  .strict();

/** Projected Game state only; no raw cards, trackers, widgets, debug output or assets. */
export const multiplayerGameStateSchema = z
  .object({
    state: z.enum(["exploration", "dialogue", "combat", "travel_rest"]),
    location: z.string().max(200).nullable(),
    weather: z.string().max(200).nullable(),
    time: z.string().max(200).nullable(),
    choices: z.array(z.string().min(1).max(300)).max(8),
    /** Only discovered places, visible quest rows and the viewing player's own sheet. */
    adventure: z
      .object({
        date: z.string().max(200).nullable(),
        temperature: z.string().max(200).nullable(),
        character: z.object({ version: editVersion, sheet: multiplayerGameSheetSchema }).strict().optional(),
        progression: multiplayerGameProgressionSchema.optional(),
        places: z.array(z.string().min(1).max(120)).max(32),
        map: multiplayerMapSchema.optional(),
        qte: multiplayerQteSchema.optional(),
        quests: z
          .array(
            z
              .object({
                name: z.string().min(1).max(120),
                completed: z.boolean(),
                objectives: z
                  .array(z.object({ text: z.string().min(1).max(200), completed: z.boolean() }).strict())
                  .max(8),
              })
              .strict(),
          )
          .max(12),
        sheet: z
          .object({
            className: z.string().max(80),
            level: z.number().int().min(1).max(1000).optional(),
            abilities: z.array(z.string().min(1).max(100)).max(16),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    rolls: z
      .array(
        z
          .object({ label: z.string().min(1).max(100), total: z.number().finite().min(-1_000_000).max(1_000_000) })
          .strict(),
      )
      .max(12),
    trackers: z.array(
      z
        .object({
          ownerId: id,
          name,
          values: z.array(z.object({ label: z.string().min(1).max(80), value: z.string().max(80) }).strict()).max(16),
        })
        .strict(),
    ),
    /** The viewer's own checks in the latest reply (each player sees their roll). */
    ownRolls: z
      .array(
        z
          .object({
            skill: z.string().min(1).max(100),
            total: z.number().finite().min(-1_000_000).max(1_000_000),
            dc: z.number().finite().min(-1_000_000).max(1_000_000),
            success: z.boolean(),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    /** Guest controls identify a particular revision of an item in the viewer's own bag. */
    bag: z
      .array(
        z
          .object({
            name: z.string().min(1).max(120),
            quantity: z.number().int().min(1).max(1_000_000),
            equipped: z.boolean(),
            control: z
              .object({
                version: editVersion,
                bound: z.boolean(),
                on: z.boolean(),
                gear: z.boolean(),
                inspect: z.literal(true).optional(),
                useOptions: z
                  .array(z.object({ ...usePick, label: z.string().max(160) }).strict())
                  .max(136)
                  .optional(),
                actions: z.array(z.enum(["wear", "bind", "switch", "use"])).max(4),
              })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .max(48)
      .default([]),
  })
  .strict();
export type MultiplayerGameState = z.infer<typeof multiplayerGameStateSchema>;

/** A name the fight gives one of its own things (a combatant, an option): never an object key. */
const fightKey = z
  .string()
  .min(1)
  .max(256)
  .refine((value) => !["__proto__", "constructor", "prototype"].includes(value));
const fightCell = z.object({ x: z.number().int().min(0).max(255), y: z.number().int().min(0).max(255) }).strict();
const fightLine = z.string().min(1).max(300);
const fightLabel = z.string().min(1).max(120);
const fightPick = z.object({ id: fightKey, label: fightLabel }).strict();
const fightCompanions = z.object({ count: z.number().int().min(1).max(20), ids: z.array(fightKey).max(60) }).strict();
const fightSquares = z.array(fightCell).max(400);
const fightDispel = z.object({ casterId: fightKey, actionId: fightKey }).strict();
const fightCut = z.object({ holderId: fightKey, condition: fightKey }).strict();
const fightItemIndex = z.number().int().min(0).max(10_000);
const fightDraw = z.object({ type: z.literal("draw"), unitId: fightKey, item: fightItemIndex }).strict();
const fightAmmo = z
  .object({ type: z.literal("ammo"), unitId: fightKey, weapon: fightItemIndex, stack: fightItemIndex })
  .strict();
const fightStorage = z.object({ holderId: fightKey, item: z.number().int().min(0).max(500).optional() }).strict();

/**
 * A shared room's fight as one player sees it: only what the board shows, copied field by
 * field from the host's own view of the fight for that player. Their own party members' menu is in it
 * while one of them is to act; nobody else's is.
 */
export const multiplayerFightSchema = z
  .object({
    style: z.enum(["classic", "tactical", "ruleset"]).optional(),
    anchor: fightKey,
    id: fightKey,
    instanceId: fightKey,
    revision,
    round: z.number().int().min(0).max(100_000),
    over: z.boolean(),
    actorId: fightKey.nullable(),
    /** The player the fight waits on, when it is not the one viewing. */
    waitingOn: name.nullable(),
    combatants: z
      .array(
        z
          .object({
            id: fightKey,
            name,
            side: z.enum(["party", "enemy"]),
            health: z
              .object({
                value: z.number().finite().min(-1_000_000).max(1_000_000),
                max: z.number().finite().min(0).max(1_000_000),
              })
              .strict(),
            down: z.boolean(),
            defeated: z.boolean(),
            conditions: z.array(z.string().min(1).max(80)).max(8),
            /** The room player who plays this party member, by display name. */
            player: name.nullable(),
            mine: z.boolean(),
            controller: z.enum(["manual", "ai"]).nullable(),
            x: z.number().int().min(0).max(255).optional(),
            y: z.number().int().min(0).max(255).optional(),
          })
          .strict(),
      )
      .max(60),
    grid: z
      .object({
        width: z.number().int().min(1).max(64),
        height: z.number().int().min(1).max(64),
        tiles: z.array(z.array(z.string().max(24)).max(64)).max(64),
      })
      .strict()
      .nullable(),
    /** What one of the viewer's own party members may do now: their turn, or a moment that asks them. */
    options: z
      .array(
        z
          .object({
            id: fightKey,
            label: z.string().min(1).max(120),
            /** none: done as chosen; targets: pick up to `count` of `targetIds`; cell: a place from `cells`. */
            pick: z.enum(["none", "targets", "cell"]),
            count: z.number().int().min(0).max(20),
            targetIds: z.array(fightKey).max(60),
            cells: z.array(fightCell).max(400),
            /** A cell from `cells` is where it walks to (`to`), else where it is aimed (`at`). */
            moves: z.boolean(),
            /** A Classic or Tactical option is chosen by index from its actor's server menu. */
            action: z
              .enum(["begin", "attack", "defend", "wait", "skill", "move", "pass", "ammo", "channel"])
              .optional(),
            wall: z.object({ ring: z.boolean(), ringOnly: z.boolean(), sided: z.boolean() }).strict().optional(),
            copies: z.number().int().min(2).max(10).optional(),
            sections: fightSquares.optional(),
            carries: fightCompanions.optional(),
            designates: fightCompanions.optional(),
            leaves: z.boolean().optional(),
            destinations: z
              .array(z.object({ id: fightKey, cells: fightSquares }).strict())
              .max(60)
              .optional(),
            rises: z.number().int().min(1).max(100).optional(),
            amount: z.number().int().min(1).max(1000).optional(),
            payWith: z
              .array(fightPick.extend({ count: z.number().int().min(0).max(20).optional() }))
              .max(32)
              .optional(),
            upcastOnly: z.boolean().optional(),
            styles: z.array(fightPick).max(32).optional(),
            modes: z
              .array(fightPick.extend({ count: z.number().int().min(0).max(20) }))
              .max(32)
              .optional(),
            alters: z
              .array(
                fightPick.extend({
                  twins: z.boolean(),
                  spares: z.number().int().min(0).max(20),
                  heightens: z.boolean(),
                }),
              )
              .max(32)
              .optional(),
            alterNeeded: fightKey.optional(),
            kinds: z.array(fightPick).max(40).optional(),
            kindsOne: z.boolean().optional(),
            dispels: z
              .array(fightDispel.extend({ label: fightLabel }))
              .max(40)
              .optional(),
            cuts: z
              .array(fightCut.extend({ label: fightLabel }))
              .max(40)
              .optional(),
            storage: z
              .array(fightStorage.extend({ label: fightLabel }))
              .max(40)
              .optional(),
            ends: z
              .array(fightPick.extend({ targetId: fightKey }))
              .max(60)
              .optional(),
          })
          .strict(),
      )
      .max(60),
    /** Available weapon and ammunition changes for the acting player's own character. */
    hands: z
      .array(
        z.discriminatedUnion("type", [
          fightDraw.extend({ label: fightLabel }),
          fightAmmo.extend({ label: fightLabel }),
        ]),
      )
      .max(60)
      .optional(),
    /** What the moment asks, while one of the viewer's party members is asked to answer it. */
    prompt: z.string().max(300).nullable(),
    deploy: z
      .object({ unitIds: z.array(fightKey).max(20), cells: z.array(fightCell).max(400) })
      .strict()
      .nullable(),
    log: z.array(fightLine).max(16),
  })
  .strict();
export type MultiplayerFight = z.infer<typeof multiplayerFightSchema>;

/** What a guest may ask of their own party members in a fight. The host's fight checks every part of it. */
export const multiplayerFightCommandSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("ruleset"),
      optionId: fightKey,
      targetIds: z.array(fightKey).max(20),
      to: fightCell.optional(),
      at: fightCell.optional(),
      toward: fightCell.optional(),
      wall: fightCell.optional(),
      ring: z.boolean().optional(),
      side: z.enum(["near", "far"]).optional(),
      also: z.array(fightCell).max(9).optional(),
      amount: z.number().int().min(1).max(1000).optional(),
      rises: z.number().int().min(0).max(100).optional(),
      payWith: fightKey.optional(),
      style: fightKey.optional(),
      mode: fightKey.optional(),
      alters: z.array(fightKey).max(8).optional(),
      carries: z.array(fightKey).max(8).optional(),
      designates: z.array(fightKey).max(20).optional(),
      spares: z.array(fightKey).max(20).optional(),
      heightens: fightKey.optional(),
      kinds: z.array(fightKey).max(40).optional(),
      dispel: fightDispel.optional(),
      cut: fightCut.optional(),
      storesIn: fightStorage.optional(),
      ends: z.array(fightKey).max(16).optional(),
    })
    .strict(),
  fightDraw,
  fightAmmo,
  z.object({ type: z.literal("choose"), candidateId: fightKey }).strict(),
  z.object({ type: z.literal("deploy"), unitId: fightKey, to: fightCell }).strict(),
  z.object({ type: z.literal("control"), unitId: fightKey, controller: z.enum(["manual", "ai"]) }).strict(),
]);
export type MultiplayerFightCommand = z.infer<typeof multiplayerFightCommandSchema>;

// Only raw RGB pixels or unsigned 8-bit mono samples cross a room. No container,
// metadata, resource locator or codec from another device reaches a player.
const samples = (bytes: number) =>
  z
    .string()
    .length(Math.ceil(bytes / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/u)
    .refine((value) => (value.length / 4) * 3 - (value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0) === bytes);
export const multiplayerSceneSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("image"), data: samples(224 * 126 * 3) }).strict(),
  z.object({ kind: z.literal("clip"), data: samples(72 * 40 * 3 * 9) }).strict(),
  z.object({ kind: z.literal("sound"), data: samples(16_000 * 5) }).strict(),
]);
export type MultiplayerScene = z.infer<typeof multiplayerSceneSchema>;

export const multiplayerSnapshotSchema = z
  .object({
    version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
    roomId: id,
    revision,
    name,
    mode,
    selfId: id,
    nextSequence: revision,
    status: z.enum(["lobby", "active", "paused", "ended"]),
    generation: z.enum(["idle", "running", "failed"]),
    scene: z
      .object({
        guests: z.boolean(),
        current: z.object({ id, sender: id, media: multiplayerSceneSchema }).strict().nullable(),
      })
      .strict()
      .optional(),
    usage: z
      .object({
        generations: revision,
        maxGenerations: z.number().int().min(1).max(1000),
        automaticReplies: z.boolean(),
      })
      .strict(),
    players: z.array(multiplayerPlayerSchema),
    characters: z.array(z.object({ id, name, role: z.enum(["character", "gm"]) }).strict()),
    messages: z.array(multiplayerMessageSchema).max(MULTIPLAYER_LIMITS.messages),
    round: multiplayerRoundSchema.nullable(),
    game: multiplayerGameStateSchema.nullable().optional(),
    suggestions: z.array(z.string().min(1).max(300)).max(8).optional(),
    fight: multiplayerFightSchema.nullable().optional(),
  })
  .strict();

const operation = { operationId: id, sequence: revision };
const gameEdit = { ...operation, roundId: id, version: editVersion };
const itemCount = z.number().int().min(1).max(1_000_000);
export const multiplayerActionSchema = z.discriminatedUnion("type", [
  z.object({ ...operation, type: z.literal("message"), text: text.trim().min(1) }).strict(),
  z
    .object({
      ...operation,
      type: z.literal("submit-action"),
      roundId: id,
      submissionRevision: revision,
      text: text.trim().min(1),
    })
    .strict(),
  z.object({ ...operation, type: z.literal("pass"), roundId: id, submissionRevision: revision }).strict(),
  z
    .object({
      ...gameEdit,
      type: z.literal("game-build"),
      field: z.number().int().min(0).max(127),
      value: gameBuildValue,
    })
    .strict(),
  z.object({ ...gameEdit, type: z.literal("edit-sheet"), sheet: multiplayerGameSheetSchema }).strict(),
  z
    .object({
      ...gameEdit,
      type: z.literal("game-item"),
      command: z.discriminatedUnion("op", [
        z.object({ op: z.enum(["equip", "unequip", "bind", "unbind"]) }).strict(),
        z.object({ op: z.literal("use"), ...usePick }).strict(),
        z.object({ op: z.literal("switch"), on: z.boolean() }).strict(),
        z.object({ op: z.literal("split"), size: itemCount }).strict(),
        z.object({ op: z.literal("rename"), name: z.string().trim().min(1).max(120) }).strict(),
        z.object({ op: z.literal("give"), recipientId: id, count: itemCount }).strict(),
      ]),
    })
    .strict(),
  z
    .object({
      ...operation,
      type: z.literal("share-scene"),
      replaces: id.nullable(),
      media: multiplayerSceneSchema.nullable(),
    })
    .strict(),
  z.object({ ...operation, type: z.literal("scene-access"), guests: z.boolean() }).strict(),
  z.object({ ...gameEdit, type: z.literal("gear-offer"), recipientId: id, count: itemCount }).strict(),
  z.object({ ...operation, type: z.literal("gear-response"), roundId: id, offerId: id, accept: z.boolean() }).strict(),
  z.object({ ...operation, type: z.literal("request-response") }).strict(),
  z.object({ ...operation, type: z.literal("set-persona"), persona: multiplayerPersonaSchema }).strict(),
  z
    .object({ ...operation, type: z.literal("propose-character"), character: multiplayerCharacterProposalSchema })
    .strict(),
  z.object({ ...operation, type: z.literal("leave") }).strict(),
  z
    .object({
      ...operation,
      type: z.literal("fight-command"),
      fight: z.object({ anchor: fightKey, id: fightKey, instanceId: fightKey, revision }).strict(),
      command: multiplayerFightCommandSchema,
    })
    .strict(),
]);

export const multiplayerErrorCodeSchema = z.enum([
  "disabled",
  "unavailable",
  "invalid-invite",
  "expired-invite",
  "identity-changed",
  "identity-conflict",
  "incompatible-version",
  "wrong-password",
  "room-full",
  "snapshot-too-large",
  "rate-limited",
  "awaiting-approval",
  "declined",
  "revoked",
  "room-ended",
  "disconnected",
  "invalid-message",
  "stale-action",
  "missing-reply",
  "busy",
  "restricted-command",
  "generation-failed",
]);

export const multiplayerGuestStateSchema = z
  .object({
    phase: z.enum(["awaiting-approval", "connected", "reconnecting", "ended"]),
    snapshot: multiplayerSnapshotSchema.nullable(),
    error: multiplayerErrorCodeSchema.nullable(),
  })
  .strict();

export const multiplayerInviteSchema = z
  .object({
    version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
    origin: z
      .string()
      .max(256)
      .url()
      .refine((value) => {
        try {
          const url = new URL(value);
          return (
            url.protocol === "https:" &&
            url.port !== "0" &&
            !url.username &&
            !url.password &&
            url.pathname === "/" &&
            !url.search &&
            !url.hash
          );
        } catch {
          return false;
        }
      }),
    roomId: id,
    invite: z.string().regex(/^[A-Za-z0-9_-]{43}$/u),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/u),
    expiresAt: z.string().datetime(),
  })
  .strict();

/** Bound bytes before JSON.parse and validate the result with its exact schema. */
export function parseMultiplayerJson<T>(input: string, schema: z.ZodType<T>, maximumBytes: number): T {
  if (input.length > maximumBytes || new TextEncoder().encode(input).byteLength > maximumBytes) {
    throw new Error("Multiplayer message exceeds the size limit");
  }
  return schema.parse(JSON.parse(input));
}

export function multiplayerActionLimit(action: { type?: unknown }) {
  return action?.type === "share-scene" ? MULTIPLAYER_LIMITS.sceneBytes : MULTIPLAYER_LIMITS.actionBytes;
}

export type MultiplayerPersona = z.infer<typeof multiplayerPersonaSchema>;
export type MultiplayerPlayer = z.infer<typeof multiplayerPlayerSchema>;
export type MultiplayerMessage = z.infer<typeof multiplayerMessageSchema>;
export type MultiplayerSnapshot = z.infer<typeof multiplayerSnapshotSchema>;
export type MultiplayerAction = z.infer<typeof multiplayerActionSchema>;
export type MultiplayerGuestState = z.infer<typeof multiplayerGuestStateSchema>;
export type MultiplayerErrorCode = z.infer<typeof multiplayerErrorCodeSchema>;
export type MultiplayerInvite = z.infer<typeof multiplayerInviteSchema>;

const peerBase = { version: z.literal(MULTIPLAYER_PROTOCOL_VERSION), roomId: id };
const secret = z.string().regex(/^[A-Za-z0-9_-]{43}$/u);
export const multiplayerPeerRequestSchema = z.discriminatedUnion("type", [
  z.object({ ...peerBase, type: z.literal("preview"), invite: secret }).strict(),
  z
    .object({
      ...peerBase,
      type: z.literal("join"),
      invite: secret,
      password: z.string().min(12).max(128),
      displayName: name,
      persona: multiplayerPersonaSchema,
    })
    .strict(),
  z.object({ ...peerBase, type: z.literal("poll"), revision }).strict(),
  z.object({ ...peerBase, type: z.literal("action"), action: multiplayerActionSchema }).strict(),
]);

export const multiplayerPeerResponseSchema = z.discriminatedUnion("type", [
  z
    .object({
      ...peerBase,
      type: z.literal("preview"),
      name,
      mode,
      expiresAt: z.string().datetime(),
    })
    .strict(),
  z
    .object({
      version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
      type: z.literal("admission"),
      session: secret,
    })
    .strict(),
  z
    .object({
      version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
      type: z.literal("state"),
      state: multiplayerGuestStateSchema,
    })
    .strict(),
  z
    .object({
      version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
      type: z.literal("accepted"),
      operationId: id,
      state: multiplayerGuestStateSchema,
    })
    .strict(),
  z
    .object({
      version: z.literal(MULTIPLAYER_PROTOCOL_VERSION),
      type: z.literal("error"),
      code: multiplayerErrorCodeSchema,
      state: multiplayerGuestStateSchema.optional(),
    })
    .strict(),
]);

export type MultiplayerPeerRequest = z.infer<typeof multiplayerPeerRequestSchema>;
export type MultiplayerPeerResponse = z.infer<typeof multiplayerPeerResponseSchema>;

// Request bodies of the host's own authenticated controls (server: multiplayer.routes.ts).
export const multiplayerIdSchema = id;
const multiplayerIdentityShape = {
  displayName: z.string().trim().min(1).max(80),
  persona: multiplayerPersonaSchema,
};
const multiplayerInvitationShape = { inviteCode: z.string().max(2052) };
const multiplayerPasswordSchema = z
  .string()
  .min(12)
  .max(128)
  .refine((value) => value.trim().length >= 12);

export const multiplayerSettingsBodySchema = z.object({ enabled: z.boolean(), consent: z.literal(true) }).strict();

export const multiplayerPrepareBodySchema = z.union([
  z.object({ chatId: id }).strict(),
  z
    .object({
      mode: z.enum(["conversation", "roleplay", "game"]),
      name: z.string().trim().min(1).max(80),
    })
    .strict(),
]);

export const multiplayerHostBodySchema = z
  .object({
    chatId: id,
    publicOrigin: multiplayerInviteSchema.shape.origin,
    password: multiplayerPasswordSchema,
    ...multiplayerIdentityShape,
    consent: z.literal(true),
  })
  .strict();

export const multiplayerPreviewBodySchema = z.object(multiplayerInvitationShape).strict();

export const multiplayerJoinBodySchema = z
  .object({
    ...multiplayerInvitationShape,
    password: multiplayerPasswordSchema,
    ...multiplayerIdentityShape,
    consent: z.literal(true),
  })
  .strict();

export const multiplayerLeaveGuestQuerySchema = z.object({ chatId: id.optional() }).strict();
export type MultiplayerPreviewBody = z.input<typeof multiplayerPreviewBodySchema>;
