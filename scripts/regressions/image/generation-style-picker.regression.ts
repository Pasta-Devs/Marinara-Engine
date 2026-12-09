// Every picture generator shows "Style: <name> · Change". It starts on the open chat's style (or its game
// setup's), else the generator's Model's own style, else the Style Profiles default, and a pick in the dialog
// wins for that picture. Only a pick or the chat's style is sent, so without either the server keeps its order.
import assert from "node:assert/strict";
import { normalizeImageStyleProfileSettings } from "../../../packages/shared/src/index.js";
import { resolveGenerationStyle } from "../../../packages/client/src/lib/generation-style.js";

const profiles = { ...normalizeImageStyleProfileSettings(null), defaultProfileId: "cinematic" };
const modelParameters = JSON.stringify({ imageGeneration: { styleProfileId: "anime" } });

// No chat, no Model style: the Style Profiles default, nothing sent.
let style = resolveGenerationStyle({ picked: null, profiles });
assert.equal(style.name, "Cinematic");
assert.equal(style.sentId, null);

// The Model's own style, still left to the server.
style = resolveGenerationStyle({ picked: null, connectionDefaultParameters: modelParameters, profiles });
assert.equal(style.id, "anime");
assert.equal(style.sentId, null);

// The open chat's style wins over the Model's and is sent, since the server does not know the chat.
style = resolveGenerationStyle({
  picked: null,
  chatMetadata: { imageStyleProfileId: "photorealistic" },
  connectionDefaultParameters: modelParameters,
  profiles,
});
assert.equal(style.name, "Photorealistic");
assert.equal(style.sentId, "photorealistic");

// A game chat's setup style.
style = resolveGenerationStyle({
  picked: null,
  chatMetadata: { gameSetupConfig: { imageStyleProfileId: "painterly" } },
  profiles,
});
assert.equal(style.sentId, "painterly");

// A pick in the dialog wins for this picture; "Use default" names what it returns to.
style = resolveGenerationStyle({
  picked: "digital-painting",
  chatMetadata: { imageStyleProfileId: "photorealistic" },
  profiles,
});
assert.equal(style.name, "Digital Painting");
assert.equal(style.sentId, "digital-painting");
assert.equal(style.inheritedName, "Photorealistic");

// A deleted style is ignored rather than sent.
style = resolveGenerationStyle({ picked: "gone", chatMetadata: { imageStyleProfileId: "gone-too" }, profiles });
assert.equal(style.sentId, null);
assert.equal(style.name, "Cinematic");
