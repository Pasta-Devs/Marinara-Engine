import assert from "node:assert/strict";
import {
  noodleAccountSchedulerPatchSchema,
  noodleAutoPostingSettingsSchema,
} from "../../../packages/shared/src/schemas/noodle.schema.js";
import { normalizeScheduler } from "../../../packages/server/src/services/storage/noodle.storage.js";

assert.deepEqual(noodleAutoPostingSettingsSchema.parse({}), { enabled: false, imagesEnabled: false });
assert.deepEqual(normalizeScheduler({}).autoPosting, { enabled: false, imagesEnabled: false });
assert.deepEqual(
  normalizeScheduler({ autoPosting: { enabled: true, imagesEnabled: true, intensity: 6, nextRunAt: "legacy" } })
    .autoPosting,
  { enabled: true, imagesEnabled: true },
);
assert.ok(noodleAccountSchedulerPatchSchema.safeParse({ autoPosting: { enabled: true, imagesEnabled: true } }).success);
assert.equal(noodleAccountSchedulerPatchSchema.safeParse({ autoPosting: { intensity: 3 } }).success, false);
assert.equal(
  noodleAccountSchedulerPatchSchema.safeParse({ autoPosting: { nextRunAt: new Date().toISOString() } }).success,
  false,
);

process.stdout.write("Noodle auto-posting settings regression passed.\n");
