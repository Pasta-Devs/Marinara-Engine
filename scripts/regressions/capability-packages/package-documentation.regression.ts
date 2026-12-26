import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capabilityDocumentationSchema } from "../../../packages/shared/src/schemas/package-documentation.schema.js";
import {
  createPackageDocumentationReader,
  resolvePackageDocumentationUrl,
} from "../../../packages/server/src/services/capability-packages/package-documentation.service.js";
import type { safeFetch } from "../../../packages/server/src/utils/security.js";

const root = await mkdtemp(join(tmpdir(), "marinara-package-docs-"));
try {
  await mkdir(join(root, "docs", "agents"), { recursive: true });
  await writeFile(
    join(root, "docs", "agents", "avatars.md"),
    "# Avatars\n\n## Setup\nChoose your avatar.\n\n## Other\nOther text.",
  );
  await writeFile(
    join(root, "docs", "agents", "summary.md"),
    "# Agents\n\n## Example\nSummary.\n- **Full guide**: [Avatar setup](avatars.md).\n\n## Other\nOther agent.",
  );
  const catalogUrl = "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents/staging/catalog/v2/catalog.json";
  const sidecarUrl = catalogUrl.replace("catalog.json", "docs.json");
  const markdown = "# Example\n\n## First steps\nOpen Example.\n\n```md\n## Not a heading\n```\n";
  const reference = {
    source: "catalog",
    path: "../../packages/example/docs/creator's guide.md",
    bytes: Buffer.byteLength(markdown),
    sha256: createHash("sha256").update(markdown).digest("hex"),
  };
  const docUrl = resolvePackageDocumentationUrl(sidecarUrl, "example", reference.path);
  assert.match(docUrl, /creator's%20guide\.md$/u);
  for (const path of [
    "https://evil.example/docs/a.md",
    "../../../other/packages/example/README.md",
    "../../packages/other/README.md",
    "../../packages/example/docs/development/a.md",
    "../../packages/example/docs/../server.mjs",
  ]) {
    assert.throws(() => resolvePackageDocumentationUrl(sidecarUrl, "example", path), /outside/u);
  }
  const index = {
    schemaVersion: 1,
    packages: {
      example: {
        version: "1.0.0",
        overview: reference,
        guides: [
          { id: "setup", title: "Set up avatars", source: "engine", path: "agents/avatars.md", heading: "Setup" },
        ],
      },
    },
  };
  assert.equal(capabilityDocumentationSchema.safeParse(index).success, true);
  assert.equal(capabilityDocumentationSchema.safeParse({ ...index, extra: true }).success, false);
  assert.equal(
    capabilityDocumentationSchema.safeParse({
      schemaVersion: 1,
      packages: {
        example: {
          ...index.packages.example,
          overview: { ...reference, path: "../../packages/example/docs/../README.md" },
        },
      },
    }).success,
    false,
  );
  let clock = Date.now();
  let offline = false;
  const requests: string[] = [];
  const fetcher: typeof safeFetch = async (input, options) => {
    const url = String(input);
    requests.push(url);
    assert.equal(options?.policy?.maxRedirects, 0);
    assert.deepEqual(options?.policy?.allowedOrigins, [new URL(url).origin]);
    assert.ok(options?.signal);
    if (offline) throw new Error("Offline");
    if (url === sidecarUrl) return Response.json(index);
    if (url === docUrl) return new Response(markdown);
    return new Response("Missing", { status: 404 });
  };
  const dependencies = { workspaceRoot: root, cacheRoot: join(root, "cache"), fetch: fetcher, now: () => clock };
  const reader = createPackageDocumentationReader(dependencies);
  const context = { catalogUrl, packageId: "example", version: "1.0.0" };
  const result = await reader(context);
  assert.equal(result.status, "available");
  assert.equal(result.content, markdown);
  assert.deepEqual(
    result.topics.map((topic) => topic.id),
    ["overview", "setup"],
  );
  const selected = await reader(context, "setup");
  assert.match(selected.content!, /Choose your avatar/u);
  assert.doesNotMatch(selected.content!, /Other text/u);
  assert.equal(selected.enginePath, "docs/agents/avatars.md");
  assert.equal((await reader(context, "unknown")).status, "unavailable");
  assert.equal(requests.filter((url) => url === sidecarUrl).length, 1);

  offline = true;
  assert.equal(
    (await reader({ ...context, documentationUrl: "https://example.org/new-guide" })).status,
    "unavailable",
    "a changed source cannot reuse a fresh cached guide",
  );
  assert.equal(
    (await reader({ catalogUrl, packageId: "example" })).status,
    "cached",
    "offline lookup remains versionless",
  );

  offline = true;
  clock += 6 * 60_000;
  const restarted = createPackageDocumentationReader(dependencies);
  assert.equal((await restarted(context)).status, "cached", "validated cache survives a server restart");
  const stalled = createPackageDocumentationReader({
    ...dependencies,
    fetch: (async (_url, options) =>
      new Promise((_resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Stalled network")), 2_000);
        options?.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(new Error("Aborted"));
          },
          { once: true },
        );
      })) as typeof safeFetch,
  });
  const started = performance.now();
  assert.equal((await stalled(context)).status, "cached");
  assert.ok(
    performance.now() - started < 1_400,
    "stale validated help fits Mari's overview deadline even when the source stalls",
  );
  assert.equal((await restarted({ ...context, version: "2.0.0" })).status, "unavailable");
  assert.equal(
    (await restarted({ ...context, catalogUrl: catalogUrl.replace("/staging/", "/main/") })).status,
    "unavailable",
  );
  clock += 8 * 24 * 60 * 60_000;
  assert.equal((await restarted(context)).status, "unavailable", "expired offline reads are not served");

  offline = false;
  const badHashReader = createPackageDocumentationReader({
    ...dependencies,
    cacheRoot: join(root, "bad-cache"),
    fetch: (async (url, options) =>
      String(url) === sidecarUrl
        ? Response.json({
            ...index,
            packages: { example: { ...index.packages.example, overview: { ...reference, sha256: "0".repeat(64) } } },
          })
        : fetcher(url, options)) as typeof safeFetch,
  });
  assert.equal((await badHashReader(context)).status, "unavailable");

  const legacy = await reader({
    ...context,
    packageId: "avatars",
    documentationUrl: "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/agents/avatars.md#setup",
  });
  assert.equal(legacy.status, "available");
  assert.match(legacy.content!, /Choose your avatar/u);
  assert.match(legacy.sourceUrl!, /\/staging\//u);
  const legacyContext = {
    ...context,
    packageId: "legacy-example",
    documentationUrl: "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/agents/summary.md#example",
  };
  const summary = await reader(legacyContext);
  assert.deepEqual(
    summary.topics.map((topic) => topic.id),
    ["overview", "full-guide"],
  );
  const full = await reader(legacyContext, "full-guide");
  assert.equal(full.status, "available");
  assert.match(full.content!, /Choose your avatar/u);
  assert.equal(full.enginePath, "docs/agents/avatars.md");
  assert.equal(
    (
      await reader({
        ...context,
        packageId: "missing",
        documentationUrl: "https://github.com/Pasta-Devs/Marinara-Agents#missing",
      })
    ).status,
    "unavailable",
  );
  assert.equal(
    (await reader({ ...context, packageId: "external", documentationUrl: "https://example.org/README.md" })).status,
    "unavailable",
  );
  // A package that still links a moved guide reads it, and links it, at the new place.
  await mkdir(join(root, "docs", "settings"), { recursive: true });
  await writeFile(join(root, "docs", "settings", "features.md"), "# Feature Switches\n\n## Retry\nTry again.\n");
  const moved = await reader({
    ...context,
    packageId: "moved-guide",
    documentationUrl: "https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/configuration/features.md#retry",
  });
  assert.equal(moved.status, "available");
  assert.match(moved.content!, /Try again/u);
  assert.equal(moved.enginePath, "docs/settings/features.md");
  assert.match(moved.sourceUrl!, /\/docs\/settings\/features\.md$/u);
  // Old heading slugs kept as <a id> anchors still open their section.
  await writeFile(
    join(root, "docs", "settings", "fonts.md"),
    '# Fonts\n\n```html\n<a id="removed-step"></a>\n```\n\n```inline``` code opens no fence.\n\n<a id="open-fonts-folder"></a>\n<a id="Old-Name"></a><a id="same-line"></a>\n\n## Adding your own fonts\nPut them in the folder.\n\n<a id="removed-step"></a>\n\n- <a id="list-item"></a>**Still here.**\n\n## Other\nElse.\n',
    "utf8",
  );
  const anchorRead = async (fragment: string) =>
    reader({
      ...context,
      packageId: `anchor-${fragment}`,
      documentationUrl: `https://github.com/Pasta-Devs/Marinara-Engine/blob/main/docs/settings/fonts.md#${fragment}`,
    });
  for (const fragment of ["open-fonts-folder", "old-name", "same-line", "removed-step", "list-item"]) {
    const read = await anchorRead(fragment);
    assert.equal(read.status, "available", fragment);
    assert.match(read.content!, /^## Adding your own fonts\n/u, fragment);
    assert.doesNotMatch(read.content!, /Else\./u, fragment);
  }
  assert.equal((await anchorRead("not-an-anchor")).status, "unavailable");
  // An anchor above a heading whose text repeats an earlier one opens that later section.
  await writeFile(
    join(root, "docs", "settings", "fonts.md"),
    '# Fonts\n\n## Setup\nFirst setup.\n\n<a id="second-setup"></a>\n## Setup\nSecond setup.\n',
    "utf8",
  );
  const repeated = await anchorRead("second-setup");
  assert.equal(repeated.status, "available");
  assert.match(repeated.content!, /Second setup/u);
  assert.doesNotMatch(repeated.content!, /First setup/u);
  console.log(
    "Package documentation: published hashes, headings, URL boundaries, channel/version isolation, legacy and offline reads passed.",
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
