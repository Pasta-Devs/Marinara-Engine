// QC panel 8 V-69: one plain sentence per cause of a failed call to a model's server; raw text goes under Details.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CONNECTION_ERROR_CAUSE_KEY,
  connectionErrorCause,
} from "../../../packages/client/src/lib/connection-error-cause.js";

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;

const cases: Array<[string, ReturnType<typeof connectionErrorCause>]> = [
  ["The server refused the connection (ECONNREFUSED 127.0.0.1:6553). It may be off.", "refused"],
  [
    "fetch failed. The connection is made from the Marinara server; check that the server is reachable there.",
    "unreachable",
  ],
  ["getaddrinfo ENOTFOUND api.example.invalid", "unreachable"],
  ["No answer at this address. Is the server running?", "unreachable"],
  ["API returned 401: Unauthorized", "auth"],
  ["Incorrect API key provided", "auth"],
  ["API returned 404: mock: not found /key", "notFound"],
  ['OpenAI API error 400: "tool_choice" is not supported for this model', "toolCalls"],
  ["No endpoints found that support tool use", "toolCalls"],
  ["This model does not support tools", "toolCalls"],
  ["No answer within 120 seconds. The model or its server may be busy or stuck.", "timeout"],
  ["connect ETIMEDOUT 10.0.0.2:443", "timeout"],
  ["Insufficient user quota", null],
  ["", null],
];
for (const [raw, cause] of cases) assert.equal(connectionErrorCause(raw), cause, raw);
for (const key of Object.values(CONNECTION_ERROR_CAUSE_KEY)) assert.ok(en[key]?.trim(), `${key} has words`);
assert.ok(en["connections.error.details"], "the Details summary has words");
assert.ok(en["ui.chat.homeprofessormarichat.recovery.toolCalls"]?.includes("tool calls"));

console.info(
  "Connection error causes: refused, unreachable, 401, 404, no tool calls and timeouts each get one sentence.",
);
