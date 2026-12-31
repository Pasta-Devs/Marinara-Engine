// Chat: the forms the composer menu's rows open (shared by ChatInput and ConversationInput)
//
// A form is a fancy way to fill out a slash command: it asks for the details, builds the same line you would type,
// and the composer runs that line as if typed. Each command reads names its own way (see buildComposerCommandLine),
// so each line is built for its command; scripts/regressions/chat/composer-command-forms.regression.ts runs every
// built line through the real command.
import { messageSpeakerId, messageSpeakerOverride, normalizeGroupChatMode } from "@marinara-engine/shared";
import type { ComposerMenuMode } from "./composer-menu-commands";
import { quoteSlashArgument, type ConversationStatusChoice } from "./conversation-slash-completions";
import {
  findSceneCharacter,
  ILLUSTRATE_CHARACTER_NAME_MAX,
  ILLUSTRATE_CHARACTER_NAMES_MAX,
  parseCommandTokens,
  parseTargetedHideArguments,
  resolveAsCommandTarget,
  resolveGuidedCharacterTarget,
} from "../../../lib/slash-commands";
import { parseMessageExtraRecord } from "../../../lib/chat-message-extra";
import { showsAsNarrator } from "../../../lib/message-speaker";
import { parseSelfieCommandArgs, SELFIE_WITH_MAX } from "../../../lib/selfie-command-args";

export type ComposerFormCommand =
  | "selfie"
  | "video"
  | "roll"
  | "remind"
  | "status"
  | "illustrate"
  | "guided"
  | "impersonate_draft"
  | "impersonate_post"
  | "impersonate_prompt"
  | "as"
  | "dm"
  | "scene"
  | "html"
  | "hide"
  | "unhide"
  | "goto";

export type ComposerFormField = "status" | "time" | "range" | "number" | "who" | "where" | "dice" | "text";

/** A chat character, as the commands find them: by name. */
export interface FormCharacter {
  id: string;
  name: string;
}

/** What a form holds. Each command uses the fields its spec lists. */
export interface ComposerFormValues {
  /** A character id, `ME` (your persona) or null (no one in particular). */
  who: string | null;
  /** A multi-pick form's people: character ids and `ME`, in no particular order. */
  cast: string[];
  text: string;
  dice: string;
  hours: number | null;
  minutes: number | null;
  status: ConversationStatusChoice | null;
  rangeFrom: number | null;
  rangeTo: number | null;
  /** A whole message number (Go to message). */
  number: number | null;
  /** Text a character: a 1:1 chat instead of the linked one. */
  dmPrivate: boolean;
}

export interface ComposerFormContext {
  mode: ComposerMenuMode;
  /** The chat's active characters: the list the composer's commands resolve names against. */
  characters: readonly FormCharacter[];
  /** Your persona, for a selfie of you. */
  persona: { name: string } | null;
  /** A group chat whose replies go to whoever you name: a guided reply has to name someone. */
  requiresGuideTarget?: boolean;
  /** The chat's impersonate prompt, if it has its own: what the Impersonate prompt form starts with. */
  impersonatePrompt?: string;
  /** A Roleplay with a linked Conversation: Text a character can text everyone in it. */
  hasLinkedChat?: boolean;
  /** That Conversation is out of character: texts to one character are always private (#11192). */
  linkedChatOutOfCharacter?: boolean;
}

/** A starter text a form offers: one tap puts it in the text field. */
export interface ComposerFormStarter {
  labelKey: string;
  textKey: string;
}

export interface ComposerFormSpec {
  command: ComposerFormCommand;
  titleKey: string;
  actionKey: string;
  who?: {
    labelKey: string;
    hintKey?: string;
    /** Adds "Me" (your persona) above the characters. */
    me?: boolean;
    /** Adds "Anyone" above the characters, picked at first: no one in particular. */
    anyone?: boolean;
    /** Shown only when the chat has more than one character; with one, the command takes them on its own. */
    onlyWithSeveral?: boolean;
    /** Adds the "Anyone" row only in a chat with a linked chat, without picking it first (Text a character: everyone). */
    anyoneWithLinkedChat?: boolean;
    /** What the "Anyone" row says, when it means something else (Hide: everyone). */
    anyoneKeys?: { label: string; hint: string; outOfCharacterHint?: string };
    /** Picks any number of people (and optionally "Me"), none by default, instead of one. */
    multi?: boolean;
    /** A multi-pick whose first pick leads (sends the selfie): the picks keep the order they were made in. */
    ordered?: boolean;
  };
  text?: {
    labelKey: string;
    placeholderKey: string;
    required?: boolean;
    multiline?: boolean;
    /** The longest text the command takes (the field stops there). */
    maxLength?: number;
    hintKey?: string;
    /** The error for an empty required field; the default is `errors.<command>Text`. */
    errorKey?: string;
    /** Buttons that fill the field with a ready-made text. */
    starters?: readonly ComposerFormStarter[];
    /** A button that runs this line at once (Impersonate prompt: back to the default). */
    reset?: { labelKey: string; line: string };
  };
  dice?: boolean;
  time?: boolean;
  status?: boolean;
  /** A message range; `required` asks for one, `labelKey` and `hintKey` say it in the command's words. */
  range?: true | { required?: boolean; labelKey: string; hintKey: string };
  /** One whole message number, from 1. */
  number?: { labelKey: string; hintKey?: string };
  /** Linked chat or a private 1:1 chat, when the chat has a linked one. */
  where?: boolean;
}

export const ME = "me";
/** What Roll dice rolls when the field is empty, as a bare /roll does. */
export const DEFAULT_DICE = "1d20";
/** Dice presets the Roll dice form offers. */
export const DICE_PRESETS = ["1d4", "1d6", "1d8", "1d10", "1d12", "1d20", "1d100"] as const;
/** Reminder presets: [hours, minutes]. */
export const REMIND_PRESETS = [
  [0, 5],
  [0, 15],
  [0, 30],
  [1, 0],
] as const;
/** `/illustrate` reads at most this many messages from a range. */
export const ILLUSTRATE_RANGE_MAX = 200;

const KEY = "chat.input.forms";

const IMPERSONATE_DIRECTION: NonNullable<ComposerFormSpec["text"]> = {
  labelKey: `${KEY}.impersonate.text`,
  placeholderKey: `${KEY}.impersonate.placeholder`,
  hintKey: `${KEY}.impersonate.hint`,
  multiline: true,
};

const HTML_STARTERS: readonly ComposerFormStarter[] = ["map", "letter", "noticeBoard", "characterSheet"].map((id) => ({
  labelKey: `${KEY}.html.starters.${id}.label`,
  textKey: `${KEY}.html.starters.${id}.text`,
}));

const SCENE_FORM: ComposerFormSpec = {
  command: "scene",
  titleKey: "chat.input.menu.commands.scene.label",
  actionKey: `${KEY}.scene.action`,
  text: {
    labelKey: `${KEY}.scene.text`,
    placeholderKey: `${KEY}.scene.placeholder`,
    hintKey: `${KEY}.scene.hint`,
    multiline: true,
  },
};

// Hide and Unhide take a range, which they need; in Roleplay they can also be for one character only.
const HIDE_FORM: ComposerFormSpec = {
  command: "hide",
  titleKey: "chat.input.menu.commands.hide.label",
  actionKey: `${KEY}.hide.action`,
  range: { required: true, labelKey: `${KEY}.hide.range`, hintKey: `${KEY}.hide.rangeHint` },
  who: {
    labelKey: `${KEY}.hide.who`,
    hintKey: `${KEY}.hide.whoHint`,
    anyone: true,
    anyoneKeys: { label: `${KEY}.hide.everyone`, hint: `${KEY}.hide.everyoneHint` },
  },
};
const UNHIDE_FORM: ComposerFormSpec = {
  command: "unhide",
  titleKey: "chat.input.menu.commands.unhide.label",
  actionKey: `${KEY}.unhide.action`,
  range: { required: true, labelKey: `${KEY}.unhide.range`, hintKey: `${KEY}.unhide.rangeHint` },
  who: {
    labelKey: `${KEY}.unhide.who`,
    hintKey: `${KEY}.unhide.whoHint`,
    anyone: true,
    anyoneKeys: { label: `${KEY}.unhide.everyone`, hint: `${KEY}.unhide.everyoneHint` },
  },
};
const GOTO_FORM: ComposerFormSpec = {
  command: "goto",
  titleKey: "chat.input.menu.commands.goto.label",
  actionKey: `${KEY}.goto.action`,
  number: { labelKey: `${KEY}.goto.number`, hintKey: `${KEY}.goto.hint` },
};

const FORMS: Record<ComposerMenuMode, Partial<Record<ComposerFormCommand, ComposerFormSpec>>> = {
  conversation: {
    selfie: {
      command: "selfie",
      titleKey: "chat.input.menu.commands.selfie.label",
      actionKey: `${KEY}.selfie.action`,
      who: { labelKey: `${KEY}.selfie.who`, hintKey: `${KEY}.selfie.whoHint`, me: true, multi: true, ordered: true },
      text: { labelKey: `${KEY}.selfie.text`, placeholderKey: `${KEY}.selfie.placeholder` },
    },
    video: {
      command: "video",
      titleKey: "chat.input.menu.commands.videoMessage.label",
      actionKey: `${KEY}.videoMessage.action`,
      who: { labelKey: `${KEY}.videoMessage.who`, onlyWithSeveral: true },
    },
    roll: {
      command: "roll",
      titleKey: "chat.input.menu.commands.roll.label",
      actionKey: `${KEY}.roll.action`,
      dice: true,
    },
    status: {
      command: "status",
      titleKey: "chat.input.menu.commands.status.label",
      actionKey: `${KEY}.status.action`,
      status: true,
      who: { labelKey: `${KEY}.status.who`, onlyWithSeveral: true },
    },
    remind: {
      command: "remind",
      titleKey: "chat.input.menu.commands.remind.label",
      actionKey: `${KEY}.remind.action`,
      time: true,
      text: { labelKey: `${KEY}.remind.text`, placeholderKey: `${KEY}.remind.placeholder`, required: true },
    },
    hide: { ...HIDE_FORM, who: undefined },
    unhide: { ...UNHIDE_FORM, who: undefined },
    goto: GOTO_FORM,
    scene: SCENE_FORM,
  },
  roleplay: {
    illustrate: {
      command: "illustrate",
      titleKey: "chat.input.menu.commands.illustrate.label",
      actionKey: `${KEY}.illustrate.action`,
      range: true,
      who: { labelKey: `${KEY}.illustrate.who`, hintKey: `${KEY}.illustrate.whoHint`, me: true, multi: true },
      text: { labelKey: `${KEY}.illustrate.text`, placeholderKey: `${KEY}.illustrate.placeholder`, multiline: true },
    },
    video: {
      command: "video",
      titleKey: "chat.input.menu.commands.videoClip.label",
      actionKey: `${KEY}.videoClip.action`,
      text: { labelKey: `${KEY}.videoClip.text`, placeholderKey: `${KEY}.videoClip.placeholder`, multiline: true },
    },
    roll: {
      command: "roll",
      titleKey: "chat.input.menu.commands.roll.label",
      actionKey: `${KEY}.roll.action`,
      dice: true,
    },
    guided: {
      command: "guided",
      titleKey: "chat.input.menu.commands.guided.label",
      actionKey: `${KEY}.guided.action`,
      who: { labelKey: `${KEY}.guided.who`, anyone: true },
      text: { labelKey: `${KEY}.guided.text`, placeholderKey: `${KEY}.guided.placeholder`, multiline: true },
    },
    impersonate_draft: {
      command: "impersonate_draft",
      titleKey: "chat.input.menu.commands.impersonateDraft.label",
      actionKey: `${KEY}.impersonateDraft.action`,
      text: IMPERSONATE_DIRECTION,
    },
    impersonate_post: {
      command: "impersonate_post",
      titleKey: "chat.input.menu.commands.impersonatePost.label",
      actionKey: `${KEY}.impersonatePost.action`,
      text: IMPERSONATE_DIRECTION,
    },
    impersonate_prompt: {
      command: "impersonate_prompt",
      titleKey: "chat.input.menu.commands.impersonatePrompt.label",
      actionKey: `${KEY}.impersonatePrompt.action`,
      text: {
        labelKey: `${KEY}.impersonatePrompt.text`,
        placeholderKey: `${KEY}.impersonatePrompt.placeholder`,
        hintKey: `${KEY}.impersonatePrompt.hint`,
        errorKey: `${KEY}.errors.impersonatePromptText`,
        required: true,
        multiline: true,
        reset: { labelKey: `${KEY}.impersonatePrompt.reset`, line: "/impersonate_prompt reset" },
      },
    },
    as: {
      command: "as",
      titleKey: "chat.input.menu.commands.as.label",
      actionKey: `${KEY}.as.action`,
      who: { labelKey: `${KEY}.as.who` },
      text: {
        labelKey: `${KEY}.as.text`,
        placeholderKey: `${KEY}.as.placeholder`,
        hintKey: `${KEY}.as.hint`,
        multiline: true,
      },
    },
    dm: {
      command: "dm",
      titleKey: "chat.input.menu.commands.dm.label",
      actionKey: `${KEY}.dm.action`,
      who: {
        labelKey: `${KEY}.dm.who`,
        anyoneWithLinkedChat: true,
        anyoneKeys: {
          label: `${KEY}.dm.everyone`,
          hint: `${KEY}.dm.everyoneHint`,
          outOfCharacterHint: `${KEY}.dm.everyoneOutOfCharacterHint`,
        },
      },
      where: true,
      text: {
        labelKey: `${KEY}.dm.text`,
        placeholderKey: `${KEY}.dm.placeholder`,
        required: true,
        multiline: true,
        maxLength: 4000,
      },
    },
    scene: SCENE_FORM,
    html: {
      command: "html",
      titleKey: "chat.input.menu.commands.html.label",
      actionKey: `${KEY}.html.action`,
      text: {
        labelKey: `${KEY}.html.text`,
        placeholderKey: `${KEY}.html.placeholder`,
        hintKey: `${KEY}.html.hint`,
        required: true,
        multiline: true,
        starters: HTML_STARTERS,
      },
    },
    hide: HIDE_FORM,
    unhide: UNHIDE_FORM,
    goto: GOTO_FORM,
  },
};

export function getComposerFormSpec(mode: ComposerMenuMode, command: string): ComposerFormSpec | null {
  return FORMS[mode][command as ComposerFormCommand] ?? null;
}

/** The fields a form shows, in screen order. */
export function composerFormFields(spec: ComposerFormSpec, context: ComposerFormContext): ComposerFormField[] {
  const fields: ComposerFormField[] = [];
  if (spec.status) fields.push("status");
  if (spec.time) fields.push("time");
  if (spec.range) fields.push("range");
  if (spec.number) fields.push("number");
  if (spec.who && !(spec.who.onlyWithSeveral && context.characters.length < 2)) {
    // A multi-pick with no one to pick (no characters, no persona to be "Me") has nothing to show.
    if (!spec.who.multi || context.characters.length > 0 || meIsNamable(spec, context)) fields.push("who");
  }
  if (spec.where && context.hasLinkedChat && !context.linkedChatOutOfCharacter) fields.push("where");
  if (spec.dice) fields.push("dice");
  if (spec.text) fields.push("text");
  return fields;
}

/**
 * Characters a command can't single out by name, because another chat character has the same one. The picker greys
 * them out rather than run a command that answers "more than one is called that".
 */
export function sharedNameCharacterIds(characters: readonly FormCharacter[]): Set<string> {
  const byName = new Map<string, string[]>();
  for (const character of characters) {
    const key = character.name.trim().toLocaleLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), character.id]);
  }
  return new Set([...byName.values()].filter((ids) => ids.length > 1).flat());
}

/** Why the picker greys a character: its command can't name it. */
export type UnreachableReason = "sharedName" | "unnamable";

/**
 * The characters a form's command can't name, and why. A name two characters share picks no one. Every other name is
 * read back with the command's own reader, so a character called "Me", one with your persona's name, or a name in
 * quote marks is greyed instead of naming someone else.
 */
export function unreachableCharacters(
  spec: ComposerFormSpec,
  context: ComposerFormContext,
): Map<string, UnreachableReason> {
  const unreachable = new Map<string, UnreachableReason>();
  for (const id of sharedNameCharacterIds(context.characters)) unreachable.set(id, "sharedName");
  if (!spec.who) return unreachable;
  const characters = [...context.characters];
  for (const character of characters) {
    if (unreachable.has(character.id)) continue;
    if (namedCharacterId(spec.command, character.name.trim(), characters, context.persona) !== character.id) {
      unreachable.set(character.id, "unnamable");
    }
  }
  return unreachable;
}

/** The line writes people as `characters="Name, Name"`: a comma would split a name, a quote mark would end the list. */
const CAST_NAME_BREAKERS = /[,"\u201c\u201d]/u;

/**
 * Whether the form offers "Me": the spec asks for it, and the line can name the persona. Selfie writes the persona as
 * the `me` alias, so any name works there; Illustrate writes the persona's real name into the comma list.
 */
export function meIsNamable(spec: ComposerFormSpec, context: ComposerFormContext): boolean {
  if (!spec.who?.me || !context.persona) return false;
  if (spec.command === "selfie") return true;
  // "me" in the list would also pick a chat character who has the persona's name.
  const persona = context.persona.name.trim().toLocaleLowerCase();
  const sharedWithCharacter = context.characters.some(
    (character) => character.name.trim().toLocaleLowerCase() === persona,
  );
  return !CAST_NAME_BREAKERS.test(context.persona.name.trim()) && !sharedWithCharacter;
}

/** Whom the command's own reader finds for the name as the form writes it. */
function namedCharacterId(
  command: ComposerFormCommand,
  name: string,
  characters: FormCharacter[],
  persona: ComposerFormContext["persona"],
): string | undefined {
  switch (command) {
    case "selfie": {
      // As the sender, a quoted name may hold a comma or a quote mark; as one of the others it can't, and the form says
      // so (selfieNameInWith). A name with both closing quote types can't be delimited, and bare it would read as
      // someone else's.
      if (name.includes('"') && name.includes("”")) return undefined;
      const target = parseSelfieCommandArgs(selfieName(name), characters, persona);
      return target.kind === "request" ? target.request.characterId : undefined;
    }
    case "guided": {
      // With a direction after it too, which must stay the direction.
      const alone = resolveGuidedCharacterTarget(`respond as ${guidedTarget(name, "")}`, characters);
      const withText = resolveGuidedCharacterTarget(`respond as ${guidedTarget(name, "and more")}`, characters);
      return alone?.character.id === withText?.character.id && withText?.guideText === "and more"
        ? alone?.character.id
        : undefined;
    }
    case "status": {
      // Status reads its arguments as tokens, which drop quote marks around a bare word.
      const requested = parseCommandTokens(quoteSlashArgument(name))
        .map((token) => token.value)
        .join(" ");
      return findSceneCharacter(characters, requested)?.id;
    }
    case "as":
    case "dm": {
      // As the reader takes it: the quoted name, then whatever follows as the message.
      const read = resolveAsCommandTarget(`${quotedName(name)} and more`, characters);
      return read.message === "and more" ? (read.target?.id ?? undefined) : undefined;
    }
    case "hide":
    case "unhide": {
      const read = parseTargetedHideArguments(`1 ${quotedName(name)}`, "roleplay", characters);
      return read.kind === "targeted" ? read.character.id : undefined;
    }
    case "illustrate":
      // The cast is a quoted, comma-separated list, so a name with a comma or a quote mark can't be named, and "me"
      // reads as your persona.
      return CAST_NAME_BREAKERS.test(name) || name.toLowerCase() === ME
        ? undefined
        : findSceneCharacter(characters, name)?.id;
    default:
      // Conversation's Video looks the name up as it is, the exact name first.
      return findSceneCharacter(characters, name)?.id;
  }
}

/**
 * The people a multi-pick form has picked, among the chat's characters as they are now: "Me" first, then the characters
 * in the chat's order. Someone who has left the chat, or can't be named, drops out, so the line never names them.
 */
export function currentCast(
  spec: ComposerFormSpec,
  values: ComposerFormValues,
  context: ComposerFormContext,
): string[] {
  if (!spec.who?.multi) return [];
  const unreachable = unreachableCharacters(spec, context);
  if (spec.who.ordered) {
    // The first pick leads, so keep the order of the picks.
    const known = new Set(context.characters.map((character) => character.id));
    const picked = values.cast.filter((id, index) =>
      values.cast.indexOf(id) !== index
        ? false
        : id === ME
          ? meIsNamable(spec, context)
          : known.has(id) && !unreachable.has(id),
    );
    // Someone has to take the selfie: with nobody picked (a fresh form, or one opened before the characters loaded),
    // the chat's first nameable character leads, as the single pick did.
    if (picked.length > 0) return picked;
    const first = context.characters.find((character) => !unreachable.has(character.id));
    return first ? [first.id] : [];
  }
  return [
    ...(values.cast.includes(ME) && meIsNamable(spec, context) ? [ME] : []),
    ...context.characters
      .filter((character) => values.cast.includes(character.id) && !unreachable.has(character.id))
      .map((character) => character.id),
  ];
}

/** Whether the who list has its "Anyone" row (picking it leaves `who` null). */
export function whoHasAnyoneRow(spec: ComposerFormSpec, context: ComposerFormContext): boolean {
  return !!spec.who && (!!spec.who.anyone || (!!spec.who.anyoneWithLinkedChat && !!context.hasLinkedChat));
}

/** The pick a form starts on: the first character its command can name, or no one for "Anyone". */
function initialWho(spec: ComposerFormSpec, context: ComposerFormContext): string | null {
  if (!spec.who || spec.who.anyone || spec.who.multi) return null;
  const unreachable = unreachableCharacters(spec, context);
  return context.characters.find((character) => !unreachable.has(character.id))?.id ?? null;
}

/**
 * Who a form has picked, among the chat's characters as they are now. A saved pick of someone who has left the chat,
 * or a form opened before its characters loaded, falls back to the first pick, so the line never drops a name the
 * picker shows as picked.
 */
export function currentWho(spec: ComposerFormSpec, who: string | null, context: ComposerFormContext): string | null {
  if (!spec.who || spec.who.multi) return null;
  if (who === ME) return spec.who.me && context.persona ? ME : initialWho(spec, context);
  if (who === null) return whoHasAnyoneRow(spec, context) ? null : initialWho(spec, context);
  const reachable =
    context.characters.some((character) => character.id === who) && !unreachableCharacters(spec, context).has(who);
  return reachable ? who : initialWho(spec, context);
}

export function initialComposerFormValues(spec: ComposerFormSpec, context: ComposerFormContext): ComposerFormValues {
  return {
    who: initialWho(spec, context),
    cast: [],
    text: "",
    dice: spec.dice ? DEFAULT_DICE : "",
    hours: spec.time ? 0 : null,
    minutes: spec.time ? 30 : null,
    status: null,
    rangeFrom: null,
    rangeTo: null,
    number: null,
    dmPrivate: false,
    ...(spec.command === "impersonate_prompt" && context.impersonatePrompt ? { text: context.impersonatePrompt } : {}),
  };
}

export interface ComposerFormError {
  field: ComposerFormField;
  key: string;
  params?: Record<string, unknown>;
}

/** What the command would refuse once the form has closed, said at the field instead. */
export function composerFormErrors(
  spec: ComposerFormSpec,
  values: ComposerFormValues,
  context: ComposerFormContext,
): ComposerFormError[] {
  const errors: ComposerFormError[] = [];
  const text = values.text.trim();
  if (spec.time && (values.hours ?? 0) * 60 + (values.minutes ?? 0) <= 0) {
    errors.push({ field: "time", key: `${KEY}.errors.remindTime` });
  }
  // Said, not enforced on the field: a browser cuts a long paste to maxLength without a word.
  if (spec.text?.maxLength && text.length > spec.text.maxLength) {
    errors.push({
      field: "text",
      key: `${KEY}.errors.textTooLong`,
      params: { max: spec.text.maxLength, count: text.length },
    });
  }
  if (spec.text?.required && !text) {
    errors.push({ field: "text", key: spec.text.errorKey ?? `${KEY}.errors.${spec.command}Text` });
  }
  if (
    spec.command === "as" &&
    composerFormFields(spec, context).includes("who") &&
    !currentWho(spec, values.who, context)
  ) {
    errors.push({ field: "who", key: `${KEY}.errors.asWho` });
  }
  if (spec.command === "dm" && !currentWho(spec, values.who, context) && !whoHasAnyoneRow(spec, context)) {
    errors.push({ field: "who", key: `${KEY}.errors.dmWho` });
  }
  if (spec.number && (values.number === null || values.number < 1)) {
    errors.push({ field: "number", key: `${KEY}.errors.gotoNumber` });
  }
  if (spec.status && !values.status) errors.push({ field: "status", key: `${KEY}.errors.status` });
  if (spec.command === "guided") {
    const who = currentWho(spec, values.who, context);
    if (context.requiresGuideTarget && !who) errors.push({ field: "who", key: `${KEY}.errors.guidedWho` });
    else if (!who && !text) errors.push({ field: "text", key: `${KEY}.errors.guidedText` });
  }
  if (spec.who?.multi && composerFormFields(spec, context).includes("who")) {
    // Counted as the line names them: the selfie's sender is not one of its companions.
    const cast = currentCast(spec, values, context);
    const picked = cast.length;
    // The others come as with="Name, Name": a comma would split a name, a quote mark would end the list.
    const unwritable =
      spec.command === "selfie"
        ? cast
            .slice(1)
            .map((id) => context.characters.find((character) => character.id === id)?.name.trim())
            .find((name) => name !== undefined && CAST_NAME_BREAKERS.test(name))
        : undefined;
    if (unwritable !== undefined) {
      errors.push({ field: "who", key: `${KEY}.errors.selfieNameInWith`, params: { name: unwritable } });
    } else if (spec.command === "selfie" && picked - 1 > SELFIE_WITH_MAX) {
      errors.push({ field: "who", key: `${KEY}.errors.selfieTooMany`, params: { max: SELFIE_WITH_MAX } });
    } else if (spec.command === "illustrate" && picked > ILLUSTRATE_CHARACTER_NAMES_MAX) {
      errors.push({
        field: "who",
        key: `${KEY}.errors.illustrateTooMany`,
        params: { max: ILLUSTRATE_CHARACTER_NAMES_MAX },
      });
    }
  }
  if (spec.command === "illustrate" && composerFormFields(spec, context).includes("who")) {
    const tooLong = currentCast(spec, values, context)
      .map((id) =>
        id === ME ? context.persona?.name : context.characters.find((character) => character.id === id)?.name,
      )
      .find((name) => name !== undefined && name.trim().length > ILLUSTRATE_CHARACTER_NAME_MAX);
    if (tooLong !== undefined) {
      errors.push({
        field: "who",
        key: `${KEY}.errors.illustrateNameLong`,
        params: { name: tooLong.trim(), max: ILLUSTRATE_CHARACTER_NAME_MAX },
      });
    }
  }
  if (spec.range) {
    const range = messageRange(values);
    if (!range && typeof spec.range === "object" && spec.range.required) {
      errors.push({ field: "range", key: `${KEY}.errors.rangeRequired` });
    } else if (range && range.end < range.start) errors.push({ field: "range", key: `${KEY}.errors.rangeOrder` });
    else if (range && spec.command === "illustrate" && range.end - range.start + 1 > ILLUSTRATE_RANGE_MAX) {
      errors.push({ field: "range", key: `${KEY}.errors.rangeSize`, params: { max: ILLUSTRATE_RANGE_MAX } });
    }
  }
  return errors;
}

/** The range a form names: one number (either field) is one message; none is no range. */
function messageRange(values: ComposerFormValues): { start: number; end: number } | null {
  const start = values.rangeFrom ?? values.rangeTo;
  const end = values.rangeTo ?? values.rangeFrom;
  return start === null || end === null ? null : { start, end };
}

/** The line the form runs: the same text you could type for the command. */
export function buildComposerCommandLine(
  spec: ComposerFormSpec,
  values: ComposerFormValues,
  context: ComposerFormContext,
): string {
  const text = values.text.trim();
  const shownFields = composerFormFields(spec, context);
  const who = shownFields.includes("who") ? currentWho(spec, values.who, context) : null;
  const name =
    who && who !== ME ? (context.characters.find((character) => character.id === who)?.name.trim() ?? null) : null;
  const line = (...parts: Array<string | null | undefined | false>) =>
    `/${spec.command}${parts
      .filter(Boolean)
      .map((part) => ` ${part}`)
      .join("")}`;

  switch (spec.command) {
    case "selfie": {
      // The first pick sends it and the others are in it: with="Name, Name". A leading quoted name must be someone's
      // whole name, so the rest is always what the selfie shows (unquoted, "me at the beach" would make "me" the
      // subject). `me` is your persona.
      const people = (shownFields.includes("who") ? currentCast(spec, values, context) : []).map((id) =>
        id === ME ? ME : context.characters.find((character) => character.id === id)!.name.trim(),
      );
      const [sender, ...others] = people;
      return line(
        sender === undefined ? null : sender === ME ? ME : selfieName(sender),
        others.length > 0 ? `with="${others.join(", ")}"` : null,
        text,
      );
    }
    case "video":
      // Conversation reads the whole argument as one name, as is: quotes would stay part of it. Roleplay reads a
      // description.
      return context.mode === "conversation" ? line(name) : line(text);
    case "roll":
      return line(values.dice.trim() || DEFAULT_DICE);
    case "remind": {
      const hours = values.hours ?? 0;
      const minutes = values.minutes ?? 0;
      return line(`${hours > 0 ? `${hours}h` : ""}${minutes > 0 ? `${minutes}m` : ""}`, text);
    }
    case "status":
      return line(values.status, name ? quoteSlashArgument(name) : null);
    case "illustrate": {
      const range = messageRange(values);
      const cast = shownFields.includes("who")
        ? currentCast(spec, values, context).map((id) =>
            id === ME
              ? context.persona!.name.trim()
              : context.characters.find((character) => character.id === id)!.name.trim(),
          )
        : [];
      return line(
        range ? `range=${range.start === range.end ? range.start : `${range.start}-${range.end}`}` : null,
        cast.length > 0 ? `characters="${cast.join(", ")}"` : null,
        text,
      );
    }
    case "impersonate_draft":
    case "impersonate_post":
    case "scene":
    case "html":
      return line(text);
    case "impersonate_prompt":
      // Quoted whole, so a prompt that starts or ends with a quote mark comes back as it was written.
      return line(`"${text}"`);
    case "as":
      // The command takes one pair of quote marks off a message, so one that starts with a quote mark is wrapped (and
      // escaped) to come back as written: "Hello there." stays in quotes.
      return line(name ? quotedName(name) : null, /^["'\u201c\u2018]/u.test(text) ? quotedName(text) : text);
    case "dm":
      // Everyone: `group` takes the text as it is, so a text that starts with a name isn't read as texting them.
      if (shownFields.includes("who") && whoHasAnyoneRow(spec, context) && !who) return line("group", text);
      // Read as /as reads it: a quoted name, then the text, which keeps a quote mark it starts with.
      return line(
        values.dmPrivate && shownFields.includes("where") ? "private" : null,
        name ? quotedName(name) : null,
        /^["'\u201c\u2018]/u.test(text) ? quotedName(text) : text,
      );
    case "hide":
    case "unhide": {
      const range = messageRange(values);
      const span = range ? (range.start === range.end ? String(range.start) : `${range.start}-${range.end}`) : null;
      return line(span, name ? quotedName(name) : null);
    }
    case "goto":
      return line(values.number === null ? null : String(values.number));
    case "guided":
      if (name) return line("respond as", guidedTarget(name, text));
      // A direction that starts like "as …" or "for …" would be read as who responds: quoted, it stays a direction.
      return line(/^(?:(?:respond|reply|answer)\s+)?(?:for|as|from)\s/iu.test(text) ? `"${text}"` : text);
  }
}

/**
 * Whether a reply in a Merged chat says nothing of who wrote it. The chat shows it under its character's name, but a
 * Merged Conversation reply is saved the same way, so the command names nobody. An empty roster marks a character's own.
 */
function mayBeShared(extra: unknown): boolean {
  return (
    messageSpeakerOverride(extra) !== "character" &&
    !Array.isArray(parseMessageExtraRecord(extra).mergedRosterCharacterIds)
  );
}

/**
 * The line that gives a reply's stored direction again: the one the Guide form builds. In a group it steers the
 * character whose reply it is. It names no one for a reply the characters share (a Merged one is saved under the chat's
 * first character) or for a character the command would not find now.
 */
export function storedGuidanceCommandLine(
  direction: string,
  reply: { role: string; characterId?: string | null; extra?: unknown } | null | undefined,
  characters: readonly FormCharacter[],
  chatMetadata: Record<string, unknown>,
): string {
  const { groupChatMode, inactiveCharacterIds: inactive } = chatMetadata;
  const mode = normalizeGroupChatMode(groupChatMode);
  const ofOneCharacter =
    reply &&
    characters.length > 1 &&
    !showsAsNarrator(reply, mode, characters.length) &&
    !(mode === "merged" && mayBeShared(reply.extra));
  const spec = FORMS.roleplay.guided!;
  const context: ComposerFormContext = {
    mode: "roleplay",
    // The composer's commands know the active characters only.
    characters: characters.filter(({ id }) => !(Array.isArray(inactive) && inactive.includes(id))),
    persona: null,
  };
  const who = ofOneCharacter ? messageSpeakerId(reply) : null;
  return buildComposerCommandLine(spec, { ...initialComposerFormValues(spec, context), who, text: direction }, context);
}

/** A name in quote marks, as `/as`, `/hide` and `/unhide` read one: `"` and `\\` inside are escaped. */
function quotedName(name: string): string {
  return `"${name.replace(/["\\]/gu, (char) => `\\${char}`)}"`;
}

/** `/selfie` closes a quoted name at the first `"` (or `”`), with no escapes; a name with both is unreachable. */
function selfieName(name: string): string {
  return name.includes('"') ? `“${name}”` : `"${name}"`;
}

/**
 * Who `/guided respond as` steers, and the direction after it. It takes a quoted name only without quote marks
 * inside. A bare one is matched by its words, the longest name first, so a colon ends it: "D'Arcy: Smith waves" stays
 * D'Arcy's, even next to a D'Arcy Smith. The reader drops that colon from the direction, and one more mark like it, so
 * a direction that starts with its own (a list's dash) gets another in front.
 */
function guidedTarget(name: string, text: string): string {
  const direction = /^[:;,-]/u.test(text) ? `: ${text}` : text;
  if (!/["']/u.test(name)) return [`"${name}"`, direction].filter(Boolean).join(" ");
  return direction ? `${name}: ${direction}` : name;
}
