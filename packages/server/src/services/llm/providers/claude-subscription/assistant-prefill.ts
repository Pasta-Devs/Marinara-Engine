// The prompt that stands in for a trailing assistant prefill. No Node here: sdk-format.ts and jsonl-entries.ts use it.

/**
 * Build the closest in-SDK approximation of Anthropic Messages API native
 * assistant prefill. The Claude Agent SDK `prompt` is user-only, and Marinara
 * already streams/saves the prefill before provider output, so the synthetic
 * turn tells Claude to continue after the prefilled text rather than repeat it.
 *
 * TODO(passthrough): If/when loopback-passthrough is added, rewrite the
 * outbound API body to keep the trailing assistant in its proper position and
 * elide this synthetic continuation — that unlocks native prefill semantics
 * (model extends the prefill turn directly).
 */
export function buildAssistantPrefillContinuationPrompt(prefill: string): string {
  const normalized = prefill.trimEnd();
  if (!normalized.trim()) {
    return "Continue the assistant's reply.";
  }
  const safePrefill = normalized.replaceAll("</assistant_prefill>", "&lt;/assistant_prefill&gt;");
  return [
    "Continue the assistant's reply as if it already began with the prefill below.",
    "The prefill is already part of the assistant message, so do not repeat it.",
    "Start with the very next text that should follow it, preserving the same voice, format, and momentum.",
    "",
    "<assistant_prefill>",
    safePrefill,
    "</assistant_prefill>",
  ].join("\n");
}
