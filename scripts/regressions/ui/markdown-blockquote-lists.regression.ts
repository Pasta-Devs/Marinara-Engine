import assert from "node:assert/strict";
import { createRequire } from "node:module";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const { renderToStaticMarkup } = requireClient("react-dom/server") as typeof import("react-dom/server");
// The client's .tsx files compile to React.createElement here, as in the app build.
Object.assign(globalThis, { React: requireClient("react") });
const { renderMarkdownBlocks } = await import("../../../packages/client/src/lib/markdown");
const html = (text: string) => renderToStaticMarkup(renderMarkdownBlocks(text) as never);

// A docs callout ("> **Is it free?** …" with "> - …" lines) keeps its bullet list inside the quote.
const callout = html(
  [
    "> **Is it free?** Marinara is free. To start for free:",
    ">",
    "> - **AI Horde** needs no sign-up.",
    "> - **OpenRouter** has free models.",
  ].join("\n"),
);
assert.match(callout, /^<blockquote class="mari-md-blockquote">/);
assert.match(
  callout,
  /<ul[^>]*>.*<li[^>]*>.*AI Horde.*<\/li>.*<li[^>]*>.*OpenRouter.*<\/li>.*<\/ul>.*<\/blockquote>$/s,
);
assert.doesNotMatch(callout, /- <strong>AI Horde/, 'no inline "- " left in the text');

// A quote with no list stays one run of inline text.
const plain = html("> She said hello.\n> Then she left.");
assert.doesNotMatch(plain, /<ul|<p/);
assert.match(plain, /She said hello\./);

console.log("Markdown quotes keep their lists.");
