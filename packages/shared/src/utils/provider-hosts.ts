/**
 * Whether a base URL points at a provider's own host, read from the hostname so a path or a lookalike host such as
 * `https://nano-gpt.com.example/` cannot select that provider's lists or endpoints. A URL that does not parse never
 * reaches the provider either, so it does not match.
 */
export function isAtHost(baseUrl: string, host: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase().replace(/\.$/, "");
    return hostname === host || hostname.endsWith(`.${host}`);
  } catch {
    return false;
  }
}

export const isNanoGptBaseUrl = (baseUrl: string) => isAtHost(baseUrl, "nano-gpt.com");
export const isOpenRouterBaseUrl = (baseUrl: string) => isAtHost(baseUrl, "openrouter.ai");
export const isMistralBaseUrl = (baseUrl: string) => isAtHost(baseUrl, "api.mistral.ai");
export const isOpenAiBaseUrl = (baseUrl: string) => isAtHost(baseUrl, "api.openai.com");

/** Services that speak through the "openai" voice source and list each speech model with voices of its own. */
export const listsVoicesPerModel = (baseUrl: string) => isNanoGptBaseUrl(baseUrl) || isOpenRouterBaseUrl(baseUrl);
