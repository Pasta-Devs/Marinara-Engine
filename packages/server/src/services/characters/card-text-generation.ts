// The text the card editors generate with the summary connection, without saving it (#10461): a card's metadata
// summary, its Conversation profile texts, and the card a wand (card fields, wardrobe items) writes for with the
// connection it uses. Moved out of routes/characters.routes.ts (#10605); the route wires a closed request to the abort
// signal and answers what these return.
import type { CharacterData } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import {
  resolveChatSummaryConnection,
  resolveChatSummaryTemperatureOptions,
} from "../chat-summary/connection-resolution.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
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
 * Run an editor wand for a card (card fields, wardrobe items #10461) with the summary connection policy. `signal`
 * aborts when the request closes; the wand's answer is returned, a missing card or connection refused.
 */
export async function runEditorGeneration(
  db: DB,
  kind: "character" | "persona",
  id: string,
  signal: AbortSignal,
  run: (connection: EditorGenerationConnection, signal: AbortSignal) => Promise<unknown>,
) {
  const storage = createCharactersStorage(db);
  const connections = createConnectionsStorage(db);
  signal.throwIfAborted();
  const entity = kind === "persona" ? await storage.getPersona(id) : await storage.getById(id);
  signal.throwIfAborted();
  if (!entity) return refuse(404, kind === "persona" ? "Persona not found" : "Character not found");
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

/** What the editor sends with a summary request: its unsaved draft, and whether to log the prompt. */
export type CharacterSummaryRequest = {
  debugMode?: boolean;
  draft?: {
    name?: string;
    description?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
  };
};

/** A concise metadata summary of a character card, from the saved card under the editor's draft. */
export async function generateCharacterSummary(db: DB, id: string, body: CharacterSummaryRequest | undefined) {
  const storage = createCharactersStorage(db);
  const connections = createConnectionsStorage(db);
  const character = await storage.getById(id);
  if (!character) return refuse(404, "Character not found");

  const data = parseJsonRecord(character.data) as Partial<CharacterData>;
  const draft = body?.draft;
  if (typeof draft?.name === "string") data.name = draft.name;
  if (typeof draft?.description === "string") data.description = draft.description;
  if (typeof draft?.personality === "string") data.personality = draft.personality;
  if (typeof draft?.scenario === "string") data.scenario = draft.scenario;
  const backstory = typeof draft?.backstory === "string" ? draft.backstory : data.extensions?.backstory;
  const defaultConnection = await connections.getDefault();
  const resolved = await resolveChatSummaryConnection({
    chatMetadata: {},
    defaultConnectionId: defaultConnection?.id,
    connections,
    resolveBaseUrl,
    errors: CARD_FIELD_CONNECTION_ERRORS,
  });
  if (!resolved.ok) return refuse(400, resolved.error);

  const prompt = [
    "Write a concise metadata summary for this character card.",
    "Use one sentence or two short sentences, maximum 500 characters.",
    "Write in third person and describe the character's identity, role, personality, or central premise.",
    "Use only facts present in the card. Do not write instructions, dialogue, markdown, labels, or commentary.",
    "Return the summary text only.",
    "",
    `Name: ${typeof data.name === "string" ? data.name : ""}`,
    `Description: ${typeof data.description === "string" ? data.description : ""}`,
    `Personality: ${typeof data.personality === "string" ? data.personality : ""}`,
    `Backstory: ${typeof backstory === "string" ? backstory : ""}`,
    `Scenario: ${typeof data.scenario === "string" ? data.scenario : ""}`,
  ].join("\n");

  logDebugOverride(
    body?.debugMode === true || isDebugAgentsEnabled(),
    "[debug/characters/%s-summary] prompt:\n%s",
    id,
    prompt,
  );
  try {
    const result = await resolved.provider.chatComplete(
      [
        { role: "system", content: prompt },
        { role: "user", content: "Create the card summary." },
      ],
      {
        model: resolved.model,
        maxTokens: Math.min(resolved.provider.maxTokensOverrideValue ?? 256, 256),
        temperature: 0.35,
        enabledParameters: resolveChatSummaryTemperatureOptions(resolved).enabledParameters,
      },
    );
    const summary = (result.content ?? "")
      .replace(/^```(?:text)?/i, "")
      .replace(/```$/i, "")
      .trim()
      .slice(0, 500)
      .trim();
    if (!summary) return refuse(502, "Summary generation returned no text");
    return { summary };
  } catch (error) {
    logger.error(error, "Character summary generation failed");
    return refuse(502, error instanceof Error ? error.message : "Character summary generation failed");
  }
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
  const cardValue = (key: "name" | "description" | "personality" | "scenario") =>
    typeof draft?.[key] === "string" ? draft[key] : typeof data[key] === "string" ? data[key] : "";
  const extensions = parseJsonRecord(data.extensions);
  const backstory = typeof draft?.backstory === "string" ? draft.backstory : extensions.backstory;
  const appearance = typeof draft?.appearance === "string" ? draft.appearance : extensions.appearance;
  const target = body.target;
  const prompt = [
    target === "aboutMe"
      ? "Write a short first-person About Me bio for this character's Conversation profile."
      : "Write a concise Conversation behavior directive for this character.",
    "Use only facts and traits present in the card.",
    target === "aboutMe"
      ? "Use the character's voice. Return the bio text only."
      : "Describe how the character should behave, speak, and respond in Conversation mode. Return the directive text only.",
    "Do not use labels, markdown, explanations, or invented facts.",
    "",
    `Name: ${cardValue("name")}`,
    `Description: ${cardValue("description")}`,
    `Personality: ${cardValue("personality")}`,
    `Scenario: ${cardValue("scenario")}`,
    `Backstory: ${typeof backstory === "string" ? backstory : ""}`,
    `Appearance: ${typeof appearance === "string" ? appearance : ""}`,
  ].join("\n");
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
    prompt,
  );
  try {
    const result = await resolved.provider.chatComplete(
      [
        { role: "system", content: prompt },
        { role: "user", content: "Write the profile text." },
      ],
      {
        model: resolved.model,
        maxTokens: Math.min(resolved.provider.maxTokensOverrideValue ?? 256, 256),
        temperature: 0.5,
        enabledParameters: resolveChatSummaryTemperatureOptions(resolved).enabledParameters,
      },
    );
    const text = (result.content ?? "")
      .replace(/^```(?:text)?/i, "")
      .replace(/```$/i, "")
      .trim()
      .slice(0, 1200)
      .trim();
    if (!text) return refuse(502, "Conversation profile generation returned no text");
    return { text };
  } catch (error) {
    logger.error(error, "Conversation profile generation failed");
    return refuse(502, error instanceof Error ? error.message : "Conversation profile generation failed");
  }
}
