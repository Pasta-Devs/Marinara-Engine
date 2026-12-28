// The extension dry run (#10605): fine-grained prompt assembly for extensions. When a request sends `promptParts`, the
// preset is skipped and the prompt is built from the selected components, in the order the request asks for.
import { activeWardrobeOutfitText, resolveMacros, type MacroContext, type WrapFormat } from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { parseJsonArray, isRecord } from "../../../utils/large-json.js";
import type { LorebookScanResult } from "../../lorebook/index.js";
import { injectAtDepth } from "../../lorebook/prompt-injector.js";
import { createAdvancedMemoryPlacement, type AdvancedMemoryPlacement } from "../../prompt/advanced-memory-prompt.js";
import {
  cardPromptText,
  impersonatePublicFaceText,
  recordCardText,
  type createPromptCardTexts,
} from "../../prompt/card-text.js";
import { wrapContent } from "../../prompt/format-engine.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { isOutletConditionOperand, type deferConversationOutlets } from "../conversation-outlets.js";
import { normalizePromptWrapFormat } from "../prompt-message-assembly.js";
import { insertBeforeFirstTurn } from "../prompt-message-scope.js";
import { extensionPresetBlock, type DryRunPromptMessage } from "./dry-run-prompt-wrapping.js";

type DepthEntries = LorebookScanResult["depthEntries"];

type PromptPartKey =
  | "extensionBlocks"
  | "presetText"
  | "persona"
  | "characters"
  | "chatSummary"
  | "currentSceneSummary"
  | "recalledScenes"
  | "recalledMessages"
  | "lorebook"
  | "trackers"
  | "history"
  | "lastMessage";

const DEFAULT_ORDER: PromptPartKey[] = [
  "extensionBlocks",
  "presetText",
  "persona",
  "characters",
  "chatSummary",
  "currentSceneSummary",
  "recalledScenes",
  "recalledMessages",
  "lorebook",
  "trackers",
  "history",
  "lastMessage",
];

const MEMORY_TYPE = {
  chatSummary: "chat_summary",
  currentSceneSummary: "current_scene_summary",
  recalledScenes: "recalled_scenes",
  recalledMessages: "recalled_messages",
} as const;

export async function assembleDryRunPromptParts(
  db: DB,
  args: {
    promptParts: Record<string, unknown>;
    /** The selected preset's wrap format, used when the parts name none. */
    preset: { wrapFormat: unknown } | null;
    chatId: string;
    macroContext: MacroContext;
    resolvePromptMacros: (value: string) => string;
    personaName: string;
    personaDescription: string;
    personaFields: Record<string, string>;
    sendPersonaPublicFace: boolean;
    promptCharacterIds: string[];
    impersonatePublicFaces: boolean;
    promptCardTexts: ReturnType<typeof createPromptCardTexts>;
    renderChatSummary: (wrapFormat: WrapFormat) => string;
    conversationOutlets: ReturnType<typeof deferConversationOutlets> | null;
    conversationPromptTemplate: string;
    /** Runs the preview's lorebook scan and returns the Lore block's text and its @depth entries. */
    scanLorebooks: (wrapFormat: WrapFormat) => Promise<{ loreContent: string; depthEntries: DepthEntries }>;
    historyMessages: DryRunPromptMessage[];
    /** The sentence naming the messages sent word for word, when the chat summary has headers. */
    presentRange: string | null;
    contextBlock: (
      wrapFormat: WrapFormat,
      parts: { includeTrackers: boolean; presentRange: string | null },
    ) => Promise<string | null>;
    advancedMemoryEnabled: boolean;
    noteDepthEntries: (entries: DepthEntries) => void;
  },
) {
  const { promptParts, resolvePromptMacros, personaFields } = args;
  const promptMacroContext = args.macroContext;
  // Pick wrap format (default xml). If not specified, fall back to the selected preset's wrapFormat (if any).
  let wrapFormat: WrapFormat = "xml";
  if (promptParts.wrapFormat === "markdown" || promptParts.wrapFormat === "none" || promptParts.wrapFormat === "xml") {
    wrapFormat = normalizePromptWrapFormat(promptParts.wrapFormat);
  } else if (args.preset) {
    wrapFormat = normalizePromptWrapFormat(args.preset.wrapFormat);
  }
  let finalMessages: DryRunPromptMessage[] = [];
  const advancedMemoryPlacements: AdvancedMemoryPlacement[] = [];

  const includePersona = promptParts.includePersona !== false;
  const includeCharacters = promptParts.includeCharacters !== false;
  const includeHistory = promptParts.includeHistory !== false;
  const includeChatSummary = promptParts.includeChatSummary === true;
  const includeLorebook = promptParts.includeLorebook === true;
  const includeTrackers = promptParts.includeTrackers === true;

  const requestedOrderRaw = Array.isArray(promptParts.order) ? (promptParts.order as unknown[]) : null;
  const requestedOrder = requestedOrderRaw
    ? requestedOrderRaw.map((k) => String(k)) // normalize
    : null;

  const order: PromptPartKey[] = (() => {
    if (!requestedOrder) return DEFAULT_ORDER;
    const allowed = new Set<string>(DEFAULT_ORDER);
    const seen = new Set<string>();
    const resolved: PromptPartKey[] = [];
    for (const k of requestedOrder) {
      if (!allowed.has(k) || seen.has(k)) continue;
      seen.add(k);
      resolved.push(k as PromptPartKey);
    }
    for (const k of DEFAULT_ORDER) {
      if (seen.has(k)) continue;
      resolved.push(k);
    }
    return resolved;
  })();

  // Precompute parts (strings/messages) so order is deterministic.
  const extensionBlocks: Array<{ role: "system"; content: string }> = [];
  for (const block of parseJsonArray(promptParts.extensionBlocks)) {
    if (!isRecord(block)) continue;
    const role = block.role === "system" ? "system" : null;
    const content = typeof block.content === "string" ? resolvePromptMacros(block.content) : "";
    if (role && content.trim()) extensionBlocks.push({ role: "system", content });
  }

  const presetTextBlock = extensionPresetBlock(
    typeof promptParts.presetText === "string" ? resolvePromptMacros(promptParts.presetText) : "",
    wrapFormat,
  );

  const personaBlock = (() => {
    if (!includePersona) return "";
    const personaLines: string[] = [];
    personaLines.push(`Name: ${args.personaName}`);
    const publicFace = args.sendPersonaPublicFace ? resolvePromptMacros(personaFields.publicFace ?? "").trim() : "";
    if (publicFace) {
      personaLines.push(`Public Face: ${publicFace}`);
      return wrapContent(personaLines.join("\n"), "Persona", wrapFormat).trim();
    }
    const resolvedPersonaDescription = resolvePromptMacros(args.personaDescription);
    const resolvedPersonaPersonality = resolvePromptMacros(personaFields.personality ?? "");
    const resolvedPersonaBackstory = resolvePromptMacros(personaFields.backstory ?? "");
    const resolvedPersonaAppearance = resolvePromptMacros(personaFields.appearance ?? "");
    const resolvedPersonaScenario = resolvePromptMacros(personaFields.scenario ?? "");
    if (resolvedPersonaDescription.trim()) personaLines.push(`Description: ${resolvedPersonaDescription.trim()}`);
    if (resolvedPersonaPersonality.trim()) personaLines.push(`Personality: ${resolvedPersonaPersonality.trim()}`);
    if (resolvedPersonaBackstory.trim()) personaLines.push(`Backstory: ${resolvedPersonaBackstory.trim()}`);
    if (resolvedPersonaAppearance.trim()) personaLines.push(`Appearance: ${resolvedPersonaAppearance.trim()}`);
    if (resolvedPersonaScenario.trim()) personaLines.push(`Scenario: ${resolvedPersonaScenario.trim()}`);
    const example = resolvePromptMacros(personaFields.example ?? "").trim();
    if (example) personaLines.push(`Example dialogue:\n${example}`);
    return wrapContent(personaLines.join("\n"), "Persona", wrapFormat).trim();
  })();

  const characterBlocks: string[] = [];
  if (includeCharacters && args.promptCharacterIds.length > 0) {
    const chars = createCharactersStorage(db);
    const charRows = await Promise.all(args.promptCharacterIds.map((id) => chars.getById(id, args.chatId)));
    for (const [index, row] of charRows.entries()) {
      const characterId = args.promptCharacterIds[index]!;
      if (!row?.data) continue;
      try {
        const data = JSON.parse(row.data) as Record<string, unknown>;
        const name = typeof data.name === "string" ? data.name : "Character";
        const personality = cardPromptText(data.personality);
        const scenario = cardPromptText(data.scenario);
        const mesExample = cardPromptText(data.mes_example);
        const systemPrompt = cardPromptText(data.system_prompt);
        const postHistoryInstructions = cardPromptText(data.post_history_instructions);
        const extensions =
          data.extensions && typeof data.extensions === "object" ? (data.extensions as Record<string, unknown>) : {};
        const desc = cardPromptText(data.description);
        const characterMacroContext = {
          ...promptMacroContext,
          char: name,
          characterFields: {
            description: desc,
            personality,
            backstory: cardPromptText(extensions.backstory),
            appearance: cardPromptText(extensions.appearance),
            outfit: activeWardrobeOutfitText(data),
            publicFace: cardPromptText(extensions.publicFace),
            scenario,
            example: mesExample,
            systemPrompt,
            postHistoryInstructions,
          },
        };
        const resolveCharacterMacros = (value: string) => resolveMacros(value, characterMacroContext);

        const publicFace = impersonatePublicFaceText({ extensions }, args.impersonatePublicFaces);
        if (publicFace) {
          const face = resolveCharacterMacros(publicFace).trim();
          // "none" drops the name wrapper, so name the face in its own line.
          const faceBlock = wrapContent(
            `${wrapFormat === "none" ? name : "Public Face"}: ${face}`,
            name,
            wrapFormat,
          ).trim();
          if (faceBlock) characterBlocks.push(faceBlock);
          recordCardText(args.promptCardTexts.cards, characterId, faceBlock);
          continue;
        }

        const lines: string[] = [];
        const resolvedDesc = resolveCharacterMacros(desc);
        const resolvedPersonality = resolveCharacterMacros(personality);
        const resolvedBackstory = resolveCharacterMacros(cardPromptText(extensions.backstory));
        const resolvedAppearance = resolveCharacterMacros(cardPromptText(extensions.appearance));
        const resolvedScenario = resolveCharacterMacros(scenario);
        const resolvedMesExample = resolveCharacterMacros(mesExample);
        if (resolvedDesc.trim()) lines.push(resolvedDesc.trim());
        if (resolvedPersonality.trim()) lines.push(`Personality: ${resolvedPersonality.trim()}`);
        if (resolvedBackstory.trim()) lines.push(`Backstory: ${resolvedBackstory.trim()}`);
        if (resolvedAppearance.trim()) lines.push(`Appearance: ${resolvedAppearance.trim()}`);
        if (resolvedScenario.trim()) lines.push(`Scenario: ${resolvedScenario.trim()}`);
        if (resolvedMesExample.trim()) lines.push(`Example messages:\n${resolvedMesExample.trim()}`);

        const block = wrapContent(lines.join("\n\n"), name, wrapFormat).trim();
        if (block) characterBlocks.push(block);
        recordCardText(args.promptCardTexts.cards, characterId, block);
      } catch {
        // ignore malformed character JSON
      }
    }
  }

  const chatSummaryBlock = (() => {
    if (!includeChatSummary) return "";
    const summary = args.renderChatSummary(wrapFormat);
    if (!summary) return "";
    return wrapContent(summary, "Chat Summary", wrapFormat);
  })();

  const lorebookPayload = includeLorebook
    ? await (async () => {
        const conversationOutlets = args.conversationOutlets;
        if (conversationOutlets) {
          // This Lore block is placed before the Conversation prompt renders, so read the prompt once first, on
          // copies of its variables, to learn the Outlets a macro such as {{persona}} pulls in.
          const variables = { ...promptMacroContext.variables };
          resolveMacros(
            args.conversationPromptTemplate,
            conversationOutlets.macroContext({
              ...promptMacroContext,
              variables,
              localVariables: { ...(promptMacroContext.localVariables ?? variables) },
            }),
            { deferConditionalOperand: isOutletConditionOperand },
          );
        }
        const { loreContent, depthEntries } = await args.scanLorebooks(wrapFormat);
        return { loreBlock: wrapContent(loreContent, "Lore", wrapFormat), depthEntries };
      })()
    : { loreBlock: "", depthEntries: [] as DepthEntries };

  const historyMessages = includeHistory
    ? (args.historyMessages.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        contextKind: "history" as const,
        characterId: m.characterId ?? null,
        ...(m.name ? { name: m.name } : {}),
        ...(m.whisperSourceId ? { whisperSourceId: m.whisperSourceId } : {}),
        ...(m.images ? { images: m.images } : {}),
        ...(m.files ? { files: m.files } : {}),
        ...(m.providerMetadata ? { providerMetadata: m.providerMetadata } : {}),
      })) as DryRunPromptMessage[])
    : [];

  const lastConvIdx = (() => {
    for (let i = historyMessages.length - 1; i >= 0; i--) {
      const r = historyMessages[i]?.role;
      if (r === "user" || r === "assistant") return i;
    }
    return -1;
  })();
  const historyWithoutLast = lastConvIdx >= 0 ? historyMessages.slice(0, lastConvIdx) : historyMessages;
  const lastMessage = lastConvIdx >= 0 ? historyMessages[lastConvIdx] : null;

  // The trackers, and the present message range that goes with the chat summary. Without trackers the caller placed no
  // context block, so the range goes where a reply has it: right before the newest message.
  const contextBlock = await args.contextBlock(wrapFormat, {
    includeTrackers,
    presentRange: chatSummaryBlock ? args.presentRange : null,
  });
  const contextBlockKey: PromptPartKey = includeTrackers ? "trackers" : "lastMessage";

  // Assemble finalMessages in the requested order.
  for (const key of order) {
    if (key === contextBlockKey && contextBlock) {
      // Trackers already come out wrapped as `<context> ... </context>` when using XML.
      // In promptParts mode, honor `promptParts.order` strictly.
      finalMessages.push({ role: "user", content: contextBlock, contextKind: "injection" });
    }
    if (args.advancedMemoryEnabled && key in MEMORY_TYPE) {
      const placement = createAdvancedMemoryPlacement(MEMORY_TYPE[key as keyof typeof MEMORY_TYPE], wrapFormat);
      advancedMemoryPlacements.push(placement);
      finalMessages.push({ role: placement.role, content: placement.token, contextKind: "prompt" });
      continue;
    }
    if (key === "extensionBlocks") {
      finalMessages.push(...extensionBlocks);
      continue;
    }
    if (key === "presetText") {
      if (presetTextBlock.trim()) finalMessages.push({ role: "system", content: presetTextBlock });
      continue;
    }
    if (key === "persona") {
      // `wrapContent(..., "Persona", "xml")` already yields a `<persona>` block.
      if (personaBlock) finalMessages.push({ role: "system", content: personaBlock });
      continue;
    }
    if (key === "characters") {
      if (characterBlocks.length > 0) {
        // In-place wrapping: attach characters markers onto the character blocks
        // instead of inserting extra system messages.
        const blocks = characterBlocks.map((block) => ({ role: "system" as const, content: block }));
        if (wrapFormat === "xml") {
          blocks[0] = { ...blocks[0]!, content: `<characters>\n${blocks[0]!.content}` };
          blocks[blocks.length - 1] = {
            ...blocks[blocks.length - 1]!,
            content: `${blocks[blocks.length - 1]!.content}\n</characters>`,
          };
        } else if (wrapFormat === "markdown") {
          blocks[0] = { ...blocks[0]!, content: `## characters\n${blocks[0]!.content}` };
        }
        finalMessages.push(...blocks);
      }
      continue;
    }
    if (key === "history") {
      if (historyWithoutLast.length > 0) {
        // In-place wrapping: attach chat_history markers onto the wrapped messages
        // instead of inserting extra system messages.
        const slice = historyWithoutLast.map((m) => ({ ...m }));
        if (wrapFormat === "xml") {
          slice[0] = { ...slice[0]!, content: `<chat_history>\n${slice[0]!.content}` };
          slice[slice.length - 1] = {
            ...slice[slice.length - 1]!,
            content: `${slice[slice.length - 1]!.content}\n</chat_history>`,
          };
        } else if (wrapFormat === "markdown") {
          slice[0] = { ...slice[0]!, content: `## Chat History\n${slice[0]!.content}` };
        }
        finalMessages.push(...slice);
      }
      continue;
    }
    if (key === "lastMessage") {
      if (lastMessage) {
        // In-place wrapping: attach last_message markers onto the message itself.
        const lm = { ...lastMessage };
        if (wrapFormat === "xml") {
          lm.content = `<last_message>\n${lm.content}\n</last_message>`;
        } else if (wrapFormat === "markdown") {
          lm.content = `## Last Message\n${lm.content}`;
        }
        finalMessages.push(lm);
      }
      continue;
    }
    if (key === "chatSummary") {
      if (!chatSummaryBlock) continue;
      insertBeforeFirstTurn(finalMessages, { role: "system", content: chatSummaryBlock });
      continue;
    }
    if (key === "lorebook") {
      if (!lorebookPayload.loreBlock) continue;
      insertBeforeFirstTurn(finalMessages, { role: "system", content: lorebookPayload.loreBlock });
      continue;
    }
  }
  // Depth entries go in once history is assembled, whatever the order and whether or not the lore block is empty
  // (a provider can return depth entries alone). They only make sense if chat messages are present.
  if (
    lorebookPayload.depthEntries.length > 0 &&
    finalMessages.some((m) => m.role === "user" || m.role === "assistant")
  ) {
    finalMessages = injectAtDepth(finalMessages as any, lorebookPayload.depthEntries) as any;
    args.noteDepthEntries(lorebookPayload.depthEntries);
  }
  return { finalMessages, wrapFormat, advancedMemoryPlacements };
}
