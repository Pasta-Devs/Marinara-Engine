import assert from "node:assert/strict";

import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("quick-edit-proposal");
const { QuickEditConflictError, quickEditFingerprint, validateQuickEditProposal } =
  await import("../../../packages/server/src/services/professor-mari/quick-edit-proposal.js");
const { ProfessorMariWorkspaceService } =
  await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");

const now = Date.now();
const proposal = {
  fingerprint: quickEditFingerprint("before"),
  expiresAt: new Date(now + 60_000).toISOString(),
};

assert.equal(validateQuickEditProposal(proposal, "before", now), "ok");
assert.equal(validateQuickEditProposal(proposal, "changed", now), "stale");
assert.equal(
  validateQuickEditProposal({ ...proposal, expiresAt: new Date(now - 1).toISOString() }, "before", now),
  "expired",
);

// #11270: an apply that throws something other than a conflict (a read that fails, a device that keeps no change
// journal) hands the proposal back, so a retry is not told it was not found. A conflict still uses it up, and an apply
// in flight still holds it, so two applies cannot both write.
try {
  const service = new ProfessorMariWorkspaceService({ db: null } as never);
  const proposals = (service as unknown as { quickEditProposals: Map<string, unknown> }).quickEditProposals;
  proposals.set("p1", {
    id: "p1",
    resource: { kind: "character", id: "c1" },
    fieldId: "description",
    fieldLabel: "Description",
    before: "before",
    after: "after",
    ...proposal,
  });
  let read: () => Promise<unknown> = async () => {
    throw Object.assign(new Error("EIO: i/o error, read"), { code: "EIO" });
  };
  Object.assign(service, { readQuickEditTarget: () => read() });

  await assert.rejects(service.applyQuickEditProposal("p1"), /EIO/u);
  assert.ok(proposals.has("p1"), "a thrown failure hands the proposal back");

  // The first apply waits inside its read while a second one asks for the same proposal.
  let finishRead!: () => void;
  const reading = new Promise<void>((started) => {
    read = () =>
      new Promise((resolve) => {
        finishRead = () =>
          resolve({
            fieldId: "description",
            fieldKey: "description",
            fieldLabel: "Description",
            currentValue: "changed",
          });
        started();
      });
  });
  const first = service.applyQuickEditProposal("p1");
  await reading;
  await assert.rejects(service.applyQuickEditProposal("p1"), /not found or has already been applied/u);
  finishRead();
  await assert.rejects(
    first,
    (error) => error instanceof QuickEditConflictError && /field changed/u.test(error.message),
  );
  assert.equal(proposals.has("p1"), false, "a conflict uses the proposal up");
} finally {
  await store.remove();
}

console.log("Professor Mari quick-edit proposal regression checks passed.");
