// Game: what a long Game request answers with besides its result (#10605): a refusal with its own status and body, or a
// JSON repair the client can apply by hand. The route sends them.

type JsonRepairKind = "game_setup" | "session_conclusion" | "campaign_progression" | "lorebook_keeper";

export type JsonRepairPayload = {
  kind: JsonRepairKind;
  title: string;
  rawJson: string;
  applyEndpoint: string;
  applyBody: Record<string, unknown>;
};

export function jsonRepairErrorBody(error: string, repair: JsonRepairPayload, validationError?: string) {
  return {
    error,
    ...(validationError ? { validationError } : {}),
    rawResponse: repair.rawJson,
    jsonRepair: repair,
  };
}

export function buildJsonRepairPayload(args: {
  kind: JsonRepairKind;
  title: string;
  rawJson: string;
  applyEndpoint: string;
  applyBody: Record<string, unknown>;
}): JsonRepairPayload {
  return {
    kind: args.kind,
    title: args.title,
    rawJson: args.rawJson,
    applyEndpoint: args.applyEndpoint,
    applyBody: args.applyBody,
  };
}

export type JsonRepairRouteResult = {
  type: "json_repair";
  error: string;
  repair: JsonRepairPayload;
  validationError?: string;
};

export function isJsonRepairRouteResult(value: unknown): value is JsonRepairRouteResult {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { type?: unknown }).type === "json_repair" &&
    typeof (value as { error?: unknown }).error === "string" &&
    typeof (value as { repair?: unknown }).repair === "object" &&
    (value as { repair?: unknown }).repair !== null
  );
}

/** A refusal a long Game route answers with its own status and body (#10939), such as the world wizard's `issues`
 *  list: plain JSON, or the event stream's error event. */
export class GameRouteRefusal {
  constructor(
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {}
}
