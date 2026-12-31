import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncBuiltinESMExports } from "node:module";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.js";
import { listedBranches } from "../../launcher-channel.mjs";
import { rateLimitHook } from "../../../packages/server/src/middleware/rate-limit.js";
import { updatesRoutes } from "../../../packages/server/src/routes/updates.routes.js";
import {
  findUpdateChannel,
  getUpdateChannels,
  isDelistedCheckout,
  moveCheckoutToUpdateTarget,
  refreshUpdateChannels,
  rememberFollowedBranch,
  UPDATE_CHANNELS,
} from "../../../packages/server/src/platform/update-checkout.js";
import { getApplyAvailability } from "../../../packages/server/src/services/updates/update-check.js";
import {
  RELEASE_CHANNELS_URL,
  isSafeBranchName,
  parseReleaseChannels,
  parseReleaseChannelsText,
} from "../../../packages/server/src/services/updates/release-channels.js";

// The channels the checkout's own release-channels.json lists: Latest Stable and Staging first.
const listed = (
  JSON.parse(fs.readFileSync(new URL("../../../release-channels.json", import.meta.url), "utf8")) as {
    channels: Array<{ id: string; branch: string }>;
  }
).channels;
const listedIds = listed.map((entry) => entry.id);
// The branch this checkout is on: empty when detached, as in CI.
const checkoutBranch = execFileSync("git", ["branch", "--show-current"], {
  cwd: new URL("../../..", import.meta.url),
  encoding: "utf8",
}).trim();
assert.deepEqual(listedIds.slice(0, 2), ["stable", "staging"]);
// The list as it is: a change to it changes this line too.
assert.deepEqual(listedIds, ["stable", "staging", "overhaul"]);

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
  // On a listed branch such as ui/kolacheee the checkout follows that branch's channel. Detached or on another branch, it
  // follows Latest Stable or Staging.
  const own = listed.find((entry) => entry.branch === checkoutBranch);
  if (own) assert.equal(metadata.channel, own.id);
  else assert.ok(["stable", "staging"].includes(metadata.channel), metadata.channel);
  if (metadata.currentBranch === "staging") assert.equal(metadata.channel, "staging");
  if (metadata.currentBranch === "main") assert.equal(metadata.channel, "stable");
  assert.deepEqual(
    metadata.channels.map((entry: { id: string }) => entry.id),
    ["stable", "staging", "overhaul"],
  );
  assert.deepEqual(
    metadata.channels.map((entry: { id: string }) => entry.id),
    listedIds,
    "the page lists what release-channels.json lists, read without GitHub",
  );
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
    // /channel names Docker too, for Report a problem. From another address, because the limit above is used up.
    const named = (await app.inject({ method: "GET", url: "/api/updates/channel", remoteAddress: "192.0.2.8" })).json();
    assert.equal(named.installType, "docker", JSON.stringify(named));
    assert.equal(named.channel, "staging");
    assert.deepEqual(named.channels, check.channels, "with the channels that have an image, as before");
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
    assert.equal(standalone.json().channels.length, listedIds.length);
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

// ── release-channels.json: only listed branches show, and the file cannot move the built-in two ──
{
  const parsed = parseReleaseChannels(
    {
      channels: [
        { id: "stable", branch: "feature/evil", label: "Renamed stable" },
        { id: "staging", label: "Staging", warning: "Back up first." },
        { id: "overhaul", branch: "ui/kolacheee", label: "ui/kolacheee", docker: false },
        { id: "overhaul", branch: "ui/other", label: "Twice" },
        { id: "options", branch: "--upload-pack=touch /tmp/x", label: "An option" },
        { id: "range", branch: "main..staging", label: "A range" },
        { id: "other-repo", branch: "https://example.com/repo.git", label: "Elsewhere" },
        { id: "same-branch", branch: "staging", label: "Staging again" },
        { id: "Bad Id", branch: "fine", label: "Bad id" },
        { id: "no-label", branch: "fine" },
        { id: "future", branch: "future", label: "Future", minAppVersion: "999.0.0" },
        { id: "imaged", branch: "imaged", label: "Imaged", docker: true },
      ],
    },
    "2.5.4",
  );
  assert.deepEqual(
    parsed.channels.map((channel) => [channel.id, channel.branch, channel.label, channel.docker]),
    [
      ["stable", "main", "Renamed stable", true],
      ["staging", "staging", "Staging", true],
      ["overhaul", "ui/kolacheee", "ui/kolacheee", false],
    ],
  );
  // Only stable and staging have container images.
  assert.ok(parsed.problems.some((problem) => problem.includes("imaged says docker: true")));
  assert.equal(parsed.channels[1]!.warning, "Back up first.");
  assert.ok(parsed.problems.some((problem) => problem.includes("cannot follow another branch")));
  assert.deepEqual(
    parseReleaseChannels(null).channels.map((channel) => channel.id),
    ["stable", "staging"],
  );
  assert.deepEqual(
    parseReleaseChannelsText("not json").channels.map((channel) => channel.id),
    ["stable", "staging"],
  );
  assert.deepEqual(
    parseReleaseChannelsText(" ".repeat(70_000)).channels.map((channel) => channel.id),
    ["stable", "staging"],
  );
  for (const name of ["ui/kolacheee", "staging", "release/2.6", "a.b-c_d"]) assert.ok(isSafeBranchName(name), name);
  for (const name of [
    "-x",
    "a..b",
    "a b",
    "a~1",
    "a^",
    "a:b",
    "a@{1}",
    "a/",
    "/a",
    ".a",
    "a/.b",
    "a.lock",
    "HEAD",
    "*",
  ]) {
    assert.ok(!isSafeBranchName(name), name);
  }
  // The launchers follow a branch only when Settings offers its channel: both take the same entries from a list.
  const lists = [
    { channels: [{ id: "Beta", branch: "ui/x", label: "X" }] },
    { channels: [{ id: "beta", branch: "ui/x" }] },
    { channels: [{ id: "beta", branch: "ui/x", label: " \n " }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "X", docker: true }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "X", docker: "no" }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "X", minAppVersion: "1.0" }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "X", minAppVersion: "999.0.0" }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "X", minAppVersion: "1.0.0" }] },
    { channels: [{ id: "beta", branch: "ui/x", label: "x".repeat(61) }] },
    { channels: [{ id: "staging", branch: "ui/x", label: "X" }] },
    {
      channels: [
        { id: "beta", branch: "ui/a" },
        { id: "beta", branch: "ui/b", label: "B" },
      ],
    },
    { channels: [{ id: "beta", branch: "staging", label: "X" }] },
    {
      channels: [
        { id: "beta", branch: "ui/a", label: "A" },
        { id: "beta", branch: "ui/x", label: "X" },
        { id: "other", branch: "ui/a", label: "Again" },
        { id: "gamma", branch: "ui/g", label: "G", docker: false },
      ],
    },
    { channels: Array.from({ length: 25 }, (_, index) => ({ id: `c${index}`, branch: `b/${index}`, label: "L" })) },
    { channels: "none" },
  ];
  for (const list of lists) {
    assert.deepEqual(
      listedBranches(JSON.stringify(list), APP_VERSION),
      parseReleaseChannels(list, APP_VERSION).channels.map((channel) => channel.branch),
      JSON.stringify(list),
    );
  }
  assert.deepEqual(listedBranches(" ".repeat(70_000)), ["main", "staging"]);
  assert.deepEqual(
    listedBranches(fs.readFileSync(new URL("../../../release-channels.json", import.meta.url), "utf8")),
    ["main", "staging", "ui/kolacheee"],
  );

  // Text from the file is one line, without anything that turns the reading direction.
  const shown = parseReleaseChannels({ channels: [{ id: "x", branch: "x", label: "A\u202eB\nC" }] }).channels[2]!;
  assert.equal(shown.label, "A B C");

  // A check reads the live list from staging on GitHub; a channel listed there shows, and can be checked by its id.
  const asked: string[] = [];
  globalThis.fetch = async (input) => {
    asked.push(String(input));
    return new Response(
      JSON.stringify({ channels: [{ id: "playtest", branch: "playtest/branch", label: "Playtest", docker: false }] }),
    );
  };
  try {
    const later = Date.now() + 60 * 60_000;
    const refreshed = await refreshUpdateChannels(later);
    assert.deepEqual(asked, [RELEASE_CHANNELS_URL]);
    assert.deepEqual(
      refreshed.map((channel) => channel.id),
      ["stable", "staging", "playtest"],
    );
    assert.equal(findUpdateChannel("playtest")?.targetRef, "origin/playtest/branch");
    assert.equal(
      findUpdateChannel("playtest")?.fetchRef,
      "+refs/heads/playtest/branch:refs/remotes/origin/playtest/branch",
    );
    // Within 15 minutes nothing is asked again; offline, the install keeps the list it had.
    await refreshUpdateChannels(later + 60_000);
    assert.equal(asked.length, 1);
    globalThis.fetch = async () => {
      throw new Error("offline");
    };
    const offline = await refreshUpdateChannels(later + 60 * 60_000);
    assert.deepEqual(
      offline.map((channel) => channel.id),
      ["stable", "staging", "playtest"],
    );
    assert.deepEqual(
      getUpdateChannels().map((channel) => channel.id),
      ["stable", "staging", "playtest"],
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// A checkout that followed a listed channel, which the list then dropped, may still move to a listed channel; a branch
// that was never listed stays a development checkout.
{
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "marinara-delisted-"));
  // The person's own git settings (commit signing, say) stay out of the fixture and of the code under test.
  const globalConfig = process.env.GIT_CONFIG_GLOBAL;
  const emptyConfig = `${repo}.gitconfig`;
  fs.writeFileSync(emptyConfig, "");
  process.env.GIT_CONFIG_GLOBAL = emptyConfig;
  execFileSync("git", ["init", "--quiet", repo]);
  const listing = (channels: object[]) => async () => new Response(JSON.stringify({ channels }));
  const playtest = { id: "playtest", branch: "playtest/branch", label: "Playtest", docker: false };
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  try {
    git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "--quiet", "--allow-empty", "-m", "one");
    git("checkout", "--quiet", "-b", "playtest/branch");
    globalThis.fetch = listing([playtest]);
    await refreshUpdateChannels(Date.now() + 3 * 60 * 60_000);
    assert.equal(await rememberFollowedBranch(repo), true, "the listed branch the checkout is on is remembered");
    assert.equal(await isDelistedCheckout(repo, "playtest/branch"), false, "a listed branch is a channel");
    assert.equal(await isDelistedCheckout(repo, "feat/thing"), false);
    // A list that cannot be read drops nothing.
    globalThis.fetch = async () => new Response("not json");
    await refreshUpdateChannels(Date.now() + 3.5 * 60 * 60_000);
    assert.equal(await isDelistedCheckout(repo, "playtest/branch"), false, "an unreadable list removes no channel");
    globalThis.fetch = listing([]);
    await refreshUpdateChannels(Date.now() + 4 * 60 * 60_000);
    assert.equal(await isDelistedCheckout(repo, "playtest/branch"), true, "the branch it followed was dropped");
    assert.equal(await isDelistedCheckout(repo, "feat/thing"), false, "a branch it never followed");
    for (const branch of ["main", "staging", null]) assert.equal(await isDelistedCheckout(repo, branch), false);
    const delisted = getApplyAvailability("git", "linux", undefined, true, "playtest/branch", true);
    assert.notEqual(delisted.applyUnavailableReason, "dev-branch");
    const developing = getApplyAvailability("git", "linux", undefined, true, "feat/thing", false);
    assert.equal(developing.applyUnavailableReason, "dev-branch");
    // Moving to Latest Stable at the commit the dropped branch is on leaves that branch all the same.
    const head = git("rev-parse", "HEAD");
    await moveCheckoutToUpdateTarget(repo, UPDATE_CHANNELS.stable, "playtest/branch", head, head);
    assert.equal(git("branch", "--show-current"), "", "the checkout follows no dropped branch");
    assert.equal(git("rev-parse", "HEAD"), head);
  } finally {
    globalThis.fetch = originalFetch;
    if (globalConfig === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = globalConfig;
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(emptyConfig, { force: true });
  }
}

console.log("Installed update-channel metadata is available without network requests, and the desktop app makes none.");
