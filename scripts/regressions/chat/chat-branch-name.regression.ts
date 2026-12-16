import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { branchNameSnippet } from "../../../packages/client/src/lib/chat-branch-name.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-branch-name-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

// The suggested name is one plain line of the fork message.
assert.equal(
  branchNameSnippet('  *You hear* the **door**\n<i>creak</i> — "Who\'s there?"  '),
  "You hear the door creak — Who's there?",
);
assert.equal(
  branchNameSnippet("# Chapter 2\n> [The inn](https://example.com/inn) is quiet"),
  "Chapter 2 The inn is quiet",
);
assert.equal(branchNameSnippet("```js\nconst a = 1;\n```\nAfter the code"), "After the code");
assert.equal(branchNameSnippet("~~~js\nconst a = 1;\n~~~\nAfter the code"), "After the code");
assert.equal(
  branchNameSnippet("~~~~\n~~~\ncode\n~~~~\nAfter"),
  "After",
  "a shorter fence inside does not close the block",
);
assert.equal(branchNameSnippet("Before\n```\ncode with no closing fence"), "Before");
// A long run of fence marks with no newline after it is not rescanned once per mark.
const longRunStart = performance.now();
assert.equal(branchNameSnippet(`Before\n${"~".repeat(40_000)}`), "Before");
assert.ok(performance.now() - longRunStart < 500, "a long final fence run is handled quickly");
const long = branchNameSnippet("The quick brown fox jumps over the lazy dog and keeps running far away");
assert.equal(long, "The quick brown fox jumps over the lazy…");
assert.equal(branchNameSnippet("x".repeat(200)), `${"x".repeat(40)}…`);
assert.equal(branchNameSnippet(""), "");

let app: {
  ready(): Promise<unknown>;
  close(): Promise<void>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();

  const created = await app.inject({
    method: "POST",
    url: "/api/chats",
    payload: { name: "Name root", mode: "roleplay", characterIds: [] },
  });
  assert.equal(created.statusCode, 200);
  const root = created.json();
  const branchOf = async (payload: Record<string, unknown>): Promise<string> => {
    const response = await app!.inject({ method: "POST", url: `/api/chats/${root.id}/branch`, payload });
    assert.equal(response.statusCode, 200);
    return response.json().metadata.branchName;
  };

  assert.equal(await branchOf({ branchName: '  #2 · Alice ·\n"The door creaks"  ' }), '#2 · Alice · "The door creaks"');
  assert.equal(await branchOf({ branchName: '#2 · Alice · "The door creaks"' }), '#2 · Alice · "The door creaks" (2)');
  assert.equal(await branchOf({ branchName: '#2 · alice · "the door creaks"' }), '#2 · alice · "the door creaks" (3)');
  assert.equal(await branchOf({ branchName: "Name root" }), "Name root (2)", "the root chat's own name is taken too");
  assert.equal((await branchOf({ branchName: "y".repeat(500) })).length, 120, "a very long name is cut");
  const numbered = await branchOf({ branchName: "y".repeat(500) });
  assert.equal(numbered, `${"y".repeat(116)} (2)`, "the suffix fits inside the length limit");

  // Two branches made at once with the same name still end up with different names.
  const together = await Promise.all(Array.from({ length: 6 }, () => branchOf({ branchName: "Fork" })));
  assert.equal(new Set(together).size, together.length, `names made at once differ: ${together.join(", ")}`);

  // No name, or a blank one, keeps the placeholder the client shows as unnamed; it is never numbered.
  assert.equal(await branchOf({}), "New Branch");
  assert.equal(await branchOf({ branchName: "   " }), "New Branch");
  assert.equal(await branchOf({ branchName: 7 }), "New Branch");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Chat branch name regression passed");
