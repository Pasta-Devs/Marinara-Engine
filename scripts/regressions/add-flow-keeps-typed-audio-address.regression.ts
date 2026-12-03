import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// The Add flow stores a local voice source (PocketTTS, or an Own speech server, #10193) at the address the user typed,
// not the source default. Execute the address expression with the real self-hosted check without mounting React.
const modal = readFileSync(
  new URL(
    "../../packages/client/src/components/modals/create-connection/CreateConnectionModalContent.tsx",
    import.meta.url,
  ),
  "utf8",
);
const line = modal.split("\n").find((l) => l.includes("const mediaBaseUrl ="));
assert.ok(line, "mediaBaseUrl line missing");
const expr = modal.slice(modal.indexOf("const mediaBaseUrl ="), modal.indexOf("const rowProvider"));
const shared = readFileSync(
  new URL("../../packages/client/src/components/modals/create-connection/shared.tsx", import.meta.url),
  "utf8",
);
const definitions = [
  /export const OWN_SPEECH_SERVER = [^;]+;/u,
  /export const SELF_HOSTED = new Set\(\[[\s\S]*?\]\);/u,
  /export const isSelfHosted = [\s\S]*?;\n/u,
].map((pattern) => {
  const definition = shared.match(pattern)?.[0];
  assert.ok(definition, `The shared self-hosted check must exist (${pattern})`);
  return definition.replace("export ", "");
});
const { isSelfHosted, OWN_SPEECH_SERVER } = new Function(
  ts.transpile(`${definitions.join("\n")} return { isSelfHosted, OWN_SPEECH_SERVER };`, {
    target: ts.ScriptTarget.ES2022,
  }),
)();
const mediaAddress = new Function(
  "account",
  "media",
  "isSelfHosted",
  ts.transpile(`const chatProvider = null; const chatBaseUrl = ""; ${expr} return mediaBaseUrl;`, {
    target: ts.ScriptTarget.ES2022,
  }),
);
const pocket = { source: "pockettts", defaultBaseUrl: "http://localhost:8000" };
assert.equal(
  mediaAddress({ baseUrl: "http://voice-server:8123" }, pocket, isSelfHosted),
  "http://voice-server:8123",
  "PocketTTS must keep the typed address through the shared self-hosted path",
);
// Its source is "openai", like the voice of an OpenAI key, so only its own tile marks it as a server the user runs.
const ownSpeech = { id: OWN_SPEECH_SERVER, source: "openai", defaultBaseUrl: "" };
assert.equal(
  mediaAddress({ baseUrl: "http://kokoro:8880/v1/audio/speech" }, ownSpeech, isSelfHosted),
  "http://kokoro:8880/v1/audio/speech",
  "An Own speech server must keep the typed address",
);
assert.equal(mediaAddress({ baseUrl: "" }, pocket, isSelfHosted), pocket.defaultBaseUrl);
assert.equal(
  mediaAddress({ baseUrl: "http://unrelated:8123" }, { ...pocket, source: "elevenlabs" }, isSelfHosted),
  pocket.defaultBaseUrl,
  "Hosted media must keep its service endpoint",
);
assert.match(
  modal.replace(/\s+/g, " "),
  /withHttpScheme\( ?baseUrl\.trim\(\) ?\)/,
  "A typed address without a scheme must get one",
);
console.log("Typed PocketTTS and Own speech server addresses are kept.");
