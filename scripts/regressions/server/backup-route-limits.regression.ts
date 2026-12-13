// Automatic backup limits: the capped omission history and failure reporting that survives a failing settings write.
// Calls the service with a test store because these need a failing write to reach. The 2 GiB profile ZIP limits belong
// to the ZIP writer, and automatic-backup-retention tests them there.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = await mkdtemp(join(tmpdir(), "marinara-backup-limits-"));
process.env.DATA_DIR = dataDir;

const { createAutomaticBackupService, serializeAutomaticBackupSettings } =
  await import("../../../packages/server/src/services/backup/automatic-backups.js");
const { appSettings } = await import("../../../packages/server/src/db/schema/index.js");

const storedSettings = {
  enabled: true,
  frequency: "daily" as const,
  retentionCount: 1,
  lastBackupAt: null,
  lastError: null,
  lastOmittedEntries: [] as string[],
};

try {
  const manyEntries = serializeAutomaticBackupSettings({
    ...storedSettings,
    lastOmittedEntries: Array.from({ length: 1_001 }, (_, index) => `missing-${index}`),
  });
  assert.equal(
    JSON.parse(manyEntries).lastOmittedEntries.length,
    1_000,
    "the stored omission history keeps at most 1,000 entries",
  );
  const oversizedEntry = serializeAutomaticBackupSettings({
    ...storedSettings,
    lastOmittedEntries: ["x".repeat(256 * 1024 + 1)],
  });
  assert.deepEqual(
    JSON.parse(oversizedEntry).lastOmittedEntries,
    [],
    "the stored omission history drops entries past its byte cap",
  );

  // A store whose settings are readable and whose every write fails. The backup itself reads another table, which this
  // store refuses, so the run fails before it starts; saving that failure then fails too.
  let settingsWrites = 0;
  const failingStore = {
    select: () => ({
      from: (table: unknown) => {
        if (table !== appSettings) throw new Error("the test store only holds settings");
        return { where: async () => [{ value: JSON.stringify(storedSettings) }] };
      },
    }),
    update: () => ({
      set: () => ({
        where: async () => {
          settingsWrites += 1;
          throw new Error("the settings store is read-only");
        },
      }),
    }),
    insert: () => ({
      values: async () => {
        settingsWrites += 1;
        throw new Error("the settings store is read-only");
      },
    }),
  };
  const service = createAutomaticBackupService(
    failingStore as unknown as Parameters<typeof createAutomaticBackupService>[0],
  );
  await service.runIfDue(true);
  assert.equal(
    settingsWrites,
    1,
    "a failed backup attempts to record its failure and settles when that write fails too",
  );
} finally {
  await rm(dataDir, { recursive: true, force: true });
}

console.log("Automatic backup limits regression passed.");
