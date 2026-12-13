/**
 * A request URL on an OpenAI-compatible voice server (#10193). Its address may be the API root (`…/v1`) or the whole
 * `/audio/speech` endpoint: that ending comes off, `path` goes on, and the query string stays. So `/audio/speech`
 * gives a whole endpoint back as typed, and the voice and model lists ask the same server.
 *
 * Kept out of routes/tts.routes.ts so the connection tests and the provider requests can build the URL without
 * loading the Fastify route layer (#10605).
 */
export function openAiVoiceUrl(address: string, path: string): string {
  const queryAt = address.search(/[?#]/u);
  const root = queryAt < 0 ? address : address.slice(0, queryAt);
  const query = queryAt < 0 ? "" : address.slice(queryAt);
  // A loop, not /\/+$/: that regex backtracks quadratically on a long run of slashes (CodeQL js/polynomial-redos).
  let end = root.length;
  while (end > 0 && root.charCodeAt(end - 1) === 47) end--;
  return `${root.slice(0, end).replace(/\/audio\/speech$/iu, "")}${path}${query}`;
}
