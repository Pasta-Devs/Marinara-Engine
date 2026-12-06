// Export and import carry where Max context came from, so a size the user set stays theirs on the other install and a
// server- or catalog-sourced one can still follow the server. Older files without it import as "" (not recorded).
import assert from "node:assert/strict";
import {
  createConnectionExportEnvelope,
  normalizeImportedConnectionEntry,
} from "../../../packages/client/src/lib/connection-transfer.js";

for (const maxContextSource of ["user", "server", "catalog"] as const) {
  const exported = createConnectionExportEnvelope([
    { name: "Local", provider: "custom", model: "m", maxContext: 8192, maxContextSource },
  ]);
  assert.equal(exported.connections[0]!.maxContextSource, maxContextSource);
  const imported = normalizeImportedConnectionEntry(exported.connections[0]);
  assert.equal(imported?.connection.maxContext, 8192);
  assert.equal(imported?.connection.maxContextSource, maxContextSource, `${maxContextSource} survives the round trip`);
}
for (const maxContextSource of [undefined, "", "nonsense"]) {
  const imported = normalizeImportedConnectionEntry({ name: "Old", provider: "custom", model: "m", maxContextSource });
  assert.equal(imported?.connection.maxContextSource, "", "an older or unknown source imports as not recorded");
}

console.log("context-size-source-transfer: ok");
