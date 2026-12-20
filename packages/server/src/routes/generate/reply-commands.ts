import type { RoleplayCommandActivity } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  parseCharacterCommands,
  parseCharacterCommandsBySpeaker,
  parseDirectMessageCommands,
  stripCopiedPassedOnLines,
  stripGalleryTags,
  type CharacterCommand,
  type DirectMessageCommand,
} from "../../services/conversation/character-commands.js";
import {
  filterEnabledConversationCommands,
  isConversationCommandEnabled,
} from "../../services/generation/conversation-command-runtime.js";
import {
  formatUnresolvedRoleplayDmFallback,
  replaceRoleplayDmCommandText,
  resolveRoleplayDmTarget,
} from "../../services/generation/roleplay-dm-utils.js";
import { recoverImplicitSelfieCommand } from "../../services/generation/selfie-command-recovery.js";
import { conversationSelfiesTurnedOn } from "../../services/generation/conversation-selfie-connection.js";

type ReplyCharacter = { id: string; name: string };

/** Parses a Conversation reply's character commands, then recovers an implicit selfie. */
export function parseConversationReplyCommands(
  text: string,
  o: {
    chatId: string;
    chatMeta: Record<string, unknown>;
    charInfo: ReadonlyArray<ReplyCharacter>;
    targetCharId: string | null;
    /** Merged group conversations attribute each command to its speaker. */
    speakerAttribution: boolean;
    /**
     * Every name a speaker may be written under, for attribution only; the first entry for a name wins. Without it
     * speakers are known by `charInfo`'s card names alone (#10131).
     */
    speakerNames?: ReadonlyArray<ReplyCharacter>;
    /**
     * The text the implicit-selfie recovery reads instead of the whole reply, when part of the reply belongs to a
     * speaker who may not act this turn (#10131).
     */
    implicitSelfieText?: string;
    latestUserMessage?: string | null;
    /** The Images default, when selfies follow it (see selfieFollowsImagesDefault). */
    selfieImagesDefaultId?: string | null;
  },
) {
  // Before anything else, so neither the shown text nor the saved command text keeps it.
  const written = text;
  text = stripCopiedPassedOnLines(written);
  let changed = text !== written;
  let commands: CharacterCommand[] = [];
  let commandCharacterIds: (string | null)[] | null = null;
  let commandContent: string | null = null;
  const responseBeforeCommandParsing = text;
  // Merged group conversations carry multiple characters' turns in one
  // response; attribute each command to its speaker so e.g. a [selfie]
  // renders the character that took it, not always the first one.
  const speakerParse = o.speakerAttribution
    ? parseCharacterCommandsBySpeaker(text, o.speakerNames ?? o.charInfo, o.targetCharId)
    : null;
  const parsed = speakerParse ?? parseCharacterCommands(text);
  const speakerIdByCommand = speakerParse
    ? new Map(
        speakerParse.commands.map(
          (command, index) => [command, speakerParse.commandCharacterIds[index] ?? o.targetCharId] as const,
        ),
      )
    : null;
  if (parsed.commands.length > 0) {
    commands = filterEnabledConversationCommands(parsed.commands, o.chatMeta);
    if (commands.length > 0) {
      commandContent = responseBeforeCommandParsing.trim();
      if (speakerIdByCommand) {
        commandCharacterIds = commands.map((command) => speakerIdByCommand.get(command) ?? o.targetCharId);
      }
    }
    text = parsed.cleanContent;
    changed = true;
    logger.info(
      "[generate] Parsed %d character command(s), %d enabled: %j",
      parsed.commands.length,
      commands.length,
      commands.map((c) => c.type),
    );
  } else if (stripGalleryTags(text) !== text) {
    // A [gallery] that names no picture runs nothing, but is hidden like one that does (#10889).
    text = stripGalleryTags(text);
    changed = true;
  }
  const recoveredSelfieCommand = recoverImplicitSelfieCommand({
    response:
      o.implicitSelfieText === undefined
        ? text
        : parseCharacterCommands(stripCopiedPassedOnLines(o.implicitSelfieText)).cleanContent,
    latestUserMessage: o.latestUserMessage,
    // A missing image model is reported by the selfie handler, which names both places to set one.
    imageGenerationEnabled:
      isConversationCommandEnabled(o.chatMeta, "selfie") && conversationSelfiesTurnedOn(o.chatMeta),
    existingCommands: commands,
  });
  // The same package and toggle checks as an explicit [selfie]; the model is checked later by the selfie handler.
  const [enabledRecoveredSelfie] = recoveredSelfieCommand
    ? filterEnabledConversationCommands([recoveredSelfieCommand], o.chatMeta)
    : [];
  if (enabledRecoveredSelfie) {
    commands = [...commands, enabledRecoveredSelfie];
    // Recovered (implicit) selfies have no speaker prefix to attribute to;
    // fall back to the generation's character.
    if (commandCharacterIds) commandCharacterIds = [...commandCharacterIds, o.targetCharId];
    logger.info("[generate] Recovered implicit selfie command for chat %s", o.chatId);
  }
  return { text, changed, rawCount: parsed.commands.length, commands, commandCharacterIds, commandContent };
}

/**
 * Parses a Roleplay reply's [dm] commands. A target with a card becomes an executable
 * command plus activity; a cardless target is replaced by its plain-text fallback.
 * `listCharacters` runs only when the reply holds a [dm] command.
 *
 * Each sent DM also comes back with the text before it in the cleaned reply (`prefixes`), so its card can be placed
 * where the narrator wrote it, and paired with its activity (`sent`), so the delivery can be written back onto it.
 * `rewrite` applies the same removals to another piece of the reply, such as an earlier command's saved prefix.
 */
export async function parseRoleplayDmReplyCommands(
  text: string,
  o: {
    charInfo: ReplyCharacter[];
    listCharacters: () => Promise<Array<{ id: string; data?: unknown }>>;
  },
) {
  const activity: RoleplayCommandActivity[] = [];
  const executableCommands: DirectMessageCommand[] = [];
  const sent: Array<{ activity: RoleplayCommandActivity; command: DirectMessageCommand }> = [];
  const prefixes = new Map<RoleplayCommandActivity, string>();
  const replacements: Array<[string, string]> = [];
  const rewrite = (piece: string) =>
    replacements.reduce((current, [raw, replacement]) => current.replace(raw, () => replacement), piece);
  const parsed = parseDirectMessageCommands(text);
  if (parsed.commands.length === 0 && parsed.ignored.length === 0) {
    return { text, changed: false, commands: executableCommands, activity, sent, prefixes, rewrite };
  }

  // A recognized DM with no character or message was hidden while streaming, so it stays out of the saved text too.
  // By position, last first: the same text may also sit inside a real command's value.
  for (const span of parsed.ignored) replacements.push([text.slice(span.start, span.end), ""]);
  let nextResponse = parsed.ignored.reduceRight(
    (reply, span) => reply.slice(0, span.start) + reply.slice(span.end),
    text,
  );
  if (parsed.commands.length === 0) {
    return {
      text: nextResponse.replace(/\n{3,}/g, "\n\n").trim(),
      changed: true,
      commands: executableCommands,
      activity,
      sent,
      prefixes,
      rewrite,
    };
  }

  const allCharacters = await o.listCharacters();
  const skippedTargets: string[] = [];
  // A sent DM leaves a private-use marker until the end, so its place survives the other removals.
  const marker = (index: number) => `\uE000${index}\uE001`;
  const markers = /\uE000\d+\uE001/gu;
  const clean = (piece: string) =>
    piece
      .replace(markers, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  for (const command of parsed.commands) {
    const target = resolveRoleplayDmTarget(command.character, o.charInfo, allCharacters);
    if (target) {
      const item: RoleplayCommandActivity = {
        command: {
          type: "dm",
          character: command.character,
          message: command.message,
          ...(command.to ? { to: command.to } : {}),
        },
        raw: command.raw ?? JSON.stringify(command),
      };
      const executable: DirectMessageCommand = {
        ...command,
        resolvedCharacterId: target.id,
        resolvedCharacterName: target.name,
      };
      activity.push(item);
      executableCommands.push(executable);
      sent.push({ activity: item, command: executable });
      nextResponse = replaceRoleplayDmCommandText(nextResponse, command, marker(sent.length - 1));
      if (command.raw) replacements.push([command.raw, ""]);
    } else {
      skippedTargets.push(command.character);
      const fallback = formatUnresolvedRoleplayDmFallback(command);
      nextResponse = replaceRoleplayDmCommandText(nextResponse, command, fallback);
      if (command.raw) replacements.push([command.raw, fallback]);
    }
  }
  for (const [index, entry] of sent.entries()) {
    const at = nextResponse.indexOf(marker(index));
    if (at >= 0) prefixes.set(entry.activity, clean(nextResponse.slice(0, at)));
  }

  logger.info(
    "[generate] Parsed %d executable roleplay DM command(s), skipped %d cardless target(s): %j",
    executableCommands.length,
    skippedTargets.length,
    executableCommands.map((c) => c.resolvedCharacterName ?? c.character),
  );
  for (const target of skippedTargets) {
    logger.warn('[generate] Skipped roleplay DM command for cardless target "%s"', target);
  }
  return {
    text: clean(nextResponse),
    changed: true,
    commands: executableCommands,
    activity,
    sent,
    prefixes,
    rewrite,
  };
}
