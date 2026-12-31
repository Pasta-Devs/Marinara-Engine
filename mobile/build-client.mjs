// @ts-check
// The Engine's interface for the phone apps (#11270): copies the client build (packages/client/dist, the very files a
// computer serves) into the app, from where it answers the interface's own files, marks its index.html so the client
// leaves out what a phone's core cannot do (phone-client.mjs), and writes the headers the files go out with into a file
// beside them. Also beside them, where no page can ask for it, goes the client build's list of what it is made of, for
// the app's third-party notices (build-notices.mjs) and the release checks. It needs the root's client build:
// `pnpm install`, `pnpm build:shared`, then `pnpm --filter @marinara-engine/client build`.
//
//   node build-client.mjs android   android/app/src/main/assets/: client/, client-headers.json (InterfaceFiles.java)
//                                   and client-modules.json
//   node build-client.mjs ios       ios/App/App/interface/: files/, headers.json (InterfaceFiles.swift) and modules.json
//
// MARINARA_PHONE_CHANNEL and MARINARA_PHONE_BRANCH name the release channel the build follows (release-channels.json)
// and its branch, for the client to show.
//
// `pnpm --dir mobile build`, `apk` and `build:ios` run it after the core's build.
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isLeftOutPicture, markPhoneClient } from "./phone-client.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const dist = join(root, "packages/client/dist");
const modules = join(dist, ".vite/modules.json");
const app = process.argv[2];
if (app !== "android" && app !== "ios") {
  console.error("Usage: node build-client.mjs android|ios");
  process.exit(1);
}
const [out, headersFile, modulesFile] = {
  android: ["client", "client-headers.json", "client-modules.json"].map(
    (name) => `android/app/src/main/assets/${name}`,
  ),
  ios: ["files", "headers.json", "modules.json"].map((name) => `ios/App/App/interface/${name}`),
}[app].map((path) => join(here, path));

if (!existsSync(join(dist, "index.html")) || !existsSync(modules)) {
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
 * - Dottore's pictures (isLeftOutPicture), which the marked client never asks for;
 * - the service worker: it is there for notifications, and Android's web view shows none. The client goes on without
 *   one, as it does in any browser that has none.
 */
const LEFT_OUT = /^(?:\.vite|multiplayer|sw\.js)$/u;

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, {
  recursive: true,
  filter: (from) => {
    const path = relative(dist, from).split(sep);
    if (LEFT_OUT.test(path[0] ?? "") || isLeftOutPicture(path.join("/"))) return false;
    return !from.endsWith(".br") && !from.endsWith(".gz");
  },
});
copyFileSync(modules, modulesFile);
// The release channel this build follows, when CI builds it for one (mobile-channel-bundles.yml, mobile-testflight.yml).
const channel = process.env.MARINARA_PHONE_CHANNEL?.trim() || undefined;
const branch = process.env.MARINARA_PHONE_BRANCH?.trim() || undefined;
const page = markPhoneClient(readFileSync(join(dist, "index.html"), "utf8"), { app, channel, branch });
writeFileSync(join(out, "index.html"), page);

// Android's packager drops these names without a word (aapt's default ignore pattern), and the app would answer 404. The
// iPhone's build refuses them too: the client is one.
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
// For the interface's page: an API answer gets a stricter policy (its split view shows the page in a frame of its own).
phoneSecurityHeadersHook({ raw: { url: "/" } }, { header, raw: { setHeader: header } }, () => {});
if (app === "android") {
  // The frame around YouTube's player, which the app answers itself (InterfaceFiles.java). The iPhone app shows the
  // player in a web view of its own (YouTubePlayer.swift).
  const policy = headers["Content-Security-Policy"] ?? "";
  const framed = policy.replace(/(?<=; frame-src [^;]*)(?=;)/u, " https://net.marinaraengine.app");
  if (framed === policy) throw new Error("The Engine's content security policy has no frame-src for YouTube's player");
  headers["Content-Security-Policy"] = framed;
}
writeFileSync(headersFile, `${JSON.stringify(headers, null, 2)}\n`);
console.log(`The interface is in ${out}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
