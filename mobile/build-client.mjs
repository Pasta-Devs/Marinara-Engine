// @ts-check
// The Engine's interface for the Android app (#11270): copies the client build (packages/client/dist, the very files a
// computer serves) into android/app/src/main/assets/client/, from where the app answers the interface's own files
// (InterfaceFiles.java), marks its index.html so the client leaves out what a phone's core cannot do (phone-client.mjs),
// and writes the headers the files go out with into assets/client-headers.json.
// `pnpm --dir mobile build` and `pnpm --dir mobile apk` run it after build-core.mjs. It needs the root's client build:
// `pnpm install`, `pnpm build:shared`, then `pnpm --filter @marinara-engine/client build`.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { markPhoneClient } from "./phone-client.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dist = join(root, "packages/client/dist");
const assets = join(here, "android/app/src/main/assets");
const out = join(assets, "client");

if (!existsSync(join(dist, "index.html"))) {
  console.error(
    "The Engine's client is not built. Run `pnpm install`, `pnpm build:shared` and " +
      "`pnpm --filter @marinara-engine/client build` in the repository's root first.",
  );
  process.exit(1);
}

/**
 * Left out:
 * - the .br and .gz copies, which only a server can send;
 * - Vite's own notes on the build;
 * - multiplayer/, the page a computer serves to a room's guests, with its own copy of the client's pictures: a phone
 *   serves no room;
 * - the service worker: it would keep a second copy of these files in the web view's storage, and the app answers them
 *   without the network already. The client goes on without one, as it does in any browser that has none.
 */
const LEFT_OUT = /^(?:\.vite|multiplayer|sw\.js|registerSW\.js|workbox-[\w-]+\.js|notification-events\.js)$/u;

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, {
  recursive: true,
  filter: (from) =>
    !LEFT_OUT.test(relative(dist, from).split(sep)[0] ?? "") && !from.endsWith(".br") && !from.endsWith(".gz"),
});
writeFileSync(join(out, "index.html"), markPhoneClient(readFileSync(join(dist, "index.html"), "utf8")));

// Android's packager drops these names without a word (aapt's default ignore pattern), and the app would answer 404.
let files = 0;
let bytes = 0;
for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (/^\.|~$/u.test(entry.name) || (entry.isDirectory() && entry.name.startsWith("_"))) {
    throw new Error(`Android's packager would leave ${join(entry.parentPath, entry.name)} out of the app: rename it`);
  }
  if (!entry.isFile()) continue;
  files += 1;
  bytes += statSync(join(entry.parentPath, entry.name)).size;
}

/** @type {Record<string, string>} */
const headers = {};
/** @param {string} name @param {string} value */
const header = (name, value) => void (headers[name] = value);
// What the core on a phone sends with its answers, from the Engine's own code: a computer's, with a policy that keeps the
// page from every other address on the phone.
const { phoneSecurityHeadersHook } = await import(
  pathToFileURL(join(root, "packages/server/src/middleware/security-headers.ts")).href
);
phoneSecurityHeadersHook({}, { header, raw: { setHeader: header } }, () => {});
writeFileSync(join(assets, "client-headers.json"), `${JSON.stringify(headers, null, 2)}\n`);
console.log(`The interface is in ${out}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
