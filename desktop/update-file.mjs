// @ts-check
// Rewrites the Windows update file from the signed installer, and checks the update files of a release (README,
// "Updates"). SignPath signs the installer after package.mjs has written latest.yml and the block map, so its size and
// its hash are no longer the ones in there, and every installed app would refuse the download.
//
// Usage: node update-file.mjs <folder>          the folder holds the signed installer and package.mjs's latest.yml
//        node update-file.mjs <folder> --check  only checks, for any update files with the files they name beside them
// The check fails unless each update file is of this checkout's version, names the installer the app asks for, and each
// file it lists is there with that size and that hash.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { installerName, updateFileName } from "./updates.mjs";

const folder = resolve(process.argv[2] ?? "");
const { version } = JSON.parse(readFileSync(join(import.meta.dirname, "../package.json"), "utf8"));

/** The system and processor each update file is for, and the extension of the file the app downloads there. */
const updateFiles = /** @type {const} */ ([
  ["win32", "x64", "exe"],
  ["darwin", "arm64", "zip"],
  ["darwin", "x64", "zip"],
  ["linux", "x64", "AppImage"],
]);

if (!process.argv.includes("--check")) {
  const installer = join(folder, installerName(version, "exe", "win32", "x64"));
  const updateFile = join(folder, updateFileName("win32", "x64"));
  const require = createRequire(import.meta.url);
  const { load, dump } = createRequire(require.resolve("electron-updater"))("js-yaml");
  // electron-builder's own block maps: package.mjs's came from the same function.
  const { buildBlockMap } = createRequire(require.resolve("electron-builder"))(
    "app-builder-lib/out/targets/blockmap/blockmap",
  );
  const { size, sha512 } = await buildBlockMap(installer, "gzip", `${installer}.blockmap`);
  const url = basename(installer);
  const written = { ...load(readFileSync(updateFile, "utf8")), files: [{ url, sha512, size }], path: url, sha512 };
  writeFileSync(updateFile, dump(written, { lineWidth: -1 }));
}

/**
 * What the check needs of an update file, in the layout electron-builder writes. The check reads it without a YAML
 * package, because the job that attaches the files to a release installs none (attach-release.mjs). An entry in another
 * layout fails it.
 * @param {string} text
 */
function readUpdateFile(text) {
  const files = [...text.matchAll(/^ {2}- url: (\S+)\n {4}sha512: (\S+)\n {4}size: (\d+)$/gmu)].map(
    ([, url, sha512, size]) => ({ url, sha512, size: Number(size) }),
  );
  assert.equal(files.length, text.match(/^ *- /gmu)?.length, "every file entry has a url, a sha512 and a size");
  return { version: /^version: (\S+)$/mu.exec(text)?.[1], files };
}

let checked = 0;
for (const [platform, arch, extension] of updateFiles) {
  const name = updateFileName(platform, arch);
  if (!existsSync(join(folder, name))) continue;
  const info = readUpdateFile(readFileSync(join(folder, name), "utf8"));
  assert.equal(info.version, version, `${name} is for this version`);
  const wanted = installerName(version, extension, platform, arch);
  const listed = info.files.map(({ url }) => url);
  assert.ok(listed.includes(wanted), `${name} names ${wanted}, not only ${listed.join(", ")}`);
  for (const { url, sha512, size } of info.files) {
    const file = join(folder, url);
    assert.ok(existsSync(file), `${url}, which ${name} names, is in ${folder}`);
    assert.equal(statSync(file).size, size, `the size of ${url} in ${name}`);
    const hash = createHash("sha512");
    await once(createReadStream(file).pipe(hash), "finish");
    assert.equal(hash.digest("base64"), sha512, `the hash of ${url} in ${name}`);
    if (!existsSync(`${file}.blockmap`)) continue;
    const { files } = JSON.parse(gunzipSync(readFileSync(`${file}.blockmap`)).toString("utf8"));
    const covered = files[0].sizes.reduce((/** @type {number} */ sum, /** @type {number} */ block) => sum + block, 0);
    assert.equal(covered, size, `the block map of ${url} is of this file`);
  }
  checked += 1;
  console.log(`[update files] ${name} fits ${listed.join(" and ")}.`);
}
assert.ok(checked > 0, `there is no update file in ${folder}: ${readdirSync(folder).join(", ")}`);
