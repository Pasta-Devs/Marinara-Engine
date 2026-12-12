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
  if (!continuationStartsNewParagraph(existing)) {
    // Mid-sentence: the model starts with a space when its first word is a new one.
    return `${existing}${continuation.replace(/^\s*(?:\r?\n)+/, "")}`;
  }
  return `${existing.trimEnd()}\n\n${continuation.trimStart()}`;
}
