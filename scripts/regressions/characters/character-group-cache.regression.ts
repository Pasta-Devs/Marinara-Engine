// Optimistic folder edits are shown on top of the server list while pending (useCharacterGroups select).
// A failed edit just stops being pending, so these cases pin what the panel shows at each step. The other folder
// lists (library, chat, connection and persona folders) show pending parents through withPendingParents (#10402).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { applyGroupEdits } from "../../../packages/client/src/lib/character-group-cache";
import {
  commitFolderParent,
  withPendingParents,
  type PendingFolderMove,
} from "../../../packages/client/src/lib/folder-tree";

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

// The other folder lists show pending moves the way their hooks do: useMutationState's pending update variables laid
// over the cached server list by withPendingParents, and a saved move written in by commitFolderParent. Folder A sits
// under P; each case makes overlapping moves in one mutation scope, as quick drags do.
type Row = { id: string; parentId: string | null };
const key = ["folders"];
const moveKey = ["folder-update"];
function harness() {
  const queryClient = new QueryClient();
  queryClient.setQueryData<Row[]>(key, [
    { id: "a", parentId: "p" },
    { id: "p", parentId: null },
    { id: "q", parentId: null },
    { id: "r", parentId: null },
  ]);
  const shown = () =>
    withPendingParents(
      queryClient.getQueryData<Row[]>(key) ?? [],
      queryClient
        .getMutationCache()
        .findAll({ mutationKey: moveKey, status: "pending" })
        .map((mutation) => mutation.state.variables as PendingFolderMove),
    ).find((folder) => folder.id === "a")!.parentId;
  const move = (parentId: string | null, answer: Promise<boolean>) =>
    queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: moveKey,
        scope: { id: "folder-moves" },
        mutationFn: async () => {
          if (!(await answer)) throw new Error("refused");
        },
        onSuccess: (_data: void, input: PendingFolderMove) => commitFolderParent(queryClient, key, input),
      })
      .execute({ id: "a", parentId })
      .catch(() => undefined);
  return { queryClient, shown, move };
}
const answer = () => {
  let settle!: (ok: boolean) => void;
  const promise = new Promise<boolean>((resolve) => (settle = resolve));
  return { promise, settle };
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

{
  // Into Q, then into R before Q's save answers: R shows at once, and both saves land.
  const { shown, move } = harness();
  const first = answer();
  const second = answer();
  const moves = [move("q", first.promise), move("r", second.promise)];
  await tick();
  assert.equal(shown(), "r", "the latest pending move shows, even queued behind the first");
  first.settle(true);
  await tick();
  assert.equal(shown(), "r", "the first save landing keeps the still-pending move showing");
  second.settle(true);
  await Promise.all(moves);
  assert.equal(shown(), "r", "both saves landed: A is under R");
}
{
  // Both refused: A is back under the server's P, not under the parent the first move showed.
  const { shown, move } = harness();
  const first = answer();
  const second = answer();
  const moves = [move("q", first.promise), move("r", second.promise)];
  await tick();
  first.settle(false);
  await tick();
  assert.equal(shown(), "r", "the second move is still pending after the first is refused");
  second.settle(false);
  await Promise.all(moves);
  assert.equal(shown(), "p", "two refused moves leave A under its server parent");
}
{
  // A refetch while a move is saving keeps the pending parent showing.
  const { queryClient, shown, move } = harness();
  const pending = answer();
  const saving = move("q", pending.promise);
  await tick();
  queryClient.setQueryData<Row[]>(key, (list) => list?.map((row) => ({ ...row })));
  assert.equal(shown(), "q", "a refetched server list does not hide the pending move");
  pending.settle(true);
  await saving;
}
{
  // The first move saved, the second refused: A stays where the saved move put it.
  const { shown, move } = harness();
  const first = answer();
  const second = answer();
  const moves = [move("q", first.promise), move("r", second.promise)];
  await tick();
  first.settle(true);
  await tick();
  second.settle(false);
  await Promise.all(moves);
  assert.equal(shown(), "q", "a refused move after a saved one leaves A under Q");
}
{
  // A list read that started before the save answers after it: its old parent does not replace the saved one.
  const { queryClient, shown, move } = harness();
  const read = answer();
  const before = queryClient.getQueryData<Row[]>(key)!;
  const reading = queryClient
    .fetchQuery({ queryKey: key, queryFn: () => read.promise.then(() => before) })
    .catch(() => undefined);
  const saving = answer();
  const moved = move("q", saving.promise);
  await tick();
  saving.settle(true);
  await moved;
  read.settle(true);
  await reading;
  assert.equal(shown(), "q", "a late answer from a read made before the save leaves A under Q");
}

console.info("Character group cache regressions passed.");
