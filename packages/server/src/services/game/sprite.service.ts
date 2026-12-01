import { existsSync, readFileSync } from "fs";
import { join, extname } from "path";
import {
  isSpriteTalkOrBlinkFrame,
  spriteExpressionFacetKey,
  type CatalogSprite,
  type CharacterSpriteCatalog,
} from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { listSpriteCatalog } from "../sprites/sprite-catalog.js";

const SPRITE_REFERENCE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"]);
const FULL_BODY_REFERENCE_PRIORITY = ["full_neutral", "full_idle", "full_default"];
const AUTOMATIC_FULL_BODY_POSES = new Set([
  "idle",
  "walk",
  "run",
  "battle_stance",
  "attack",
  "defend",
  "casting",
  "hurt",
  "jump",
  "thinking",
  "cheer",
  "victory",
  "wave",
  "sit",
  "kneel",
  "point",
]);

export interface CharacterSpriteInfo {
  name: string;
  expressions: string[];
  expressionChoices: string[];
  expressionAliases?: Record<string, string>;
  fullBodyAliases?: Record<string, string>;
  /** Custom full-body aliases the model may intentionally choose. */
  fullBody: string[];
  /** Engine-assigned standard full-body poses; not exposed to the model. */
  automaticFullBody: string[];
}

export interface FullBodySpriteReference {
  expression: string;
  filename: string;
  base64: string;
}

function getSpriteExpressionGroupKey(expression: string): string | null {
  const underscoreIndex = expression.indexOf("_");
  if (underscoreIndex <= 0) return null;
  const key = expression.slice(0, underscoreIndex).trim();
  return key || null;
}

/**
 * Collapse variant filenames like joy_01 / joy_blush into the simple group key
 * that the expression agent should see. The full concrete filenames stay in
 * expressions so validation can randomly resolve the group at runtime.
 * A grouped name with facets after its group key is offered by its faceted name
 * too (#8637), without its variant number: angry_formalwear_soaked_01 adds
 * angry_formalwear_soaked, and joy_blush adds joy_blush. PNGTuber talk and blink
 * frames stay inside their group.
 */
export function buildSpriteExpressionChoices(expressions: string[]): string[] {
  const groupKeys = new Map<string, { key: string; count: number }>();

  for (const expression of expressions) {
    const groupKey = getSpriteExpressionGroupKey(expression);
    if (!groupKey) continue;

    const lookupKey = groupKey.toLowerCase();
    const existing = groupKeys.get(lookupKey);
    if (existing) {
      existing.count += 1;
    } else {
      groupKeys.set(lookupKey, { key: groupKey, count: 1 });
    }
  }

  const choices: string[] = [];
  const emitted = new Set<string>();
  const emit = (choice: string) => {
    const choiceLookup = choice.toLowerCase();
    if (emitted.has(choiceLookup)) return;
    choices.push(choice);
    emitted.add(choiceLookup);
  };

  for (const expression of expressions) {
    const groupKey = getSpriteExpressionGroupKey(expression);
    const group = groupKey ? groupKeys.get(groupKey.toLowerCase()) : undefined;
    if (!group || group.count <= 1) {
      emit(expression);
      continue;
    }
    emit(group.key);
    const facet = spriteExpressionFacetKey(expression);
    if (facet !== spriteExpressionFacetKey(group.key) && !isSpriteTalkOrBlinkFrame(facet)) emit(facet);
  }

  return choices;
}

/** The expression or pose a sprite shows: the first token of its label (`happy_talk_01` is `happy`). */
function spriteGroupKey(sprite: CatalogSprite): string {
  return spriteExpressionFacetKey(sprite.label.replace(/^full_/iu, "")).split("_")[0] ?? "";
}

/**
 * The sprites a worn wardrobe item allows (#10076). The linked folder's sprites, plus for each expression or pose
 * the folder lacks, the unfiled sprites of it, or else those in any other folder: a "Pyjamas" folder with only
 * `happy` still has `angry`, and a plain `angry` beats another outfit's. Folders aren't always outfits ("Front
 * view"), so nothing is dropped outright. Faces and bodies are narrowed apart: a link to an expressions folder uses
 * the full-body folder of the same name, and the other way round; a family without one gets the same unfiled-first
 * rule. A link to a folder that is gone means no folder.
 */
export function narrowSpritesToFolder(catalog: CharacterSpriteCatalog, folderId: string | null | undefined) {
  const linked = folderId ? catalog.folders.find((folder) => folder.id === folderId) : undefined;
  if (!linked) return catalog.sprites;
  const name = linked.name.trim().toLowerCase();
  const isBody = (sprite: CatalogSprite) => sprite.expression.startsWith("full_");
  const folderFor = (category: "expressions" | "full-body") =>
    (linked.category ?? "expressions") === category
      ? linked
      : catalog.folders.find(
          (folder) => (folder.category ?? "expressions") === category && folder.name.trim().toLowerCase() === name,
        );
  const narrow = (family: CatalogSprite[], folder: { id: string } | undefined) => {
    const filed = folder ? family.filter((sprite) => sprite.folderId === folder.id) : [];
    const covered = new Set(filed.map(spriteGroupKey));
    // What the folder lacks: per expression, the unfiled sprites, else those in any other folder.
    const rest = new Map<string, CatalogSprite[]>();
    for (const sprite of family) {
      const key = spriteGroupKey(sprite);
      if ((folder && sprite.folderId === folder.id) || covered.has(key)) continue;
      rest.set(key, [...(rest.get(key) ?? []), sprite]);
    }
    const fallback = [...rest.values()].flatMap((group) => {
      const unfiled = group.filter((sprite) => !sprite.folderId);
      return unfiled.length > 0 ? unfiled : group;
    });
    return [...filed, ...fallback];
  };
  return [
    ...narrow(
      catalog.sprites.filter((sprite) => !isBody(sprite)),
      folderFor("expressions"),
    ),
    ...narrow(catalog.sprites.filter(isBody), folderFor("full-body")),
  ];
}

/**
 * List available sprite expressions for a character by reading their sprites directory.
 * Returns expression names (without extension) split into portrait and full-body.
 * `folderId`: the sprite folder of what the chat has them wear (#10076), see `narrowSpritesToFolder`.
 */
export function listCharacterSprites(
  characterId: string,
  options: { folderId?: string | null } = {},
): {
  expressions: string[];
  fullBody: string[];
  automaticFullBody: string[];
  expressionAliases: Record<string, string>;
  fullBodyAliases: Record<string, string>;
} | null {
  const files = narrowSpritesToFolder(listSpriteCatalog(characterId), options.folderId);
  const expressions: string[] = [];
  const fullBody: string[] = [];
  const automaticFullBody: string[] = [];
  const expressionAliases: Record<string, string> = Object.create(null);
  const fullBodyAliases: Record<string, string> = Object.create(null);

  for (const f of files) {
    const name = f.expression;
    if (name.startsWith("full_")) fullBodyAliases[name.slice(5)] = f.label.replace(/^full_/iu, "");
    else expressionAliases[name] = f.label;
    if (name.startsWith("full_")) {
      const stripped = name.slice(5);
      if (stripped) {
        if (AUTOMATIC_FULL_BODY_POSES.has(fullBodyAliases[stripped]!.toLowerCase())) {
          automaticFullBody.push(stripped);
        } else {
          fullBody.push(stripped);
        }
      }
    } else {
      expressions.push(name);
    }
  }

  if (expressions.length === 0 && fullBody.length === 0 && automaticFullBody.length === 0) return null;
  return {
    expressions,
    fullBody,
    automaticFullBody,
    expressionAliases,
    fullBodyAliases,
  };
}

function isSafeSpriteOwnerId(characterId: string): boolean {
  return !!characterId && !characterId.includes("..") && !characterId.includes("/") && !characterId.includes("\\");
}

/**
 * Read the best full-body sprite to use as an image-generation character reference.
 * Prefers full_neutral, then full_idle/default, then any available full-body sprite.
 */
export function readPreferredFullBodySpriteBase64(
  characterId: string | null | undefined,
): FullBodySpriteReference | null {
  if (!characterId || !isSafeSpriteOwnerId(characterId)) return null;

  const dir = join(DATA_DIR, "sprites", characterId);
  if (!existsSync(dir)) return null;

  try {
    const fullBodyFiles = listSpriteCatalog(characterId)
      .sprites.filter((sprite) => SPRITE_REFERENCE_EXTS.has(extname(sprite.filename).toLowerCase()))
      .filter((entry) => entry.expression.toLowerCase().startsWith("full_"));

    if (fullBodyFiles.length === 0) return null;

    const preferred =
      FULL_BODY_REFERENCE_PRIORITY.map((expression) =>
        fullBodyFiles.find((entry) => entry.label.replace(/^full_/iu, "").toLowerCase() === expression.slice(5)),
      ).find((entry) => entry !== undefined) ??
      fullBodyFiles.sort((a, b) => a.expression.localeCompare(b.expression))[0];

    if (!preferred) return null;

    return {
      ...preferred,
      base64: readFileSync(join(dir, preferred.filename)).toString("base64"),
    };
  } catch {
    return null;
  }
}

/**
 * List sprites for multiple characters, returning a map of name → sprite info.
 */
export function listPartySprites(characters: Array<{ id: string; name: string }>): CharacterSpriteInfo[] {
  const result: CharacterSpriteInfo[] = [];
  for (const char of characters) {
    const sprites = listCharacterSprites(char.id);
    if (sprites) {
      result.push({
        name: char.name,
        expressionChoices: buildSpriteExpressionChoices(
          sprites.expressions.map((expression) => sprites.expressionAliases[expression] ?? expression),
        ),
        ...sprites,
      });
    }
  }
  return result;
}
