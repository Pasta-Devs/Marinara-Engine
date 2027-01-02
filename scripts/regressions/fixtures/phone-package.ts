// A package made for the phone tests (#11270), installed as a real one is: its files under its version with their sizes
// and SHA-256 hashes in the manifest, and its record in installed.json. Its server is phone-package/server.mjs, and the
// phone's file is built from it with the tool package repositories use.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildPackagePhoneServer } from "../../build-package-phone-server.mjs";

const source = (name: string) => readFileSync(new URL(`./phone-package/${name}`, import.meta.url));
export const PHONE_PACKAGE_ID = "phone-package";
export const PHONE_SERVER_FILE = "phone-server.js";

let built: Promise<string> | undefined;
/** The phone file the tool makes from the package's server. */
export const builtPhoneServer = () =>
  (built ??= buildPackagePhoneServer({
    entry: fileURLToPath(new URL("./phone-package/server.mjs", import.meta.url)),
  }).then(({ text }) => text));

export type TestPackage = {
  id?: string;
  /** The server a computer loads; the test package's own when left out. */
  server?: string;
  /** The phone's file, or null for a package without one. */
  phoneServer: string | null;
};

/**
 * The files of a data folder with `packages` installed and nothing else, by their paths in it: what an install writes,
 * for a package that has not run yet.
 */
export function installedPackageFiles(packages: readonly TestPackage[]): Map<string, Uint8Array> {
  const written = new Map<string, Uint8Array>();
  const records = packages.map(({ id = PHONE_PACKAGE_ID, server, phoneServer }) => {
    const files = new Map<string, Uint8Array>([
      ["server.mjs", server === undefined ? source("server.mjs") : Buffer.from(server)],
      ["note.txt", source("note.txt")],
      ...(phoneServer === null ? [] : [[PHONE_SERVER_FILE, Buffer.from(phoneServer)] as const]),
    ]);
    const manifest = {
      schemaVersion: 2,
      capabilityApi: { major: 1, minor: 877 },
      builtAgainst: { engineVersion: "2.5.4", engineCommit: "0".repeat(40) },
      id,
      name: `Test package ${id}`,
      version: "1.0.0",
      description: "Made for the phone tests.",
      engine: { min: "2.3.0", maxExclusive: "3.0.0" },
      kind: ["agent"],
      entrypoints: { server: "server.mjs", ...(phoneServer === null ? {} : { phoneServer: PHONE_SERVER_FILE }) },
      permissions: ["routes", "storage", "chat-read", "chat-write"],
      restartRequired: false,
      files: [...files].map(([path, bytes]) => ({
        path,
        bytes: bytes.byteLength,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      })),
    };
    const folder = `capability-packages/versions/${id}/1.0.0`;
    for (const [path, bytes] of files) written.set(`${folder}/${path}`, bytes);
    written.set(`${folder}/manifest.json`, Buffer.from(JSON.stringify(manifest)));
    return {
      id,
      version: "1.0.0",
      manifest,
      installedAt: "2026-12-23T00:00:00.000Z",
      status: "active",
      readiness: "pending",
      error: null,
      legacy: false,
    };
  });
  const registry = { schemaVersion: 1, packages: records };
  written.set("capability-packages/installed.json", Buffer.from(JSON.stringify(registry)));
  return written;
}
