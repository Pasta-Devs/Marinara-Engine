// Feature discoverability panel (Dec 2026, m-10): Professor Mari's links to a guide, such as
// [`image-providers.md`](docs/media/image-providers.md), showed as raw markdown. They now point at the docs content
// endpoint (a click opens the guide in the Docs viewer), and code in a link's text renders as code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const reply = read("packages/client/src/components/chat/mari/MariReplyContent.tsx");
const start = reply.indexOf("const MARI_DOC_LINK_RE");
const end = reply.indexOf("/** A click on one of her guide links");
assert.ok(start >= 0 && end > start, "linkMariDocs is in MariReplyContent");
const linkMariDocs = new Function(
  `${ts.transpile(reply.slice(start, end).replace("export function", "function"), { target: ts.ScriptTarget.ES2022 })}\nreturn linkMariDocs;`,
)() as (content: string) => string;

assert.equal(
  linkMariDocs("See [`image-providers.md`](docs/media/image-providers.md#transparent-backgrounds)."),
  "See [`image-providers.md`](/api/docs/content?path=media%2Fimage-providers.md#transparent-backgrounds).",
);
assert.equal(
  linkMariDocs("[Illustrator Agent](./docs/media/illustrator-agent.md)"),
  "[Illustrator Agent](/api/docs/content?path=media%2Fillustrator-agent.md)",
);
assert.equal(linkMariDocs("No guides here."), "No guides here.");
const fenced = "```md\n[x](docs/a.md)\n```\n[y](docs/b.md)";
assert.equal(linkMariDocs(fenced), "```md\n[x](docs/a.md)\n```\n[y](/api/docs/content?path=b.md)", "fenced code stays");
assert.equal(linkMariDocs("[web](https://example.com/docs/a.md)"), "[web](https://example.com/docs/a.md)");

assert.match(reply, /onClick=\{openMariDocLink\}/u, "a click opens the guide in the app");
const markdown = read("packages/client/src/lib/markdown.tsx");
assert.match(markdown, /match\[3\]\.includes\("`"\) \? recurse\(match\[3\], "a"\)/u, "code in a link's text renders");

console.log("mari-doc-links: ok");
