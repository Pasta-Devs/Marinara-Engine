import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { generateRoutes } from "../../packages/server/src/routes/generate.routes.js";
import type { ActiveAgentRun } from "../../packages/server/src/routes/generate/retry-agents-route.js";
import { localAbortAddress } from "../../packages/server/src/services/llm/local-context-limit.js";

const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await generateRoutes(app);

const primaryController = new AbortController();
const agentController = new AbortController();
const activeGenerations = (
  app as unknown as {
    activeGenerations: Map<string, ActiveAgentRun>;
  }
).activeGenerations;
activeGenerations.set("attached-agent-abort", {
  abortController: primaryController,
  agentAbortController: agentController,
  backendUrl: null,
  messageId: null,
  swipeIndex: null,
});

try {
  const response = await app.inject({
    method: "POST",
    url: "/abort",
    payload: { chatId: "attached-agent-abort", agentsOnly: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json(), { aborted: true, count: 1 });
  assert.equal(agentController.signal.aborted, true, "Stop Agents must cancel attached agent work");
  assert.equal(primaryController.signal.aborted, false, "Stop Agents must preserve the primary response");

  // A local backend's own abort endpoint stops everything it runs, so only a full Stop may call it: Stop Agents
  // aborting an old agent tail must not kill a newer reply on the same backend.
  let backendAborts = 0;
  const backend = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/api/extra/abort") backendAborts += 1;
    response.writeHead(200, { "content-type": "application/json" }).end("{}");
  });
  await new Promise<void>((resolve) => backend.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = backend.address() as AddressInfo;
    for (const agentsOnly of [true, false]) {
      activeGenerations.set("backend-abort", {
        abortController: new AbortController(),
        agentAbortController: new AbortController(),
        // The route stores the server's abort address (localAbortAddress), not its base URL.
        backendUrl: localAbortAddress({ provider: "custom", baseUrl: `http://127.0.0.1:${port}/v1` }),
        messageId: null,
        swipeIndex: null,
      });
      const stop = await app.inject({
        method: "POST",
        url: "/abort",
        payload: { chatId: "backend-abort", agentsOnly },
      });
      assert.equal(stop.statusCode, 200, stop.body);
      assert.equal(
        backendAborts,
        agentsOnly ? 0 : 1,
        agentsOnly ? "Stop Agents must not call the backend's abort" : "a full Stop calls the backend's abort once",
      );
    }
  } finally {
    backend.close();
  }

  // #10955: a Stop that names its generation stops only that one. Here the Stop for "older" arrives after "older"
  // ended and "newer" began in the same chat.
  const stopFor = async (stopId?: string) =>
    (await app.inject({ method: "POST", url: "/abort", payload: { chatId: "late-stop", stopId } })).json();
  const startNewer = () => {
    const newer = { abortController: new AbortController(), backendUrl: null, messageId: null, swipeIndex: null };
    activeGenerations.set("late-stop", { ...newer, stopId: "newer" });
    return newer.abortController;
  };
  let newer = startNewer();
  assert.equal((await stopFor("older")).aborted, false, "a late Stop finds no generation of its own");
  assert.equal(newer.signal.aborted, false, "a late Stop leaves the next generation running");
  assert.deepEqual(await stopFor("newer"), { aborted: true, count: 1 }, "a Stop stops its own generation");
  assert.equal(newer.signal.aborted, true, "a Stop stops its own generation");
  newer = startNewer();
  assert.deepEqual(await stopFor(), { aborted: true, count: 1 }, "a Stop with no id stops the chat's generation");
  assert.equal(newer.signal.aborted, true, "a Stop with no id stops the chat's generation");

  console.info("Attached agent abort regression passed.");
} finally {
  activeGenerations.clear();
  await app.close();
  await closeDB();
}
