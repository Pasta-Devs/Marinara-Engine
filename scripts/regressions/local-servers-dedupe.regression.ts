import assert from "node:assert/strict";
import { newLocalServers, serverAddressKey } from "../../packages/client/src/lib/local-servers.ts";

const ollama = { name: "Ollama", baseUrl: "http://127.0.0.1:11434/v1", models: 4 };
const lmStudio = { name: "LM Studio", baseUrl: "http://127.0.0.1:1234/v1", models: 2 };

// An account on the same port hides the server, whatever loopback name or path it was added with.
assert.deepEqual(newLocalServers([ollama, lmStudio], [{ baseUrl: "http://localhost:11434" }]), [lmStudio]);
assert.deepEqual(newLocalServers([ollama], [{ baseUrl: "http://[::1]:11434/v1/" }]), []);
// Another host, another port, or no address keeps it.
assert.deepEqual(
  newLocalServers([ollama], [{ baseUrl: "http://10.0.0.5:11434/v1" }, { baseUrl: "http://localhost:8080" }, {}]),
  [ollama],
);
// QC panel 5 (p4-22): "you already have an account here" treats loopback names, a trailing "/" or "/v1" and the
// default port as the same server; another port or path is another server.
const same = (a: string, b: string) => serverAddressKey(a) === serverAddressKey(b);
assert.ok(same("http://localhost:7950", "http://127.0.0.1:7950/v1/"));
assert.ok(same("127.0.0.1:7950/v1", "http://[::1]:7950"));
assert.ok(same("http://example.com/v1", "http://EXAMPLE.com:80"));
assert.ok(!same("http://localhost:7950/v1", "http://localhost:7951/v1"));
assert.ok(!same("http://localhost:7950/api/v1", "http://localhost:7950/v1"));
assert.equal(serverAddressKey(""), "");
console.log("local-servers-dedupe: ok");
