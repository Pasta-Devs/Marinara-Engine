/**
 * Whether a continuation of this text starts a new paragraph. Text that was cut off mid-sentence (a reply stopped
 * part way) goes on in the same sentence instead, whatever the separator preference says.
 */
export function continuationStartsNewParagraph(existingContent: unknown): boolean {
  const existing = typeof existingContent === "string" ? existingContent : "";
  const text = existing.trimEnd();
  if (!text) return true;
  // It already ended a line.
  if (/\n[ \t]*$/.test(existing)) return true;
  // Sentence ends, closing quotes and brackets, and the closing marks of actions and code.
  return /[.!?…。！？」』"”’'*_)\]}~`>:—]$/u.test(text);
}

/** Join a continuation exactly as it will be stored, including the user's separator preference. */
export function appendContinuationMessageContent(
  existingContent: unknown,
  continuation: string,
  addNewline = true,
): string {
  const existing = typeof existingContent === "string" ? existingContent : "";
  if (!existing) return continuation;
  if (!continuation) return existing;
  if (!addNewline) return `${existing}${continuation.replace(/^(?:\r?\n)+/, "")}`;
  if (!continuationStartsNewParagraph(existing)) return joinMidSentence(existing, continuation);
  return `${existing.trimEnd()}\n\n${continuation.trimStart()}`;
}

// Scripts written without spaces between words: a continuation is joined to them as it comes.
const UNSPACED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]$/u;
const WORD_END = /[\p{L}\p{N}\p{M}'’-]+$/u;
const WORD_START = /^[\p{L}\p{N}\p{M}'’-]+/u;

/**
 * Join a continuation to a reply that stopped mid-sentence. The model is asked to begin by repeating the message's
 * last word (completed when it was cut off part way), so a repeated or completed word replaces the stored one. A
 * model that starts with the next word instead, without the space it was asked for, still gets one: "anyone" and
 * "or" become "anyone or", never "anyoneor".
 */
function joinMidSentence(existing: string, rawContinuation: string): string {
  const continuation = rawContinuation.replace(/^\s*(?:\r?\n)+/, "");
  if (!continuation) return existing;
  if (/^\s/.test(continuation)) return `${existing}${continuation}`;
  if (UNSPACED_SCRIPT.test(existing)) return `${existing}${continuation}`;
  const lastWord = WORD_END.exec(existing)?.[0] ?? "";
  const firstWord = WORD_START.exec(continuation)?.[0] ?? "";
  if (!firstWord) return `${existing}${continuation}`;
  if (lastWord) {
    const last = lastWord.toLocaleLowerCase();
    const first = firstWord.toLocaleLowerCase();
    const wordIsComplete = firstWord.length < continuation.length;
    // The repeated (or completed) last word replaces the stored one.
    if (first.startsWith(last) && (wordIsComplete || first.length > last.length))
      return `${existing.slice(0, existing.length - lastWord.length)}${continuation}`;
    // Still streaming the repeated word: show the stored text until it is complete.
    if (!wordIsComplete && last.startsWith(first)) return existing;
  }
  return `${existing} ${continuation}`;
}
