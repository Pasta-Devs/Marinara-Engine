// Optimistic folder edits are shown on top of the server list while pending (useCharacterGroups select).
// A failed edit just stops being pending, so these cases pin what the panel shows at each step. The other folder
// lists (library, chat, connection and persona folders) show a pending parent through showFolderParent (#10402).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { applyGroupEdits } from "../../../packages/client/src/lib/character-group-cache";
import { showFolderParent } from "../../../packages/client/src/lib/folder-tree";

const require = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const { QueryClient } = require("@tanstack/react-query") as typeof import("@tanstack/react-query");

const server = [
  { id: "f1", name: "Old", characterIds: '["a"]' },
  { id: "f2", name: "Other", characterIds: "[]" },
];

assert.deepEqual(
  applyGroupEdits(server, [
    { id: "f1", name: "New" },
    { id: "f1", characterIds: ["a", "b"] },
  ]),
  [
    { id: "f1", name: "New", characterIds: '["a","b"]' },
    { id: "f2", name: "Other", characterIds: "[]" },
  ],
  "a rename and a member move stack in order; members are written as the server's JSON string",
);

// The rename failed (no longer pending) after the member move landed on the server: old name, new members.
const afterMove = [{ ...server[0], characterIds: '["a","b"]' }, server[1]];
assert.deepEqual(applyGroupEdits(afterMove, []), afterMove, "a failed rename leaves the landed member move");

// Two stacked edits of one folder both failed: the panel is back on the server row.
assert.deepEqual(applyGroupEdits(server, []), server, "two failed edits end on the original row");

assert.deepEqual(applyGroupEdits(server, ["f1"]), [server[1]], "a pending delete hides the folder");
assert.equal(server[0].name, "Old", "the server list is not mutated");

// A pending parent shows at once, even for a move queued behind another in the same mutation scope: folder A moves
// from P into Q, then back beside its old siblings in P before the first save answers. The second move must see A in
// Q (or it would skip its save and leave A in Q), and the saves land in order.
const queryClient = new QueryClient();
const key = ["folders"];
queryClient.setQueryData(key, [
  { id: "a", parentId: "p" },
  { id: "p", parentId: null },
  { id: "q", parentId: null },
]);
const parentOfA = () =>
  (queryClient.getQueryData<Array<{ id: string; parentId: string | null }>>(key) ?? [])[0]!.parentId;
const saved: Array<string | null> = [];
let answerFirst!: () => void;
const move = (parentId: string | null, wait?: Promise<void>) =>
  queryClient
    .getMutationCache()
    .build(queryClient, {
      scope: { id: "folder-moves" },
      mutationFn: async () => {
        await wait;
        saved.push(parentId);
      },
      onMutate: async () => ({ undo: await showFolderParent(queryClient, key, "a", parentId) }),
      onError: (_error: unknown, _input: void, context: { undo?: () => void } | undefined) => context?.undo?.(),
    })
    .execute(undefined);
const first = move("q", new Promise((resolve) => (answerFirst = resolve)));
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(parentOfA(), "q", "the first move shows A in Q before the server answers");
const second = move("p");
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(parentOfA(), "p", "the queued move back shows A in P at once");
answerFirst();
await Promise.all([first, second]);
assert.deepEqual(saved, ["q", "p"], "the saves land in the order the moves were made");

// A failed save puts back that folder's parent only.
queryClient.setQueryData(key, [
  { id: "a", parentId: "p" },
  { id: "b", parentId: "q" },
]);
const failing = queryClient
  .getMutationCache()
  .build(queryClient, {
    mutationFn: async () => {
      queryClient.setQueryData(key, (list: Array<{ id: string; parentId: string | null }> | undefined) =>
        list?.map((folder) => (folder.id === "b" ? { ...folder, parentId: null } : folder)),
      );
      throw new Error("refused");
    },
    onMutate: async () => ({ undo: await showFolderParent(queryClient, key, "a", "q") }),
    onError: (_error: unknown, _input: void, context: { undo?: () => void } | undefined) => context?.undo?.(),
  })
  .execute(undefined);
await assert.rejects(failing, /refused/u);
assert.deepEqual(
  queryClient.getQueryData(key),
  [
    { id: "a", parentId: "p" },
    { id: "b", parentId: null },
  ],
  "the failed move of A is undone; B's change made meanwhile stays",
);

console.info("Character group cache regressions passed.");
