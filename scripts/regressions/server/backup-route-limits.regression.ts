// Automatic backup limits: the capped omission history and failure reporting that survives a failing settings write.
// Reads the service source because these need a failing store to reach. The 2 GiB profile ZIP limits belong to the ZIP
// writer, and automatic-backup-retention tests them there.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const automaticBackupsSource = readFileSync(
  new URL("../../../packages/server/src/services/backup/automatic-backups.ts", import.meta.url),
  "utf8",
);
assert.match(
  automaticBackupsSource,
  /lastOmittedEntries: limitAutomaticBackupOmissionHistory\(settings\.lastOmittedEntries\)/u,
);
assert.match(
  automaticBackupsSource,
  /catch \(error\) \{\s*const message = getBackupErrorMessage[\s\S]*try \{[\s\S]*await saveSettings[\s\S]*catch \(settingsError\)[\s\S]*Could not persist the automatic backup failure state/u,
  "automatic-backup error reporting must not reject when its settings write also fails",
);
