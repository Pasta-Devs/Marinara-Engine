// A stand-in provider for the node regressions: an HTTP server on a free loopback port that reads each request's
// whole body and hands it, as UTF-8 text, to the file's handler.
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export type FakeProviderHandler = (request: IncomingMessage, response: ServerResponse, body: string) => unknown;

export async function startFakeProvider(handler: FakeProviderHandler) {
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    await handler(request, response, Buffer.concat(chunks).toString());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return {
    port: address.port,
    origin: `http://127.0.0.1:${address.port}`,
    // Ends open connections first, so a request a test left hanging cannot hold the close.
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
