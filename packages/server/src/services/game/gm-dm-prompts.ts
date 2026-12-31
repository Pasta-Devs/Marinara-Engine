// What the Game Master is told when a human runs the game with it (constants/game-dm-mode.ts): a Co-DM who
// directs it, or a Dungeon Master who writes the scenes it stages. With the AI Game Master alone every
// function here returns nothing, so its prompts stay as they were.
import { resolveGameDmSettings, type GameDmSettings } from "@marinara-engine/shared";

/** The Game Master's side of a human-run game, for the GM prompt context. */
export type GmDmContext = Pick<GameDmSettings, "mode" | "aiStartsFights" | "aiPlaysParty" | "story" | "now" | "fight">;

function fightLine(dm: GmDmContext): string {
  return dm.aiStartsFights
    ? `Fights: you may start a fight when the story calls for one, as usual, and you always start one the DM calls for.`
    : `Fights: the DM decides them. Never start a fight on your own. Start one only when the DM's scene or a direction calls for it, against the foes it names; until then, danger stays a threat the DM can turn into a fight.${dm.mode === "co" ? ` A player who attacks someone, the Co-DM's own character included, starts a fight too.` : ""}`;
}

/** The system prompt's block on who runs the game. Empty with the AI Game Master alone. */
export function gmDmRoleBlock(dm: GmDmContext | null | undefined): string {
  if (!dm || dm.mode === "ai") return "";
  const lines =
    dm.mode === "co"
      ? [
          `A human Co-DM runs this game with you. You still narrate and run the rules, dice, sheets, NPCs and fights, but the Co-DM decides where the story goes.`,
          `A player message line that starts with [DM direction] is the Co-DM speaking to you alone. Each direction is binding: carry it out in your next reply as written (unless it breaks a content boundary), and keep following a standing direction until the Co-DM changes it.`,
          `Directions are secret. Never quote, mention or hint at one in the scene, and never let a character react to it: the players only see what happens.`,
          fightLine(dm),
        ]
      : [
          `A human Dungeon Master (the DM) runs this game. The DM writes the story; you are their assistant behind the scenes. The DM is not a character in the story, so there is no player character: where other instructions say to narrate in the second person from the player character's view, tell the scene in the third person instead, naming the party members.`,
          `A player message part that starts with [DM narration] is the scene the DM wrote. You stage it: keep the DM's words and events, set them in the scene format, and run everything the scene implies (rules, dice, character sheets, items, NPCs, scene changes, music, fights).`,
          `Never invent events, NPC actions, discoveries, rewards or outcomes the DM did not write. Where the DM leaves something open, leave it open for the DM to decide. The one exception is a fight the DM started: there you play the foes' turns by the rules, but the DM decides how it ends.`,
          dm.aiPlaysParty
            ? `After the DM's scene you may add short reactions from the party members you play, in character, to what just happened. They never make a big choice, start a fight or move the story on by themselves.`
            : `Write no lines for party members beyond what the DM wrote: their players speak for them.`,
          `A part that starts with [DM direction] is a note from the DM to you alone. Follow it, and never show it in the scene.`,
          fightLine(dm),
        ];
  return [`<dungeon_master>`, ...lines, `</dungeon_master>`].join("\n");
}

/** The story the DM wrote, for the system prompt. Empty when there is none. */
export function gmDmStoryBlock(dm: GmDmContext | null | undefined): string {
  const story = dm?.story?.trim();
  if (!story) return "";
  return [
    `<dm_story_secret>`,
    `The story the ${dm!.mode === "ai" ? "player" : "DM"} wrote for this campaign. It is canon and outranks your own story arc: steer toward its beats, keep its secrets until the story reveals them, and change it only when told to. Never reveal it to the players or the party.`,
    story,
    ...(dm!.now ? [``, `The story is at this step now: ${dm!.now}. Play toward it; don't skip ahead of it.`] : []),
    `</dm_story_secret>`,
  ].join("\n");
}

/** The party line of the system prompt when the human is the Dungeon Master and has no character. */
export const GM_DM_PLAYER_LINE = `Player: the Dungeon Master, who writes the story and is not a character in it.`;

/** The turn reminder's rules on the player's input with a human Dungeon Master, in place of the usual ones. */
export function gmDmPlayerInputLines(dm: GmDmContext | null | undefined): string[] {
  if (dm?.mode !== "player") return [];
  return [
    `- The DM's scene is the turn: tell it, then let anyone else's moves in the same turn play out only as far as the DM's scene allows.`,
    `- Treat only quoted text as spoken aloud. Keep each speaker the DM gave a line to; never move a line to another character.`,
    `- CRITICAL: NEVER echo dialogue the scene already told. NO PARROTING!`,
    `- End where the DM takes over: after the DM's scene${dm.aiPlaysParty ? " and the party's short reactions" : ""}.`,
  ];
}

/** This turn's DM parts, for the turn reminder: the scene to stage and the directions to follow. */
export function gmDmTurnLines(
  dm: GmDmContext | null | undefined,
  turn: { narration: string | null; directions: string[] } | null | undefined,
): string[] {
  if (!dm || dm.mode === "ai" || !turn || (!turn.narration && !turn.directions.length)) return [];
  const lines: string[] = [];
  if (turn.narration) {
    lines.push(
      ``,
      `DM SCENE THIS TURN:`,
      `The DM wrote this turn's scene (the [DM narration] part of the latest player message). Stage it now:`,
      `- Tell it in the scene format, keeping the DM's sentences and dialogue nearly word for word. Fix only clear typos. Split it into narration beats and [Name] lines with fitting expressions.`,
      `- A note in double parentheses ((like this)) is the DM speaking to you: follow it and leave it out of the scene.`,
      `- Add the commands the scene implies: sheet and item changes, the checks or rolls the DM asks for, scene, background and music changes, and a fight the DM starts.`,
      dm.aiPlaysParty
        ? `- Then the party members you play may react briefly, and the reply ends. Add no events of your own.`
        : `- Then the reply ends. Add no events and no party lines of your own.`,
    );
  }
  if (turn.directions.length) {
    lines.push(
      ``,
      `DM DIRECTIONS THIS TURN (secret, binding, never shown in the scene):`,
      ...turn.directions.map((direction) => `- ${direction.replace(/\s+/gu, " ").trim()}`),
    );
  }
  return lines;
}

/** What world setup is told about a human-run game: the story the human wrote, which the world, its story arc and
 *  its plot twists are built around, and that the human DM will tell the scenes. Empty with the AI Game Master alone
 *  and no story. */
export function gameSetupDmLines(config: Parameters<typeof resolveGameDmSettings>[0]): string[] {
  const dm = resolveGameDmSettings(config);
  const lines: string[] = [];
  if (dm.mode === "player")
    lines.push(
      `Who runs the game: a human Dungeon Master writes the scenes, and the Game Master stages them. Build a world, NPCs and story arc the DM can draw on; the DM is no character in the party.`,
    );
  else if (dm.mode === "co")
    lines.push(`Who runs the game: the Game Master, directed by a human Co-DM who decides where the story goes.`);
  if (dm.story)
    lines.push(
      ``,
      `The story the ${dm.mode === "ai" ? "player" : "DM"} wrote for this campaign (canon: build the world, storyArc, plotTwists and starting situation to fit it, keep its names and events, and fill in only what it leaves open):`,
      dm.story,
    );
  return lines;
}

/** What the session wrap-up is told about a human-run game: who ran it, that their story stays canon, and that
 *  DM notes in the transcript are directions, not events. Empty with the AI Game Master alone and no story. */
export function gmDmConclusionLines(dm: GmDmContext | null | undefined): string[] {
  if (!dm || (dm.mode === "ai" && !dm.story)) return [];
  const who =
    dm.mode === "player"
      ? "A human Dungeon Master (the DM) ran this session"
      : dm.mode === "co"
        ? "A human Co-DM directed this session"
        : "";
  return [
    `<dungeon_master>`,
    ...(who
      ? [
          `${who}. Lines tagged [DM narration] are the scenes the DM wrote; lines tagged [DM direction] and notes in ((double parentheses)) are the DM's private notes to the Game Master, not events. Never treat a note as something that happened, and never quote one in the summary.`,
          dm.mode === "player"
            ? `The DM is not a party member: leave them out of party dynamics and character cards.`
            : ``,
        ].filter(Boolean)
      : []),
    ...(dm.story
      ? [
          `The story the ${dm.mode === "ai" ? "player" : "DM"} wrote is canon. Keep storyArc in line with it, and make nextSessionPlan lead toward its next steps${dm.now ? ` (it is at: ${dm.now})` : ""} instead of replacing them. Keep its secrets out of the summary.`,
          `<dm_story_secret>`,
          dm.story,
          `</dm_story_secret>`,
        ]
      : []),
    `</dungeon_master>`,
  ];
}

/** The DM's fight tracker, for the turn reminder while a fight is told in the story: the round and each foe as the
 *  DM keeps them. The DM's numbers are the truth: the Game Master narrates from them and never contradicts them. */
export function gmDmFightLines(dm: GmDmContext | null | undefined): string[] {
  const fight = dm && dm.mode !== "ai" ? dm.fight : undefined;
  if (!fight?.foes.length) return [];
  const foe = (f: NonNullable<GmDmContext["fight"]>["foes"][number]) =>
    [
      f.name,
      f.hp !== undefined ? `${f.hp}${f.max ? `/${f.max}` : ""} HP` : "",
      f.status ?? "",
      f.out ? "out of the fight" : "",
    ]
      .filter(Boolean)
      .join(", ");
  return [
    ``,
    `DM FIGHT TRACKER (the DM's own numbers: narrate from them, never contradict them):`,
    `- Round ${fight.round}.`,
    ...fight.foes.map((f) => `- ${foe(f)}`),
  ];
}
