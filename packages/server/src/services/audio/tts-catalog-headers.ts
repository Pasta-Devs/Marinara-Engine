// Auth headers for a TTS source's model list and speech requests.
// They live here rather than in routes/tts.routes.ts so the connection tests can ask a source's catalog without
// loading the Fastify route layer (#10605).

export function elevenLabsHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["xi-api-key"] = apiKey;
  return headers;
}

export function openAiHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  return headers;
}

export function nanoGptHeaders(apiKey: string): Record<string, string> {
  const headers = openAiHeaders(apiKey);
  if (apiKey) headers["x-api-key"] = apiKey;
  return headers;
}

export function optionalBearerHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  return headers;
}

/** Auth headers for a source's model list: the same key headers /tts/speak sends. */
export function ttsCatalogHeaders(source: string, apiKey: string): Record<string, string> {
  if (source === "elevenlabs") return elevenLabsHeaders(apiKey);
  return source === "nanogpt" ? nanoGptHeaders(apiKey) : openAiHeaders(apiKey);
}
