// The rules a Choose Your Action fight may be played by, each as the session needs them: who is in it, the provider that
// plays it, and what of it is kept on the game. A set of rules is added to CYA_RULES (cya-session.service.ts) and nothing else changes.
import { checkpointLoads } from "./checkpoint-loads.js";
import type { CyaProvider, CyaState, RulesetDefinition, RulesetLiveStates } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import type { askGameJson } from "./ask-game-json.service.js";

/** What a saved fight is stored as: one row under the message that started it. */
export const CYA_NAMESPACE = "experience:marinara-engine.cya";

/** The game a fight is in, read once for each request. */
export interface CyaGame {
  db: DB;
  chatId: string;
  /** The message the fight starts from: it names the fight. */
  anchor: string;
  /** The checkpoints loaded when it was read: one more, and what was made for it is not written. */
  loads: number;
  /** Whether the player has left this setup to the story since it was begun. */
  left?: () => boolean;
  meta: Record<string, unknown>;
  definition: RulesetDefinition | null;
  packageId: string | null;
  /** One short question to the game's own model, for the start of a fight. */
  ask: typeof askGameJson;
  messages: ReadonlyArray<{ id: string; role: string; content: string; extra?: unknown }>;
}

/** A checkpoint loaded, or the setup left, while the model was asked: nothing of this fight is written into what it put back. */
export const cyaStillThere = (game: CyaGame): void => {
  if (checkpointLoads(game.chatId) !== game.loads || game.left?.()) throw new CyaRefused("The fight has moved on.");
};

/** The story as it stood when the fight began: a page told after it (a fight begun again from its save) is not of it. */
export function cyaStoryBefore(game: Pick<CyaGame, "messages" | "anchor">): Array<{ role: string; content: string }> {
  const end = game.messages.findIndex((one) => one.id === game.anchor);
  // What the player has said since, with no answer to it, says best whom they mean to fight.
  const since = end < 0 ? [] : game.messages.slice(end + 1);
  const waiting = since.every((one) => one.role === "user" && !/\[combat_result\]/iu.test(one.content));
  return (end < 0 || waiting ? game.messages : game.messages.slice(0, end + 1))
    .filter((one) => one.role === "user" || one.role === "assistant")
    .slice(-6);
}

/** Who and what a fight was set up with, when it is begun again from its own save: the same foes, and no question asked. */
export function cyaCastKept<T>(game: Pick<CyaGame, "meta" | "anchor">): T | null {
  const kept = game.meta.gameCyaCast as { anchor?: string; cast?: T } | null | undefined;
  return kept && kept.anchor === game.anchor && kept.cast ? structuredClone(kept.cast) : null;
}

/** One fight at the table: its rules, on the party's sheets as they are now. */
export interface CyaTable {
  provider: CyaProvider;
  /** The party's sheets as the last step left them, for a game that keeps them. */
  lives?: RulesetLiveStates;
  /** Brings the saved fight up to the sheets, which may have changed since: before every step. */
  refresh?(state: CyaState): void;
  /** Writes what a step changed back to the game, inside the step's own save. The chat's metadata queue is held there
   *  and in `finish`: a patchMetadata takes `metadataQueueHeld: true`. False, with nothing written, where a sheet has
   *  changed since the step read it. */
  keep?(db: DB, state: CyaState): Promise<boolean | void>;
  /** Once, as the fight ends: what it earns and leaves behind. Its lines go on the Game Master's recap. */
  finish?(db: DB, state: CyaState): Promise<string[]>;
}

export interface CyaRules {
  id: string;
  plays(game: CyaGame): boolean;
  /** Puts a fight together. `data.look`, where it is known, is the land it is fought on (a word of the world's kit); the
   *  scene's own words say it otherwise. Throws a CyaRefused with words for the player where it cannot. */
  begin(game: CyaGame): Promise<CyaState>;
  table(game: CyaGame, state: CyaState | null): Promise<CyaTable | null>;
}

export class CyaRefused extends Error {}

/**
 * A fight the player left to the story is told there: the reply to that does not open its screen again, which the tag
 * that begins a fight would do.
 */
export function withFightLeftToStory(reply: string, player: string | null | undefined): string {
  if (!/\[combat_result\][^[]*OUTCOME: NOT PLAYED/u.test(player ?? "")) return reply;
  // (`[combat: enemies="..."]` is the older tag that begins one)
  return reply.replace(/[ \t]*\[(?:state:\s*combat\s*|combat:(?:[^\]"]|"[^"]*")*)\]/giu, "").trimEnd();
}
