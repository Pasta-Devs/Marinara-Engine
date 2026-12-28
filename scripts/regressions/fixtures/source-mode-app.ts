// Source mode of the desktop app (desktop/source-mode.mjs, #11632) without the app: an archive of a made-up source as
// GitHub has it, and the modules as a packaged app has them, with the app's own list and texts beside them.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SourceList } from "../../../desktop/source-copy.mjs";

const repositoryRoot = resolve(import.meta.dirname, "../../..");

export type Entry = { path: string; text?: string | Buffer; type?: string; link?: string; mode?: string };

/** A tar archive as git writes it: a commit in a global header, and a path over 100 characters in a header of its own. */
export function tar(entries: Entry[], commit: string) {
  const block = (path: string, bytes: Buffer, type: string, link = "", mode = "000644") => {
    const header = Buffer.alloc(512);
    header.write(path.slice(0, 100), 0);
    header.write(`${mode} \0`, 100);
    header.write(`${bytes.length.toString(8).padStart(11, "0")}\0`, 124);
    header.write("        ", 148);
    header.write(type, 156);
    header.write(link, 157);
    header.write("ustar\0" + "00", 257);
    header.write(
      `${header
        .reduce((sum, byte) => sum + byte, 0)
        .toString(8)
        .padStart(6, "0")}\0 `,
      148,
    );
    return Buffer.concat([header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
  };
  const record = (key: string, value: string) => {
    const rest = ` ${key}=${value}\n`;
    const length = [rest.length + 1, rest.length + 2, rest.length + 3].find((all) => `${all}${rest}`.length === all);
    return Buffer.from(`${length}${rest}`);
  };
  return Buffer.concat([
    block("pax_global_header", record("comment", commit), "g"),
    ...entries.flatMap(({ path, text = "", type = "0", link, mode }) => [
      ...(path.length > 100 ? [block("long", record("path", path), "x")] : []),
      block(path, Buffer.from(text as string), type, link, mode),
    ]),
    Buffer.alloc(1024),
  ]);
}

/** Read in pieces that fit no block, as a download arrives. */
export function* pieces(archive: Buffer) {
  for (let at = 0; at < archive.length; at += 700) yield archive.subarray(at, at + 700);
}

/**
 * source-mode.mjs as a packaged app has it, in a folder of its own, with the list and the texts beside it. Electron,
 * which only the app has, is a stand-in: `userData` is the person's folder at each createSourceMode, and `fetch` answers
 * the app's downloads.
 */
export async function sourceModeOf(
  root: string,
  app: {
    list: SourceList;
    userData: string;
    fetch: (address: string, options: { signal: AbortSignal }) => Promise<Response>;
  },
) {
  for (const folder of ["desktop", "scripts", "node_modules/electron"])
    mkdirSync(join(root, folder), { recursive: true });
  for (const folder of ["desktop", "scripts"]) {
    for (const file of readdirSync(join(repositoryRoot, folder)))
      if (file.endsWith(".mjs")) copyFileSync(join(repositoryRoot, folder, file), join(root, folder, file));
  }
  const text = join(root, "desktop/text.json");
  copyFileSync(join(repositoryRoot, "packages/client/src/localization/locales/en.json"), text);
  writeFileSync(join(root, "desktop/source-files.json"), JSON.stringify(app.list));
  writeFileSync(join(root, "node_modules/electron/package.json"), '{ "type": "module", "exports": "./index.js" }');
  const electron = join(root, "node_modules/electron/index.js");
  writeFileSync(
    electron,
    `export const given = { app: null };
export const app = { getPath: () => given.app.userData, getVersion: () => given.app.list.version };
const fetch = (...request) => given.app.fetch(...request);
export const session = { fromPartition: () => ({ setUserAgent() {}, webRequest: { onBeforeRequest() {} }, fetch }) };
`,
  );
  const { given } = await import(pathToFileURL(electron).href);
  given.app = app;
  return import(pathToFileURL(join(root, "desktop/source-mode.mjs")).href);
}

/** channel-mode.mjs in the same way: `list` is the app's own, with the storage format of its built-in Engine. */
export async function channelModeOf(root: string, app: Parameters<typeof sourceModeOf>[1]) {
  await sourceModeOf(root, app);
  return import(pathToFileURL(join(root, "desktop/channel-mode.mjs")).href);
}
