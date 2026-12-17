import type { WrapFormat } from "@marinara-engine/shared";

import { sanitizeConnectedGameTranscript } from "../../services/generation/generation-text-utils.js";
import { isConversationCommandEnabled } from "../../services/generation/conversation-command-runtime.js";
import { wrapContent } from "../../services/prompt/format-engine.js";
import { sanitizePromptLeaf } from "../../services/prompt/prompt-escaping.js";
import { roleplayLinkIsInWorld } from "../../services/conversation/roleplay-dm-thread.js";
import {
  chatEventReaderOf,
  chatInfoLookup,
  formatChatEventLine,
  roleplayEvents,
} from "../../services/conversation/chat-events.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { parseGameStateRow, resolveVisibleGameStateAnchor } from "./generate-route-utils.js";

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
  connectedChatId: unknown;
  /** `private`: a "DM with X" chat reading the Roleplay that opened it (#10961). Its texts are always in the story. */
  storyKind?: "linked" | "private";
  conversationCommandsEnabled: boolean;
  chatMeta: Record<string, unknown>;
  personaName: string;
  chats: ConnectedChatsStore;
  chars: ConnectedCharactersStore;
  gameStateStore: ConnectedGameStateStore;
  wrapFormat: WrapFormat;
}): Promise<{ connectedChatBlock: string | null; systemPromptAppend: string | null }> {
  if (!args.connectedChatId) return { connectedChatBlock: null, systemPromptAppend: null };

  let connectedChatBlock: string | null = null;
  let systemPromptAppend: string | null = null;
  const connectedInfluenceCommandEnabled =
    args.conversationCommandsEnabled && isConversationCommandEnabled(args.chatMeta, "influence");
  const connectedNoteCommandEnabled =
    args.conversationCommandsEnabled && isConversationCommandEnabled(args.chatMeta, "note");
  const connectedChat = await args.chats.getById(args.connectedChatId as string);
  const safe = (value: unknown): string => sanitizePromptLeaf(String(value ?? ""), args.wrapFormat);
  const nestedSection = (content: string, name: string): string => wrapContent(content, name, args.wrapFormat, 1);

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
    const recentMessageLines = events.map((event) => formatChatEventLine(event, safe));
    const safeConnectedChatName = safe(connectedChat.name ?? "Connected roleplay");
    // The Roleplay's World State as its tracker shows it: the visible swipe, then committed, then latest (#10811).
    // A linked Game already passed its scene; a linked Roleplay passed only messages.
    const visibleRpStateRow = await args.gameStateStore.getForGeneration(connectedChat.id, {
      preferLatestVisible: true,
      visibleAnchor: resolveVisibleGameStateAnchor(rpMessages),
    });
    const rpScene = sceneDetailsLine(visibleRpStateRow ? parseGameStateRow(visibleRpStateRow) : null, safe);
    connectedChatBlock = wrapContent(
      [
        `Connected roleplay: ${safeConnectedChatName}`,
        rpScene ? nestedSection(rpScene, "Scene") : null,
        nestedSection(recentMessageLines.join("\n"), "Recent Messages"),
      ]
        .filter(Boolean)
        .join("\n\n"),
      "Connected Roleplay",
      args.wrapFormat,
    );

    if (connectedInfluenceCommandEnabled || connectedNoteCommandEnabled) {
      const connectedInstructionLines = [
        `You have access to context from a connected roleplay: "${safeConnectedChatName}".`,
        `Recent messages from that roleplay are provided so you can naturally reference or discuss events happening there.`,
      ];
      const inWorld =
        args.storyKind === "private" ||
        (!!args.chatId &&
          roleplayLinkIsInWorld(connectedChat, {
            id: args.chatId,
            mode: "conversation",
            connectedChatId: args.connectedChatId as string,
            metadata: args.chatMeta,
          }));
      if (connectedInfluenceCommandEnabled && inWorld) {
        // In-world (#10825): these texts are part of the story, so an influence passes on what the characters there
        // should know or do because of them, not out-of-character steering.
        connectedInstructionLines.push(
          ``,
          `These texts are part of the story in "${safeConnectedChatName}": the characters there are the same people.`,
          `If something said in THIS conversation should change what happens there (a meeting arranged, a confession, a plan, news), pass it on with an influence tag:`,
          `<influence>what the characters in the roleplay should know or do because of these texts</influence>`,
          `Example: if ${safe(args.personaName)} texts "I'll be at the café in ten minutes", you could reply normally AND include:`,
          `<influence>${safe(args.personaName)} texted that they'll be at the café in ten minutes.</influence>`,
          ``,
          `Influences reach the roleplay's next reply. Use them only when these texts should change something there.`,
          `The influence tag is stripped from your visible message. The rest of your response is shown normally.`,
        );
      } else if (connectedInfluenceCommandEnabled) {
        connectedInstructionLines.push(
          ``,
          `If something said in THIS conversation should affect or influence the roleplay, you can create an influence tag:`,
          `<influence>description of what should happen or change in the roleplay based on this conversation</influence>`,
          `Example: if the user says "tell ${safe(rpCharIds.map((cid) => rpCharNames.get(cid)).find(Boolean) ?? "them")} to meet us at the tavern", you could respond normally AND include:`,
          `<influence>The group discussed meeting at the tavern. ${safe(args.personaName)} wants everyone to head there.</influence>`,
          ``,
          `Influences are injected into the roleplay's context before the next generation. Use them sparingly; only when conversation content genuinely should cross over into the roleplay.`,
          `The influence tag is stripped from your visible message. The rest of your response is shown normally.`,
        );
      }
      if (connectedNoteCommandEnabled) {
        connectedInstructionLines.push(
          ``,
          `If something said in this conversation should durably persist in the roleplay's context across many turns (a fact the character should keep remembering, a promise made, a secret revealed, a name learned), create a note tag instead of an influence:`,
          `<note>fact, decision, or detail the roleplay character should keep remembering</note>`,
          `Notes are shown to the roleplay character on every future turn until the user clears them. Use influences for one-shot mid-scene steering; use notes for things that should remain true going forward. Use notes sparingly; every saved note costs prompt budget on every roleplay turn.`,
          `The note tag is stripped from your visible message.`,
        );
      }
      systemPromptAppend = wrapContent(
        connectedInstructionLines.join("\n"),
        "Connected Roleplay Instructions",
        args.wrapFormat,
      );
    }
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

    const safeConnectedChatName = safe(connectedChat.name ?? "Connected game");
    const gameSections: string[] = [
      `Connected game: ${safeConnectedChatName}`,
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
      if (linkedGameState.recentEvents.length > 0) {
        gameSections.push(
          nestedSection(
            linkedGameState.recentEvents
              .slice(-5)
              .map((event) => `- ${safe(event.slice(0, 300))}`)
              .join("\n"),
            "Recent Events",
          ),
        );
      }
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
      recentMessageLines.push(`[${safe(speaker)}]: ${safe(content.slice(0, 500))}`);
    }
    gameSections.push(nestedSection(recentMessageLines.join("\n"), "Recent Messages"));
    connectedChatBlock = wrapContent(gameSections.filter(Boolean).join("\n\n"), "Connected Game", args.wrapFormat);

    if (connectedInfluenceCommandEnabled || connectedNoteCommandEnabled) {
      const connectedInstructionLines = [
        `You have access to context from a connected game: "${safeConnectedChatName}".`,
        `The current scene, session summary, and recent game messages are provided so you can naturally answer questions or comment on what is happening in that game.`,
      ];
      if (connectedInfluenceCommandEnabled) {
        connectedInstructionLines.push(
          ``,
          `If something said in THIS conversation should affect or influence the game, you can create an influence tag:`,
          `<influence>description of what should happen or change in the game based on this conversation</influence>`,
          `Example: if the group agrees they want to visit the merchant district next, you could respond normally AND include:`,
          `<influence>The group agreed they want to head to the merchant district next and look for supplies.</influence>`,
          ``,
          `Influences are injected into the game's context before the next generation. Use them sparingly; only when conversation content genuinely should cross over into the game.`,
          `The influence tag is stripped from your visible message. The rest of your response is shown normally.`,
        );
      }
      if (connectedNoteCommandEnabled) {
        connectedInstructionLines.push(
          ``,
          `If something said in this conversation should durably persist in the game's context across many turns (an established world fact, an ongoing party dynamic, a recurring NPC trait, a secret the GM should keep remembering), create a note tag instead of an influence:`,
          `<note>fact, decision, or detail the game should keep remembering</note>`,
          `Notes are shown to the game on every future turn until the user clears them. Use influences for one-shot mid-scene steering; use notes for things that should remain true going forward. Use notes sparingly; every saved note costs prompt budget on every game turn.`,
          `The note tag is stripped from your visible message.`,
        );
      }
      systemPromptAppend = wrapContent(
        connectedInstructionLines.join("\n"),
        "Connected Game Instructions",
        args.wrapFormat,
      );
    }
  }

  return { connectedChatBlock, systemPromptAppend };
}
