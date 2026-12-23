// #11456: Stop ends a wiki read. The request that is running is cancelled and none of the pages after it is asked for.
import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import {
  assertSafeRedirect,
  isWikipediaHost,
  pageRefFromUrl,
  serviceUrl,
  wikiApiUrl,
  wikiRefFromInput,
} from "../../../packages/server/src/services/professor-mari/fandom-mediawiki/fandom-url.js";
import { stripHtml } from "../../../packages/server/src/services/professor-mari/fandom-mediawiki/html-text.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const wikipedia = wikiRefFromInput("en.wikipedia.org");
assert.equal(wikipedia.host, "en.wikipedia.org");
assert.equal(wikipedia.apiUrl, "https://en.wikipedia.org/w/api.php");
assert.equal(isWikipediaHost(wikipedia.host), true);

const page = pageRefFromUrl("https://en.wikipedia.org/wiki/Artificial_intelligence");
assert.equal(page.wiki.host, "en.wikipedia.org");
assert.equal(page.title, "Artificial intelligence");
assert.equal(
  wikiApiUrl(page.wiki, { action: "query", format: "json" }).toString(),
  "https://en.wikipedia.org/w/api.php?action=query&format=json",
);

assert.equal(wikiRefFromInput("genshin-impact").host, "genshin-impact.fandom.com");
assert.equal(wikiRefFromInput("genshin-impact").slug, "genshin-impact");
assert.throws(() => wikiRefFromInput("http://en.wikipedia.org/wiki/Test"), /Only HTTPS/u);
assert.throws(
  () => wikiRefFromInput("https://wikipedia.org/wiki/Test"),
  /Only \*\.fandom\.com and \*\.wikipedia\.org/u,
);
assert.throws(() => wikiRefFromInput("https://example.com/wiki/Test"), /Only \*\.fandom\.com and \*\.wikipedia\.org/u);
assert.throws(() => wikiRefFromInput("https://127.0.0.1/wiki/Test"), /IP literal/u);
assert.equal(
  serviceUrl("/unified-search/page-search", { query: "Teyvat" }).toString(),
  "https://services.fandom.com/unified-search/page-search?query=Teyvat",
);
assert.throws(
  () => serviceUrl("https://en.wikipedia.org/w/api.php", { action: "query" }),
  /must stay on services\.fandom\.com/u,
);
assert.equal(stripHtml('<script type="text/javascript">hidden()</script >Visible'), "Visible");
assert.equal(stripHtml('<style type="text/css">.hidden { display: none }</style >Readable'), "Readable");
assert.equal(stripHtml("<script>hidden()</script\t\n ignored>Visible"), "Visible");
assert.equal(stripHtml("<style>.hidden { display: none }</style\t\n ignored>Readable"), "Readable");
assert.equal(stripHtml("Before<script>hidden()"), "Before");
assert.equal(stripHtml("Before<style>.hidden { display: none }</style"), "Before");
assert.equal(stripHtml("Before<script type=text/javascript"), "Before<script type=text/javascript");
assert.equal(stripHtml("Before<style type=text/css"), "Before<style type=text/css");
const malformedScriptClosings = "</script".repeat(50_000);
const malformedStyleClosings = "</style".repeat(50_000);
const malformedClosingScanStartedAt = performance.now();
assert.equal(stripHtml(`<script>hidden${malformedScriptClosings}`), "");
assert.equal(stripHtml(`<style>hidden${malformedStyleClosings}`), "");
assert.ok(
  performance.now() - malformedClosingScanStartedAt < 2_000,
  "repeated unterminated script and style closing prefixes should be scanned in linear time",
);
assert.throws(
  () => assertSafeRedirect(new URL(wikipedia.apiUrl), new URL("https://fr.wikipedia.org/w/api.php")),
  /crossed to a different host/u,
);

// A local stand-in for a wiki. The client only asks https wiki hosts, so its requests are sent here on the way out.
const asked: string[] = [];
let onPageRequest: (response: ServerResponse, answer: () => void) => void = (_response, answer) => answer();
const wikiServer = createServer((request, response) => {
  const query = new URL(request.url!, "http://127.0.0.1").searchParams;
  const page = query.get("page");
  asked.push(page ?? "site info");
  if (!page) return void response.end(JSON.stringify({ query: { general: { sitename: "Stub" } } }));
  const body = JSON.stringify({ parse: { title: page, text: `<p>About ${page}</p>` } });
  onPageRequest(response, () => response.end(response.headersSent ? body.slice(1) : body));
});
await new Promise<void>((resolve) => wikiServer.listen(0, "127.0.0.1", resolve));
const wikiOrigin = `http://127.0.0.1:${(wikiServer.address() as AddressInfo).port}`;
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(String(input));
  assert.equal(url.hostname, "stub.fandom.com", "this file asks no real wiki");
  return realFetch(`${wikiOrigin}${url.pathname}${url.search}`, init);
};
const priorTimeout = process.env.MARI_WIKI_REQUEST_TIMEOUT_MS;
// A wiki read never touches the database.
const mari = new MariDbService({} as never);
const readPages = (signal?: AbortSignal) => {
  asked.length = 0;
  return mari.executeCli({ argv: ["wiki", "pages", "stub", "One", "Two", "Three", "Four"], signal });
};

try {
  const stoppedDuringTwo = async (beforeStop: (response: ServerResponse) => Promise<void>) => {
    const stop = new AbortController();
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const cancelled = new Promise<boolean>((resolve) => {
      onPageRequest = (response, answer) => {
        if (asked.at(-1) !== "Two") return answer();
        response.once("close", () => resolve(!response.writableEnded));
        void beforeStop(response).then(() => stop.abort());
        // Only a request that Stop does not cancel gets this far. Its page is then finished, as a wiki would.
        giveUp = setTimeout(answer, 1_000);
      };
    });
    const result = await readPages(stop.signal);
    const requestCancelled = await cancelled;
    clearTimeout(giveUp);
    assert.deepEqual(asked, ["site info", "One", "Two"], "no page is asked for after Stop");
    assert.equal(requestCancelled, true, "the request that was running is cancelled");
    assert.equal(result.ok, false);
    assert.equal(result.error, "This operation was aborted", "a stopped read is a cancelled step, not a wiki error");
    assert.equal(result.output, undefined, "and hands on nothing it had read");
  };

  await runNamedCases([
    {
      name: "Stop while a wiki has not answered yet ends a read of several pages",
      run: () => stoppedDuringTwo(async () => {}),
    },
    {
      name: "Stop while a page is half received ends a read of several pages",
      run: () =>
        stoppedDuringTwo(async (response) => {
          response.write("{");
          // Time for the first byte to arrive, so the client is reading the body.
          await new Promise((resolve) => setTimeout(resolve, 100));
        }),
    },
    {
      name: "Stop before a wiki read: the wiki is never asked",
      run: async () => {
        const result = await readPages(AbortSignal.abort());
        assert.deepEqual(asked, []);
        assert.equal(result.ok, false);
      },
    },
    {
      name: "a read that is not stopped returns every page, and a wiki that is too slow is still a timeout",
      run: async () => {
        onPageRequest = (_response, answer) => answer();
        const read = await readPages(new AbortController().signal);
        assert.equal(read.ok, true, JSON.stringify(read));
        assert.deepEqual(asked, ["site info", "One", "Two", "Three", "Four"]);
        assert.match(String(read.output), /About Four/u);

        process.env.MARI_WIKI_REQUEST_TIMEOUT_MS = "100";
        onPageRequest = () => {};
        const slow = await mari.executeCli({
          argv: ["wiki", "get-page", "--wiki", "stub", "--title", "One", "--output", "json"],
          signal: new AbortController().signal,
        });
        assert.equal(slow.ok, false);
        const error = slow.output as { category?: string; message?: string };
        assert.equal(error.category, "timeout");
        assert.equal(error.message, "Fandom request timed out after 100 ms.");
      },
    },
  ]);
} finally {
  globalThis.fetch = realFetch;
  if (priorTimeout === undefined) delete process.env.MARI_WIKI_REQUEST_TIMEOUT_MS;
  else process.env.MARI_WIKI_REQUEST_TIMEOUT_MS = priorTimeout;
  wikiServer.closeAllConnections();
  wikiServer.close();
}

process.stdout.write("Professor Mari wiki regression passed.\n");
