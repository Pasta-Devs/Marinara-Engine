// The server inside the desktop app (#11270). It runs on Electron's Node, so a Node child it starts must carry
// ELECTRON_RUN_AS_NODE, an OS sandbox must let that child read Electron's own program files and nothing of the Engine,
// and a Windows server must see a live writer on the app's Electron. In the packaged app, whose folder each update
// replaces, relative path settings start at the folder that holds its .env; a checkout keeps the checkout root. The
// packaged app chooses its data folder and .env itself and says that it is the packaged app, so a DATA_DIR,
// MARINARA_ENV_FILE or MARINARA_PACKAGED_APP line in that .env changes none of it when the settings reload. Its ready
// message tells the app the folders the server opened, which the app asks about before an update; any other parent gets
// the message without them. The shell sends its window's secret to the server's own address and nowhere else; what the
// server does with it is in connections/claude-subscription-installed-cli.regression.ts.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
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
import { nodeProgram, nodeProgramFiles } from "../../../packages/server/src/platform/process.js";
import { openedFolders } from "../../../packages/server/src/platform/shutdown-signals.js";
import { isWindowsWriterProgram } from "../../../packages/server/src/platform/writer-lease.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const scratch = mkdtempSync(join(tmpdir(), "marinara-desktop-app-"));

/** Runs `run` as if this process were Electron's Node. */
function onElectron<T>(run: () => T): T {
  Object.defineProperty(process.versions, "electron", { value: "45.8.2", configurable: true, enumerable: true });
  try {
    return run();
  } finally {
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

try {
  await runNamedCases([
    {
      name: "a Node child of a server on Electron's Node gets the run-as-Node switch",
      run: () => {
        const node = nodeProgram();
        assert.equal(node.executable, realpathSync(process.execPath));
        assert.deepEqual(node.env, {}, "plain Node needs nothing more");
        const electron = onElectron(() => nodeProgram());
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

        let root: string;
        let program: string;
        let expected: string[];
        if (process.platform === "darwin") {
          root = join(scratch, "Marinara Engine.app", "Contents");
          program = join(root, "MacOS", "Marinara Engine");
          layout(root, [
            "MacOS/Marinara Engine",
            "Info.plist",
            "Frameworks/Electron Framework.framework/",
            "Frameworks/Squirrel.framework/",
            "Frameworks/Marinara Engine Helper.app/",
            "Resources/app.asar",
            "Resources/packages/server/dist/index.js",
          ]);
          expected = [
            program,
            join(root, "Frameworks", "Electron Framework.framework"),
            join(root, "Frameworks", "Squirrel.framework"),
          ];
        } else {
          root = join(scratch, "linux-unpacked");
          program = join(root, "marinara-engine");
          layout(root, [
            "marinara-engine",
            "libffmpeg.so",
            "icudtl.dat",
            "v8_context_snapshot.bin",
            "locales/en-US.pak",
            "resources/app.asar",
            "resources/packages/server/dist/index.js",
          ]);
          expected = ["icudtl.dat", "libffmpeg.so", "marinara-engine", "v8_context_snapshot.bin"].map((name) =>
            join(root, name),
          );
        }
        const files = nodeProgramFiles({ executable: program, env: { ELECTRON_RUN_AS_NODE: "1" }, electron: true });
        assert.equal(files.root, root);
        assert.deepEqual([...files.files].sort(), expected.sort());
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
