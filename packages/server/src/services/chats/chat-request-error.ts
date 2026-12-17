/**
 * A refusal a chat service throws for its route to answer: `statusCode` with `body` sent as it is, so the route keeps
 * the status, `{ error }` text and any extra fields it has always sent.
 */
export class ChatRequestError extends Error {
  readonly statusCode: number;
  readonly body: Record<string, unknown>;
  constructor(statusCode: number, body: Record<string, unknown>) {
    super(typeof body.error === "string" ? body.error : `Chat request failed (${statusCode})`);
    this.name = "ChatRequestError";
    this.statusCode = statusCode;
    this.body = body;
  }
}
