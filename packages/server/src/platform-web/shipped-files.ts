// The files the Engine ships with, in the phone build (#11270). On a computer they sit beside the code: the default
// preset, the default backgrounds and game assets, the built-in tile packs, Professor Mari's skills, the guides and the
// build's facts, each found from its reader's own place (import.meta.url, which the phone build places under "/", or
// the repository root, which is "/" on a phone). The phone build (scripts/build-web-core.mjs) writes the ones a phone
// reads beside the bundle, at their repository paths, with a list of them, shipped.json. The app keeps both in its own
// files and hands them over once, before it opens the phone's files:
//
//   provideShippedFiles({ manifest: shippedJson, read: (path) => appFiles.read(`shipped/${path}`) });
//   await openDeviceFiles(backend, "/packages/server/data");
//   const core = await startCore();         all three from core-entry.ts
//
// The phone's file layer (device-files.ts) then answers for these paths too, read-only: names, sizes and folders from
// the list at once, bytes from read() when a read asks for them. Nothing the core does can change them.

/** A shipped file as shipped.json lists it: its path from the repository's root, with "/", and its size in bytes. */
export type ShippedFile = { path: string; size: number };

/**
 * shipped.json, as the phone build writes it: when it was built, every file it ships, and the hash of each shipped folder
 * the core hashes at start-up (the default game assets, platform/game-assets-bundle-hash.ts) by its path from the
 * repository's root.
 */
export type ShippedManifest = { builtAt: string; files: ShippedFile[]; folderHashes?: Record<string, string> };

/** What the app hands over: the list, and a call that reads one listed file's bytes by its path in the list. */
export type ShippedFiles = { manifest: ShippedManifest; read(path: string): Promise<Uint8Array> };

/** A shipped file or folder as the file layer answers for it. */
export type ShippedInfo = { folder: boolean; size: number; mtimeMs: number; birthtimeMs: number; ino: number };

/** The shipped files by absolute path, the folders on the way to them included, as the file layer reads them. */
export type ShippedTree = {
  entries: Map<string, ShippedInfo>;
  /** A folder's names, by its absolute path ("/" included). */
  children: Map<string, Set<string>>;
  /** The bytes of the shipped file at `absolute`, read from the app's files now. */
  read(absolute: string): Promise<Uint8Array>;
};

let handedOver: ShippedFiles | undefined;

const isSafePath = (path: string) =>
  path.split("/").every((part) => part !== "" && part !== "." && part !== "..") && !path.includes("\\");

/** Hands the core the files the Engine ships with. Call it once, before openDeviceFiles(); a second call throws. */
export function provideShippedFiles(files: ShippedFiles): void {
  if (handedOver) throw new Error("The files the Engine ships with were already handed over");
  const manifest = files?.manifest;
  if (typeof files?.read !== "function" || !Array.isArray(manifest?.files)) {
    throw new TypeError("The shipped files must be handed over as { manifest, read }, the manifest from shipped.json");
  }
  if (!Number.isFinite(Date.parse(manifest.builtAt))) throw new TypeError("shipped.json has no builtAt time");
  const seen = new Set<string>();
  for (const file of manifest.files) {
    if (typeof file?.path !== "string" || !isSafePath(file.path) || !Number.isSafeInteger(file.size) || file.size < 0) {
      throw new TypeError(`shipped.json lists a file it cannot ship: ${JSON.stringify(file)}`);
    }
    if (seen.has(file.path)) throw new TypeError(`shipped.json lists ${file.path} twice`);
    seen.add(file.path);
  }
  const folderHashes = manifest.folderHashes ?? {};
  if (typeof folderHashes !== "object" || folderHashes === null || Array.isArray(folderHashes)) {
    throw new TypeError("shipped.json's folderHashes must map folder paths to hashes");
  }
  for (const [path, hash] of Object.entries(folderHashes)) {
    if (!isSafePath(path) || typeof hash !== "string" || !/^[0-9a-f]{64}$/u.test(hash)) {
      throw new TypeError(`shipped.json records a folder hash it cannot use: ${JSON.stringify({ [path]: hash })}`);
    }
  }
  // read is called on the app's object, which it may need.
  handedOver = {
    manifest: { builtAt: manifest.builtAt, files: [...manifest.files], folderHashes: { ...folderHashes } },
    read: (path) => files.read(path),
  };
}

/** The hash the phone build recorded for the shipped folder at the absolute path `folder`, if it recorded one. */
export function shippedFolderHash(folder: string): string | undefined {
  const hashes = handedOver?.manifest.folderHashes ?? {};
  const path = folder.replace(/^\//u, "");
  return Object.hasOwn(hashes, path) ? hashes[path] : undefined;
}

/**
 * The shipped files as a tree under "/", numbered with `number()`, or null when none were handed over. Throws when a
 * listed path is both a file and a folder.
 */
export function openShippedTree(number: () => number): ShippedTree | null {
  if (!handedOver) return null;
  const { manifest, read } = handedOver;
  const time = Date.parse(manifest.builtAt);
  const entries = new Map<string, ShippedInfo>();
  const children = new Map<string, Set<string>>();
  const add = (absolute: string, folder: boolean, size: number) => {
    const there = entries.get(absolute);
    if (there) {
      if (there.folder && folder) return;
      throw new TypeError(`shipped.json lists ${absolute.slice(1)} as a file and as a folder`);
    }
    entries.set(absolute, { folder, size, mtimeMs: time, birthtimeMs: time, ino: number() });
    const at = absolute.lastIndexOf("/");
    const parent = at === 0 ? "/" : absolute.slice(0, at);
    if (parent !== "/") add(parent, true, 0);
    const names = children.get(parent);
    if (names) names.add(absolute.slice(at + 1));
    else children.set(parent, new Set([absolute.slice(at + 1)]));
  };
  for (const file of manifest.files) add(`/${file.path}`, false, file.size);
  return {
    entries,
    children,
    async read(absolute) {
      const listed = entries.get(absolute);
      const bytes = await read(absolute.slice(1));
      // The layer answers sizes from the list, so bytes of another size would make it answer wrong.
      if (!(bytes instanceof Uint8Array) || bytes.byteLength !== listed?.size) {
        const given = bytes instanceof Uint8Array ? `${bytes.byteLength} bytes` : "no bytes";
        throw new Error(`The app gave ${given} for ${absolute.slice(1)}, which shipped.json lists as ${listed?.size}`);
      }
      return bytes;
    },
  };
}
