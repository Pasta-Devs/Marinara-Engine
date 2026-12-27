import { spriteExpressionFacetKey } from "./sprite-labels.js";

/** The sprite folder a worn wardrobe item links (#10076). `locked`: a Form's folder, which allows no stand-ins. */
export interface WardrobeSpriteLink {
  folderId: string;
  locked: boolean;
}

type FolderLike = { id: string; name: string; category?: "expressions" | "full-body" | null };
type SpriteLike = { expression: string; label?: string | null; folderId?: string | null };

/** One choice in a wardrobe item's sprite menu: a folder name, which may hold a faces folder, a full-body one or both. */
export interface WardrobeSpriteFolderChoice {
  /** The id to store: the faces folder's when there is one (what links made before #10309 point to), else the body's. */
  id: string;
  name: string;
  expressions: boolean;
  fullBody: boolean;
  /** Every folder of this name; a stored link to any of them selects this choice. */
  folderIds: string[];
}

/**
 * A wardrobe item's sprite menu (#10309), faces and full-body alike. The first faces folder and the first full-body
 * folder of a name are one choice, because `narrowSpritesToFolder` pairs them anyway. A further folder of the same
 * name and kind (an imported catalog can hold two) gets its own choice, so it stays reachable; it still pairs with the
 * first folder of the other kind, as the narrowing does.
 */
export function wardrobeSpriteFolderChoices(folders: readonly FolderLike[]): WardrobeSpriteFolderChoice[] {
  const byName = new Map<string, FolderLike[]>();
  for (const folder of folders) {
    const key = folder.name.trim().toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), folder]);
  }
  const isFaces = (folder: FolderLike) => (folder.category ?? "expressions") === "expressions";
  return [...byName.values()].flatMap((group) => {
    const faces = group.filter(isFaces);
    const bodies = group.filter((folder) => !isFaces(folder));
    const pair = [faces[0], bodies[0]].filter((folder): folder is FolderLike => !!folder);
    const first = pair[0]!;
    const own = (folder: FolderLike): WardrobeSpriteFolderChoice => ({
      id: folder.id,
      name: folder.name,
      expressions: faces.length > 0,
      fullBody: bodies.length > 0,
      folderIds: [folder.id],
    });
    return [
      { ...own(first), folderIds: pair.map((folder) => folder.id) },
      ...faces.slice(1).map(own),
      ...bodies.slice(1).map(own),
    ];
  });
}

/** The expression or pose a sprite shows: the first token of its label (`happy_talk_01` is `happy`). */
function spriteGroupKey(sprite: SpriteLike): string {
  return spriteExpressionFacetKey((sprite.label || sprite.expression).replace(/^full_/iu, "")).split("_")[0] ?? "";
}

/**
 * The sprites a worn wardrobe item allows (#10076), the same on the server (the Expression Engine's list) and the
 * client (what the overlay shows before and between agent runs). The linked folder's sprites, plus for each
 * expression or pose the folder lacks, the unfiled sprites of it, or else those in any other folder: an Outfit's
 * "Pyjamas" folder with only `happy` still has `angry`, and a plain `angry` beats another outfit's. Folders aren't
 * always outfits ("Front view"), so nothing is dropped outright. A **locked** link (a Form's) allows no stand-ins:
 * a family (faces or bodies) the folder has sprites in shows only those. Faces and bodies are narrowed apart: a
 * link to an expressions folder uses the full-body folder of the same name, and the other way round; a family
 * without one keeps the unfiled-first rule. A link to a folder that is gone means no folder.
 */
export function narrowSpritesToFolder<T extends SpriteLike>(
  catalog: { folders: readonly FolderLike[]; sprites: readonly T[] },
  link: WardrobeSpriteLink | null | undefined,
): T[] {
  const linked = link ? catalog.folders.find((folder) => folder.id === link.folderId) : undefined;
  if (!link || !linked) return [...catalog.sprites];
  const name = linked.name.trim().toLowerCase();
  const isBody = (sprite: T) => sprite.expression.startsWith("full_");
  const folderFor = (category: "expressions" | "full-body") =>
    (linked.category ?? "expressions") === category
      ? linked
      : catalog.folders.find(
          (folder) => (folder.category ?? "expressions") === category && folder.name.trim().toLowerCase() === name,
        );
  const narrow = (family: T[], folder: FolderLike | undefined) => {
    const filed = folder ? family.filter((sprite) => sprite.folderId === folder.id) : [];
    if (link.locked && filed.length > 0) return filed;
    const covered = new Set(filed.map(spriteGroupKey));
    // What the folder lacks: per expression, the unfiled sprites, else those in any other folder.
    const rest = new Map<string, T[]>();
    for (const sprite of family) {
      const key = spriteGroupKey(sprite);
      if ((folder && sprite.folderId === folder.id) || covered.has(key)) continue;
      const group = rest.get(key);
      if (group) group.push(sprite);
      else rest.set(key, [sprite]);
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
 * The folders whose sprites stay out of a plain roll (#10095): every folder a wardrobe item links, and the folder of
 * the same name in the other family (faces or bodies, paired as in `narrowSpritesToFolder`), except what the chat
 * wears now. An unworn outfit's `neutral_white` then never stands in for a plain `neutral`, while folders no item
 * links stay filing only (#8580) and roll like any other. Links to folders that are gone are ignored.
 */
export function heldBackSpriteFolderIds(
  folders: readonly FolderLike[],
  linkedFolderIds: readonly string[] | null | undefined,
  link: WardrobeSpriteLink | null | undefined,
): Set<string> {
  const withNamesakes = (ids: Iterable<string>) => {
    const result = new Set<string>();
    for (const id of ids) {
      const folder = folders.find((entry) => entry.id === id);
      if (!folder) continue;
      const name = folder.name.trim().toLowerCase();
      for (const entry of folders) {
        if (entry.id === folder.id || entry.name.trim().toLowerCase() === name) result.add(entry.id);
      }
    }
    return result;
  };
  const held = withNamesakes(linkedFolderIds ?? []);
  for (const id of withNamesakes(link ? [link.folderId] : [])) held.delete(id);
  return held;
}
