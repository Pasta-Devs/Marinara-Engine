// Unnamed branches keep the number they were given ("<chat> · branch 3"): deleting branch 2 used to renumber branch
// 3 as "branch 2", so an open tab silently showed another story (QC panel 5, p5-25; owner's call Dec 1).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planBranchNumbers } from "../../../packages/shared/src/utils/chat-branch-numbers.js";

// The plan: stored numbers stay, older unnamed branches get their place by creation, a new one goes past them all.
{
  const unnamed = (n?: number) => ({ branchName: "New Branch", ...(n ? { branchNumber: n } : {}) });
  const plan = planBranchNumbers([
    { id: "c", createdAt: "2026-01-03", metadata: unnamed() },
    { id: "root", createdAt: "2026-01-01", metadata: {} },
    { id: "named", createdAt: "2026-01-02", metadata: { branchName: "Harbor ending" } },
    { id: "d", createdAt: "2026-01-04", metadata: unnamed(7) },
  ]);
  assert.deepEqual(Object.fromEntries(plan.numbers), { root: 1, named: 2, c: 3, d: 7 });
  assert.deepEqual(plan.unsaved, [{ id: "c", branchNumber: 3 }], "only unnamed branches are written");
  assert.equal(plan.next, 8);
  // A stored number further up is never handed out again by place.
  const clash = planBranchNumbers([
    { id: "root", createdAt: "1", metadata: {} },
    { id: "old", createdAt: "2", metadata: unnamed() },
    { id: "kept", createdAt: "3", metadata: unnamed(2) },
  ]);
  assert.deepEqual(Object.fromEntries(clash.numbers), { root: 1, old: 3, kept: 2 });
  assert.equal(clash.next, 4);
}

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-branch-numbers-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

let app: { close(): Promise<void>; inject(options: Record<string, unknown>): Promise<any> } | null = null;
try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();
  const inject = async (method: string, url: string, payload?: unknown) => {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.ok(response.statusCode < 300, `${method} ${url}: ${response.statusCode} ${response.body}`);
    return response.statusCode === 204 ? null : response.json();
  };
  const root = await inject("POST", "/api/chats", { name: "Wren", mode: "roleplay", characterIds: [] });
  await inject("POST", `/api/chats/${root.id}/messages`, { role: "user", content: "hello" });
  const branch = async (from: string) => (await inject("POST", `/api/chats/${from}/branch`, {})) as any;
  const number = async (id: string) => (await inject("GET", `/api/chats/${id}`)).metadata.branchNumber;

  const two = await branch(root.id);
  const three = await branch(root.id);
  const four = await branch(two.id);
  assert.deepEqual([two.metadata.branchNumber, three.metadata.branchNumber, four.metadata.branchNumber], [2, 3, 4]);

  await inject("DELETE", `/api/chats/${two.id}`);
  assert.equal(await number(three.id), 3, "deleting branch 2 leaves branch 3 as branch 3");
  assert.equal(await number(four.id), 4);
  assert.equal((await branch(root.id)).metadata.branchNumber, 5, "a new branch never reuses a number");

  // A branch of a branch does not inherit its source's number.
  const five = await branch(three.id);
  assert.equal(five.metadata.branchNumber, 6);

  // Branches from before stable numbers: their place is stored before a delete can shift it.
  const legacyRoot = await inject("POST", "/api/chats", { name: "Rook", mode: "roleplay", characterIds: [] });
  await inject("POST", `/api/chats/${legacyRoot.id}/messages`, { role: "user", content: "hi" });
  const legacyA = await branch(legacyRoot.id);
  const legacyB = await branch(legacyRoot.id);
  for (const id of [legacyA.id, legacyB.id]) {
    await inject("PATCH", `/api/chats/${id}/metadata`, { branchNumber: null });
  }
  assert.equal((await number(legacyB.id)) ?? null, null, "set up as an older branch with no number");
  await inject("DELETE", `/api/chats/${legacyA.id}`);
  assert.equal(await number(legacyB.id), 3, "the older branch keeps the place it had before the delete");

  console.log("chat branch numbers: ok");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
