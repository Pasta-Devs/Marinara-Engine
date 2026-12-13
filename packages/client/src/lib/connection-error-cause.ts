/**
 * A failed call to a model's server, sorted into the causes people can act on, each with one plain sentence (QC panel 8
 * V-69). The same server failure read four different ways across Connections, the Add window and the chat toast, and
 * raw server text ("fetch failed", "API returned 404: …") reached the page. The raw text still goes under Details.
 *
 * Pure: it reads the raw text only, so it works on a server's English message, a status, or a Node error code.
 */
export type ConnectionErrorCause = "refused" | "unreachable" | "auth" | "notFound" | "toolCalls" | "timeout";

/** The key of each cause's sentence in en.json. */
export const CONNECTION_ERROR_CAUSE_KEY: Record<ConnectionErrorCause, string> = {
  refused: "connections.errorCause.refused",
  unreachable: "connections.errorCause.unreachable",
  auth: "connections.errorCause.auth",
  notFound: "connections.errorCause.notFound",
  toolCalls: "connections.errorCause.toolCalls",
  timeout: "connections.errorCause.timeout",
};

/** The cause of a failure, or null when the text says nothing this list knows (its own words are shown then). */
export function connectionErrorCause(raw: string | null | undefined): ConnectionErrorCause | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  // An endpoint that turns down tools: checked first, since its reply is often a 400 or 404 that names them.
  if (
    /tool[_ ]?choice|\btools?\b[^.]{0,40}\bnot (?:be )?supported|does(?:n't| not) support (?:tools|tool calls|function calling)|function calling is not (?:enabled|supported)|tool use is not supported|no endpoints found that support tool/i.test(
      text,
    )
  )
    return "toolCalls";
  if (/\bECONNREFUSED\b|ECONNRESET|refused the connection|connection refused/i.test(text)) return "refused";
  if (
    /\b(?:ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT)\b|timed out|did not answer in time|no answer within/i.test(
      text,
    )
  )
    return "timeout";
  if (
    /\b(?:ENOTFOUND|EAI_AGAIN|EAI_NONAME|EHOSTUNREACH|ENETUNREACH)\b|^fetch failed\b|could not reach|couldn't reach|did not answer|no answer at this address|address was not found|failed to fetch/i.test(
      text,
    )
  )
    return "unreachable";
  if (/\b401\b|unauthori[sz]ed|invalid (?:api )?key|incorrect api key|authentication (?:failed|error)/i.test(text))
    return "auth";
  if (/\b404\b|not[ _]found/i.test(text)) return "notFound";
  return null;
}
