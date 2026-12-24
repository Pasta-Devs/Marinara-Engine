// What the Engine records about the pictures of the background library (backgrounds/), in three JSON objects that read
// as empty when missing: the scene each generated picture was painted from, the gallery picture a set of weather
// versions belongs to, and each picture's window stencil. game-asset-generation.ts makes the pictures and records them;
// platform/profile-import-staging.ts restores a profile's records with a profile import.
import {
  backgroundVersionStem,
  parseBackgroundWeatherVersionName,
  type BackgroundTimeOfDay,
  type BackgroundWeatherVersionKey,
} from "@marinara-engine/shared";
import { writeFileAtomic, writeFileAtomicSync } from "../../platform/atomic-write.js";
import { DATA_FOLDERS, dataPath } from "../../platform/data-layout.js";
import { pathExists, readFileBytes, readTextFile } from "../../platform/files.js";
import { GENERATED_GAME_BACKGROUND_EXTS } from "../../platform/game-illustration-files.js";
import { basename, extname, join } from "../../platform/host-path.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { sha256Hex } from "../../utils/sha256.js";

export const CHAT_BACKGROUND_DIR = dataPath(DATA_DIR, "backgrounds");
export const CHAT_BACKGROUND_MASK_DIR = join(CHAT_BACKGROUND_DIR, "weather-masks");

type ChatBackgroundScene = {
  prompt: string;
  weather: BackgroundWeatherVersionKey | "";
  time?: BackgroundTimeOfDay | "";
};
/** Picture file name -> its scene prompt and painted weather, for its weather versions. */
export type ChatBackgroundScenes = Record<string, ChatBackgroundScene>;
/** Library stem of a gallery picture's versions -> that picture's address. */
type GalleryBackgroundLinks = Record<string, string>;
/** Plain picture (library file name or gallery address) -> its stencil file name, or "none" when it has no windows to use. */
type ChatBackgroundMasks = Record<string, string>;

/** The indexes by their path in the data folder, which is also their path in a profile. */
type ChatBackgroundIndexes = {
  "backgrounds/scenes.json": ChatBackgroundScenes;
  "backgrounds/gallery-links.json": GalleryBackgroundLinks;
  "backgrounds/weather-masks/masks.json": ChatBackgroundMasks;
};
export type ChatBackgroundIndexPath = keyof ChatBackgroundIndexes;
export const CHAT_BACKGROUND_INDEX_PATHS: readonly ChatBackgroundIndexPath[] = [
  "backgrounds/scenes.json",
  "backgrounds/gallery-links.json",
  "backgrounds/weather-masks/masks.json",
];

/** The path, in the data folder or a profile, of a picture the indexes can name: of the library or a card's gallery. */
export const BACKGROUND_PICTURE_PATH =
  /^(?:backgrounds|gallery\/(?:characters|personas))\/.+\.(?:avif|gif|jpe?g|png|webp)$/iu;

const GAME_BACKGROUND_EXT_SET = new Set<string>(GENERATED_GAME_BACKGROUND_EXTS);
const SCENE_PROMPT_LIMIT = 4_000;
/** A file's own name: no folder. */
const PLAIN_NAME = /^[^/\\:\0]+$/u;

/** The index in `text`, or null when it is no index. */
export function parseChatBackgroundIndex<Path extends ChatBackgroundIndexPath>(
  text: string,
): ChatBackgroundIndexes[Path] | null {
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as ChatBackgroundIndexes[Path])
      : null;
  } catch {
    return null;
  }
}

// The indexes are read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and this would take that refusal for an empty index and write it back.
export async function readChatBackgroundIndex<Path extends ChatBackgroundIndexPath>(
  path: Path,
): Promise<ChatBackgroundIndexes[Path]> {
  return (await indexOnDisk(path).catch(() => null)) ?? ({} as ChatBackgroundIndexes[Path]);
}

/** The index here, or null when there is none or it is no index. Throws when the file is there and can't be read. */
async function indexOnDisk<Path extends ChatBackgroundIndexPath>(
  path: Path,
): Promise<ChatBackgroundIndexes[Path] | null> {
  const file = join(DATA_DIR, path);
  return pathExists(file) ? parseChatBackgroundIndex<Path>(await readTextFile(file)) : null;
}

const indexText = (index: object) => JSON.stringify(index, null, 2);

/** Call it in the index's turn, with the index read in that turn and changed. The folder must exist. */
export function writeChatBackgroundIndexSync<Path extends ChatBackgroundIndexPath>(
  path: Path,
  index: ChatBackgroundIndexes[Path],
): void {
  writeFileAtomicSync(join(DATA_DIR, path), indexText(index));
}

/**
 * Changes to the indexes, one at a time: each reads its index asynchronously and writes it back, so two changes cannot
 * each write over the other's.
 */
let indexTurn: Promise<unknown> = Promise.resolve();
export function inIndexTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = indexTurn.then(work, work);
  indexTurn = run.catch(() => undefined);
  return run;
}

export function chatBackgroundScene(
  prompt: string,
  weather: BackgroundWeatherVersionKey | "",
  time: BackgroundTimeOfDay | "" = "",
): ChatBackgroundScene {
  return { prompt: prompt.trim().slice(0, SCENE_PROMPT_LIMIT), weather, ...(time ? { time } : {}) };
}

/**
 * A character's or persona's gallery picture shown as the chat background (a pinned place from a
 * gallery). Its weather versions and window stencil live in the library under a stem made from its
 * address, and gallery-links.json maps that stem back to the address.
 */
const GALLERY_BACKGROUND_URL = /^\/api\/characters\/(personas\/)?([A-Za-z0-9_-]{1,128})\/gallery\/file\/([^/?#]+)$/u;

/** `file` is the picture's path in the data folder, with "/" between names. */
export type GalleryBackground = { url: string; file: string; path: string; stem: string; ext: string };

/** The gallery picture an address names, whether or not it is there; null for anything but such an address. */
export function galleryBackgroundAt(value: string | null | undefined): GalleryBackground | null {
  const url = (value ?? "").trim();
  const match = GALLERY_BACKGROUND_URL.exec(url);
  if (!match) return null;
  let name: string;
  try {
    name = decodeURIComponent(match[3]!);
  } catch {
    return null;
  }
  if (!name || name !== basename(name) || name.startsWith(".") || name.includes("\\")) return null;
  const ext = extname(name).slice(1).toLowerCase();
  if (!GAME_BACKGROUND_EXT_SET.has(ext)) return null;
  const folder = match[1] ? "personas" : "characters";
  // A card moved between libraries (#10015) keeps the pictures saved before the move in the other library's folder.
  const named = `${DATA_FOLDERS.gallery}/${folder}/${match[2]}/${name}`;
  const moved = `${DATA_FOLDERS.gallery}/${folder === "personas" ? "characters" : "personas"}/${match[2]}/${name}`;
  const file = pathExists(join(DATA_DIR, named)) || !pathExists(join(DATA_DIR, moved)) ? named : moved;
  // Named after the decoded file, so two spellings of one address (room.png, %72oom.png) share versions.
  const stem = `gallery-${sha256Hex(`${folder}/${match[2]}/${name}`).slice(0, 12)}`;
  return { url, file, path: join(DATA_DIR, file), stem, ext };
}

/** The picture an entry is about, as its path in the data folder; null when it names none. */
function pictureOfEntry(index: ChatBackgroundIndexPath, key: string, value: unknown): string | null {
  const links = index === "backgrounds/gallery-links.json";
  if (!links && PLAIN_NAME.test(key)) return `${DATA_FOLDERS.backgrounds}/${key}`;
  // A scene is only recorded for a library picture; a link and a stencil can be about a gallery picture.
  const address = links ? value : index === "backgrounds/weather-masks/masks.json" ? key : null;
  const picture = typeof address === "string" ? galleryBackgroundAt(address) : null;
  return picture?.url === address && picture && (!links || picture.stem === key) ? picture.file : null;
}

/** What an entry of a profile may leave here: the values the Engine writes itself, and a stencil that is in place. */
function checkedEntry(index: ChatBackgroundIndexPath, value: unknown): unknown {
  if (index === "backgrounds/scenes.json") {
    const { prompt, weather, time = "" } = (value ?? {}) as Partial<Record<keyof ChatBackgroundScene, unknown>>;
    if (typeof prompt !== "string" || typeof weather !== "string" || typeof time !== "string") return null;
    // The weather and the time are words the Engine also puts in a version's file name, so that name must read back.
    const named = parseBackgroundWeatherVersionName(
      `${backgroundVersionStem("picture", weather, time as BackgroundTimeOfDay | "")}.png`,
    );
    return named.version === weather && named.time === time ? chatBackgroundScene(prompt, weather, named.time) : null;
  }
  // pictureOfEntry has checked a link's address.
  if (index === "backgrounds/gallery-links.json" || value === "none") return value;
  const isStencil = typeof value === "string" && PLAIN_NAME.test(value) && value.endsWith(".png");
  return isStencil && pathExists(join(CHAT_BACKGROUND_MASK_DIR, value)) ? value : null;
}

/**
 * Joins an index of a profile import, or the one its undo puts back, with the one here. Call it once the pictures are
 * in place: `pictures` holds the path of each in the data folder, with the copy of the picture it replaced (null when
 * there was none).
 *
 * An entry follows its picture. One of `restored` is taken when its picture came with it, and one here goes when its
 * picture was replaced with another one. Every other entry here stays. The profile may be someone else's, so nothing
 * else of it is taken. A link only repeats what its address says, so it is also added for a picture that was here: the
 * import may have added a version of it.
 */
export async function restoreChatBackgroundIndex(
  index: ChatBackgroundIndexPath,
  restored: string,
  pictures: ReadonlyMap<string, string | null>,
): Promise<void> {
  const links = index === "backgrounds/gallery-links.json";
  const incoming = parseChatBackgroundIndex(restored) ?? {};
  await inIndexTurn(async () => {
    // One that can't be read now fails the import, which then puts everything back: read as empty, it would be lost.
    const entries: Record<string, unknown> = (await indexOnDisk(index)) ?? {};
    const taken = new Set<string>();
    for (const [key, value] of Object.entries(incoming)) {
      const picture = pictureOfEntry(index, key, value);
      if (!picture || !(pictures.has(picture) || (links && !Object.hasOwn(entries, key)))) continue;
      const entry = checkedEntry(index, value);
      if (!entry) continue;
      entries[key] = entry;
      taken.add(key);
    }
    for (const key of links ? [] : Object.keys(entries)) {
      const picture = taken.has(key) ? null : pictureOfEntry(index, key, entries[key]);
      const replaced = picture ? pictures.get(picture) : null;
      if (picture && replaced && !(await sameFile(replaced, join(DATA_DIR, picture)))) delete entries[key];
    }
    // Awaited, so that a write a phone's storage refuses fails the import, which then puts everything back.
    await writeFileAtomic(join(DATA_DIR, index), indexText(entries));
  });
}

/** Undo Last Import: drops the entries about pictures, and to stencils, that went with it. Every other entry stays. */
export async function pruneChatBackgroundIndex(index: ChatBackgroundIndexPath): Promise<void> {
  await inIndexTurn(async () => {
    const entries: Record<string, unknown> | null = await indexOnDisk(index);
    if (!entries) return;
    let changed = false;
    for (const [key, value] of Object.entries(entries)) {
      const picture = pictureOfEntry(index, key, value);
      const stencilGone =
        index === "backgrounds/weather-masks/masks.json" &&
        typeof value === "string" &&
        value !== "none" &&
        !pathExists(join(CHAT_BACKGROUND_MASK_DIR, basename(value)));
      if (!stencilGone && (!picture || pathExists(join(DATA_DIR, picture)))) continue;
      delete entries[key];
      changed = true;
    }
    if (changed) await writeFileAtomic(join(DATA_DIR, index), indexText(entries));
  });
}

async function sameFile(one: string, other: string): Promise<boolean> {
  return sha256Hex(await readFileBytes(one)) === sha256Hex(await readFileBytes(other));
}
