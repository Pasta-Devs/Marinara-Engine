import { translate } from "../localization/i18n";

type ReplyEndKind = "stop" | "length" | "stopString" | "tools" | "filter" | "abort" | "error";

const REPLY_END_KINDS: Record<string, ReplyEndKind> = {
  stop: "stop",
  end_turn: "stop",
  eos: "stop",
  completed: "stop",
  length: "length",
  max_tokens: "length",
  max_output_tokens: "length",
  model_context_window_exceeded: "length",
  stop_sequence: "stopString",
  tool_calls: "tools",
  tool_use: "tools",
  function_call: "tools",
  content_filter: "filter",
  safety: "filter",
  recitation: "filter",
  prohibited_content: "filter",
  blocklist: "filter",
  spii: "filter",
  refusal: "filter",
  abort: "abort",
  error: "error",
};

/**
 * Why a reply ended, in words, from the provider's finish reason ("length", Anthropic's "max_tokens", Gemini's
 * "MAX_TOKENS"...): the first thing to check when a reply looks cut short. An unknown reason is shown as sent.
 */
export function describeReplyEnd(finishReason: string | null | undefined): string | null {
  const raw = finishReason?.trim();
  if (!raw) return null;
  const kind = REPLY_END_KINDS[raw.toLowerCase()];
  return kind ? translate(`chat.replyEnd.${kind}`) : translate("chat.replyEnd.other", { reason: raw });
}

/** "120 tokens out · Cut off at the output limit", or whichever half is known. */
export function describeReplyOutput(info: {
  tokensCompletion?: number | null;
  finishReason?: string | null;
}): string | null {
  const parts = [
    typeof info.tokensCompletion === "number"
      ? translate("chat.replyEnd.outputTokens", {
          count: info.tokensCompletion,
          tokens: info.tokensCompletion.toLocaleString(),
        })
      : null,
    describeReplyEnd(info.finishReason),
  ].filter((part): part is string => !!part);
  return parts.length ? parts.join(" · ") : null;
}
