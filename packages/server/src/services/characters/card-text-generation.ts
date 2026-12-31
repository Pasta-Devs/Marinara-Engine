// The text the card editors generate with the summary connection, without saving it (#10461): a card's Conversation
// profile texts, and the card a wand (card fields, wardrobe items) writes for with the connection it uses (#10605).
// The route wires a closed request to the abort signal and answers what these return.
import type { CharacterData } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { resolveChatSummaryConnection } from "../chat-summary/connection-resolution.js";
import { completeCardGeneration, loggedMessages } from "../generation/card-field-generation.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { userMessageFromParts } from "../llm/prompt-parts.js";
import { refuse } from "./card-refusal.js";

/** The summary connection, resolved as the chat summary resolves it. */
/** Card writing (Generate Description and the other wands) uses the Main model; its errors say so, not "chat summary". */
const CARD_FIELD_CONNECTION_ERRORS = {
  missing: "No model is set for Main. Pick one in Library > Connections.",
  unusable: "Main has no model that can write text. Pick a text model for Main in Library > Connections.",
};

export type EditorGenerationConnection = Extract<
  Awaited<ReturnType<typeof resolveChatSummaryConnection>>,
  { ok: true }
>;

/**
 * Run an editor wand with the summary connection policy. `signal` aborts when the request closes; the wand's answer is
 * returned, a missing connection refused.
 */
export async function runWithEditorConnection(
  db: DB,
  signal: AbortSignal,
  run: (connection: EditorGenerationConnection, signal: AbortSignal) => Promise<unknown>,
) {
  const connections = createConnectionsStorage(db);
  const defaultConnection = await connections.getDefault();
  const connection = await resolveChatSummaryConnection({
    chatMetadata: {},
    defaultConnectionId: defaultConnection?.id,
    connections,
    resolveBaseUrl,
    errors: CARD_FIELD_CONNECTION_ERRORS,
  });
  signal.throwIfAborted();
  if (!connection.ok) return refuse(400, connection.error);
  const body = await run(connection, signal);
  signal.throwIfAborted();
  return body;
}

/** `runWithEditorConnection` for a card (card fields, wardrobe items #10461): a missing card is refused first. */
export async function runEditorGeneration(
  db: DB,
  kind: "character" | "persona",
  id: string,
  signal: AbortSignal,
  run: (connection: EditorGenerationConnection, signal: AbortSignal) => Promise<unknown>,
) {
  const storage = createCharactersStorage(db);
  signal.throwIfAborted();
  const entity = kind === "persona" ? await storage.getPersona(id) : await storage.getById(id);
  signal.throwIfAborted();
  if (!entity) return refuse(404, kind === "persona" ? "Persona not found" : "Character not found");
  return runWithEditorConnection(db, signal, run);
}

/** What the editor sends with a Conversation profile request: the field to write, its draft, and the debug flag. */
export type ConvoProfileRequest = {
  target?: "aboutMe" | "behavior";
  debugMode?: boolean;
  draft?: {
    name?: string;
    description?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
    appearance?: string;
    mes_example?: string;
    convoDisplayName?: string;
    aboutMe?: string;
    behavior?: string;
  };
};

/** Generates an editable Conversation profile field from character-card data. */
export async function generateConvoProfileText(db: DB, id: string, body: ConvoProfileRequest | undefined) {
  const storage = createCharactersStorage(db);
  const connections = createConnectionsStorage(db);
  const character = await storage.getById(id);
  if (!character) return refuse(404, "Character not found");
  if (body?.target !== "aboutMe" && body?.target !== "behavior") {
    return refuse(400, "Invalid Conversation profile target");
  }

  const data = parseJsonRecord(character.data) as Partial<CharacterData>;
  const draft = body.draft;
  const extensions = parseJsonRecord(data.extensions);
  /** The editor's unsaved text, or what the card stores. */
  const value = (key: keyof NonNullable<ConvoProfileRequest["draft"]>, stored: unknown) =>
    typeof draft?.[key] === "string" ? draft[key] : typeof stored === "string" ? stored : "";
  const profile = {
    aboutMe: value("aboutMe", extensions.aboutMe),
    behavior: value("behavior", parseJsonRecord(extensions.convoBehavior).instruction),
  };
  const target = body.target;
  const current = profile[target];
  const instructions = [
    target === "aboutMe"
      ? "Write a short first-person About Me bio for this character's Conversation profile."
      : "Write a concise Conversation behavior directive for this character.",
    "Use only facts and traits present in the card.",
    target === "aboutMe"
      ? "Use the character's voice. Return the bio text only."
      : "Describe how the character should behave, speak, and respond in Conversation mode. Return the directive text only.",
    "Do not use labels, markdown, explanations, or invented facts.",
    ...(current.trim() ? ["Use the current draft as the basis and keep its facts and direction."] : []),
  ].join("\n");
  const card = [
    `Name: ${value("name", data.name)}`,
    `Chat display name: ${value("convoDisplayName", extensions.convoDisplayName)}`,
    `Description: ${value("description", data.description)}`,
    `Personality: ${value("personality", data.personality)}`,
    `Scenario: ${value("scenario", data.scenario)}`,
    `Backstory: ${value("backstory", extensions.backstory)}`,
    `Appearance: ${value("appearance", extensions.appearance)}`,
    `Example dialogue: ${value("mes_example", data.mes_example)}`,
    target === "aboutMe" ? `Behavior: ${profile.behavior}` : `About me: ${profile.aboutMe}`,
    ...(current.trim() ? [`Current draft: ${current}`] : []),
  ].join("\n");
  const messages: ChatMessage[] = [
    { role: "system", content: instructions },
    // On a window that is too small the card is shortened, never the instructions.
    userMessageFromParts([{ chatText: card }, "", "Write the profile text."]),
  ];
  const defaultConnection = await connections.getDefault();
  const resolved = await resolveChatSummaryConnection({
    chatMetadata: {},
    defaultConnectionId: defaultConnection?.id,
    connections,
    resolveBaseUrl,
    errors: CARD_FIELD_CONNECTION_ERRORS,
  });
  if (!resolved.ok) return refuse(400, resolved.error);

  logDebugOverride(
    body?.debugMode === true || isDebugAgentsEnabled(),
    "[debug/characters/%s-convo-profile] prompt:\n%s",
    id,
    loggedMessages(messages),
  );
  try {
    // The draft comes back about as long as it is, so the reply needs a card field's room.
    const reply = await completeCardGeneration({ connection: resolved, messages, maxTokens: 2048, temperature: 0.5 });
    const text = reply
      .replace(/^```(?:text)?/i, "")
      .replace(/```$/i, "")
      .trim();
    if (!text) return refuse(502, "Conversation profile generation returned no text");
    return { text };
  } catch (error) {
    logger.error(error, "Conversation profile generation failed");
    return refuse(502, error instanceof Error ? error.message : "Conversation profile generation failed");
  }
}
