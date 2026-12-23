// The phone's file storage contract (DeviceFileBackend in packages/server/src/platform-web/device-files.ts, #11270)
// holds for the in-memory backend that every regression of the phone build's file layer and store runs on
// (fixtures/device-files-backend.ts). The cases are the ones the Mobile App workflow runs against the Android plugin
// on its emulator (mobile/scripts/device-files-cases.mjs), so the file layer is not proven against a backend that
// answers more kindly than a phone's. They run with the backend answering in a later task and at once, with the 5 MiB
// and 20 MiB round trips, with the backend's quota refusal as the failed write, and with calls refused after their
// change was made as the failed sync of a folder.
import assert from "node:assert/strict";
import { runCases } from "../../../mobile/scripts/device-files-cases.mjs";
import { MemoryBackend } from "../fixtures/device-files-backend.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

const contract = (answerAtOnce: boolean) => async () => {
  const backend = new MemoryBackend();
  backend.answerAtOnce = answerAtOnce;
  const { passed, skipped, failed } = await runCases(backend, {
    large: true,
    breakWrites: async () => {
      backend.refuseWrite = () => true;
      return async () => {
        backend.refuseWrite = null;
      };
    },
    breakFolderSync: async (folder) => {
      backend.refuseAfter = (call) => call.includes(`${folder}/`);
      return async () => {
        backend.refuseAfter = null;
      };
    },
  });
  assert.deepEqual(
    failed.map(({ name, message }) => `${name}: ${message}`),
    [],
    "every contract case passes",
  );
  assert.deepEqual(skipped, [], "no case is skipped");
  assert.ok(passed.length > 0, "the cases ran");
};

await runNamedCases([
  { name: "the backend answering in a later task", run: contract(false) },
  { name: "the backend answering at once", run: contract(true) },
]);
