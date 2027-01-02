// @ts-check
// The app's third-party notices (#11270): writes third-party-notices.txt beside the connect screen's files, where the
// link at the foot of that screen opens it. It runs last in each app's build, over what the build has put into the app:
//
//   node build-notices.mjs android   the core's bundle, the interface, the connect screen's QR decoder, Capacitor and
//                                    the libraries the APK links, which Gradle lists (linkedLibraries in
//                                    android/app/build.gradle; see gradle.mjs)
//   node build-notices.mjs ios       the same bundles and Capacitor, all that the Xcode project links beside the app's
//                                    own code
//
// Each bundle's list of what it is made of is in the app beside it (build-core.mjs, build-ios-core.mjs,
// build-client.mjs, ../scripts/build-qr-decoder.mjs). A bundle that is not in the app yet, as when `sync:ios` runs first,
// gets no entries, and the release checks refuse such an app.
// The repository's own script writes the text (scripts/third-party-notices.mjs) and ends the build with the name of a
// package whose terms it cannot tell. This project imports nothing from the root's workspace: it only runs the script.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const app = process.argv[2];
if (app !== "android" && app !== "ios") {
  console.error("Usage: node build-notices.mjs android|ios");
  process.exit(1);
}

/** Where each app keeps the connect screen, the core's bundle and the interface with its list. */
const place = {
  android: { name: "Android", assets: "android/app/src/main/assets", client: "client", list: "client-modules.json" },
  ios: { name: "iPhone", assets: "ios/App/App", client: "interface/files", list: "interface/modules.json" },
}[app];
const assets = join(here, place.assets);
const connect = join(assets, "public");
if (!existsSync(join(connect, "index.html"))) {
  throw new Error(`The connect screen is not in ${connect}: run \`cap sync ${app}\` first (the app's build does)`);
}

const args = ["--app", place.name, "--out", join(connect, "third-party-notices.txt")];
/** @param {string} flag @param {string} held a file the app has when it holds the bundle @param {string} list */
const bundle = (flag, held, list) => {
  if (!existsSync(held)) return;
  if (!existsSync(list))
    throw new Error(`${held} is in the app without ${list}, the list of what it holds: build it again`);
  args.push(flag, list);
};
bundle("--core", join(assets, "core/web-core/core-entry.js"), join(assets, "core/web-core/modules.json"));
bundle("--interface", join(assets, place.client, "index.html"), join(assets, place.list));
bundle("--connect", join(connect, "qr-decoder.js"), join(connect, "qr-decoder-modules.json"));

/** The Swift packages the Xcode project links, by the folder of the product's code. @returns {string[]} */
function swiftProjects() {
  const project = readFileSync(join(here, "ios/App/App.xcodeproj/project.pbxproj"), "utf8");
  if (project.includes("XCRemoteSwiftPackageReference")) {
    throw new Error(
      "The Xcode project links a package from the network: give build-notices.mjs a way to read its licence",
    );
  }
  const folders = [];
  for (const [, reference] of project.matchAll(
    /isa = XCLocalSwiftPackageReference;\s*relativePath = "?([^";]+)"?;/gu,
  )) {
    const folder = join(here, "ios/App", String(reference));
    const manifest = readFileSync(join(folder, "Package.swift"), "utf8").replace(/^\s*\/\/.*$/gmu, "");
    const packages = new Map();
    for (const [, dependency] of manifest.matchAll(/\.package\(([^)]*)\)/gu)) {
      const [, name] = /name:\s*"([^"]+)"/u.exec(String(dependency)) ?? [];
      const [, path] = /path:\s*"([^"]+)"/u.exec(String(dependency)) ?? [];
      if (!name || !path) throw new Error(`${reference}/Package.swift links ${dependency}, which is no folder here`);
      packages.set(name, realpathSync(join(folder, path)));
    }
    for (const [, product, from] of manifest.matchAll(/\.product\(name:\s*"([^"]+)",\s*package:\s*"([^"]+)"\)/gu)) {
      const code = join(packages.get(from), "Sources", String(product));
      folders.push(existsSync(code) ? code : packages.get(from));
    }
  }
  return folders;
}

let native = join(here, "android/app/build/linked-libraries.json");
if (app === "android") {
  const { gradle } = await import("./gradle.mjs");
  gradle("-q", ":app:linkedLibraries");
} else {
  native = join(here, "ios/linked-packages.json");
  writeFileSync(native, `${JSON.stringify({ projects: swiftProjects() })}\n`);
}
execFileSync(process.execPath, [join(root, "scripts/third-party-notices.mjs"), ...args, "--native", native], {
  cwd: root,
  stdio: "inherit",
});
