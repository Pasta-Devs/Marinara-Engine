// Game: the human DM's AI tools (constants/game-dm-mode.ts). One model call that writes a scene draft from the DM's
// notes, polishes the DM's own rough scene, or suggests what could happen next. Nothing is stored: the text goes back
// to the DM's composer, where they change any word before they send it.
import {
  extractLeadingThinkingBlocks,
  gameContentBoundariesBlock,
  gameDmSettingsFromMetadata,
  resolveGameContentBoundaries,
  resolveGameRatingGuidelines,
  parseGmTags,
  readGameDmTurn,
  type GameCharacterCard,
  type GameRouteDmAssistInput,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logDebugOverride, logger } from "../../lib/logger.js";
import { getChatGenerationTimeoutMs, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { clampGenerationMaxOutputTokens } from "../generation/output-token-limits.js";
import {
  createGameMainProvider,
  gameGenOptions,
  resolveConnection,
  runGameChatComplete,
  type ResponseAbortSignal,
} from "./game-generation-runtime.js";
import { formatInitialGameGmConnectionError } from "./initial-game-setup.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { parseMeta } from "./game-chat-records.js";

/** How many of the latest messages the DM's tools read. */
const DM_ASSIST_HISTORY = 24;

type HistoryRow = { role: string; content: string };

/** The recent story as plain lines for the DM's tools: the Game Master's scenes without their commands, and each
 *  player's move with the DM's own scene and directions marked. */
export function dmAssistTranscript(rows: readonly HistoryRow[]): string {
  const lines: string[] = [];
  for (const row of rows.slice(-DM_ASSIST_HISTORY)) {
    if (row.role === "assistant" || row.role === "narrator") {
      const text = (parseGmTags(row.content).cleanContent || "").trim();
      if (text) lines.push(`GM:\n${text}`);
    } else if (row.role === "user") {
      const parts = readGameDmTurn(row.content);
      if (parts.action) lines.push(`PLAYER: ${parts.action}`);
      if (parts.narration) lines.push(`DM SCENE:\n${parts.narration}`);
      for (const direction of parts.directions) lines.push(`DM NOTE: ${direction}`);
    }
  }
  return lines.join("\n\n");
}

/** The prompt for one DM tool. */
export function buildDmAssistPrompt(args: {
  kind: GameRouteDmAssistInput["kind"];
  text: string;
  transcript: string;
  story: string;
  storyArc: string;
  partyNames: string[];
  setting: string;
  language: string;
  difficulty?: string;
  /** The game's rating guidelines and the player's hard limits, which the DM's tools keep to as the GM does. */
  rating?: string;
  boundaries?: readonly string[];
}): { system: string; user: string } {
  const notes = args.text.trim();
  const tasks: Record<GameRouteDmAssistInput["kind"], string> = {
    polish: `Polish the DM's rough scene below into vivid game prose. Keep every event, name, line of dialogue and outcome the DM wrote, in the same order; add nothing that happens. Improve only wording, rhythm and sensory detail.`,
    ideas: `Suggest four short, different ideas for what could happen next, each one or two sentences, as a numbered list. Mix them: one quiet or social, one complication, one that moves the DM's story forward, one surprise. ${notes ? "Lean on the DM's notes below." : ""}`,
    draft: `Write the next scene from the DM's notes below, ready for the DM to edit and send. Write 1-4 short paragraphs of narration with any NPC dialogue in quotes. Tell only what the notes ask for; end where the players can act. Never decide what a player character does or says.`,
    npc: `Make one new person the DM can bring into the scene${notes ? `, from the DM's notes below` : ", who fits where the story is now"}. Write exactly four short lines: "Name: ...", "Look: ...", "Wants: ...", "Secret: ...". Give them a name that fits the setting and is not already in the story.`,
    encounter: `Design one fight that fits this party and the game's difficulty (${args.difficulty || "normal"})${notes ? `, from the DM's notes below` : ", where the story is now"}. First line: "Foes: " and the foes with counts, as in "Foes: 3 bandits, 1 bandit captain". Then two short lines: "Where: ..." (the ground and what is in it) and "Twist: ..." (one thing that makes it more than trading blows). Keep the foes beatable by this party.`,
    recap: `Recap the story so far for the DM in 4-8 short bullet points, oldest first: what happened, who the party met, and what is still open. Then one line "Open threads: ..." listing what the players have not followed up yet. Use only what the story says.`,
  };
  const task = tasks[args.kind];
  const system = [
    `You help a human Dungeon Master (the DM) run a tabletop-style role-playing game. You write for the DM's eyes: they review and edit your text before anyone else sees it.`,
    task,
    `Write in ${args.language || "English"}. Output only the text, with no heading, preface or notes.`,
    `Keep to the story so far and the DM's story. Never reveal a secret before the story reaches it.`,
    ...(args.rating ? [`<rating_guidelines>`, args.rating, `</rating_guidelines>`] : []),
    ...(args.boundaries?.length ? [gameContentBoundariesBlock(args.boundaries, true)] : []),
  ]
    .filter(Boolean)
    .join("\n");
  const user = [
    args.setting ? `<setting>\n${args.setting}\n</setting>` : "",
    args.partyNames.length ? `<party>\n${args.partyNames.join(", ")}\n</party>` : "",
    args.story ? `<dm_story>\n${args.story}\n</dm_story>` : "",
    args.storyArc ? `<story_arc>\n${args.storyArc}\n</story_arc>` : "",
    args.transcript ? `<story_so_far>\n${args.transcript}\n</story_so_far>` : "",
    notes && args.kind !== "recap"
      ? `<${args.kind === "polish" ? "dm_scene" : "dm_notes"}>\n${notes}\n</${args.kind === "polish" ? "dm_scene" : "dm_notes"}>`
      : args.kind === "draft"
        ? `<dm_notes>\nContinue the scene naturally.\n</dm_notes>`
        : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return { system, user };
}

export function createDmAssist(db: DB) {
  return async function assistDm(
    input: GameRouteDmAssistInput,
    abortSignal: ResponseAbortSignal,
  ): Promise<{ text: string } | GameRouteRefusal> {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat || chat.mode !== "game") return new GameRouteRefusal(404, { error: "Game not found" });
    if (input.kind === "polish" && !input.text.trim())
      return new GameRouteRefusal(400, { error: "Write the scene to polish first" });
    const meta = parseMeta(chat.metadata);
    const setup = (meta.gameSetupConfig ?? {}) as Record<string, unknown>;
    const dm = gameDmSettingsFromMetadata(meta);
    const rows = (await chats.listMessagesPaginated(input.chatId, DM_ASSIST_HISTORY)) as HistoryRow[];
    // Each member with what makes them strong (class, level, health), so a designed fight fits this party.
    const partyNames = Array.isArray(meta.gameCharacterCards)
      ? (meta.gameCharacterCards as Array<Partial<GameCharacterCard>>)
          .slice(0, 12)
          .map((card) => {
            if (typeof card.name !== "string" || !card.name.trim()) return "";
            const level = typeof card.marinara?.level === "number" ? card.marinara.level : undefined;
            const hp = card.rpgStats?.hp;
            const facts = [
              typeof card.class === "string" ? card.class.trim().slice(0, 40) : "",
              level !== undefined ? `level ${level}` : "",
              hp && typeof hp.max === "number" ? `HP ${hp.value}/${hp.max}` : "",
            ].filter(Boolean);
            return facts.length ? `${card.name.trim()} (${facts.join(", ")})` : card.name.trim();
          })
          .filter(Boolean)
      : [];
    const prompt = buildDmAssistPrompt({
      kind: input.kind,
      text: input.text,
      transcript: dmAssistTranscript(rows),
      story: dm.story,
      storyArc: typeof meta.gameStoryArc === "string" ? meta.gameStoryArc : "",
      partyNames,
      setting: [setup.genre, setup.setting, setup.tone].filter((part) => typeof part === "string" && part).join(" / "),
      language: typeof setup.language === "string" ? setup.language : "English",
      difficulty: typeof setup.difficulty === "string" ? setup.difficulty : "",
      rating: resolveGameRatingGuidelines(setup),
      boundaries: resolveGameContentBoundaries(setup),
    });
    const debug = input.debugMode === true || isDebugAgentsEnabled();
    const connections = createConnectionsStorage(db);
    try {
      const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, null, chat);
      const provider = await createGameMainProvider(connections, conn, baseUrl);
      const messages = [
        { role: "system" as const, content: prompt.system },
        { role: "user" as const, content: prompt.user },
      ];
      logDebugOverride(debug, "[game/dm-assist] %s prompt:\n%s\n\n%s", input.kind, prompt.system, prompt.user);
      const options = gameGenOptions(
        conn.model,
        {
          temperature: 0.9,
          maxTokens: clampGenerationMaxOutputTokens({
            provider: conn.provider,
            model: conn.model,
            maxTokens: 2048,
            maxTokensOverride: conn.maxTokensOverride,
          }),
          signal: abortSignal(getChatGenerationTimeoutMs(), "DM tool"),
        },
        defaultGenerationParameters,
        conn.provider,
      );
      const result = await runGameChatComplete(provider, messages, options, "DM tool");
      const text = extractLeadingThinkingBlocks(result.content ?? "").content.trim();
      logDebugOverride(debug, "[game/dm-assist] response (%d chars):\n%s", text.length, text);
      if (!text) return new GameRouteRefusal(502, { error: "The model wrote nothing" });
      return { text };
    } catch (error) {
      const failure = formatInitialGameGmConnectionError(error);
      logger.warn(error, "[game/dm-assist] Failed for %s", input.chatId);
      return new GameRouteRefusal(failure.statusCode, { error: failure.message });
    }
  };
}
