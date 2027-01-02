// The timings of startup-history.mjs inside the phone build: the test bed serves this module to the core's worker in
// place of the core bundle, which it loads and passes on (core-entry-built.js). It times the app's storage calls, the
// text decoder and JSON.parse, so the store needs no timing code, and leaves what it recorded in
// globalThis.startupHistory. Not for use on its own.
//
// How the store's start-up shows in them (platform-web/file-table-disk.ts, platform/file-table-disk.ts): the file layer
// lists the data folder once; the store has every file of the tables it keeps in memory read, walks the storage
// folder in memory, decodes manifest.json, and then has each `messages` file and its .bak read, decodes and parses the
// first of the two, and files its ids before it asks for the next. With the index an earlier start kept
// (platform/message-index-cache.ts), which it has read beside the first files, it decodes and parses that instead and
// files every id at once.
const now = () => performance.now();
const MESSAGES = /^storage\/tables\/messages\/[^./][^/]*\.json(\.bak)?$/u;
const KEPT_INDEX = "storage/message-index-cache.json";
const TABLE = /^storage\/tables\/([^/]+)\//u;

const record = {
  /** Since 1970, for the clock the tool keeps. */
  workerBegan: performance.timeOrigin,
  listMs: 0,
  listingMs: 0,
  files: 0,
  /** From the first message file asked for to the last one's ids filed. */
  harvestMs: 0,
  relayMs: 0,
  backupRelayMs: 0,
  keptIndexRelayMs: 0,
  decodeMs: 0,
  parseMs: 0,
  indexMs: 0,
  parsed: 0,
  /** Every storage call by name, and the reads of each table's files. */
  calls: {},
  reads: {},
  /** The core's own ready line, and when it came. */
  timeline: null,
  readyMs: 0,
};
globalThis.startupHistory = record;

let shards = 0;
let decoded = 0;
let harvestBegan = 0;
/** The kept index's size once it is read, until it is decoded. */
let keptIndexBytes = 0;
let shardText = null;
/** When the listing's or the walk's own work began, until something else ends it. */
let listed = 0;
let tablesRead = 0;
let walked = false;
let indexBegan = 0;

function endListing() {
  if (listed) record.listingMs += now() - listed;
  listed = 0;
}
function endIndex() {
  if (!indexBegan) return;
  const at = now();
  record.indexMs += at - indexBegan;
  record.harvestMs = at - harvestBegan;
  indexBegan = 0;
}

const { decode } = TextDecoder.prototype;
TextDecoder.prototype.decode = function (...args) {
  endIndex();
  const began = now();
  if (tablesRead && !walked) {
    walked = true;
    record.listingMs += began - tablesRead;
  }
  const text = decode.apply(this, args);
  if (keptIndexBytes && args[0]?.byteLength === keptIndexBytes) {
    keptIndexBytes = 0;
    // From here on a `messages` file that is read is a chat's that was opened.
    shards = 0;
    harvestBegan = began;
    record.decodeMs = now() - began;
    shardText = text;
  } else if (harvestBegan && decoded < shards) {
    decoded += 1;
    record.decodeMs += now() - began;
    shardText = text;
  }
  return text;
};
const { parse } = JSON;
JSON.parse = function (text, reviver) {
  if (shardText === null || text !== shardText) return parse(text, reviver);
  shardText = null;
  const began = now();
  const value = parse(text, reviver);
  indexBegan = now();
  record.parseMs += indexBegan - began;
  if (shards) record.parsed += 1;
  // The store files the ids in the same stretch and then waits for the next file, which lets this run. After the last
  // file it goes on to the next table's, whose decoding ends the stretch.
  queueMicrotask(endIndex);
  return value;
};
// The start-up timeline (lib/startup-timeline.ts), as the core logs it once it is ready.
const { info } = console;
console.info = (...args) => {
  if (!record.timeline) {
    record.timeline = args.find((value) => value?.event === "startup.ready") ?? null;
    record.readyMs = now();
  }
  info.apply(console, args);
};

// Named apart from the bundle's own address, which this module has.
const core = await import("./core-entry-built.js");
export const { provideHostSettings, provideHostHttp, provideShippedFiles, provideScriptWorker } = core;

export async function openDeviceFiles(files, folder) {
  const timed = {};
  for (const [op, call] of Object.entries(files)) {
    timed[op] = async (...args) => {
      endListing();
      const [path] = args;
      const message = op === "read" && MESSAGES.exec(path);
      const began = now();
      if (message) harvestBegan ||= began;
      const answer = await call(...args);
      const ended = now();
      const ms = ended - began;
      const calls = (record.calls[op] ??= { calls: 0, ms: 0 });
      calls.calls += 1;
      calls.ms += ms;
      if (op === "list") {
        record.files = answer.length;
        record.listMs = ms;
        record.listingMs += ms;
        shards = answer.filter(({ path }) => MESSAGES.test(path) && !path.endsWith(".bak")).length;
        listed = ended;
      }
      if (op !== "read") return answer;
      if (path === KEPT_INDEX) {
        keptIndexBytes = answer.byteLength;
        record.keptIndexRelayMs = ms;
      }
      if (message && record.parsed < shards) record[message[1] ? "backupRelayMs" : "relayMs"] += ms;
      const table = TABLE.exec(path)?.[1];
      if (table && !(message && record.parsed < shards)) {
        const name = message ? "messages, chats opened" : table;
        const reads = (record.reads[name] ??= { files: 0, readMs: 0 });
        reads.files += 1;
        reads.readMs += ms;
        if (!harvestBegan) tablesRead = ended;
      }
      return answer;
    };
  }
  await core.openDeviceFiles(timed, folder);
  endListing();
}

export const startCore = () => core.startCore();
