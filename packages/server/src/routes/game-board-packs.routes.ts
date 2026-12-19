// Routes: board packs (fight-board art slots, Capability API 1.333)
//
// The art fights' boards are drawn with, made in Pixelforge or imported from a file, filed under
// `local/<id>` as creature packs are. A board reads the pack it names, else the library's pack for its
// environment, else the Engine's built-in `board/<environment>` (shipped in src/assets/board-packs, when
// there is one), else none and today's drawing; its props also read the library's props pack, else the
// built-in `board/props`. Icons (1.338) and portraits (1.338) are packs of their own kind, read the same
// way: the library's `icons` or `portraits` pack, else the built-in one. Saving, importing and removing are administrative acts behind
// `requirePrivilegedAccess`.
import { readTextFile } from "../platform/files.js";
import { fileURLToPath } from "../platform/host-path.js";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  ART_PACK_KINDS,
  BOARD_PACK_MAX_BYTES,
  BOARD_PROPS_PACK_ID,
  TACTICAL_ENVIRONMENTS,
  boardBuiltInPackId,
  boardIconIds,
  parseBoardPack,
  type BoardPack,
} from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import {
  BoardPackVersionConflictError,
  createGameBoardPacksStorage,
  ICON_SELECTION,
  iconPreviewHash,
  type GameBoardPackRow,
} from "../services/storage/game-board-packs.storage.js";
import { notFound } from "../utils/not-found.js";
import { localId, removalId } from "./game-tile-packs.routes.js";

const BUILT_IN_DIR = fileURLToPath(new URL("../assets/board-packs/", import.meta.url));
/** A pack saved from the maker is no larger than a share file can be. */
const SAVE_BODY_LIMIT = BOARD_PACK_MAX_BYTES + 16_384;
/** A share file sent as text. */
const IMPORT_BODY_LIMIT = BOARD_PACK_MAX_BYTES * 2 + 16_384;

const packIdSchema = z.string().min(1).max(80);

/** A stored row read back as a pack, under the id it is filed by. */
function packOf(row: GameBoardPackRow): BoardPack | null {
  const read = parseBoardPack(row.definition);
  return read.ok ? { ...read.pack, id: row.packId } : null;
}

/** The Engine's own pack for an environment (`forest`) or for props (`props`), when one is shipped. */
async function builtIn(name: string): Promise<BoardPack | null> {
  if (![...TACTICAL_ENVIRONMENTS, "props", ...ART_PACK_KINDS].includes(name)) return null;
  let text: string;
  try {
    text = await readTextFile(`${BUILT_IN_DIR}${name}.json`);
  } catch {
    return null;
  }
  const read = parseBoardPack(text);
  if (!read.ok) {
    logger.error("[game/board-packs] The built-in %s pack does not read: %s", name, read.issues.join("; "));
    return null;
  }
  return read.pack;
}

export async function gameBoardPacksRoutes(app: FastifyInstance) {
  const store = createGameBoardPacksStorage(app.db);
  const settings = createAppSettingsStorage(app.db);

  /** A pack by id: the library's, or a built-in one named `board/<name>`. */
  const byId = async (id: string): Promise<BoardPack | null> => {
    const row = await store.latestOf(id);
    if (row) return packOf(row);
    return id.startsWith("board/") ? builtIn(id.slice("board/".length)) : null;
  };
  /** Stored packs as read, by row, so /for and /art do not read every pack again on each call. A pack
   *  removed and saved again may come back under the same row id, so its hash is checked too. */
  const read = new Map<string, { sha256: string; pack: BoardPack | null }>();
  const cachedPackOf = (row: GameBoardPackRow) => {
    const known = read.get(row.id);
    if (known && known.sha256 === row.sha256) return known.pack;
    const pack = packOf(row);
    read.set(row.id, { sha256: row.sha256, pack });
    return pack;
  };
  const library = async () => {
    const rows = await store.latest();
    // Drop what a removed or replaced version left behind.
    const live = new Set(rows.map((row) => row.id));
    for (const id of read.keys()) if (!live.has(id)) read.delete(id);
    return rows;
  };
  /** The library's pack for an environment (or props), the first by name, else the built-in one. */
  const forEnvironment = async (environment: string): Promise<BoardPack | null> => {
    for (const row of await library()) {
      const pack = cachedPackOf(row);
      if (pack?.environment === environment) return pack;
    }
    return byId(environment === "props" ? BOARD_PROPS_PACK_ID : boardBuiltInPackId(environment));
  };

  const save = async (
    reply: FastifyReply,
    pack: BoardPack,
    notes: string[],
    source: "board" | "icon-manager" = "board",
  ) => {
    const id = localId(pack.id);
    if (!id) return reply.status(400).send({ error: "The board pack's id is too long." });
    const filed = { ...pack, id };
    try {
      const { status, row } = await store.put(filed, JSON.stringify(filed), source);
      logger.info("[game/board-packs] %s version %d: %s", row.packId, row.version, status);
      return { status, pack: { id: row.packId, version: row.version, name: row.name, tiles: row.tiles }, notes };
    } catch (error) {
      if (error instanceof BoardPackVersionConflictError) {
        return reply.status(409).send({ error: error.message, code: "board_pack_version_conflict" });
      }
      throw error;
    }
  };
  const refuse = (reply: FastifyReply, issues: string[]) =>
    reply.status(400).send({ error: `The board pack is not usable: ${issues.slice(0, 5).join("; ")}` });

  // GET /api/game-tile-packs/boards/for?pack=&environment= — what a board is drawn with: its pack
  // (the one it names, else its environment's), and the props pack; either may be none.
  app.get("/for", async (req) => {
    const { pack, environment } = z
      .object({ pack: packIdSchema.optional(), environment: z.string().max(40).optional() })
      .parse(req.query);
    const named = pack ? await byId(pack) : null;
    const board =
      named ??
      (environment && (TACTICAL_ENVIRONMENTS as readonly string[]).includes(environment)
        ? await forEnvironment(environment)
        : null);
    const props = board?.environment === "props" ? board : await forEnvironment("props");
    return { board, props };
  });

  // An absent choice keeps the original name order. A campaign that names a removed pack
  // gets the letter fallback until it chooses another pack or the same pack is reimported.
  app.get("/art", async (req) => {
    const { kind, pack } = z.object({ kind: z.enum(ART_PACK_KINDS), pack: packIdSchema.optional() }).parse(req.query);
    if (kind === "icons") {
      const id = pack ?? (await settings.get(ICON_SELECTION));
      if (id) {
        const selected = id === "none" ? null : await byId(id);
        return { pack: selected?.environment === kind ? selected : null };
      }
    }
    return { pack: await forEnvironment(kind) };
  });

  // The icon manager uses distinct paths for preview, import and removal. An older host
  // must reject these requests instead of ignoring extra fields on a generic board write.
  app.get("/icons", async (req, reply) => {
    const { id } = z.object({ id: packIdSchema.startsWith("local/") }).parse(req.query);
    const row = await store.latestOf(id);
    const pack = row && cachedPackOf(row);
    if (!row || pack?.environment !== "icons") return notFound(reply, "No such icon pack.");
    return { pack, sha256: iconPreviewHash(row) };
  });

  app.put("/icons", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Default icon pack" })) return;
    const { packId } = z.object({ packId: packIdSchema.nullable() }).parse(req.body);
    const saved = await app.db.transaction(async (tx) => {
      if (packId && packId !== "none") {
        const row = await createGameBoardPacksStorage(tx).latestOf(packId);
        if (!row || cachedPackOf(row)?.environment !== "icons") return false;
      }
      const selection = createAppSettingsStorage(tx);
      if (packId) await selection.set(ICON_SELECTION, packId);
      else await selection.remove(ICON_SELECTION);
      return true;
    });
    if (!saved) return reply.status(400).send({ error: "Choose an installed icon pack." });
    return { iconSelection: packId };
  });

  // GET /api/game-tile-packs/boards/library — the stored packs.
  app.get("/library", async () => ({
    iconSelection: await settings.get(ICON_SELECTION),
    packs: (await library()).map((row) => {
      const pack = cachedPackOf(row);
      return {
        id: row.packId,
        name: row.name,
        version: row.version,
        tiles: row.tiles,
        environment: pack?.environment,
        icons: pack ? boardIconIds(pack).length : 0,
      };
    }),
  }));

  // GET /api/game-tile-packs/boards/pack?id= — a stored pack's latest version, or a built-in one.
  app.get("/pack", async (req, reply) => {
    const { id } = z.object({ id: packIdSchema }).parse(req.query);
    const pack = await byId(id);
    if (!pack) return notFound(reply, "No such board pack.");
    return { pack };
  });

  // POST /api/game-tile-packs/boards — a pack saved from the maker.
  app.post("/", { bodyLimit: SAVE_BODY_LIMIT }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Board pack save" })) return;
    const read = parseBoardPack(z.object({ pack: z.unknown().optional() }).parse(req.body).pack);
    return read.ok ? save(reply, read.pack, read.notes) : refuse(reply, read.issues);
  });

  const importPack = (iconsOnly: boolean) => async (req: FastifyRequest, reply: FastifyReply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Board pack import" })) return;
    const { definition } = z.object({ definition: z.string().min(1) }).parse(req.body);
    const read = parseBoardPack(definition);
    if (!read.ok) return refuse(reply, read.issues);
    if (iconsOnly && !boardIconIds(read.pack).length)
      return refuse(reply, ["Choose an icon pack with at least one icon."]);
    return save(reply, read.pack, read.notes, iconsOnly ? "icon-manager" : "board");
  };
  app.post("/import", { bodyLimit: IMPORT_BODY_LIMIT }, importPack(false));
  app.post("/icons", { bodyLimit: IMPORT_BODY_LIMIT }, importPack(true));

  app.delete("/icons", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Board pack removal" })) return;
    const { id, sha256 } = z
      .object({ id: packIdSchema.startsWith("local/"), sha256: z.string().regex(/^[0-9a-f]{64}$/) })
      .parse(req.query);
    const removed = await store.removeAll(id, sha256);
    if (removed === null)
      return reply.status(409).send({ error: "This pack has changed. Preview it again before removing it." });
    if (!removed) return notFound(reply, "No such icon pack.");
    return { removed };
  });

  // DELETE /api/game-tile-packs/boards?id= — every version.
  app.delete("/", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Board pack removal" })) return;
    const { id } = z.object({ id: packIdSchema }).parse(req.query);
    const removed = await store.removeAll(removalId(id));
    if (!removed) return notFound(reply, "No such board pack.");
    return { removed };
  });
}
