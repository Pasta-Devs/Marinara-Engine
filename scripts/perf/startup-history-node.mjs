// The timings of startup-history.mjs inside the server on Node: loaded before the server (node --import), it times the
// store's own file calls and JSON.parse, so the store needs no timing code. It answers one message from its parent with
// what it recorded. Not for use on its own.
//
// How the store's start-up shows in its file calls (platform/file-table-disk.ts): it walks the storage folder to set
// private modes, reads manifest.json, lists every table's folder for the layout migration, and then loads table after
// table, `messages` first, each load beginning with the listing of the table's folder.
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, dirname, join, resolve } from "node:path";

const storage = join(resolve(process.env.DATA_DIR), "storage");
const tables = join(storage, "tables");
/** What an earlier start kept of the `messages` files (platform/message-index-cache.ts), read in their place. */
const keptIndex = join(storage, "message-index-cache.json");
const { readdirSync, readFileSync } = fs;
const { parse } = JSON;
const now = () => performance.now();

/** `listingMs`: the walk and the folder listings. `loads`: each table's load. `reads`: its files' reads and parses. */
const record = { listingMs: 0, loads: {}, reads: {} };
let walkBegan = 0;
let walked = false;
/** The table being loaded: its load ends when the next one's begins, or when the loop over the tables ends. */
let loading = null;
/** Whether the ids of every message are in: a chat's messages read after that were asked for by something in start-up. */
let indexed = false;
/** The last table file read, until it is parsed. */
let lastRead = null;

function endLoad(at) {
  // The migration lists each folder too, before the load does, whose time then replaces that.
  if (loading) record.loads[loading.table] = at - loading.began;
  if (loading?.table === "messages" && record.reads.messages) indexed = true;
  loading = null;
}

fs.readdirSync = function (path, ...rest) {
  const began = now();
  if (!walked) {
    if (path === storage && !walkBegan) walkBegan = began;
    return readdirSync(path, ...rest);
  }
  if (dirname(String(path)) !== tables) return readdirSync(path, ...rest);
  endLoad(began);
  try {
    return readdirSync(path, ...rest);
  } finally {
    const ended = now();
    record.listingMs += ended - began;
    loading = { table: basename(path), began: ended };
    const own = loading;
    queueMicrotask(() => loading === own && endLoad(now()));
  }
};

fs.readFileSync = function (path, ...rest) {
  if (typeof path !== "string" || !path.startsWith(storage)) return readFileSync(path, ...rest);
  const began = now();
  if (walkBegan && !walked && path === join(storage, "manifest.json")) {
    walked = true;
    record.listingMs += began - walkBegan;
  }
  const text = readFileSync(path, ...rest);
  if (path === keptIndex || dirname(dirname(path)) === tables) {
    const table = path === keptIndex ? "messages" : basename(dirname(path));
    const name = table === "messages" && indexed ? "messages, chats opened" : table;
    const reads = (record.reads[name] ??= { files: 0, readMs: 0, parseMs: 0 });
    if (path !== keptIndex) reads.files += 1;
    reads.readMs += now() - began;
    lastRead = { text, reads };
  }
  return text;
};

JSON.parse = function (text, reviver) {
  if (!lastRead || text !== lastRead.text) return parse(text, reviver);
  const { reads } = lastRead;
  lastRead = null;
  const began = now();
  try {
    return parse(text, reviver);
  } finally {
    reads.parseMs += now() - began;
  }
};
syncBuiltinESMExports();

process.on("message", (message) => {
  if (message?.type === "startup-history") process.send({ type: "startup-history", record });
});
