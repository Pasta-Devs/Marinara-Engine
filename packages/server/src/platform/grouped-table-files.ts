// The grouped layout of a package table that opted in (#12231): its rows live in GROUP_COUNT append-only files,
// each with a `.bak` of the same content, instead of one file per row. file-table-disk.ts decides when a table is
// grouped and drives the conversion. This module only reads and writes the group files and the layout marker.
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { ShardFilesNotReadyError } from "../db/shard-file-wait.js";
import { logger } from "../lib/logger.js";
import { isRecord } from "../utils/large-json.js";
import { crc32Buffer } from "../utils/crc32.js";
import { drain, UNASSIGNED_SHARD_KEY, type Row } from "../db/file-table-rows.js";
import {
  atomicWriteFile,
  lostWrite,
  warnFlushFailure,
  preserveMalformedRowSourceSync,
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
  type QuarantinedStorageTable,
} from "./durable-file.js";

/** On disk contract, with the hash in rowGroup: changing either moves rows between files. */
export const GROUP_COUNT = 32;
/** A file is rewritten from memory rather than grown past twice its live rows, or this for a small one. */
const GROUP_FLOOR_BYTES = 64 * 1024;
const GROUP_WRITES_AT_ONCE = 8;
const LINES_PER_STEP = 100;

/** Present (either copy) once the group files are the truth. No name here may look like a row file (`*.json`). */
export const LAYOUT_MARKER = "layout.marker";
export const LAYOUT_MARKER_FILES = [LAYOUT_MARKER, `${LAYOUT_MARKER}.bak`];
/** Present while group files are being written from row files, so that alone they are not taken for the truth. */
export const CONVERSION_FILE = "layout.converting";
export const GROUP_FILE_NAME = /^group_\d{4}\.jsonl(\.bak)?$/;
export const groupFileName = (group: number) => `group_${String(group).padStart(4, "0")}.jsonl`;

/** Rows without a text key of their own stay in `orphaned-rows.json`, written whole. */
export const isGroupKey = (key: unknown): key is string =>
  typeof key === "string" && key !== "" && key !== UNASSIGNED_SHARD_KEY;

/** FNV-1a over the key's UTF-16 code units, modulo GROUP_COUNT. */
export function rowGroup(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index += 1) hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193);
  return (hash >>> 0) % GROUP_COUNT;
}

/** A rewritten file's first line: complete up to record `upTo` once the `rest` bytes after it are all there. */
type Header = { upTo: number; rest: number };
type Line = { n: number; k: string; r?: Row };
type ReadLine = Line & { bytes: number };
type ReadFile = {
  path: string;
  size: number;
  lines: ReadLine[];
  upTo: number;
  maxN: number;
  bad: number;
  torn: boolean;
  /** Everything its last rewrite put there is still there. */
  whole: boolean;
  /** Why the file could not be read at all. */
  error?: unknown;
};
/** What the file holds for one key: the number of its newest record and that line's size. */
type Kept = { n: number; bytes: number };
type Group = { size: number; live: number; rows: Map<string, Kept>; rewrite: boolean };

const crcHex = (bytes: Buffer) => crc32Buffer(bytes).toString(16).padStart(8, "0");

function encodeLine(record: Line | Header, padding = ""): Buffer {
  const json = Buffer.from(JSON.stringify(record) + padding);
  return Buffer.concat([Buffer.from(`${crcHex(json)}\t`), json, Buffer.from("\n")]);
}

function decodeLine(bytes: Buffer): Line | Header | null {
  if (bytes[8] !== 9 || bytes.toString("latin1", 0, 8) !== crcHex(bytes.subarray(9))) return null;
  try {
    const value = JSON.parse(bytes.toString("utf8", 9)) as Record<string, unknown>;
    if (typeof value.upTo === "number") return { upTo: value.upTo, rest: Number(value.rest) };
    if (typeof value.n !== "number" || !isGroupKey(value.k)) return null;
    return isRecord(value.r) ? { n: value.n, k: value.k, r: value.r as Row } : { n: value.n, k: value.k };
  } catch {
    return null;
  }
}

/** Null for a missing file. Decoded line by line, so no file needs one string of its own size. */
function* readGroupFile(path: string): Generator<void, ReadFile | null> {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    if (error instanceof ShardFilesNotReadyError) throw error;
    // An unreadable copy counts as damaged, so the other one is read.
    return { path, size: -1, lines: [], upTo: 0, maxN: 0, bad: 1, torn: false, whole: false, error };
  }
  const file: ReadFile = { path, size: bytes.length, lines: [], upTo: 0, maxN: 0, bad: 0, torn: false, whole: false };
  // Where the bytes of the last rewrite end.
  let snapshotEnd = 0;
  for (let start = 0, count = 1; start < bytes.length; count += 1) {
    if (count % LINES_PER_STEP === 0) yield;
    const newline = bytes.indexOf(10, start);
    const end = newline < 0 ? bytes.length : newline;
    const line = decodeLine(bytes.subarray(start, end));
    // A last line cut short is an append that never finished: not damage, but nothing may be appended after it.
    if (newline < 0) file.torn = true;
    // Also an end of zero bytes, which has the length but not the rows.
    if (!line && start < snapshotEnd) file.whole = false;
    if (!line) {
      if (newline >= 0) file.bad += 1;
    } else if ("upTo" in line) {
      file.upTo = line.upTo;
      snapshotEnd = end + 1 + line.rest;
      file.whole = bytes.length >= snapshotEnd;
      file.maxN = Math.max(file.maxN, line.upTo);
    } else {
      file.lines.push({ ...line, bytes: end - start + 1 });
      file.maxN = Math.max(file.maxN, line.n);
    }
    start = end + 1;
  }
  return file;
}

function sizeOf(path: string): number | null {
  try {
    return statSync(path).size;
  } catch {
    return null;
  }
}

/** The `.bak` is read only when the primary alone can't be trusted: missing, damaged, cut, or not the same size. */
const needsBackup = (primary: ReadFile | null, backup: string) =>
  !primary || primary.bad > 0 || primary.torn || !primary.whole || sizeOf(backup) !== primary.size;

export class GroupedTableFiles {
  private groups = new Map<number, Group>();
  /** A load or a failed write left a group that the next save writes whole. */
  get needsRewrite() {
    return [...this.groups.values()].some((group) => group.rewrite);
  }

  /** The newest record number given out. */
  private counter = 0;

  constructor(
    readonly dir: string,
    private readonly table: string,
    private readonly primaryKey: string,
    private readonly beforeWrite?: (label: string, content: string) => void | Promise<void>,
  ) {}

  private path(group: number) {
    return join(this.dir, groupFileName(group));
  }

  /** The `.bak` names load() will read, for a host that has to fetch a file before reading it. */
  backupsNeeded(): string[] {
    const names: string[] = [];
    for (let group = 0; group < GROUP_COUNT; group += 1) {
      const path = this.path(group);
      if (sizeOf(`${path}.bak`) !== null && needsBackup(drain(readGroupFile(path)), `${path}.bak`)) {
        names.push(`${groupFileName(group)}.bak`);
      }
    }
    return names;
  }

  *load(quarantined: QuarantinedStorageTable[]): Generator<void, Row[]> {
    const rows: Row[] = [];
    this.groups.clear();
    for (let index = 0; index < GROUP_COUNT; index += 1) {
      const path = this.path(index);
      yield;
      const primary = yield* readGroupFile(path);
      const wantsBackup = needsBackup(primary, `${path}.bak`);
      const backup = wantsBackup ? yield* readGroupFile(`${path}.bak`) : null;
      const files = [primary, backup].filter((file): file is ReadFile => file !== null);
      if (files.length === 0) continue;
      // A copy that can't be read may be the only whole one: nothing is written over it while the other is damaged.
      const unread = files.find((file) => file.error);
      if (unread && files.every((file) => file.bad > 0 || !file.whole)) throw unread.error;

      // A rewritten file is complete up to `upTo`: what only an older copy still says from before then was
      // dropped on purpose (a delete leaves no record behind). Kept when the newer file is damaged.
      const upTo = Math.max(...files.map((file) => file.upTo));
      const complete = files.some((file) => file.upTo === upTo && file.whole);
      if (!complete && files.some((file) => !file.whole && !file.error)) {
        logger.warn("[file-storage] %s is cut short and no other copy completes it; rows may be missing.", path);
      }
      const newest = new Map<string, ReadLine>();
      for (const file of files) {
        for (const line of file.lines) {
          if (complete && file.upTo < upTo && line.n <= upTo) continue;
          const held = newest.get(line.k);
          if (!held || line.n > held.n) newest.set(line.k, line);
        }
        this.counter = Math.max(this.counter, file.maxN);
      }

      for (const file of files) {
        if (file.bad === 0) continue;
        if (file.error) {
          logger.warn(file.error, "[file-storage] Couldn't read %s; using its other copy.", file.path);
          continue;
        }
        const other = files.find((candidate) => candidate !== file);
        const replaceable =
          !!other && other.bad === 0 && other.whole && other.maxN >= file.maxN && other.upTo >= file.upTo;
        const kept = replaceable ? [] : preserveMalformedRowSourceSync(file.path, this.table);
        if (kept.length > 0) quarantined.push({ table: this.table, files: kept });
        logger.warn(
          { table: this.table, file: file.path, lines: file.bad, preservedFiles: kept.map((entry) => entry.to) },
          "[file-storage] Skipped damaged lines in a package table file.",
        );
      }

      const group: Group = { size: primary?.size ?? 0, live: 0, rows: new Map(), rewrite: wantsBackup };
      for (const [key, { n, r, bytes }] of newest) {
        if (!r) continue;
        group.rows.set(key, { n, bytes });
        group.live += bytes;
        rows.push(r);
      }
      this.groups.set(index, group);
    }
    return rows;
  }

  private rowsByGroup(rows: readonly Row[], wanted: ReadonlyMap<number, unknown> | null) {
    const members = new Map<number, Map<string, Row>>();
    for (const row of rows) {
      const key = row[this.primaryKey];
      if (!isGroupKey(key)) continue;
      const group = rowGroup(key);
      if (wanted && !wanted.has(group)) continue;
      let held = members.get(group);
      if (!held) members.set(group, (held = new Map()));
      held.set(key, row);
    }
    return members;
  }

  /** Every group from `rows`, empty ones too. `proceed` runs before each file and answers false to stop. */
  async writeAll(rows: readonly Row[], proceed: () => Promise<boolean>): Promise<boolean> {
    const members = this.rowsByGroup(rows, null);
    for (let group = 0; group < GROUP_COUNT; group += 1) {
      if (!(await proceed())) return false;
      await this.rewrite(group, members.get(group) ?? new Map(), new Set());
    }
    return true;
  }

  /**
   * Saves the rows of `keys`, a key without a row as deleted. Each key leaves `keys` once both copies of its
   * file hold it, so a later failure does not write it again.
   */
  async save(rows: readonly Row[], keys: Set<string>): Promise<void> {
    const touched = new Map<number, Set<string>>();
    for (const key of keys) {
      if (!isGroupKey(key)) continue;
      const group = rowGroup(key);
      let held = touched.get(group);
      if (!held) touched.set(group, (held = new Set()));
      held.add(key);
    }
    for (const [index, group] of this.groups) if (group.rewrite && !touched.has(index)) touched.set(index, new Set());
    if (touched.size === 0) return;
    const members = this.rowsByGroup(rows, touched);
    const waiting = [...touched];
    const failures: unknown[] = [];
    const writer = async () => {
      for (let next = waiting.pop(); next; next = waiting.pop()) {
        const [index, dirty] = next;
        try {
          await this.saveGroup(index, members.get(index) ?? new Map(), dirty);
          for (const key of dirty) keys.delete(key);
        } catch (error) {
          failures.push(error);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(GROUP_WRITES_AT_ONCE, waiting.length) }, writer));
    if (failures.length > 0) throw failures[0];
  }

  private async saveGroup(index: number, rows: Map<string, Row>, dirty: Set<string>): Promise<void> {
    const group = this.groups.get(index);
    if (!group || group.rewrite) return this.rewrite(index, rows, dirty);
    const lines: Buffer[] = [];
    const changes: Array<[string, Kept | null]> = [];
    let live = group.live;
    for (const key of dirty) {
      const row = rows.get(key);
      const held = group.rows.get(key);
      if (!row && !held) continue;
      const n = ++this.counter;
      const line = encodeLine(row ? { n, k: key, r: row } : { n, k: key });
      lines.push(line);
      changes.push([key, row ? { n, bytes: line.length } : null]);
      live += (row ? line.length : 0) - (held?.bytes ?? 0);
    }
    if (lines.length === 0) return;
    const data = Buffer.concat(lines);
    if (group.size + data.length > Math.max(GROUP_FLOOR_BYTES, 2 * live)) return this.rewrite(index, rows, dirty);
    const name = groupFileName(index);
    try {
      // The second copy is touched only after the first is synced, so at most one of them can be torn.
      for (const copy of [name, `${name}.bak`]) await this.append(copy, group.size, data);
    } catch (error) {
      // What the file holds now is unknown, and a sync that failed once can't be trusted later.
      group.rewrite = true;
      throw error;
    }
    group.size += data.length;
    group.live = live;
    for (const [key, kept] of changes) {
      if (kept) group.rows.set(key, kept);
      else group.rows.delete(key);
    }
  }

  private async append(name: string, position: number, data: Buffer): Promise<void> {
    await this.beforeWrite?.(`${this.table}/${name}:append`, data.toString());
    // Not the "a" flag: Windows refuses to sync a handle opened that way.
    const handle = await open(join(this.dir, name), "r+", PRIVATE_FILE_MODE);
    try {
      for (let done = 0; done < data.length;) {
        done += (await handle.write(data, done, data.length - done, position + done)).bytesWritten;
      }
      await this.beforeWrite?.(`${this.table}/${name}:sync`, "");
      // As flushFile does: only a disk that lost the write fails it. Some file systems have no fsync.
      await handle.sync().catch((error: unknown) => {
        if (lostWrite(error)) throw error;
        warnFlushFailure("file", join(this.dir, name), error);
      });
    } finally {
      await handle.close();
    }
  }

  private async rewrite(index: number, rows: Map<string, Row>, dirty: Set<string>): Promise<void> {
    const before = this.groups.get(index);
    const kept = new Map<string, Kept>();
    const lines: Buffer[] = [];
    let live = 0;
    for (const [key, row] of rows) {
      // An unchanged row keeps its number, so either copy of an older rewrite agrees on it.
      const n = (dirty.has(key) ? undefined : before?.rows.get(key)?.n) ?? ++this.counter;
      const line = encodeLine({ n, k: key, r: row });
      lines.push(line);
      kept.set(key, { n, bytes: line.length });
      live += line.length;
    }
    const name = groupFileName(index);
    const bytes = lines.reduce((sum, line) => sum + line.length, 0);
    // A rewrite that stops between the two copies must leave them different sizes, or the .bak is never read again.
    // A number of its own, also for a rewrite that only drops rows: the older copy must count as older.
    const header = { upTo: ++this.counter, rest: bytes };
    let first = encodeLine(header);
    if (sizeOf(join(this.dir, `${name}.bak`)) === first.length + bytes) first = encodeLine(header, " ");
    lines.unshift(first);
    const text = Buffer.concat(lines).toString();
    const group: Group = { size: Buffer.byteLength(text), live, rows: kept, rewrite: false };
    mkdirSync(this.dir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    try {
      for (const copy of [name, `${name}.bak`]) {
        await this.beforeWrite?.(`${this.table}/${copy}:rewrite`, text);
        await atomicWriteFile(join(this.dir, copy), text, { refreshBackup: false, requireFlush: true });
      }
    } catch (error) {
      if (before) before.rewrite = true;
      throw error;
    }
    this.groups.set(index, group);
  }

  async writeMarker(): Promise<void> {
    mkdirSync(this.dir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    const content = JSON.stringify({ format: 14, groups: GROUP_COUNT });
    for (const name of LAYOUT_MARKER_FILES) {
      await this.beforeWrite?.(`${this.table}/${name}:rewrite`, content);
      await atomicWriteFile(join(this.dir, name), content, { refreshBackup: false, requireFlush: true });
    }
  }
}
