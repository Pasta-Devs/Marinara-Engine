// A card request a service turns down (#10605). The services that hold the card routes' logic return one instead of
// writing to the reply, and the route answers it with the status and body it sent itself before.

/** The status a card route answers a refused request with, and the body: `{ error }` and any details. */
export class CardRefusal {
  constructor(
    readonly status: number,
    readonly body: { error: string } & Record<string, unknown>,
  ) {}
}

/** A refusal answered with `status` and `{ error, ...details }`. */
export function refuse(status: number, error: string, details?: Record<string, unknown>): CardRefusal {
  return new CardRefusal(status, { error, ...details });
}
