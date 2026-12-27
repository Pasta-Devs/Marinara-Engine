import type { CharacterCommand, SelfieCommand } from "../conversation/character-commands.js";

const SELFIE_WORD_RE = /\b(?:selfie|photo|pic|picture|image|foto|bild)\b/i;
const USER_SELFIE_REQUEST_RE =
  /\b(?:send|show|share|take|snap|give|attach|post|can\s+i\s+see|could\s+i\s+see|let\s+me\s+see|want|wanna)\b[\s\S]{0,120}\b(?:selfie|photo|pic|picture)\b|\b(?:selfie|photo|pic|picture)\b[\s\S]{0,80}\b(?:please|pls|send|show|share|take|snap)\b/i;
const ASSISTANT_SELFIE_CLAIM_RE =
  /\b(?:send|sent|sending|share|shares|shared|attach|attaches|attached|post|posts|posted|take|takes|took|snap|snaps|snapped)\b[\s\S]{0,120}\b(?:selfie|photo|pic|picture)\b|\[\s*[^\]]{0,80}\b(?:send|sends|sent|share|shares|take|takes|snap|snaps)\b[^\]]{0,120}\b(?:selfie|photo|pic|picture)\b[^\]]*\]/i;
/** "Here's a selfie": the photo is in this message, whatever else the sentence says, unless the words after it up to
 * the next punctuation send it later ("Here's a selfie I might send you tomorrow"). */
const HERE_IS_PHOTO_RE = /\bhere(?:['’]?s|\s+is)\s+(?:[\w'’-]+\s+){0,3}?(?:selfie|photo|pic|picture)\b([^,.;:!?…]*)/i;
const SENT_LATER_RE =
  /^(?=.*\b(?:send|sends|sending|share|shares|sharing|post|posts|posting)\b)(?=.*\b(?:later|tomorrow|tonight|soon|maybe|might|could|would|will|i['’]ll|gonna|going\s+to)\b)/i;
// A photo promised for later, offered on a condition, hedged or refused.
// ponytail: word lists, not grammar, so a hedge anywhere in the sentence holds its photo back ("sending a pic, would
// love your opinion"). The prompt asks for an explicit [selfie] and this only recovers a missing one; read the
// verb's tense instead if such misses get reported.
const HELD_BACK_PHOTO_RE =
  /\b(?:later|tomorrow|tonight|soon|maybe|might|could|would|if|unless)\b|\b(?:can['’]?t|cannot|won['’]?t|don['’]?t|not|never|no)\s+(?:(?:be|really|gonna|going\s+to)\s+)?(?:send|sending|share|sharing|post|posting|take|taking|snap|snapping|selfie|photo|pic|picture)\b/i;
const FUTURE_RE = /\b(?:i['’]ll|will|gonna|going\s+to)\b/i;
const NOW_RE = /\b(?:now|rn)\b/i;

// German counterparts. A claim needs the character as the one sending, so "du schickst mir ein Foto" and the question
// "schickst du mir ein Foto?" never count. "mir" between verb and photo is the figure of speech "mir ein Bild machen".
const GERMAN_CLAIM_RE =
  /\b(?:ich\s+(?:schicke?|sende|mache?|zeige?)|(?:schicke?|sende|mache?|zeige?)\s+ich)\b(?:(?!\bmir\b)[^.!?\n]){0,60}?\b(?:selfie|foto|photo|bild)\b|\bich\s+habe?\s+dir\b[^.!?\n]{0,60}?\b(?:selfie|foto|photo|bild)\b[^.!?\n]{0,60}?\b(?:geschickt|gesendet)\b|\bhier\s+(?:ist|hast\s+du|kommt)\s+(?:[^\s.!?]+\s+){0,3}?(?:selfie|foto|photo|bild)\b|\[[^\]]{0,80}\b(?:schickt|sendet|zeigt|macht)\b[^\]]{0,120}\b(?:selfie|foto|photo|bild)\b[^\]]*\]/i;
// "guten Morgen" and "heute Morgen" are not "tomorrow".
const GERMAN_HELD_BACK_RE =
  /\b(?:später|(?<!\b(?:guten|heute|den|am)\s)morgen|nachher|heute\s+abend|bald|irgendwann|gestern|vielleicht|eventuell|falls|wenn|könnte|würde|soll\s+ich|willst\s+du|ich\s+werde|werde\s+ich|kein(?:e|en)?|nicht|nie)\b/i;
const GERMAN_USER_REQUEST_RE =
  /\b(?:schick(?:st|e)?|send(?:e|est)?|zeig(?:st|e)?|mach(?:st|e)?)\b[^.!?\n]{0,60}?\b(?:mir|mal)\b[^.!?\n]{0,60}?\b(?:selfie|foto|photo|bild)\b|\b(?:selfie|foto|bild)\b[^.!?\n]{0,40}?\b(?:bitte|schicken|zeigen|sehen)\b/i;

/** Each bracketed action, then each sentence around them, that mentions a photo. */
function photoMentions(response: string): string[] {
  const actions = response.match(/\[[^\]]*\]/g) ?? [];
  const sentences = response.replace(/\[[^\]]*\]/g, "\n").split(/(?<=[.!?…]["'”’]*)\s+|\n/);
  return [...actions, ...sentences]
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => SELFIE_WORD_RE.test(part));
}

function sendsPhotoNow(part: string, userAskedForSelfie: boolean): boolean {
  const hereIs = HERE_IS_PHOTO_RE.exec(part);
  if (hereIs && !SENT_LATER_RE.test(hereIs[1] ?? "")) return true;
  if (HELD_BACK_PHOTO_RE.test(part) || GERMAN_HELD_BACK_RE.test(part)) return false;
  if (FUTURE_RE.test(part) && !NOW_RE.test(part)) return false;
  return userAskedForSelfie || ASSISTANT_SELFIE_CLAIM_RE.test(part) || GERMAN_CLAIM_RE.test(part);
}

/** The rest of the sentence or action after the photo word, when anything is left. */
function inferSelfieContext(part: string): string | undefined {
  const context = part
    .replace(/^\[|\]$/g, "")
    .replace(/^.*?\b(?:selfie|photo|pic|picture|foto|bild)\b[:\s-]*/i, "")
    .trim()
    .slice(0, 240);
  return /[\p{L}\p{N}]/u.test(context) ? context : undefined;
}

export function recoverImplicitSelfieCommand(args: {
  response: string;
  latestUserMessage?: string | null;
  imageGenerationEnabled: boolean;
  existingCommands: CharacterCommand[];
}): SelfieCommand | null {
  if (!args.imageGenerationEnabled) return null;
  if (args.existingCommands.some((command) => command.type === "selfie")) return null;
  const asked = args.latestUserMessage ?? "";
  const userAskedForSelfie = USER_SELFIE_REQUEST_RE.test(asked) || GERMAN_USER_REQUEST_RE.test(asked);
  const sent = photoMentions(args.response).find((part) => sendsPhotoNow(part, userAskedForSelfie));
  return sent === undefined ? null : { type: "selfie", context: inferSelfieContext(sent) };
}
