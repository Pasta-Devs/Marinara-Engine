import { logger } from "../lib/logger.js";
import {
  createFileNativeDB,
  type FileNativeDB,
  type FileNativeStoreController,
  type FileStoreStats,
} from "./file-backed-store.js";

type DbCleanup = () => void | Promise<void>;

let dbPromise: Promise<DB> | null = null;
let dbCleanup: DbCleanup | null = null;
let fileStore: FileNativeStoreController | null = null;

async function createStorage(): Promise<DB> {
  const db = await createFileNativeDB();
  fileStore = db._fileStore;
  dbCleanup = async () => {
    await fileStore?.close();
    fileStore = null;
  };
  return db;
}

export async function getDB() {
  if (!dbPromise) {
    dbPromise = createStorage();
  }
  return dbPromise;
}

/** Cheap in-memory counters for diagnostics; null before storage opens or after it closes. */
export function getFileStoreStats(): FileStoreStats | null {
  return fileStore?.getStorageStats?.() ?? null;
}

/** Sorted distinct table names quarantined at start-up; empty before storage opens or when clean. */
export function getFileStoreQuarantinedTables(): string[] {
  const entries = fileStore?.getQuarantinedTables?.() ?? [];
  return [...new Set(entries.map((entry) => entry.table))].sort();
}

export async function flushDB() {
  await fileStore?.flush();
}

export async function closeDB() {
  const activePromise = dbPromise;
  if (!activePromise) {
    return;
  }

  dbPromise = null;

  try {
    await activePromise;
  } catch (err) {
    logger.error(err, "[db] Failed to initialize database before shutdown");
    dbCleanup = null;
    return;
  }

  const cleanup = dbCleanup;
  dbCleanup = null;
  if (!cleanup) {
    return;
  }

  try {
    await cleanup();
  } catch (err) {
    logger.error(err, "[db] Failed to close database");
  }
}

export type DB = FileNativeDB;

// Both hosts' start-up decorates the app with the store (openCore() in core-startup.ts), and routes and services read
// it as `app.db`. Declared beside the store's type, so every type check that reaches one of them knows it.
declare module "fastify" {
  interface FastifyInstance {
    db: DB;
  }
}
