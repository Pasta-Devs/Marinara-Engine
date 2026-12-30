// Revise Gallery: the Prompt model rewrites an image's prompt draft, and its NovelAI character captions, from the
// user's guidance. Only regeneration saves and swaps images.
import type { z } from "zod";
import type { DB } from "../../db/connection.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { NOVELAI_CHARACTER_PROMPT_RULES } from "../image/character-prompts.js";
import { resolveIllustratorPromptRuntime } from "../generation/illustrator-prompt-runtime.js";
import { normalizeAgentMaxTokens } from "../generation/generation-parameters.js";
import { resolveIllustratorPromptDefaultConnectionId } from "../generation/agent-resolution.js";
import { appendImagePromptInstructions } from "../generation/image-prompt-instructions.js";
import { measureContextBudget, type ChatMessage, type ChatOptions } from "../llm/base-provider.js";
import { parseChatMetadata } from "../chats/chat-records.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { tryParseJsonRecord } from "../../lib/json-repair.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import {
  extractedGalleryImagePromptSchema,
  rewriteGalleryImagePromptSchema,
  rewrittenGalleryBasePromptSchema,
  rewrittenGalleryImagePromptSchema,
} from "./gallery-schemas.js";
import {
  GalleryImageRequestError,
  galleryCaptionLimitError,
  resolveGalleryCaptionLimit,
  resolveGalleryImageTarget,
  resolveRegenerationImageConnection,
  type RegeneratedPicture,
} from "./gallery-image-connection.js";

export async function reviseImagePromptDraft(
  db: DB,
  chat: { id: string; mode: string; metadata: unknown; connectionId: string | null },
  input: z.infer<typeof rewriteGalleryImagePromptSchema>,
  picture: RegeneratedPicture | null | undefined,
  signal: AbortSignal,
) {
  const chatId = chat.id;
  const metadata = parseChatMetadata(chat.metadata);
  const connections = createConnectionsStorage(db);
  const imageConnection = await resolveRegenerationImageConnection(
    db,
    connections,
    chat.mode,
    metadata,
    input.connectionId,
    picture,
  );
  if (input.connectionId && !imageConnection) {
    throw new GalleryImageRequestError(400, "That image connection no longer exists.");
  }

  const imageTarget = imageConnection ? resolveGalleryImageTarget(imageConnection) : null;
  const captionLimit = imageTarget ? resolveGalleryCaptionLimit(imageTarget) : 0;
  const captionLimitError = galleryCaptionLimitError(captionLimit, input.characterPrompts.length);
  if (captionLimitError) throw new GalleryImageRequestError(400, captionLimitError);
  const hasDraftCaptions = input.characterPrompts.length > 0;
  const userPrompt = JSON.stringify({
    prompt: input.prompt,
    negativePrompt: input.negativePrompt,
    // Without native captions, generation appends them to the prompt, so the model revises them too.
    ...(captionLimit > 0 || hasDraftCaptions
      ? { characterPrompts: input.characterPrompts.map((character, id) => ({ ...character, id })) }
      : {}),
    guidance: input.guidance ?? "",
  });

  let runtime;
  let visibleMaxTokens;
  try {
    const illustrator = await createAgentsStorage(db).getByType("illustrator");
    visibleMaxTokens = normalizeAgentMaxTokens(parseJsonRecord(illustrator?.settings).maxTokens);
    const promptConnectionId = await resolveIllustratorPromptDefaultConnectionId({
      db,
      chatConnectionId: chat.connectionId,
    });
    runtime = await resolveIllustratorPromptRuntime({
      chatMetadata: metadata,
      defaultConnection: null,
      defaultConnectionId: promptConnectionId,
      connections,
      resolveBaseUrl,
    });
  } catch {
    logger.warn("[gallery/regenerate/prompt] Prompt model unavailable for chat %s", chatId);
    throw new GalleryImageRequestError(
      400,
      "The prompt model is unavailable. Check the Illustrator and Agents model settings.",
    );
  }

  const systemPrompt = appendImagePromptInstructions(
    [
      "Revise this existing image-generation draft according to the guidance field.",
      "Preserve the draft's subject, details, style and prompt syntax except where the guidance requests changes.",
      "If guidance is empty, offer alternate wording that faithfully describes the same image.",
      ...(captionLimit > 0
        ? [
            "This image connection supports native NovelAI character prompts. Apply changes to the main, negative and character prompts where relevant. Keep the main scene and individual character captions separate.",
            ...(hasDraftCaptions
              ? [
                  'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"id":0,"prompt":"…","negativePrompt":"…"}]}.',
                  "Return one entry for each input character with the same id. Add entries only for new characters requested in the guidance. For each new character, include a short name and assign the next unused id starting at the number of input characters. Update the main prompt's character counts and shared actions as needed.",
                  `Return at most ${captionLimit} captions in total.`,
                  "Omit position to keep an existing character's placement or leave a new character's placement automatic. If the guidance requests placement, include position as an object with numeric x and y between 0 and 1, where x runs left to right and y runs top to bottom.",
                ]
              : [
                  'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"name":"…","prompt":"…","negativePrompt":"…"}]}.',
                  "When a separate caption helps fulfill the guidance, move character-specific details from the draft into one caption per visible subject, including solo subjects. Use a short descriptive name if the draft gives no name. Keep counts, shared actions, composition and setting in the main prompt.",
                  `Return at most ${captionLimit} captions. Use an empty array when no separate caption is needed. Preserve the draft's characters.`,
                  ...NOVELAI_CHARACTER_PROMPT_RULES,
                ]),
          ]
        : hasDraftCaptions
          ? [
              'This image model has no native character prompts. Each character caption is appended to the main prompt as "name: prompt", so apply changes to the main, negative and character prompts where relevant, and keep them consistent.',
              'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"id":0,"prompt":"…","negativePrompt":"…"}]}.',
              "Return one entry for each input character with the same id. Do not add or remove characters; describe any new character in the main prompt.",
            ]
          : [
              "Apply changes to the main and negative prompts where relevant. Keep character descriptions in the main prompt.",
              'Return only JSON in the format {"prompt":"…","negativePrompt":"…"}.',
            ]),
      "Use an empty string for any negative prompt that should be blank.",
      "Image prompt instructions apply to the strings inside this JSON format.",
    ].join("\n"),
    imageConnection?.imagePromptInstructions,
  );
  logDebugOverride(
    input.debugMode || isDebugAgentsEnabled(),
    "[debug/gallery/regenerate/prompt] system:\n%s\nuser:\n%s",
    systemPrompt,
    userPrompt,
  );
  const rejectRewrite = (error: string) => {
    logger.warn("[gallery/regenerate/prompt] Rewrite failed for chat %s: %s", chatId, error);
    return new GalleryImageRequestError(502, error);
  };
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  const promptOptions: Pick<ChatOptions, "maxTokens" | "temperature" | "enabledParameters"> =
    runtime.suppressModelParameters ? {} : runtime.resolveAgentPromptOptions(visibleMaxTokens, messages, 0.55);
  // The whole draft is what gets rewritten, so none of it may be left out to fit the prompt model.
  const maxContext = runtime.provider.maxContextValue;
  if (maxContext && !measureContextBudget(messages, { maxContext, maxTokens: promptOptions.maxTokens }).fits) {
    throw new GalleryImageRequestError(
      400,
      "This prompt draft is too long for AI rewriting. Shorten the draft and try again.",
    );
  }
  let result;
  try {
    signal.throwIfAborted();
    result = await runtime.provider.chatComplete(messages, {
      model: runtime.model,
      ...promptOptions,
      suppressModelParameters: runtime.suppressModelParameters,
      preserveContext: true,
      enableCaching: runtime.enableCaching,
      anthropicExtendedCacheTtl: runtime.anthropicExtendedCacheTtl,
      signal,
    });
  } catch {
    throw rejectRewrite("The prompt model request failed. Try again or check its connection.");
  }
  if (result.finishReason === "length") {
    throw rejectRewrite(
      "The prompt model reached its output limit. Increase the limit or shorten the draft and try again.",
    );
  }
  const raw = (result.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/i, "").trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw)?.[1] ?? raw;
  // Repair syntax only when the model supplied an object with a closing brace.
  const json = fenced.match(/\{[\s\S]*\}/)?.[0];
  const parsed = json ? tryParseJsonRecord(json) : null;
  if (!parsed) throw rejectRewrite("The prompt model did not return a valid JSON object. Try revising again.");

  const invalidFields = "The prompt model returned missing or invalid prompt fields. Try revising again.";
  if (captionLimit === 0 && !hasDraftCaptions) {
    const base = rewrittenGalleryBasePromptSchema.safeParse(parsed);
    if (!base.success) throw rejectRewrite(invalidFields);
    return { ...base.data, characterPrompts: [] };
  }
  if (captionLimit === 0) {
    // Revised in place: names and positions stay, so the captions still work if the user switches back to NovelAI.
    const revision = rewrittenGalleryImagePromptSchema.safeParse(parsed);
    if (!revision.success) throw rejectRewrite(invalidFields);
    const byId = new Map(revision.data.characterPrompts.map((character) => [character.id, character]));
    if (
      byId.size !== input.characterPrompts.length ||
      revision.data.characterPrompts.length !== byId.size ||
      input.characterPrompts.some((_, id) => !byId.has(id))
    ) {
      throw rejectRewrite("The prompt model returned missing, duplicate, or extra character IDs. Try revising again.");
    }
    return {
      prompt: revision.data.prompt,
      negativePrompt: revision.data.negativePrompt,
      characterPrompts: input.characterPrompts.map((original, id) => {
        const { prompt, negativePrompt } = byId.get(id)!;
        return { ...original, prompt, negativePrompt };
      }),
    };
  }
  if (Array.isArray(parsed.characterPrompts) && parsed.characterPrompts.length > captionLimit) {
    throw rejectRewrite(
      `The prompt model returned ${parsed.characterPrompts.length} character prompts, but this NovelAI model accepts up to ${captionLimit}. Ask for fewer characters or select another image model.`,
    );
  }
  if (!hasDraftCaptions) {
    const extracted = extractedGalleryImagePromptSchema.safeParse(parsed);
    if (!extracted.success) throw rejectRewrite(invalidFields);
    return extracted.data;
  }
  const revision = rewrittenGalleryImagePromptSchema.safeParse(parsed);
  if (!revision.success) throw rejectRewrite(invalidFields);
  const revised = revision.data;
  const byId = new Map(revised.characterPrompts.map((character) => [character.id, character]));
  if (
    byId.size < input.characterPrompts.length ||
    byId.size !== revised.characterPrompts.length ||
    revised.characterPrompts.some((_, id) => !byId.has(id))
  ) {
    throw rejectRewrite(
      "The prompt model returned missing, duplicate, or out-of-sequence character IDs. Try revising again.",
    );
  }
  return {
    prompt: revised.prompt,
    negativePrompt: revised.negativePrompt,
    characterPrompts: Array.from({ length: byId.size }, (_, id) => {
      const original = input.characterPrompts[id];
      const { name, prompt, negativePrompt, position } = byId.get(id)!;
      return {
        name: original?.name ?? name ?? `Character ${id + 1}`,
        prompt,
        negativePrompt,
        position: position ?? original?.position,
      };
    }),
  };
}
