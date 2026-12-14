import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(
  new URL("../../packages/client/src/components/connections/ConnectionSelect.tsx", import.meta.url),
  "utf8",
);
const code = ts.transpile(
  source
    .slice(
      source.indexOf("/** What an empty choice falls back to"),
      source.indexOf("/**\n * The Models one slot offers"),
    )
    .replaceAll("export ", "") + "\nreturn { resolveInherited, inheritLabel };",
  { target: ts.ScriptTarget.ES2022 },
);
const { resolveInherited, inheritLabel } = new Function("isConnectionFlagTrue", code)(
  (v: unknown) => v === true || v === "true",
);

const a = { id: "a", model: "Claude Sonnet" };
const b = { id: "b", model: "GPT", defaultForAgents: true };
const rows = [a, b];

assert.equal(resolveInherited("main", rows, rows, a), a);
assert.equal(resolveInherited("agents", rows, rows, a), b);
assert.equal(resolveInherited("agents", [a], [a], a), a, "no agents flag falls back to Main");
assert.equal(resolveInherited({ connectionId: null }, rows, rows, a), a);
assert.equal(resolveInherited({ connectionId: "b" }, rows, rows, a), b);
assert.equal(resolveInherited({ connectionId: "gone" }, rows, rows, a), null);
// agentsOr (#10800): the agents default when set, else that Connection, else Main.
const c = { id: "c", model: "Chat own" };
assert.equal(resolveInherited({ agentsOr: "c" }, [a, b, c], [a, b, c], a), b);
assert.equal(resolveInherited({ agentsOr: "c" }, [a, c], [a, c], a), c, "no agents flag uses the chat's Model");
assert.equal(resolveInherited({ agentsOr: null }, [a, c], [a, c], a), a, "a chat that follows Main uses Main");
// The Local Model as the agents default outranks a flagged row, as the server picks it; Main and one Connection ignore it.
const local = { id: "__local_sidecar__", model: "Local Model" };
assert.equal(resolveInherited("agents", rows, rows, a, local), local);
assert.equal(resolveInherited({ agentsOr: "c" }, [a, b, c], [a, b, c], a, local), local);
assert.equal(resolveInherited("main", rows, rows, a, local), a);
assert.equal(resolveInherited({ connectionId: "b" }, rows, rows, a, local), b);
assert.equal(resolveInherited("agents", rows, rows, a, null), b, "without the Local Model the flagged row wins");
assert.equal(
  inheritLabel("Same as chat", "Claude Sonnet", (_k: string, v: Record<string, string>) => `${v.label} (→ ${v.model})`),
  "Same as chat (→ Claude Sonnet)",
);
console.log("connection-select-inherit regression passed");
