// platform/capability-runtime-snapshots.ts for the phone build (#11270). A computer copies a package's verified files
// to a folder and imports its server from there, which a web view's worker cannot do: it has no import map for the
// built-ins and packages that file names, and the browser's own await in it would lose the async context
// (async-frame.ts). So a package brings a second build of its server for phones, entrypoints.phoneServer, made by
// scripts/build-package-phone-server.mjs, and a package without one is refused as every off switch refuses.
// The phone file is one script that needs nothing from the worker's globals: new Function runs the bytes the package
// manager verified, with no copy on disk, and what the script leaves free comes in as parameters (parametersFor).
import type { InstalledCapabilityPackage } from "@marinara-engine/shared";
import type * as Platform from "../platform/capability-runtime-snapshots.js";
import { capabilityPackagesPath, packagePathInside } from "../platform/capability-package-folders.js";
import { normalizeArchivePath } from "../services/capability-packages/package-install-gate.js";
import { FramePromise, promiseOf } from "./async-frame.js";
import { packageFetch } from "./engine-own-api.js";
import * as asyncHooks from "./node/async_hooks.js";
import * as crypto from "./node/crypto.js";
import * as fs from "./node/fs.js";
import * as fsPromises from "./node/fs/promises.js";
import * as globals from "./node/globals.js";
import * as os from "./node/os.js";
import * as path from "./node/path.js";
import * as stream from "./node/stream.js";
import * as streamPromises from "./node/stream/promises.js";
import * as stringDecoder from "./node/string_decoder.js";
import * as url from "./node/url.js";
import * as util from "./node/util.js";
import * as zlib from "./node/zlib.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./capability-runtime-snapshots.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** Every stand-in in node/, by the name of its built-in. A package gets the ones the Engine's own code runs on. */
const BUILTINS = new Map<string, unknown>(
  Object.entries({
    async_hooks: asyncHooks,
    crypto,
    fs,
    "fs/promises": fsPromises,
    os,
    path,
    stream,
    "stream/promises": streamPromises,
    string_decoder: stringDecoder,
    url,
    util,
    zlib,
  }),
);

/** A package's require(). The builder bundles everything but the built-ins, and refuses one that has no stand-in. */
const requireFor = (name: string) => (specifier: string) => {
  const builtin = BUILTINS.get(specifier.replace(/^node:/u, ""));
  if (builtin) return builtin;
  throw Object.assign(new Error(`${name} needs ${specifier}, which this device does not have`), {
    code: "MODULE_NOT_FOUND",
  });
};

/**
 * The names a phone file leaves free, in the order new Function takes them. A file made by an older builder still runs
 * on a later Engine, so a name can join this list and none can leave it. `packageUrl` is what the file's import.meta.url
 * reads: the server's own place among the installed files, so a file beside it is found by the path a computer uses.
 * `fetch` alone differs from what the Engine's own code gets: it also reaches the Engine's own API.
 */
const parametersFor = (name: string, packageUrl: string, module: { exports: unknown }) => ({
  module,
  exports: module.exports,
  require: requireFor(name),
  Promise: FramePromise,
  __webCorePromiseOf: promiseOf,
  __webCorePackageUrl: packageUrl,
  ...globals,
  fetch: packageFetch,
});

type PhoneFile = { name: string; packageUrl: string; bytes: Uint8Array };
/** The verified phone files importRuntimeEntrypoint has not run yet, by the address their code runs under. */
const waiting = new Map<string, PhoneFile>();
let loads = 0;

/** The package runtime sweeps at start-up. No copy was ever made, so it removes nothing, as for a missing folder. */
export const sweepCapabilityRuntimeSnapshots: typeof Platform.sweepCapabilityRuntimeSnapshots = async () => ({
  removed: 0,
  bytes: 0,
});
/** The package runtime links at start-up, and the computer's version never throws. There is nothing to link. */
export const linkCapabilityRuntimeDependencies: typeof Platform.linkCapabilityRuntimeDependencies = async () => {};

/** The package manager asks before it offers or installs a version: one that could never start here is refused. */
export const packageServerIssue: typeof Platform.packageServerIssue = ({ name, version, entrypoints }) =>
  entrypoints.server && !entrypoints.phoneServer
    ? `${name} ${version} has no phone version yet, so it can't be installed on this device.`
    : null;

/**
 * A snapshot's cleanup. The package runtime keeps it while the package runs, so it is made out here: made inside
 * createVerifiedRuntimeSnapshot, whose await the phone build lowers to nested functions, it would keep that call's
 * verified files in memory too.
 */
const forgetWaiting = (entrypoint: string) => async () => {
  waiting.delete(entrypoint);
};

export const createVerifiedRuntimeSnapshot: typeof Platform.createVerifiedRuntimeSnapshot = async (
  installed: InstalledCapabilityPackage,
  verified: { entrypoint: string; files: ReadonlyMap<string, Uint8Array> },
) => {
  const { id, version, manifest } = installed;
  if (manifest.entrypoints.phoneServer === undefined) {
    return refuse(`${manifest.name} has no phone version yet, so its server code`);
  }
  const phoneServer = normalizeArchivePath(manifest.entrypoints.phoneServer);
  const bytes = verified.files.get(phoneServer);
  if (!bytes) throw new Error(`Capability package ${id} has no verified phone server file`);
  loads += 1;
  // Chromium names the code by this address in an error's stack, so it says whose code it is. WebKit gives code from
  // new Function no address there, so on an iPhone only the log line that reports the error names the package.
  const entrypoint = encodeURI(`marinara-package/${id}@${version}/${phoneServer}?${loads}`);
  const server = packagePathInside(capabilityPackagesPath("versions"), id, version, verified.entrypoint);
  waiting.set(entrypoint, { name: `${id}@${version}`, packageUrl: url.pathToFileURL(server).href, bytes });
  return { entrypoint, cleanup: forgetWaiting(entrypoint) };
};

/** Runs the phone file `createVerifiedRuntimeSnapshot` answered `entrypoint` for, once, and answers its exports. */
export const importRuntimeEntrypoint: typeof Platform.importRuntimeEntrypoint = async (entrypoint) => {
  const file = waiting.get(entrypoint);
  if (!file) throw new Error(`No phone server file waits to run as ${entrypoint}`);
  waiting.delete(entrypoint);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(file.bytes);
  const module = { exports: {} as unknown };
  const parameters = parametersFor(file.name, file.packageUrl, module);
  new Function(...Object.keys(parameters), `${text}\n//# sourceURL=${entrypoint}`)(...Object.values(parameters));
  return module.exports;
};
