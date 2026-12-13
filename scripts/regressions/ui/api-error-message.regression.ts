// The message the client shows for a failed request: a field error from the server is shown as is, and an error with
// only a code and request ID falls back to the caller's message. A bare status line also gives way to the caller's
// message, whether it came as an ApiError (an empty 504's "Gateway Timeout") or as an Error a service built from the
// response (TTS preview, profile export).
import assert from "node:assert/strict";
import { ApiError, getApiErrorMessage } from "../../../packages/client/src/lib/api-client.js";
import { describeError } from "../../../packages/client/src/lib/error-text.js";

assert.equal(
  getApiErrorMessage(
    { formErrors: [], fieldErrors: { handle: ["Handle must contain at most 40 characters."] } },
    "Invalid profile",
  ),
  "Handle must contain at most 40 characters.",
);
assert.equal(getApiErrorMessage({ code: "USER_NOT_FOUND", requestId: "abc-123" }, "Request failed"), "Request failed");

assert.equal(describeError(new ApiError(504, "Gateway Timeout"), "Import failed.").message, "Import failed.");
assert.equal(describeError(new Error("Internal Server Error"), "Preview failed.").message, "Preview failed.");
assert.equal(describeError(new Error("Voice not found"), "Preview failed.").message, "Voice not found");
