import assert from "node:assert/strict";
import { localAbortAddress } from "../../../packages/server/src/services/llm/local-context-limit.js";

// Stop asks only a self-hosted server to end the reply (KoboldCpp's abort route); a cloud service gets nothing.
assert.equal(
  localAbortAddress({ provider: "custom", baseUrl: "http://127.0.0.1:5001/v1" }),
  "http://127.0.0.1:5001/api/extra/abort",
);
assert.equal(
  localAbortAddress({ provider: "custom", baseUrl: "http://localhost:5001/api/v1/" }),
  "http://localhost:5001/api/extra/abort",
);
// #10193: a pasted full chat address asks the same server.
assert.equal(
  localAbortAddress({ provider: "custom", baseUrl: "http://127.0.0.1:5001/v1/chat/completions" }),
  "http://127.0.0.1:5001/api/extra/abort",
);
assert.equal(
  localAbortAddress({ provider: "custom", baseUrl: "https://gpu.example.com/v1", treatAsLocalEndpoint: "true" }),
  "https://gpu.example.com/api/extra/abort",
);
assert.equal(localAbortAddress({ provider: "openai", baseUrl: "https://api.openai.com/v1" }), null);
assert.equal(localAbortAddress({ provider: "openrouter", baseUrl: "http://127.0.0.1:5001/v1" }), null);
assert.equal(localAbortAddress({ provider: "custom", baseUrl: "https://api.example.com/v1" }), null);
assert.equal(localAbortAddress({ provider: "custom", baseUrl: "" }), null);

console.log("local-abort-address regression passed");
