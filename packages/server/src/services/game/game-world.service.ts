// Game: a chat's world
//
// Every server reader of a game's world comes here. A world is its snapshot when the chat keeps
// one, read without the generator, so the game plays on in the same world after the generator changes;
// a world with no snapshot (made before snapshots, on a development build) is made from its recipe on every
// read, as before, and only while this Engine's generator made it.
import {
  checkStoryScript,
  checkWorldBrief,
  compileGameWorld,
  gameWorldFromMetadata,
  gameWorldFromSnapshot,
  gameWorldSchema,
  readWorldSnapshot,
  worldEditIssues,
  worldEditsSchema,
  worldGeneratorReads,
  worldSnapshot,
  worldTownEditIssues,
  type GameStyle,
  type GameWorld,
  type StoryScript,
  type WorldKit,
  type WorldSnapshot,
} from "@marinara-engine/shared";
import { z } from "zod";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";

const warned = new Set<string>();

/** A chat's game world, or null for a chat with no world (or one this Engine cannot read). */
export async function loadGameWorld(
  db: DB,
  chatId: string,
  metadata: Record<string, unknown> | null | undefined,
): Promise<GameWorld | null> {
  if (!metadata || metadata.gameWorld == null) return null;
  const snapshot = await createGameWorldSnapshotsStorage(db).get(chatId);
  if (snapshot) return gameWorldFromSnapshot(snapshot);
  if (!warned.has(chatId)) {
    warned.add(chatId);
    logger.warn("Game chat %s has a world with no snapshot; it is made from its recipe on every read", chatId);
  }
  return gameWorldFromMetadata(metadata);
}

/** Makes a chat's world from its recipe and keeps it as the chat's snapshot: when the game is made and
 *  whenever its edits are saved. Null when the recipe is not one this Engine's generator reads. */
export async function saveGameWorldSnapshot(
  db: DB,
  chatId: string,
  metadata: Record<string, unknown> | null | undefined,
): Promise<GameWorld | null> {
  const game = gameWorldFromMetadata(metadata);
  if (!game) return null;
  await createGameWorldSnapshotsStorage(db).put(chatId, worldSnapshot(game));
  return game;
}

/** Why a sent edit layer does not fit a world, or nothing: it reads, and it fits. */
function editIssues(game: Omit<GameWorld, "world" | "edits">, edits: unknown): string[] {
  const parsed = worldEditsSchema.safeParse(edits);
  if (!parsed.success) return [parsed.error.issues[0]?.message ?? "The edits are not valid."];
  const issues = worldEditIssues(game, parsed.data);
  // And its towns laid out by hand, against the towns the world with these edits makes.
  if (issues.length || (!parsed.data.towns?.length && !parsed.data.interiors?.length)) return issues;
  return worldTownEditIssues({ ...game, world: compileGameWorld(game) }, parsed.data);
}

/** Why a setup cannot be made as it asks: a Classic game is the Game Mode without a world, so it takes
 *  no setting kit, world, snapshot or story. Null when it holds together. */
/** What a setup's chosen style refuses: a Classic game takes no kit, world or story, and an Overworld RPG
 *  game made with the choice needs its kit (or the snapshot's) and its world. A setup that names no style
 *  (one made before the choice) is read as before. */
export function gameStyleWorldIssue(config: {
  gameStyle?: GameStyle;
  worldKit?: unknown;
  world?: unknown;
  worldSnapshot?: unknown;
  story?: unknown;
}): string | null {
  if (config.gameStyle === "overworld") {
    return config.world == null || (config.worldKit == null && config.worldSnapshot == null)
      ? "An Overworld game needs a setting kit and a world. Choose VN for a game without them."
      : null;
  }
  if (config.gameStyle !== "classic") return null;
  return config.worldKit != null || config.world != null || config.worldSnapshot != null || config.story != null
    ? "A VN game has no setting kit or world. Choose Overworld for a game with them."
    : null;
}

/** A new world as sent with a game's setup, or added to an older game, checked: made in its
 *  kit's words by this Engine's generator, or another generator's world with its snapshot, its hand
 *  edits fitting it, and its story fitting the world. `worldKit` is the snapshot's when one is kept. */
export function readNewGameWorld(input: {
  worldKit?: WorldKit;
  world?: GameWorldInputRead;
  worldSnapshot?: unknown;
  story?: unknown;
}):
  | {
      ok: true;
      worldKit?: WorldKit;
      gameWorld: GameWorldInputRead | null;
      snapshot: WorldSnapshot | null;
      story: StoryScript | null;
    }
  | { ok: false; error: string; code: "world_invalid" | "story_invalid" } {
  const requestedWorld = input.world;
  let worldKit = input.worldKit;
  let gameWorld: GameWorldInputRead | null = null;
  // A world another generator made comes with its snapshot and is played as it was made: its kit,
  // recipe and edits are the snapshot's.
  let snapshot: WorldSnapshot | null = null;
  if (requestedWorld && !worldGeneratorReads(requestedWorld.generatorVersion)) {
    const read = input.worldSnapshot != null ? readWorldSnapshot(input.worldSnapshot) : null;
    if (read && !read.ok) {
      return { ok: false, error: `The world's snapshot is not valid: ${read.issues[0]}`, code: "world_invalid" };
    }
    if (read?.ok) {
      snapshot = read.snapshot;
      worldKit = snapshot.kit;
      gameWorld = {
        seed: snapshot.seed,
        generatorVersion: snapshot.generatorVersion,
        grounding: snapshot.grounding,
        brief: snapshot.brief,
        ...(snapshot.edits ? { edits: snapshot.edits } : {}),
      };
    }
  }
  if (requestedWorld && !snapshot) {
    const checked = worldKit ? checkWorldBrief(worldKit, requestedWorld.brief) : null;
    if (!worldKit || !checked?.ok || !worldGeneratorReads(requestedWorld.generatorVersion)) {
      return {
        ok: false,
        error: !worldKit
          ? "A world needs a setting kit."
          : !worldGeneratorReads(requestedWorld.generatorVersion)
            ? "This world was made by another version of the generator."
            : `The world's brief is not consistent: ${checked && !checked.ok ? checked.issues[0] : ""}`,
        code: "world_invalid",
      };
    }
    // Hand edits sent with a world are held to what a saved edit layer is.
    const unfit = requestedWorld.edits
      ? editIssues(
          {
            kit: worldKit,
            seed: requestedWorld.seed,
            grounding: requestedWorld.grounding,
            brief: checked.brief,
            generatorVersion: requestedWorld.generatorVersion,
          },
          requestedWorld.edits,
        )
      : [];
    if (unfit.length)
      return { ok: false, error: `The world's hand edits do not match the world: ${unfit[0]}`, code: "world_invalid" };
    gameWorld = { ...requestedWorld, brief: checked.brief };
  }
  // A story script names the world's places and people, so it is checked against it.
  let story: StoryScript | null = null;
  if (input.story != null) {
    const inputs = gameWorld && worldKit ? { kit: worldKit, ...gameWorld, edits: gameWorld.edits } : null;
    const storyWorld = snapshot
      ? gameWorldFromSnapshot(snapshot)
      : inputs
        ? { ...inputs, world: compileGameWorld(inputs) }
        : null;
    const checked = storyWorld ? checkStoryScript(storyWorld, input.story) : null;
    if (!checked?.ok) {
      return {
        ok: false,
        error: checked ? `The world's story does not match the world: ${checked.issues[0]}` : "A story needs a world.",
        code: "story_invalid",
      };
    }
    story = checked.story;
  }
  return { ok: true, ...(worldKit ? { worldKit } : {}), gameWorld, snapshot, story };
}

type GameWorldInputRead = z.infer<typeof gameWorldSchema>;

/** Work on a game's world, one piece at a time for each key: a game's sessions (its group) while a world is
 *  given or a session starts from the latest, and a chat while its world's edits are saved. */
const worldLocks = new Map<string, Promise<unknown>>();

export function withWorldLock<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (worldLocks.get(key) ?? Promise.resolve()).catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  worldLocks.set(key, tail);
  void tail.then(() => {
    if (worldLocks.get(key) === tail) worldLocks.delete(key);
  });
  return run;
}

/** Why a world from an earlier generator cannot be edited or shared as a recipe. */
export const OLD_GENERATOR_REFUSAL =
  "This world was made by an earlier version of the world generator. You can still play it as it was made, but you can no longer edit it.";
