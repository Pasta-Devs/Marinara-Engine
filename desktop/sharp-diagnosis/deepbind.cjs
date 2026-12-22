// Loads sharp's native add-on with RTLD_DEEPBIND before anything requires sharp. DEEPBIND_FROM names a folder whose
// node_modules holds sharp. The add-on and the libvips it brings then look up their own symbols (GLib's included)
// before the process's, so they use libvips's GLib, not the system's that Electron loaded.
const Module = require("node:module");
const { readdirSync } = require("node:fs");
const { constants } = require("node:os");
const { dirname, join } = require("node:path");
const sharpEntry = Module.createRequire(join(process.env.DEEPBIND_FROM, "x.js")).resolve("sharp");
const index = Module.createRequire(sharpEntry).resolve(`@img/sharp-${process.platform}-${process.arch}/sharp.node`);
const lib = join(dirname(index), "lib");
const addon = join(
  lib,
  readdirSync(lib).find((name) => name.endsWith(".node")),
);
const mod = new Module(addon);
mod.filename = addon;
process.dlopen(mod, addon, constants.dlopen.RTLD_NOW | constants.dlopen.RTLD_DEEPBIND);
mod.loaded = true;
require.cache[addon] = mod;
