import { z } from "zod";

// Package manifests and saved cards need these checks before a ruleset is loaded.
/** Reserved filename a package ships its ruleset under, discovered by convention exactly like
 *  `gm-verbs.json`: declared in `contributions.assets.paths`, hash-pinned in `files[]`. */
export const RULESET_ASSET_PATH = "ruleset.json";

/** The reserved asset path a package ships one catalog under. */
export function rulesetCatalogAssetPath(catalogId: string): string {
  return `catalogs/${catalogId}.json`;
}

/** The catalog asset family (Capability API 1.21). The file name is the catalog's own id, so the
 *  shape mirrors `sheetId`. One pattern, so the path check and the editor schema cannot drift. */
export const RULESET_CATALOG_ASSET_PATTERN = /^catalogs\/[a-z][a-z0-9_]{0,39}\.json$/;

/** Whether a declared package asset path belongs to the catalog family. */
export function isRulesetCatalogAssetPath(path: string): boolean {
  return RULESET_CATALOG_ASSET_PATTERN.test(path);
}

/** A ruleset's translation into one language: what a language pack holds (Capability API 1.811), and what a
 *  ruleset package file a player shares may carry as `locales/<lang>.json`. Named by the language's code as
 *  the Engine's own language packs name theirs ("ru", "pt-BR", "zh-Hans"). */
const RULESET_LOCALE_CODE = "[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}";
const RULESET_LOCALE_ASSET_PATTERN = new RegExp(`^locales\\/(${RULESET_LOCALE_CODE})\\.json$`);
const RULESET_LOCALE_CODE_PATTERN = new RegExp(`^${RULESET_LOCALE_CODE}$`);

/** Whether a code is one a ruleset translation is named by. */
export function isRulesetLocaleCode(code: string): boolean {
  return RULESET_LOCALE_CODE_PATTERN.test(code);
}

/** The language a ruleset translation asset is in, or null for a path that is none. */
export function rulesetLocaleOfAssetPath(path: string): string | null {
  return RULESET_LOCALE_ASSET_PATTERN.exec(path)?.[1] ?? null;
}

/** Whether a declared package asset path is one of a ruleset file's translations (1.811). */
export function isRulesetLocaleAssetPath(path: string): boolean {
  return RULESET_LOCALE_ASSET_PATTERN.test(path);
}

/** The asset path a ruleset package file carries its translation into `locale` under. */
export function rulesetLocaleAssetPath(locale: string): string {
  return `locales/${locale}.json`;
}

/** The languages a translation for a reader of `language` may be under: the language, then the one it is
 *  a kind of ("pt" for "pt-BR"). None for English, which a ruleset is written in. */
export function rulesetTranslationLanguages(language: string): string[] {
  const base = language.split("-")[0]!;
  return base === "en" ? [] : base !== language ? [language, base] : [language];
}

/** A catalog ruleset's language pack (1.811): `<id>-<version>.<lang>.json`, published beside its
 *  `<id>-<version>.ruleset.json` and fetched only in the language the Engine is set to. */
export function rulesetLocalePackFileName(packageId: string, version: string, locale: string): string {
  return `${packageId}-${version}.${locale}.json`;
}

/** How large one translation may be: every display string of the 5e SRD, its English as the keys and a
 *  language that takes two or three bytes a letter as the values, with room to spare. */
export const RULESET_LOCALE_MAX_BYTES = 8 * 1024 * 1024;

/** How many languages one ruleset may ship. */
export const RULESET_LOCALE_MAX_FILES = 40;

// Sheets as they travel on a character card or a persona

/** A stored character sheet (`{ v, build }`) is refused above this many serialized bytes. */
export const RULESET_SHEET_MAX_BYTES = 64 * 1024;

/** A pinned id is a bare official id, or a community id namespaced by its source
 *  (`<owner>/<id>` for a repository, `local/<id>` for a file) so nothing can shadow an official one. */
export const RULESET_REF_ID_PATTERN = /^(?:[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** How many rulesets one card or persona may hold a sheet for. */
export const RULESET_SHEETS_MAX = 32;

function storedRulesetSheetIssue(rulesetId: string, sheet: unknown): string | null {
  if (!RULESET_REF_ID_PATTERN.test(rulesetId) || rulesetId.length > 140) return `"${rulesetId}" is not a ruleset id`;
  if (!sheet || typeof sheet !== "object" || Array.isArray(sheet))
    return `The sheet for "${rulesetId}" is not an object`;
  let bytes: number;
  try {
    bytes = new TextEncoder().encode(JSON.stringify(sheet)).length;
  } catch {
    return `The sheet for "${rulesetId}" cannot be serialized`;
  }
  return bytes > RULESET_SHEET_MAX_BYTES
    ? `The sheet for "${rulesetId}" is ${bytes} bytes, over the ${RULESET_SHEET_MAX_BYTES}-byte limit`
    : null;
}

/** `rulesetSheets`: starting builds keyed by ruleset id, on `character.data.extensions` and on
 *  `persona.personaStats`. The boundary checks only what must hold for ANY ruleset (a usable key, an
 *  object, the size cap), never the sheet's shape: a sheet for a ruleset this install lacks is kept
 *  dormant under its key and validated against that ruleset only once it is installed and used.
 *  Dropping it would destroy the sheet for everyone downstream of a re-export. */
export const storedRulesetSheetsSchema = z.record(z.string(), z.unknown()).superRefine((sheets, ctx) => {
  const ids = Object.keys(sheets);
  if (ids.length > RULESET_SHEETS_MAX) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `At most ${RULESET_SHEETS_MAX} ruleset sheets can be stored`,
    });
  }
  for (const id of ids) {
    const message = storedRulesetSheetIssue(id, sheets[id]);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [id], message });
  }
});

export type StoredRulesetSheets = Record<string, unknown>;

/** For importers: keep every sheet the boundary would accept and drop the rest, so one oversized
 *  or malformed sheet costs the import that sheet and not the whole card. Returns what was dropped
 *  so the caller can say so. Anything that is not a plain object reads as no sheets at all, and so
 *  does a map with nothing left in it, so a caller never writes an empty key. */
export function capImportedRulesetSheets(value: unknown): {
  sheets: StoredRulesetSheets | undefined;
  dropped: string[];
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { sheets: undefined, dropped: value === undefined || value === null ? [] : ["(not an object)"] };
  }
  const sheets: StoredRulesetSheets = {};
  const dropped: string[] = [];
  for (const [id, sheet] of Object.entries(value as Record<string, unknown>)) {
    const message =
      Object.keys(sheets).length >= RULESET_SHEETS_MAX ? "too many sheets" : storedRulesetSheetIssue(id, sheet);
    if (message) dropped.push(id.slice(0, 140));
    else sheets[id] = sheet;
  }
  return { sheets: Object.keys(sheets).length > 0 ? sheets : undefined, dropped };
}
