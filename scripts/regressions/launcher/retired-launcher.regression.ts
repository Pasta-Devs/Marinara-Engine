// The server's side of the start scripts that end after 3.0 (#11682), against a made-up repository:
//   - only the three start scripts' names count, and the server's copies of the two launcher helpers agree with
//     scripts/launcher-notice.mjs and scripts/protect-launcher-data.mjs,
//   - only the owner learns which start script runs the server,
//   - Check for Updates still reports a version without the start script but offers no way to apply it, and
//     Apply Update refuses it and leaves the checkout alone.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import { APP_VERSION } from "../../../packages/shared/src/constants/defaults.js";
import { getLauncher, launcherReplacement } from "../../../packages/server/src/platform/launcher.js";
import { targetSupportsLauncher } from "../../../packages/server/src/platform/update-checkout.js";
import { updatesRoutes } from "../../../packages/server/src/routes/updates.routes.js";
import * as notice from "../../launcher-notice.mjs";
import * as guard from "../../protect-launcher-data.mjs";
import { runNamedCases } from "../fixtures/named-cases";

const LAUNCHERS = ["start.bat", "start.sh", "start-termux.sh"] as const;
const temporary = mkdtempSync(join(tmpdir(), "marinara-retired-launcher-"));
const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === "PATH") ?? "PATH";
const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;
const app = Fastify();

try {
  for (const key of [
    "ADMIN_SECRET",
    "BASIC_AUTH_USER",
    "BASIC_AUTH_PASS",
    "IP_ALLOWLIST",
    "MARINARA_LAUNCHER",
    "UPDATES_APPLY_DISABLED",
    "UPDATES_APPLY_ENABLED",
    "UPDATES_ALLOW_REMOTE_APPLY",
  ])
    delete process.env[key];
  // A guard that lets a refused target through must fail here, not reinstall the checkout this file runs from.
  const bin = join(temporary, "bin");
  mkdirSync(bin);
  for (const name of ["corepack", "pnpm", "npx"]) {
    writeFileSync(join(bin, name), "#!/bin/sh\nexit 1\n");
    chmodSync(join(bin, name), 0o755);
    writeFileSync(join(bin, `${name}.cmd`), "@exit /b 1\r\n");
  }
  process.env[pathKey] = [bin, process.env[pathKey]].join(delimiter);
  process.env.GIT_CONFIG_GLOBAL = join(temporary, "gitconfig");
  process.env.GIT_CONFIG_NOSYSTEM = "1";
  writeFileSync(
    process.env.GIT_CONFIG_GLOBAL,
    "[user]\n\tname = Fixture\n\temail = fixture@example.invalid\n[init]\n\tdefaultBranch = main\n",
  );

  // The project: `first` and `ordinary` have the start scripts, `stubs` keeps their names only, `deleted` has none.
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const project = join(temporary, "project");
  mkdirSync(project);
  git(project, "init", "--quiet");
  const commit = (content: string | null) => {
    for (const name of LAUNCHERS) {
      if (content === null) rmSync(join(project, name));
      else writeFileSync(join(project, name), content);
    }
    git(project, "add", "--all");
    git(project, "commit", "--quiet", "-m", "change");
    return git(project, "rev-parse", "HEAD");
  };
  const first = commit("starts the Engine\n");
  const ordinary = commit("starts the Engine as well\n");
  git(project, "branch", "staging");
  const stubs = commit("MARINARA_LAUNCHER_RETIRED\n");
  const deleted = commit(null);

  // An install on `first`, on the stable channel, whose newest version is `deleted`. Staging has moved on to `ordinary`.
  const install = join(temporary, "install");
  git(temporary, "clone", "--quiet", project, install);
  git(install, "reset", "--quiet", "--hard", first);

  await app.register(updatesRoutes, { prefix: "/api/updates" });
  await app.ready();
  globalThis.fetch = (async (input: unknown) =>
    String(input).includes("/git/matching-refs/")
      ? Response.json([{ ref: "refs/tags/v999.0.0" }])
      : Response.json({ html_url: "https://example.test/release", body: "New" })) as typeof fetch;
  /** Answers a request from `remoteAddress`, for a server that `launcher` started from the made-up install. */
  const ask = async (method: "GET" | "POST", url: string, launcher: string | null, remoteAddress = "127.0.0.1") => {
    if (launcher) process.env.MARINARA_LAUNCHER = launcher;
    else delete process.env.MARINARA_LAUNCHER;
    // git runs in the checkout this file is in, so this is what points it at the made-up one.
    process.env.GIT_DIR = join(install, ".git");
    process.env.GIT_WORK_TREE = install;
    try {
      const response = await app.inject({
        method,
        url: `/api/updates/${url}`,
        remoteAddress,
        headers: { host: "127.0.0.1:7860" },
        ...(method === "POST" && {
          payload: { confirm: true, currentVersion: APP_VERSION, channel: "stable", targetCommit: deleted },
        }),
      });
      return { status: response.statusCode, body: response.json(), text: response.body };
    } finally {
      delete process.env.GIT_DIR;
      delete process.env.GIT_WORK_TREE;
      delete process.env.MARINARA_LAUNCHER;
    }
  };
  const GUEST = "203.0.113.5";

  await runNamedCases([
    {
      name: "only the three start scripts' names count",
      run: () => {
        try {
          for (const name of LAUNCHERS) {
            process.env.MARINARA_LAUNCHER = name;
            assert.equal(getLauncher(), name);
          }
          for (const other of ["", "start", "START.SH", "./start.sh", "start-local.bat", "pnpm start", "docker"]) {
            process.env.MARINARA_LAUNCHER = other;
            assert.equal(getLauncher(), null, `"${other}" is no start script`);
          }
        } finally {
          delete process.env.MARINARA_LAUNCHER;
        }
        assert.equal(getLauncher(), null, "pnpm start, Docker and the apps set nothing");
        assert.deepEqual(guard.LAUNCHERS, [...LAUNCHERS]);
      },
    },
    {
      name: "the app and the terminal name the same replacement",
      run: () => {
        for (const launcher of LAUNCHERS)
          for (const platform of ["win32", "darwin", "linux", "android"])
            for (const arch of ["x64", "arm64"])
              assert.deepEqual(
                launcherReplacement(launcher, platform, arch),
                notice.launcherReplacement(launcher, platform, arch),
                `${launcher} on ${platform} ${arch}`,
              );
        assert.equal(launcherReplacement("start-termux.sh", "android", "arm64").app, "android");
        assert.equal(launcherReplacement("start.sh", "linux", "x64").app, "desktop");
        assert.equal(launcherReplacement("start.sh", "linux", "arm64").app, "docker");
      },
    },
    {
      name: "the server and the start scripts judge a target alike",
      run: async () => {
        const launcher = "start.sh";
        for (const [targetRef, supported] of [
          [ordinary, true],
          [stubs, false],
          [deleted, false],
          ["main", false],
          ["staging", true],
          ["0123456789abcdef0123456789abcdef01234567", null],
        ] as const) {
          assert.equal(await targetSupportsLauncher(project, targetRef, launcher), supported);
          assert.equal(guard.targetSupportsLauncher({ root: project, targetRef, launcher }), supported);
        }
      },
    },
    {
      name: "only the owner learns which start script runs the server",
      run: async () => {
        const owner = await ask("GET", "channel", "start.sh");
        assert.deepEqual(owner.body.launcher, { name: "start.sh", ...launcherReplacement("start.sh") });
        const plain = await ask("GET", "channel", null);
        assert.equal("launcher" in plain.body, false, "pnpm start names no start script");
        assert.deepEqual((await ask("GET", "channel", "start.sh", GUEST)).body, plain.body);
      },
    },
    {
      name: "Check for Updates reports the new version and offers no way to apply it",
      run: async () => {
        const plain = await ask("GET", "check?channel=stable", null);
        assert.equal(plain.body.applyUnavailableReason, "disabled");
        assert.ok(plain.body.manualUpdateCommand);
        const { body } = await ask("GET", "check?channel=stable", "start.sh");
        assert.deepEqual(
          body,
          {
            ...plain.body,
            applyUnavailableReason: "launcher-retired",
            manualUpdateCommand: null,
            manualUpdateHint: null,
          },
          "the rest of the answer stays",
        );
        assert.equal(body.latestVersion, "999.0.0");
        assert.equal(body.updateAvailable, true);
        assert.equal(body.commitsBehind, 3);
        process.env.UPDATES_APPLY_ENABLED = "true";
        try {
          assert.equal((await ask("GET", "check?channel=stable", null)).body.applyAvailable, true);
          const enabled = (await ask("GET", "check?channel=stable", "start.sh")).body;
          assert.equal(enabled.applyAvailable, false);
          assert.equal(enabled.applyUnavailableReason, "launcher-retired");
        } finally {
          delete process.env.UPDATES_APPLY_ENABLED;
        }
      },
    },
    {
      name: "a target with the start script changes nothing",
      run: async () => {
        const staging = await ask("GET", "check?channel=staging", "start.sh");
        assert.equal(staging.body.targetCommit, ordinary);
        assert.equal(staging.body.applyAvailable, true, staging.text);
        assert.deepEqual(staging.body, (await ask("GET", "check?channel=staging", null)).body);
      },
    },
    {
      name: "a guest's check says nothing about the start script",
      run: async () => {
        const guest = await ask("GET", "check?channel=stable", "start.sh", GUEST);
        assert.deepEqual(guest.body, (await ask("GET", "check?channel=stable", null, GUEST)).body);
        assert.equal(guest.body.applyUnavailableReason, "disabled");
      },
    },
    {
      name: "Apply Update refuses a version without the start script",
      run: async () => {
        process.env.UPDATES_APPLY_ENABLED = "true";
        try {
          const refused = await ask("POST", "apply", "start.sh");
          assert.equal(refused.status, 409, refused.text);
          assert.equal(refused.body.applyUnavailableReason, "launcher-retired");
          assert.match(refused.body.error, /No further updates for this way of installing/u);
        } finally {
          delete process.env.UPDATES_APPLY_ENABLED;
        }
        assert.equal(git(install, "rev-parse", "HEAD"), first, "the checkout stays where it was");
        assert.equal(git(install, "stash", "list"), "");
      },
    },
  ]);
} finally {
  globalThis.fetch = originalFetch;
  await app.close();
  for (const key of Object.keys(process.env)) if (!(key in originalEnv)) delete process.env[key];
  Object.assign(process.env, originalEnv);
  rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log("Retired-launcher regressions passed.");
