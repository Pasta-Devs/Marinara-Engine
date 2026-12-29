import { translate } from "../localization/i18n";
const PARAMETER_LABELS: Record<string, string> = {
  temperature: "Temperature",
  temp: "Temperature",
  max_tokens: "Max Output Tokens",
  max_completion_tokens: "Max Output Tokens",
  max_output_tokens: "Max Output Tokens",
  maxTokens: "Max Output Tokens",
  top_p: "Top P",
  topP: "Top P",
  top_k: "Top K",
  topK: "Top K",
  frequency_penalty: "Frequency",
  frequencyPenalty: "Frequency",
  presence_penalty: "Presence",
  presencePenalty: "Presence",
  reasoning_effort: "Reasoning Effort",
  reasoningEffort: "Reasoning Effort",
  verbosity: "Verbosity",
};

const CONCURRENCY_LIMIT_PATTERN =
  /\b(concurrenc(?:y|ies)|concurrent(?:ly)?|parallel (?:requests?|generations?)(?: limit)?|simultaneous (?:requests?|generations?)(?: limit)?)\b/i;

export function isConcurrencyLimitError(message: string): boolean {
  return CONCURRENCY_LIMIT_PATTERN.test(message);
}

function normalizeParameterName(raw: string) {
  return raw
    .trim()
    .replace(/^[`'"\s[{(]+|[`'"\s\]}).,:;]+$/g, "")
    .replace(/^parameters?\./i, "");
}

function labelParameter(raw: string) {
  const normalized = normalizeParameterName(raw);
  return PARAMETER_LABELS[normalized] ?? PARAMETER_LABELS[normalized.replace(/-/g, "_")] ?? normalized;
}

function extractParameter(message: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (!match?.[1]) continue;
    const firstParam = match[1].split(/[,;]/)[0]?.trim();
    if (firstParam) return labelParameter(firstParam);
  }
  return null;
}

export function isPrivilegedAccessError(message: string): boolean {
  return /\b(?:ADMIN_SECRET|X-Admin-Secret|Basic Auth|privileged APIs?|privileged API|authenticated access)\b/i.test(
    message,
  );
}

export function formatGenerationParameterError(message: string): string {
  if (isPrivilegedAccessError(message)) return message;

  if (isConcurrencyLimitError(message)) {
    return translate("generation.parameterError.concurrency", { message });
  }

  // Gemini refusing a tool call sent back without its thought signature is not a parameter anybody
  // can switch on: its "is required" read as one sent players hunting for a setting that is not there.
  if (/\bthought[_ ]?signature\b/i.test(message) && /\bmissing\b|\bis required\b|\bwithout\b/i.test(message)) {
    return translate("generation.parameterError.thoughtSignature", { message });
  }

  const unsupported = extractParameter(message, [
    /\bunsupported parameters?\b[:\s]+([A-Za-z0-9_.-]+)/i,
    /\bunknown parameters?\b[:\s]+([A-Za-z0-9_.-]+)/i,
    /\bunrecognized (?:request )?(?:argument|parameter)s?(?: supplied)?[:\s]+([A-Za-z0-9_.-]+)/i,
    /\b(?:does not|doesn't) (?:accept|support)\b.{0,40}\b(?:argument|parameter|field)\b[:\s]+([A-Za-z0-9_.-]+)/i,
  ]);
  if (unsupported) {
    return translate("generation.parameterError.unsupported", { name: unsupported });
  }
  if (
    /\bunsupported parameters?\b|\bunknown parameters?\b|\bunrecognized (?:request )?(?:argument|parameter)/i.test(
      message,
    )
  ) {
    return translate("generation.parameterError.unsupportedUnknown");
  }

  const missing = extractParameter(message, [
    /\bmissing (?:required )?parameters?\b[:\s]+([A-Za-z0-9_.-]+)/i,
    /\brequired parameters?\b[:\s]+([A-Za-z0-9_.-]+)/i,
    /\b([A-Za-z_][A-Za-z0-9_.-]*)\b.{0,40}\bis required/i,
  ]);
  if (missing) {
    if (missing.toLowerCase() === "model") {
      return translate("generation.parameterError.missingModel");
    }
    return translate("generation.parameterError.required", { name: missing });
  }
  if (/\bmissing (?:required )?parameters?\b|\brequired parameters?\b/i.test(message)) {
    return translate("generation.parameterError.requiredUnknown");
  }

  return message;
}
