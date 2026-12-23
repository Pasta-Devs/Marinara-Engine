import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const REPOSITORY = resolve(import.meta.dirname, "../../..");
/** Vite's empty module, and vite.config.ts's own stub for a build without the service worker. */
const NOTHING_FOREIGN = /^(?:__vite-browser-external|virtual:pwa-register$)/u;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']([^"')]+)["']/gu;

/** The folder of the npm package a stylesheet in `folder` imports from, or null. */
function packageFolder(name, folder) {
  const found = join(folder, "node_modules", ...name.split("/").slice(0, name.startsWith("@") ? 2 : 1));
  if (existsSync(found)) return realpathSync(found);
  return folder === dirname(folder) ? null : packageFolder(name, dirname(folder));
}

/** Adds what a stylesheet imports to `held`: the CSS build inlines those files, so no chunk or asset names them. */
function addCssImports(file, held) {
  for (const [, name] of readFileSync(file, "utf8").matchAll(CSS_IMPORT)) {
    const found = name.startsWith(".") ? resolve(dirname(file), name) : packageFolder(name, dirname(file));
    if (!found || held.has(found)) continue;
    held.add(found);
    if (name.startsWith(".")) addCssImports(found, held);
  }
}

/**
 * Writes .vite/modules.json beside Vite's own manifest: every file whose code, styles or picture is in the build,
 * relative to the repository ("/" paths), and the build tools' helper modules by their id. The phone apps write their
 * third-party notices from it (scripts/third-party-notices.mjs). The server serves no dot folder.
 */
export function listModules() {
  let root;
  return {
    name: "list-modules",
    apply: "build",
    configResolved(config) {
      root = config.root;
    },
    generateBundle(_options, bundle) {
      const held = new Set();
      for (const item of Object.values(bundle)) {
        for (const id of item.type === "chunk" ? Object.keys(item.modules) : item.originalFileNames) {
          const path = id.replace(/^\0/u, "").replace(/\?.*$/u, "");
          if (NOTHING_FOREIGN.test(path)) continue;
          const file = isAbsolute(path) ? path : resolve(root, path);
          const exists = existsSync(file);
          held.add(exists ? file : path);
          if (exists && path.endsWith(".css")) addCssImports(file, held);
        }
      }
      const names = [...held].map((path) =>
        existsSync(path) ? relative(REPOSITORY, path).split(sep).join("/") : path,
      );
      this.emitFile({
        type: "asset",
        fileName: ".vite/modules.json",
        source: `${JSON.stringify(names.sort(), null, 1)}\n`,
      });
    },
  };
}
