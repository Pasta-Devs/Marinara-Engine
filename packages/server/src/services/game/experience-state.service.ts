// Game: an Experience's saved state (#10605): one save per anchor message, read, written, cleared, exported and
// imported, with the writes of one chat taken one at a time.
import { parseMeta } from "./game-chat-records.js";
import {
  GAME_EXPERIENCE_ID_MAX_CHARS,
  GAME_EXPERIENCE_ID_PATTERN,
  MAX_EXPERIENCE_STATE_CHARS,
  gameRouteExperienceStateBodySchema,
  gameRouteExperienceStateImportSchema,
} from "@marinara-engine/shared";
import { createChatsStorage } from "../storage/chats.storage.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { createGameEngineStateStorage } from "../storage/game-engine-state.storage.js";
import { resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { logger } from "../../lib/logger.js";
import { z } from "zod";
import { IMPORTED_GAME_ENGINE_ANCHOR_PREFIX } from "../../db/file-backed-store.js";
import type { DB } from "../../db/connection.js";

/** Newest per-anchor experience saves kept per chat (#5102): swipe-back rewind only targets
 *  recent anchors and checkpoint restore reads the blob captured in the checkpoint row, so
 *  older rows are unreachable — pruning them bounds the chat's game_engine_state shard. */
export const EXPERIENCE_STATE_KEEP_ANCHORS = 100;

// Experience state (#5102)
// Host-owned access to game_engine_state for the chat's stamped game-surface
// Experience. Packages cannot reach this table any other way (their sanctioned
// route registrar is privileged-only, unusable off loopback), so their world
// state used to live in chat metadata — a whole-blob store no engine seam
// rewinds. Rows here ride every lifecycle seam for free: swipe delete and
// re-index, message/chat prunes, branch re-anchoring, and checkpoint restore
// (the #5077 clone copies gameType verbatim, and resolveVisibleGameStateAnchor
// honors the checkpoint_restore anchor, so a restored Experience world becomes
// visible exactly like a restored turn-game).
//
// Scoping: rows use gameType "experience:<gameExperienceId>" and every read is
// filtered to that namespace, so an Experience can only ever observe its own
// chat's experience rows — never turn-game rows, never another Experience's.
// (The reverse direction lives in the turn-game runner, whose reads and wipes
// exclude the experience namespace.) The stamp is only honored on game-mode
// chats: gameExperienceId is set once by game creation, and refusing other
// modes keeps a metadata-patched stamp on a Conversation chat from ever
// colliding with turn-game flows.
// The stamp is re-validated on every read with the same shape rule the game-setup
// schema enforces at stamping: the metadata PATCH route merges arbitrary keys, and a
// malformed id (e.g. one containing a newline) must never reach the gameType
// namespace, where it could slip past the turn-game runner's excludePrefix scope.
export const resolveExperienceStateGameType = (chat: { mode?: string | null; metadata?: unknown }): string | null => {
  if (chat.mode !== "game") return null;
  const id = parseMeta(chat.metadata).gameExperienceId;
  if (typeof id !== "string" || id.length > GAME_EXPERIENCE_ID_MAX_CHARS || !GAME_EXPERIENCE_ID_PATTERN.test(id)) {
    return null;
  }
  return `experience:${id}`;
};

/**
 * The millisecond an experience-state write should be stamped with, given the namespace's
 * current newest row (#5405): the wall clock, or one past the newest row when the clock has
 * not moved past it yet. Every writer in the GET/PUT/import route family goes through here,
 * inside the write lock, so no two of THEIR rows can ever share a createdAt — see
 * CreateGameEngineStateInput.createdAt for why a tie is unsafe (neither tie-break the store
 * can apply returns the newest write). The checkpoint-restore clone also stamps through this
 * helper but does not yet hold the write lock, so a tie with an in-flight save remains
 * possible in that one narrow window (closed by #5406, which locks the restore block).
 * A bulk writer adds its row index to the returned base so the whole batch stays strictly
 * increasing.
 */
/** The unified unreadable-row payload every read surface in this family emits
 * (single-row GET and the export alike): `stateUnparseable: true` is the always-truthy
 * discriminator (rawState can legitimately be ""), rawState is the stored value as a
 * STRING whatever shape the disk held, and the cap is the PUT's own ceiling. */
const unreadableStatePayload = (
  value: unknown,
): { stateUnparseable: true; rawState: string; rawStateTruncated: boolean } => {
  const raw = typeof value === "string" ? value : (JSON.stringify(value) ?? "undefined");
  const rawStateTruncated = raw.length > MAX_EXPERIENCE_STATE_CHARS;
  return {
    stateUnparseable: true,
    rawState: rawStateTruncated ? raw.slice(0, MAX_EXPERIENCE_STATE_CHARS) : raw,
    rawStateTruncated,
  };
};

export const experienceStateStampBase = (newest: { createdAt: string } | null): number => {
  const newestMs = newest ? Date.parse(newest.createdAt) : Number.NaN;
  // An unparseable stored stamp cannot order anything; fall back to the clock rather than NaN.
  return Number.isFinite(newestMs) ? Math.max(Date.now(), newestMs + 1) : Date.now();
};

/** The anchor an imported row is actually stored at. Only ids that name a message of THIS
 *  chat survive verbatim; see the cascade note above the schema for why the rest must not. */
const resolveImportAnchor = (messageId: string, chatMessageIds: ReadonlySet<string>): string => {
  // The "" live anchor is a sentinel, not an id: no message can ever carry it, so no cascade
  // can match it, and keeping it preserves a pre-narration save across a same-chat round trip.
  // A CROSS-chat import at "" does overwrite the destination's own "" row — accepted, because
  // that row is only reachable before the chat's first assistant message and replacing it is
  // the intended restore semantic; the cascade argument alone would not justify the pass-through.
  if (messageId === "") return messageId;
  // Already synthetic (re-importing an export OF an import). Re-prefixing would mint a second
  // anchor for the same save and duplicate the campaign instead of replacing it.
  if (messageId.startsWith(IMPORTED_GAME_ENGINE_ANCHOR_PREFIX)) return messageId;
  if (chatMessageIds.has(messageId)) return messageId;
  return `${IMPORTED_GAME_ENGINE_ANCHOR_PREFIX}${messageId}`;
};

export function createExperienceState(db: DB) {
  // Saves within one chat are serialized through a promise tail: create() is a
  // delete-then-insert across an await, so two overlapping PUTs could otherwise
  // leave two rows at one anchor (and the store's stable createdAt tiebreak
  // would let the OLDER one win reads).
  const experienceStateWriteTails = new Map<string, Promise<unknown>>();

  const withExperienceStateWriteLock = async <T>(chatId: string, task: () => Promise<T>): Promise<T> => {
    const previous = experienceStateWriteTails.get(chatId) ?? Promise.resolve();
    const run = previous.then(task, task);
    const tail = run.catch(() => undefined);
    experienceStateWriteTails.set(chatId, tail);
    void tail.finally(() => {
      if (experienceStateWriteTails.get(chatId) === tail) experienceStateWriteTails.delete(chatId);
    });
    return run;
  };

  const readExperienceState = async (chatId: string) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    const storage = createGameEngineStateStorage(db);
    const messages = await chats.listMessages(chatId);
    const anchor = resolveVisibleGameStateAnchor(messages);
    // Anchor-first so swiping BACK to an anchored message (or a checkpoint
    // restore) rewinds the world the reader sees, mirroring turn-game
    // resolution. A brand-new swipe/anchor with no row of its own falls back to
    // the latest committed save — the world continues rather than resetting.
    const row = await storage.getForGeneration(chatId, { visibleAnchor: anchor, gameType });
    if (!row)
      return {
        exists: false,
        state: null,
        schemaVersion: null,
        anchor: null,
        committed: false,
        writeOrdinal: null,
        createdAt: null,
      };

    let state: unknown = null;
    // Set ONLY when the stored value is unreadable — `stateUnparseable: true` is the
    // corruption signal (always truthy, unlike `rawState`, which can legitimately be
    // an empty string). It keeps a corrupt row distinguishable from a legitimately
    // stored null: the PUT always stores JSON.stringify output, so a stored null is
    // the four-character string "null", never a missing or non-string column.
    let corrupt: { stateUnparseable: true; rawState: string; rawStateTruncated: boolean } | null = null;
    // The catch below exists because the stored value may not be what its type says —
    // so nothing in this block may re-assume it is a string. A missing key reads back
    // as null through the store's default path, and a hand-repaired shard can hold a
    // real object; both are corruption, and both must yield a 200 with a STRING
    // rawState rather than a 500 or a shape surprise.
    const storedIsString = typeof row.state === "string";
    if (!storedIsString) {
      logger.error("Non-string experience state on disk for chat %s (%s)", chatId, gameType);
      corrupt = unreadableStatePayload(row.state);
    } else {
      try {
        state = JSON.parse(row.state);
      } catch (err) {
        // On-disk corruption; surface an empty save rather than a 500. Hand the
        // unparseable text back (#5407): the package's own repair is a replacing PUT,
        // so without this the damaged bytes are destroyed unseen; with it a package
        // can preserve a bounded excerpt (a few KB in metadata, or a bug-report copy)
        // before repairing — the full blob does not belong in hot chat metadata.
        logger.error(err, "Unparseable experience state for chat %s (%s)", chatId, gameType);
        corrupt = unreadableStatePayload(row.state);
      }
    }
    return {
      exists: true,
      state,
      ...(corrupt ?? {}),
      schemaVersion: row.schemaVersion,
      anchor: { messageId: row.messageId, swipeIndex: row.swipeIndex },
      // False when the returned row is a fallback rather than the visible anchor's own
      // save (a brand-new swipe, or an anchor whose row was pruned): the world shown is
      // the latest save, not one written at what the reader is looking at. A package
      // that would rather refuse than continue a mismatched world can check this.
      anchorMatched: !!anchor && row.messageId === anchor.messageId && row.swipeIndex === anchor.swipeIndex,
      committed: row.committed === 1,
      // #5406: the returned ROW's ordinal, not the chat's high-water mark — swiping back must
      // surface the ordinal of the save the reader is actually looking at. Compare it against
      // `metadata.metadataWriteOrdinals["<your key>"]`: the higher value is the later write,
      // which is the whole boot-time "which store is newer" decision in one line. Null on rows
      // written before #5406 (and on clones of them); treat null as "unorderable" and fall back
      // to whatever conservative rule the package used before.
      writeOrdinal: row.writeOrdinal,
      createdAt: row.createdAt,
    };
  };

  const saveExperienceState = async (chatId: string, body: z.infer<typeof gameRouteExperienceStateBodySchema>) => {
    const serialized = JSON.stringify(body.state);
    if (serialized === undefined) {
      return new GameRouteRefusal(422, { error: "state must be a JSON-serializable value" });
    }
    if (serialized.length > MAX_EXPERIENCE_STATE_CHARS) {
      return new GameRouteRefusal(422, {
        error: `state must serialize to at most ${MAX_EXPERIENCE_STATE_CHARS} characters`,
      });
    }

    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it cannot store experience state",
      });
    }

    // Anchor to the currently-visible message ("" live anchor before the first
    // one exists, like a turn-game's opening deal). storage.create replaces any
    // prior row of this gameType for the SAME anchor and inserts a fresh row
    // otherwise, so each narration turn keeps its own snapshot — the history
    // swipe-back rewind recovers. Checkpoint restore does NOT depend on these
    // rows: checkpoints capture the state blob by value at create time. Older
    // anchors beyond the newest EXPERIENCE_STATE_KEEP_ANCHORS are pruned so a
    // long campaign cannot balloon the chat's sharded table (every save
    // re-serializes the chat's whole game_engine_state shard).
    return withExperienceStateWriteLock(chatId, async () => {
      const messages = await chats.listMessages(chatId);
      const anchor = resolveVisibleGameStateAnchor(messages) ?? { messageId: "", swipeIndex: 0 };
      const storage = createGameEngineStateStorage(db);
      // #5406: allocate the shared per-chat ordinal INSIDE this write lock, so the value the
      // response reports is the one the row carries and two overlapping saves can never
      // report the same number. The allocator takes the metadata patch queue on top of this
      // lock (never the reverse), which is what serializes it against a metadata PATCH
      // allocating at the same moment. Null only if the chat vanished between the lookup
      // above and here; the save still lands, just unorderable.
      const writeOrdinal = await chats.allocateWriteOrdinal(chatId);
      const id = await storage.create({
        chatId: chatId,
        messageId: anchor.messageId,
        swipeIndex: anchor.swipeIndex,
        gameType,
        schemaVersion: body.schemaVersion,
        state: serialized,
        committed: body.committed,
        writeOrdinal,
        // Strictly newer than the namespace's current newest, not just now() (#5405). Two
        // saves inside the same millisecond — a package saving twice in one narration turn,
        // or a scripted loop — otherwise TIE on createdAt, and a tie is not resolved in
        // favor of the newer write: in-process the FIRST-inserted row wins the desc read,
        // and after a shard reload the LOWEST row id does. Reading the newest inside the
        // write lock and stepping past it keeps every save's recency unambiguous, which is
        // what makes the export's "oldest write first" ordering real.
        createdAt: new Date(experienceStateStampBase(await storage.getLatest(chatId, gameType))).toISOString(),
      });
      await storage.pruneToNewestAnchors(chatId, gameType, EXPERIENCE_STATE_KEEP_ANCHORS);
      return { ok: true, id, anchor, writeOrdinal };
    });
  };

  // Removes every row of this chat's experience namespace. Turn-game rows and any
  // other writer's rows in the same chat are untouched (the delete is gameType-scoped).
  // Losing these rows does not strand old campaigns: checkpoints capture the world blob
  // by value at create time (engineStateData, #5102/#5077), so a restore still recovers
  // the world even with no surviving per-turn row.
  const deleteExperienceState = async (chatId: string) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    return withExperienceStateWriteLock(chatId, async () => {
      const storage = createGameEngineStateStorage(db);
      // Counted inside the lock so `deleted` is what this call actually removed.
      const doomed = await storage.listForChat(chatId, gameType);
      if (doomed.length > 0) await storage.deleteForChat(chatId, gameType);
      logger.info("Deleted %d experience-state row(s) for chat %s (%s)", doomed.length, chatId, gameType);
      return { ok: true, deleted: doomed.length };
    });
  };

  // Every row of the namespace, oldest write first, so a player can take a campaign
  // off-device. Deliberately unpaginated: the response can reach roughly
  // EXPERIENCE_STATE_KEEP_ANCHORS × MAX_EXPERIENCE_STATE_CHARS (~100 × 256K) of state
  // plus envelope. That is accepted for an explicit, player-triggered export — the
  // alternative (paging a save file) would hand packages a partial-export failure mode
  // for no benefit on a local-first server.
  const exportExperienceState = async (chatId: string) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    // Read under the write lock so a backup is atomic against a concurrent save by
    // construction: without it an export interleaving with the PUT's delete-then-insert could
    // capture the namespace mid-rewrite and miss the anchor being replaced.
    return withExperienceStateWriteLock(chatId, async () => {
      const storage = createGameEngineStateStorage(db);
      const rows = await storage.listForChat(chatId, gameType);
      return {
        rows: rows.map((row) => {
          let state: unknown = null;
          let unreadable: ReturnType<typeof unreadableStatePayload> | null = null;
          // Same discipline as the single-row GET, same discriminator, same payload:
          // nothing here may re-assume the stored value is a string (JSON.parse(null)
          // coerces to "null" and returns null WITHOUT throwing, which would launder a
          // damaged null COLUMN into a legitimate stored null on the very verb that
          // exists to be the backup). An export is the last copy a player may ever
          // have, so unreadable rows carry their raw bytes rather than dropping them.
          if (typeof row.state !== "string") {
            logger.error("Non-string experience state on disk for chat %s (%s)", chatId, gameType);
            unreadable = unreadableStatePayload(row.state);
          } else {
            try {
              state = JSON.parse(row.state);
            } catch (err) {
              logger.error(err, "Unparseable experience state for chat %s (%s)", chatId, gameType);
              unreadable = unreadableStatePayload(row.state);
            }
          }
          return {
            messageId: row.messageId,
            swipeIndex: row.swipeIndex,
            state,
            schemaVersion: row.schemaVersion,
            committed: row.committed === 1,
            createdAt: row.createdAt,
            // Present only on unreadable rows. The import restores an untruncated
            // rawState VERBATIM (the row stays flagged on future reads — a faithful
            // backup restores what was there); a truncated one is skipped and counted.
            ...(unreadable ?? {}),
          };
        }),
      };
    });
  };

  const importExperienceState = async (chatId: string, rawBody: unknown) => {
    // Gate first: a missing chat or a chat with no game-surface Experience is refused
    // before any body work at all, so the reject path costs one chat read instead of a
    // parse plus a per-row serialize of a batch that was never going to be stored.
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return new GameRouteRefusal(409, {
        error: "This chat has no game-surface Experience, so it cannot store experience state",
      });
    }

    // Count-cap before the schema parse: the body limit is sized for full-size saves,
    // so it still admits millions of tiny rows. Rejecting on length first keeps a
    // pathological batch from being validated row by row before it is refused.
    const rawRows = (rawBody as { rows?: unknown } | null | undefined)?.rows;
    if (Array.isArray(rawRows) && rawRows.length > EXPERIENCE_STATE_KEEP_ANCHORS) {
      return new GameRouteRefusal(422, {
        error: `rows must contain at most ${EXPERIENCE_STATE_KEEP_ANCHORS} entries`,
      });
    }
    const body = gameRouteExperienceStateImportSchema.parse(rawBody ?? {});

    // Serialize and bound every row up front so an invalid batch is refused whole
    // instead of half-applied: nothing is written until all of them pass.
    const pending: {
      /** The row's index in the request body, so a rejection names what the caller sent. */
      index: number;
      messageId: string;
      swipeIndex: number;
      state: string;
      schemaVersion: number;
      committed: boolean;
    }[] = [];
    let skipped = 0;
    for (const [index, row] of body.rows.entries()) {
      if (row.stateUnparseable) {
        // The export could not parse this row's stored bytes, so its `state: null` is an
        // absence of data, not data — storing it would launder on-disk corruption into a
        // legitimate empty save. A faithful backup restores `rawState` VERBATIM instead:
        // the row stays flagged on future reads, but nothing is lost and nothing lies.
        // A truncated capture is missing bytes and CANNOT be restored faithfully, so it
        // is skipped and counted rather than stored short.
        if (typeof row.rawState === "string" && !row.rawStateTruncated) {
          pending.push({
            index,
            messageId: row.messageId,
            swipeIndex: row.swipeIndex,
            state: row.rawState,
            schemaVersion: row.schemaVersion,
            committed: row.committed,
          });
        } else {
          skipped += 1;
          logger.warn(
            "Skipping unrestorable unparseable experience-state row %d for chat %s (%s)",
            index,
            chatId,
            gameType,
          );
        }
        continue;
      }
      const serialized = JSON.stringify(row.state);
      if (serialized === undefined) {
        return new GameRouteRefusal(422, { error: `rows[${index}].state must be a JSON-serializable value` });
      }
      if (serialized.length > MAX_EXPERIENCE_STATE_CHARS) {
        return new GameRouteRefusal(422, {
          error: `rows[${index}].state must serialize to at most ${MAX_EXPERIENCE_STATE_CHARS} characters`,
        });
      }
      pending.push({
        index,
        messageId: row.messageId,
        swipeIndex: row.swipeIndex,
        state: serialized,
        schemaVersion: row.schemaVersion,
        committed: row.committed,
      });
    }

    // Resolve every anchor against THIS chat's messages before writing anything (see the
    // cascade note above the schema). Read outside the write lock deliberately: the lock
    // orders experience-state writes and never covers message creation, so holding it here
    // would buy nothing and only lengthen the critical section.
    const chatMessageIds = new Set<string>(
      pending.length > 0 ? (await chats.listMessages(chatId)).map((message) => message.id) : [],
    );
    const resolved = pending.map((row) => ({
      ...row,
      messageId: resolveImportAnchor(row.messageId, chatMessageIds),
    }));

    // Two rows at the same anchor would COLLAPSE: create() replaces any prior row of this
    // gameType at the same (message, swipe), so the later one silently overwrites the
    // earlier and the batch stores fewer saves than it was handed. Refuse the whole batch —
    // the same posture every other bound on this route takes — rather than pick a winner.
    const anchorFirstSeen = new Map<string, number>();
    for (const row of resolved) {
      const key = JSON.stringify([row.messageId, row.swipeIndex]);
      const first = anchorFirstSeen.get(key);
      if (first !== undefined) {
        return new GameRouteRefusal(422, {
          error:
            `rows[${row.index}] and rows[${first}] resolve to the same anchor ` +
            `(messageId ${JSON.stringify(row.messageId)}, swipeIndex ${row.swipeIndex}); ` +
            `every row must have a distinct (messageId, swipeIndex) pair`,
        });
      }
      anchorFirstSeen.set(key, row.index);
    }

    return withExperienceStateWriteLock(chatId, async () => {
      const storage = createGameEngineStateStorage(db);
      // Recency comes from array ORDER, not from the exported createdAt. Honoring a
      // caller-supplied timestamp would let a far-future stamp permanently shadow every
      // later save and skew deleteAfter/getLatestAtOrBefore, so the batch is re-stamped
      // here, FORWARD from a base strictly past everything already in the namespace.
      // Stamping backwards from the base instead would push the batch's earliest rows
      // BEHIND a pre-existing recent row, and the post-write prune below — which keeps the
      // newest anchors — would then delete the import's own oldest saves.
      // Only pre-existing rows at anchors this batch does NOT touch can count as
      // "pruned": replacing the row at an incoming anchor is the intended write
      // (create() is delete-then-insert per anchor), not a cap eviction, so a
      // same-chat re-import must report pruned: 0. Key form matches anchorFirstSeen.
      const incomingAnchors = new Set(resolved.map((row) => JSON.stringify([row.messageId, row.swipeIndex])));
      const evictionCandidateIds = new Set(
        (await storage.listForChat(chatId, gameType))
          .filter((row) => !incomingAnchors.has(JSON.stringify([row.messageId, row.swipeIndex])))
          .map((row) => row.id),
      );
      const base = experienceStateStampBase(await storage.getLatest(chatId, gameType));
      const writtenIds = new Set<string>();
      for (const [index, row] of resolved.entries()) {
        writtenIds.add(
          await storage.create({
            chatId: chatId,
            messageId: row.messageId,
            swipeIndex: row.swipeIndex,
            gameType,
            schemaVersion: row.schemaVersion,
            state: row.state,
            committed: row.committed,
            // #5406: an import is an experience-store write like any other, so each row is
            // allocated a fresh ordinal here (in array order, inside this lock — strictly
            // increasing alongside the createdAt stamps). Leaving these null would make a
            // freshly imported campaign LOSE the boot comparison to the destination chat's
            // stale metadata mirror, resurrecting the pre-import world — the exact clobber
            // the ordinal exists to prevent. The exported writeOrdinal (a foreign chat's
            // counter space) is deliberately never honored, same as the exported createdAt.
            writeOrdinal: await chats.allocateWriteOrdinal(chatId),
            createdAt: new Date(base + index).toISOString(),
          }),
        );
      }
      // Same bound the PUT enforces: an import merged onto a live campaign can push the
      // namespace past the anchor cap.
      await storage.pruneToNewestAnchors(chatId, gameType, EXPERIENCE_STATE_KEEP_ANCHORS);
      // Report survivors, not intentions: the prune runs after the writes, so a response
      // counting what was handed to create() could name rows that no longer exist. Re-read
      // the namespace and count this call's own ids.
      const surviving = await storage.listForChat(chatId, gameType);
      const retained = surviving.reduce((count, row) => count + (writtenIds.has(row.id) ? 1 : 0), 0);
      // Pre-existing rows the merge evicted through the anchor cap. Named in the
      // response because an import onto a full campaign can evict ALL of them, and
      // a success payload that stays silent about that is a lie of omission.
      const survivingCandidates = surviving.reduce(
        (count, row) => count + (evictionCandidateIds.has(row.id) ? 1 : 0),
        0,
      );
      const pruned = evictionCandidateIds.size - survivingCandidates;
      logger.info(
        "Imported %d experience-state row(s) (%d retained, %d pre-existing pruned, %d skipped) for chat %s (%s)",
        writtenIds.size,
        retained,
        pruned,
        skipped,
        chatId,
        gameType,
      );
      return { ok: true, imported: writtenIds.size, retained, pruned, skipped };
    });
  };

  return {
    withExperienceStateWriteLock,
    readExperienceState,
    saveExperienceState,
    deleteExperienceState,
    exportExperienceState,
    importExperienceState,
  };
}
