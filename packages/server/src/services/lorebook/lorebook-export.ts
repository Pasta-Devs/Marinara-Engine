import { embedLorebookImages, LOREBOOK_EXPORT_IMAGE_MAX_BYTES } from "./lorebook-images.js";
import type { DB } from "../../db/connection.js";
import {
  exportLorebookText,
  parseLorebookDecisionActivation,
  type LorebookEntry,
  type LorebookFolder,
} from "@marinara-engine/shared";
import type { ExportEnvelope } from "@marinara-engine/shared";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { stPosition, stSelectiveLogic } from "./character-book-sync.js";
import { uniqueExportName } from "../../utils/export-stream.js";
import { toSafeExportName } from "../../utils/security.js";
import { MemoryZip } from "../../lib/zip-writer.js";

export type ExportFormat = "native" | "compatible";

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function stRole(value: unknown): number {
  return value === "user" ? 1 : value === "assistant" ? 2 : 0;
}

function buildCompatibleLorebookExport(lb: Record<string, unknown>, entries: Array<Record<string, unknown>>) {
  const exportedEntries = Object.fromEntries(
    entries.map((entry, index) => [
      String(index),
      {
        uid: index,
        key: asStringArray(entry.keys),
        keysecondary: asStringArray(entry.secondaryKeys),
        comment: String(entry.name ?? `Entry ${index + 1}`),
        description: String(entry.description ?? ""),
        content: String(entry.content ?? ""),
        disable: entry.enabled === false,
        constant: entry.constant === true,
        selective: entry.selective === true,
        selectiveLogic: stSelectiveLogic(entry.selectiveLogic),
        order: Number(entry.order ?? 100),
        position: stPosition(entry.position),
        outletName: String(entry.outletName ?? ""),
        depth: Number(entry.depth ?? 4),
        // SillyTavern reads probability only with useProbability on, and expects a number (100 = always).
        probability: typeof entry.probability === "number" ? entry.probability : 100,
        useProbability: typeof entry.probability === "number",
        scanDepth: entry.scanDepth ?? null,
        matchWholeWords: entry.matchWholeWords === true,
        caseSensitive: entry.caseSensitive === true,
        role: stRole(entry.role),
        group: String(entry.group ?? ""),
        groupWeight: entry.groupWeight ?? null,
        sticky: entry.sticky ?? null,
        cooldown: entry.cooldown ?? null,
        delay: entry.delay ?? null,
        ephemeral: entry.ephemeral ?? null,
        locked: entry.locked === true,
        useRegex: entry.useRegex === true,
        regex: entry.useRegex === true,
        preventRecursion: entry.preventRecursion === true,
        excludeRecursion: entry.excludeRecursion === true,
        delayUntilRecursion: entry.delayUntilRecursion === true,
        vectorized: entry.excludeFromVectorization !== true,
        extensions: { marinaraImages: entry.images ?? [] },
        // Marinara extension, ignored by SillyTavern and read back on import (#6570).
        ...parseLorebookDecisionActivation(entry),
      },
    ]),
  );

  return {
    name: String(lb.name ?? "Lorebook"),
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
    entries: exportedEntries,
  };
}

/** One lorebook's export: Marinara's envelope, or the SillyTavern-compatible book. Null when the lorebook is gone. */
export async function exportLorebook(db: DB, id: string, format: ExportFormat) {
  const storage = createLorebooksStorage(db);
  const lb = (await storage.getById(id)) as Record<string, unknown> | null;
  if (!lb) return null;
  const entries = await embedLorebookImages((await storage.listEntries(id)) as Array<Record<string, unknown>>);
  const folders = await storage.listFolders(id);
  const name = String(lb.name || "lorebook");
  if (format === "compatible") {
    return { name, extension: "json", body: buildCompatibleLorebookExport(lb, entries) };
  }
  const envelope: ExportEnvelope = {
    type: "marinara_lorebook",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { lorebook: lb, entries, folders },
  };
  return { name, extension: "marinara.json", body: envelope };
}

/** The zip of /export-bulk: one file per lorebook found, in the format asked for. Null when none was found. */
export async function exportLorebooksZip(db: DB, ids: string[], format: ExportFormat | "markdown" | "csv") {
  const storage = createLorebooksStorage(db);
  const zip = new MemoryZip();
  const usedNames = new Set<string>();
  const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
  let exportedCount = 0;
  for (const id of ids) {
    const lb = (await storage.getById(id)) as Record<string, unknown> | null;
    if (!lb) continue;
    const safeStem = toSafeExportName(String(lb.name || "lorebook"), `lorebook-${exportedCount + 1}`);
    if (format === "markdown" || format === "csv") {
      const entries = (await storage.listEntries(id)) as LorebookEntry[];
      const folders = (await storage.listFolders(id)) as LorebookFolder[];
      const text = exportLorebookText(format, { name: String(lb.name ?? ""), entries, folders });
      const content = format === "csv" ? `\uFEFF${text}` : text;
      zip.addFile(
        uniqueExportName(usedNames, safeStem, format === "csv" ? "csv" : "md"),
        Buffer.from(content, "utf-8"),
      );
      exportedCount++;
      continue;
    }
    const entries = await embedLorebookImages(
      (await storage.listEntries(id)) as Array<Record<string, unknown>>,
      exportBudget,
    );
    const folders = await storage.listFolders(id);
    if (format === "compatible") {
      zip.addFile(
        uniqueExportName(usedNames, safeStem, "json"),
        Buffer.from(JSON.stringify(buildCompatibleLorebookExport(lb, entries), null, 2), "utf-8"),
      );
      exportedCount++;
      continue;
    }
    const envelope: ExportEnvelope = {
      type: "marinara_lorebook",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { lorebook: lb, entries, folders },
    };
    zip.addFile(
      uniqueExportName(usedNames, safeStem, "marinara.json"),
      Buffer.from(JSON.stringify(envelope, null, 2), "utf-8"),
    );
    exportedCount++;
  }

  return exportedCount === 0 ? null : zip.toBuffer();
}
