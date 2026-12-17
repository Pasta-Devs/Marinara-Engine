// Package guides without the disk: which links count as a package's user guides, which catalogs are the official ones,
// the heading anchors and what a saved copy must hold. package-documentation.service.ts fetches the guides and
// platform/package-documentation-cache.ts keeps the copies on disk.
import { z } from "zod";
import { MAX_PACKAGE_DOCUMENTATION_BYTES } from "@marinara-engine/shared";

export const headingSlug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-\s]/gu, "")
    .replace(/\s/gu, "-");

export interface PackageDocumentationContext {
  catalogUrl: string;
  packageId: string;
  version?: string;
  documentationUrl?: string;
}

export const cachedReadSchema = z
  .object({
    packageId: z.string().min(1).max(80),
    packageVersion: z.string().min(1).max(80),
    guideId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/u),
    title: z.string().max(200),
    topics: z
      .array(
        z
          .object({
            id: z.string().max(64),
            title: z.string().max(200),
            sourceUrl: z.string().url().max(2000).optional(),
          })
          .strict(),
      )
      .max(33),
    status: z.literal("available"),
    content: z.string().max(MAX_PACKAGE_DOCUMENTATION_BYTES),
    sourceUrl: z.string().url().max(2000),
    enginePath: z.string().max(250).optional(),
    retrievedAt: z.string().datetime(),
  })
  .strict();
export const cacheSchema = z
  .object({
    key: z.string(),
    sourceIdentity: z.string(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/u),
    value: cachedReadSchema,
  })
  .strict();

/** URL references are never local paths. Keep downloaded text in the selected
 * catalog's repository, and in this package's user documentation directory. */
export function resolvePackageDocumentationUrl(sidecarUrl: string, packageId: string, path: string): string {
  const base = new URL(sidecarUrl);
  const target = new URL(path, base);
  const marker = base.pathname.lastIndexOf("/catalog/");
  const root = marker >= 0 ? base.pathname.slice(0, marker + 1) : new URL("../", base).pathname;
  const packageRoot = `${root}packages/${packageId}/`;
  const decoded = decodeURIComponent(target.pathname);
  const relative = decoded.slice(packageRoot.length);
  if (
    base.protocol !== "https:" ||
    target.origin !== base.origin ||
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    !decoded.startsWith(packageRoot) ||
    (relative !== "README.md" && (!relative.startsWith("docs/") || /^docs\/development(?:\/|$)/iu.test(relative))) ||
    !relative.endsWith(".md") ||
    relative.split("/").some((segment) => !segment || segment === "." || segment === "..")
  ) {
    throw new Error("Documentation path is outside the package user guides");
  }
  return target.href;
}

export function officialChannel(catalogUrl: string): "main" | "staging" | null {
  const match = /^https:\/\/raw\.githubusercontent\.com\/Pasta-Devs\/Marinara-Agents\/(main|staging)\/catalog\//u.exec(
    catalogUrl,
  );
  return (match?.[1] as "main" | "staging" | undefined) ?? null;
}
