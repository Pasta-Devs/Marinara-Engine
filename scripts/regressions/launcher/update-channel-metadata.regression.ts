import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.js";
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
  assert.deepEqual(metadata.channels.map((entry: { id: string }) => entry.id).sort(), [
    "overhaul",
    "stable",
    "staging",
  ]);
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

  // No git on PATH, no /.dockerenv and no Docker variables below, so the cases also hold when the regressions run in a container.
  const dockerVariables = ["MARINARA_DOCKER", "MARINARA_DOCKER_USER", "MARINARA_DOCKER_GROUP"].map(
    (name) => [name, process.env[name]] as const,
  );
  for (const [name] of dockerVariables) delete process.env[name];
  process.env.PATH = "";
  try {
    // The installed desktop app is never a git install, even when its folder sits in a checkout like this one. Its
    // shell looks for new versions itself, so its server asks GitHub nothing, offers no channel and applies nothing.
    fs.existsSync = ((path: Parameters<typeof existsSync>[0]) =>
      String(path) !== "/.dockerenv" && existsSync(path)) as typeof existsSync;
    syncBuiltinESMExports();
    process.env.MARINARA_PACKAGED_APP = "true";
    process.env.MARINARA_DOCKER = "true"; // The app is named before Docker is tested for.
    fetches = 0;
    for (const url of [
      "/api/updates/check",
      "/api/updates/check?channel=stable",
      "/api/updates/check?channel=staging",
    ]) {
      const response = await app.inject({ method: "GET", url });
      assert.equal(fetches, 0, "the desktop app's server makes no update request of its own");
      assert.equal(response.statusCode, 200, response.body);
      const check = response.json();
      assert.equal(check.installType, "desktop-app", response.body);
      assert.equal(check.currentVersion, APP_VERSION);
      assert.deepEqual(check.channels, []);
      assert.equal(check.updateAvailable, false);
      assert.equal(check.channelSwitch, false);
      assert.equal(check.applyAvailable, false);
      assert.equal(check.applyUnavailableReason, "unsupported-install");
      assert.equal(check.manualUpdateCommand, null);
      assert.equal(check.manualUpdateHint, null, "nothing tells a person to download the app by hand");
    }
    // From another address, because the limit above is used up.
    const elsewhere = "192.0.2.7";
    const channel = await app.inject({ method: "GET", url: "/api/updates/channel", remoteAddress: elsewhere });
    assert.equal(channel.json().installType, "desktop-app", channel.body);
    assert.deepEqual(channel.json().channels, []);
    const apply = await app.inject({ method: "POST", url: "/api/updates/apply", payload: { confirm: true } });
    assert.equal(apply.statusCode, 400, apply.body);
    assert.equal(apply.json().installType, "desktop-app");
    assert.equal(apply.json().applyUnavailableReason, "unsupported-install");
    assert.equal(apply.json().manualUpdateHint, null);
    assert.doesNotMatch(apply.json().message, /download/iu);
    assert.equal(fetches, 0, "nor do the other two routes");

    // A standalone install that is not the app still asks GitHub for the newest tag and its release.
    delete process.env.MARINARA_PACKAGED_APP;
    delete process.env.MARINARA_DOCKER;
    fs.existsSync = ((path: Parameters<typeof existsSync>[0]) =>
      String(path) !== "/.dockerenv" && !String(path).endsWith(".git") && existsSync(path)) as typeof existsSync;
    syncBuiltinESMExports();
    const asked: string[] = [];
    globalThis.fetch = async (input) => {
      asked.push(String(input));
      return Response.json(
        asked.length === 1
          ? [{ ref: "refs/tags/v999.0.0" }]
          : { html_url: "https://example.test/release", body: "New" },
      );
    };
    const standalone = await app.inject({ method: "GET", url: "/api/updates/channel", remoteAddress: elsewhere });
    assert.deepEqual(Object.keys(standalone.json()).sort(), ["channel", "channels", "currentBranch"]);
    assert.equal(standalone.json().channels.length, 3);
    const check = (await app.inject({ method: "GET", url: "/api/updates/check?channel=stable" })).json();
    assert.equal(check.installType, "standalone", JSON.stringify(check));
    assert.equal(check.latestVersion, "999.0.0");
    assert.equal(check.updateAvailable, true);
    assert.equal(check.applyUnavailableReason, "unsupported-install");
    assert.match(check.manualUpdateHint, /Download the release asset/u);
    const api = "https://api.github.com/repos/Pasta-Devs/Marinara-Engine";
    assert.deepEqual(asked, [`${api}/git/matching-refs/tags/v`, `${api}/releases/tags/v999.0.0`]);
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
console.log("Installed update-channel metadata is available without network requests, and the desktop app makes none.");
