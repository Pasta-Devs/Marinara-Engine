// A batch member with a case that nothing can settle (fixtures/named-cases.ts names it), and one after it that passes.
import { runNamedCases } from "../named-cases.ts";

await runNamedCases([
  { name: "a planted case that never settles", run: () => new Promise(() => {}) },
  { name: "the planted case after it", run: () => {} },
]);
