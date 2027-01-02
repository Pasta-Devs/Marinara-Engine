// An error's message with its reason. Node's fetch says only "fetch failed" when a request gets no answer, or
// "terminated" when the answer breaks off, and keeps the reason in `cause`; the phone build's fetch does the same with
// the app's native error (platform-web/host-http.ts).
import { scrubSecretText } from "../lib/log-redaction.js";

const FETCH_FAILURES = new Set(["fetch failed", "terminated"]);
/** The longest reason shown: a certificate for other names can list hundreds of them. */
const MAX_REASON_LENGTH = 300;
/**
 * A request header's value that fetch refuses to send. Node's fetch quotes the value whole, and so does Safari, which
 * runs the core on an iPhone; Chromium and Node's http name no value.
 */
const REFUSED_HEADER_VALUE =
  /Headers\.\w+: ".*" is an invalid header value|Header '[^']*' has invalid value: |'Headers': Invalid value|Invalid character in header content/su;
const REFUSED_HEADER_TEXT =
  "A request header holds a character it cannot carry, often a line break pasted with an API key or a custom header. Paste the key or the header again.";
/** The two messages in which Android's HTTP library (OkHttp) quotes what the server sent. */
const QUOTED_ANSWER = /(Unexpected status line|expected chunk size and optional extensions)\b.*/u;

/** Whether a request was never sent because the value of one of its headers was refused. */
export function isRefusedHeaderValue(err: unknown): boolean {
  return err instanceof Error && REFUSED_HEADER_VALUE.test(err.message);
}

/** An error's own message, without the header value it may quote: that value is often the API key. */
const messageOf = (err: Error) => (isRefusedHeaderValue(err) ? REFUSED_HEADER_TEXT : err.message);

/**
 * Why a fetch failed, for the person to read, or null when the message already says all there is. Only the causes of
 * fetch's own failures are read: they name an address, a header without its value, or what the system, TLS or the HTTP
 * parser said. Another error's cause may hold more, as a JSON error quotes the reply it could not read. So may a
 * TypeError: Safari quotes the reply header or redirect address it refused.
 */
export function fetchFailureReason(err: unknown): string | null {
  if (!(err instanceof Error) || !FETCH_FAILURES.has(err.message)) return null;
  let cause = err.cause;
  // safeFetch wraps a body that broke off in an error with the same message.
  while (cause instanceof Error && cause.message === err.message) cause = cause.cause;
  // `localhost` has two addresses, and Node lists the failure of each under an empty message.
  if (cause instanceof AggregateError && !cause.message) cause = cause.errors[0];
  if (!(cause instanceof Error) || cause instanceof TypeError) return null;
  const reason = scrubSecretText(cause.message.replace(/\s+/gu, " ").replace(QUOTED_ANSWER, "$1").trim());
  return (reason.length > MAX_REASON_LENGTH ? `${reason.slice(0, MAX_REASON_LENGTH)}…` : reason) || null;
}

/** An error's message with its reason, for a test or a list that the person asked for. */
export function errorMessageWithReason(err: unknown, fallback = "Unknown error"): string {
  if (!(err instanceof Error)) return scrubSecretText(fallback);
  const reason = fetchFailureReason(err);
  return scrubSecretText(reason ? `${messageOf(err)}: ${reason}` : messageOf(err));
}

/**
 * The same for a chat reply: an error's message plus its cause's, whatever they are.
 * Given the request's `timeoutMs`, a provider that sent nothing back in time (undici's headers timeout, "fetch failed:
 * Headers Timeout Error") is told apart and named with the setting that raises it.
 */
export function errorMessageWithCause(err: unknown, timeoutMs?: number): string {
  if (!(err instanceof Error)) return "";
  const headersTimedOut = [err, err.cause].some(
    (error) => (error as { code?: unknown } | null | undefined)?.code === "UND_ERR_HEADERS_TIMEOUT",
  );
  if (timeoutMs && headersTimedOut) {
    return `The provider didn't start replying within ${timeoutMs / 1000} seconds. If your model needs longer, raise the Text generation timeout in Settings > Advanced > Request timeouts.`;
  }
  // Under fetch's own failure the refused header is one of the reply's, which Safari quotes too: that cause is left out.
  const cause =
    err.cause instanceof Error && !(FETCH_FAILURES.has(err.message) && isRefusedHeaderValue(err.cause))
      ? `: ${messageOf(err.cause)}`
      : "";
  return scrubSecretText(`${messageOf(err)}${cause}`);
}
