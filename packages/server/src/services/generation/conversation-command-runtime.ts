import type { RoleplayDmThreadPrompt } from "../conversation/roleplay-dm-thread.js";
import { currentRoomGeneration, roomConversationCommandAllowed } from "../multiplayer/generation-policy.js";
import {
  BUILT_IN_AGENTS,
  CONVERSATION_COMMAND_AGENT_IDS,
  getTurnGameEngine,
  isConversationCommandToggleOn,
  normalizeMusicPlayerSource,
  readConversationCommandToggles as readStoredConversationCommandToggles,
  type ChatMode,
  type ConversationCommandKey,
  type ConversationCommandToggles,
  type WrapFormat,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import type { CharacterCommand } from "../conversation/character-commands.js";
import { wrapContent } from "../prompt/format-engine.js";
import { resolveSpotifyCredentials, spotifyHasScope } from "../spotify/spotify.service.js";
import { getActiveTurnGame } from "../turn-games/turn-game-runner.service.js";
import { describeHapticDeviceType, getChatHapticIntifaceUrl } from "./haptic-runtime.js";
import {
  listCapabilityConversationCommandInstructions,
  listCapabilityTurnGameCommands,
  turnGameTypeForCommand,
  type CapabilityTurnGameCommand,
} from "../capability-packages/capability-command-registry.service.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { resolveConversationSelfieConnectionId } from "./conversation-selfie-connection.js";
import { galleryPictureListLines, loadGalleryPictureOffers } from "./gallery-picture-command.js";

type ChatRowForCommands = {
  id: string;
  mode?: string | null;
  name?: string | null;
  characterIds?: unknown;
};

type CharacterRowForCommands = {
  data?: unknown;
};

type ConversationCommandsChatsStore = {
  list(): Promise<ChatRowForCommands[]>;
};

type ConversationCommandsCharactersStore = {
  getById(id: string): Promise<CharacterRowForCommands | null>;
};

export function readConversationCommandToggles(metadata: Record<string, unknown>): ConversationCommandToggles {
  return readStoredConversationCommandToggles(metadata.conversationCommandToggles);
}

/** `key` is a built-in command, or a package command's type such as `wordle` (see listCapabilityTurnGameCommands). */
export function isConversationCommandEnabled(metadata: Record<string, unknown>, key: string): boolean {
  return (
    roomConversationCommandAllowed(key) && isConversationCommandToggleOn(readConversationCommandToggles(metadata), key)
  );
}

function getConversationCommandKey(command: CharacterCommand): string | null {
  switch (command.type) {
    // A package turn game's toggle is keyed by its command type (`uno`, `wordle`). Other package commands have no
    // toggle, so one whose type matches a built-in key (`music`) is not gated by that key's switch or agent.
    case "capability":
      return getTurnGameEngine(turnGameTypeForCommand(command.commandType)) ? command.commandType : null;
    case "schedule_update":
      return "schedule_update";
    case "cross_post":
      return "cross_post";
    case "selfie":
      return "selfie";
    case "video":
      return "video";
    case "memory":
      return "memory";
    case "scene":
      return "scene";
    case "call":
      return "call";
    case "uno":
      return "uno";
    case "chess":
      return "chess";
    case "poker":
      return "poker";
    case "eightball":
      return "eightball";
    case "tic_tac_toe":
      return "tic_tac_toe";
    case "rock_paper_scissors":
      return "rock_paper_scissors";
    case "spotify":
    case "youtube":
      return "music";
    case "haptic":
      return "haptic";
    case "influence":
      return "influence";
    case "note":
      return "note";
    case "react":
      return "react";
    case "gallery":
      return "gallery";
    default:
      return null;
  }
}

function isConversationCommandAvailable(key: string): boolean {
  const packageAgentId = Object.hasOwn(CONVERSATION_COMMAND_AGENT_IDS, key)
    ? CONVERSATION_COMMAND_AGENT_IDS[key as ConversationCommandKey]
    : undefined;
  return !packageAgentId || BUILT_IN_AGENTS.some((agent) => agent.id === packageAgentId);
}

export function filterEnabledConversationCommands(
  commands: CharacterCommand[],
  metadata: Record<string, unknown>,
): CharacterCommand[] {
  return commands.filter((command) => {
    if (!roomConversationCommandAllowed(command.type)) return false;
    const key = getConversationCommandKey(command);
    return key === null || (isConversationCommandAvailable(key) && isConversationCommandEnabled(metadata, key));
  });
}

/** The prompt line for a package's turn game, worded like the built-in games' lines. */
function describePackageTurnGameCommand(game: CapabilityTurnGameCommand, personaName: string): string[] {
  const tag = `[${game.tag}]`;
  const label = game.gameLabel;
  if (game.maxPlayers <= 1) {
    return [
      `- ${tag} - start a game of ${label} for ${personaName}. Include this ONLY when ${personaName} wants to play ${label} and you are happy for them to play right now. ${label} seats only ${personaName}: you do not take a seat, but you can watch and react in character. The system sets up and runs the game, so you do NOT describe the board or narrate moves.`,
      `   If now is a bad moment, say so in character and do NOT include ${tag}. Saying yes IS including ${tag}.`,
    ];
  }
  if (game.maxPlayers === 2) {
    return [
      `- ${tag} - start a one-on-one game of ${label} against ${personaName}. Include this ONLY when ${personaName} proposes playing ${label} and YOU are willing to play right now. ${label} seats exactly two players: ${personaName} and you. Whichever character includes ${tag} takes the opponent's seat. The system sets up and runs the game, so you do NOT describe the board or narrate moves.`,
      `   If you'd rather not play, say so in character and do NOT include ${tag}. Agreeing to play IS including ${tag}.`,
    ];
  }
  return [
    `- ${tag} - start a game of ${label} at the table. Include this ONLY when ${personaName} proposes playing ${label} and you are willing to play right now. The system seats ${personaName} plus the characters who are around and runs the game, so you do NOT narrate the setup or anyone's moves.`,
    `   If you are busy, tired, or simply don't feel like it, just say so in character and do NOT include ${tag}. Agreeing to play IS including ${tag}.`,
  ];
}

export async function isConversationYoutubeCommandAvailable(storage: {
  getByType(type: string): Promise<{ settings?: unknown } | null>;
}): Promise<boolean> {
  const agent = (await storage.getByType("spotify")) ?? (await storage.getByType("youtube"));
  const settings = parseJsonRecord(agent?.settings);
  return typeof settings.youtubeApiKey === "string" && settings.youtubeApiKey.trim().length > 0;
}

/** The story a Conversation can pass things on to: its linked chat, or the Roleplay that opened a private DM chat. */
export type ConversationCommandStory = {
  mode: "roleplay" | "game";
  /** Its name, already escaped for the prompt. */
  name: string;
  /** The Conversation is text messages in the story (#10825), not an out-of-character chat about it. */
  inWorld: boolean;
  /** One of its characters, for an example. */
  exampleName: string | null;
};

/**
 * [influence] and [note] as the commands list words them (#11157). In a story's own texts the player's and characters'
 * words reach the Roleplay by themselves, so the influence is the gist that should have consequences there.
 */
export function storyCommandLines(args: {
  story: ConversationCommandStory;
  influenceEnabled: boolean;
  noteEnabled: boolean;
  /** This exchange answers a text from the Roleplay. */
  answersRoleplayText: boolean;
  personaName: string;
}): { influence: string[]; note: string[] } {
  const { story, personaName } = args;
  const place = story.mode === "game" ? "game" : "roleplay";
  const influence = !args.influenceEnabled
    ? []
    : story.inWorld
      ? [
          `- [influence: summary="what the characters in the roleplay should know, feel or do because of these texts"] - pass something from this chat on to the roleplay "${story.name}". These texts happen in that story, so what is said here should have consequences there. Use this freely, whenever something here matters to the story: news, a plan or a promise, a confession, a fight, a change of mood, a joke that will come up again, someone on their way. Plain small talk can stay here.`,
          ...(args.answersRoleplayText
            ? [
                `   You are in the middle of texts that started in the roleplay, and the story is waiting for what comes of them. Once something does, pass it on.`,
              ]
            : []),
          `   Example: ${personaName} texts "I'll be at the café in ten minutes" → you reply normally AND include [influence: summary="${personaName} texted that they'll be at the café in ten minutes."]`,
        ]
      : story.mode === "game"
        ? [
            `- [influence: summary="what should happen or change in the game because of this conversation"] - steer the game "${story.name}", once, on its next turn. Use this when something said here should cross over into the game.`,
            `   Example: the group agrees to visit the merchant district next → you reply normally AND include [influence: summary="The group agreed they want to head to the merchant district next and look for supplies."]`,
          ]
        : [
            `- [influence: summary="what should happen or change in the roleplay because of this conversation"] - steer the roleplay "${story.name}", once, on its next turn. Use this when something said here should cross over into the roleplay.`,
            `   Example: ${personaName} says "tell ${story.exampleName ?? "them"} to meet us at the tavern" → you reply normally AND include [influence: summary="The group discussed meeting at the tavern. ${personaName} wants everyone to head there."]`,
          ];
  const note = args.noteEnabled
    ? [
        `- [note: text="a fact the ${place} should keep remembering"] - save a lasting fact for the ${place} "${story.name}": ${
          story.mode === "game"
            ? "an established world fact, an ongoing party dynamic, a recurring NPC trait, a secret"
            : "a promise made, a secret revealed, a name learned, something that stays true"
        }. It is shown there on every future turn until ${personaName} clears it, so use notes sparingly${
          args.influenceEnabled ? ", and [influence] for what matters now" : ""
        }.`,
      ]
    : [];
  return { influence, note };
}

const COMMANDS_INTRO = [
  `Here are your optional, hidden commands you may use if you wish to, but only when they genuinely fit the conversation:`,
  `Write the commands in this list exactly in the square-bracket form shown, never as XML or HTML tags.`,
  ``,
];

/** The [influence] and [note] part of the commands list, for a prompt preview: previews leave the other commands out. */
export function buildStoryCommandsPreview(args: {
  story: ConversationCommandStory | null;
  /** This exchange answers a text from the Roleplay. */
  answersRoleplayText?: boolean;
  chatMeta: Record<string, unknown>;
  personaName: string;
  wrapFormat: WrapFormat;
}): string | null {
  if (!args.story || args.chatMeta.characterCommands === false) return null;
  const { influence, note } = storyCommandLines({
    story: args.story,
    influenceEnabled: isConversationCommandEnabled(args.chatMeta, "influence"),
    noteEnabled: isConversationCommandEnabled(args.chatMeta, "note"),
    answersRoleplayText: args.answersRoleplayText === true,
    personaName: args.personaName,
  });
  const lines = [...influence, ...(influence.length && note.length ? [""] : []), ...note];
  return lines.length ? wrapContent([...COMMANDS_INTRO, ...lines].join("\n"), "commands", args.wrapFormat) : null;
}

export async function buildConversationCommandsReminder(args: {
  enabled: boolean;
  /** The Roleplay DM this exchange answers, if any: meeting its sender in person is not a [scene] (#10825). */
  roleplayDmThread?: RoleplayDmThreadPrompt | null;
  /** Where [influence] and [note] go; without one they aren't offered. */
  story?: ConversationCommandStory | null;
  chatMode: ChatMode;
  chatMeta: Record<string, unknown>;
  characterIds: string[];
  personaName: string;
  chatId: string;
  musicPlayerEnabled?: boolean;
  musicPlayerSource?: string | null;
  chats: ConversationCommandsChatsStore;
  chars: ConversationCommandsCharactersStore;
  agentsStore: Parameters<typeof resolveSpotifyCredentials>[0];
  db: Parameters<typeof getActiveTurnGame>[0];
  wrapFormat: WrapFormat;
  resolvePromptMacros: (value: string) => string;
  /** False while the Video Run Interval holds back automatic videos. */
  videoCommandAllowed?: boolean;
}): Promise<string | null> {
  if (!args.enabled) return null;
  const { chatMeta, chatMode, characterIds, personaName } = args;
  const scheduleCommandEnabled = isConversationCommandEnabled(chatMeta, "schedule_update");
  const crossPostCommandEnabled = isConversationCommandEnabled(chatMeta, "cross_post");
  const selfieCommandEnabled =
    isConversationCommandAvailable("selfie") && isConversationCommandEnabled(chatMeta, "selfie");
  // Video messages cost a video request each, so they stay off until Generated Videos is turned on.
  const videoCommandEnabled =
    isConversationCommandAvailable("video") &&
    roomConversationCommandAllowed("video") &&
    readConversationCommandToggles(chatMeta).video === true &&
    args.videoCommandAllowed !== false;
  const memoryCommandEnabled = isConversationCommandEnabled(chatMeta, "memory");
  const sceneCommandEnabled = isConversationCommandEnabled(chatMeta, "scene");
  const reactCommandEnabled = isConversationCommandEnabled(chatMeta, "react");
  const callCommandEnabled = isConversationCommandAvailable("call") && isConversationCommandEnabled(chatMeta, "call");
  const musicCommandEnabled =
    isConversationCommandAvailable("music") && isConversationCommandEnabled(chatMeta, "music");
  const hapticCommandEnabled =
    isConversationCommandAvailable("haptic") && isConversationCommandEnabled(chatMeta, "haptic");
  const activeMusicCommandSource =
    args.musicPlayerEnabled === false ? null : normalizeMusicPlayerSource(args.musicPlayerSource);

  // Discover other chats this character is in (for cross_post targets + memory targets)
  const allChatsForCrossPost = currentRoomGeneration() ? [] : await args.chats.list();
  const crossPostTargets: string[] = [];
  const memoryTargetCharIds = new Set<string>();
  for (const c of allChatsForCrossPost) {
    if (c.id === args.chatId || c.mode !== "conversation") continue;
    const cCharIds: string[] =
      typeof c.characterIds === "string" ? JSON.parse(c.characterIds as string) : (c.characterIds as string[]);
    if (characterIds.some((id) => cCharIds.includes(id))) {
      crossPostTargets.push(c.name || c.id);
      // Collect character IDs from shared group chats (groups = 2+ characters)
      if (cCharIds.length > 1) {
        for (const id of cCharIds) {
          if (!characterIds.includes(id)) memoryTargetCharIds.add(id);
        }
      }
    }
  }
  // Also check if the CURRENT chat is a group: characters in this chat can target each other
  if (characterIds.length > 1) {
    for (const id of characterIds) memoryTargetCharIds.add(id);
  }

  // Resolve memory target names
  const memoryTargetNames: string[] = [];
  for (const tid of memoryTargetCharIds) {
    const tRow = await args.chars.getById(tid);
    if (tRow) {
      const tData = JSON.parse(tRow.data as string);
      if (tData.name) memoryTargetNames.push(tData.name);
    }
  }

  // Selfies need an image model: the chat's Selfie model, else the default Images model.
  const hasImageGen =
    chatMode === "conversation" && isConversationCommandEnabled(chatMeta, "selfie")
      ? !!(await resolveConversationSelfieConnectionId(chatMeta, createConnectionsStorage(args.db)))
      : !!chatMeta.imageGenConnectionId;
  let conversationSpotifyCommandsAvailable = false;
  let conversationYoutubeCommandsAvailable = false;
  if (chatMode === "conversation" && musicCommandEnabled && activeMusicCommandSource === "spotify") {
    try {
      const spotifyCredentials = await resolveSpotifyCredentials(args.agentsStore, { refreshSkewMs: 60_000 });
      if (
        "accessToken" in spotifyCredentials &&
        spotifyHasScope(spotifyCredentials.scopes, "user-modify-playback-state")
      ) {
        conversationSpotifyCommandsAvailable = true;
      } else {
        const spotifyReason =
          "error" in spotifyCredentials ? spotifyCredentials.error : "missing user-modify-playback-state scope";
        logger.debug("[spotify/conversation] Song command unavailable: %s", spotifyReason);
      }
    } catch (err) {
      logger.debug(err, "[spotify/conversation] Failed to check Spotify command availability");
    }
  } else if (chatMode === "conversation" && musicCommandEnabled && activeMusicCommandSource === "youtube") {
    conversationYoutubeCommandsAvailable = await isConversationYoutubeCommandAvailable(args.agentsStore);
  }

  const commandLines: string[] = [...COMMANDS_INTRO];
  let availableCommandCount = 0;
  const addCommandLines = (...lines: string[]) => {
    commandLines.push(...lines, ``);
    availableCommandCount += 1;
  };

  if (scheduleCommandEnabled) {
    addCommandLines(
      `- [schedule_update: status="online|idle|dnd|offline", activity="activity name", duration="number of hours (e.g., 1h)"] - only if you change your own status/activity, for example, if the user asks you to stop what you're doing or if you decide to change them yourself.`,
    );
  }

  if (reactCommandEnabled) {
    addCommandLines(
      `- [react: emoji="😂"] or [react: emoji=":name:"] — if you want to react to the user's message, send it in its own line, using any standard emoji, or a custom one. It posts as a small emoji on their message, the way you'd react in a chat app. You can also react to another character instead by adding their name: [react: emoji="🙄" to "Character Name"]. Use it only when it genuinely fits how your character feels in the moment; it is optional, may stand alone or sit alongside your reply, and choosing a flat reaction or none at all is itself a valid choice.`,
    );
  }

  if (crossPostCommandEnabled && crossPostTargets.length > 0) {
    addCommandLines(
      `- [cross_post: target="${crossPostTargets.map((t) => `"${t}"`).join("|")}"] - if you want to redirect your message to a different chat. Use this when the user suggests you say something in another chat, or when it makes sense to message someone else.`,
      ` Example: ${personaName} says "maybe ask about that in the group chat?" → You respond: [cross_post: target="${crossPostTargets[0] ?? "group chat"}"] Hey guys, does anyone know about…`,
    );
  }

  const storyLines = args.story
    ? storyCommandLines({
        story: args.story,
        influenceEnabled: isConversationCommandEnabled(chatMeta, "influence"),
        noteEnabled: isConversationCommandEnabled(chatMeta, "note"),
        answersRoleplayText: !!args.roleplayDmThread,
        personaName,
      })
    : null;
  if (storyLines?.influence.length) addCommandLines(...storyLines.influence);
  if (storyLines?.note.length) addCommandLines(...storyLines.note);

  if (selfieCommandEnabled && hasImageGen) {
    addCommandLines(
      `- [selfie] or [selfie: context="description of what the selfie shows"] - you send a photo of yourself. Use this when the user asks for a selfie, photo, or pic, or when you want to share what you look like right now.`,
      `   If you say you are sending, sharing, taking, or attaching a selfie/photo/pic, include [selfie] in that same response. Do not only narrate the action.`,
      // Characters only take a selfie together where they chat with each other.
      ...(chatMeta.characterExchanges && characterIds.length >= 2
        ? [
            `   To take it together with other characters in this chat, name them: [selfie: with="Name, Name" context="what it shows"]. Use only the names of characters in this chat, and only when they are really there with you.`,
          ]
        : []),
    );
  }

  // Gallery pictures are opt-in, and each character offers only its own (#10889).
  const galleryOffers = isConversationCommandEnabled(chatMeta, "gallery")
    ? await loadGalleryPictureOffers(
        createCharacterGalleryStorage(args.db),
        (
          await Promise.all(
            characterIds.map(async (id) => ({ id, name: parseJsonRecord((await args.chars.getById(id))?.data).name })),
          )
        ).flatMap(({ id, name }) => (typeof name === "string" && name.trim() ? [{ id, name }] : [])),
      )
    : [];
  if (galleryOffers.length > 0) {
    addCommandLines(
      `- [gallery: id="picture id"] - you send a picture that is already in your own Gallery, chosen from the list below by its description. Use this when the user asks for a photo or pic and one fits, or when sharing one genuinely fits the moment. Send at most one per message, and none when nothing fits.`,
      ...galleryPictureListLines(galleryOffers, "   ", characterIds.length === 1),
    );
  }

  if (videoCommandEnabled && chatMode === "conversation") {
    addCommandLines(
      `- [video] or [video: context="what the clip shows"] - you send a short video message of yourself. Use this when the user asks for a video or clip, or when showing something in motion fits better than a photo. Don't send one with every message.`,
      `   If you say you are sending or recording a video, include [video] in that same response. Do not only narrate the action.`,
    );
  }

  // Memory command: only available when there are valid targets (characters in shared group chats)
  if (memoryCommandEnabled && memoryTargetNames.length > 0) {
    addCommandLines(
      `- [memory: target="${memoryTargetNames.map((n) => `"${n}"`).join("|")}", summary="brief description of what happened"] - create a memory that another character will remember. Use this when something notable happens between you and another character that they would naturally remember (e.g., shared a meal, had an argument, made plans). Don't overuse this; only for genuinely memorable moments.`,
      `   Example: [memory: target="${memoryTargetNames[0]}", summary="watched a movie together and argued about the ending"]`,
    );
  }

  // Scene command: only in conversation mode
  if (sceneCommandEnabled && chatMode === "conversation") {
    addCommandLines(
      `- [scene: scenario="brief description of what happens in this scene", background="place"] - request a mini-roleplay scene branching from this conversation. The user will be asked for POV, tense, and optional prompt wishes before the system plans and creates the scene.`,
      `   Example: You agree to go stargazing → include [scene: scenario="lying on a blanket in the park, looking at the stars together", background="park"]`,
      `   WHEN TO USE: You SHOULD proactively trigger a scene whenever the conversation naturally leads to an activity, outing, or situation that would be more immersive as a scene. Examples:`,
      `   - {{user}} says "I'm coming over" or "Let's go to the park" → trigger a scene for arriving/being at that location.`,
      `   - You invite {{user}} somewhere and they accept → trigger a scene for that activity.`,
      `   - A plan is made (date, trip, hangout, confrontation) and the moment arrives → trigger a scene.`,
      `   - Do NOT wait for {{user}} to explicitly ask for a scene. If the conversation implies you and {{user}} are about to DO something together, initiate the scene yourself.`,
      ...(args.roleplayDmThread
        ? [
            `   - Except: ${args.roleplayDmThread.characterName ? `${args.roleplayDmThread.characterName}'s texts here answer` : "this exchange answers"} a text from the roleplay "${args.roleplayDmThread.roleplayName}". Meeting ${args.roleplayDmThread.characterName ?? "them"} in person continues there, not as a [scene].`,
          ]
        : []),
    );
  }

  if (callCommandEnabled && chatMode === "conversation") {
    addCommandLines(
      `- [call], [call: reason="brief reason"], or [call: reason="brief reason", greeting="first thing to say after ${personaName} answers"] - ring ${personaName} for an audio call. Use this only when a live call naturally fits, such as when you urgently want to talk, when typing is awkward, or when ${personaName} asks you to call. The system will show an incoming call request; do not assume it was answered unless the call starts. If you include greeting, it will play only after ${personaName} accepts.`,
    );
  }

  // Turn-games: conversation mode only, when no game is running yet and at least one other character is present.
  const unoAdvertisable =
    isConversationCommandAvailable("uno") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "uno") &&
    characterIds.length >= 1;
  const chessAdvertisable =
    isConversationCommandAvailable("chess") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "chess") &&
    characterIds.length >= 1;
  const pokerAdvertisable =
    isConversationCommandAvailable("poker") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "poker") &&
    characterIds.length >= 1;
  const eightballAdvertisable =
    isConversationCommandAvailable("eightball") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "eightball") &&
    characterIds.length >= 1;
  const ticTacToeAdvertisable =
    isConversationCommandAvailable("tic_tac_toe") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "tic_tac_toe") &&
    characterIds.length >= 1;
  const rpsAdvertisable =
    isConversationCommandAvailable("rock_paper_scissors") &&
    chatMode === "conversation" &&
    isConversationCommandEnabled(chatMeta, "rock_paper_scissors") &&
    characterIds.length >= 1;
  // Turn games from other packages (Blackjack, Wordle): the same rules, with a line built from the game itself.
  const packageTurnGames =
    chatMode === "conversation" && characterIds.length >= 1
      ? listCapabilityTurnGameCommands().filter((game) => isConversationCommandEnabled(chatMeta, game.commandType))
      : [];
  const noActiveTurnGame =
    (unoAdvertisable ||
      chessAdvertisable ||
      pokerAdvertisable ||
      eightballAdvertisable ||
      ticTacToeAdvertisable ||
      rpsAdvertisable ||
      packageTurnGames.length > 0) &&
    !(await getActiveTurnGame(args.db, args.chatId));
  if (unoAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [uno] - start a game of UNO at the table. Include this ONLY when ${personaName} proposes playing UNO (or cards) and you are willing to play right now. The system deals the cards and runs the game — you do NOT narrate dealing or describe the hands.`,
      `   If you are busy, tired, or simply don't feel like it, just say so in character and do NOT include [uno]. Agreeing to play IS including [uno].`,
      `   Example: ${personaName} says "anyone up for a round of uno?" and you're in → "Oh, you're SO on. [uno]"`,
    );
  }
  if (chessAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [chess] - start a one-on-one chess game against ${personaName}. Include this ONLY when ${personaName} proposes playing chess and YOU are willing to play right now. Chess seats exactly two players: ${personaName} and you — whichever character includes [chess] takes the opponent's seat. The system sets up the board and runs the game — you do NOT describe the board or narrate setup.`,
      `   If you'd rather not play, say so in character and do NOT include [chess]. Agreeing to play IS including [chess].`,
      `   Example: ${personaName} says "up for a game of chess?" and you're in → "Prepare to lose your queen. [chess]"`,
    );
  }
  if (pokerAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [poker] - start a game of Texas Hold'em poker at the table. Include this ONLY when ${personaName} proposes playing poker and you are willing to play right now. The system seats ${personaName} plus every willing character at the table and runs the game — you do NOT narrate dealing, blinds, or describe anyone's cards.`,
      `   If you are busy, tired, or simply don't feel like it, just say so in character and do NOT include [poker]. Agreeing to play IS including [poker].`,
      `   Example: ${personaName} says "who's up for some poker?" and you're in → "Deal me in. [poker]"`,
    );
  }
  if (eightballAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [eightball] - start a one-on-one game of 8-ball pool against ${personaName}. Include this ONLY when ${personaName} proposes playing pool/8-ball and YOU are willing to play right now. 8-ball seats exactly two players: ${personaName} and you — whichever character includes [eightball] takes the opponent's seat. The system racks the table and runs the game — you do NOT describe the table or narrate shots.`,
      `   If you'd rather not play, say so in character and do NOT include [eightball]. Agreeing to play IS including [eightball].`,
      `   Example: ${personaName} says "rack 'em up?" and you're in → "You're breaking. [eightball]"`,
    );
  }
  if (ticTacToeAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [tic_tac_toe] - start a one-on-one tic-tac-toe game against ${personaName}. Include this ONLY when ${personaName} proposes playing tic-tac-toe (or noughts and crosses) and YOU are willing to play right now. Tic-tac-toe seats exactly two players: ${personaName} and you — whichever character includes [tic_tac_toe] takes the opponent's seat. The system sets up the board and runs the game — you do NOT describe the board or narrate moves.`,
      `   If you'd rather not play, say so in character and do NOT include [tic_tac_toe]. Agreeing to play IS including [tic_tac_toe].`,
      `   Example: ${personaName} says "tic-tac-toe?" and you're in → "You're on. [tic_tac_toe]"`,
    );
  }
  if (rpsAdvertisable && noActiveTurnGame) {
    addCommandLines(
      `- [rock_paper_scissors] - start a one-on-one rock-paper-scissors match against ${personaName}. Include this ONLY when ${personaName} proposes playing rock-paper-scissors (or "rps") and YOU are willing to play right now. Rock-paper-scissors seats exactly two players: ${personaName} and you — whichever character includes [rock_paper_scissors] takes the opponent's seat. The system runs the match — you do NOT narrate throws or reveal your choice in advance.`,
      `   If you'd rather not play, say so in character and do NOT include [rock_paper_scissors]. Agreeing to play IS including [rock_paper_scissors].`,
      `   Example: ${personaName} says "rock paper scissors, best of three?" and you're in → "Bring it on. [rock_paper_scissors]"`,
    );
  }

  if (noActiveTurnGame) {
    for (const game of packageTurnGames) addCommandLines(...describePackageTurnGameCommand(game, personaName));
  }

  if (conversationSpotifyCommandsAvailable) {
    addCommandLines(
      `- [spotify: title="Song title", artist="Artist"] - only if you want to play a selected song on the user's active Spotify player. Use this sparingly, when the song choice genuinely fits the moment.`,
    );
  }

  if (conversationYoutubeCommandsAvailable) {
    addCommandLines(
      `- [youtube: query="Song title Artist"] - only if you want to play a selected song on the user's active YouTube player. Use this sparingly, when the song choice genuinely fits the moment.`,
    );
  }

  const capabilityCommandLines = listCapabilityConversationCommandInstructions();
  if (capabilityCommandLines.length > 0) addCommandLines(...capabilityCommandLines);

  // Haptic command: only when devices are connected and haptic feedback is enabled
  const hapticEnabled = chatMeta.enableHapticFeedback === true;
  if (hapticCommandEnabled && hapticEnabled) {
    const { hapticService } = await import("../haptic/buttplug-service.js");
    // Auto-connect to Intiface Central if not already connected
    if (!hapticService.connected) {
      try {
        await hapticService.connect(getChatHapticIntifaceUrl(chatMeta));
      } catch {
        logger.warn("[haptic] Auto-connect to Intiface Central failed — is the server running?");
      }
    }
    if (hapticService.connected && hapticService.devices.length > 0) {
      const deviceDescriptions = hapticService.devices
        .map(
          (device) =>
            `${device.name} (index ${device.index}; ${device.type ?? describeHapticDeviceType(device.capabilities)}; actions: ${device.capabilities.join("|")})`,
        )
        .join(", ");
      addCommandLines(
        `- [haptic: action="supported action", intensity=0.0-1.0, duration=seconds, pattern="steady|tap|pulse|wave|ramp|impact"] or [haptic: action="stop"] - control or stop the user's connected intimate device(s): ${deviceDescriptions}.`,
        `   Match the action to the device and scene. Position controls linear stroking, thrusting, or pumping; inflate controls air-pressure pumping; constrict controls squeezing. Every named pattern works with scalar and position actions. Use the full intensity range when appropriate.`,
        `   Example: *sets a firm, rhythmic pace* [haptic: action="position", intensity=1, duration=3, pattern="pulse"]`,
      );
    }
  }

  if (availableCommandCount === 0) return null;
  commandLines.push(
    `IMPORTANT: Commands are stripped from your message before the user sees it. The rest of your message is shown normally. You can include multiple commands in one message, but you do not need to use any of them unless it makes sense in context.`,
  );

  return wrapContent(args.resolvePromptMacros(commandLines.join("\n")), "commands", args.wrapFormat);
}
