import type { WrapFormat } from "@marinara-engine/shared";

import { sanitizeConnectedGameTranscript } from "../../services/generation/generation-text-utils.js";
import type { ConversationCommandStory } from "../../services/generation/conversation-command-runtime.js";
import { wrapContent } from "../../services/prompt/format-engine.js";
import { sanitizePromptLeaf } from "../../services/prompt/prompt-escaping.js";
import {
  LINKED_ROLEPLAY_STATE_SHARED_KEY,
  isActiveSceneChat,
  readStoryLoop,
  roleplayDmThreadPromptLine,
  roleplayLinkIsInWorld,
  type RoleplayDmThreadPrompt,
} from "../../services/conversation/roleplay-dm-thread.js";
import {
  chatEventReaderOf,
  chatInfoLookup,
  formatChatEventLine,
  roleplayEvents,
} from "../../services/conversation/chat-events.js";
import { linesTokens, newestLinesWithin } from "../../services/conversation/prompt-window.js";
import { readStoryPeople, storyPersonLine, storyPrivacyLine } from "../../services/conversation/story-people.js";
import { storyClockNow } from "../../services/conversation/story-time.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { parseGameStateRow, resolveVisibleGameStateAnchor } from "./generate-route-utils.js";

/** The clock of an in-world story: the time and date its tracker shows, or null when it shows neither. */
export type StoryTime = { now: string | null };

/** How many of the Roleplay's latest events the Conversation reads. */
const CONNECTED_ROLEPLAY_EVENTS = 20;

type ConnectedChatRow = {
  id: string;
  name?: string | null;
  mode?: string | null;
  characterIds?: unknown;
  metadata?: unknown;
  connectedChatId?: string | null;
};

type ConnectedChatMessage = {
  id?: string | null;
  activeSwipeIndex?: number | null;
  extra?: unknown;
  role?: string | null;
  characterId?: string | null;
  content?: unknown;
  createdAt?: string | null;
};

type ConnectedCharacterRow = {
  data?: unknown;
};

type ConnectedChatsStore = {
  getById(id: string): Promise<ConnectedChatRow | null>;
  listMessages(chatId: string): Promise<ConnectedChatMessage[]>;
};

type ConnectedCharactersStore = {
  getById(id: string): Promise<ConnectedCharacterRow | null>;
};

type ConnectedGameStateStore = {
  getLatestCommitted(chatId: string): Promise<Record<string, unknown> | null>;
  getLatest(chatId: string): Promise<Record<string, unknown> | null>;
  getForGeneration(
    chatId: string,
    options?: { preferLatestVisible?: boolean; visibleAnchor?: { messageId: string; swipeIndex: number } | null },
  ): Promise<Record<string, unknown> | null | undefined>;
  getRecent(chatId: string, limit?: number, through?: string | null): Promise<Record<string, unknown>[]>;
};

/** "Location: … | Time: … | Date: …" from a tracker snapshot, or null when it holds none of them. */
function sceneDetailsLine(state: ReturnType<typeof parseGameStateRow> | null, safe: (value: unknown) => string) {
  if (!state) return null;
  const details = [
    state.location ? `Location: ${safe(state.location)}` : null,
    state.time ? `Time: ${safe(state.time)}` : null,
    state.date ? `Date: ${safe(state.date)}` : null,
    state.weather ? `Weather: ${safe(state.weather)}` : null,
    state.temperature ? `Temperature: ${safe(state.temperature)}` : null,
  ].filter(Boolean);
  return details.length > 0 ? details.join(" | ") : null;
}

function parseCharacterIdList(value: unknown): string[] {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export async function resolveConversationConnectedChatContext(args: {
  /** This Conversation, to tell whether its link to a Roleplay is in-world. */
  chatId?: string;
  /**
   * The active characters this prompt is written for, as its caller read them: the chat's own list can change while a
   * reply is being made, and who reads thoughts has to match who the prompt is for.
   */
  characterIds?: readonly string[];
  /** Each character of a group gets their own prompt, instead of one prompt for everyone's reply. */
  repliesIndividually: boolean;
  connectedChatId: unknown;
  /** This Conversation's messages, to tell whether a text from the story still keeps it on the story's time. */
  messages?: readonly ConnectedChatMessage[];
  /** `private`: a "DM with X" chat reading the Roleplay that opened it (#10961). Its texts are always in the story. */
  storyKind?: "linked" | "private";
  /** The Roleplay DM this exchange answers, if any (#10825): its line stands in the block. */
  roleplayDmThread?: RoleplayDmThreadPrompt | null;
  /** `[scene]` is offered, so the DM thread line may name it. */
  sceneEnabled?: boolean;
  chatMeta: Record<string, unknown>;
  personaName: string;
  chats: ConnectedChatsStore;
  chars: ConnectedCharactersStore;
  gameStateStore: ConnectedGameStateStore;
  agentsStore: Parameters<typeof readStoryPeople>[0]["agentsStore"];
  /** Writing as the user (a dry run, or a regenerated user message): no character's thoughts belong in that prompt. */
  impersonate?: boolean;
  wrapFormat: WrapFormat;
  /** Tokens for the other chat's messages and events: past it the oldest are left out. Omitted, all of them go. */
  messageBudget?: number;
}): Promise<{
  connectedChatBlock: string | null;
  commandStory: ConversationCommandStory | null;
  storyTime: StoryTime | null;
  /**
   * A group whose characters each get their own prompt: the block with that character's thoughts and goal (#11202), to
   * take the place of `connectedChatBlock`, which holds nobody's.
   */
  connectedChatBlocksByCharacterId: ReadonlyMap<string, string>;
}> {
  const connectedChatBlocksByCharacterId = new Map<string, string>();
  if (!args.connectedChatId)
    return { connectedChatBlock: null, commandStory: null, storyTime: null, connectedChatBlocksByCharacterId };

  let connectedChatBlock: string | null = null;
  let commandStory: ConversationCommandStory | null = null;
  let storyTime: StoryTime | null = null;
  const connectedChat = await args.chats.getById(args.connectedChatId as string);
  const safe = (value: unknown): string => sanitizePromptLeaf(String(value ?? ""), args.wrapFormat);
  const nestedSection = (content: string, name: string): string => wrapContent(content, name, args.wrapFormat, 1);
  const messageBudget = args.messageBudget ?? Number.POSITIVE_INFINITY;

  if (connectedChat && connectedChat.mode === "roleplay") {
    const rpMessages = await args.chats.listMessages(connectedChat.id);

    const rpCharIds = parseCharacterIdList(connectedChat.characterIds);
    const rpCharNames = new Map<string, string | null>();
    const characterName = async (cid: string) => {
      if (!rpCharNames.has(cid)) {
        const row = await args.chars.getById(cid);
        const name = row ? parseJsonRecord(row.data).name : null;
        rpCharNames.set(cid, typeof name === "string" && name.trim() ? name : null);
      }
      return rpCharNames.get(cid) ?? null;
    };
    for (const cid of rpCharIds) await characterName(cid);

    // What happened there, as this chat may know it (#10961): narration with the texts it embeds, and the cards for
    // what crossed between chats, for this chat's characters only. Rows hidden from the AI, or from any character in
    // this Conversation (`/hide N Name`), stay out of its prompt.
    const thisChat = args.chatId ? await args.chats.getById(args.chatId) : null;
    const reader = await chatEventReaderOf(
      { id: args.chatId ?? "", characterIds: thisChat?.characterIds },
      characterName,
    );
    const events = await roleplayEvents(
      rpMessages,
      {
        reader,
        personaName: args.personaName,
        characterName,
        chatInfo: chatInfoLookup((id) => args.chats.getById(id)),
      },
      CONNECTED_ROLEPLAY_EVENTS,
    );
    const recentMessageLines = newestLinesWithin(
      events.map((event) => formatChatEventLine(event, safe)),
      messageBudget,
    );
    const safeConnectedChatName = safe(connectedChat.name ?? "Connected roleplay");
    // The Roleplay's World State as its tracker shows it: the visible swipe, then committed, then latest (#10811).
    // A linked Game already passed its scene; a linked Roleplay passed only messages.
    const visibleRpStateRow = await args.gameStateStore.getForGeneration(connectedChat.id, {
      preferLatestVisible: true,
      visibleAnchor: resolveVisibleGameStateAnchor(rpMessages),
    });
    const rpState = visibleRpStateRow ? parseGameStateRow(visibleRpStateRow) : null;
    const inWorld =
      args.storyKind === "private" ||
      (!!args.chatId &&
        roleplayLinkIsInWorld(connectedChat, {
          id: args.chatId,
          mode: "conversation",
          connectedChatId: args.connectedChatId as string,
          metadata: args.chatMeta,
        }));
    // Only while a text from the story is being answered: the rest of the time the schedules count (#11157).
    const onStoryTime =
      inWorld &&
      readStoryLoop({
        messages: args.messages ?? [],
        roleplayChatId: connectedChat.id,
        roleplayMessages: rpMessages,
      }).open;
    // How the story last showed this chat's characters (#11202), and its scene: all the time, unless the chat's switch is
    // off (#11206). Only the clock above depends on a text being answered.
    const sharesState = args.chatMeta[LINKED_ROLEPLAY_STATE_SHARED_KEY] !== false;
    // A running scene has no choice (#11192): its people are the ones in this chat, not parts they play.
    const outOfCharacter = !inWorld && !isActiveSceneChat(connectedChat);
    const characterIds = [...(args.characterIds ?? [])];
    const people = sharesState
      ? await readStoryPeople({
          roleplay: connectedChat,
          roleplayCharacterIds: rpCharIds,
          characterIds,
          currentState: visibleRpStateRow ?? null,
          chars: args.chars,
          agentsStore: args.agentsStore,
          gameStateStore: args.gameStateStore,
        })
      : [];
    const names = new Map<string, string>();
    for (const { characterId } of people) names.set(characterId, (await characterName(characterId)) ?? "Unknown");
    // The thoughts and goals stand in the rows, as in the Roleplay's own prompt: everyone's where one reply is written
    // for a whole group, `reader`'s in a prompt only they get, and nobody's otherwise.
    const charactersFor = (reader: string | "everyone" | null) => {
      if (people.length === 0) return null;
      const withThoughts = (id: string) => reader === "everyone" || reader === id;
      const note = people.some((person) => withThoughts(person.characterId) && (person.thoughts || person.goal))
        ? storyPrivacyLine(reader === "everyone" ? null : { name: names.get(reader!)!, outOfCharacter })
        : null;
      return nestedSection(
        [
          outOfCharacter
            ? "How the roleplay last showed the characters played by the people in this chat. That is the story, not how anyone here is right now:"
            : "How the roleplay last showed the characters in this chat:",
          ...people.map((person) =>
            safe(
              storyPersonLine(person, names.get(person.characterId)!, {
                withThoughts: withThoughts(person.characterId),
              }),
            ),
          ),
          ...(note ? [safe(note)] : []),
        ].join("\n"),
        "Characters",
      );
    };
    const sceneDetails = sharesState ? sceneDetailsLine(rpState, safe) : null;
    // The tracker follows the player: without a name, whoever answers takes the place for their own (#11182).
    const rpScene =
      inWorld && sceneDetails && rpState?.location
        ? `Where ${safe(args.personaName)} is now in the roleplay. The others may be somewhere else.\n${sceneDetails}`
        : outOfCharacter && sceneDetails
          ? `The scene in the roleplay now, not where or when this chat is:\n${sceneDetails}`
          : sceneDetails;
    const blockFor = (reader: string | "everyone" | null) =>
      wrapContent(
        [
          [
            `Connected roleplay: ${safeConnectedChatName}`,
            // In-world (#10825): these texts are part of the story, not an out-of-character chat about it.
            inWorld
              ? `This chat is text messages inside that story: the characters there are the same people. What happens there is shown below, so you can naturally bring it up.`
              : `${outOfCharacter ? "This chat is out of character, outside that story. " : ""}What happens there is shown below, so you can naturally reference or discuss it.`,
            args.roleplayDmThread
              ? safe(roleplayDmThreadPromptLine(args.roleplayDmThread, { sceneEnabled: args.sceneEnabled === true }))
              : null,
          ]
            .filter(Boolean)
            .join("\n"),
          rpScene ? nestedSection(rpScene, "Scene") : null,
          charactersFor(reader),
          nestedSection(recentMessageLines.join("\n"), "Recent Messages"),
        ]
          .filter(Boolean)
          .join("\n\n"),
        "Connected Roleplay",
        args.wrapFormat,
      );
    const isGroup = characterIds.length > 1;
    const eachTheirOwn = isGroup && args.repliesIndividually && !args.impersonate;
    connectedChatBlock = blockFor(
      args.impersonate || eachTheirOwn ? null : isGroup ? "everyone" : (characterIds[0] ?? null),
    );
    if (eachTheirOwn) {
      for (const { characterId } of people) connectedChatBlocksByCharacterId.set(characterId, blockFor(characterId));
    }
    if (onStoryTime) {
      const now = storyClockNow(rpState);
      storyTime = { now: now && safe(now) };
    }
    commandStory = {
      mode: "roleplay",
      name: safeConnectedChatName,
      inWorld,
      exampleName: safe(rpCharIds.map((cid) => rpCharNames.get(cid)).find(Boolean) ?? "") || null,
    };
  } else if (connectedChat && connectedChat.mode === "game") {
    const gameMeta =
      typeof connectedChat.metadata === "string" ? JSON.parse(connectedChat.metadata) : (connectedChat.metadata ?? {});
    const sessionNumber = (gameMeta.gameSessionNumber as number) ?? 1;
    const sessionStatus = (gameMeta.gameSessionStatus as string) ?? "setup";
    const activeState = (gameMeta.gameActiveState as string) ?? "exploration";
    const storedSummaries = Array.isArray(gameMeta.gamePreviousSessionSummaries)
      ? (gameMeta.gamePreviousSessionSummaries as Array<{
          summary?: string;
          resumePoint?: string;
          partyDynamics?: string;
          keyDiscoveries?: string[];
        }>)
      : [];
    const latestSummary = storedSummaries[storedSummaries.length - 1] ?? null;
    const gameMessages = await args.chats.listMessages(connectedChat.id);
    const recentGame = gameMessages.slice(-20);
    const latestConnectedState =
      (await args.gameStateStore.getLatestCommitted(connectedChat.id)) ??
      (await args.gameStateStore.getLatest(connectedChat.id));
    const linkedGameState = latestConnectedState ? parseGameStateRow(latestConnectedState) : null;
    // The events count first, and the transcript gets what they leave.
    const recentEventLines = newestLinesWithin(
      (linkedGameState?.recentEvents ?? []).slice(-5).map((event) => `- ${safe(event)}`),
      messageBudget,
    );

    const safeConnectedChatName = safe(connectedChat.name ?? "Connected game");
    const gameSections: string[] = [
      `Connected game: ${safeConnectedChatName}\nIts scene, last session and recent messages are shown below, so you can naturally answer questions or comment on what happens there.`,
      nestedSection(`Session ${safe(sessionNumber)} (${safe(sessionStatus)}), state: ${safe(activeState)}`, "Status"),
    ];
    if (linkedGameState) {
      const sceneDetails = sceneDetailsLine(linkedGameState, safe);
      if (sceneDetails) {
        gameSections.push(nestedSection(sceneDetails, "Scene"));
      }
      if (linkedGameState.presentCharacters.length > 0) {
        gameSections.push(
          nestedSection(
            linkedGameState.presentCharacters.map((character) => safe(character.name)).join(", "),
            "Present Characters",
          ),
        );
      }
      gameSections.push(nestedSection(recentEventLines.join("\n"), "Recent Events"));
    }
    if (latestSummary?.summary) {
      gameSections.push(nestedSection(safe(latestSummary.summary), "Latest Session Summary"));
      if (latestSummary.resumePoint) {
        gameSections.push(nestedSection(safe(latestSummary.resumePoint), "Resume Point"));
      }
      if (latestSummary.partyDynamics) {
        gameSections.push(nestedSection(safe(latestSummary.partyDynamics), "Party Dynamics"));
      }
      if (Array.isArray(latestSummary.keyDiscoveries) && latestSummary.keyDiscoveries.length > 0) {
        gameSections.push(nestedSection(latestSummary.keyDiscoveries.map(safe).join("; "), "Key Discoveries"));
      }
    }
    const recentMessageLines: string[] = [];
    for (const m of recentGame) {
      const speaker = m.role === "user" ? args.personaName : m.role === "narrator" ? "Narrator" : "Game Master";
      const content = sanitizeConnectedGameTranscript(typeof m.content === "string" ? m.content : "");
      if (!content) continue;
      recentMessageLines.push(`[${safe(speaker)}]: ${safe(content)}`);
    }
    const transcriptBudget = messageBudget - linesTokens(recentEventLines);
    gameSections.push(
      nestedSection(newestLinesWithin(recentMessageLines, transcriptBudget).join("\n"), "Recent Messages"),
    );
    connectedChatBlock = wrapContent(gameSections.filter(Boolean).join("\n\n"), "Connected Game", args.wrapFormat);

    commandStory = { mode: "game", name: safeConnectedChatName, inWorld: false, exampleName: null };
  }

  return { connectedChatBlock, commandStory, storyTime, connectedChatBlocksByCharacterId };
}
