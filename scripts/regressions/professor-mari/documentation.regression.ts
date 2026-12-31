import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  documentationOverview,
  formatDocumentationRead,
  formatDocumentationSearch,
  queryTerms,
  readCanonicalDocumentation,
  searchCanonicalDocumentation,
} from "../../../packages/server/src/services/professor-mari/documentation-tools.js";
import { parseAssistantWorkspaceAction } from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";
import { professorMariPromptSchema } from "../../../packages/shared/src/index.js";

const workspaceRoot = await mkdtemp(join(tmpdir(), "marinara-doc-tools-"));

try {
  await mkdir(join(workspaceRoot, "docs", "connections"), { recursive: true });
  await mkdir(join(workspaceRoot, "docs", "connections", "examples"), { recursive: true });
  await mkdir(join(workspaceRoot, "docs", "examples"), { recursive: true });
  await mkdir(join(workspaceRoot, "outside-docs"), { recursive: true });
  await writeFile(join(workspaceRoot, "README.md"), "# Marinara Engine\n\nInstall the engine with pnpm.\n", "utf8");
  await writeFile(
    join(workspaceRoot, "docs", "connections", "proxy.md"),
    [
      "# Provider connections",
      "",
      "## Proxy timeout",
      "",
      "Increase the proxy timeout when a local provider needs longer to answer.",
      "Keep the connection URL unchanged.",
      "",
      "### Windows launcher",
      "",
      "The packaged launcher uses the same timeout setting.",
      "",
      "## API keys",
      "",
      "Store keys in the connection editor.",
    ].join("\n"),
    "utf8",
  );
  await writeFile(
    join(workspaceRoot, "docs", "examples", "ignored.md"),
    "# Proxy timeout\n\nThis internal example must not be searched.",
    "utf8",
  );
  await writeFile(
    join(workspaceRoot, "docs", "connections", "examples", "nested-ignored.md"),
    "# Proxy timeout\n\nThis nested internal example must not be searched.",
    "utf8",
  );
  await mkdir(join(workspaceRoot, "docs", "lang"), { recursive: true });
  await writeFile(
    join(workspaceRoot, "docs", "lang", "csharp.md"),
    [
      "# Overview",
      "",
      "## C#",
      "",
      "C# is a modern language.",
      "",
      "## Code sample",
      "",
      "````",
      "# not a real heading",
      "```",
      "# still not a heading",
      "````",
      "",
      "## Real section",
      "",
      "The end.",
      "",
      "## Indented fence",
      "",
      "```",
      "    ```",
      "# hidden heading",
      "```",
      "",
      "## After indent",
    ].join("\n"),
    "utf8",
  );
  await writeFile(
    join(workspaceRoot, "docs", "lang", "plain.md"),
    "Just a paragraph with no headings at all.\n",
    "utf8",
  );
  await writeFile(
    join(workspaceRoot, "docs", "lang", "many.md"),
    Array.from({ length: 45 }, (_, index) => `## Section ${index + 1}\n\nBody ${index + 1}.`).join("\n\n"),
    "utf8",
  );
  await writeFile(join(workspaceRoot, "outside-docs", "secret.md"), "# Internal secret\n", "utf8");
  await symlink(
    join(workspaceRoot, "outside-docs"),
    join(workspaceRoot, "docs", "connections", "linked-outside"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const searchResponse = await searchCanonicalDocumentation(workspaceRoot, "proxy timeout", 3);
  const results = searchResponse.results;
  assert.equal(searchResponse.truncated, false);
  assert.equal(results[0]?.path, "docs/connections/proxy.md");
  assert.equal(results[0]?.heading, "Proxy timeout");
  assert.match(results[0]?.excerpt ?? "", /local provider/u);
  assert.ok(results.every((result) => !result.path.includes("examples")));

  const formattedSearch = formatDocumentationSearch("proxy timeout", searchResponse);
  assert.match(formattedSearch, /Source: docs\/connections\/proxy\.md/u);
  assert.match(formattedSearch, /Heading: Proxy timeout/u);
  assert.doesNotMatch(formattedSearch, /safe corpus limit/u);

  const secretSearch = await searchCanonicalDocumentation(workspaceRoot, "internal secret", 3);
  assert.equal(secretSearch.results.length, 0);

  // docs/development working plans are not user docs, so quick answers and Mari never cite them.
  await mkdir(join(workspaceRoot, "docs", "development"), { recursive: true });
  await writeFile(join(workspaceRoot, "docs", "development", "omnibar-ux-plan.md"), "# Quokka plan\n", "utf8");
  await writeFile(join(workspaceRoot, "docs", "development", "architecture-map.md"), "# Quokka map\n", "utf8");
  const developmentSearch = await searchCanonicalDocumentation(workspaceRoot, "quokka", 3);
  assert.deepEqual(
    developmentSearch.results.map((result) => result.path),
    ["docs/development/architecture-map.md"],
  );
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/development/omnibar-ux-plan.md"),
    /canonical user documentation set/u,
  );
  // Contributor notes under docs/contrib are not user docs either.
  await mkdir(join(workspaceRoot, "docs", "contrib"), { recursive: true });
  await writeFile(join(workspaceRoot, "docs", "contrib", "series.md"), "# A4c. Quokka shutdown\n", "utf8");
  const contribSearch = await searchCanonicalDocumentation(workspaceRoot, "quokka", 3);
  assert.ok(!contribSearch.results.some((result) => result.path.startsWith("docs/contrib/")));

  // A guide that moved is still read through its old path (saved links and package manifests name it), from its new place.
  await mkdir(join(workspaceRoot, "docs", "settings"), { recursive: true });
  await writeFile(join(workspaceRoot, "docs", "settings", "features.md"), "# Features\n\nOptional switches.\n", "utf8");
  for (const oldPath of ["docs/configuration/features.md", "./docs/Configuration/Features.md"]) {
    const moved = await readCanonicalDocumentation(workspaceRoot, oldPath);
    assert.equal(moved.path, "docs/settings/features.md");
    assert.match(moved.content, /Optional switches/u);
  }

  // A heading too long for one read names the subsections it cut off, so each can be read on its own.
  await writeFile(
    join(workspaceRoot, "docs", "settings", "long.md"),
    `# Long\n\n## Parent\n\n${"Intro words. ".repeat(50)}\n\n### Early\n\nShown.\n\n${"More words. ".repeat(100)}\n\n### Late one\n\nHidden.\n\n### Late two\n\nHidden.\n`,
    "utf8",
  );
  const long = formatDocumentationRead(
    await readCanonicalDocumentation(workspaceRoot, "docs/settings/long.md", "Parent", 1_000),
  );
  assert.match(long, /Not shown in full: read one of these with `heading`: "Early", "Late one", "Late two"\./u);
  assert.doesNotMatch(
    formatDocumentationRead(await readCanonicalDocumentation(workspaceRoot, "docs/settings/features.md")),
    /Not shown in full/u,
  );
  // A heading that starts exactly at the cut leaves the section before it whole, so only it is listed.
  await writeFile(
    join(workspaceRoot, "docs", "settings", "edge.md"),
    `# Edge\n\n## A\n\n${"x".repeat(985)}\n## B\nbody\n`,
    "utf8",
  );
  const edge = await readCanonicalDocumentation(workspaceRoot, "docs/settings/edge.md", undefined, 1_000);
  assert.equal((await readFile(join(workspaceRoot, "docs", "settings", "edge.md"), "utf8")).indexOf("## B"), 1_000);
  assert.deepEqual(edge.laterHeadings, ["B"]);
  // Offsets count both characters of a CRLF line ending, as the excerpt does.
  await writeFile(
    join(workspaceRoot, "docs", "settings", "crlf.md"),
    `# Crlf\r\n\r\n## A\r\n${"y\r\n".repeat(330)}## B\r\nbody\r\n`,
    "utf8",
  );
  const crlf = await readCanonicalDocumentation(workspaceRoot, "docs/settings/crlf.md", undefined, 1_000);
  assert.doesNotMatch(crlf.content, /## B/u);
  assert.deepEqual(crlf.laterHeadings, ["A", "B"]);

  const section = await readCanonicalDocumentation(workspaceRoot, "docs/connections/proxy.md", "Proxy timeout", 1_000);
  assert.match(section.content, /Increase the proxy timeout/u);
  assert.match(section.content, /packaged launcher/u);
  assert.doesNotMatch(section.content, /Store keys/u);
  assert.match(formatDocumentationRead(section), /Source: docs\/connections\/proxy\.md/u);

  assert.equal(documentationOverview(section)?.introduction, undefined);
  await writeFile(
    join(workspaceRoot, "docs", "connections", "sessions.md"),
    "# Sessions\n\nA session remembers the active user.\n\n## Expire\n\nEnd it from the menu.\n\n## Other\n\nSeparate section.",
  );
  const sub = await readCanonicalDocumentation(workspaceRoot, "docs/connections/sessions.md", "Expire");
  assert.doesNotMatch(formatDocumentationRead(sub), /active user|Separate section/u);
  assert.deepEqual(documentationOverview(sub)?.introduction, {
    heading: "Sessions",
    text: "A session remembers the active user.",
  });
  const whole = await readCanonicalDocumentation(workspaceRoot, "docs/connections/sessions.md");
  assert.equal(documentationOverview(whole)?.introduction, undefined);

  const readmeResults = await searchCanonicalDocumentation(workspaceRoot, "install engine", 3);
  assert.equal(readmeResults.results[0]?.path, "README.md");

  await writeFile(join(workspaceRoot, "README.md"), "x".repeat(1024 * 1024 + 1), "utf8");
  const oversizedReadmeSearch = await searchCanonicalDocumentation(workspaceRoot, "local provider timeout", 3);
  assert.equal(oversizedReadmeSearch.results[0]?.path, "docs/connections/proxy.md");
  assert.equal(oversizedReadmeSearch.truncated, true);
  assert.match(formatDocumentationSearch("local provider timeout", oversizedReadmeSearch), /safe corpus limit/u);

  await assert.rejects(() => readCanonicalDocumentation(workspaceRoot, "../outside.md"), /must be README\.md/u);
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/connections/proxy.md", "Missing heading"),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /Heading not found/u);
      // #4791 — a heading miss lists the file's real headings so the caller can self-correct
      // instead of hitting a dead end.
      assert.match(err.message, /Available headings:/u);
      assert.match(err.message, /"Proxy timeout"/u);
      assert.match(err.message, /"API keys"/u);
      return true;
    },
  );

  // #4796 review — headings inside fenced code blocks are not treated as headings, and a
  // terminal '#' that belongs to the heading text (e.g. "C#") is preserved for lookup + listing.
  const csharpSection = await readCanonicalDocumentation(workspaceRoot, "docs/lang/csharp.md", "C#", 1_000);
  assert.match(csharpSection.content, /C# is a modern language/u);
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/lang/csharp.md", "Missing"),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /"C#"/u);
      assert.match(err.message, /"Real section"/u);
      assert.doesNotMatch(err.message, /not a real heading/u);
      assert.doesNotMatch(err.message, /still not a heading/u);
      // A 4-space-indented fence marker is indented code, not a real fence, so it must not
      // close the block early and expose the "# hidden heading" line inside it.
      assert.doesNotMatch(err.message, /hidden heading/u);
      assert.match(err.message, /"After indent"/u);
      return true;
    },
  );
  // #4796 review — cover the other two missing-heading diagnostic branches.
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/lang/plain.md", "Whatever"),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /has no headings/u);
      return true;
    },
  );
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/lang/many.md", "Missing"),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.match(err.message, /\(\+\d+ more\)/u);
      return true;
    },
  );
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/connections/examples/nested-ignored.md"),
    /outside the canonical user documentation set/u,
  );
  await assert.rejects(
    () => readCanonicalDocumentation(workspaceRoot, "docs/connections/linked-outside/secret.md"),
    /escapes the canonical documentation boundary/u,
  );

  const jsonAction = parseAssistantWorkspaceAction(
    JSON.stringify({
      say: "",
      commands: [{ name: "docs_search", arguments: { query: "proxy timeout" } }],
      stop: false,
    }),
  );
  assert.equal(jsonAction.commands[0]?.name, "docs_search");
  assert.deepEqual(jsonAction.commands[0]?.arguments, { query: "proxy timeout" });

  const textualAction = parseAssistantWorkspaceAction(
    '<docs_read>{"path":"docs/connections/proxy.md","heading":"Proxy timeout"}</docs_read>',
  );
  assert.equal(textualAction.commands[0]?.name, "docs_read");
  assert.equal(textualAction.commands[0]?.arguments.heading, "Proxy timeout");

  const handoff = professorMariPromptSchema.safeParse({
    chatId: "mari-workspace",
    message: "Explain this character's greeting.",
    context: {
      source: "character-editor",
      capability: "explain",
      resource: { kind: "character", id: "character-1", label: "Luna" },
      field: "firstMessage",
      fieldDraft: { value: "An unsaved greeting", selection: "unsaved" },
      action: "Explain the selected greeting",
    },
  });
  assert.equal(handoff.success, true, "valid contextual handoffs pass the server schema");
  assert.deepEqual(handoff.success ? handoff.data.context?.fieldDraft : undefined, {
    value: "An unsaved greeting",
    selection: "unsaved",
  });
  // A long field and a long quick answer go to her whole.
  const longDraft = `${"x".repeat(60_000)} DRAFT-END`;
  const longAnswer = `${"y".repeat(9_000)} ANSWER-END`;
  const longHandoff = professorMariPromptSchema.safeParse({
    chatId: "mari-workspace",
    message: "Improve this.",
    context: {
      source: "character-editor",
      capability: "edit",
      resource: { kind: "character", id: "character-1" },
      fieldDraft: { value: longDraft, selection: longDraft },
      asideAnswer: { query: "Why?", answer: longAnswer, tier: "remote" },
    },
  });
  assert.deepEqual(longHandoff.success ? longHandoff.data.context?.fieldDraft : undefined, {
    value: longDraft,
    selection: longDraft,
  });
  assert.equal(longHandoff.success ? longHandoff.data.context?.asideAnswer?.answer : undefined, longAnswer);

  const invalidHandoff = professorMariPromptSchema.safeParse({
    chatId: "mari-workspace",
    message: "Explain this.",
    context: {
      source: "character-editor",
      capability: "explain",
      resource: { kind: "character", id: "" },
    },
  });
  assert.equal(invalidHandoff.success, false, "empty resource IDs are rejected at the handoff boundary");

  const linkedWorkspaceRoot = await mkdtemp(join(tmpdir(), "marinara-doc-tools-linked-workspace-"));
  const externalDocsRoot = await mkdtemp(join(tmpdir(), "marinara-doc-tools-external-docs-"));
  try {
    await writeFile(join(linkedWorkspaceRoot, "README.md"), "# Linked docs test\n", "utf8");
    await writeFile(join(externalDocsRoot, "secret.md"), "# External corpus secret\n", "utf8");
    await symlink(
      externalDocsRoot,
      join(linkedWorkspaceRoot, "docs"),
      process.platform === "win32" ? "junction" : "dir",
    );
    const linkedDocsSearch = await searchCanonicalDocumentation(linkedWorkspaceRoot, "external corpus secret", 3);
    assert.equal(linkedDocsSearch.results.length, 0);
    assert.equal(linkedDocsSearch.truncated, true);
  } finally {
    await rm(linkedWorkspaceRoot, { recursive: true, force: true });
    await rm(externalDocsRoot, { recursive: true, force: true });
  }

  console.log("Professor Mari documentation regression passed");
} finally {
  await rm(workspaceRoot, { recursive: true, force: true });
}

// A plain question ranks on its content words, not on "why", "is" or "my".
assert.deepEqual(queryTerms("why is my lorebook empty"), ["lorebook", "empty"], "question words are not search terms");
assert.deepEqual(queryTerms("the and of"), [], "a query of only stop words has no terms to rank by");
