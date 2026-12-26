// Professor Mari's open window reads her status for its own chat when the status query the whole app shares brings news,
// and not on a timer of its own (#11698).
import assert from "node:assert/strict";
import type { MariWorkspaceStatus } from "@marinara-engine/shared";
import {
  QueryClient,
  QueryObserver,
} from "../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js";
import {
  followProfessorMariWorkspaceStatus,
  professorMariWorkspaceStatusKeys,
} from "../../../packages/client/src/hooks/use-professor-mari-workspace-status.js";

const queryClient = new QueryClient();
const idle = { enabled: true, active: false, pendingApprovals: [], latestRun: null } as unknown as MariWorkspaceStatus;
const working = (todo: number) =>
  ({ ...idle, active: true, latestRun: { id: "run", todos: [todo] } }) as unknown as MariWorkspaceStatus;
let reads = 0;
let refuse = false;
const readChat = async () => {
  reads += 1;
  if (refuse) throw new Error("The server is starting");
};
/** How often her window read its chat while the shared query got these answers, five seconds apart. */
const readsFor = async (...answers: MariWorkspaceStatus[]) => {
  const before = reads;
  for (const answer of answers) {
    // The server sends a new object each time.
    queryClient.setQueryData(professorMariWorkspaceStatusKeys.all, structuredClone(answer));
    await new Promise((resolve) => setImmediate(resolve));
  }
  return reads - before;
};

queryClient.setQueryData(professorMariWorkspaceStatusKeys.all, idle);
const status = followProfessorMariWorkspaceStatus(queryClient, readChat);
await status.read();
assert.equal(reads, 1, "her window reads its chat as it opens");

assert.equal(
  await readsFor(...Array<MariWorkspaceStatus>(24).fill(idle)),
  2,
  "two idle minutes: once a minute, for a mode or queue changed in another window",
);

const review = { ...idle, pendingApprovals: [{ id: "install" }] } as unknown as MariWorkspaceStatus;
assert.equal(await readsFor(review, review), 1, "a change that waits on you is news once");
assert.equal(await readsFor(idle), 1, "and so is its answer");

// A run somewhere else, or after a reload. Two reads that find her working and one that finds her done are what brings
// the finished reply into the window.
assert.equal(await readsFor(working(0)), 1, "she starts");
assert.equal(await readsFor(...[1, 2, 3, 4, 5, 6].map(working)), 2, "while she works, every third answer");
assert.equal(await readsFor(idle), 1, "she is done");

refuse = true;
await assert.rejects(status.read(), /starting/u, "her window reports a failed read");
assert.equal(await readsFor(idle, idle, idle), 1, "a failed read is tried again");
refuse = false;
assert.equal(await readsFor(idle, idle, idle), 1);
assert.equal(await readsFor(idle, idle, idle), 0, "until it succeeds");

// A refusal stops the shared query. Access can come from another tab, and back in this one her window reads its chat.
let access = false;
let asked = 0;
const shared = new QueryObserver(queryClient, {
  queryKey: professorMariWorkspaceStatusKeys.all,
  queryFn: async () => {
    asked += 1;
    if (!access) throw new Error("Refused");
    return idle;
  },
  retry: false,
  staleTime: Infinity,
});
const unsubscribe = shared.subscribe(() => undefined);
await shared.refetch();
access = true;
await status.read();
assert.equal(asked, 2, "an answer for her chat starts the shared query again");
await status.read();
assert.equal(asked, 2, "once");
unsubscribe();

queryClient.setQueryData(["another", "query"], review);
status.stop();
assert.equal(await readsFor(review), 0, "a closed window reads nothing");
console.log("Professor Mari's window follows the shared status query.");
