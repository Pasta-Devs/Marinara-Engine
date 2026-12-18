// Disk paths as this host spells them (#10605): node:path's functions, so on Windows "\" also separates parts and "C:"
// names a drive, and fileURLToPath for a file found from a module's own place. Logic that builds, splits or compares a
// disk path, or reads the name or extension of one, imports them from here; a native build supplies the same names.
// File names, store paths and archive entry names that always use "/" take utils/posix-path.ts instead.
export {
  basename,
  delimiter,
  dirname,
  extname,
  isAbsolute,
  join,
  parse,
  relative,
  resolve,
  sep,
  win32,
} from "node:path";
export { fileURLToPath } from "node:url";
