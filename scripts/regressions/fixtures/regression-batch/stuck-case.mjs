// A batch member with two cases that nothing can settle (fixtures/named-cases.ts names them), and one after them that
// passes. The second is stuck in a wait of its own, which says what it waited for.
import { runNamedCases, waitFor } from "../named-cases.ts";

await runNamedCases([
  { name: "a planted case that never settles", run: () => new Promise(() => {}) },
  { name: "a planted case with a wait", run: () => waitFor(new Promise(() => {}), "the planted wait") },
  { name: "the planted case after them", run: () => {} },
]);
