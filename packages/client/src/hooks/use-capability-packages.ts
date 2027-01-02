import { useEffect, useSyncExternalStore, useRef } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import {
  EXPERIENCE_FILE_CONTENT_TYPE,
  isInstalledCapabilityReady,
  replaceBuiltInAgentDefinitions,
  rulesetTranslationLanguages,
  type CapabilityCatalog,
  type CapabilityPackageManifest,
  type CapabilityPackageUpdate,
  type CapabilityPackageVersionNote,
  type BuiltInAgentManifest,
  type InstalledCapabilityPackage,
  type InstalledRuleset,
  type StampedCapabilityCatalog,
  type RulesetCatalogPayload,
  type PackageDocumentationRead,
} from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { agentKeys, useAgentsOffOnPhone } from "./use-agents";
import { invalidateChatRecords } from "../lib/chat-keys";
import { i18n, translate } from "../localization/i18n";
import {
  beginCapabilityClientImport,
  capabilityClientNeedsRefresh,
  finishCapabilityClientImport,
  getCapabilityClientImport,
} from "../lib/capability-client-version";

export const capabilityPackageKeys = {
  all: ["capability-packages"] as const,
  catalog: () => [...capabilityPackageKeys.all, "catalog"] as const,
  installed: () => [...capabilityPackageKeys.all, "installed"] as const,
  pendingUpdates: () => [...capabilityPackageKeys.all, "pending-updates"] as const,
  agents: () => [...capabilityPackageKeys.all, "agents"] as const,
  rulesets: () => [...capabilityPackageKeys.all, "rulesets"] as const,
  turnGameCommands: () => [...capabilityPackageKeys.all, "turn-game-commands"] as const,
  rulesetCatalog: (rulesetId: string, catalogId: string, version: number | undefined) =>
    [...capabilityPackageKeys.rulesets(), "catalog", rulesetId, catalogId, version ?? "latest"] as const,
  rulesetSource: (rulesetId: string, version: number) =>
    [...capabilityPackageKeys.rulesets(), "source", rulesetId, version] as const,
  rulesetStringsRoot: () => [...capabilityPackageKeys.rulesets(), "strings"] as const,
  rulesetStrings: (rulesetId: string | undefined, version: number | undefined, locale: string) =>
    [...capabilityPackageKeys.rulesetStringsRoot(), rulesetId, version ?? "latest", locale] as const,
  releaseNotes: (id: string) => [...capabilityPackageKeys.all, "release-notes", id] as const,
  documentation: (id: string, guide: string) => [...capabilityPackageKeys.all, "documentation", id, guide] as const,
};

export function usePackageDocumentation(packageId: string | undefined, guide = "overview", enabled = true) {
  return useQuery({
    queryKey: capabilityPackageKeys.documentation(packageId ?? "", guide),
    queryFn: ({ signal }) =>
      api.get<PackageDocumentationRead>(
        `/capability-packages/${encodeURIComponent(packageId!)}/documentation?guide=${encodeURIComponent(guide)}`,
        { signal },
      ),
    enabled: enabled && !!packageId,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Installed Game Mode rulesets. Keyed under `all`, so installing or removing a package refreshes it. */
export function useInstalledRulesets(enabled = true) {
  return useQuery({
    queryKey: capabilityPackageKeys.rulesets(),
    queryFn: () => api.get<InstalledRuleset[]>("/capability-packages/rulesets"),
    enabled,
  });
}

/** One stored ruleset version as its file was written, comments and all (the list carries it parsed). */
export function useRulesetSource(rulesetId: string | undefined, version: number | undefined, enabled = true) {
  return useQuery({
    queryKey: capabilityPackageKeys.rulesetSource(rulesetId ?? "", version ?? 0),
    queryFn: ({ signal }) =>
      api.get<{ ruleset: string }>(
        `/game-rulesets/source?rulesetId=${encodeURIComponent(rulesetId!)}&version=${version}`,
        { signal },
      ),
    enabled: enabled && !!rulesetId && !!version,
  });
}

/** A package turn game a character can start by tag, with its own Commands toggle (Capability API 1.827). */
export interface PackageTurnGameCommand {
  commandType: string;
  label: string;
  /** The package's toggle description, or null for the Engine's. */
  description: string | null;
}

/** Package turn games that get a Commands toggle. Keyed under `all`, so installing or removing a package refreshes it. */
export function usePackageTurnGameCommands(enabled = true) {
  return useQuery({
    queryKey: capabilityPackageKeys.turnGameCommands(),
    queryFn: async () => (await api.get<{ commands?: PackageTurnGameCommand[] }>("/turn-games/catalog")).commands ?? [],
    enabled,
  });
}

/** One ruleset catalog's entries, cached for a long time: a catalog changes only when the package
 *  or an import does, and both invalidate `capabilityPackageKeys.rulesets()`, which this key sits
 *  under. The version is the one the sheet is being read against, so a game keeps reading its own
 *  version. Shared with the combat bridge, which fetches the same query through the query client so
 *  a battle never loads a second copy of what the sheet editor already has. */
export function rulesetCatalogQuery(rulesetId: string, catalogId: string, version: number | undefined) {
  return {
    queryKey: capabilityPackageKeys.rulesetCatalog(rulesetId, catalogId, version),
    queryFn: () => {
      const query = new URLSearchParams({ rulesetId, catalogId });
      if (version !== undefined) query.set("version", String(version));
      return api.get<RulesetCatalogPayload>(`/capability-packages/rulesets/catalog?${query.toString()}`);
    },
    staleTime: 30 * 60_000,
    // A 4xx is the server's considered answer (no such catalog, an unusable file): asking again
    // only delays the message. A dropped connection or a 5xx gets one more try.
    retry: (failures: number, error: unknown) =>
      failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
  };
}

/** The page's language, for the ruleset language packs (1.811) an install fetches. */
function rulesetPackLanguage(): string {
  return i18n.resolvedLanguage ?? i18n.language ?? "en";
}

/** Tells the Engine the page's language, so each installed catalog ruleset's language pack (1.811) is
 *  fetched in it and the old one removed; then the fight screen's strings are read again. Quiet: a page
 *  that may not ask, or an Engine offline, leaves the rulesets in English until the next try. */
export async function syncRulesetLanguage(
  locale: string,
  queryClient: ReturnType<typeof useQueryClient>,
): Promise<void> {
  try {
    await api.post("/capability-packages/rulesets/language", { locale });
    await queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.rulesetStringsRoot() });
  } catch {
    // English stays on screen; opening the page again tries again.
  }
}

/** A ruleset's display strings in one language (1.811), as the fight screen swaps them in: empty when
 *  none is kept in that language. Under `rulesets()`, so an install or an import refreshes it. */
export function useRulesetStrings(rulesetId: string | undefined, version: number | undefined, locale: string) {
  return useQuery({
    queryKey: capabilityPackageKeys.rulesetStrings(rulesetId, version, locale),
    queryFn: () => {
      const query = new URLSearchParams({ rulesetId: rulesetId!, locale });
      if (version !== undefined) query.set("version", String(version));
      return api.get<{ locale: string | null; strings: Record<string, string> }>(
        `/capability-packages/rulesets/strings?${query.toString()}`,
      );
    },
    enabled: !!rulesetId && locale !== "en",
    staleTime: 30 * 60_000,
    retry: (failures: number, error: unknown) =>
      failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
  });
}

/** The picker's own query: only fetched while a picker is open. */
export function useRulesetCatalog(rulesetId: string, catalogId: string, version: number | undefined, enabled: boolean) {
  return useQuery({
    ...rulesetCatalogQuery(rulesetId, catalogId, version),
    enabled: enabled && !!rulesetId && !!catalogId,
  });
}

/** What `POST /game-rulesets/import` answers: `unchanged` means the exact file was already stored. */
export type RulesetImportResult = { status: "added" | "unchanged"; rulesetId: string; version: number };

/** Import one ruleset file. The file text goes over verbatim, because the stored bytes are what
 *  lets the server tell a re-import of the same file from a changed one. The ruleset builder passes
 *  `fromBuilder` so the Library labels the result as made by the user rather than imported. */
export function useImportRuleset(options: { fromBuilder?: boolean } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (definition: string) =>
      api.post<RulesetImportResult>(
        "/game-rulesets/import",
        options.fromBuilder ? { definition, origin: "builder" } : { definition },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.rulesets() }),
  });
}

/** What the Engine reads from a ruleset package file: on a dry run, for the review, nothing kept. */
export interface RulesetPackageRead {
  status: "checked" | "added" | "unchanged";
  rulesetId: string;
  version: number;
  /** The package's ruleset.json, as read (on a dry run). */
  ruleset?: string;
  /** Each catalog file's number of entries, by catalog id. */
  catalogs: Record<string, number>;
  /** The translations it carries (a dry run), or the one kept (an import). */
  locales?: string[];
}

/** A language pack picked with a ruleset package file (1.811): its file name, which says whose it is. */
export interface RulesetPickedPack {
  name: string;
  document: Record<string, unknown>;
}

/** Of the language packs picked, the ones in the page's language (or the language it is a kind of): the
 *  only ones an import keeps, so the rest are never sent. */
export function rulesetPacksForPage(packs: readonly RulesetPickedPack[]): RulesetPickedPack[] {
  const wanted = rulesetTranslationLanguages(rulesetPackLanguage());
  return packs.filter((pack) => wanted.includes(String((pack.document._meta as { locale?: unknown })?.locale)));
}

/** Read a ruleset package file (a parsed `.ruleset.json`), with any language packs picked with it, without
 *  keeping anything, for the review. */
export function readRulesetPackage(file: Record<string, unknown>, packs: RulesetPickedPack[] = []) {
  return api.post<RulesetPackageRead>("/game-rulesets/import-package", {
    package: file,
    dryRun: true,
    ...(packs.length ? { packs } : {}),
  });
}

/** Import a ruleset package file (RM): its ruleset and catalog files, as data, under `local/<id>`, and of
 *  the translations it carries the one in the page's language (1.811). */
export function useImportRulesetPackage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, packs = [] }: { file: Record<string, unknown>; packs?: RulesetPickedPack[] }) =>
      api.post<RulesetPackageRead>("/game-rulesets/import-package", {
        package: file,
        locale: rulesetPackLanguage(),
        ...(packs.length ? { packs } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.rulesets() }),
  });
}

/** Remove every stored version of an imported ruleset. `force` is the answer to the server's
 *  `ruleset_in_use` 409, so a ruleset a game plays on is never removed by one click. */
export function useRemoveRuleset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ rulesetId, force }: { rulesetId: string; force?: boolean }) =>
      api.delete<{ removed: number; games: number }>(
        `/game-rulesets?rulesetId=${encodeURIComponent(rulesetId)}${force ? "&force=true" : ""}`,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.rulesets() }),
  });
}

/**
 * What a phone cannot run is not offered there (#11270): a package with server code and no phone version of it, and
 * Haptic Feedback, whose connection to Intiface is a WebSocket the phone's core cannot open. An iPhone also keeps off
 * an installed package it did not download itself (#11634). The Agent Organizer alone lists it, and says why it is off.
 */
type PhoneRunnable = Pick<InstalledCapabilityPackage, "manifest" | "notDownloadedHere">;
const runsOnPhone = ({ manifest, notDownloadedHere }: PhoneRunnable) =>
  (!manifest.entrypoints.server || !!manifest.entrypoints.phoneServer) &&
  manifest.id !== "haptic" &&
  !notDownloadedHere;
/** Whether this version of a package runs on this device: every version does, but on a phone. */
export const packageRunsHere = (item: PhoneRunnable) => !RUNS_ON_PHONE || runsOnPhone(item);
const phoneCatalog = (catalog: StampedCapabilityCatalog): StampedCapabilityCatalog => ({
  ...catalog,
  packages: catalog.packages.filter(runsOnPhone),
});
const phoneInstalled = (installed: InstalledCapabilityPackage[]) => installed.filter(runsOnPhone);

const installedPackagesQuery = {
  queryKey: capabilityPackageKeys.installed(),
  queryFn: () => api.get<InstalledCapabilityPackage[]>("/capability-packages/installed"),
  // Changes only on an install or removal, which refetch it: reopening Chat settings refetched it after 30 s.
  ...LIBRARY_LIST_QUERY_OPTIONS,
};
/** The ids of the installed packages a phone cannot run, which a computer's backup brought. Fails if the list cannot be read. */
const packagesOffOnPhone = async (queryClient: QueryClient) => {
  const installed = await queryClient.fetchQuery(installedPackagesQuery);
  return new Set(installed.filter((item) => !runsOnPhone(item)).map((item) => item.id));
};

const catalogQuery = {
  queryKey: capabilityPackageKeys.catalog(),
  queryFn: () => api.get<StampedCapabilityCatalog>("/capability-packages/catalog"),
  staleTime: 5 * 60_000,
};

/** `every` also lists, on a phone, the packages it cannot run. */
export function useCapabilityCatalog(enabled = true, every = false) {
  return useQuery({
    ...catalogQuery,
    select: RUNS_ON_PHONE && !every ? phoneCatalog : undefined,
    enabled,
    retry: 1,
  });
}

/** Published release notes for one package, newest first. Empty when the catalog
 *  publishes no notes sidecar, which is the normal state for a custom catalog. */
export function useCapabilityPackageReleaseNotes(packageId: string | null, enabled = true) {
  return useQuery({
    queryKey: capabilityPackageKeys.releaseNotes(packageId ?? ""),
    queryFn: () => api.get<CapabilityPackageVersionNote[]>(`/capability-packages/${packageId}/release-notes`),
    enabled: enabled && !!packageId,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useCapabilityAgentRegistry(enabled = true) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: capabilityPackageKeys.agents(),
    queryFn: async () => {
      let agents = await api.get<BuiltInAgentManifest[]>("/capability-packages/agents");
      if (RUNS_ON_PHONE) {
        // The agents of a package the phone cannot run stay out of every list.
        // When the list of packages cannot be read, the ones known to be off stay off.
        const off = await packagesOffOnPhone(queryClient).catch(() => null);
        if (off) {
          // The package's own id stays in: the core lists no agent of a package whose server code it could not start.
          for (const { id, packageId } of agents) if (packageId && off.has(packageId)) off.add(id);
          useAgentsOffOnPhone.setState({ types: off });
        }
        const { types } = useAgentsOffOnPhone.getState();
        agents = agents.filter(({ id }) => !types.has(id));
      }
      // Keep the shared registry current before React Query publishes the new
      // result. Updating it in an effect leaves mounted consumers one render
      // behind because the registry itself is mutable, non-React state.
      replaceBuiltInAgentDefinitions(agents);
      return agents;
    },
    enabled,
    ...LIBRARY_LIST_QUERY_OPTIONS,
  });
  return query;
}

/** Select visible tracker manifests from the React Query registry result. */
export function selectVisibleTrackerCapabilityAgents(
  agents: BuiltInAgentManifest[] | undefined,
): BuiltInAgentManifest[] {
  return (agents ?? []).filter((agent) => agent.category === "tracker" && !agent.libraryHidden);
}

/** Keep special tracker packages at their canonical edges in every tracker surface. */
export function partitionTrackerCapabilityPackages(packages: readonly InstalledCapabilityPackage[]) {
  const memoryNag: InstalledCapabilityPackage[] = [];
  const beholder: InstalledCapabilityPackage[] = [];
  const other: InstalledCapabilityPackage[] = [];
  for (const item of packages) {
    if (item.id === "memory-nag") memoryNag.push(item);
    else if (item.id === "beholder") beholder.push(item);
    else other.push(item);
  }
  return { memoryNag, beholder, other };
}

/**
 * Installed packages that can provide a game's EXPERIENCE: runtime-ready, declaring the `game-surface`
 * slot, and carrying the client entrypoint that renders it. Shared so the setup chooser can only ever
 * offer what `GameSurface` would actually mount.
 *
 * The manifest schema rejects a game-surface package with no client entrypoint, so this is a second line
 * for anything installed before that rule existed — the module loader skips such a package, and offering
 * it would let a player start a game whose surface renders nothing.
 */
export function selectGameExperiencePackages(
  installed: InstalledCapabilityPackage[] | undefined,
): InstalledCapabilityPackage[] {
  return (installed ?? []).filter(
    (pkg) =>
      isInstalledCapabilityReady(pkg) &&
      pkg.manifest.contributions?.slots?.includes("game-surface") &&
      // A data-only Experience (1.373) has no client: Game Mode's own view plays it.
      (pkg.manifest.kind.includes("experience") || Boolean(pkg.manifest.entrypoints.client?.trim())),
  );
}

/** The chat's package integrations the user turned on (Calls, which keeps its header button, aside). */
export function selectEnabledConversationPackages(
  installed: InstalledCapabilityPackage[],
  chatMeta: Record<string, any>,
): InstalledCapabilityPackage[] {
  if (chatMeta.enableAgents !== true) return [];
  const activeAgentIds: string[] = Array.isArray(chatMeta.activeAgentIds) ? chatMeta.activeAgentIds : [];
  return installed.filter((item) => {
    if (item.status !== "active" || !item.manifest.entrypoints.client) return false;
    if (item.manifest.kind.includes("conversation-calls")) return false;
    const contributedAgentIds = item.manifest.contributions?.agentDetail?.agentIds ?? [];
    return activeAgentIds.includes(item.id) || contributedAgentIds.some((id: string) => activeAgentIds.includes(id));
  });
}

/** Turn games, whose surface (board) a Conversation chat mounts whether or not the game's agent is on. */
export function selectConversationTurnGamePackages(
  installed: InstalledCapabilityPackage[],
): InstalledCapabilityPackage[] {
  return installed.filter(
    (item) => item.status === "active" && item.manifest.kind.includes("turn-game") && item.manifest.entrypoints.client,
  );
}

/**
 * Packages mounted in a Conversation chat's `conversation-surface` slot. Turn games declare that slot too, but their
 * surface is already mounted by selectConversationTurnGamePackages, so they are left out here: with the game's agent
 * on, the board would otherwise render twice.
 */
export function selectConversationSurfacePackages(
  installed: InstalledCapabilityPackage[],
  chatMeta: Record<string, any>,
): InstalledCapabilityPackage[] {
  return selectEnabledConversationPackages(installed, chatMeta).filter(
    (item) =>
      item.manifest.contributions?.slots?.includes("conversation-surface") && !item.manifest.kind.includes("turn-game"),
  );
}

/** Whether a game-surface package draws a view of its own; a data-only Experience (1.373) never does. */
export function capabilityPackageDrawsOwnSurface(pkg: InstalledCapabilityPackage | null | undefined): boolean {
  return Boolean(pkg?.manifest.entrypoints.client?.trim());
}

/** A restart-required update keeps exposing the manifest paired with the runtime
 * and client module that remain active until the process restarts. On a phone nothing
 * of a version it cannot run is active: its screen would find no server. */
export function resolveCapabilityPackageAvailableUntilRestart(
  installed: InstalledCapabilityPackage,
): InstalledCapabilityPackage | null {
  if (installed.status !== "restart-required" || !installed.previousVersion || !installed.previousManifest) return null;
  if (!packageRunsHere({ manifest: installed.previousManifest })) return null;
  return { ...installed, version: installed.previousVersion, manifest: installed.previousManifest };
}

export function isCapabilityPackageAvailableUntilRestart(installed: InstalledCapabilityPackage): boolean {
  return Boolean(resolveCapabilityPackageAvailableUntilRestart(installed));
}

/** A package the user can use right now: active, or updated and still running its previous
 *  version until the next restart. */
export function isCapabilityPackageAvailable(installed: InstalledCapabilityPackage[], packageId: string): boolean {
  return installed.some(
    (item) => item.id === packageId && (item.status === "active" || isCapabilityPackageAvailableUntilRestart(item)),
  );
}

/** A package with its own Home tab is a standalone app, not an agent you add to a chat. */
export function isAppCapabilityPackage(manifest: CapabilityPackageManifest): boolean {
  return Boolean(manifest.contributions?.slots?.includes("home-browser-tab"));
}

/** A server package the Engine is still loading. Its routes answer "starting" until it is ready or failed. */
export function isInstalledCapabilityStarting(pkg: InstalledCapabilityPackage): boolean {
  return pkg.starting === true;
}

/** Ready or still starting: a starting package keeps its Home tab and widgets, which show that it is starting. */
const homePackage = (pkg: InstalledCapabilityPackage) =>
  isInstalledCapabilityReady(pkg) || isInstalledCapabilityStarting(pkg)
    ? pkg
    : resolveCapabilityPackageAvailableUntilRestart(pkg);

/** Installed destinations that Home can safely expose as browser tabs. */
export function selectHomeBrowserPackages(
  installed: InstalledCapabilityPackage[] | undefined,
): InstalledCapabilityPackage[] {
  return (installed ?? [])
    .map(homePackage)
    .filter(
      (pkg): pkg is InstalledCapabilityPackage =>
        pkg !== null &&
        Boolean(pkg.manifest.contributions?.slots?.includes("home-browser-tab")) &&
        Boolean(pkg.manifest.entrypoints.client?.trim()) &&
        Boolean(pkg.manifest.contributions?.homeBrowserTab),
    );
}

/** Agent packages with validated Home widget declarations and an available client runtime. */
export function selectHomeWidgetPackages(
  installed: InstalledCapabilityPackage[] | undefined,
): InstalledCapabilityPackage[] {
  return (installed ?? [])
    .map(homePackage)
    .filter(
      (pkg): pkg is InstalledCapabilityPackage =>
        pkg !== null &&
        pkg.manifest.kind.includes("agent") &&
        pkg.manifest.permissions.includes("ui") &&
        Boolean(pkg.manifest.contributions?.slots?.includes("home-widget")) &&
        Boolean(pkg.manifest.contributions?.homeWidgets?.length) &&
        Boolean(pkg.manifest.entrypoints.client?.trim()),
    );
}

/** `every` also lists, on a phone, a package it cannot run (from a computer's backup), so it can be uninstalled. */
export function useInstalledCapabilityPackages(enabled = true, every = false) {
  return useQuery({
    ...installedPackagesQuery,
    select: RUNS_ON_PHONE && !every ? phoneInstalled : undefined,
    enabled,
    refetchInterval: (query) => (query.state.data?.some(isInstalledCapabilityStarting) ? 2_000 : false),
  });
}

export function usePendingCapabilityPackageUpdates(enabled = true) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: capabilityPackageKeys.pendingUpdates(),
    queryFn: async () => {
      const updates = await api.get<CapabilityPackageUpdate[]>("/capability-packages/updates/pending");
      if (!RUNS_ON_PHONE || updates.length === 0) return updates;
      // Judged by the version it brings, which can be the first one a phone runs. Without the catalog this fails and is
      // asked again: an update the phone cannot run is never offered. A catalog read before the update came out would
      // not list it, so it is read again.
      const { packages } = await queryClient.fetchQuery({ ...catalogQuery, staleTime: 0 });
      const runs = new Set(packages.filter(runsOnPhone).map(({ manifest }) => `${manifest.id}@${manifest.version}`));
      return updates.filter(({ id, version }) => runs.has(`${id}@${version}`));
    },
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

const loadedClientModules = new Map<string, string>();
const capabilityClientModuleStates = new Map<string, CapabilityClientModuleState>();
const capabilityClientModuleIdleStates = new Map<string, CapabilityClientModuleState>();
const capabilityClientModuleListeners = new Set<() => void>();
let capabilityClientModuleRevision = 0;

export type CapabilityClientModuleStatus = "idle" | "loading" | "ready" | "error" | "refresh-required";

export interface CapabilityClientModuleState {
  packageId: string;
  name: string | null;
  version: string | null;
  status: CapabilityClientModuleStatus;
  error: string | null;
  attempt: number;
}

function subscribeCapabilityClientModules(listener: () => void): () => void {
  capabilityClientModuleListeners.add(listener);
  return () => capabilityClientModuleListeners.delete(listener);
}

function getCapabilityClientModuleRevision(): number {
  return capabilityClientModuleRevision;
}

function getCapabilityClientModuleState(packageId: string): CapabilityClientModuleState {
  const existing = capabilityClientModuleStates.get(packageId);
  if (existing) return existing;
  const idle = capabilityClientModuleIdleStates.get(packageId) ?? {
    packageId,
    name: null,
    version: null,
    status: "idle" as const,
    error: null,
    attempt: 0,
  };
  capabilityClientModuleIdleStates.set(packageId, idle);
  return idle;
}

function publishCapabilityClientModuleState(next: CapabilityClientModuleState): void {
  const current = capabilityClientModuleStates.get(next.packageId);
  if (
    current?.version === next.version &&
    current.name === next.name &&
    current.status === next.status &&
    current.error === next.error &&
    current.attempt === next.attempt
  ) {
    return;
  }
  capabilityClientModuleStates.set(next.packageId, next);
  capabilityClientModuleRevision += 1;
  for (const listener of capabilityClientModuleListeners) listener();
}

function removeCapabilityClientModuleState(packageId: string): void {
  if (!capabilityClientModuleStates.delete(packageId)) return;
  // Imported code and its custom-element constructor remain in this document
  // even while a restart-required package is temporarily ineligible. Keep the
  // loaded version so the next ready version can require a truthful refresh.
  capabilityClientModuleRevision += 1;
  for (const listener of capabilityClientModuleListeners) listener();
}

function capabilityClientErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return translate("capabilities.failure.load.error");
}

export function retryCapabilityClientModule(packageId: string): void {
  const current = getCapabilityClientModuleState(packageId);
  if (current.status !== "error") return;
  publishCapabilityClientModuleState({
    ...current,
    status: "idle",
    error: null,
    attempt: current.attempt + 1,
  });
}

export function useCapabilityClientModuleState(packageId: string): CapabilityClientModuleState {
  return useSyncExternalStore(
    subscribeCapabilityClientModules,
    () => getCapabilityClientModuleState(packageId),
    () => getCapabilityClientModuleState(packageId),
  );
}

export function useCapabilityClientModules() {
  const installed = useInstalledCapabilityPackages();
  const queryClient = useQueryClient();
  const startingIds = useRef<string[]>([]);
  useEffect(() => {
    const starting = (installed.data ?? []).filter(isInstalledCapabilityStarting).map((item) => item.id);
    const finished = startingIds.current.some((id) => !starting.includes(id));
    startingIds.current = starting;
    if (!finished) return;
    void queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.all });
    void queryClient.invalidateQueries({ queryKey: agentKeys.all });
  }, [installed.data, queryClient]);
  const clientModuleRevision = useSyncExternalStore(
    subscribeCapabilityClientModules,
    getCapabilityClientModuleRevision,
    getCapabilityClientModuleRevision,
  );
  useEffect(() => {
    const eligiblePackageIds = new Set<string>();
    for (const installedItem of installed.data ?? []) {
      const item = isInstalledCapabilityReady(installedItem)
        ? installedItem
        : resolveCapabilityPackageAvailableUntilRestart(installedItem);
      if (!item?.manifest.entrypoints.client) continue;
      eligiblePackageIds.add(item.id);
      const current = getCapabilityClientModuleState(item.id);
      const attempt = current.version === item.version ? current.attempt : 0;
      const loadedVersion = loadedClientModules.get(item.id);
      const tag = `marinara-capability-${item.id}`;
      if (
        capabilityClientNeedsRefresh(
          loadedVersion,
          item.version,
          typeof customElements !== "undefined" && Boolean(customElements.get(tag)),
        )
      ) {
        publishCapabilityClientModuleState({
          packageId: item.id,
          name: item.manifest.name,
          version: item.version,
          status: "refresh-required",
          error: null,
          attempt,
        });
        continue;
      }
      if (loadedVersion === item.version) {
        publishCapabilityClientModuleState({
          packageId: item.id,
          name: item.manifest.name,
          version: item.version,
          status: "ready",
          error: null,
          attempt,
        });
        continue;
      }
      const inFlight = getCapabilityClientImport(item.id);
      if (inFlight) {
        if (current.version !== item.version || current.status !== "loading") {
          publishCapabilityClientModuleState({
            packageId: item.id,
            name: item.manifest.name,
            version: item.version,
            status: "loading",
            error: null,
            attempt,
          });
        }
        continue;
      }
      if (
        current.version === item.version &&
        (current.status === "loading" || current.status === "error" || current.status === "refresh-required")
      ) {
        continue;
      }
      publishCapabilityClientModuleState({
        packageId: item.id,
        name: item.manifest.name,
        version: item.version,
        status: "loading",
        error: null,
        attempt,
      });
      const source = `/api/capability-packages/${encodeURIComponent(item.id)}/client?v=${encodeURIComponent(item.version)}${attempt > 0 ? `&retry=${attempt}` : ""}`;
      if (!beginCapabilityClientImport(item.id, { version: item.version, attempt })) continue;
      // Packages take the Engine's stores and libraries from globalThis.__MARINARA_HOST__, so it is complete before any
      // package client is evaluated (lib/marinara-host.ts).
      void import("../lib/marinara-host")
        .then(({ ensureMarinaraHost }) => ensureMarinaraHost())
        .then(() => import(/* @vite-ignore */ source))
        .then(() => {
          if (!customElements.get(tag)) {
            throw new Error(`Client module did not register ${tag}`);
          }
          loadedClientModules.set(item.id, item.version);
          finishCapabilityClientImport(item.id, { version: item.version, attempt });
          const latest = getCapabilityClientModuleState(item.id);
          if (latest.version !== item.version || latest.attempt !== attempt) {
            if (latest.version && customElements.get(tag)) {
              publishCapabilityClientModuleState({
                ...latest,
                status: "refresh-required",
                error: null,
              });
            }
            return;
          }
          publishCapabilityClientModuleState({
            packageId: item.id,
            name: item.manifest.name,
            version: item.version,
            status: "ready",
            error: null,
            attempt,
          });
        })
        .catch((error) => {
          finishCapabilityClientImport(item.id, { version: item.version, attempt });
          const latest = getCapabilityClientModuleState(item.id);
          if (latest.version !== item.version || latest.attempt !== attempt) {
            if (latest.version && customElements.get(tag)) {
              loadedClientModules.set(item.id, item.version);
              publishCapabilityClientModuleState({
                ...latest,
                status: "refresh-required",
                error: null,
              });
            } else if (latest.version) {
              publishCapabilityClientModuleState({
                ...latest,
                status: "idle",
                error: null,
              });
            }
            return;
          }
          publishCapabilityClientModuleState({
            packageId: item.id,
            name: item.manifest.name,
            version: item.version,
            status: "error",
            error: capabilityClientErrorMessage(error),
            attempt,
          });
          console.error(`[capabilities] Could not load client capability ${item.id}`, error);
        });
    }
    for (const packageId of capabilityClientModuleStates.keys()) {
      if (!eligiblePackageIds.has(packageId)) removeCapabilityClientModuleState(packageId);
    }
  }, [clientModuleRevision, installed.data]);
  return installed;
}

function useInvalidateCapabilityState() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: capabilityPackageKeys.all }),
      queryClient.invalidateQueries({ queryKey: agentKeys.all }),
      // Removing a package takes its agents out of every chat; its lorebook claims sit under each chat's detail.
      invalidateChatRecords(queryClient),
    ]);
  };
}

interface BulkCapabilityPackageVariables {
  ids: string[];
  onProgress?: (completed: number, total: number) => void;
}

interface BulkCapabilityPackageFailure {
  id: string;
  error: unknown;
}

interface BulkCapabilityPackageResult {
  succeeded: string[];
  failures: BulkCapabilityPackageFailure[];
  restartRequired: boolean;
  usesDecisions: boolean;
}

async function runCapabilityPackageQueue(
  ids: string[],
  operation: (id: string) => Promise<{ restartRequired: boolean; usesDecisions?: boolean }>,
  onProgress?: BulkCapabilityPackageVariables["onProgress"],
): Promise<BulkCapabilityPackageResult> {
  const succeeded: string[] = [];
  const failures: BulkCapabilityPackageFailure[] = [];
  let restartRequired = false;
  let usesDecisions = false;

  for (const [index, id] of ids.entries()) {
    try {
      const result = await operation(id);
      succeeded.push(id);
      restartRequired ||= result.restartRequired;
      usesDecisions ||= result.usesDecisions ?? false;
    } catch (error) {
      failures.push({ id, error });
    } finally {
      onProgress?.(index + 1, ids.length);
    }
  }

  return { succeeded, failures, restartRequired, usesDecisions };
}

/** A catalog entry built for a newer Marinara: the store shows "Needs app update" instead of Get (QC7 p6-04). */
export function entryNeedsAppUpdate(entry: object | null | undefined): boolean {
  return (entry as { needsAppUpdate?: unknown } | null | undefined)?.needsAppUpdate === true;
}

/** The install refusal for a package built for a newer Marinara, in plain words; other errors pass through. */
export function plainCapabilityInstallError(error: unknown): unknown {
  const code = error instanceof ApiError ? (error.payload as { code?: unknown } | undefined)?.code : undefined;
  if (error instanceof ApiError && code === "needs_app_update") {
    return new ApiError(error.status, i18n.t("ui.agents.organizer.needsAppUpdateError"), error.payload);
  }
  return error;
}

export function useInstallCapabilityPackage() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: (variables: { id: string; expectedVersion: string; expectedArtifactSha256: string }) => {
      const { id, expectedVersion, expectedArtifactSha256 } = variables;
      return api
        .post<InstalledCapabilityPackage & { usesDecisions?: boolean }>(
          `/capability-packages/${encodeURIComponent(id)}/install`,
          {
            expectedVersion,
            expectedArtifactSha256,
            locale: rulesetPackLanguage(),
          },
        )
        .catch((error: unknown) => {
          throw plainCapabilityInstallError(error);
        });
    },
    onSettled: invalidate,
  });
}

/** Imports an Experience file (1.373) the user reviewed. The file goes up as it is, streamed by the
 *  browser from disk, and the server checks every byte of it against its manifest. */
export function useImportExperienceFile() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: async (file: Blob) => {
      const response = await api.raw("/capability-packages/experience-file", {
        method: "POST",
        headers: { "Content-Type": EXPERIENCE_FILE_CONTENT_TYPE },
        body: file,
      });
      const body = (await response.json().catch(() => ({}))) as InstalledCapabilityPackage & { error?: string };
      if (!response.ok) throw new ApiError(response.status, body.error || response.statusText, body);
      return body;
    },
    onSettled: invalidate,
  });
}

/** One request for all listed updates ("Not now"), so none of them returns on a reload right after. */
export function useDeclineCapabilityPackageUpdates() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: (updates: Array<Pick<CapabilityPackageUpdate, "id" | "version">>) =>
      api.post<{ declined: string[] }>("/capability-packages/updates/decline", {
        updates: updates.map(({ id, version }) => ({ id, version })),
      }),
    onSuccess: invalidate,
  });
}

export function useUninstallCapabilityPackage() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ restartRequired: boolean }>(`/capability-packages/${id}`),
    onSuccess: invalidate,
  });
}

export function useInstallAllCapabilityPackages() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: ({
      packages,
      onProgress,
    }: Omit<BulkCapabilityPackageVariables, "ids"> & { packages: CapabilityCatalog["packages"] }) =>
      runCapabilityPackageQueue(
        packages.map((entry) => entry.manifest.id),
        async (id) => {
          const entry = packages.find((candidate) => candidate.manifest.id === id)!;
          const result = await api
            .post<InstalledCapabilityPackage & { usesDecisions?: boolean }>(
              `/capability-packages/${encodeURIComponent(id)}/install`,
              {
                expectedVersion: entry.manifest.version,
                expectedArtifactSha256: entry.artifact.sha256,
                locale: rulesetPackLanguage(),
              },
            )
            .catch((error: unknown) => {
              throw plainCapabilityInstallError(error);
            });
          return { restartRequired: result.status === "restart-required", usesDecisions: result.usesDecisions };
        },
        onProgress,
      ),
    onSuccess: invalidate,
  });
}

export function useUninstallAllCapabilityPackages() {
  const invalidate = useInvalidateCapabilityState();
  return useMutation({
    mutationFn: ({ ids, onProgress }: BulkCapabilityPackageVariables) =>
      runCapabilityPackageQueue(
        ids,
        (id) => api.delete<{ restartRequired: boolean }>(`/capability-packages/${encodeURIComponent(id)}`),
        onProgress,
      ),
    onSuccess: invalidate,
  });
}
