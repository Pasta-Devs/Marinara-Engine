// @ts-check
// A release channel's bundle for the Android app (README, "Release channels on the phones"): the Engine's core and its
// interface of one commit of a listed branch, which the app downloads in place of the ones inside its APK. CI builds it
// (.github/workflows/mobile-channel-bundles.yml) after `node build-core.mjs` and `MARINARA_PHONE_CHANNEL=<id> node
// build-client.mjs android`, and another job signs the manifest that this writes. Nothing native is in it: the Java code,
// the connect screen and the app's resources come only with an APK, and `nativeShell` (native-shell.json) says which
// APKs can run it.
//
//   node build-channel-bundle.mjs --channel <id> --branch <branch> --commit <40 hex> --out <folder>
//   node build-channel-bundle.mjs channel-of <branch>     prints the channel that release-channels.json lists for the
//                                                         branch as {"id","label"}, or nothing for none or Latest Stable
//
// The first writes <folder>/bundle-<commit 12>.zip and <folder>/manifest.json.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const ASSETS = join(here, "android/app/src/main/assets");

/** What a bundle holds, as the app's assets have it: the core's page and bundle, the interface and its headers. */
export const BUNDLE_PARTS = ["core", "client", "client-headers.json"];
/** The manifest's own format. ChannelBundles.java takes this number only. */
export const MANIFEST_FORMAT = 1;
export const APP_ID = "net.marinaraengine.app";

const CHANNEL_ID = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u;
const COMMIT = /^[0-9a-f]{40}$/u;

/**
 * Whether a name in the bundle's ZIP is one that the app unpacks: a plain relative path under one of BUNDLE_PARTS, with
 * no empty, "." or ".." name, no backslash and no NUL. ChannelBundles.entryPath applies the same rule.
 * @param {string} name
 */
export function isBundleEntry(name) {
  if (typeof name !== "string" || name.length === 0 || name.length > 1024) return false;
  const parts = name.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || part.includes("\\") || part.includes("\0")))
    return false;
  return parts.length === 1 ? parts[0] === "client-headers.json" : ["core", "client"].includes(parts[0] ?? "");
}

/**
 * The channel that a list (release-channels.json) has for a branch, when it gets bundles: every listed channel but Latest
 * Stable, whose bundle is the one inside the released APK. Null for a branch the list does not have. The label names
 * the channel's TestFlight group too (mobile-testflight.yml).
 * @param {string} text @param {string} branch @returns {{ id: string, label: string } | null}
 */
export function channelForBranch(text, branch) {
  /** @type {unknown} */
  let channels;
  try {
    channels = JSON.parse(text)?.channels;
  } catch {
    return null;
  }
  const builtIn = [{ id: "staging", branch: "staging", label: "Staging/UAT" }];
  const listed = [...(Array.isArray(channels) ? channels : []), ...builtIn].find(
    (/** @type {any} */ one) => one?.branch === branch && typeof one.id === "string",
  );
  if (!listed || !CHANNEL_ID.test(listed.id) || listed.id === "stable") return null;
  const label = typeof listed.label === "string" && listed.label.trim() ? listed.label.trim().slice(0, 60) : listed.id;
  return { id: listed.id, label };
}

/**
 * The manifest of a bundle, before it is signed.
 * @param {{ channel: string, branch: string, commit: string, version: string, storageFormat: number, nativeShell: number,
 *   zip: Buffer, files: number, unpacked: number, builtAt?: string }} bundle
 */
export function bundleManifest({
  channel,
  branch,
  commit,
  version,
  storageFormat,
  nativeShell,
  zip,
  files,
  unpacked,
  builtAt,
}) {
  if (!CHANNEL_ID.test(channel) || channel === "stable")
    throw new Error(`${channel} is no channel a bundle is made for`);
  if (!COMMIT.test(commit)) throw new Error(`${commit} is no full commit`);
  if (!Number.isSafeInteger(storageFormat) || storageFormat < 1) throw new Error("The storage format is no number");
  if (!Number.isSafeInteger(nativeShell) || nativeShell < 1) throw new Error("The native shell is no number");
  return {
    format: MANIFEST_FORMAT,
    app: APP_ID,
    channel,
    branch,
    commit,
    version,
    storageFormat,
    nativeShell,
    file: `bundle-${commit.slice(0, 12)}.zip`,
    size: zip.length,
    sha256: createHash("sha256").update(zip).digest("hex"),
    files,
    unpacked,
    builtAt: builtAt ?? new Date().toISOString(),
  };
}

/** @param {string[]} args */
function options(args) {
  /** @type {Record<string, string>} */
  const named = {};
  for (let at = 0; at < args.length; at += 2) {
    const name = args[at]?.replace(/^--/u, "");
    if (!name || args[at + 1] === undefined) throw new Error(`No value for ${args[at]}`);
    named[name] = args[at + 1] ?? "";
  }
  for (const name of ["channel", "branch", "commit", "out"])
    if (!named[name])
      throw new Error(
        `Usage: build-channel-bundle.mjs --channel <id> --branch <branch> --commit <sha> --out <folder> (no --${name})`,
      );
  return named;
}

function main() {
  if (process.argv[2] === "channel-of") {
    const channel = channelForBranch(readFileSync(join(root, "release-channels.json"), "utf8"), process.argv[3] ?? "");
    if (channel) console.log(JSON.stringify(channel));
    return;
  }
  const { channel, branch, commit, out } = options(process.argv.slice(2));
  for (const part of BUNDLE_PARTS)
    if (!existsSync(join(ASSETS, part)))
      throw new Error(`${part} is not built: run build-core.mjs and build-client.mjs android first`);
  const page = readFileSync(join(ASSETS, "client/index.html"), "utf8");
  if (!page.includes(`<meta name="marinara-phone-channel" content="${channel}" />`))
    throw new Error(
      `The interface was not built for ${channel}: run build-client.mjs with MARINARA_PHONE_CHANNEL=${channel}`,
    );
  const storageFormat = JSON.parse(readFileSync(join(ASSETS, "core/storage-format.json"), "utf8")).storageFormat;
  const nativeShell = JSON.parse(readFileSync(join(here, "native-shell.json"), "utf8")).android;
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;

  let files = 0;
  let unpacked = 0;
  for (const part of BUNDLE_PARTS) {
    const at = join(ASSETS, part);
    const entries = statSync(at).isDirectory()
      ? readdirSync(at, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      : [{ parentPath: ASSETS, name: part }];
    for (const entry of entries) {
      const path = join(entry.parentPath, entry.name);
      const name = relative(ASSETS, path).split(sep).join("/");
      if (!isBundleEntry(name)) throw new Error(`${name} cannot go into a bundle: the app would refuse it`);
      files += 1;
      unpacked += statSync(path).size;
    }
  }

  const folder = resolve(out);
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `bundle-${commit.slice(0, 12)}.zip`);
  rmSync(file, { force: true });
  // -X leaves out the owner and the extra times, so the ZIP holds the names and the bytes only.
  execFileSync("zip", ["-X", "-q", "-r", file, ...BUNDLE_PARTS], { cwd: ASSETS, stdio: "inherit" });
  const zip = readFileSync(file);
  const manifest = bundleManifest({
    channel,
    branch,
    commit,
    version,
    storageFormat,
    nativeShell,
    zip,
    files,
    unpacked,
  });
  writeFileSync(join(folder, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(
    `The ${channel} bundle of ${commit.slice(0, 12)} is ${file}: ${files} files, ` +
      `${(unpacked / 1e6).toFixed(1)} MB unpacked, ${(zip.length / 1e6).toFixed(1)} MB to download`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
