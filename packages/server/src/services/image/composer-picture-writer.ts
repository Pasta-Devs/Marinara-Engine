import { formatImageStylePromptGuidance, type SceneIllustrationCharacterPrompt } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { tryParseJsonRecord } from "../../lib/json-repair.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { resolveAgentsDefaultConnectionId } from "../generation/agent-resolution.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import { normalizeAgentMaxTokens } from "../generation/generation-parameters.js";
import { appendImagePromptInstructions } from "../generation/image-prompt-instructions.js";
import { resolveIllustratorPromptRuntime } from "../generation/illustrator-prompt-runtime.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { sidecarModelService } from "../sidecar/sidecar-model.service.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { NOVELAI_CHARACTER_PROMPT_RULES, sanitizeCharacterPrompts } from "./character-prompts.js";

/** A writer failure the route sends as is: 400 when no Prompt Model can be found, 502 when the one found failed. */
export class ComposerPictureWriterError extends Error {
  constructor(
    readonly statusCode: 400 | 502,
    message: string,
  ) {
    super(message);
    this.name = "ComposerPictureWriterError";
  }
}

export type ComposerPictureWriterPerson = {
  name: string;
  /** Image tags when the card has them (the model copies them as written), else prose appearance and outfit. */
  looks: string;
  hasImageTags: boolean;
};

export type ComposerPictureWriterResult = {
  prompt: string;
  negativePrompt: string;
  characterPrompts: SceneIllustrationCharacterPrompt[];
};

const COMPOSER_PICTURE_WRITER_TIMEOUT_MESSAGE = "The Prompt Model request failed. Try again or check its connection.";

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * The composer's "write the prompt for me": turns the description into the image prompt with the chat's Prompt Model.
 * It reads only the description and the picked people, never the chat. Conversation has no Illustrator agent, so it
 * takes the chat's own connection (then the default one), as `/selfie` does.
 */
export async function writeComposerPicturePrompt(args: {
  db: DB;
  chat: { id: string; mode: string; connectionId: string | null };
  metadata: Record<string, unknown>;
  description: string;
  people: ComposerPictureWriterPerson[];
  /** The chat's style profile text, handed over as guidance, not pasted into the prompt. */
  styleGuidance: string;
  artStyle?: string | null;
  genre?: string | null;
  setting?: string | null;
  /** The image connection's instructions (Game: the chat's). */
  imagePromptInstructions?: string | null;
  /** NovelAI captions this model takes; 0 when the image connection has none. */
  captionLimit: number;
  signal: AbortSignal;
  debugMode?: boolean;
}): Promise<ComposerPictureWriterResult> {
  const connections = createConnectionsStorage(args.db);
  let defaultConnectionId: string | null;
  let visibleMaxTokens;
  try {
    const illustrator = await createAgentsStorage(args.db).getByType("illustrator");
    visibleMaxTokens = normalizeAgentMaxTokens(parseJsonRecord(illustrator?.settings).maxTokens);
    defaultConnectionId =
      args.chat.mode === "conversation"
        ? args.chat.connectionId
        : (readString(illustrator?.connectionId) ??
          resolveAgentsDefaultConnectionId({
            useLocalSidecarAsAgentsDefault: sidecarModelService.getConfig().useAsAgentsDefault,
            localSidecarAvailable: sidecarModelService.getConfiguredModelRef() !== null,
            rowDefaultConnectionId: (await connections.getDefaultForAgents())?.id ?? null,
          }) ??
          args.chat.connectionId);
  } catch (error) {
    // Reading the settings failed: that is not the same as having no Prompt Model.
    logger.warn(error, "[gallery/generate-image/writer] Prompt Model settings unreadable for chat %s", args.chat.id);
    throw new ComposerPictureWriterError(502, "Couldn't read the prompt model settings. Try again.");
  }
  let runtime;
  try {
    runtime = await resolveIllustratorPromptRuntime({
      chatMetadata: args.metadata,
      defaultConnection: null,
      defaultConnectionId,
      connections,
      resolveBaseUrl,
    });
  } catch (error) {
    logger.warn(error, "[gallery/generate-image/writer] Prompt Model unavailable for chat %s", args.chat.id);
    throw new ComposerPictureWriterError(
      400,
      "No prompt model to write the picture's prompt: choose a Prompt Model in this chat's settings, or set a default connection.",
    );
  }

  const captions = args.captionLimit > 0;
  const styleLines = [
    args.artStyle ? `Art style: ${args.artStyle}.` : "",
    args.genre ? `Genre: ${args.genre}.` : "",
    args.setting ? `Setting: ${args.setting}.` : "",
  ].filter(Boolean);
  const systemPrompt = appendImagePromptInstructions(
    [
      "You write the prompt for an image-generation model from a person's description of the picture they want.",
      "Keep everything the description asks for. Add only what makes the picture work: composition, lighting, mood and setting details the description leaves open. Do not invent extra people.",
      "The listed people are in the picture. Use their looks as given. Image tags are already image-model text: copy them as written, comma-separated, and never rewrite them. Turn prose looks into concrete visual details.",
      ...(captions
        ? [
            `This image connection supports native NovelAI character prompts. Return at most ${args.captionLimit} captions. Keep the main scene and each character's caption separate.`,
            'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"name":"…","prompt":"…","negativePrompt":"…"}]}.',
            "One caption per listed person who is visible, spelled exactly as listed. Base prompt: subject-count tags, the shared interaction, camera, composition, environment, lighting and mood. No captioned person's appearance or clothing in it.",
            `If more people are listed than ${args.captionLimit}, caption the first ${args.captionLimit} and put the looks of the rest in the base prompt, so nobody's looks are lost.`,
            ...NOVELAI_CHARACTER_PROMPT_RULES,
          ]
        : [
            "Describe every person in the main prompt.",
            'Return only JSON in the format {"prompt":"…","negativePrompt":"…"}.',
          ]),
      "Use an empty string for a negative prompt that should be blank.",
      ...styleLines,
    ].join("\n") + (args.styleGuidance ? formatImageStylePromptGuidance(args.styleGuidance) : ""),
    args.imagePromptInstructions,
  );
  const userPrompt = [
    `Description of the picture:\n${args.description}`,
    args.people.length
      ? `People in the picture:\n${args.people
          .map((person) =>
            person.looks
              ? `- ${person.name} (${person.hasImageTags ? "image tags" : "appearance"}): ${person.looks}`
              : `- ${person.name}`,
          )
          .join("\n")}`
      : "No people are named; draw what the description says.",
  ].join("\n\n");
  logDebugOverride(
    args.debugMode === true || isDebugAgentsEnabled(),
    "[debug/gallery/generate-image/writer] system:\n%s\nuser:\n%s",
    systemPrompt,
    userPrompt,
  );

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  const fail = (message: string) => {
    logger.warn("[gallery/generate-image/writer] Writing failed for chat %s: %s", args.chat.id, message);
    return new ComposerPictureWriterError(502, message);
  };
  let result;
  try {
    args.signal.throwIfAborted();
    result = await runtime.provider.chatComplete(messages, {
      model: runtime.model,
      ...(runtime.suppressModelParameters ? {} : runtime.resolveAgentPromptOptions(visibleMaxTokens, messages, 0.7)),
      suppressModelParameters: runtime.suppressModelParameters,
      preserveContext: true,
      enableCaching: runtime.enableCaching,
      anthropicExtendedCacheTtl: runtime.anthropicExtendedCacheTtl,
      signal: args.signal,
    });
  } catch {
    throw fail(COMPOSER_PICTURE_WRITER_TIMEOUT_MESSAGE);
  }
  if (result.finishReason === "length") {
    throw fail("The Prompt Model reached its output limit. Increase the limit or shorten the description.");
  }
  const raw = (result.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/i, "").trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw)?.[1] ?? raw;
  const json = fenced.match(/\{[\s\S]*\}/)?.[0];
  const parsed = json ? tryParseJsonRecord(json) : null;
  if (!parsed) throw fail("The Prompt Model did not return a valid JSON object. Try again.");
  const prompt = readString(parsed.prompt);
  if (!prompt) throw fail("The Prompt Model returned no prompt. Try again.");
  const characterPrompts = captions
    ? sanitizeCharacterPrompts(
        parsed.characterPrompts,
        args.people.map((person) => person.name),
        args.captionLimit,
      )
    : [];
  // A person with image tags but no caption (over the limit, or left out) keeps their looks: the tags end the prompt.
  const captioned = new Set(characterPrompts.map((caption) => caption.name.toLowerCase()));
  // Tag by tag, so a tag the writer already used, even inside a phrase, is not repeated: a whole-word match.
  const promptLower = prompt.toLowerCase();
  const promptTags = new Set<string>();
  const inPrompt = (key: string) => {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, (char) => `\\${char}`);
    return new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}($|[^\\p{L}\\p{N}_])`, "u").test(promptLower);
  };
  const uncaptionedTags = captions
    ? args.people
        .filter((person) => person.hasImageTags && person.looks && !captioned.has(person.name.toLowerCase()))
        .flatMap((person) => person.looks.split(","))
        .map((tag) => tag.trim())
        .filter((tag) => {
          const key = tag.toLowerCase();
          if (!key || promptTags.has(key) || inPrompt(key)) return false;
          promptTags.add(key);
          return true;
        })
    : [];
  return {
    prompt: uncaptionedTags.length ? `${prompt}\n${uncaptionedTags.join(", ")}` : prompt,
    negativePrompt: readString(parsed.negativePrompt) ?? "",
    characterPrompts,
  };
}
