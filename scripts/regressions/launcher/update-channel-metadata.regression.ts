import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { rateLimitHook } from "../../../packages/server/src/middleware/rate-limit.js";
import { updatesRoutes } from "../../../packages/server/src/routes/updates.routes.js";

const app = Fastify();
app.addHook("onRequest", rateLimitHook);
await app.register(updatesRoutes, { prefix: "/api/updates" });
const originalFetch = globalThis.fetch;
let fetches = 0;
globalThis.fetch = async () => {
  fetches += 1;
  throw new Error("The installed channel must not depend on GitHub availability");
};
try {
  const response = await app.inject({ method: "GET", url: "/api/updates/channel" });
  assert.equal(response.statusCode, 200, response.body);
  const metadata = response.json();
  assert.ok(["stable", "staging", "overhaul"].includes(metadata.channel));
  if (metadata.currentBranch === "staging") assert.equal(metadata.channel, "staging");
  if (metadata.currentBranch === "main") assert.equal(metadata.channel, "stable");
  if (metadata.currentBranch === "ui/kolacheee") assert.equal(metadata.channel, "overhaul");
  assert.deepEqual(metadata.channels.map((entry: { id: string }) => entry.id).sort(), ["overhaul", "stable", "staging"]);
  assert.equal(fetches, 0);
  for (let request = 1; request < 30; request += 1) {
    assert.equal((await app.inject({ method: "GET", url: "/api/updates/channel" })).statusCode, 200);
  }
  assert.equal((await app.inject({ method: "GET", url: "/api/updates/channel" })).statusCode, 429);
  assert.equal(fetches, 0);

  // A Docker install, which has no git, built from staging checks for updates on staging and isn't offered a channel
  // switch. Faked as no .git folder, a /.dockerenv file and no git command to run.
  process.env.MARINARA_GIT_BRANCH = "staging";
  const existsSync = fs.existsSync;
  fs.existsSync = ((path: Parameters<typeof existsSync>[0]) =>
    String(path) === "/.dockerenv" || (!String(path).endsWith(".git") && existsSync(path))) as typeof existsSync;
  syncBuiltinESMExports();
  const searchPath = process.env.PATH;
  process.env.PATH = "";
  try {
    const check = (await app.inject({ method: "GET", url: "/api/updates/check" })).json();
    assert.equal(check.installType, "docker", JSON.stringify(check));
    assert.equal(check.currentBranch, "staging", JSON.stringify(check));
    assert.equal(check.channel, "staging");
    assert.equal(check.channelSwitch, false, "the build's own channel is not a switch");
  } finally {
    process.env.PATH = searchPath;
    fs.existsSync = existsSync;
    syncBuiltinESMExports();
  }

  // The packaged desktop app is never a git install, even when its folder sits in a checkout like this one: the
  // update screen shows an install that cannot update itself, and the check needs no git (none is on PATH here). No
  // /.dockerenv and no Docker variables, so the case also holds when the regressions run in a container.
  const dockerVariables = ["MARINARA_DOCKER", "MARINARA_DOCKER_USER", "MARINARA_DOCKER_GROUP"].map(
    (name) => [name, process.env[name]] as const,
  );
  for (const [name] of dockerVariables) delete process.env[name];
  fs.existsSync = ((path: Parameters<typeof existsSync>[0]) =>
    String(path) !== "/.dockerenv" && existsSync(path)) as typeof existsSync;
  syncBuiltinESMExports();
  process.env.MARINARA_PACKAGED_APP = "true";
  process.env.PATH = "";
  try {
    const check = (await app.inject({ method: "GET", url: "/api/updates/check" })).json();
    assert.equal(check.installType, "standalone", JSON.stringify(check));
    assert.equal(check.applyAvailable, false);
    assert.equal(check.applyUnavailableReason, "unsupported-install");
    const apply = await app.inject({ method: "POST", url: "/api/updates/apply", payload: { confirm: true } });
    assert.equal(apply.statusCode, 400, apply.body);
    assert.equal(apply.json().applyUnavailableReason, "unsupported-install");
  } finally {
    process.env.PATH = searchPath;
    delete process.env.MARINARA_PACKAGED_APP;
    fs.existsSync = existsSync;
    syncBuiltinESMExports();
    for (const [name, value] of dockerVariables) if (value !== undefined) process.env[name] = value;
  }
} finally {
  globalThis.fetch = originalFetch;
  await app.close();
}
console.log("Installed update-channel metadata is available without network requests.");
