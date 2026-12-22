// #10587: failures the client can explain reach it as { error, code, params }; unknown ones still hide their text.
// #11270: a feature this device does not have answers 501 with its reason and a code a client can test for.
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
const { AppError, GenerationTimeoutError, NotAvailableOnDeviceError } =
  await import("../../../packages/server/src/lib/app-error.js");
const { readAppError } = await import("../../../packages/shared/src/types/app-errors.js");

const app = Fastify();
app.setErrorHandler(errorHandler);
app.get("/timeout", async () => {
  throw new GenerationTimeoutError("Game dynamic portrait image prompt", 45_000, {
    task: "imagePrompt",
    setting: "imagePrompt",
  });
});
app.get("/app-error", async () => {
  throw new AppError(504, "generation_timeout", "Video generation timed out after 2 seconds", {
    seconds: 2,
    task: "video",
  });
});
app.get("/not-on-device", async () => {
  throw new NotAvailableOnDeviceError("Opening folders");
});
app.get("/unknown", async () => {
  throw new Error("ENOENT: C:\\Users\\someone\\secret.json");
});

try {
  const timeout = await app.inject({ method: "GET", url: "/timeout" });
  assert.equal(timeout.statusCode, 504);
  assert.deepEqual(timeout.json(), {
    error: "Game dynamic portrait image prompt timed out after 45 seconds",
    code: "generation_timeout",
    params: { seconds: 45, task: "imagePrompt", setting: "imagePrompt" },
  });

  const bare = await app.inject({ method: "GET", url: "/app-error" });
  assert.equal(bare.statusCode, 504);
  assert.deepEqual(bare.json().params, { seconds: 2, task: "video" });

  const refused = await app.inject({ method: "GET", url: "/not-on-device" });
  assert.equal(refused.statusCode, 501);
  assert.deepEqual(refused.json(), {
    error: "Opening folders is not available on this device.",
    code: "ERR_NOT_AVAILABLE_ON_DEVICE",
  });
  // The client shows the reason as it is: no params to read.
  assert.equal(readAppError(refused.json()), null);

  const unknown = await app.inject({ method: "GET", url: "/unknown" });
  assert.equal(unknown.statusCode, 500);
  assert.deepEqual(unknown.json(), { error: "Internal Server Error" }, "unknown errors must not leak their text");

  // The client-side reader accepts what the server sends and drops what this build can't explain.
  assert.deepEqual(readAppError(timeout.json()), {
    code: "generation_timeout",
    params: { seconds: 45, task: "imagePrompt", setting: "imagePrompt" },
  });
  assert.deepEqual(
    readAppError({ code: "generation_timeout", params: { seconds: 9.6, task: "image", setting: "nope" } }),
    {
      code: "generation_timeout",
      params: { seconds: 10, task: "image" },
    },
  );
  assert.equal(readAppError({ code: "generation_timeout", params: { seconds: 5, task: "teleport" } }), null);
  assert.deepEqual(
    readAppError({ code: "generation_timeout", params: { seconds: 5, task: "image", setting: "toString" } })?.params,
    { seconds: 5, task: "image" },
    "inherited names are not settings",
  );
  assert.equal(readAppError({ code: "generation_timeout", params: { seconds: -1, task: "image" } }), null);
  assert.equal(readAppError({ code: "future_code", params: {} }), null);
  assert.equal(readAppError({ error: "Internal Server Error" }), null);
  assert.equal(readAppError(null), null);

  console.info("app-error-handler: ok");
} finally {
  await app.close();
}
