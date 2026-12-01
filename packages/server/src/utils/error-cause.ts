// ──────────────────────────────────────────────
// An error's message with its cause, for a failed request the user reads about. Node's fetch says only "fetch failed"
// and keeps the reason in `cause`; a refused "localhost" (tried as ::1 and 127.0.0.1) is an AggregateError there with
// an empty message, so "fetch failed: " arrived with nothing after the colon (QC panel 2, p4-03).
// ──────────────────────────────────────────────

type ErrnoLike = { message?: unknown; code?: unknown; address?: unknown; port?: unknown; errors?: unknown };

function asRecord(value: unknown): ErrnoLike | null {
  return value && typeof value === "object" ? (value as ErrnoLike) : null;
}

/** One cause in words: its message, or "<CODE> <address>:<port>" built from a socket error's fields. */
function describeCause(cause: unknown, depth = 0): string {
  const record = asRecord(cause);
  if (!record || depth > 3) return "";
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (message) return message;
  // An AggregateError keeps the real reasons in `errors`; the first one that says something speaks for it.
  if (Array.isArray(record.errors)) {
    for (const inner of record.errors) {
      const text = describeCause(inner, depth + 1);
      if (text) return text;
    }
  }
  const code = typeof record.code === "string" ? record.code : "";
  if (!code) return "";
  const address = typeof record.address === "string" ? record.address : "";
  const port = typeof record.port === "number" || typeof record.port === "string" ? String(record.port) : "";
  return [code, address && (port ? `${address}:${port}` : address)].filter(Boolean).join(" ");
}

/** "fetch failed: connect ECONNREFUSED 127.0.0.1:11434" instead of "fetch failed: ". */
export function errorMessageWithCause(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const cause = describeCause((err as { cause?: unknown }).cause);
  const message = err.message || fallback;
  return cause && !message.includes(cause) ? `${message}: ${cause}` : message;
}
