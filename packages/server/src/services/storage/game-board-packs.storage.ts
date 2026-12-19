// Storage: board packs (fight-board art slots, Capability API 1.333)
//
// The write side of `game_board_packs`, as tile packs': a version is never rewritten (the same bytes
// again are a no-op, different bytes under a stored version a conflict the maker resolves by raising the
// version), and the latest version of a pack is the one boards draw with.
import { sha256Hex } from "../../utils/sha256.js";
import type { BoardPack } from "@marinara-engine/shared";
import { and, eq } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { appSettings, gameBoardPacks } from "../../db/schema/index.js";
import { now } from "../../utils/id-generator.js";
import { parseJsonRecord } from "../../utils/large-json.js";

export const ICON_SELECTION = "gameIconPackSelection";

export interface GameBoardPackRow {
  id: string;
  packId: string;
  version: number;
  name: string;
  tiles: number;
  sha256: string;
  definition: string;
  createdAt: string;
}

export class BoardPackVersionConflictError extends Error {
  constructor(packId: string, version: number, message?: string) {
    super(message ?? `Version ${version} of ${packId} is already stored with different art. Save it as a new version.`);
  }
}

const isIconRow = (row: GameBoardPackRow) => parseJsonRecord(row.definition).environment === "icons";

/** Reinstalling the same bytes creates a new installation that needs its own confirmation. */
export const iconPreviewHash = (row: GameBoardPackRow) => sha256Hex(`${row.createdAt}:${row.sha256}`);

const latestVersion = (rows: GameBoardPackRow[]) =>
  rows.reduce<GameBoardPackRow | null>((best, row) => (!best || row.version > best.version ? row : best), null);

export function createGameBoardPacksStorage(db: DB) {
  const rowsOf = async (packId: string) =>
    (await db.select().from(gameBoardPacks).where(eq(gameBoardPacks.packId, packId))) as GameBoardPackRow[];
  return {
    /** The latest version of every pack. */
    async latest(): Promise<GameBoardPackRow[]> {
      const newest = new Map<string, GameBoardPackRow>();
      for (const row of (await db.select().from(gameBoardPacks)) as GameBoardPackRow[]) {
        const seen = newest.get(row.packId);
        if (!seen || row.version > seen.version) newest.set(row.packId, row);
      }
      return [...newest.values()].sort((a, b) => a.name.localeCompare(b.name) || a.packId.localeCompare(b.packId));
    },

    async latestOf(packId: string): Promise<GameBoardPackRow | null> {
      return latestVersion(await rowsOf(packId));
    },

    /** Store one version of a checked pack, its text kept as given. */
    async put(
      pack: BoardPack,
      definition: string,
      source: "board" | "icon-manager" = "board",
    ): Promise<{ status: "added" | "unchanged"; row: GameBoardPackRow }> {
      const sha256 = sha256Hex(definition);
      return db.transaction(async (tx) => {
        const rows = (await tx
          .select()
          .from(gameBoardPacks)
          .where(eq(gameBoardPacks.packId, pack.id))) as GameBoardPackRow[];
        const existing = rows.find((row) => row.version === pack.version);
        // A generic replay may name an old version, even in a legacy mixed history.
        // The icon manager must still check that the imported art is the visible version.
        if (existing?.sha256 === sha256 && source === "board") return { status: "unchanged" as const, row: existing };
        // The maker and generic importer can write icons too. Never let a newer version
        // change an icon pack into a map or portrait, or the other way around.
        const icons = pack.environment === "icons";
        for (const row of rows) {
          if (isIconRow(row) !== icons)
            throw new BoardPackVersionConflictError(
              pack.id,
              pack.version,
              `${pack.id} belongs to another kind of pack. Choose a different id.`,
            );
          if (icons && row.version > pack.version)
            throw new BoardPackVersionConflictError(
              pack.id,
              pack.version,
              `A newer version of ${pack.id} is already installed.`,
            );
        }
        if (existing) {
          if (existing.sha256 !== sha256) throw new BoardPackVersionConflictError(pack.id, pack.version);
          return { status: "unchanged" as const, row: existing };
        }
        const row: GameBoardPackRow = {
          id: `${pack.id}@${pack.version}`,
          packId: pack.id,
          version: pack.version,
          name: pack.name,
          tiles: Object.keys(pack.tiles).length,
          sha256,
          definition,
          createdAt: now(),
        };
        await tx.insert(gameBoardPacks).values(row);
        return { status: "added" as const, row };
      });
    },

    /** A preview authorizes removal only while its latest art and every version's kind still match. */
    async removeAll(packId: string, previewedIconHash?: string): Promise<number | null> {
      return db.transaction(async (tx) => {
        const rows = (await tx
          .select()
          .from(gameBoardPacks)
          .where(eq(gameBoardPacks.packId, packId))) as GameBoardPackRow[];
        const latest = latestVersion(rows);
        if (previewedIconHash && latest && (iconPreviewHash(latest) !== previewedIconHash || !rows.every(isIconRow)))
          return null;
        if (rows.length) await tx.delete(gameBoardPacks).where(eq(gameBoardPacks.packId, packId));
        // A retry can repair an orphaned choice. Never clear a different administrator's new default.
        await tx.delete(appSettings).where(and(eq(appSettings.key, ICON_SELECTION), eq(appSettings.value, packId)));
        return rows.length;
      });
    },
  };
}
