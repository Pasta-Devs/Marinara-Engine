import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createSpeakerPartSplitter, protectMarkdownCode } from "../../../packages/client/src/lib/markdown-code";
import {
  applyInlineMarkdown,
  mapRenderedText,
  renderMarkdownBlocks,
} from "../../../packages/client/src/lib/markdown.js";

for (const source of [
  '7. Dialogue uses `<font color="#HEX">` per NPC.\n\n# Following heading',
  '<strong>Real HTML</strong>\n\n```html\n<font color="black">\n\n  <img src="https://code.invalid/pixel" onerror="alert(1)">\n```\nAfter',
  "```html\n<style>body { color: black; }</style>\nUnfinished <font>",
  '  ```js\n  const x = "literal";\n    return x;\n  ```',
  '<a title="A `literal attribute`">Link</a> and `code`',
  "\\`escaped\\` and `real`",
  "\uE0000\uE000 and `literal`",
  "```\n```",
]) {
  const protectedCode = protectMarkdownCode(source);
  assert.equal(protectedCode.restoreSource(protectedCode.text), source);
}
const inline = protectMarkdownCode('Before `<font color="#HEX">` after');
assert.doesNotMatch(inline.text, /<font/);
assert.equal(
  inline.restoreHtml(inline.text),
  'Before <code class="mari-md-inline-code">&lt;font color="#HEX"&gt;</code> after',
);
for (const source of ['x < y and `"red"` > z', 'x <y and `"red"` > z']) {
  const protectedCode = protectMarkdownCode(source);
  assert.doesNotMatch(protectedCode.text, /`/);
  assert.equal(protectedCode.restoreSource(protectedCode.text), source);
  assert.match(protectedCode.restoreHtml(protectedCode.text), /<code class="mari-md-inline-code">"red"<\/code>/);
}
const bracketedFence = protectMarkdownCode("<strong>HTML</strong>\nx < y\n```\n  first\n\nsecond\n```\n> z");
assert.doesNotMatch(bracketedFence.text, /```/);
assert.match(bracketedFence.restoreHtml(bracketedFence.text), /<code>  first\n\nsecond<\/code>/);
const fenced = protectMarkdownCode(
  "<strong>Real HTML</strong>\n```html\n<style>body { color: black; }</style>\n  return 42;\n```\nAfter",
);
assert.match(fenced.text, /<strong>Real HTML<\/strong>/);
assert.doesNotMatch(fenced.text, /<style>|return 42/);
assert.match(
  fenced.restoreHtml(fenced.text),
  /<code>&lt;style&gt;body \{ color: black; \}&lt;\/style&gt;\n  return 42;<\/code>/,
);
const empty = protectMarkdownCode("```\n```");
assert.equal(empty.restoreHtml(empty.text), '<pre class="mari-md-codeblock"><code></code></pre>');
assert.equal(protectMarkdownCode("\\`<font>\\`").text, "\\`<font>\\`");
assert.equal(
  protectMarkdownCode('<a title="A `literal attribute`">Link</a>').text,
  '<a title="A `literal attribute`">Link</a>',
);

// #10593: a speaker tag written inside Markdown code is text, and an escaped backtick does not start code.
assert.deepEqual(createSpeakerPartSplitter()('Use `<speaker="Gon">` here. <speaker="Killua">"Yo."</speaker>'), [
  { speaker: null, text: 'Use `<speaker="Gon">` here. ' },
  { speaker: "Killua", text: '"Yo."' },
]);
assert.deepEqual(createSpeakerPartSplitter()('Use \\`<speaker="Gon">"Hi."</speaker>\\` here.'), [
  { speaker: null, text: "Use \\`" },
  { speaker: "Gon", text: '"Hi."' },
  { speaker: null, text: "\\` here." },
]);
// A tag left open at the end of one Markdown block colors the blocks after it until it closes.
// tsx compiles the client's JSX to React.createElement here.
(globalThis as { React?: unknown }).React = createRequire(
  new URL("../../../packages/client/package.json", import.meta.url),
)("react");
const splitBlock = createSpeakerPartSplitter();
const drawnSpeakers: Array<string | null> = [];
renderMarkdownBlocks('<speaker="Gon">"Hi."\n\n---\n\n"Still Gon."</speaker>\n\n---\n\nThe wind rises.', (block) => {
  for (const part of splitBlock(block)) if (part.text.trim()) drawnSpeakers.push(part.speaker);
  return [block];
});
assert.deepEqual(drawnSpeakers, ["Gon", "Gon", null]);

// #11904: Roleplay shows each blank line as an empty line. In Conversation the first is only the gap below the
// paragraph (CSS). A quote's own margin stands for the first one in both.
const { renderToStaticMarkup } = createRequire(new URL("../../../packages/client/package.json", import.meta.url))(
  "react-dom/server",
);
// "_" is the margin that stands for the first empty line between two paragraphs, so that a browser copies it once.
const drawn = (text: string, blankLines: "written" | "compact") =>
  (renderToStaticMarkup(renderMarkdownBlocks(text, (inline) => [inline], "md", blankLines)) as string)
    .replace(/<p[^>]*after-empty-line[^>]*>/g, "_[")
    .replace(/<p[^>]*>/g, "[")
    .replace(/<\/p>/g, "]")
    .replace(/<\/?span[^>]*>/g, "");
assert.equal(drawn("a\nb\n\nc\n \n\t\n\nd", "written"), "[a\nb]_[c]_[\n\nd]");
assert.equal(drawn("a\nb\n\nc\n \n\t\n\nd", "compact"), "[a\nb][c][\n\nd]");
for (const style of ["written", "compact"] as const) {
  assert.match(drawn("a\n\n> q\n\nb", style), /^\[a\]<blockquote.*<\/blockquote>\[b\]$/s);
  assert.match(drawn("a\n\n\n> q\n\n\nb", style), /^\[a\]\n<blockquote.*<\/blockquote>\n\[b\]$/s);
}
// Name colors and the marks on a card's answers change the text of a rendered message. They reach it in every paragraph
// and at any depth, and leave alone what they skip.
const renamed = (text: string, blankLines?: "written" | "compact") =>
  (
    renderToStaticMarkup(
      mapRenderedText(
        renderMarkdownBlocks(text, applyInlineMarkdown, "md", blankLines),
        (part) => part.replaceAll("Kate", "Lois"),
        (element) => element.type === "code",
      ),
    ) as string
  ).replace(/<(?!code)[^>]*>/g, "");
for (const style of ["written", "compact", undefined] as const) {
  assert.doesNotMatch(renamed("Kate\n\nKate, *Kate*\n\n\nKate **is _Kate_**\n\n> Kate\n- Kate", style), /Kate/);
  assert.match(renamed("Kate and `Kate`", style), /^Lois and <code[^>]*>Kate$/);
}
console.log("Markdown literal-code protection regression passed");
