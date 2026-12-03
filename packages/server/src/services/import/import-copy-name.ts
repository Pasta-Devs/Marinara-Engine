// ──────────────────────────────────────────────
// Re-imported cards added as new characters
//
// When a card you already have is imported again and you choose "Add as a new character", the new one is named
// "Name (2)" (then "(3)"…), the numbering new chats use, so the two rows in the Library aren't identical twins
// (panel 4 #48).
// ──────────────────────────────────────────────
import type { DB } from "../../db/connection.js";
import { createCharactersStorage } from "../storage/characters.storage.js";

/** "Name (2)", or the next free number when that is taken too. A trailing " (n)" on the name is counted on from. */
export function numberedCopyName(name: string, takenNames: Iterable<string>): string {
  const taken = new Set([...takenNames].map((each) => each.trim().toLocaleLowerCase()));
  const base = name.trim().replace(/\s+\(\d+\)$/u, "") || "Character";
  for (let number = 2; ; number++) {
    const candidate = `${base} (${number})`;
    if (!taken.has(candidate.toLocaleLowerCase())) return candidate;
  }
}

function cardName(data: unknown): string {
  try {
    const parsed = (typeof data === "string" ? JSON.parse(data) : data) as { name?: unknown } | null;
    return typeof parsed?.name === "string" ? parsed.name : "";
  } catch {
    return "";
  }
}

/** Renames a just-imported character to its numbered copy name, keeping its import time. Returns the new name. */
export async function nameImportedCopy(db: DB, characterId: string): Promise<string | null> {
  const storage = createCharactersStorage(db);
  const created = await storage.getById(characterId);
  if (!created) return null;
  const others = (await storage.list()).filter((row) => row.id !== characterId).map((row) => cardName(row.data));
  const name = numberedCopyName(cardName(created.data), others);
  await storage.update(characterId, { name }, undefined, {
    skipVersionSnapshot: true,
    updatedAt: created.updatedAt,
  });
  return name;
}
