import { sha256Hex } from "../../utils/sha256.js";
import { z } from "zod";
import {
  capabilityDocumentationSchema,
  MAX_PACKAGE_DOCUMENTATION_BYTES,
  type PackageDocumentationIndex,
  type PackageDocumentationRead,
  type PackageDocumentationReference,
  utf8ByteLength,
} from "@marinara-engine/shared";
import {
  pruneDocumentationCache,
  readDocumentationCacheFile,
  writeDocumentationCacheFile,
} from "../../platform/package-documentation-cache.js";
import { safeFetch } from "../../utils/security.js";
import {
  currentDocPath,
  listMarkdownHeadings,
  readCanonicalDocumentationFile,
  readMarkdownHeading,
} from "../professor-mari/documentation-tools.js";
import {
  cachedReadSchema,
  cacheSchema,
  headingSlug,
  officialChannel,
  resolvePackageDocumentationUrl,
  type PackageDocumentationContext,
} from "./package-documentation-rules.js";

/**
 * Renamed or removed headings keep their old slug as an `<a id>` anchor. An
 * anchor right above a heading (alone or stacked with others) names that
 * heading; one inside a section names the section it sits in.
 */
function headingAtAnchor(content: string, fragment: string): { heading: string; occurrence: number } | undefined {
  const lines = content.split(/\r?\n/u);
  const wanted = fragment.toLocaleLowerCase();
  const anchors = (line: string) =>
    [...line.matchAll(/<a\s+(?:id|name)="([^"]+)"\s*>\s*<\/a>/giu)].map((match) => match[1]!.toLocaleLowerCase());
  // A line of nothing but anchors stands above what follows; one inside other text belongs to its section.
  const anchorOnly = (line: string) => /^\s*(?:<a\s+(?:id|name)="[^"]+"\s*>\s*<\/a>\s*)+$/iu.test(line);
  // An anchor shown inside a fenced example is not one; fences open and close as headings read them.
  let fence: { char: string; length: number } | null = null;
  const at = lines.findIndex((line) => {
    const run = /^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/u.exec(line);
    // A backtick run with a backtick after it is inline code, not a fence.
    if (run && !(run[1]![0] === "`" && run[2]!.includes("`"))) {
      if (fence === null) fence = { char: run[1]![0]!, length: run[1]!.length };
      else if (run[1]![0] === fence.char && run[1]!.length >= fence.length && !run[2]!.trim()) fence = null;
      return false;
    }
    return fence === null && anchors(line).includes(wanted);
  });
  if (at < 0) return undefined;
  let next = at + 1;
  if (anchorOnly(lines[at]!)) {
    while (next < lines.length && (!lines[next]!.trim() || anchorOnly(lines[next]!))) next += 1;
    next += 1;
  }
  // Count same-text headings before it, so a repeated heading opens this one, not the first.
  const headings = listMarkdownHeadings(lines.slice(0, next).join("\n"));
  const heading = headings.at(-1);
  if (heading === undefined) return undefined;
  const text = heading.toLocaleLowerCase();
  return { heading, occurrence: headings.filter((entry) => entry.toLocaleLowerCase() === text).length - 1 };
}

// The rules that need no disk moved to package-documentation-rules.ts; importers keep this path.
export { resolvePackageDocumentationUrl } from "./package-documentation-rules.js";

const FRESH_MS = 5 * 60_000;
const OFFLINE_MS = 7 * 24 * 60 * 60_000;
const CACHE_FILES = 128;
const MAX_INDEX_BYTES = 2 * 1024 * 1024;
const MAX_CACHE_BYTES = 2 * MAX_PACKAGE_DOCUMENTATION_BYTES;

interface DocumentationDependencies {
  workspaceRoot: string;
  cacheRoot: string;
  fetch?: typeof safeFetch;
  now?: () => number;
}

/** One bounded read path for Organizer and Mari. Disk contains validated reads,
 * not executable package files; source/channel/version changes cannot reuse them. */
export function createPackageDocumentationReader(deps: DocumentationDependencies) {
  const fetchDocument = deps.fetch ?? safeFetch;
  const now = deps.now ?? Date.now;
  const indexes = new Map<string, { at: number; value: z.infer<typeof capabilityDocumentationSchema> }>();
  const pending = new Map<string, Promise<PackageDocumentationRead>>();

  async function readCache(key: string, context: PackageDocumentationContext, guideId: string) {
    try {
      const text = await readDocumentationCacheFile(deps.cacheRoot, `${sha256Hex(key)}.json`, MAX_CACHE_BYTES);
      if (text === null) return null;
      const cached = cacheSchema.parse(JSON.parse(text));
      const age = now() - Date.parse(cached.value.retrievedAt);
      if (
        cached.key !== key ||
        (context.version && cached.sourceIdentity !== (context.documentationUrl ?? "")) ||
        cached.sha256 !== sha256Hex(cached.value.content) ||
        age < 0 ||
        age > OFFLINE_MS ||
        cached.value.packageId !== context.packageId ||
        cached.value.guideId !== guideId ||
        (context.version && cached.value.packageVersion !== context.version)
      )
        return null;
      return cached.value;
    } catch {
      return null;
    }
  }

  async function saveCache(key: string, context: PackageDocumentationContext, value: PackageDocumentationRead) {
    try {
      const validated = cachedReadSchema.parse(value);
      await writeDocumentationCacheFile(
        deps.cacheRoot,
        `${sha256Hex(key)}.json`,
        JSON.stringify({
          key,
          sourceIdentity: context.documentationUrl ?? "",
          sha256: sha256Hex(validated.content),
          value: validated,
        }),
      );
      await pruneDocumentationCache(deps.cacheRoot, CACHE_FILES);
    } catch {
      /* Optional help remains readable when the cache cannot be written. */
    }
  }

  async function fetchBytes(url: string, maximum: number, signal: AbortSignal) {
    const response = await fetchDocument(url, {
      signal,
      policy: { allowedProtocols: ["https:"], allowedOrigins: [new URL(url).origin], maxRedirects: 0 },
      maxResponseBytes: maximum,
      allowedContentTypes: ["text/plain", "text/markdown", "application/json"],
      allowMissingContentType: true,
      decodeCompressedResponse: true,
    });
    if (!response.ok) throw new Error("Documentation source is unavailable");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > maximum) throw new Error("Documentation exceeds its size limit");
    return bytes;
  }

  async function read(context: PackageDocumentationContext, guideId: string): Promise<PackageDocumentationRead> {
    const key = JSON.stringify([context.catalogUrl, context.packageId, guideId]);
    const cached = await readCache(key, context, guideId);
    if (cached && context.version && now() - Date.parse(cached.retrievedAt) < FRESH_MS) return cached;
    const unavailable: PackageDocumentationRead = {
      packageId: context.packageId,
      packageVersion: context.version,
      guideId,
      title: "Overview",
      topics: [],
      status: "unavailable",
      sourceUrl: context.documentationUrl,
    };
    if (!context.version) return cached ? { ...cached, status: "cached" } : unavailable;
    // Reserve room inside Mari's 1.5-second overview budget for disk reads and
    // returning a validated stale copy when its source is slow or offline.
    const signal = AbortSignal.timeout(cached ? 750 : 5_000);
    try {
      const channel = officialChannel(context.catalogUrl);
      const sidecarUrl = context.catalogUrl.endsWith("/catalog.json")
        ? context.catalogUrl.replace(/catalog\.json$/u, "docs.json")
        : null;
      let index: PackageDocumentationIndex | undefined;
      if (sidecarUrl) {
        try {
          let document = indexes.get(sidecarUrl);
          if (!document || now() - document.at >= FRESH_MS) {
            const value = capabilityDocumentationSchema.parse(
              JSON.parse((await fetchBytes(sidecarUrl, MAX_INDEX_BYTES, signal)).toString("utf8")),
            );
            document = { at: now(), value };
            if (indexes.size >= 8) indexes.delete(indexes.keys().next().value!);
            indexes.set(sidecarUrl, document);
          }
          index = document.value.packages[context.packageId];
          if (index?.version !== context.version) index = undefined;
        } catch {
          /* Legacy packages and catalogs need not publish a sidecar. */
        }
      }
      const topics: PackageDocumentationRead["topics"] = index
        ? [{ id: "overview", title: "Overview", ...index.overview }, ...index.guides].map((topic) => {
            const sourceUrl =
              topic.source === "engine"
                ? `https://github.com/Pasta-Devs/Marinara-Engine/blob/${channel ?? "main"}/docs/${currentDocPath(topic.path)}`
                : resolvePackageDocumentationUrl(sidecarUrl!, context.packageId, topic.path);
            const url = new URL(sourceUrl);
            if (topic.heading) url.hash = headingSlug(topic.heading);
            return { id: topic.id, title: topic.title, sourceUrl: url.href };
          })
        : [];
      const selected =
        index && (guideId === "overview" ? index.overview : index.guides.find((guide) => guide.id === guideId));
      let reference: PackageDocumentationReference | undefined = selected || undefined;
      let sourceUrl: string | undefined;
      let content: string;
      let legacyFragment: string | undefined;
      if (!reference) {
        if (index || !["overview", "full-guide"].includes(guideId) || !channel || !context.documentationUrl)
          throw new Error("Guide not registered");
        const legacy = new URL(context.documentationUrl);
        // Only known official file links are adapted. Custom/external links remain external.
        const engine = /^\/Pasta-Devs\/Marinara-Engine\/blob\/(?:main|staging)\/docs\/(.+\.md)$/u.exec(legacy.pathname);
        const agent = /^\/Pasta-Devs\/Marinara-Agents\/blob\/(?:main|staging)\/(packages\/[^/]+\/README\.md)$/u.exec(
          legacy.pathname,
        );
        if (legacy.origin !== "https://github.com" || legacy.search) throw new Error("External documentation");
        if (engine) {
          reference = { source: "engine", path: decodeURIComponent(engine[1]!) };
          legacyFragment = legacy.hash ? decodeURIComponent(legacy.hash.slice(1)) : undefined;
        } else if (agent && agent[1] === `packages/${context.packageId}/README.md` && !legacy.hash) {
          sourceUrl = `https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents/${channel}/${agent[1]}`;
        } else throw new Error("No package guide at this legacy link");
        topics.push({ id: "overview", title: "Overview" });
      }
      let enginePath: string | undefined;
      if (reference?.source === "engine") {
        // A guide that moved is read, checked and linked at its new place (MOVED_DOCS).
        reference = { ...reference, path: currentDocPath(reference.path) };
        enginePath = `docs/${reference.path}`;
        content = (await readCanonicalDocumentationFile(deps.workspaceRoot, enginePath)).content;
        if (/^development(?:\/|$)/iu.test(reference.path)) throw new Error("Not a user guide");
        sourceUrl = `https://github.com/Pasta-Devs/Marinara-Engine/blob/${channel ?? "main"}/${enginePath}`;
      } else {
        if (reference?.source === "catalog")
          sourceUrl = resolvePackageDocumentationUrl(sidecarUrl!, context.packageId, reference.path);
        if (!sourceUrl) throw new Error("No documentation source");
        const bytes = await fetchBytes(sourceUrl, MAX_PACKAGE_DOCUMENTATION_BYTES, signal);
        if (
          reference?.source === "catalog" &&
          (bytes.length !== reference.bytes || sha256Hex(bytes) !== reference.sha256)
        ) {
          throw new Error("Documentation checksum differs from the published index");
        }
        content = bytes.toString("utf8");
      }
      if (utf8ByteLength(content) > MAX_PACKAGE_DOCUMENTATION_BYTES) throw new Error("Guide too large");
      const anchored =
        !reference?.heading &&
        legacyFragment &&
        !listMarkdownHeadings(content).some((text) => headingSlug(text) === legacyFragment)
          ? headingAtAnchor(content, legacyFragment)
          : undefined;
      const heading =
        reference?.heading ??
        anchored?.heading ??
        (legacyFragment
          ? listMarkdownHeadings(content).find((text) => headingSlug(text) === legacyFragment)
          : undefined);
      if (legacyFragment && !heading) throw new Error("Legacy heading not found");
      if (heading) {
        const section = readMarkdownHeading(enginePath ?? sourceUrl!, content, heading, anchored?.occurrence);
        if (!section) throw new Error("Heading not found");
        content = `## ${section.heading}\n\n${section.content}`;
      }
      // Older Engine summaries explicitly label a full user guide. Follow only
      // that declared local link, not arbitrary links or every Markdown file.
      if (!index && reference?.source === "engine") {
        const fullGuide = /^\s*-\s+\*\*Full guide\*\*:\s*\[([^\]]+)\]\(([^)\s]+)\)/mu.exec(content);
        const target = fullGuide?.[2];
        if (target && !/^[a-z]+:|^\/|[\\%?#]/iu.test(target)) {
          const path = currentDocPath(new URL(target, `https://docs.invalid/${reference.path}`).pathname.slice(1));
          if (!/^development(?:\/|$)/iu.test(path) && path.endsWith(".md")) {
            topics.push({
              id: "full-guide",
              title: fullGuide[1]!.slice(0, 120),
              sourceUrl: `https://github.com/Pasta-Devs/Marinara-Engine/blob/${channel}/docs/${path}`,
            });
            if (guideId === "full-guide") {
              enginePath = `docs/${path}`;
              content = (await readCanonicalDocumentationFile(deps.workspaceRoot, enginePath)).content;
              if (utf8ByteLength(content) > MAX_PACKAGE_DOCUMENTATION_BYTES) throw new Error("Guide too large");
              sourceUrl = `https://github.com/Pasta-Devs/Marinara-Engine/blob/${channel}/${enginePath}`;
            }
          }
        }
        if (guideId !== "overview" && !topics.some((topic) => topic.id === guideId))
          throw new Error("Guide not registered");
      } else if (!index && guideId !== "overview") throw new Error("Guide not registered");
      const value: PackageDocumentationRead = {
        packageId: context.packageId,
        packageVersion: context.version,
        guideId,
        title: guideId === "overview" ? "Overview" : topics.find((topic) => topic.id === guideId)!.title,
        topics,
        status: "available",
        content,
        sourceUrl,
        enginePath,
        retrievedAt: new Date(now()).toISOString(),
      };
      await saveCache(key, context, value);
      return value;
    } catch {
      return cached ? { ...cached, status: "cached" } : unavailable;
    }
  }
  return (context: PackageDocumentationContext, guideId = "overview") => {
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/u.test(context.packageId) || !/^[a-z0-9][a-z0-9-]{0,63}$/u.test(guideId)) {
      return Promise.reject(new Error("Invalid package or guide id"));
    }
    const key = JSON.stringify([context, guideId]);
    const existing = pending.get(key);
    if (existing) return existing;
    const result = read(context, guideId).finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  };
}
