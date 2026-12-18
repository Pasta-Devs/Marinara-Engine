import assert from "node:assert/strict";
import {
  mariDocSources,
  verifiedMariDocSources,
  withoutRepeatedMariSources,
} from "../../../packages/shared/src/mari-doc-sources.js";
import { mariReadLink, mariSearchLinks } from "../../../packages/client/src/lib/mari-doc-links.js";
import { formatDocumentationRead } from "../../../packages/server/src/services/professor-mari/documentation-tools.js";
import { mariGuideAnswer } from "../../../packages/server/src/services/professor-mari/mari-work-result.js";
import type { WorkspaceCommandResult } from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";

const first = { path: "chats/managing-chats.md", heading: "The chat list and mode tabs" };
const second = { path: "chats/sending-and-streaming.md", heading: "Send a message" };
const answer = "There are three modes.\n\nThe guide has good taste.\n\n";
const tabs = "\t".repeat(768);
for (const footer of [
  `Sources: docs/${first.path} -${tabs}${first.heading}${tabs}and\tdocs/${second.path},${tabs}“${second.heading}”`,
  `${first.heading}${tabs}·\t\`docs/${first.path}\`\r\n${second.heading} · \`docs/${second.path}\``,
  "Source: docs/chats/managing-chats.md (The chat list and mode tabs); docs/chats/sending-and-streaming.md (Send a message).",
  "> *Source: `docs/chats/managing-chats.md` — The chat list and mode tabs; `docs/chats/sending-and-streaming.md` — Send a message*",
  "> **Sources:**\n> - `docs/chats/managing-chats.md` — The chat list and mode tabs\n> - `docs/chats/sending-and-streaming.md` — Send a message",
  "*Source: `docs/chats/managing-chats.md` → The chat list and mode tabs; `docs/chats/sending-and-streaming.md` → Send a message*",
  'Source: `docs/chats/managing-chats.md` — "The chat list and mode tabs"; `docs/chats/sending-and-streaming.md` — "Send a message".',
  "The chat list and mode tabs · `docs/chats/managing-chats.md`\nSend a message · `docs/chats/sending-and-streaming.md`",
  "**Sources:**\n- `docs/chats/managing-chats.md`, “The chat list and mode tabs”\n- `docs/chats/sending-and-streaming.md` — Send a message",
]) {
  const saved = mariDocSources(answer + footer);
  assert.deepEqual(saved, { footer, entries: [first, second] });
  assert.equal((answer + footer).slice(0, -saved.footer.length), answer);
}
const path = "docs/" + first.path;
for (const separator of ["-", "–", "—", "→", "·", ":"]) {
  const footer = `Source: ${path}${separator}${tabs}${first.heading}.`;
  assert.deepEqual(mariDocSources(answer + footer), { footer, entries: [first] });
}
assert.deepEqual(mariDocSources(answer + `Source: ${path}.`)?.entries, [{ path: first.path }]);
assert.equal(
  withoutRepeatedMariSources(`Answer. Docs: ${path}${tabs}and\tdocs/${second.path}`, [first, second]),
  "Answer.",
);
const repeated = `Source: \`${path}\` — One; \`${path}\` — One; \`${path}\` — Two`;
assert.deepEqual(
  mariDocSources(answer + repeated)?.entries.map((entry) => entry.heading),
  ["One", "Two"],
);
for (const suffix of [
  `Source: ${path},${tabs}unquoted text`,
  `Source: ${path}-${tabs}`,
  `Source: ${path} trailing prose`,
  `${first.heading}${tabs}· \`docs/\``,
  "> A real passage mentioning `docs/chats/managing-chats.md`.",
  "> Fictional narrator · `docs/chats/managing-chats.md`",
  "> *Source: `docs/../private.md` — Some heading*",
  "In prose I used `docs/chats/managing-chats.md`.",
  "Source: `docs/../private.md`",
  "Source: docs/../private.md (Private)",
  "Source: docs/chats/managing-chats.md (Chat list). Keep this part.",
  "Source: https://example.com/docs/chats/managing-chats.md",
  "Source: `docs/chats/managing-chats.md`; a private note",
  "Source: `docs/chats/managing-chats.md`\n\nKeep these words.",
  "```markdown\nSource: `docs/chats/managing-chats.md`\n```",
  'Source: `docs/chats/managing-chats.md` — "Modes"; my own judgement.',
])
  assert.equal(mariDocSources(answer + suffix), null, suffix);

// A model can repeat the UI's links in the final sentence, in a different order.
const guide = "`docs/lorebooks/entries.md`";
const headings = ["Choose an entry type", "Content and keys", "Matching rules"];
const links = headings.map((heading) => `${heading} · ${guide}`).join("\n");
const prose = "The other settings decide whether it stays.";
const mixedReads = `${prose}\n\nDocs: ${guide} under **Matching rules**, **Choose an entry type**, and **Probability and timing**.`;
const reads = ["Matching rules", "Choose an entry type", "Probability and timing"].map(
  (heading, index): WorkspaceCommandResult => ({
    id: String(index),
    name: "docs_read",
    input: { path: "docs/lorebooks/entries.md", heading },
    success: index < 2,
    output: heading,
    guide: { path: "docs/lorebooks/entries.md", heading, text: "Excerpt" },
  }),
);
const verified = `Matching rules · ${guide}\nChoose an entry type · ${guide}`;
const result = mariGuideAnswer(mixedReads, reads);
assert.equal(result.text, prose + "\n\n" + verified);
const verifiedEntries = mariDocSources(result.text)!.entries;
assert.deepEqual(
  verifiedEntries.map((entry) => entry.heading),
  ["Matching rules", "Choose an entry type"],
);
// Old messages already have a verified footer. Reopen without trusting titles the model added.
assert.equal(withoutRepeatedMariSources(mixedReads, verifiedEntries), prose);
for (const suffix of [
  `\n\nDocs: ${guide} under **Matching rules**, **Choose an entry type**, and **Probability and timing**.`,
  `\n**Documentation:** ${guide} under Matching rules and Choose an entry type.`,
  ` References: ${guide} → “Matching rules” and “Unverified title”.`,
  `\n\nSource: ${guide} (Unverified title)`,
  `\n\n**Guides:**\n- ${guide} · **Matching rules**\n- ${guide} · **Choose an entry type**`,
])
  assert.equal(mariGuideAnswer(prose + suffix, reads).text, result.text, suffix);
assert.equal(mariGuideAnswer(mixedReads, reads.slice(2)).text, prose);
assert.equal(mariGuideAnswer(prose + "\n\nSource: " + guide, []).text, prose);
assert.equal(mariGuideAnswer(prose + "\n\n" + verified, reads).text, result.text);
const leaked = `${prose} Guides: ${guide}. Content and keys, Matching rules, Choose an entry type.`;
const saved = mariDocSources(leaked + "\n\n" + links)!;
assert.equal(saved.footer, links);
assert.deepEqual(
  saved.entries.map((entry) => entry.heading),
  headings,
);
assert.equal(withoutRepeatedMariSources(leaked, saved.entries), prose);
assert.equal(withoutRepeatedMariSources(prose + "\n\n" + links, saved.entries), prose + "\n\n" + links);
assert.equal(withoutRepeatedMariSources(prose + "\n**Sources:** " + guide + " (Matching rules)", saved.entries), prose);
assert.equal(withoutRepeatedMariSources(prose + " Guide: " + guide + ".", saved.entries), prose);
assert.equal(
  withoutRepeatedMariSources(prose + " Docs: " + guide + " · Matching rules; " + path + ".", [...saved.entries, first]),
  prose,
);
for (const suffix of [
  ` Read ${guide}.`,
  ` Guides: ${guide}. Matching rules, Keep this detail.`,
  ` Guides: ${guide}. Matching rules. This is an explanation.`,
  `\nDocs: ${guide} under **Matching rules**. Keep this instruction.`,
  `\nDocs: ${guide} under **Matching rules** and a personal note.`,
  `\nDocs: ${guide} under **Matching rules**, https://example.com/other.`,
  ` Guides: ${guide}; ${path}.`,
  ` Guides: ${path}. Matching rules.`,
  `\n> Guides: ${guide}.`,
  `\n> Quoted passage. Guides: ${guide}.`,
  `\n\n    Example. Guides: ${guide}.`,
  `\n\n    Guides: ${guide}.`,
  `\n\n\`\`\`markdown\nGuides: ${guide}.`,
  `\n\n\`\`\`markdown\nGuides: ${guide}.\n\`\`\``,
]) {
  assert.equal(withoutRepeatedMariSources(prose + suffix, saved.entries), prose + suffix);
}

// Neither shorter fences nor another marker close the enclosing code block.
for (const marker of ["````", "~~~~"]) {
  const inside = answer + marker + "md\n```\n~~~\nSource: " + path;
  assert.equal(mariDocSources(inside), null);
  assert.equal(withoutRepeatedMariSources(inside, [first]), inside);
  assert.deepEqual(mariDocSources(inside + "\n" + marker + marker[0] + "\n\nSource: " + path)?.entries, [
    { path: first.path },
  ]);
}
const instructions = "Sources: docs/setup.md — Setup. Restart the app before continuing.";
for (const indent of ["    ", "\t"]) {
  const example = "Example:\n\n" + indent + "Setup · `docs/example.md`";
  assert.equal(mariDocSources(example), null);
  assert.equal(mariGuideAnswer(example, []).text, example);
}
const cited = "Instructions.\n\nSetup · `docs/example.md`";
const tool = {
  name: "docs_read",
  status: "done",
  output: "Source: docs/example.md\nHeading: Setup\nStarts at line: 3",
} as const;
assert.deepEqual(verifiedMariDocSources(cited, [tool]), mariDocSources(cited));
assert.equal(verifiedMariDocSources(cited, []), null);
assert.equal(verifiedMariDocSources(cited, [{ ...tool, status: "error" }]), null);
assert.equal(verifiedMariDocSources(cited, [{ ...tool, name: "docs_search" }]), null);
assert.equal(verifiedMariDocSources(cited.replace("Setup", "Other"), [tool]), null);
assert.equal(verifiedMariDocSources(cited.replace("example", "another"), [tool]), null);
assert.equal(mariDocSources(answer + instructions), null);
assert.ok(mariGuideAnswer(answer + instructions, reads).text.includes("Restart the app before continuing."));
const earlier = prose + " Guide: " + guide + ". Read that before proceeding.";
assert.equal(withoutRepeatedMariSources(earlier + "\nDocs: " + guide, verifiedEntries), earlier);
assert.equal(withoutRepeatedMariSources(prose + "\nDocs: " + guide + "\nSources: " + guide, verifiedEntries), prose);
const output = formatDocumentationRead({
  path,
  heading: first.heading,
  content: "body",
  startLine: 9,
  truncated: false,
});
const read = { name: "docs_read", status: "done" as const, input: { path }, output };
assert.deepEqual(mariReadLink(read), first);
assert.deepEqual(mariReadLink({ ...read, output: null }), { path: first.path });
assert.equal(mariReadLink({ ...read, status: "error" }), null);
assert.equal(mariReadLink({ ...read, name: "write" }), null);
assert.equal(mariReadLink({ ...read, name: "read", input: { path: "other/file.md" } }), null);
const search = {
  ...read,
  name: "docs_search",
  output: `1. Source: ${path} — Heading: ${first.heading} — Line: 9\nExcerpt\n\n2. Source: docs/other`,
};
assert.deepEqual(mariSearchLinks(search), [first]);
assert.deepEqual(mariSearchLinks({ ...search, status: "error" }), []);
console.log("Mari citations, safe fallbacks and work links passed.");
