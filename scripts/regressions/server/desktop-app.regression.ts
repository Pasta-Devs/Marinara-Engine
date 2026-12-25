// The server inside the desktop app (#11270). It runs on Electron's Node, so a Node child it starts must carry
// ELECTRON_RUN_AS_NODE, an OS sandbox must let that child read Electron's own program files and nothing of the Engine,
// and a Windows server must see a live writer on the app's Electron. Professor Mari's two sandboxes follow the same rule
// and start what they always did on plain Node; desktop/smoke.mjs runs them on the real Electron. In the packaged app, whose folder each update
// replaces, relative path settings start at the folder that holds its .env; a checkout keeps the checkout root. The
// packaged app chooses its data folder and .env itself and says that it is the packaged app, so a DATA_DIR,
// MARINARA_ENV_FILE or MARINARA_PACKAGED_APP line in that .env changes none of it when the settings reload. Its ready
// message tells the app the folders the server opened, which the app asks about before an update; any other parent gets
// the message without them. The shell sends its window's secret to the server's own address and nowhere else; what the
// server does with it is in connections/claude-subscription-installed-cli.regression.ts.
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import {
  makeWindowSecret,
  WINDOW_SECRET_ENV,
  WINDOW_SECRET_HEADER,
  withWindowSecret,
} from "../../../desktop/window-secret.mjs";
import {
  getDataDir,
  getFileStorageDir,
  getImportAllowedRoots,
  getMonorepoRoot,
  isPackagedDesktopApp,
  loadTlsOptions,
  reloadRuntimeEnv,
} from "../../../packages/server/src/config/runtime-config.js";
import { getHostCapabilities } from "../../../packages/server/src/platform/host.js";
import { runMariTransformSandbox } from "../../../packages/server/src/platform/mari-transform-sandbox.js";
import { nodeProgram, nodeProgramFiles } from "../../../packages/server/src/platform/process.js";
import { openedFolders } from "../../../packages/server/src/platform/shutdown-signals.js";
import {
  buildMacosWorkspaceShellProfile,
  getWorkspaceShellSandboxStatus,
  linuxBubblewrapArgs,
  sanitizeWorkspaceShellEnv,
  spawnWorkspaceSandboxedShell,
} from "../../../packages/server/src/platform/workspace-shell-sandbox.js";
import { isWindowsWriterProgram } from "../../../packages/server/src/platform/writer-lease.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-desktop-app-")));

/** Runs `run` as if this process were Electron's Node, started from `program`. */
async function onElectron<T>(run: () => T | Promise<T>, program = process.execPath): Promise<T> {
  const { execPath } = process;
  process.execPath = program;
  Object.defineProperty(process.versions, "electron", { value: "45.8.2", configurable: true, enumerable: true });
  try {
    return await run();
  } finally {
    process.execPath = execPath;
    delete (process.versions as Record<string, string | undefined>).electron;
  }
}

/** Runs `run` with these environment variables set (undefined removes one), then puts them back. */
function withEnv(values: Record<string, string | undefined>, run: () => void) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  const apply = (entries: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(entries)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  apply(values);
  try {
    run();
  } finally {
    apply(previous);
  }
}

/** Creates the files and folders below `root`: a name ending in / is a folder. */
function layout(root: string, entries: string[]) {
  for (const entry of entries) {
    const path = join(root, entry);
    if (entry.endsWith("/")) mkdirSync(path, { recursive: true });
    else {
      mkdirSync(join(path, ".."), { recursive: true });
      writeFileSync(path, "", "utf8");
    }
  }
}

/** Electron's app as it lies on this system: its program, the files it loads, and the folder of the app's resources. */
function electronApp() {
  if (process.platform === "darwin") {
    const root = join(scratch, "Marinara Engine.app", "Contents");
    layout(root, [
      "MacOS/Marinara Engine",
      "Info.plist",
      "Frameworks/Electron Framework.framework/",
      "Frameworks/Squirrel.framework/",
      "Frameworks/Marinara Engine Helper.app/",
      "Resources/app.asar",
      "Resources/packages/server/dist/index.js",
    ]);
    const program = join(root, "MacOS", "Marinara Engine");
    const frameworks = ["Electron Framework.framework", "Squirrel.framework"];
    const files = [program, ...frameworks.map((name) => join(root, "Frameworks", name))];
    return { root, program, files, resources: join(root, "Resources") };
  }
  // The apostrophe is for the shell script that names the program.
  const root = join(scratch, "mari's linux-unpacked");
  layout(root, [
    "marinara-engine",
    "libffmpeg.so",
    "icudtl.dat",
    "v8_context_snapshot.bin",
    "locales/en-US.pak",
    "resources/app.asar",
    "resources/packages/server/dist/index.js",
  ]);
  const files = ["icudtl.dat", "libffmpeg.so", "marinara-engine", "v8_context_snapshot.bin"];
  return {
    root,
    program: join(root, "marinara-engine"),
    files: files.map((name) => join(root, name)),
    resources: join(root, "resources"),
  };
}

/**
 * What a sandbox of Professor Mari's starts, without starting it. `node` is what the `node` in a folder it added to the
 * end of PATH prints when a script starts it with an environment of its own, if there is one: the sandbox's folder goes
 * with the command, so it is asked here.
 */
async function startedBy(run: () => Promise<unknown>) {
  const { spawn } = childProcess;
  let started: { program: string; args: string[]; env: NodeJS.ProcessEnv; node: string | null } | undefined;
  const record = (program: string, args: string[], { env }: { env: NodeJS.ProcessEnv }) => {
    // A folder of the computer's own PATH can hold a node too, and that one is never run.
    const folder = (env.PATH ?? "").split(delimiter).at(-1) ?? "";
    const added = !(process.env.PATH ?? "").split(delimiter).includes(folder);
    const node = join(folder, "node");
    started = {
      program,
      args,
      env,
      node:
        added && existsSync(node)
          ? childProcess.execFileSync(node, ["-p", "a b"], { env: {}, encoding: "utf8" })
          : null,
    };
    throw new Error("only recorded");
  };
  childProcess.spawn = record as unknown as typeof spawn;
  syncBuiltinESMExports();
  try {
    await assert.rejects(run(), /only recorded/u);
  } finally {
    childProcess.spawn = spawn;
    syncBuiltinESMExports();
  }
  assert.ok(started);
  return started;
}

try {
  await runNamedCases([
    {
      name: "a Node child of a server on Electron's Node gets the run-as-Node switch",
      run: async () => {
        const node = nodeProgram();
        assert.equal(node.executable, realpathSync(process.execPath));
        assert.deepEqual(node.env, {}, "plain Node needs nothing more");
        const electron = await onElectron(() => nodeProgram());
        assert.equal(electron.electron, true);
        assert.deepEqual(electron.env, { ELECTRON_RUN_AS_NODE: "1" });
      },
    },
    {
      name: "an OS sandbox reads Electron's own program files and nothing of the Engine",
      run: () => {
        const node = nodeProgram();
        const nodeRoot = join(node.executable, "..", "..");
        assert.deepEqual(
          nodeProgramFiles(node),
          { root: nodeRoot, files: [nodeRoot] },
          "Node keeps its install folder",
        );

        const { root, program, files: expected } = electronApp();
        const files = nodeProgramFiles({ executable: program, env: { ELECTRON_RUN_AS_NODE: "1" }, electron: true });
        assert.equal(files.root, root);
        assert.deepEqual([...files.files].sort(), expected.sort());
      },
    },
    {
      name: "her transform without an OS sandbox starts Node as it did, and Electron's program as Node",
      run: async () => {
        const workspace = join(scratch, "opt-in");
        mkdirSync(workspace, { recursive: true });
        const transform = () =>
          startedBy(() =>
            runMariTransformSandbox({ workspaceRoot: workspace, scriptPath: "x.mjs", timestamp: "", tables: [] }),
          );
        const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
        const optIn = process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS;
        process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = "true";
        Object.defineProperty(process, "platform", { value: "win32", configurable: true });
        try {
          const node = await transform();
          assert.equal(node.program, realpathSync(process.execPath));
          const flags = ["--permission", "--allow-fs-read=*", "--disable-proto=throw", "--input-type=module", "--eval"];
          assert.deepEqual(node.args.slice(0, -1), flags);
          const folders = ["HOME", "TMPDIR", "TMP", "TEMP", "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME"];
          assert.deepEqual(node.env, {
            ...sanitizeWorkspaceShellEnv(process.env),
            ...Object.fromEntries(folders.map((name) => [name, workspace])),
          });

          const { program } = electronApp();
          const electron = await onElectron(transform, program);
          assert.equal(electron.program, program);
          assert.deepEqual(electron.args.slice(0, -1), flags, "with the same permission flags");
          assert.ok(electron.args.at(-1)?.endsWith(node.args.at(-1)!), "and the same runner");
          assert.deepEqual(electron.env, { ...node.env, ELECTRON_RUN_AS_NODE: "1" });
        } finally {
          Object.defineProperty(process, "platform", platform);
          if (optIn === undefined) delete process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS;
          else process.env.MARI_DB_ALLOW_UNSAFE_TRANSFORMS = optIn;
        }
      },
    },
    {
      name: "Professor Mari's sandboxes read Node's folder as before, and of Electron only the files its program loads",
      run: async () => {
        const workspace = join(scratch, "read-roots");
        const temp = join(scratch, "read-roots-temp");
        layout(scratch, ["read-roots/", "read-roots-temp/"]);
        const { root, program, files, resources } = electronApp();
        const rules = async () => {
          const profile = await buildMacosWorkspaceShellProfile(workspace, {}, temp);
          const mounts = await linuxBubblewrapArgs(workspace, {}, temp, "/bin/bash", ["-c", "true"], true);
          return {
            seatbelt: (path: string) => profile.includes(`    (subpath ${JSON.stringify(path)})`),
            bubblewrap: (path: string) => mounts.join("\0").includes(`--ro-bind\0${path}\0${path}\0`),
          };
        };
        const node = await rules();
        const nodeFolder = dirname(process.execPath);
        const electron = await onElectron(rules, program);
        for (const backend of ["seatbelt", "bubblewrap"] as const) {
          assert.equal(node[backend](nodeFolder), true, `${backend}: Node's folder on plain Node`);
          for (const file of files) assert.equal(electron[backend](file), true, `${backend}: ${file}`);
          for (const folder of [root, dirname(program), resources]) {
            assert.equal(electron[backend](folder), false, `${backend}: ${folder} stays closed`);
          }
        }
      },
    },
    {
      name: "her shell's PATH starts with the stand-in for mari, and on Electron's Node it ends with the app's node",
      run: async () => {
        const status = getWorkspaceShellSandboxStatus();
        if (!status.available) {
          console.log(`Skipped: ${status.reason}`);
          return;
        }
        const workspace = join(scratch, "shell");
        mkdirSync(workspace);
        const shell = () =>
          startedBy(() =>
            spawnWorkspaceSandboxedShell({ command: "true", workspaceRoot: workspace, env: process.env }),
          );
        const transform = () =>
          startedBy(() =>
            runMariTransformSandbox({ workspaceRoot: workspace, scriptPath: "x.mjs", timestamp: "", tables: [] }),
          );
        // The temporary folder has a new name each time.
        const withoutTemp = ({ env }: { env: NodeJS.ProcessEnv }) =>
          Object.fromEntries(Object.entries(env).filter(([, value]) => value !== env.TMPDIR));
        const plain: NodeJS.ProcessEnv = { ...sanitizeWorkspaceShellEnv(process.env), HOME: workspace };
        // #11471: only a shell line can call mari, so only her shell gets the stand-in.
        const standIn = ({ env }: { env: NodeJS.ProcessEnv }) => join(env.TMPDIR!, "mari-stand-in");
        const plainShell = await shell();
        const plainTransform = await transform();
        assert.deepEqual(withoutTemp(plainShell), {
          ...plain,
          PATH: [standIn(plainShell), plain.PATH].filter(Boolean).join(delimiter),
        });
        assert.deepEqual(withoutTemp(plainTransform), plain);
        for (const started of [plainShell, plainTransform]) {
          assert.equal(started.node, null, "plain Node gets no other node");
        }

        const { program } = electronApp();
        writeFileSync(program, '#!/bin/sh\necho "ELECTRON_RUN_AS_NODE=$ELECTRON_RUN_AS_NODE $# $*"\n', "utf8");
        chmodSync(program, 0o755);
        const inShell = await onElectron(shell, program);
        assert.equal(inShell.node, "ELECTRON_RUN_AS_NODE=1 2 -p a b\n", "her node is the app's program run as Node");
        const folder = inShell.env.PATH!.split(delimiter).at(-1);
        assert.equal(
          inShell.env.PATH,
          [standIn(inShell), process.env.PATH, folder].filter(Boolean).join(delimiter),
          "a Node on PATH stays the first",
        );
        const { PATH: _path, ...rest } = withoutTemp(inShell);
        const { PATH: _plainPath, ...plainRest } = plain;
        assert.deepEqual(rest, { ...plainRest, ELECTRON_RUN_AS_NODE: "1" });
        const inTransform = await onElectron(transform, program);
        assert.ok(inTransform.args.includes(program));
        assert.deepEqual(withoutTemp(inTransform), { ...plain, ELECTRON_RUN_AS_NODE: "1" });
      },
    },
    {
      name: "a Windows server sees a live writer on the desktop app's Electron",
      run: () => {
        for (const program of ["node.exe", "electron.exe", "Marinara Engine.exe", "MARINARA ENGINE.EXE"]) {
          assert.equal(isWindowsWriterProgram(program), true, program);
        }
        assert.equal(isWindowsWriterProgram("svchost.exe"), false);
      },
    },
    {
      name: "relative path settings in the packaged app start at its .env folder, in a checkout at the checkout",
      run: () => {
        const profile = join(scratch, "profile");
        layout(profile, ["tls/cert.pem", "tls/key.pem", ".env"]);
        writeFileSync(join(profile, "tls", "cert.pem"), "certificate", "utf8");
        writeFileSync(join(profile, "tls", "key.pem"), "key", "utf8");
        const elsewhere = join(scratch, "elsewhere");
        const settings = {
          MARINARA_ENV_FILE: join(profile, ".env"),
          SSL_CERT: "tls/cert.pem",
          SSL_KEY: "tls/key.pem",
          IMPORT_ALLOWED_ROOTS: `imports,${elsewhere}`,
          DATA_DIR: "data",
          FILE_STORAGE_DIR: "chats",
          MARINARA_FILE_STORAGE_DIR: undefined,
        };
        withEnv({ ...settings, MARINARA_PACKAGED_APP: "true" }, () => {
          const tls = loadTlsOptions();
          assert.equal(tls?.cert.toString("utf8"), "certificate");
          assert.equal(tls?.key.toString("utf8"), "key");
          assert.deepEqual(getImportAllowedRoots(), [join(profile, "imports"), elsewhere]);
          assert.equal(getDataDir(), join(profile, "data"));
          assert.equal(getFileStorageDir(), join(profile, "chats"));
        });
        withEnv({ ...settings, MARINARA_PACKAGED_APP: undefined }, () => {
          assert.deepEqual(getImportAllowedRoots(), [join(getMonorepoRoot(), "imports"), elsewhere]);
          assert.equal(getDataDir(), join(getMonorepoRoot(), "packages", "server", "data"));
          assert.equal(getFileStorageDir(), join(getMonorepoRoot(), "packages", "server", "chats"));
          assert.throws(() => loadTlsOptions(), /Failed to load TLS certificate/u, "a checkout reads from its root");
        });
      },
    },
    {
      name: "a DATA_DIR line in the packaged app's .env does not move its data at a reload, nor in a checkout",
      run: () => {
        const appData = join(scratch, "app-data");
        const envFile = join(appData, ".env");
        const elsewhere = join(scratch, "data-elsewhere");
        mkdirSync(appData, { recursive: true });
        writeFileSync(
          envFile,
          `DATA_DIR=${elsewhere}\nMARINARA_ENV_FILE=${join(scratch, "other.env")}\nDESKTOP_RELOAD_PROBE=1\n`,
          "utf8",
        );
        const environment = { DATA_DIR: appData, MARINARA_ENV_FILE: envFile, DESKTOP_RELOAD_PROBE: undefined };
        withEnv({ ...environment, MARINARA_PACKAGED_APP: "true" }, () => {
          const diff = reloadRuntimeEnv();
          assert.equal(process.env.DESKTOP_RELOAD_PROBE, "1", "the rest of the .env still applies");
          assert.equal(process.env.DATA_DIR, appData);
          assert.equal(getDataDir(), appData, "the data stays in the app's data folder");
          assert.equal(process.env.MARINARA_ENV_FILE, envFile, "the app's .env stays the one it chose");
          assert.ok(![...diff.added, ...diff.updated].includes("DATA_DIR"), JSON.stringify(diff));
          reloadRuntimeEnv();
          assert.equal(getDataDir(), appData, "and at the next reload");
        });
        withEnv({ ...environment, MARINARA_PACKAGED_APP: undefined }, () => {
          writeFileSync(envFile, `DATA_DIR=${elsewhere}\n`, "utf8");
          reloadRuntimeEnv();
          assert.equal(getDataDir(), appData, "a checkout's line waits for a restart, which opens the store there");
        });
      },
    },
    {
      name: "a MARINARA_PACKAGED_APP line in the packaged app's .env does not make its server a checkout's, nor the reverse",
      run: () => {
        const appData = join(scratch, "still-the-app");
        const envFile = join(appData, ".env");
        const elsewhere = join(scratch, "data-of-a-checkout");
        mkdirSync(appData, { recursive: true });
        const environment = { DATA_DIR: appData, MARINARA_ENV_FILE: envFile, DESKTOP_RELOAD_PROBE: undefined };
        withEnv({ ...environment, MARINARA_PACKAGED_APP: "true" }, () => {
          writeFileSync(envFile, "", "utf8");
          reloadRuntimeEnv();
          for (const line of ["MARINARA_PACKAGED_APP=false", "MARINARA_PACKAGED_APP=", ""]) {
            writeFileSync(envFile, `${line}\nDATA_DIR=${elsewhere}\nDESKTOP_RELOAD_PROBE=${line}\n`, "utf8");
            // The line's own reload, and the next one, which reads the .env as the kind of install the first one left.
            for (const reload of ["first", "second"]) {
              reloadRuntimeEnv();
              const where = `${line || "no line"}, ${reload} reload`;
              assert.equal(process.env.DESKTOP_RELOAD_PROBE, line, `${where}: the rest of the .env still applies`);
              assert.equal(isPackagedDesktopApp(), true, `${where}: still the installed app`);
              assert.equal(getHostCapabilities().sourceCheckout, false, `${where}: its folder is no checkout`);
              assert.equal(getDataDir(), appData, `${where}: the DATA_DIR line stays ignored`);
              assert.ok(openedFolders(appData).folders, `${where}: the app is still told the folders`);
            }
          }
        });
        // Nor the other way: a relative folder starts elsewhere in the packaged app, so the line would move the data.
        withEnv({ ...environment, DATA_DIR: "data", MARINARA_PACKAGED_APP: undefined }, () => {
          writeFileSync(envFile, "MARINARA_PACKAGED_APP=true\n", "utf8");
          reloadRuntimeEnv();
          assert.equal(isPackagedDesktopApp(), false, "a running checkout does not become the installed app");
          assert.equal(getDataDir(), join(getMonorepoRoot(), "packages", "server", "data"));
        });
      },
    },
    {
      name: "the shell sends its window's secret to the server's own address only, and a page cannot send its own",
      run: () => {
        const secret = makeWindowSecret();
        assert.match(secret, /^[\w-]{43}$/u, "32 bytes as base64url");
        assert.notEqual(makeWindowSecret(), secret);
        const forged = { Accept: "*/*", "X-Marinara-App-Window": "guess" };
        const sent = (url: string, origin: string) => withWindowSecret(forged, url, origin, secret);
        const withSecret = { Accept: "*/*", [WINDOW_SECRET_HEADER]: secret };
        const own = "http://127.0.0.1:7860";
        for (const url of [`${own}/`, `${own}/api/connections/claude-code?x=1`, "ws://127.0.0.1:7860/socket"]) {
          assert.deepEqual(sent(url, own), withSecret, url);
        }
        assert.deepEqual(sent("wss://127.0.0.1:7860/socket", "https://127.0.0.1:7860"), withSecret);
        assert.deepEqual(sent("https://127.0.0.1/a", "https://127.0.0.1"), withSecret);
        for (const url of [
          "http://127.0.0.1:7861/",
          "https://127.0.0.1:7860/",
          "http://localhost:7860/",
          "http://127.0.0.1.example.com:7860/",
          "http://127.0.0.1.example.com:7860/",
          "https://example.com/?next=http://127.0.0.1:7860/",
          "ws://127.0.0.1:7861/socket",
        ]) {
          assert.deepEqual(sent(url, own), { Accept: "*/*" }, url);
        }
        assert.deepEqual(sent(`${own}/`, ""), { Accept: "*/*" }, "a request that is not the window's page's");
      },
    },
    {
      name: "a line for the window's secret in the packaged app's .env never reaches the environment",
      run: () => {
        const appData = join(scratch, "secret-line");
        const envFile = join(appData, ".env");
        mkdirSync(appData, { recursive: true });
        writeFileSync(envFile, `${WINDOW_SECRET_ENV}=mine\nDESKTOP_RELOAD_PROBE=1\n`, "utf8");
        withEnv(
          {
            DATA_DIR: appData,
            MARINARA_ENV_FILE: envFile,
            MARINARA_PACKAGED_APP: "true",
            DESKTOP_RELOAD_PROBE: undefined,
          },
          () => {
            reloadRuntimeEnv();
            assert.equal(process.env.DESKTOP_RELOAD_PROBE, "1", "the rest of the .env still applies");
            assert.ok(!(WINDOW_SECRET_ENV in process.env));
          },
        );
      },
    },
    {
      name: "only the packaged app's ready message names the folders the server opened, with their links resolved",
      run: () => {
        const real = join(scratch, "real-data");
        const link = join(scratch, "linked-data");
        layout(real, ["storage/", ".env"]);
        // A junction on Windows, which needs no administrator.
        symlinkSync(real, link, "junction");
        const storage = join(link, "storage");
        // The store that is open is the one that counts, whatever the settings say.
        const environment = { MARINARA_ENV_FILE: join(link, ".env"), FILE_STORAGE_DIR: join(scratch, "changed") };
        withEnv({ ...environment, MARINARA_PACKAGED_APP: undefined }, () => {
          assert.deepEqual(openedFolders(storage), {}, "a launcher or a checkout's desktop app gets no paths");
        });
        withEnv({ ...environment, MARINARA_PACKAGED_APP: "true" }, () => {
          const { folders } = openedFolders(storage);
          assert.equal(folders?.storageDir, realpathSync(join(real, "storage")));
          assert.equal(folders?.envFile, realpathSync(join(real, ".env")));
          assert.ok(isAbsolute(String(folders?.dataDir)));
          const missing = join(scratch, "not-there");
          assert.equal(openedFolders(missing).folders?.storageDir, missing, "a path that is not there goes as it is");
        });
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
