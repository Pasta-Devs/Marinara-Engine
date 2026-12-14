import assert from "node:assert/strict";
import {
  searchDocsCommandTitles,
  stripInlineMarkdown,
  toDocsCommandPassages,
} from "../../../packages/client/src/lib/docs-command-search.js";
import { findDocHeading, splitDocTarget } from "../../../packages/client/src/lib/docs-anchors.js";

const index = {
  root: "/docs",
  language: "en",
  docs: [
    {
      path: "configuration/providers.md",
      title: "Provider configuration",
      dir: "configuration",
      updatedAt: "2026-08-17T00:00:00.000Z",
      language: "en",
    },
  ],
};

assert.deepEqual(searchDocsCommandTitles(" ", index), []);
assert.deepEqual(searchDocsCommandTitles("p", index), []);
assert.deepEqual(searchDocsCommandTitles(" provider ", index), [
  {
    id: "docs:configuration/providers.md:title",
    title: "Provider configuration",
    source: "configuration/providers.md",
    snippet: "Provider configuration",
    path: "configuration/providers.md",
    line: null,
    command: {
      id: "docs:configuration/providers.md:title",
      title: "Provider configuration",
      kind: "resource",
      icon: "documentation",
    },
    score: 200,
  },
]);

// One row per doc with its best snippet, not one per matching line (51d4c4541).
assert.deepEqual(
  toDocsCommandPassages({
    query: "provider",
    language: "en",
    results: [
      {
        ...index.docs[0],
        matches: 2,
        snippets: [
          { line: 12, text: "Select a provider for this connection." },
          { line: 24, text: "Each provider has its own model settings." },
        ],
      },
    ],
  }),
  [
    {
      id: "docs:configuration/providers.md",
      title: "Provider configuration",
      source: "configuration/providers.md",
      snippet: "Select a provider for this connection.",
      path: "configuration/providers.md",
      line: 12,
      command: {
        id: "docs:configuration/providers.md",
        title: "Provider configuration",
        kind: "resource",
        icon: "documentation",
      },
      score: 160,
    },
  ],
);

// AU-18: the server's order stands (title hits first, author guides last), and scores follow it.
{
  const doc = (path: string, title: string, matches: number) => ({
    path,
    title,
    dir: path.split("/")[0]!,
    updatedAt: "",
    language: "en",
    matches,
    snippets: [{ line: 1, text: title }],
  });
  const rows = toDocsCommandPassages({
    query: "chat",
    language: "en",
    results: [
      doc("chats/managing-chats.md", "Managing Your Chat List", 3),
      doc("chats/messages.md", "Message Actions", 40),
      doc("development/frontend.md", "Frontend", 90),
    ],
  });
  assert.deepEqual(
    rows.map((row) => row.path),
    ["chats/managing-chats.md", "chats/messages.md", "development/frontend.md"],
    "hit counts never reorder the server's ranking",
  );
  assert.ok(rows[0]!.score > rows[1]!.score && rows[1]!.score > rows[2]!.score, "scores descend with the rank");
  assert.ok(rows[0]!.score < 200, "a passage stays under a title-only match");
}

// NB-14: snippets read as text, even when the snippet's edge cut a link in half.
assert.equal(stripInlineMarkdown("Press <kbd>Ctrl</kbd>+<kbd>K</kbd> to search"), "Press Ctrl+K to search");
assert.equal(stripInlineMarkdown("…the guide](../chats/branches.md) explains"), "…the guide explains");
assert.equal(stripInlineMarkdown("See [Chat Branches](branches.md)."), "See Chat Branches.");
assert.equal(stripInlineMarkdown("See [Chat Bra…"), "See Chat Bra…");

const selectedQuery = "provider settings".slice(0, 200);
assert.equal(selectedQuery, "provider settings");
assert.deepEqual(toDocsCommandPassages(undefined), []);

// AU-15: a guide link keeps its #anchor, and the viewer finds that heading.
assert.deepEqual(splitDocTarget("chats/messages.md#continue-a-reply"), {
  path: "chats/messages.md",
  fragment: "continue-a-reply",
});
assert.deepEqual(splitDocTarget("FAQ.md"), { path: "FAQ.md", fragment: null });
assert.deepEqual(splitDocTarget("#caf%C3%A9"), { path: "", fragment: "café" });
{
  const headings = ["Message Actions", "Swipes: alternate replies", "Notes", "Notes", "Do I have to pay?"].map(
    (textContent) => ({ textContent }),
  );
  const container = { querySelectorAll: () => headings } as unknown as ParentNode;
  assert.equal(findDocHeading(container, "", "swipes-alternate-replies"), headings[1]);
  assert.equal(findDocHeading(container, "", "notes-1"), headings[3], "GitHub's -1 suffix is the second one");
  assert.equal(findDocHeading(container, "", "missing"), null);
  // FAQ.md's <a id> targets name the heading under them.
  const raw = '<a id="pay"></a>\n<summary><strong>Do I have to pay?</strong></summary>';
  assert.equal(findDocHeading(container, raw, "pay"), headings[4]);
}

// The server's order stands: its top guide is kept even with fewer hits than the pages below it.
{
  const result = (path: string, matches: number) => ({
    path,
    title: path,
    category: "docs",
    language: "en",
    matches,
    snippets: [],
  });
  const passages = toDocsCommandPassages({
    query: "api key",
    language: "en",
    results: [
      result("connections/connecting-to-a-provider.md", 3),
      ...[60, 61, 62, 63, 64, 65].map((matches, index) => result(`lorebooks/page-${index}.md`, matches)),
    ],
  } as never);
  assert.equal(passages.length, 6);
  assert.equal(passages[0]!.path, "connections/connecting-to-a-provider.md");
  assert.equal(passages.at(-1)!.path, "lorebooks/page-4.md");
  assert.ok(passages.every((passage, index) => index === 0 || passage.score < passages[index - 1]!.score));
}

console.info("Documentation command search regression checks passed.");
