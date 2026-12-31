// Cohere's native addresses, sent to its OpenAI-compatible one. In a file of its own so the connection storage can ask
// where a request goes without loading the providers.
export function normalizeCohereOpenAIBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  const lower = trimmed.toLowerCase();

  if (lower.includes("/compatibility/v1")) return trimmed;
  if (
    lower === "https://api.cohere.com" ||
    lower === "https://api.cohere.ai" ||
    lower === "https://api.cohere.com/v1" ||
    lower === "https://api.cohere.ai/v1" ||
    lower === "https://api.cohere.com/v2" ||
    lower === "https://api.cohere.ai/v2"
  ) {
    return "https://api.cohere.ai/compatibility/v1";
  }

  return trimmed;
}
