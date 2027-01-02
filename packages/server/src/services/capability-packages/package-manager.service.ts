import { sha256Hex } from "../../utils/sha256.js";
import { extname } from "../../utils/posix-path.js";
import { z } from "zod";
import {
  APP_VERSION,
  contentPacksForInstall,
  packageDownloadBytes,
  type ContentPack,
  containsDecisionStatements,
  parseCapabilityCatalogWithCompat,
  capabilityPackageManifestSchema,
  compareCapabilityPackageVersions,
  getCapabilityApiCompatibilityIssue,
  GM_VERB_TABLE_ASSET_PATH,
  GM_VERB_TABLE_MAX_BYTES,
  RULESET_ASSET_PATH,
  RULESET_CATALOG_MAX_BYTES,
  RULESET_LOCALE_MAX_BYTES,
  readRulesetLocaleFile,
  isRulesetLocaleCode,
  rulesetLocalePackFileName,
  rulesetTranslationLanguages,
  RULESET_MAX_BYTES,
  rulesetCatalogAssetPath,
  isRulesetCatalogAssetPath,
  isRulesetLocaleAssetPath,
  isInstalledCapabilityReady,
  installedCapabilityRegistrySchema,
  installedCapabilityPackageSchema,
  packagedAgentDefinitionsSchema,
  capabilityReleaseNotesSchema,
  capabilityStoreEntrySchema,
  capabilityStoreKitSchema,
  type CapabilityStoreListing,
  type CapabilityStoreKit,
  type CapabilityCatalog,
  type CapabilityCatalogPackage,
  type StampedCapabilityCatalog,
  type StampedCapabilityCatalogPackage,
  type CapabilityPackageUpdate,
  type CapabilityPackageVersionNote,
  type CapabilityReleaseNotes,
  type InstalledCapabilityPackage,
} from "@marinara-engine/shared";
import {
  CREATURE_PACK_MAX_BYTES,
  EXPERIENCE_FILE_EXTENSION,
  RULESET_PACKAGE_FILE_EXTENSION,
  RULESET_PACKAGE_FILE_MAX_BYTES,
  ExperienceFileError,
  ExperienceFileReader,
  readExperienceFileManifest,
  WORLD_SHARE_FILE_MAX_BYTES,
  type CapabilityPackageManifest,
  type ExperienceFileEvent,
  type ExperienceMusic,
} from "@marinara-engine/shared";
import {
  CAPABILITY_PACKAGES_DIR,
  capabilityPackagesPath,
  createStagedPackageFile,
  isPackageDownloadedHere,
  makeEmptyFolder,
  markStagedPackageDownloaded,
  moveStagedPackageIntoPlace,
  packagePathInside,
  readPackageFile,
  readVerifiedInstalledPackageFile,
  writeStagedPackageFile,
  type StagedPackageFileWriter,
  type VerifiedInstalledPackageFile,
} from "../../platform/capability-package-folders.js";
import { packageServerIssue } from "../../platform/capability-runtime-snapshots.js";
import {
  freeDiskBytes,
  linkInfo,
  listFolderEntries,
  makeFolder,
  pathExists,
  readTextFile,
  removeFileIfPresent,
  removeFolder,
} from "../../platform/files.js";
import { safeFetch } from "../../utils/security.js";
import { changePackage, prepareContentPacks, pruneContentPacks, readContentPackAsset } from "./content-packs.js";
import { sanitizeExperienceAsset } from "./experience-asset-sanitizer.js";
import { readRulesetPackageFile } from "../game/ruleset-package-file.js";
import { OutboundResponseError, OutboundUrlPolicyError } from "../../utils/outbound-http.js";
import { CatalogUnreachableError, NotAvailableOnDeviceError } from "../../lib/app-error.js";
import { logger } from "../../lib/logger.js";
import { openZipArchive, type ZipArchive, type ZipEntry, type ZipEntryBudget } from "../../lib/zip-reader.js";
import { getBuildBranch } from "../../config/build-info.js";
import { sidecarSpeechService } from "../../platform/local-models/sidecar-speech.service.js";
import { writeFileAtomic } from "../../platform/atomic-write.js";
import { getAgentCatalogUrlSetting, getMonorepoRoot, getOfficialPackagesKey } from "../../config/runtime-config.js";
import { createPackageDocumentationReader } from "./package-documentation.service.js";
import {
  getCapabilityAgentDetailDefinitionIssue,
  getCapabilityPackageInstallIssue,
  normalizeArchivePath,
  tryNormalizeArchivePath,
} from "./package-install-gate.js";

// The install gate moved to package-install-gate.ts, which needs no Node; importers keep this path.
export {
  getCapabilityAgentDetailDefinitionIssue,
  getCapabilityPackageInstallIssue,
  normalizeArchivePath,
} from "./package-install-gate.js";

const ROOT = CAPABILITY_PACKAGES_DIR;
const readPackageDocumentation = createPackageDocumentationReader({
  workspaceRoot: getMonorepoRoot(),
  cacheRoot: capabilityPackagesPath("documentation-cache-v1"),
});
const VERSIONS = capabilityPackagesPath("versions");
const REGISTRY = capabilityPackagesPath("installed.json");
const UPDATE_DECISIONS = capabilityPackagesPath("update-decisions-v1.json");
const AVAILABILITY_MIGRATION = capabilityPackagesPath("availability-migration-v1.json");
const NOODLE_EXTRACTION_MIGRATION = capabilityPackagesPath("noodle-extraction-migration-v1.json");
const HIERARCHICAL_MAPS_SELECTION_CORRECTION = capabilityPackagesPath("hierarchical-maps-selection-correction-v1.json");
const NON_DOWNLOADABLE_CORE_PACKAGE_IDS = new Set(["about-me-keeper"]);
const OFFICIAL_AGENT_RAW_ROOT = "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents";
type OfficialAgentBranch = "main" | "staging";

function isCanonicalSemverIdentifier(value: string, numericLeadingZeroAllowed: boolean): boolean {
  if (!value) return false;
  let numeric = true;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const digit = code >= 48 && code <= 57;
    const letter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    if (!digit && !letter && code !== 45) return false;
    if (!digit) numeric = false;
  }
  return numericLeadingZeroAllowed || !numeric || value === "0" || value.charCodeAt(0) !== 48;
}

function isCanonicalSemver(value: string): boolean {
  const buildSeparator = value.indexOf("+");
  if (buildSeparator !== -1 && value.indexOf("+", buildSeparator + 1) !== -1) return false;
  const withoutBuild = buildSeparator === -1 ? value : value.slice(0, buildSeparator);
  const build = buildSeparator === -1 ? "" : value.slice(buildSeparator + 1);
  if (buildSeparator !== -1 && !build.split(".").every((part) => isCanonicalSemverIdentifier(part, true))) {
    return false;
  }

  const prereleaseSeparator = withoutBuild.indexOf("-");
  const core = prereleaseSeparator === -1 ? withoutBuild : withoutBuild.slice(0, prereleaseSeparator);
  const prerelease = prereleaseSeparator === -1 ? "" : withoutBuild.slice(prereleaseSeparator + 1);
  if (prereleaseSeparator !== -1 && !prerelease.split(".").every((part) => isCanonicalSemverIdentifier(part, false))) {
    return false;
  }

  const coreParts = core.split(".");
  return (
    coreParts.length === 3 &&
    coreParts.every((part) => {
      if (!part || (part.length > 1 && part.charCodeAt(0) === 48)) return false;
      for (let index = 0; index < part.length; index += 1) {
        const code = part.charCodeAt(index);
        if (code < 48 || code > 57) return false;
      }
      return true;
    })
  );
}

function isEngineReleaseTagRef(value: string): boolean {
  const tag = value.startsWith("refs/tags/") ? value.slice("refs/tags/".length) : value;
  return tag.startsWith("v") && isCanonicalSemver(tag.slice(1));
}

export function resolveOfficialAgentBranch(engineBranch: string | null = getBuildBranch()): OfficialAgentBranch {
  if (
    !engineBranch ||
    engineBranch === "main" ||
    engineBranch.startsWith("hotfix/") ||
    isEngineReleaseTagRef(engineBranch)
  ) {
    return "main";
  }
  return "staging";
}
function officialCatalogRoot(branch: OfficialAgentBranch): string {
  return `${OFFICIAL_AGENT_RAW_ROOT}/${branch}/catalog`;
}
function officialArtifactRoot(branch: OfficialAgentBranch): string {
  return `${OFFICIAL_AGENT_RAW_ROOT}/${branch}/artifacts`;
}

function contentPackRoot() {
  const branch = resolveOfficialAgentBranch();
  if (CATALOG_URL !== resolveCapabilityCatalogUrl(APP_VERSION, "", branch)) {
    throw new CapabilityPackageCompatibilityError(
      "Content packs require the official Agent catalog for this Engine channel.",
    );
  }
  return officialArtifactRoot(branch);
}
function officialArtworkRoot(branch: OfficialAgentBranch): string {
  return `${OFFICIAL_AGENT_RAW_ROOT}/${branch}/artwork/agent-covers`;
}
function isOfficialCatalogUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "raw.githubusercontent.com" &&
      /^\/Pasta-Devs\/Marinara-Agents\/(?:main|staging)\/catalog(?:\/|$)/u.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}
const ENGINE_RELEASE_VERSION_PATTERN = /^v?(\d+)\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
export function resolveCapabilityCatalogUrl(
  engineVersion: string = APP_VERSION,
  configuredUrl: string | undefined = getAgentCatalogUrlSetting(),
  branch: OfficialAgentBranch = resolveOfficialAgentBranch(),
): string {
  const override = configuredUrl?.trim();
  if (override) return override;
  const match = ENGINE_RELEASE_VERSION_PATTERN.exec(engineVersion.trim());
  const catalogRoot = officialCatalogRoot(branch);
  return match ? `${catalogRoot}/v${Number(match[1])}/catalog.json` : `${catalogRoot}/catalog.json`;
}
const CATALOG_URL = resolveCapabilityCatalogUrl();

// Packages the catalog repo marks staging-only are cut from the published lanes
// and emitted into an overlay under catalog/preview/ instead (Marinara-Agents
// scripts/catalog-incomplete.mjs). Promotion copies staging to main verbatim, so
// that overlay EXISTS on main and serves 200 there — nothing on the catalog side
// hides it. The only thing keeping an unreleased package away from a stable user
// is this Engine declining to build the URL.
const PREVIEW_CATALOG_SEGMENT = "preview";

/** Whether this Engine may read the staging preview overlay.
 *
 *  Deliberately NOT `resolveOfficialAgentBranch() === "staging"`. That helper is
 *  deny-list shaped — anything that is not `main`, `hotfix/*`, or a release tag
 *  resolves to "staging" — so a checkout on a branch named `master` (which the
 *  launchers themselves treat as a mainline name) would qualify. Being wrong
 *  there merely hands someone a slightly newer package list; being wrong HERE
 *  shows unreleased packages to a stable user, so this gate takes an exact
 *  opt-in. Detached checkouts report no branch and are excluded, which costs a
 *  detached staging tester their preview — the fail-hidden direction, and the
 *  same way those checkouts already resolve for the published catalog. */
export function isPreviewCatalogChannel(engineBranch: string | null = getBuildBranch()): boolean {
  return engineBranch === "staging";
}

/** URL of the staging preview overlay, or null when this Engine must not read one.
 *
 *  Returns null rather than a URL for callers to filter later, so a stable Engine
 *  never holds a preview URL at all and no later code path can fetch one by
 *  mistake. Mirrors resolveCapabilityCatalogUrl's lane derivation, including its
 *  fallback to the legacy alias for a non-release version string. */
export function resolvePreviewCatalogUrl(
  engineVersion: string = APP_VERSION,
  configuredUrl: string | undefined = getAgentCatalogUrlSetting(),
  previewChannel: boolean = isPreviewCatalogChannel(),
): string | null {
  // An explicit override IS the whole catalog. Synthesising a preview sibling for
  // someone's local or forked catalog would fetch a URL they never pointed us at.
  if (configuredUrl?.trim()) return null;
  if (!previewChannel) return null;
  // Only ever the staging branch: isPreviewCatalogChannel already required it.
  const previewRoot = `${officialCatalogRoot("staging")}/${PREVIEW_CATALOG_SEGMENT}`;
  const match = ENGINE_RELEASE_VERSION_PATTERN.exec(engineVersion.trim());
  return match ? `${previewRoot}/v${Number(match[1])}/catalog.json` : `${previewRoot}/catalog.json`;
}

/** URL of the release-notes sidecar for a catalog, or null when none can be derived.
 *
 *  Release notes are published as `notes.json` beside the `catalog.json` they
 *  describe, in every lane and in the preview overlay. Deriving the sibling keeps
 *  this working for the official lanes, a fork, and a local file server without a
 *  second environment variable.
 *
 *  A configured catalog URL that does not end in `/catalog.json` yields null rather
 *  than a guess. Appending `notes.json` to an arbitrary operator-supplied path would
 *  fetch a URL nobody pointed us at. */
export function resolveCapabilityReleaseNotesUrl(catalogUrl: string | null, sidecar = "notes.json"): string | null {
  if (!catalogUrl) return null;
  const trimmed = catalogUrl.trim();
  if (!trimmed.endsWith("/catalog.json")) return null;
  return `${trimmed.slice(0, -"catalog.json".length)}${sidecar}`;
}

const RELEASE_NOTES_URL = resolveCapabilityReleaseNotesUrl(CATALOG_URL);
const RELEASE_NOTES_TTL_MS = 5 * 60 * 1000;
/** The Agent organizer's store data: same sidecar rules, same lifetime as the notes. */
const STORE_URL = resolveCapabilityReleaseNotesUrl(CATALOG_URL, "store.json");

const PREVIEW_CATALOG_URL = resolvePreviewCatalogUrl();
let documentationCatalog: { at: number; packages: StampedCapabilityCatalogPackage[] } | undefined;
const MAX_ARTIFACT_BYTES = 100 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 250 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 8_192;
const MAX_MANIFEST_BYTES = 1024 * 1024;
const PACKAGE_ASSET_CONTENT_TYPES = new Map([
  [".gif", "image/gif"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  // Tilemap/atlas metadata for contributions.assets. Passive data only — anything
  // active (svg, html, js) stays out of this map: it would execute same-origin.
  [".json", "application/json; charset=utf-8"],
  // An Experience's own music (Capability API 1.345): passive media, played by an audio element.
  [".mp3", "audio/mpeg"],
  [".ogg", "audio/ogg"],
  [".wav", "audio/wav"],
]);
const KNOWN_INCOMPATIBLE_RUNTIMES = new Map<string, string>([
  ...["1.0.0", "1.0.3", "1.0.6"].map(
    (version) =>
      [
        `hierarchical-maps@${version}`,
        `World Maps ${version} is incompatible with file-native storage. Update the package before using maps.`,
      ] as const,
  ),
]);

export class CapabilityPackageVersionMismatchError extends Error {}

/** This Engine refuses the package version before downloading it: it needs a newer capability API or Engine version,
 *  or declares something this Engine cannot install. The install route answers 409 with the message. */
export class CapabilityPackageCompatibilityError extends Error {
  override name = "CapabilityPackageCompatibilityError";
}

function isSymlink(entry: ZipEntry): boolean {
  return ((entry.attr >>> 16) & 0o170000) === 0o120000;
}

/** The archive entry limit, for `openZipArchive` to check before it reads the file list. */
export const PACKAGE_ARCHIVE_BUDGET: ZipEntryBudget = {
  maxEntries: MAX_ARCHIVE_ENTRIES,
  tooManyEntries: "Package contains too many files",
};

export function validatePackageArchiveEntries(zip: ZipArchive, maximumExpandedBytes = MAX_EXPANDED_BYTES) {
  const archiveEntries = zip.getEntries();
  if (archiveEntries.length > MAX_ARCHIVE_ENTRIES) throw new Error(PACKAGE_ARCHIVE_BUDGET.tooManyEntries);
  const entries = archiveEntries.filter((item) => !item.isDirectory);
  const names = new Set<string>();
  let expandedBytes = 0;
  for (const item of entries) {
    const name = normalizeArchivePath(item.entryName);
    // Case-insensitive: NTFS/APFS collapse case, so `Tiles.PNG` and `tiles.png`
    // would extract onto one on-disk file and one of the two declared hashes
    // could never verify again.
    const nameKey = name.toLowerCase();
    if (names.has(nameKey)) throw new Error(`Package contains duplicate file ${name}`);
    if (isSymlink(item)) throw new Error("Package links are not allowed");
    names.add(nameKey);
    expandedBytes += item.size;
    if (expandedBytes > maximumExpandedBytes) throw new Error("Expanded package is too large");
  }
  return entries;
}

function runtimeBlockReason(installed: InstalledCapabilityPackage): string | null {
  return (
    getCapabilityApiCompatibilityIssue(installed.manifest) ??
    KNOWN_INCOMPATIBLE_RUNTIMES.get(`${installed.id}@${installed.version}`) ??
    null
  );
}

function isLegacyValidatorActivationFailure(installed: InstalledCapabilityPackage): boolean {
  if (installed.manifest.schemaVersion === 2 && installed.manifest.capabilityApi.major !== 1) return false;
  // ponytail: old registries have messages, not typed causes. Keep these migration matches exact;
  // replace them with activation error codes when the registry records those causes.
  const message = installed.error ?? installed.readinessError;
  return (
    typeof message === "string" &&
    (/^[A-Za-z_$][\w$]*\.innerType is not a function$/.test(message) ||
      message === "Cannot read properties of undefined (reading 'curve')")
  );
}

function assertNotDowngrade(
  current: Pick<InstalledCapabilityPackage, "id" | "version"> | undefined,
  nextVersion: string,
) {
  if (current && compareCapabilityPackageVersions(nextVersion, current.version) < 0) {
    throw new Error(
      `Installed ${current.id} ${current.version} is newer than catalog version ${nextVersion}; refusing to downgrade`,
    );
  }
}

const rawRegistrySchema = installedCapabilityRegistrySchema.extend({ packages: z.array(z.unknown()) });
const installedVersionSchema = installedCapabilityPackageSchema.pick({ id: true, version: true });

/**
 * What package starts have changed about their records and installed.json does not hold yet, by package id. Every read
 * of the registry has it; saveRuntimeStates writes it. Writing each step of each start rewrote and parsed the whole
 * file four times per package (#11270).
 */
const unsavedRuntimeStates = new Map<
  string,
  Partial<Pick<InstalledCapabilityPackage, "status" | "error" | "readiness" | "readinessError">>
>();

/** installed.json's text, null while there is no such file, and the package records in it. */
async function readRawRegistry(): Promise<{ text: string | null; packages: unknown[] }> {
  try {
    const text = await readTextFile(REGISTRY);
    return { text, packages: rawRegistrySchema.parse(JSON.parse(text)).packages };
  } catch (error) {
    if (!pathExists(REGISTRY)) return { text: null, packages: [] };
    throw error;
  }
}

async function readRegistry() {
  const raw = await readRawRegistry();
  return {
    packages: raw.packages.flatMap((entry) => {
      const parsed = installedCapabilityPackageSchema.strict().safeParse(entry);
      if (parsed.success) return [{ ...parsed.data, ...unsavedRuntimeStates.get(parsed.data.id) }];
      logger.warn("[capability] Skipping an unsupported installed package record: %s", parsed.error.message);
      return [];
    }),
  };
}

async function readInstalledVersion(packageId: string) {
  for (const entry of (await readRawRegistry()).packages) {
    const parsed = installedVersionSchema.safeParse(entry);
    if (parsed.success && parsed.data.id === packageId) return parsed.data;
  }
}

/** The last change to installed.json that was asked for. It never rejects, so one that fails does not stop the next. */
let registryTurn: Promise<unknown> = Promise.resolve();

/**
 * Runs one change to installed.json, its read and its write, once the changes asked for before it are done, so it
 * changes the list as they left it (#11466). Moving a version's folder into place, or deleting one, belongs to the
 * same turn as the list it goes by: a cleanup between the two would delete the files of a version that is about to be
 * listed. Nothing in a turn may wait for another turn, which waits for this one. Downloads, unpacking, checks of a
 * package's files and a package's own code stay outside, or every other change waits for them.
 */
function inRegistryTurn<T>(change: () => Promise<T>): Promise<T> {
  const run = registryTurn.then(change);
  registryTurn = run.catch(() => undefined);
  return run;
}

/** Writes the whole list, so only a change inside `inRegistryTurn` that also read it there may call this. */
async function writeRegistry(packages: InstalledCapabilityPackage[]) {
  await makeFolder(ROOT);
  // Operational reads omit unsupported manifests, but writes must retain their raw records.
  // Re-read here so an unrelated readiness/update write cannot erase an unseen sibling.
  const ids = new Set(packages.map((item) => item.id));
  const saved = await readRawRegistry();
  const unsupported = saved.packages.filter(
    (entry) =>
      !installedCapabilityPackageSchema.strict().safeParse(entry).success &&
      !(entry && typeof entry === "object" && "id" in entry && typeof entry.id === "string" && ids.has(entry.id)),
  );
  const text = JSON.stringify({ schemaVersion: 1, packages: [...packages, ...unsupported] }, null, 2);
  if (text !== saved.text) await writeFileAtomic(REGISTRY, text, { mode: 0o600 });
}

interface CapabilityPackageUpdateDecisions {
  schemaVersion: 1;
  declined: Record<string, { version: string; declinedAt: string }>;
}

function emptyUpdateDecisions(): CapabilityPackageUpdateDecisions {
  return { schemaVersion: 1, declined: {} };
}

async function readUpdateDecisions(): Promise<CapabilityPackageUpdateDecisions> {
  try {
    const parsed = JSON.parse(await readTextFile(UPDATE_DECISIONS)) as Record<string, unknown>;
    if (parsed.schemaVersion !== 1 || !parsed.declined || typeof parsed.declined !== "object") {
      return emptyUpdateDecisions();
    }
    const declined: CapabilityPackageUpdateDecisions["declined"] = {};
    for (const [id, value] of Object.entries(parsed.declined as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const decision = value as Record<string, unknown>;
      if (
        typeof decision.version === "string" &&
        typeof decision.declinedAt === "string" &&
        Number.isFinite(Date.parse(decision.declinedAt))
      ) {
        declined[id] = { version: decision.version, declinedAt: decision.declinedAt };
      }
    }
    return { schemaVersion: 1, declined };
  } catch {
    return emptyUpdateDecisions();
  }
}

async function writeUpdateDecisions(decisions: CapabilityPackageUpdateDecisions) {
  await makeFolder(ROOT);
  await writeFileAtomic(UPDATE_DECISIONS, JSON.stringify(decisions, null, 2), { mode: 0o600 });
}

async function clearDeclinedUpdate(packageId: string) {
  const decisions = await readUpdateDecisions();
  if (!decisions.declined[packageId]) return;
  delete decisions.declined[packageId];
  await writeUpdateDecisions(decisions);
}

async function writeAvailabilityMigration(kind: "fresh" | "legacy") {
  await makeFolder(ROOT);
  await writeFileAtomic(
    AVAILABILITY_MIGRATION,
    JSON.stringify({ schemaVersion: 1, kind, completedAt: new Date().toISOString() }, null, 2),
    { mode: 0o600 },
  );
}

function hasValidCompletionTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

async function readAvailabilityMigrationKind(): Promise<"fresh" | "legacy" | null> {
  try {
    const parsed = JSON.parse(await readTextFile(AVAILABILITY_MIGRATION)) as Record<string, unknown>;
    return parsed.schemaVersion === 1 &&
      (parsed.kind === "fresh" || parsed.kind === "legacy") &&
      hasValidCompletionTimestamp(parsed.completedAt)
      ? parsed.kind
      : null;
  } catch {
    return null;
  }
}

async function readNoodleExtractionMigrationKind(): Promise<"fresh" | "legacy" | null> {
  try {
    const parsed = JSON.parse(await readTextFile(NOODLE_EXTRACTION_MIGRATION)) as Record<string, unknown>;
    return parsed.schemaVersion === 1 &&
      (parsed.kind === "fresh" || parsed.kind === "legacy") &&
      hasValidCompletionTimestamp(parsed.completedAt)
      ? parsed.kind
      : null;
  } catch {
    return null;
  }
}

async function writeNoodleExtractionMigration(kind: "fresh" | "legacy") {
  await makeFolder(ROOT);
  await writeFileAtomic(
    NOODLE_EXTRACTION_MIGRATION,
    JSON.stringify({ schemaVersion: 1, kind, completedAt: new Date().toISOString() }, null, 2),
    { mode: 0o600 },
  );
}

async function writeHierarchicalMapsSelectionCorrection() {
  await makeFolder(ROOT);
  await writeFileAtomic(
    HIERARCHICAL_MAPS_SELECTION_CORRECTION,
    JSON.stringify({ schemaVersion: 1, completedAt: new Date().toISOString() }, null, 2),
    { mode: 0o600 },
  );
}

async function readHierarchicalMapsSelectionCorrectionComplete(): Promise<boolean> {
  try {
    const parsed = JSON.parse(await readTextFile(HIERARCHICAL_MAPS_SELECTION_CORRECTION)) as Record<string, unknown>;
    return parsed.schemaVersion === 1 && hasValidCompletionTimestamp(parsed.completedAt);
  } catch {
    return false;
  }
}

async function fetchBytes(url: string, maximum: number): Promise<Buffer> {
  const response = await safeFetch(url, {
    policy: { allowedProtocols: ["https:"] },
    maxResponseBytes: maximum,
    signal: AbortSignal.timeout(120_000),
    agentOptions: { bodyTimeout: 120_000, headersTimeout: 30_000 },
  });
  if (!response.ok) throw new Error(`Download failed with HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function supportsEngineVersion(entry: CapabilityCatalogPackage, engineVersion: string): boolean {
  return (
    compareCapabilityPackageVersions(engineVersion, entry.manifest.engine.min) >= 0 &&
    compareCapabilityPackageVersions(engineVersion, entry.manifest.engine.maxExclusive) < 0
  );
}

/** The names an official entry's artifact may be published under: a ruleset's as its ruleset package file and an
 *  Experience's as its Experience file, each first, else `<id>-<version>.zip`. A zip of either stays a name the
 *  catalog may list (the install refuses it, saying why), so an official catalog that still lists one keeps loading. */
function officialArtifactNames(entry: CapabilityCatalogPackage): string[] {
  const base = `${entry.manifest.id}-${entry.manifest.version}`;
  const { kind } = entry.manifest;
  // The same kinds the install takes as files: a ruleset as its ruleset file, an Experience as its file.
  return [
    ...(kind.includes("ruleset") ? [`${base}${RULESET_PACKAGE_FILE_EXTENSION}`] : []),
    ...(kind.includes("experience") ? [`${base}${EXPERIENCE_FILE_EXTENSION}`] : []),
    `${base}.zip`,
  ];
}

/** Which of its canonical names an official entry's artifact URL is under, on main or the catalog's branch. */
function officialArtifactName(entry: CapabilityCatalogPackage, branch: OfficialAgentBranch): string | null {
  return (
    officialArtifactNames(entry).find(
      (name) =>
        entry.artifact.url === `${officialArtifactRoot("main")}/${name}` ||
        entry.artifact.url === `${officialArtifactRoot(branch)}/${name}`,
    ) ?? null
  );
}

export function getCapabilityPackageArtifactSourceIssue(
  entry: CapabilityCatalogPackage,
  catalogUrl = CATALOG_URL,
): string | null {
  const branch = getOfficialAgentBranchFromCatalogUrl(catalogUrl);
  if (!branch) return null;
  if (!officialArtifactName(entry, branch)) {
    return `Official package ${entry.manifest.id} must use its canonical Marinara-Agents artifact URL`;
  }
  // Its language packs (1.811) sit beside it, each under its own canonical name.
  for (const [locale, pack] of Object.entries(entry.locales ?? {})) {
    const packName = rulesetLocalePackFileName(entry.manifest.id, entry.manifest.version, locale);
    if (
      pack.url !== `${officialArtifactRoot("main")}/${packName}` &&
      pack.url !== `${officialArtifactRoot(branch)}/${packName}`
    )
      return `Official package ${entry.manifest.id} must use its canonical Marinara-Agents ${locale} language pack URL`;
  }
  return null;
}

function getOfficialAgentBranchFromCatalogUrl(catalogUrl: string): OfficialAgentBranch | null {
  for (const branch of ["main", "staging"] as const) {
    if (catalogUrl.startsWith(`${officialCatalogRoot(branch)}/`)) return branch;
  }
  return null;
}

export function resolveCapabilityPackageArtifactUrl(entry: CapabilityCatalogPackage, catalogUrl = CATALOG_URL): string {
  const branch = getOfficialAgentBranchFromCatalogUrl(catalogUrl);
  if (!branch) return entry.artifact.url;
  // On the catalog's own branch, under the name it is published as.
  return `${officialArtifactRoot(branch)}/${officialArtifactName(entry, branch) ?? officialArtifactNames(entry)[0]}`;
}

export function resolveCapabilityPackageDocumentationUrl(documentationUrl: string, catalogUrl = CATALOG_URL): string {
  const branch = getOfficialAgentBranchFromCatalogUrl(catalogUrl);
  if (!branch) return documentationUrl;
  return documentationUrl.replace(
    /^(https:\/\/github\.com\/Pasta-Devs\/Marinara-(?:Agents|Engine)\/blob\/)(?:main|staging)\//u,
    `$1${branch}/`,
  );
}

/** Each language pack's URL (1.811), on the catalog's own branch as the artifact's is. */
function resolveCapabilityPackageLocaleUrls(
  entry: CapabilityCatalogPackage,
  catalogUrl = CATALOG_URL,
): CapabilityCatalogPackage["locales"] {
  const branch = getOfficialAgentBranchFromCatalogUrl(catalogUrl);
  if (!branch || !entry.locales) return entry.locales;
  return Object.fromEntries(
    Object.entries(entry.locales).map(([locale, pack]) => [
      locale,
      {
        ...pack,
        url: `${officialArtifactRoot(branch)}/${rulesetLocalePackFileName(entry.manifest.id, entry.manifest.version, locale)}`,
      },
    ]),
  );
}

export function resolveCapabilityPackageIconUrl(
  entry: CapabilityCatalogPackage,
  catalogUrl = CATALOG_URL,
): string | undefined {
  const branch = getOfficialAgentBranchFromCatalogUrl(catalogUrl);
  if (!branch || !entry.iconUrl) return entry.iconUrl;
  return `${officialArtworkRoot(branch)}/${entry.manifest.id}.png`;
}

/** What Agents shows for a package whose agent files can't be read (#9195). */
const PACKAGE_FILES_UNREADABLE = "Its files are missing or changed on disk. Reinstall it to use it again.";

/**
 * Sets (or clears) a package's files-unreadable mark (#9195). The registry is read again first and written only while
 * the package is still at `version`, so a reinstall that landed meanwhile is never stamped from an older read. Never
 * throws: the agents it is about are skipped or loaded either way.
 */
async function markPackageFilesUnreadable(id: string, version: string, unreadable: boolean): Promise<void> {
  try {
    await inRegistryTurn(async () => {
      const registry = await readRegistry();
      const index = registry.packages.findIndex((item) => item.id === id);
      const record = registry.packages[index];
      if (!record || record.version !== version) return;
      if ((record.readinessError === PACKAGE_FILES_UNREADABLE) === unreadable) return;
      registry.packages[index] = unreadable
        ? { ...record, readiness: "error", readinessError: PACKAGE_FILES_UNREADABLE }
        : { ...record, readiness: "ready", readinessError: null };
      await writeRegistry(registry.packages);
    });
  } catch (error) {
    logger.warn(error, "[capability] Could not update package %s's files check", id);
  }
}

async function readInstalledAgentDefinitions(installed: InstalledCapabilityPackage) {
  const entrypoint = installed.manifest.entrypoints.agents;
  if (!entrypoint) return [];
  const file = await verifyInstalledPackageFile(installed, entrypoint);
  return packagedAgentDefinitionsSchema.parse(JSON.parse(await readTextFile(file)));
}

async function hydratePreviousManifest(installed: InstalledCapabilityPackage): Promise<InstalledCapabilityPackage> {
  if (installed.previousManifest || !installed.previousVersion) return installed;
  const manifestFile = packagePathInside(VERSIONS, installed.id, installed.previousVersion, "manifest.json");
  if (!pathExists(manifestFile)) return installed;
  const previousManifest = capabilityPackageManifestSchema.parse(JSON.parse(await readTextFile(manifestFile)));
  if (previousManifest.id !== installed.id || previousManifest.version !== installed.previousVersion) return installed;
  return { ...installed, previousManifest };
}

const hasPackageCode = ({ entrypoints }: CapabilityPackageManifest) =>
  Boolean(entrypoints.server || entrypoints.phoneServer || entrypoints.client);

/**
 * Whether this version's code stays off because this device did not download it from the official catalog (#11634): the
 * iPhone app's rule (getOfficialPackagesKey), so always false on a computer and on Android. The version came with the
 * data folder, out of another iPhone's backup for one. Its hashes prove nothing then, since installed.json came along.
 * `whenUnreadable` is the answer when the mark of its download is there and cannot be read.
 */
async function isCodeFromElsewhere(manifest: CapabilityPackageManifest, whenUnreadable = true): Promise<boolean> {
  const key = getOfficialPackagesKey();
  return key !== null && hasPackageCode(manifest) && !(await isPackageDownloadedHere(manifest, key, !whenUnreadable));
}

async function resolveServableInstalledPackage(
  installed: InstalledCapabilityPackage,
): Promise<InstalledCapabilityPackage | null> {
  const servable = await resolveReadyInstalledPackage(installed);
  return servable && !(await isCodeFromElsewhere(servable.manifest)) ? servable : null;
}

async function resolveReadyInstalledPackage(
  installed: InstalledCapabilityPackage,
): Promise<InstalledCapabilityPackage | null> {
  if (isInstalledCapabilityReady(installed)) return installed;
  const hydrated = await hydratePreviousManifest(installed);
  if (hydrated.status !== "restart-required" || !hydrated.previousVersion || !hydrated.previousManifest) return null;
  return {
    ...hydrated,
    version: hydrated.previousVersion,
    manifest: hydrated.previousManifest,
    optionalContentPacks: hydrated.previousOptionalContentPacks,
  };
}

async function verifyInstalledPackageFile(
  installed: InstalledCapabilityPackage,
  relativePath: string,
): Promise<string> {
  return (await readVerifiedInstalledPackageFile(installed, relativePath)).file;
}

async function verifyInstalledPackageFiles(
  installed: InstalledCapabilityPackage,
): Promise<Map<string, VerifiedInstalledPackageFile>> {
  const verified = new Map<string, VerifiedInstalledPackageFile>();
  for (const declaration of installed.manifest.files) {
    verified.set(
      normalizeArchivePath(declaration.path),
      await readVerifiedInstalledPackageFile(installed, declaration.path),
    );
  }
  return verified;
}

async function readInstalledAgentIds(installed: InstalledCapabilityPackage): Promise<string[]> {
  const ids = new Set([installed.id]);
  try {
    for (const definition of await readInstalledAgentDefinitions(installed)) ids.add(definition.id);
  } catch (error) {
    logger.warn(error, "Could not read agent definitions for package %s during cleanup", installed.id);
  }
  return [...ids];
}

export function findCompatibleCapabilityPackageUpdates(
  installedPackages: InstalledCapabilityPackage[],
  catalog: CapabilityCatalog,
  engineVersion = APP_VERSION,
) {
  const catalogById = new Map(catalog.packages.map((entry) => [entry.manifest.id, entry]));
  return installedPackages.flatMap((installed) => {
    if (NON_DOWNLOADABLE_CORE_PACKAGE_IDS.has(installed.id)) return [];
    const entry = catalogById.get(installed.id);
    if (!entry) return [];
    if (compareCapabilityPackageVersions(entry.manifest.version, installed.version) <= 0) return [];
    if (getCapabilityApiCompatibilityIssue(entry.manifest) || !supportsEngineVersion(entry, engineVersion)) return [];
    if (packageServerIssue(entry.manifest)) return [];
    return [{ installed, entry }];
  });
}

/** Decorate pending updates with the notes published for every version they install:
 *  each version above the installed one, up to and including the target, newest first.
 *
 *  Pure and separate from the fetch so the mapping is testable without a network,
 *  and so a notes document that is absent, unreadable, or has nothing in range for
 *  this package provably returns the update list unchanged. */
export function attachCapabilityReleaseNotes(
  updates: CapabilityPackageUpdate[],
  notes: CapabilityReleaseNotes | null,
): CapabilityPackageUpdate[] {
  if (!notes) return updates;
  return updates.map((update) => {
    const inRange = (notes.packages[update.id]?.versions ?? [])
      .filter(
        (entry) =>
          compareCapabilityPackageVersions(entry.version, update.installedVersion) > 0 &&
          compareCapabilityPackageVersions(entry.version, update.version) <= 0,
      )
      .sort((left, right) => compareCapabilityPackageVersions(right.version, left.version));
    if (inRange.length === 0) return update;
    return { ...update, releaseNotes: inRange, releaseHighlight: inRange.some((entry) => entry.highlight) };
  });
}

export function findPendingCapabilityPackageUpdates(
  installedPackages: InstalledCapabilityPackage[],
  catalog: CapabilityCatalog,
  declinedVersions: Readonly<Record<string, string>> = {},
  engineVersion = APP_VERSION,
): CapabilityPackageUpdate[] {
  return findCompatibleCapabilityPackageUpdates(installedPackages, catalog, engineVersion)
    .filter(({ installed, entry }) => declinedVersions[installed.id] !== entry.manifest.version)
    .map(({ installed, entry }) => ({
      id: installed.id,
      name: entry.manifest.name,
      installedVersion: installed.version,
      version: entry.manifest.version,
      artifactSha256: entry.artifact.sha256,
      ...(entry.manifest.contributions?.contentPacks
        ? {
            contentPacks: contentPacksForInstall(entry.manifest, installed),
            downloadBytes: packageDownloadBytes(entry, installed),
          }
        : {}),
      restartRequired: entry.manifest.restartRequired,
    }));
}

/** An Experience owns the Game surface. Since 1.373 one comes only as an Experience file, never a package zip. */
function isCatalogExperience(entry: CapabilityCatalogPackage) {
  return (
    entry.manifest.kind.includes("experience") || (entry.manifest.contributions?.slots ?? []).includes("game-surface")
  );
}

function isExperienceFileArtifact(entry: CapabilityCatalogPackage) {
  try {
    return new URL(entry.artifact.url).pathname.toLowerCase().endsWith(EXPERIENCE_FILE_EXTENSION);
  } catch {
    return false;
  }
}

/** A ruleset in the catalog comes as a ruleset package file (Capability API 1.374), never a package zip. */
const RULESET_FILE_CAPABILITY_MINOR = 374;

function isRulesetFileArtifact(entry: CapabilityCatalogPackage) {
  try {
    return new URL(entry.artifact.url).pathname.toLowerCase().endsWith(RULESET_PACKAGE_FILE_EXTENSION);
  } catch {
    return false;
  }
}

/** A downloaded package's files, as a zip's entries are read: by name, size and verified bytes. */
type PackageEntry = { entryName: string; size: number; read(maximum: number): Buffer };

/** A ruleset package file, read by the reader a player's ruleset import uses: its manifest as manifest.json,
 *  then each document as the bytes the manifest lists (which that reader has checked by size and sha256). */
function readRulesetFileEntries(bytes: Buffer): PackageEntry[] {
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error("This is not a ruleset package file.");
  }
  const read = readRulesetPackageFile(document);
  if (!read.ok) throw new Error(`The ruleset package file does not read: ${read.issues.join("; ")}`);
  const files = (document as { files: Record<string, string> }).files;
  const manifest = Buffer.from(read.manifest);
  return [
    { entryName: "manifest.json", size: manifest.length, read: () => manifest },
    ...Object.entries(files).map(([name, base64]) => {
      const data = Buffer.from(base64, "base64");
      return { entryName: name, size: data.length, read: () => data };
    }),
  ];
}

// A ruleset's language packs (Capability API 1.811)
// A catalog ruleset's translations are not in its file: the catalog lists one pack per language,
// `<id>-<version>.<lang>.json`, pinned by sha256 and size. Only the pack in the language the Engine is
// set to is fetched, kept in the installed version's folder under that name. Each install and each
// change of language fetches the one wanted and removes every other, so a version kept for rollback
// holds none. Without a pack (offline, none listed, one that is not the file listed) the ruleset reads
// in English, as it always could; the next install or change of language tries again.

const RULESET_LANGUAGE = capabilityPackagesPath("ruleset-language-v1.json");
/** One change of language at a time, so two pages cannot interleave their fetches and removals. */
let rulesetLanguageQueue: Promise<unknown> = Promise.resolve();

/** The language the Engine was last set to, for the packs: English until a page says otherwise. */
async function readRulesetLanguage(): Promise<string> {
  try {
    const parsed = JSON.parse(await readTextFile(RULESET_LANGUAGE)) as {
      schemaVersion?: unknown;
      language?: unknown;
    };
    return parsed.schemaVersion === 1 && typeof parsed.language === "string" && isRulesetLocaleCode(parsed.language)
      ? parsed.language
      : "en";
  } catch {
    return "en";
  }
}

async function writeRulesetLanguage(language: string) {
  await makeFolder(ROOT);
  await writeFileAtomic(RULESET_LANGUAGE, JSON.stringify({ schemaVersion: 1, language }), { mode: 0o600 });
}

function rulesetLocalePackFile(packageId: string, version: string, locale: string): string {
  const packageRoot = packagePathInside(VERSIONS, packageId, version);
  return packagePathInside(packageRoot, rulesetLocalePackFileName(packageId, version, locale));
}

/** The packs kept in one installed version's folder, by language. */
async function keptRulesetLocalePacks(packageId: string, version: string): Promise<Map<string, string>> {
  const prefix = `${packageId}-${version}.`;
  const kept = new Map<string, string>();
  const entries = await listFolderEntries(packagePathInside(VERSIONS, packageId, version)).catch(() => []);
  for (const entry of entries) {
    if (!entry.isFile || !entry.name.startsWith(prefix) || !entry.name.endsWith(".json")) continue;
    const locale = entry.name.slice(prefix.length, -".json".length);
    if (isRulesetLocaleCode(locale)) kept.set(locale, rulesetLocalePackFile(packageId, version, locale));
  }
  return kept;
}

/** A downloaded pack, held to what the catalog lists for it and read as a translation; throws why not. */
function verifyRulesetLocalePack(
  data: Buffer,
  pack: { sha256: string; bytes: number },
  locale: string,
  name: string,
): Record<string, string> {
  if (data.byteLength !== pack.bytes) throw new Error(`${name} is not the size the catalog lists`);
  if (sha256Hex(data) !== pack.sha256) throw new Error(`${name} does not match the checksum the catalog lists`);
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
  const read = readRulesetLocaleFile(document, locale, { name, pack: true });
  if (!read.ok) throw new Error(read.issue);
  return read.strings;
}

/** Whether a kept pack's bytes still read as a translation in `locale`, whatever the catalog lists now. */
function stillReadsAsPack(data: Buffer, locale: string, name: string): boolean {
  try {
    const document: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
    return readRulesetLocaleFile(document, locale, { name, pack: true }).ok;
  } catch {
    return false;
  }
}

export type RulesetLocalePackOutcome = "stored" | "kept" | "none" | "failed";

/**
 * Brings one installed ruleset's pack to `language`: the pack the catalog entry lists for it (or for the
 * language it is a kind of) is fetched, checked and kept, unless the very file is already there; then every
 * other pack of the package, in any of its versions, is removed. Without an entry for the installed version
 * (the catalog unread, or no longer listing that version) a pack already kept in the language stays, the
 * rest go. Never throws.
 */
async function syncRulesetLocalePack(
  installed: InstalledCapabilityPackage,
  language: string,
  entry: CapabilityCatalogPackage | null,
  download: (url: string, maximum: number) => Promise<Buffer> = fetchBytes,
): Promise<RulesetLocalePackOutcome> {
  let outcome: RulesetLocalePackOutcome = "none";
  let keep: string | null = null;
  try {
    const kept = await keptRulesetLocalePacks(installed.id, installed.version);
    const languages = rulesetTranslationLanguages(language);
    if (!entry || entry.manifest.id !== installed.id || entry.manifest.version !== installed.version) {
      keep = languages.map((each) => kept.get(each)).find((file) => file !== undefined) ?? null;
      if (keep) outcome = "kept";
    } else {
      const locale = languages.find((each) => entry.locales?.[each]);
      const pack = locale ? entry.locales![locale]! : null;
      if (locale && pack) {
        const file = rulesetLocalePackFile(installed.id, installed.version, locale);
        const name = rulesetLocalePackFileName(installed.id, installed.version, locale);
        const existing = kept.has(locale) ? await readPackageFile(file).catch(() => null) : null;
        let already = false;
        if (existing) {
          try {
            verifyRulesetLocalePack(existing, pack, locale, name);
            already = true;
          } catch {
            // Not the file listed now: fetched again below.
          }
        }
        if (already) {
          keep = file;
          outcome = "kept";
        } else {
          try {
            const data = await download(pack.url, Math.min(pack.bytes + 1, RULESET_LOCALE_MAX_BYTES + 1));
            verifyRulesetLocalePack(data, pack, locale, name);
            await writeFileAtomic(file, data, { mode: 0o600 });
            keep = file;
            outcome = "stored";
          } catch (error) {
            logger.warn(
              error,
              "[capability/rulesets] The %s language pack of %s %s was not kept; it reads in English",
              locale,
              installed.id,
              installed.version,
            );
            outcome = "failed";
            // The pack already kept in this language stays until a replacement is stored, while it
            // still reads as a translation.
            if (existing && stillReadsAsPack(existing, locale, name)) keep = file;
          }
        }
      }
    }
    await pruneRulesetLocalePacks(installed.id, keep);
  } catch (error) {
    logger.warn(error, "[capability/rulesets] Could not bring the language packs of %s up to date", installed.id);
    return "failed";
  }
  return outcome;
}

/** Removes every pack of a package, in every version kept, but `keep`. */
async function pruneRulesetLocalePacks(packageId: string, keep: string | null) {
  const versions = await listFolderEntries(packagePathInside(VERSIONS, packageId)).catch(() => []);
  for (const version of versions) {
    if (!version.isDirectory) continue;
    for (const file of (await keptRulesetLocalePacks(packageId, version.name)).values()) {
      if (file !== keep) await removeFileIfPresent(file);
    }
  }
}

/** The pack an installed ruleset keeps in `locale`, read: null when none is kept in that language. */
async function readRulesetLocalePack(
  installed: InstalledCapabilityPackage,
  locale: string,
): Promise<{ sha256: string; data: Buffer } | { issue: string } | null> {
  if (!isRulesetLocaleCode(locale)) return null;
  const name = rulesetLocalePackFileName(installed.id, installed.version, locale);
  let data: Buffer;
  try {
    const file = rulesetLocalePackFile(installed.id, installed.version, locale);
    const stats = await linkInfo(file);
    if (!stats.isFile) return null;
    if (stats.size > RULESET_LOCALE_MAX_BYTES)
      return { issue: `${name} is ${stats.size} bytes, over the ${RULESET_LOCALE_MAX_BYTES}-byte limit` };
    data = await readPackageFile(file);
  } catch {
    return null;
  }
  return { sha256: sha256Hex(data), data };
}

/** Installs a catalog entry through the caller's download rather than the network, for regressions. */
export function installCatalogPackageForTests(
  entry: CapabilityCatalogPackage,
  download: (url: string, maximum: number) => Promise<Buffer>,
) {
  return installCatalogPackage(entry, false, download);
}

/** A catalog Experience the Engine will install: a data-only Experience published as an Experience file. */
function isInstallableCatalogExperience(entry: CapabilityCatalogPackage) {
  return entry.manifest.kind.includes("experience") && isExperienceFileArtifact(entry);
}

async function installCatalogPackage(
  entry: CapabilityCatalogPackage,
  activateDuringStartup = false,
  download: (url: string, maximum: number) => Promise<Buffer> = fetchBytes,
  reviewed: ContentPack[] = [],
) {
  const { manifest, artifact } = entry;
  const current = (await readRegistry()).packages.find((item) => item.id === manifest.id);
  const packs = contentPacksForInstall(manifest, current);
  if (manifest.contributions?.contentPacks) {
    if (activateDuringStartup)
      throw new CapabilityPackageCompatibilityError("Content packs require installation from the Agent organizer.");
    contentPackRoot();
  }
  if (JSON.stringify(packs) !== JSON.stringify(reviewed)) {
    throw new CapabilityPackageVersionMismatchError("The content packs changed. Review the download and try again.");
  }
  const isRuleset = manifest.kind.includes("ruleset");
  if (isRuleset && !isRulesetFileArtifact(entry)) {
    throw new Error(
      `${manifest.name} is a ruleset packaged as a zip. Rulesets install only from a ${RULESET_PACKAGE_FILE_EXTENSION} file.`,
    );
  }
  if (isRuleset && artifact.bytes > RULESET_PACKAGE_FILE_MAX_BYTES) {
    throw new Error(`${manifest.name} is larger than a ruleset package file may be`);
  }
  if (
    isRuleset &&
    (manifest.schemaVersion === 1 ||
      (manifest.capabilityApi.major === 1 && manifest.capabilityApi.minor < RULESET_FILE_CAPABILITY_MINOR))
  ) {
    throw new Error(
      `A ruleset published as a ruleset file needs Capability API 1.${RULESET_FILE_CAPABILITY_MINOR} or newer`,
    );
  }
  // A catalog ruleset's translations are its language packs (1.811), never files inside it.
  if (isRuleset && (manifest.contributions?.assets?.paths ?? []).some(isRulesetLocaleAssetPath)) {
    throw new Error(
      `${manifest.name} carries its translations inside its file. A catalog ruleset lists them as language packs.`,
    );
  }

  if (isCatalogExperience(entry) && !isInstallableCatalogExperience(entry)) {
    throw new Error(
      `${manifest.name} is an Experience packaged as a zip. Experiences install only from an ${EXPERIENCE_FILE_EXTENSION} file.`,
    );
  }
  const installIssue = getCapabilityPackageInstallIssue(manifest);
  if (installIssue) throw new CapabilityPackageCompatibilityError(installIssue);
  const initiallyInstalled = await readInstalledVersion(manifest.id);
  assertNotDowngrade(initiallyInstalled, manifest.version);
  const capabilityApiIssue = getCapabilityApiCompatibilityIssue(manifest);
  if (capabilityApiIssue) throw new CapabilityPackageCompatibilityError(capabilityApiIssue);
  if (!supportsEngineVersion(entry, APP_VERSION)) {
    throw new CapabilityPackageCompatibilityError(
      `Package requires Marinara Engine ${manifest.engine.min} to below ${manifest.engine.maxExclusive}`,
    );
  }
  const serverIssue = packageServerIssue(manifest);
  if (serverIssue) throw new CapabilityPackageCompatibilityError(serverIssue);
  const downloadKey = getOfficialPackagesKey();
  if (downloadKey === "" && hasPackageCode(manifest)) {
    throw new NotAvailableOnDeviceError(
      manifest.name,
      `${manifest.name} can't be installed now, because the app could not read this device's keychain. Close the app and open it again, then try once more.`,
    );
  }
  const archive = await download(artifact.url, Math.min(artifact.bytes + 1, MAX_ARTIFACT_BYTES));
  if (archive.byteLength !== artifact.bytes) throw new Error("Downloaded package size does not match the catalog");
  const digest = sha256Hex(archive);
  if (digest !== artifact.sha256) throw new Error("Downloaded package checksum does not match the catalog");
  if (isCatalogExperience(entry)) {
    // The same reader, checks and sanitizing as an Experience file a player imports, held to the catalog's manifest.
    const installed = await installExperienceFile(
      (async function* () {
        yield new Uint8Array(archive);
      })(),
      { expectedManifest: manifest, activateDuringStartup },
    );
    return { ...installed, usesDecisions: false };
  }

  let entries: PackageEntry[];
  if (isRuleset) entries = readRulesetFileEntries(archive);
  else {
    const zip = openZipArchive(archive, PACKAGE_ARCHIVE_BUDGET);
    entries = validatePackageArchiveEntries(zip);
  }
  const manifestEntry = entries.find((item) => item.entryName === "manifest.json");
  if (!manifestEntry || manifestEntry.size > MAX_MANIFEST_BYTES) {
    throw new Error("Package manifest is missing or too large");
  }
  const manifestBytes = manifestEntry.read(MAX_MANIFEST_BYTES);
  const installedManifest = capabilityPackageManifestSchema.parse(JSON.parse(manifestBytes.toString("utf8")));
  if (JSON.stringify(installedManifest) !== JSON.stringify(manifest)) {
    throw new Error("Artifact manifest does not match the catalog");
  }
  const declaredFiles = new Map(installedManifest.files.map((file) => [normalizeArchivePath(file.path), file]));
  if (declaredFiles.size !== installedManifest.files.length)
    throw new Error("Package manifest declares duplicate files");
  // Case-folded too: on the case-insensitive filesystems this app ships to,
  // case-only "distinct" declarations extract onto a single file and the
  // losing declaration's hash can never verify (review finding on #5091).
  const caseFoldedPaths = new Set(installedManifest.files.map((file) => normalizeArchivePath(file.path).toLowerCase()));
  if (caseFoldedPaths.size !== installedManifest.files.length)
    throw new Error("Package manifest declares files that collide on case-insensitive filesystems");
  const payloadEntries = entries.filter((item) => item.entryName !== "manifest.json");
  if (payloadEntries.length !== declaredFiles.size) throw new Error("Package contains undeclared or missing files");
  const verifiedFiles = new Map<string, Buffer>();
  for (const item of payloadEntries) {
    const name = normalizeArchivePath(item.entryName);
    const declaration = declaredFiles.get(name);
    if (!declaration) throw new Error(`Package contains undeclared file ${name}`);
    if (item.size !== declaration.bytes) throw new Error(`Package file size mismatch for ${name}`);
    const data = item.read(declaration.bytes);
    if (sha256Hex(data) !== declaration.sha256) {
      throw new Error(`Package file checksum mismatch for ${name}`);
    }
    verifiedFiles.set(name, data);
  }
  for (const entrypoint of Object.values(installedManifest.entrypoints)) {
    if (entrypoint && !declaredFiles.has(normalizeArchivePath(entrypoint))) {
      throw new Error(`Package entrypoint is not declared: ${entrypoint}`);
    }
  }
  const agentDetailIds = installedManifest.contributions?.agentDetail?.agentIds ?? [];
  if (agentDetailIds.length > 0 && !installedManifest.entrypoints.client) {
    throw new Error("Agent detail contributions require a client entrypoint");
  }
  if (agentDetailIds.length > 0 && !installedManifest.entrypoints.agents) {
    throw new Error("Agent detail contributions require agent definitions");
  }
  let usesDecisions = false;
  if (installedManifest.entrypoints.agents) {
    const agentsPath = normalizeArchivePath(installedManifest.entrypoints.agents);
    const agentsFile = verifiedFiles.get(agentsPath);
    if (!agentsFile) throw new Error("Package agent definitions are missing");
    const agentDefinitions = packagedAgentDefinitionsSchema.parse(JSON.parse(agentsFile.toString("utf8")));
    usesDecisions = containsDecisionStatements(agentDefinitions);
    for (const agentId of agentDetailIds) {
      const detailIssue = getCapabilityAgentDetailDefinitionIssue(agentId, agentDefinitions);
      if (detailIssue) throw new Error(detailIssue);
    }
  }
  // Run again now that the ruleset's verified bytes are here: what the manifest could be judged on
  // was already checked before the download, and this adds the one gate that needs the file itself.
  const rulesetBytes = verifiedFiles.get(RULESET_ASSET_PATH);
  if (rulesetBytes) {
    let rulesetDocument: unknown;
    try {
      rulesetDocument = JSON.parse(rulesetBytes.toString("utf8"));
    } catch {
      rulesetDocument = undefined;
    }
    // The catalog files are here too, and a scaled row can sit in one of them rather than inline.
    const catalogDocuments = new Map<string, unknown>();
    for (const [name, data] of verifiedFiles) {
      if (!isRulesetCatalogAssetPath(name)) continue;
      try {
        catalogDocuments.set(name, JSON.parse(data.toString("utf8")));
      } catch {
        // An unreadable catalog file is the catalog route's story to tell, with the author's own
        // issue lines; it has never been a reason to refuse the install.
      }
    }
    const rulesetIssue = getCapabilityPackageInstallIssue(installedManifest, rulesetDocument, catalogDocuments);
    if (rulesetIssue) throw new Error(rulesetIssue);
  }

  if (packs.length) {
    await pruneContentPacks(manifest.id, current, packs);
    await prepareContentPacks(contentPackRoot(), manifest.id, packs);
  }
  const temporary = capabilityPackagesPath(`.install-${manifest.id}-${Date.now()}`);
  await makeEmptyFolder(temporary);
  try {
    await writeStagedPackageFile(temporary, "manifest.json", manifestBytes);
    for (const [name, data] of verifiedFiles) await writeStagedPackageFile(temporary, name, data);
    if (downloadKey) await markStagedPackageDownloaded(temporary, manifest, downloadKey);
    const installed = await commitPackageInstall(manifest, temporary, activateDuringStartup, packs);
    if (
      manifest.contributions?.contentPacks ||
      current?.manifest.contributions?.contentPacks ||
      current?.previousManifest?.contributions?.contentPacks
    )
      await pruneContentPacks(manifest.id, installed);
    // Then its pack in the Engine's language, if the catalog lists one; the version before it keeps none.
    if (isRuleset) await syncRulesetLocalePack(installed, await readRulesetLanguage(), entry, download);
    return { ...installed, usesDecisions };
  } finally {
    await removeFolder(temporary);
  }
}

/** A startup migration's unattended install. False when this Engine refuses the entry before downloading it
 *  (a newer capability API, an Engine range without this version, or an install issue): no retry of this Engine
 *  can install it, so it must not fail the migration. Any other failure, a download one included, still throws. */
async function installCatalogPackageDuringStartup(entry: CapabilityCatalogPackage): Promise<boolean> {
  try {
    await installCatalogPackage(entry, true);
    return true;
  } catch (error) {
    if (!(error instanceof CapabilityPackageCompatibilityError)) throw error;
    logger.warn(
      error,
      "[capability] Startup migration skipped %s %s, which this Engine cannot install",
      entry.manifest.id,
      entry.manifest.version,
    );
    return false;
  }
}

/** Moves a package's verified files, written to `temporary`, into place and records it installed. */
async function commitPackageInstall(
  manifest: CapabilityPackageManifest,
  temporary: string,
  activateDuringStartup = false,
  packs: ContentPack[] = [],
): Promise<InstalledCapabilityPackage> {
  const installed = await inRegistryTurn(async () => {
    const registry = await readRegistry();
    const registryPrevious = registry.packages.find((item) => item.id === manifest.id);
    const previous = registryPrevious ? await hydratePreviousManifest(registryPrevious) : undefined;
    const activePrevious =
      previous?.status === "restart-required" && previous.previousVersion && previous.previousManifest
        ? {
            version: previous.previousVersion,
            manifest: previous.previousManifest,
            optional: previous.previousOptionalContentPacks,
          }
        : previous
          ? { version: previous.version, manifest: previous.manifest, optional: previous.optionalContentPacks }
          : null;
    assertNotDowngrade(await readInstalledVersion(manifest.id), manifest.version);
    if (JSON.stringify(contentPacksForInstall(manifest, previous)) !== JSON.stringify(packs)) {
      throw new CapabilityPackageVersionMismatchError("The selected packs changed. Review the download and try again.");
    }
    await moveStagedPackageIntoPlace(temporary, manifest.id, manifest.version);
    const record: InstalledCapabilityPackage = {
      id: manifest.id,
      version: manifest.version,
      manifest,
      installedAt: new Date().toISOString(),
      status: manifest.restartRequired && !activateDuringStartup ? "restart-required" : "active",
      error: null,
      readiness: manifest.entrypoints.server ? "pending" : "ready",
      readinessError: null,
      legacy: false,
      ...(manifest.contributions?.contentPacks
        ? { optionalContentPacks: packs.filter((pack) => !pack.required).map((pack) => pack.id) }
        : {}),
      // One whose mark cannot be read now stays the version to go back to: it is checked again before it runs.
      ...(activePrevious &&
      activePrevious.version !== manifest.version &&
      !(await isCodeFromElsewhere(activePrevious.manifest, false))
        ? {
            previousVersion: activePrevious.version,
            previousManifest: activePrevious.manifest,
            previousOptionalContentPacks: activePrevious.optional,
          }
        : {}),
    };
    await writeRegistry([...registry.packages.filter((item) => item.id !== manifest.id), record]);
    // What an earlier start of this package marked says nothing about the version that replaced it.
    unsavedRuntimeStates.delete(manifest.id);
    return record;
  });
  try {
    await clearDeclinedUpdate(manifest.id);
  } catch (error) {
    logger.warn(error, "Could not clear the deferred update marker for capability package %s", manifest.id);
  }
  return installed;
}

/**
 * Installs an Experience file (Capability API 1.373) as it streams in: a data-only Experience, its manifest
 * checked before any file is kept, each file written straight to disk as it decodes and checked against
 * the manifest's size and sha256, so neither the upload nor any one file is ever held whole. Anything
 * out of place stops the import and removes what it wrote.
 */
async function installExperienceFile(
  source: AsyncIterable<Uint8Array>,
  options: { expectedManifest?: CapabilityPackageManifest; activateDuringStartup?: boolean } = {},
): Promise<InstalledCapabilityPackage> {
  /** A check shared with catalog installs, its refusal told as the file's. */
  const fileCheck = <T>(check: () => T): T => {
    try {
      return check();
    } catch (error) {
      throw new ExperienceFileError(error instanceof Error ? error.message : String(error));
    }
  };
  const reader = new ExperienceFileReader();
  const temporary = capabilityPackagesPath(
    `.import-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );
  let manifest: CapabilityPackageManifest | null = null;
  let rawManifest: unknown = null;
  let declared = new Map<string, CapabilityPackageManifest["files"][number]>();
  const written = new Set<string>();
  let current: {
    path: string;
    declaration: CapabilityPackageManifest["files"][number];
    bytes: number;
    writer: StagedPackageFileWriter;
  } | null = null;

  const onManifest = async (raw: unknown) => {
    const read = readExperienceFileManifest(raw);
    if (!read.ok) throw new ExperienceFileError(`This experience file cannot be imported: ${read.issues.join("; ")}`);
    const next = read.manifest;
    if (options.expectedManifest && JSON.stringify(next) !== JSON.stringify(options.expectedManifest)) {
      throw new ExperienceFileError("The experience file's manifest does not match the catalog");
    }
    const issue = getCapabilityApiCompatibilityIssue(next) ?? getCapabilityPackageInstallIssue(next);
    if (issue) throw new ExperienceFileError(issue);
    if (
      compareCapabilityPackageVersions(APP_VERSION, next.engine.min) < 0 ||
      compareCapabilityPackageVersions(APP_VERSION, next.engine.maxExclusive) >= 0
    ) {
      throw new ExperienceFileError(
        `This Experience needs Marinara Engine ${next.engine.min} to below ${next.engine.maxExclusive}`,
      );
    }
    const existing = (await readRegistry()).packages.find((item) => item.id === next.id);
    if (existing && !existing.manifest.kind.includes("experience")) {
      throw new ExperienceFileError(
        `${existing.manifest.name} is already installed under the id ${next.id}, and it is not an Experience`,
      );
    }
    const installedVersion = await readInstalledVersion(next.id);
    fileCheck(() => assertNotDowngrade(installedVersion, next.version));
    declared = new Map(next.files.map((file) => [fileCheck(() => normalizeArchivePath(file.path)), file]));
    if (declared.size !== next.files.length) throw new ExperienceFileError("The manifest lists a file twice");
    const caseFolded = new Set([...declared.keys()].map((path) => path.toLowerCase()));
    if (caseFolded.size !== declared.size) {
      throw new ExperienceFileError("The manifest lists files whose names differ only in case");
    }
    if (declared.has("manifest.json")) throw new ExperienceFileError("manifest.json is the manifest's own name");
    const needed = next.files.reduce((total, file) => total + file.bytes, 0);
    await makeFolder(ROOT);
    const space = await freeDiskBytes(ROOT).catch(() => null);
    if (space !== null && space < needed + 16 * 1024 * 1024) {
      throw new ExperienceFileError("There is not enough free disk space to import this Experience");
    }
    await makeEmptyFolder(temporary);
    manifest = next;
    rawManifest = raw;
  };

  try {
    const handle = async (event: ExperienceFileEvent) => {
      switch (event.type) {
        case "manifest":
          await onManifest(event.manifest);
          return;
        case "file-start": {
          const path = fileCheck(() => normalizeArchivePath(event.path));
          const declaration = declared.get(path);
          if (!declaration)
            throw new ExperienceFileError(`The experience file holds ${path}, which its manifest does not list`);
          current = {
            path,
            declaration,
            bytes: 0,
            writer: await createStagedPackageFile(temporary, path),
          };
          return;
        }
        case "file-data": {
          const file = current!;
          file.bytes += event.data.length;
          if (file.bytes > file.declaration.bytes) {
            throw new ExperienceFileError(`${file.path} is larger than its manifest says`);
          }
          await file.writer.write(event.data);
          return;
        }
        case "file-end": {
          const file = current!;
          current = null;
          await file.writer.close();
          if (file.bytes !== file.declaration.bytes) {
            throw new ExperienceFileError(`${file.path} is not the size its manifest says`);
          }
          if (file.writer.sha256Hex() !== file.declaration.sha256) {
            throw new ExperienceFileError(`${file.path} does not match its manifest's checksum`);
          }
          written.add(file.path);
          return;
        }
        case "end":
          return;
      }
    };
    for await (const chunk of source) {
      for (const event of reader.push(chunk)) await handle(event);
    }
    for (const event of reader.finish()) await handle(event);
    if (!manifest) throw new ExperienceFileError("The experience file has no manifest");
    const missing = [...declared.keys()].filter((path) => !written.has(path));
    if (missing.length) {
      throw new ExperienceFileError(`The experience file is missing ${missing.slice(0, 3).join(", ")}`);
    }
    // Each file is kept only as what it says it is, without its metadata; the installed manifest
    // records the bytes that are stored, so serving still verifies every file.
    const stored = new Map<string, { sha256: string; bytes: number }>();
    for (const path of written) {
      const original = await readPackageFile(packagePathInside(temporary, path));
      const sanitized = sanitizeExperienceAsset(path, original);
      if (sanitized.equals(original)) continue;
      await writeStagedPackageFile(temporary, path, sanitized);
      stored.set(path, { sha256: sha256Hex(sanitized), bytes: sanitized.length });
    }
    const restate = <T extends { path: string; sha256: string; bytes: number }>(file: T): T => {
      const replaced = stored.get(normalizeArchivePath(file.path));
      return replaced ? { ...file, ...replaced } : file;
    };
    // Set by onManifest inside the reader's callbacks, which TypeScript does not follow.
    const read = manifest as CapabilityPackageManifest;
    const storedManifest: CapabilityPackageManifest = { ...read, files: read.files.map(restate) };
    const raw = rawManifest as { files: Array<{ path: string; sha256: string; bytes: number }> };
    const storedRaw = { ...raw, files: raw.files.map(restate) };
    await writeStagedPackageFile(temporary, "manifest.json", `${JSON.stringify(storedRaw, null, 2)}\n`);
    return await commitPackageInstall(storedManifest, temporary, options.activateDuringStartup);
  } finally {
    const unfinished = current as { writer: StagedPackageFileWriter } | null;
    if (unfinished) await unfinished.writer.close().catch(() => undefined);
    await removeFolder(temporary);
  }
}

function fetchCatalogDocument(url: string, fetchCatalog: typeof safeFetch) {
  return fetchCatalog(url, {
    policy: { allowedProtocols: ["https:"] },
    maxResponseBytes: 2 * 1024 * 1024,
    allowedContentTypes: ["application/json", "text/plain"],
    // The fixed catalog remains size-capped and must pass its Zod schema even
    // when a network intermediary strips the Content-Type header. text/plain is
    // also what raw.githubusercontent.com answers a missing overlay with, so the
    // absent-overlay case reaches the status check instead of being rejected as
    // a disallowed content type.
    allowMissingContentType: true,
    decodeCompressedResponse: true,
    headers: {
      Accept: "application/json, text/plain;q=0.9",
      "User-Agent": `MarinaraEngine/${APP_VERSION}`,
    },
    signal: AbortSignal.timeout(15_000),
    agentOptions: { bodyTimeout: 15_000, headersTimeout: 15_000 },
  });
}

/** Sort the merged catalog deterministically regardless of the server's locale. */
const CATALOG_SORT_COLLATOR = new Intl.Collator("en");

/** Staging-only entries from the preview overlay, or [] — never throws.
 *
 *  The overlay is absent whenever no package is marked staging-only, which is its
 *  normal steady state, and raw.githubusercontent.com answers that with a 404.
 *  catalog() has no cache and no stale fallback, so letting anything here
 *  propagate would blank the Agents browser and the update prompter for every
 *  package at once — an unreleased package is never worth that. */
async function fetchPreviewCatalogPackages(
  previewCatalogUrl: string | null,
  fetchCatalog: typeof safeFetch,
): Promise<CapabilityCatalogPackage[]> {
  if (!previewCatalogUrl) return [];
  try {
    const response = await fetchCatalogDocument(previewCatalogUrl, fetchCatalog);
    if (response.status === 404) {
      logger.debug("No Agent preview overlay is published at %s", previewCatalogUrl);
      return [];
    }
    if (!response.ok) {
      logger.warn("Agent preview overlay request failed with HTTP %d", response.status);
      return [];
    }
    const { catalog, droppedEntries, droppedIds } = parseCapabilityCatalogWithCompat(await response.json());
    if (droppedEntries > 0) {
      logger.warn(
        "Skipped %d Agent preview overlay entr%s this Engine version cannot parse: %s",
        droppedEntries,
        droppedEntries === 1 ? "y" : "ies",
        droppedIds.join(", "),
      );
    }
    return catalog.packages.filter((entry) => {
      // Dropped rather than fatal, unlike the published path: a tampered stable
      // catalog must stop everything, but one bad preview entry must not.
      const sourceIssue = getCapabilityPackageArtifactSourceIssue(entry, previewCatalogUrl);
      if (sourceIssue) logger.warn("Ignoring an Agent preview overlay entry: %s", sourceIssue);
      return !sourceIssue;
    });
  } catch (error) {
    logger.warn(error, "Could not read the Agent preview overlay; continuing with the published catalog");
    return [];
  }
}

/** Cached merged notes document, or null when nothing could be read.
 *
 *  One cache serves both the update prompt and the catalog detail sheet, so opening
 *  Download Agents right after dismissing a prompt costs no second request. */
let releaseNotesCache: { at: number; notes: CapabilityReleaseNotes | null } | null = null;

/** Read one notes document. Never throws and never rejects: notes are decoration.
 *
 *  Absent (404), unreachable, malformed, or over a cap all mean the same thing to
 *  every caller — no notes — and must leave installing and updating exactly as they
 *  behave on a catalog that publishes none. */
async function fetchReleaseNotesDocument(
  url: string,
  fetchNotes: typeof safeFetch,
): Promise<CapabilityReleaseNotes | null> {
  try {
    const response = await fetchCatalogDocument(url, fetchNotes);
    if (response.status === 404) {
      logger.debug("No Agent release notes are published at %s", url);
      return null;
    }
    if (!response.ok) {
      logger.warn("Agent release notes request failed with HTTP %d", response.status);
      return null;
    }
    const parsed = capabilityReleaseNotesSchema.safeParse(await response.json());
    if (!parsed.success) {
      logger.warn("Ignoring an Agent release notes document this Engine cannot parse: %s", parsed.error.message);
      return null;
    }
    return parsed.data;
  } catch (error) {
    logger.warn(error, "Could not read Agent release notes; continuing without them");
    return null;
  }
}

async function readReleaseNotes(
  fetchNotes: typeof safeFetch = safeFetch,
  notesUrl: string | null = RELEASE_NOTES_URL,
  previewNotesUrl: string | null = resolveCapabilityReleaseNotesUrl(PREVIEW_CATALOG_URL),
): Promise<CapabilityReleaseNotes | null> {
  if (releaseNotesCache && Date.now() - releaseNotesCache.at < RELEASE_NOTES_TTL_MS) return releaseNotesCache.notes;
  if (!notesUrl) {
    releaseNotesCache = { at: Date.now(), notes: null };
    return null;
  }
  const published = await fetchReleaseNotesDocument(notesUrl, fetchNotes);
  // Preview-overlay packages publish their notes in the overlay's own sidecar. A
  // published id always wins, mirroring how catalog() resolves the same collision.
  const preview = previewNotesUrl ? await fetchReleaseNotesDocument(previewNotesUrl, fetchNotes) : null;
  const notes =
    published || preview
      ? { schemaVersion: 1 as const, packages: { ...(preview?.packages ?? {}), ...(published?.packages ?? {}) } }
      : null;
  releaseNotesCache = { at: Date.now(), notes };
  return notes;
}

/** Test seam: drops the cached notes document so a regression can serve a new one. */
export function resetCapabilityReleaseNotesCache() {
  releaseNotesCache = null;
  storeCache.clear();
}

type CapabilityStoreListings = Map<string, CapabilityStoreListing>;
const withStoreListing = (store: CapabilityStoreListing | undefined) => (store ? { store } : {});
type StoreData = { listings: CapabilityStoreListings; kits: CapabilityStoreKit[] };
const storeCache = new Map<string, { at: number } & StoreData>();

/** A sidecar path as an absolute https URL on the sidecar's own origin, or undefined. */
// Same host, not same repo: on raw.githubusercontent.com any repo passes. Images only, so that is fine.
function resolveStoreAssetUrl(path: string | undefined, storeUrl: string): string | undefined {
  if (!path) return undefined;
  try {
    const url = new URL(path, storeUrl);
    return url.protocol === "https:" && url.origin === new URL(storeUrl).origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Read one store sidecar. Like the notes it is decoration: a missing, unreachable or
 * malformed document yields no listings and the Organizer falls back to catalog
 * categories. Each entry is parsed on its own so one bad entry drops only itself.
 */
async function readStoreListings(storeUrl: string | null, fetchStore: typeof safeFetch): Promise<StoreData> {
  const listings: CapabilityStoreListings = new Map();
  const kits: CapabilityStoreKit[] = [];
  if (!storeUrl) return { listings, kits };
  const cached = storeCache.get(storeUrl);
  if (cached && Date.now() - cached.at < RELEASE_NOTES_TTL_MS) return cached;
  try {
    const response = await fetchCatalogDocument(storeUrl, fetchStore);
    if (response.ok) {
      const document = z
        .object({
          schemaVersion: z.literal(1),
          packages: z.record(z.string().max(80), z.unknown()),
          // Optional extras parse on their own below, so a bad one never drops the listings.
          kits: z.unknown().optional(),
        })
        .safeParse(await response.json());
      for (const [id, raw] of Object.entries(document.success ? document.data.packages : {})) {
        const entry = capabilityStoreEntrySchema.safeParse(raw);
        if (!entry.success) continue;
        const { iconPath, bannerPath, bannerSmallPath, previews, ...rest } = entry.data;
        const previewUrls = (previews ?? []).flatMap((path) => resolveStoreAssetUrl(path, storeUrl) ?? []);
        listings.set(id, {
          ...rest,
          iconUrl: resolveStoreAssetUrl(iconPath, storeUrl),
          bannerUrl: resolveStoreAssetUrl(bannerPath, storeUrl),
          bannerSmallUrl: resolveStoreAssetUrl(bannerSmallPath, storeUrl),
          ...(previewUrls.length ? { previewUrls } : {}),
        });
      }
      const kitList = z
        .array(z.unknown())
        .max(20)
        .safeParse(document.success ? (document.data.kits ?? []) : []);
      for (const raw of kitList.success ? kitList.data : []) {
        const kit = capabilityStoreKitSchema.safeParse(raw);
        if (kit.success) kits.push(kit.data);
      }
      if (!document.success) logger.warn("Ignoring an Agent store document this Engine cannot parse: %s", storeUrl);
    } else if (response.status !== 404) {
      logger.warn("Agent store request failed with HTTP %d", response.status);
    }
  } catch (error) {
    logger.warn(error, "Could not read Agent store data; continuing without it");
  }
  storeCache.set(storeUrl, { at: Date.now(), listings, kits });
  return { listings, kits };
}

function checkCatalogHostStatus(status: number) {
  if (status === 429 || (status >= 500 && status < 600)) throw new CatalogUnreachableError(`HTTP ${status}`);
}

export const capabilityPackageManager = {
  async catalog(
    fetchCatalog: typeof safeFetch = safeFetch,
    previewCatalogUrl: string | null = PREVIEW_CATALOG_URL,
    includeStore = true,
  ): Promise<StampedCapabilityCatalog> {
    // Started first so a slow sidecar overlaps the catalog fetch; readStoreListings never rejects.
    const storesPromise = includeStore
      ? Promise.all([
          readStoreListings(STORE_URL, fetchCatalog),
          readStoreListings(resolveCapabilityReleaseNotesUrl(previewCatalogUrl, "store.json"), fetchCatalog),
        ])
      : Promise.resolve([
          { listings: new Map(), kits: [] },
          { listings: new Map(), kits: [] },
        ]);
    let response: Response;
    try {
      response = await fetchCatalogDocument(CATALOG_URL, fetchCatalog);
    } catch (error) {
      if (error instanceof OutboundUrlPolicyError) throw error;
      // A proxy can return an HTML 429 or 5xx that safeFetch refuses before returning a Response.
      if (error instanceof OutboundResponseError) {
        checkCatalogHostStatus(error.responseStatus);
        throw error;
      }
      // fetch wraps connection failures in a TypeError. DNS lookup can also reject directly.
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      const code = cause && typeof cause === "object" && "code" in cause ? cause.code : undefined;
      const reason =
        typeof code === "string" && /^[A-Z0-9_]{1,64}$/u.test(code)
          ? code
          : cause instanceof Error && cause.name === "TimeoutError"
            ? "timeout"
            : "network";
      throw new CatalogUnreachableError(reason);
    }
    checkCatalogHostStatus(response.status);
    if (!response.ok) throw new Error(`Catalog request failed with HTTP ${response.status}`);
    // Per-entry tolerant: a catalog entry built for a NEWER Engine (unknown
    // manifest keys under this Engine's strict schemas) is dropped with a log
    // instead of failing the whole document — all-or-nothing parsing would
    // brick browsing, install, and updates for every package at once.
    const { catalog, droppedEntries, droppedIds } = parseCapabilityCatalogWithCompat(await response.json());
    if (droppedEntries > 0) {
      logger.warn(
        "Skipped %d Agent catalog entr%s this Engine version cannot parse (likely built for a newer Engine): %s",
        droppedEntries,
        droppedEntries === 1 ? "y" : "ies",
        droppedIds.join(", "),
      );
    }
    for (const entry of catalog.packages) {
      const sourceIssue = getCapabilityPackageArtifactSourceIssue(entry, CATALOG_URL);
      if (sourceIssue) throw new Error(sourceIssue);
    }
    const publishedIds = new Set(catalog.packages.map((entry) => entry.manifest.id));
    const previewPackages = (await fetchPreviewCatalogPackages(previewCatalogUrl, fetchCatalog)).filter((entry) => {
      // The overlay only ever holds packages the published lanes do NOT carry, so
      // an id in both means the catalog build is inconsistent. Keep what stable
      // users already receive and carry on rather than failing the catalog.
      if (!publishedIds.has(entry.manifest.id)) return true;
      logger.warn(
        "Agent preview overlay also lists published package %s; keeping the published entry",
        entry.manifest.id,
      );
      return false;
    });
    const [publishedStore, previewStore] = await storesPromise;
    const decorate = (
      entry: CapabilityCatalogPackage,
      sourceUrl: string,
      preview: boolean,
    ): StampedCapabilityCatalogPackage => ({
      ...entry,
      ...withStoreListing((preview ? previewStore : publishedStore).listings.get(entry.manifest.id)),
      // Assigned here from the source URL and nowhere else. `preview` is absent
      // from the strict downloaded-entry schema, so a published or custom
      // catalog cannot ship an entry that claims preview provenance for itself
      // and then ride through this spread.
      ...(preview ? { preview: true as const } : {}),
      iconUrl: resolveCapabilityPackageIconUrl(entry, sourceUrl),
      artifact: {
        ...entry.artifact,
        url: resolveCapabilityPackageArtifactUrl(entry, sourceUrl),
      },
      ...(entry.locales ? { locales: resolveCapabilityPackageLocaleUrls(entry, sourceUrl) } : {}),
      ...(entry.documentationUrl
        ? { documentationUrl: resolveCapabilityPackageDocumentationUrl(entry.documentationUrl, sourceUrl) }
        : {}),
    });

    // Re-sorted because the two documents are each sorted only within
    // themselves and the client renders catalog order as-is.
    const packages = [
      ...catalog.packages.map((entry) => decorate(entry, CATALOG_URL, false)),
      ...(previewCatalogUrl ? previewPackages.map((entry) => decorate(entry, previewCatalogUrl, true)) : []),
    ]
      .filter((entry) => !NON_DOWNLOADABLE_CORE_PACKAGE_IDS.has(entry.manifest.id))
      .sort(
        (left, right) =>
          CATALOG_SORT_COLLATOR.compare(left.manifest.name, right.manifest.name) ||
          CATALOG_SORT_COLLATOR.compare(left.manifest.id, right.manifest.id),
      );
    const listedIds = new Set(packages.map((entry) => entry.manifest.id));
    // Guide requests commonly follow the Organizer's catalog read. Reuse that
    // selection instead of making another network round trip for every topic.
    if (fetchCatalog === safeFetch && previewCatalogUrl === PREVIEW_CATALOG_URL) {
      documentationCatalog = { at: Date.now(), packages };
    }
    // Kits only name packages this catalog lists, so Install all never asks for an unknown id.
    const kits = publishedStore.kits
      .map((kit) => ({ ...kit, packages: kit.packages.filter((id) => listedIds.has(id)) }))
      .filter((kit) => kit.packages.length > 0);
    return {
      ...catalog,
      provenance: { kind: isOfficialCatalogUrl(CATALOG_URL) ? "official" : "custom", url: CATALOG_URL },
      packages,
      ...(kits.length ? { kits } : {}),
    };
  },

  async pruneNonDownloadableCorePackages() {
    return inRegistryTurn(async () => {
      const registry = await readRegistry();
      const removed = registry.packages.filter((item) => NON_DOWNLOADABLE_CORE_PACKAGE_IDS.has(item.id));
      if (removed.length === 0) return [];
      await writeRegistry(registry.packages.filter((item) => !NON_DOWNLOADABLE_CORE_PACKAGE_IDS.has(item.id)));
      await Promise.all(removed.map((item) => removeFolder(capabilityPackagesPath("versions", item.id))));
      return removed.map((item) => item.id);
    });
  },

  async installed(): Promise<InstalledCapabilityPackage[]> {
    return Promise.all(
      (await readRegistry()).packages.map(async (item) => ({
        ...(await hydratePreviousManifest(item)),
        // This start is also the restart an update waited for. Saved only once it runs, so a host failure retries it.
        ...(this.startingIds.has(item.id) ? { starting: true as const, status: "active" as const } : {}),
        ...((await isCodeFromElsewhere(item.manifest)) ? { notDownloadedHere: true as const } : {}),
      })),
    );
  },

  async diagnostics() {
    return (await readRegistry()).packages.map((installed) => ({
      id: installed.id,
      version: installed.version,
      status: installed.status,
      readiness: installed.readiness,
      ready: isInstalledCapabilityReady(installed),
      hasServer: Boolean(installed.manifest.entrypoints.server),
      hasClient: Boolean(installed.manifest.entrypoints.client),
      capabilityApi: installed.manifest.schemaVersion === 2 ? installed.manifest.capabilityApi : null,
      builtAgainst: installed.manifest.schemaVersion === 2 ? installed.manifest.builtAgainst : null,
      issue: installed.status === "error" || installed.readiness === "error" ? "runtime_error" : null,
    }));
  },

  runtimeBlockReason,

  /** Server packages this start has not reached yet. Their agents are listed already, from their verified files. */
  startingIds: new Set<string>(),

  async agentDefinitions() {
    const registry = await readRegistry();
    const definitions = [];
    const ids = new Set<string>();
    for (const installed of registry.packages) {
      // One package whose files went missing or changed on disk (an install cut off when a phone died, #9195) must
      // not stop the Engine from starting: its agents are left out, and the package says it needs a check, so
      // Agents shows it with Update or reinstall. The mark goes once its files read again (or a reinstall). Only
      // the installed version of a package with no server entrypoint is marked: one with a runtime has its
      // readiness set by that runtime's start, and a previous version's files say nothing about the new one.
      const marksOwnReadiness = !installed.manifest.entrypoints.server;
      let servable: InstalledCapabilityPackage | null = null;
      let parsed: Awaited<ReturnType<typeof readInstalledAgentDefinitions>>;
      try {
        // A restart-required update still has its previous package runtime active. Keep
        // its agent definitions visible until restart, just like the active client module.
        servable = await resolveServableInstalledPackage(installed);
        // A package still starting is listed with the version about to run.
        if (this.startingIds.has(installed.id) && !(await isCodeFromElsewhere(installed.manifest)))
          servable = installed;
        if (!servable) continue;
        parsed = await readInstalledAgentDefinitions(servable);
      } catch (error) {
        logger.warn(error, "[capability] Skipping the agents of package %s %s", installed.id, servable?.version);
        // The helper writes only when the mark changes; this check spares it a registry read on every refresh.
        if (
          marksOwnReadiness &&
          servable?.version === installed.version &&
          installed.readinessError !== PACKAGE_FILES_UNREADABLE
        )
          await markPackageFilesUnreadable(installed.id, installed.version, true);
        continue;
      }
      if (
        marksOwnReadiness &&
        servable.version === installed.version &&
        installed.readinessError === PACKAGE_FILES_UNREADABLE
      )
        await markPackageFilesUnreadable(installed.id, installed.version, false);
      for (const definition of parsed) {
        if (ids.has(definition.id)) throw new Error(`Agent ${definition.id} is provided by more than one package`);
        ids.add(definition.id);
        definitions.push({ ...definition, packageId: installed.id });
      }
    }
    return definitions;
  },

  async packageAgentIds(packageId: string) {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    return installed ? readInstalledAgentIds(installed) : [packageId];
  },

  async runtimePackages() {
    const registry = await readRegistry();
    return registry.packages
      .filter(
        (installed) =>
          installed.manifest.entrypoints.server &&
          (installed.status !== "error" || isLegacyValidatorActivationFailure(installed)),
      )
      .map((installed) => ({
        installed,
        serverEntrypoint: packagePathInside(
          VERSIONS,
          installed.id,
          installed.version,
          normalizeArchivePath(installed.manifest.entrypoints.server!),
        ),
      }));
  },

  async verifiedRuntimeFiles(installed: InstalledCapabilityPackage) {
    if (await isCodeFromElsewhere(installed.manifest)) {
      const { name } = installed.manifest;
      throw new NotAvailableOnDeviceError(
        name,
        `${name} was not downloaded on this device. Download it again to use it.`,
      );
    }
    const verified = await verifyInstalledPackageFiles(installed);
    const entrypoint = installed.manifest.entrypoints.server;
    if (!entrypoint) throw new Error(`Capability package ${installed.id} has no server entrypoint`);
    const runtimeEntrypoint = verified.get(normalizeArchivePath(entrypoint));
    if (!runtimeEntrypoint) throw new Error(`Capability package ${installed.id} has no verified server entrypoint`);
    return {
      entrypoint: normalizeArchivePath(entrypoint),
      files: new Map([...verified].map(([path, file]) => [path, file.data])),
    };
  },

  async clientEntrypoint(packageId: string) {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed) return null;
    const servable = await resolveServableInstalledPackage(installed);
    if (!servable) return null;
    const entrypoint = servable.manifest.entrypoints.client;
    if (!entrypoint) return null;
    // The manifest-recorded hash doubles as a strong HTTP validator (ETag): it
    // is the same value the read below re-verifies the bytes against.
    const declaration = servable.manifest.files.find(
      (item) => normalizeArchivePath(item.path) === normalizeArchivePath(entrypoint),
    );
    if (!declaration) return null;
    // The client path verifies by reading on EVERY request — return the
    // verified bytes so the route serves exactly what was hashed instead of
    // re-reading the file a second time.
    const verified = await readVerifiedInstalledPackageFile(servable, entrypoint);
    return {
      installed: servable,
      sha256: declaration.sha256,
      file: verified.file,
      data: verified.data,
    };
  },

  /** Resolve a servable package asset: a path declared either as a Home
   *  browser-tab icon or in the general `contributions.assets.paths` allowlist.
   *  The union is the ONLY thing this generalization changes — containment,
   *  files[] membership, the passive content-type allowlist, and the hash +
   *  TOCTOU re-verification below it are identical for both sources. */
  async packageAsset(packageId: string, assetPath: string, packId?: string) {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed) return null;
    const servable = await resolveServableInstalledPackage(installed);
    if (!servable) return null;
    // Every normalization below treats an unsafe path — requested OR declared —
    // as simply "not servable" (404). Declared paths are manifest-controlled,
    // and a single throwing declaration must not 500 the whole asset surface.
    const normalizedPath = tryNormalizeArchivePath(assetPath);
    if (!normalizedPath) return null;
    if (packId !== undefined) {
      const contentType = PACKAGE_ASSET_CONTENT_TYPES.get(extname(normalizedPath).toLowerCase());
      if (!contentType) return null;
      const asset = await readContentPackAsset(servable, packId, normalizedPath);
      return asset ? { installed: servable, contentType, ...asset } : null;
    }
    // The in-package manifest is metadata about the artifact, never an asset —
    // it cannot be hash-pinned by itself, so refuse it outright.
    if (normalizedPath === "manifest.json") return null;
    const iconPaths = servable.manifest.contributions?.homeBrowserTab?.iconPaths ?? [];
    const declaredAssetPaths = servable.manifest.contributions?.assets?.paths ?? [];
    const widgetIconPaths = (servable.manifest.contributions?.homeWidgets ?? []).flatMap((widget) =>
      widget.iconPath ? [widget.iconPath] : [],
    );
    const allowed = [...iconPaths, ...widgetIconPaths, ...declaredAssetPaths].some(
      (path) => tryNormalizeArchivePath(path) === normalizedPath,
    );
    if (!allowed) return null;
    const declaration = servable.manifest.files.find((item) => tryNormalizeArchivePath(item.path) === normalizedPath);
    if (!declaration) return null;
    const contentType = PACKAGE_ASSET_CONTENT_TYPES.get(extname(normalizedPath).toLowerCase());
    if (!contentType) return null;
    // Every serve reads, hashes, and returns the verified bytes through the same realpath + lstat
    // chain the client entrypoint uses — a stat-only fast path would let a write between
    // verification and the route's own read send bytes that were never hashed (#5092). 304
    // revalidation means bodies are rarely sent, so per-request hashing costs little.
    // NOTE: an on-disk integrity failure below still THROWS (lifecycle regression pins it) —
    // tampering must be loud, not a quiet 404. Only manifest-shape problems above degrade to "not
    // servable".
    const verified = await readVerifiedInstalledPackageFile(servable, normalizedPath);
    return {
      installed: servable,
      contentType,
      sha256: declaration.sha256,
      file: verified.file,
      /** The exact bytes that were hash-verified; always present. */
      data: verified.data,
    };
  },

  /** The verified bytes of a package's declared GM verb table (#5798), or null when this package has
   *  no verbs the Engine may act on. The whole gate chain lives here because
   *  `readVerifiedInstalledPackageFile` is module-private and this is the one narrow export the verb
   *  runtime gets — it never receives an `InstalledCapabilityPackage`, so nothing else about a
   *  package leaks through the seam.
   *
   *  Readiness rather than servability: `packageAsset` falls back to the PREVIOUS version's manifest
   *  for a `restart-required` package, which would keep serving an old vocabulary the running Engine
   *  no longer matches. `isInstalledCapabilityReady` is the same gate the agent definitions use, so
   *  after an update that needs a restart the verbs stop resolving until one — a log line, and the
   *  turn is otherwise untouched.
   *
   *  The failure tiers ARE the contract, and the turn survives all of them:
   *    - not installed / not ready / no table declared → null, quietly. The overwhelmingly common
   *      case is a package that simply has no verbs.
   *    - a table declared without `chat-write`, declared but unlisted in `files[]`, or larger than
   *      the ceiling → null + `logger.warn`. Each is a packaging mistake whose only symptom would
   *      otherwise be verbs that silently never appear.
   *    - hash/TOCTOU failure → null + `logger.error` naming tampering. Loud on purpose: the bytes on
   *      disk are not the bytes that were installed.
   *
   *  The `chat-write` gate sits ahead of the read rather than in the caller so an unpermitted
   *  package's bytes are never loaded at all — and it is checked AFTER the declaration test so a
   *  package with no table stays silent while a package that ships one and forgot the permission is
   *  told. */
  async gmVerbTableSource(packageId: string): Promise<Buffer | null> {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed) return null;
    if (!isInstalledCapabilityReady(installed)) {
      logger.info(
        "[capability/gm-verbs] Package %s is not ready (status=%s); its verbs stay unavailable until restart",
        packageId,
        installed.status,
      );
      return null;
    }
    const declaredAssetPaths = installed.manifest.contributions?.assets?.paths ?? [];
    if (!declaredAssetPaths.some((path) => tryNormalizeArchivePath(path) === GM_VERB_TABLE_ASSET_PATH)) return null;
    if (!installed.manifest.permissions.includes("chat-write")) {
      logger.warn(
        "[capability/gm-verbs] Package %s declares %s without the chat-write permission; its verbs are refused",
        packageId,
        GM_VERB_TABLE_ASSET_PATH,
      );
      return null;
    }
    const declaration = installed.manifest.files.find(
      (item) => tryNormalizeArchivePath(item.path) === GM_VERB_TABLE_ASSET_PATH,
    );
    if (!declaration) {
      // Declared as an asset but never hash-pinned. The manifest schema only checks the other
      // direction, so this is silent everywhere else in the pipeline.
      logger.warn(
        "[capability/gm-verbs] Package %s declares %s as an asset but does not list it in files[]",
        packageId,
        GM_VERB_TABLE_ASSET_PATH,
      );
      return null;
    }
    // Checked against the DECLARED size, before the read: `files[].bytes` permits up to 100 MB and
    // nothing else caps an asset ahead of loading it into memory.
    if (declaration.bytes > GM_VERB_TABLE_MAX_BYTES) {
      logger.warn(
        "[capability/gm-verbs] Package %s declares a %d-byte verb table over the %d-byte ceiling; refused unread",
        packageId,
        declaration.bytes,
        GM_VERB_TABLE_MAX_BYTES,
      );
      return null;
    }
    try {
      return (await readVerifiedInstalledPackageFile(installed, GM_VERB_TABLE_ASSET_PATH)).data;
    } catch (error) {
      logger.error(
        error,
        "[capability/gm-verbs] Verb table for %s failed integrity verification — the file on disk is not the file that was installed",
        packageId,
      );
      return null;
    }
  },

  /** An Experience's people file (1.346) alone, verified as its other map pack files are, for a turn to
   *  read without the whole pack; null when it ships none or is not installed and ready. */
  async mapPackPeople(packageId: string): Promise<{ version: string; data: Buffer; sha256: string } | null> {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed || !isInstalledCapabilityReady(installed)) return null;
    const path = installed.manifest.contributions?.gameSurface?.mapPack?.people;
    if (!path) return null;
    const declaration = installed.manifest.files.find(
      (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(path),
    );
    if (!declaration || declaration.bytes > WORLD_SHARE_FILE_MAX_BYTES) return null;
    const data = (await readVerifiedInstalledPackageFile(installed, path)).data;
    return { version: installed.version, data, sha256: declaration.sha256 };
  },

  /** Every ready Experience's ruleset overlays (1.355), verified as its other map pack files are, for the
   *  ruleset registry. One that cannot be read is left out with a line saying why. Never throws. */
  async experienceRulesetOverlays(): Promise<
    Array<{ packageId: string; ruleset: string; path: string; data: Buffer; sha256: string }>
  > {
    const out: Array<{ packageId: string; ruleset: string; path: string; data: Buffer; sha256: string }> = [];
    let packages: Awaited<ReturnType<typeof readRegistry>>["packages"];
    try {
      packages = (await readRegistry()).packages;
    } catch (error) {
      logger.warn(error, "[capability/rulesets] The installed packages could not be read; their overlays are left out");
      return out;
    }
    for (const installed of packages) {
      const overlays = installed.manifest.contributions?.gameSurface?.mapPack?.rulesets;
      if (!overlays?.length || !isInstalledCapabilityReady(installed)) continue;
      for (const each of overlays) {
        const declaration = installed.manifest.files.find(
          (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(each.overlay),
        );
        if (!declaration || declaration.bytes > WORLD_SHARE_FILE_MAX_BYTES) {
          logger.warn(
            "[capability/rulesets] %s's overlay %s is not a declared file within the size limit; it is left out",
            installed.id,
            each.overlay,
          );
          continue;
        }
        try {
          const data = (await readVerifiedInstalledPackageFile(installed, each.overlay)).data;
          out.push({
            packageId: installed.id,
            ruleset: each.ruleset,
            path: each.overlay,
            data,
            sha256: declaration.sha256,
          });
        } catch (error) {
          logger.warn(error, "[capability/rulesets] %s's overlay %s could not be read", installed.id, each.overlay);
        }
      }
    }
    return out;
  },

  /** An installed, ready Experience's map pack music as its manifest declares it (1.345), or null. Read
   *  off the manifest only: what a turn needs to pick a track, without reading the pack's files. */
  async mapPackMusic(packageId: string): Promise<ExperienceMusic | null> {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed || !isInstalledCapabilityReady(installed)) return null;
    return installed.manifest.contributions?.gameSurface?.mapPack?.music ?? null;
  },

  /** An Experience's GM setup values (1.372), as its manifest declares them; null when it sets none or is
   *  not ready. */
  async experienceSetupDefaults(packageId: string) {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed || !isInstalledCapabilityReady(installed)) return null;
    return installed.manifest.contributions?.gameSurface?.setup?.defaults ?? null;
  },

  /** An Experience's map pack files, verified: its kit, worlds and tile pack, by the
   *  paths its manifest declares, each declared as an asset, hash-pinned in `files[]` and re-verified
   *  against the install-time hash. Null when the package is not installed, not ready, or ships no map
   *  pack; throws (with the reason) when one is declared but cannot be read as installed. */
  async mapPackFiles(packageId: string): Promise<{
    version: string;
    name: string;
    kit: Buffer;
    worlds: Array<{ path: string; data: Buffer }>;
    tiles: Buffer | null;
    /** The tiles file's pinned hash, and the Capability API the package declares (image tiles need 1.80, a story intro 1.339). */
    tilesSha256: string | null;
    capabilityApi: { major: number; minor: number } | null;
    /** Its creature packs (1.344), with their pinned hashes. */
    creatures: Array<{ path: string; data: Buffer; sha256: string }>;
    /** Its music (1.345), as declared: the tracks are served as assets, never read here. */
    music: ExperienceMusic | null;
    /** Its people file (1.346), with its pinned hash. */
    people: { path: string; data: Buffer; sha256: string } | null;
    /** The package's declared asset paths, for the files its people name. */
    assets: string[];
    /** Its ruleset overlays (1.355), with their pinned hashes. */
    rulesets: Array<{ ruleset: string; path: string; data: Buffer; sha256: string }>;
    /** Its image packs for maps made by hand (1.357), with their pinned hashes. */
    dungeons: Array<{ path: string; data: Buffer; sha256: string }>;
  } | null> {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed || !isInstalledCapabilityReady(installed)) return null;
    const mapPack = installed.manifest.contributions?.gameSurface?.mapPack;
    if (!mapPack) return null;
    const read = async (path: string, maxBytes = WORLD_SHARE_FILE_MAX_BYTES) => {
      const declaration = installed.manifest.files.find(
        (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(path),
      );
      if (!declaration) throw new Error(`${path} is not listed in the package's files`);
      // Refused on its DECLARED size, before the read, as a share file is.
      if (declaration.bytes > maxBytes) throw new Error(`${path} is larger than a share file can be`);
      return (await readVerifiedInstalledPackageFile(installed, path)).data;
    };
    return {
      version: installed.version,
      name: installed.manifest.name,
      kit: await read(mapPack.kit),
      worlds: await Promise.all((mapPack.worlds ?? []).map(async (path) => ({ path, data: await read(path) }))),
      tiles: mapPack.tiles ? await read(mapPack.tiles) : null,
      tilesSha256: mapPack.tiles
        ? (installed.manifest.files.find(
            (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(mapPack.tiles!),
          )?.sha256 ?? null)
        : null,
      capabilityApi: installed.manifest.schemaVersion === 2 ? installed.manifest.capabilityApi : null,
      music: mapPack.music ?? null,
      assets: installed.manifest.contributions?.assets?.paths ?? [],
      people: mapPack.people
        ? {
            path: mapPack.people,
            data: await read(mapPack.people),
            sha256:
              installed.manifest.files.find(
                (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(mapPack.people!),
              )?.sha256 ?? "",
          }
        : null,
      rulesets: await Promise.all(
        (mapPack.rulesets ?? []).map(async (each) => ({
          ruleset: each.ruleset,
          path: each.overlay,
          data: await read(each.overlay),
          sha256:
            installed.manifest.files.find(
              (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(each.overlay),
            )?.sha256 ?? "",
        })),
      ),
      dungeons: await Promise.all(
        (mapPack.dungeons ?? []).map(async (path) => ({
          path,
          data: await read(path),
          sha256:
            installed.manifest.files.find(
              (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(path),
            )?.sha256 ?? "",
        })),
      ),
      creatures: await Promise.all(
        (mapPack.creatures ?? []).map(async (path) => ({
          path,
          data: await read(path, CREATURE_PACK_MAX_BYTES),
          sha256:
            installed.manifest.files.find(
              (item) => tryNormalizeArchivePath(item.path) === tryNormalizeArchivePath(path),
            )?.sha256 ?? "",
        })),
      ),
    };
  },

  /** Every ready package's `ruleset.json`, verified, for the ruleset registry. Same discipline as
   *  `gmVerbTableSource`: declared as an asset, hash-pinned in `files[]`, refused on its DECLARED
   *  size before the read, and re-verified against the install-time hash. A ruleset is inert data
   *  that needs no permission, so there is no permission gate here. Never throws. */
  async rulesetSources(): Promise<Array<{ packageId: string; data: Buffer }>> {
    const sources: Array<{ packageId: string; data: Buffer }> = [];
    for (const installed of (await readRegistry()).packages) {
      const declared = installed.manifest.contributions?.assets?.paths ?? [];
      if (!declared.some((path) => tryNormalizeArchivePath(path) === RULESET_ASSET_PATH)) continue;
      if (!installed.manifest.kind.includes("ruleset")) {
        logger.warn(
          "[capability/rulesets] Package %s lists %s without the ruleset kind; its ruleset is refused",
          installed.id,
          RULESET_ASSET_PATH,
        );
        continue;
      }
      if (!isInstalledCapabilityReady(installed)) {
        logger.info(
          "[capability/rulesets] Package %s is not ready (status=%s); its ruleset stays unavailable until restart",
          installed.id,
          installed.status,
        );
        continue;
      }
      const declaration = installed.manifest.files.find(
        (item) => tryNormalizeArchivePath(item.path) === RULESET_ASSET_PATH,
      );
      if (!declaration) {
        logger.warn(
          "[capability/rulesets] Package %s declares %s as an asset but does not list it in files[]",
          installed.id,
          RULESET_ASSET_PATH,
        );
        continue;
      }
      if (declaration.bytes > RULESET_MAX_BYTES) {
        logger.warn(
          "[capability/rulesets] Package %s declares a %d-byte ruleset over the %d-byte ceiling; refused unread",
          installed.id,
          declaration.bytes,
          RULESET_MAX_BYTES,
        );
        continue;
      }
      try {
        sources.push({
          packageId: installed.id,
          data: (await readVerifiedInstalledPackageFile(installed, RULESET_ASSET_PATH)).data,
        });
      } catch (error) {
        logger.error(error, "[capability/rulesets] Ruleset for %s failed integrity verification", installed.id);
      }
    }
    return sources;
  },

  /** One package's `catalogs/<id>.json`, verified, for the catalog route. Same discipline as
   *  `rulesetSources`, and the same reasons: declared as an asset, hash-pinned in `files[]`, refused
   *  on its DECLARED size before the read, and re-verified against the install-time hash.
   *
   *  Three answers, because the route owes the user different words for each: `null` when this
   *  package serves no such catalog file at all (not installed, not ready, not declared), `{ issue }`
   *  when it declares one the Engine will not read, and `{ data }` for the verified bytes. Never
   *  throws. */
  async rulesetCatalogAsset(
    packageId: string,
    catalogId: string,
  ): Promise<{ sha256: string; read: () => Promise<{ data: Buffer } | { issue: string }> } | { issue: string } | null> {
    const assetPath = rulesetCatalogAssetPath(catalogId);
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed) return null;
    if (!isInstalledCapabilityReady(installed)) {
      logger.info(
        "[capability/rulesets] Package %s is not ready (status=%s); its catalogs stay unavailable until restart",
        packageId,
        installed.status,
      );
      return null;
    }
    const declared = installed.manifest.contributions?.assets?.paths ?? [];
    if (!declared.some((path) => tryNormalizeArchivePath(path) === assetPath)) return null;
    const declaration = installed.manifest.files.find((item) => tryNormalizeArchivePath(item.path) === assetPath);
    if (!declaration) {
      logger.warn(
        "[capability/rulesets] Package %s declares %s as an asset but does not list it in files[]",
        packageId,
        assetPath,
      );
      return { issue: `${assetPath} is not listed in the package file manifest` };
    }
    if (declaration.bytes > RULESET_CATALOG_MAX_BYTES) {
      logger.warn(
        "[capability/rulesets] Package %s declares a %d-byte catalog over the %d-byte ceiling; refused unread",
        packageId,
        declaration.bytes,
        RULESET_CATALOG_MAX_BYTES,
      );
      return {
        issue: `${assetPath} is ${declaration.bytes} bytes, over the ${RULESET_CATALOG_MAX_BYTES}-byte limit`,
      };
    }
    // The pinned hash comes back before the bytes are read, so a caller that already holds this
    // exact file (a conditional request) never makes the Engine read and validate it again.
    return {
      sha256: declaration.sha256,
      read: async () => {
        try {
          return { data: (await readVerifiedInstalledPackageFile(installed, assetPath)).data };
        } catch (error) {
          logger.error(
            error,
            "[capability/rulesets] Catalog %s for %s failed integrity verification",
            assetPath,
            packageId,
          );
          return { issue: `${assetPath} is not the file that was installed` };
        }
      },
    };
  },

  /** An installed ruleset package's translation into one language: its language pack (1.811), as
   *  `rulesetCatalogAsset` reads a catalog. Null when none is kept in that language. */
  async rulesetLocaleAsset(
    packageId: string,
    locale: string,
  ): Promise<{ sha256: string; read: () => Promise<{ data: Buffer } | { issue: string }> } | { issue: string } | null> {
    const installed = (await readRegistry()).packages.find((item) => item.id === packageId);
    if (!installed || !isInstalledCapabilityReady(installed) || installed.id !== installed.manifest.id) return null;
    const pack = await readRulesetLocalePack(installed, locale);
    if (!pack || "issue" in pack) return pack;
    return { sha256: pack.sha256, read: async () => ({ data: pack.data }) };
  },

  /** The language the Engine was last set to (English until a page says otherwise). */
  async rulesetLanguage(): Promise<string> {
    return readRulesetLanguage();
  },

  /** The language the Engine is set to, for the rulesets' packs (1.811): recorded, then each installed
   *  catalog ruleset brought to it (its pack fetched, the old language's removed). Offline, or with a pack
   *  that does not check out, a ruleset reads in English and the next change or install tries again. */
  async setRulesetLanguage(
    language: string,
    loadCatalog: () => Promise<CapabilityCatalog> = () => this.catalog(),
    download: (url: string, maximum: number) => Promise<Buffer> = fetchBytes,
  ): Promise<Record<string, RulesetLocalePackOutcome>> {
    if (!isRulesetLocaleCode(language)) throw new Error(`"${language}" is not a language code`);
    const run = rulesetLanguageQueue.then(async () => {
      await writeRulesetLanguage(language);
      const rulesets = (await readRegistry()).packages.filter(
        (item) =>
          item.manifest.kind.includes("ruleset") && isInstalledCapabilityReady(item) && item.id === item.manifest.id,
      );
      const outcomes: Record<string, RulesetLocalePackOutcome> = {};
      if (!rulesets.length) return outcomes;
      // The catalog only when a pack may be wanted: English needs none, and removes them all.
      let catalog: CapabilityCatalog | undefined;
      if (rulesetTranslationLanguages(language).length) {
        try {
          catalog = await loadCatalog();
        } catch (error) {
          logger.warn(error, "[capability/rulesets] The catalog could not be read for the rulesets' language packs");
        }
      }
      for (const installed of rulesets) {
        const entry = catalog?.packages.find((candidate) => candidate.manifest.id === installed.id) ?? null;
        outcomes[installed.id] = await syncRulesetLocalePack(installed, language, entry, download);
      }
      return outcomes;
    });
    rulesetLanguageQueue = run.catch(() => undefined);
    return run;
  },

  /** Sets a package's status for every later read. installed.json gets it from the next saveRuntimeStates. */
  markRuntimeStatus(packageId: string, status: InstalledCapabilityPackage["status"], error: string | null = null) {
    unsavedRuntimeStates.set(packageId, { ...unsavedRuntimeStates.get(packageId), status, error });
  },

  /** Sets a package's readiness for every later read. installed.json gets it from the next saveRuntimeStates. */
  markRuntimeReadiness(
    packageId: string,
    readiness: InstalledCapabilityPackage["readiness"],
    readinessError: string | null = null,
  ) {
    unsavedRuntimeStates.set(packageId, { ...unsavedRuntimeStates.get(packageId), readiness, readinessError });
  },

  /**
   * Writes the marked statuses and readiness to installed.json in one write, or in none when the file already holds
   * them. When the write fails, those marked before this call are dropped, so later reads answer what the file says.
   */
  async saveRuntimeStates() {
    let done = [...unsavedRuntimeStates];
    if (done.length === 0) return;
    await inRegistryTurn(async () => {
      const saving = [...unsavedRuntimeStates];
      // The save before this one wrote them too.
      if (saving.length === 0) return;
      try {
        await writeRegistry((await readRegistry()).packages);
        done = saving;
      } finally {
        // One marked again during the write waits for the next save. So does, when the write failed, one marked while
        // this save waited for its turn: the package it is about has asked for a save of its own.
        for (const [id, state] of done) {
          if (unsavedRuntimeStates.get(id) === state) unsavedRuntimeStates.delete(id);
        }
      }
    });
  },

  async rollbackRuntime(packageId: string) {
    const restored = await inRegistryTurn(async () => {
      const registry = await readRegistry();
      const index = registry.packages.findIndex((installed) => installed.id === packageId);
      const current = index >= 0 ? registry.packages[index] : undefined;
      if (!current?.previousVersion) return null;
      const previousManifestFile = packagePathInside(VERSIONS, current.id, current.previousVersion, "manifest.json");
      if (!pathExists(previousManifestFile)) return null;
      const manifest = capabilityPackageManifestSchema.parse(JSON.parse(await readTextFile(previousManifestFile)));
      const previous: InstalledCapabilityPackage = {
        ...current,
        version: current.previousVersion,
        manifest,
        optionalContentPacks: current.previousOptionalContentPacks,
        previousOptionalContentPacks: undefined,
        status: "active",
        error: null,
        readiness: "pending",
        readinessError: null,
        previousVersion: undefined,
        previousManifest: undefined,
      };
      if (runtimeBlockReason(previous)) return null;
      registry.packages[index] = previous;
      await writeRegistry(registry.packages);
      return previous;
    });
    if (!restored) return null;
    const server = restored.manifest.entrypoints.server;
    return server
      ? {
          installed: restored,
          serverEntrypoint: packagePathInside(VERSIONS, restored.id, restored.version, normalizeArchivePath(server)),
        }
      : null;
  },

  async migrateLegacyAvailability(legacyInstall: boolean) {
    const existingMigrationKind = await readAvailabilityMigrationKind();
    if (existingMigrationKind) {
      return {
        migrated: false,
        legacy: existingMigrationKind === "legacy",
        complete: true,
      };
    }
    if (!legacyInstall) {
      await writeAvailabilityMigration("fresh");
      return { migrated: false, legacy: false, complete: true };
    }

    // Published lanes only (preview overlay explicitly not fetched): this loop
    // installs and activates EVERY entry it is handed, unattended, at startup.
    // Merging staging-only packages in here would silently install every
    // unfinished package on a tester's machine the first time they upgrade.
    const catalog = await this.catalog(safeFetch, null);
    const installedById = new Map((await this.installed()).map((item) => [item.id, item]));
    for (const entry of catalog.packages) {
      if (installedById.get(entry.manifest.id)?.version === entry.manifest.version) continue;
      // Experiences are the player's choice per game, and a zip one is never accepted.
      if (isCatalogExperience(entry)) continue;
      // A ruleset still published as a zip is refused, and must not stop the rest from installing.
      if (entry.manifest.kind.includes("ruleset") && !isRulesetFileArtifact(entry)) continue;
      // Nor may one this Engine cannot install. The migration still completes, so a later startup never
      // reinstalls what the player removed; the player installs a skipped one after updating the Engine.
      await installCatalogPackageDuringStartup(entry);
    }
    // Existing-install completion also depends on per-chat selections becoming
    // durable. The startup orchestrator writes the marker only after that work.
    return { migrated: true, legacy: true, complete: false };
  },

  async completeLegacyAvailabilityMigration() {
    await writeAvailabilityMigration("legacy");
  },

  /** Keep the formerly built-in social timelines available only to upgraded profiles. */
  async migrateExtractedNoodleAvailability(existingProfile: boolean) {
    const completedKind = await readNoodleExtractionMigrationKind();
    if (completedKind) return { migrated: false, legacy: completedKind === "legacy" };
    if (!existingProfile) {
      await writeNoodleExtractionMigration("fresh");
      return { migrated: false, legacy: false };
    }

    const alreadyInstalled = (await this.installed()).some((item) => item.id === "noodle");
    if (!alreadyInstalled) {
      // Published lanes only, for the same reason as migrateLegacyAvailability:
      // this path auto-installs what it finds without asking.
      const catalog = await this.catalog(safeFetch, null);
      const entry = catalog.packages.find((candidate) => candidate.manifest.id === "noodle");
      if (!entry) {
        // Engine and Agents are published independently. Do not turn the short
        // catalog propagation window into a startup warning or mark migration
        // complete: a later startup must still install Noodle once it appears.
        return { migrated: false, legacy: true, pending: true as const };
      }
      // One this Engine cannot install is not here yet either: an updated Engine installs it then.
      if (!(await installCatalogPackageDuringStartup(entry))) {
        return { migrated: false, legacy: true, pending: true as const };
      }
    }
    // This marker also records the user's right to uninstall without the next
    // startup treating that choice as an incomplete upgrade.
    await writeNoodleExtractionMigration("legacy");
    return { migrated: !alreadyInstalled, legacy: true };
  },

  async isHierarchicalMapsSelectionCorrectionComplete() {
    return readHierarchicalMapsSelectionCorrectionComplete();
  },

  async completeHierarchicalMapsSelectionCorrection() {
    await writeHierarchicalMapsSelectionCorrection();
  },

  async pendingUpdates(): Promise<CapabilityPackageUpdate[]> {
    const installedPackages = await this.installed();
    if (installedPackages.length === 0) return [];
    const catalog = await this.catalog();
    const decisions = await readUpdateDecisions();
    const declinedVersions = Object.fromEntries(
      Object.entries(decisions.declined).map(([id, decision]) => [id, decision.version]),
    );
    const updates = findPendingCapabilityPackageUpdates(installedPackages, catalog, declinedVersions);
    if (updates.length === 0) return updates;
    // Decoration only: a notes document that is absent or unreadable must leave
    // this list exactly as an Engine without the feature would return it.
    return attachCapabilityReleaseNotes(updates, await readReleaseNotes());
  },

  /** Published notes for one package, newest first, or [] when none exist.
   *
   *  Sorted here rather than trusted: the official build emits newest-first, but a
   *  custom catalog is under no such obligation and the history sheet renders this
   *  order as-is. */
  async releaseNotes(
    packageId: string,
    fetchNotes: typeof safeFetch = safeFetch,
  ): Promise<CapabilityPackageVersionNote[]> {
    const notes = await readReleaseNotes(fetchNotes);
    return [...(notes?.packages[packageId]?.versions ?? [])].sort((left, right) =>
      compareCapabilityPackageVersions(right.version, left.version),
    );
  },

  async documentation(packageId: string, guideId = "overview", knownEntry?: StampedCapabilityCatalogPackage) {
    const readOffline = async () => {
      const cached = await readPackageDocumentation({ catalogUrl: CATALOG_URL, packageId }, guideId);
      if (cached.status !== "unavailable" || !PREVIEW_CATALOG_URL) return cached;
      return readPackageDocumentation({ catalogUrl: PREVIEW_CATALOG_URL, packageId }, guideId);
    };
    let entry =
      knownEntry ??
      (documentationCatalog && Date.now() - documentationCatalog.at < 5 * 60_000
        ? documentationCatalog.packages.find((candidate) => candidate.manifest.id === packageId)
        : undefined);
    if (!entry) {
      // Refresh metadata in parallel, but let a validated disk read survive a
      // restart without spending Mari's entire deadline on a stalled catalog.
      const catalogPromise = this.catalog(safeFetch, PREVIEW_CATALOG_URL, false).catch(() => null);
      const cached = await readOffline();
      if (cached.status !== "unavailable") return cached;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const catalog = await Promise.race([
          catalogPromise,
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), 2_000);
          }),
        ]);
        entry = catalog?.packages.find((candidate) => candidate.manifest.id === packageId);
      } catch {
        /* An offline catalog must not hide a previously validated guide. */
      } finally {
        clearTimeout(timer);
      }
    }
    if (entry)
      return readPackageDocumentation(
        {
          catalogUrl: entry.preview && PREVIEW_CATALOG_URL ? PREVIEW_CATALOG_URL : CATALOG_URL,
          packageId,
          version: entry.manifest.version,
          documentationUrl: entry.documentationUrl,
        },
        guideId,
      );
    return readOffline();
  },

  async declineUpdate(packageId: string, version: string) {
    return (await this.declineUpdates([{ id: packageId, version }])).length > 0;
  },

  /** "Not now" on the updates dialog: every listed update in one catalog read and one decisions write, so a
   *  reload right after it cannot bring back updates a one-by-one loop had not reached yet. Returns the ids
   *  declined; an update that is no longer offered is skipped. */
  async declineUpdates(updates: Array<{ id: string; version: string }>) {
    const candidates = findCompatibleCapabilityPackageUpdates(await this.installed(), await this.catalog());
    const declined = updates.filter(({ id, version }) =>
      candidates.some(({ installed, entry }) => installed.id === id && entry.manifest.version === version),
    );
    if (declined.length === 0) return [];
    const decisions = await readUpdateDecisions();
    const declinedAt = new Date().toISOString();
    for (const { id, version } of declined) decisions.declined[id] = { version, declinedAt };
    await writeUpdateDecisions(decisions);
    return declined.map(({ id }) => id);
  },

  async setContentPack(packageId: string, packId: string, version: string, hash: string, selected: boolean) {
    return changePackage(packageId, async () => {
      const current = (await readRegistry()).packages.find((item) => item.id === packageId);
      const pack = current?.manifest.contributions?.contentPacks?.find((item) => item.id === packId);
      if (
        !current ||
        current.manifest.id !== packageId ||
        current.version !== version ||
        !pack ||
        pack.required ||
        pack.sha256 !== hash ||
        !isInstalledCapabilityReady(current) ||
        (await isCodeFromElsewhere(current.manifest))
      ) {
        throw new CapabilityPackageVersionMismatchError(
          "This optional pack is unavailable. Refresh the Agent organizer and try again.",
        );
      }
      if (selected) await prepareContentPacks(contentPackRoot(), packageId, [pack]);
      const updated = await inRegistryTurn(async () => {
        const registry = await readRegistry();
        const item = registry.packages.find((item) => item.id === packageId);
        if (
          !item ||
          item.version !== version ||
          item.installedAt !== current.installedAt ||
          !isInstalledCapabilityReady(item)
        ) {
          throw new CapabilityPackageVersionMismatchError(
            "The installed Agent changed. Refresh the Agent organizer and try again.",
          );
        }
        const ids = new Set(item.optionalContentPacks);
        if (selected) ids.add(packId);
        else {
          ids.delete(packId);
          item.previousOptionalContentPacks = item.previousOptionalContentPacks?.filter((id) => id !== packId);
        }
        item.optionalContentPacks = [...ids];
        await writeRegistry(registry.packages);
        return item;
      });
      if (!selected) {
        // Leave any interrupted downloads of other packs available for a retry.
        const others = updated.manifest.contributions?.contentPacks?.filter((entry) => entry.id !== packId);
        await pruneContentPacks(packageId, updated, others);
      }
      return updated;
    });
  },

  async install(
    packageId: string,
    expectedVersion: string,
    expectedArtifactSha256: string,
    language?: string,
    reviewed?: ContentPack[],
  ) {
    // Marks a start has not written yet belong to the records being replaced here, not to the new ones.
    await this.saveRuntimeStates();
    // The page's language, so a ruleset's pack comes in it (1.811).
    if (language && isRulesetLocaleCode(language) && language !== (await readRulesetLanguage())) {
      await writeRulesetLanguage(language);
    }
    const catalog = await this.catalog();
    const entry = catalog.packages.find((candidate) => candidate.manifest.id === packageId);
    if (!entry) throw new Error("Package is not present in the configured catalog");
    if (entry.manifest.version !== expectedVersion || entry.artifact.sha256 !== expectedArtifactSha256) {
      throw new CapabilityPackageVersionMismatchError(
        `This Agent package changed after it was reviewed. Review the current ${entry.manifest.id} package and try again.`,
      );
    }
    const installed = await changePackage(packageId, () => installCatalogPackage(entry, false, fetchBytes, reviewed));
    // A package without a server runs as soon as it is installed. One with a server is pruned once it has started.
    if (installed.status === "active" && installed.readiness === "ready") await this.pruneVersions(installed.id);
    return installed;
  },

  /**
   * Deletes the kept versions of a package other than the current one and the one before it, which rollback restores.
   * Runs after an activation or an update succeeds and at startup. A package whose update waits for a restart, or whose
   * runtime has not started yet, keeps everything. Only `versions/<id>` folders of registered packages are touched,
   * never the registry, install folders or package data. Never throws: a version it cannot delete goes next time.
   */
  async pruneVersions(packageId?: string) {
    const removed: string[] = [];
    try {
      await inRegistryTurn(async () => {
        for (const installed of (await readRegistry()).packages) {
          if (packageId !== undefined && installed.id !== packageId) continue;
          // The manifest id is validated as a folder name; a registry id that differs from it is not trusted as a path.
          if (installed.id !== installed.manifest.id) continue;
          if (installed.status === "restart-required" || installed.readiness === "pending") continue;
          const keep = new Set([installed.version, installed.previousVersion]);
          const entries = await listFolderEntries(capabilityPackagesPath("versions", installed.id)).catch(() => []);
          for (const entry of entries) {
            if (!entry.isDirectory || keep.has(entry.name)) continue;
            try {
              await removeFolder(capabilityPackagesPath("versions", installed.id, entry.name));
              removed.push(`${installed.id}@${entry.name}`);
            } catch (error) {
              logger.warn(error, "Could not remove capability package %s version %s", installed.id, entry.name);
            }
          }
        }
      });
    } catch (error) {
      logger.warn(error, "Could not check for old capability package versions");
    }
    if (removed.length > 0) logger.info("Removed old capability package versions: %s", removed.join(", "));
  },

  /** Imports an Experience file (1.373) the user reviewed, read as it streams in. */
  async installExperienceFile(
    source: AsyncIterable<Uint8Array>,
    options?: Parameters<typeof installExperienceFile>[1],
  ) {
    return installExperienceFile(source, options);
  },

  async uninstall(packageId: string): Promise<(InstalledCapabilityPackage & { agentIds: string[] }) | false> {
    const result = await changePackage(packageId, async () => {
      await this.saveRuntimeStates();
      const existing = (await readRegistry()).packages.find((item) => item.id === packageId);
      if (!existing) return false;
      const agentIds = await readInstalledAgentIds(existing);
      if (existing.manifest.kind.includes("conversation-calls")) {
        await sidecarSpeechService.deleteAllModels();
      }
      let removed = false;
      try {
        await inRegistryTurn(async () => {
          const { packages } = await readRegistry();
          const current = packages.find((item) => item.id === packageId);
          if (current && (current.version !== existing.version || current.installedAt !== existing.installedAt)) return;
          await writeRegistry(packages.filter((item) => item.id !== packageId));
          removed = true;
          await removeFolder(capabilityPackagesPath("versions", packageId));
        });
      } finally {
        // After the registry write there is no installed record to drive a later cleanup retry.
        if (removed) await pruneContentPacks(packageId);
      }
      if (!removed) return "retry" as const;
      try {
        await clearDeclinedUpdate(packageId);
      } catch (error) {
        logger.warn(error, "Could not clear the deferred update marker for removed capability package %s", packageId);
      }
      return { ...existing, agentIds };
    });
    // Retry outside the queue so a rollback during removal cannot deadlock its own package.
    return result === "retry" ? this.uninstall(packageId) : result;
  },
};
