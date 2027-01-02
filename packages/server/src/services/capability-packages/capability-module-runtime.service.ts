import type { FastifyInstance, InjectOptions, LightMyRequestResponse as InjectResponse } from "fastify";
import {
  errorMessage,
  registerTurnGameEngine,
  type AnyTurnGameEngine,
  type CapabilityRuntimeHost,
  type CapabilityRuntimeLogArgument,
  type CapabilityLorebookProviderFn,
  type InstalledCapabilityPackage,
  parseAgentSettingsRecord,
  type PackagedAchievementDefinition,
  type SceneOriginProvider,
  supportedCapabilityApi,
} from "@marinara-engine/shared";
import { getEnvFilePath, getFileStorageDir, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { parseGameJsonish } from "../game/jsonish.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { capabilityPackageManager } from "./package-manager.service.js";
import { untilAborted } from "../media/kept-model-list.js";
import {
  listCapabilityConversationCommandInstructions,
  parseCapabilityConversationCommands,
  registerCapabilityConversationCommand,
  stripCapabilityConversationCommands,
  type CapabilityConversationCommandRegistration,
} from "./capability-command-registry.service.js";
import {
  getCapabilityService,
  isHostOnlyCapabilityService,
  registerCapabilityService,
} from "./capability-service-registry.service.js";
import { assertCapabilityAgentRuntimeServiceRegistration } from "./capability-agent-runtime.service.js";
import { assertCapabilityMariActionsServiceRegistration } from "./capability-mari-actions.service.js";
import { createCapabilityDecisionHost } from "./capability-decision.service.js";
import { createCapabilityIntegrationHost } from "./capability-integrations.service.js";
import { createCapabilityLanguageModelHost } from "./capability-language-model.service.js";
import { CapabilityHostDependencyError } from "../../platform/capability-native-dependencies.service.js";
import { NotAvailableOnDeviceError } from "../../lib/app-error.js";
import {
  createVerifiedRuntimeSnapshot,
  importRuntimeEntrypoint,
  linkCapabilityRuntimeDependencies,
  sweepCapabilityRuntimeSnapshots,
} from "../../platform/capability-runtime-snapshots.js";
import {
  createCapabilityEmbeddingHost,
  createConfiguredCapabilityEmbeddingHost,
  createConnectionCapabilityEmbeddingHost,
} from "./capability-embedding.service.js";
import { createCapabilityAchievementHost } from "./capability-achievement-host.service.js";
import { registerCapabilityAchievements } from "./capability-achievement-registry.service.js";
import { createCapabilityPersistenceHost } from "./capability-persistence.service.js";
import { createCapabilityResourceHost } from "./capability-resources.service.js";
import { resolvePackageAgentLorebookEntries } from "./capability-agent-lorebook.service.js";
import {
  closeCapabilityRoutes,
  openCapabilityRoutes,
  registerCapabilityPrivilegedRoutes,
  registerCapabilityWebRoutes,
  runCapabilityInternalRoute,
  type CapabilityWebRoute,
} from "./capability-route-registration.service.js";
import { createCapabilityPackageFiles, type CapabilityPackageFiles } from "./capability-package-files.js";
import { createCapabilityMedia, type CapabilityMedia } from "./capability-media.service.js";
import {
  registerCapabilityPromptContext,
  withDeadline,
  type CapabilityPromptContextContributor,
  type CapabilityPromptContextOptions,
} from "./capability-prompt-context.service.js";
import {
  registerCapabilityLorebookClaims,
  registerCapabilityLorebookProvider,
  type CapabilityLorebookClaimResolver,
} from "./capability-lorebook-claims.service.js";
import { registerCapabilityTool, type CapabilityToolRegistration } from "./capability-tool-registry.service.js";
import { registerCapabilitySceneOrigin } from "./capability-scene-origin.service.js";
import { createCapabilitySpriteHost } from "./capability-sprites.service.js";
import { createCapabilityWardrobeHost } from "./capability-wardrobe.service.js";
import {
  failInjectFastDuring,
  InjectDuringRegistrationError,
  isInsideActivation,
} from "../../lib/fastify-inject-gate.js";

/** Builds the never-listening Fastify instance one package gets while the Engine already listens. */
export type CreatePackageApp = () => Promise<FastifyInstance>;

/**
 * Errors raised by the host's own Fastify lifecycle (the app was booted or started listening before registration
 * finished) say nothing about the package. Rolling the package back or persisting "error" for them would disable a
 * healthy package on every later boot, so activation leaves its installed version and status untouched and the next
 * start retries it.
 */
export function isHostLifecycleActivationError(error: unknown): boolean {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  if (code === "FST_ERR_INSTANCE_ALREADY_LISTENING" || code === "AVV_ERR_ROOT_PLG_BOOTED") return true;
  // The store closes only when the server stops, which can now happen while a package's tables load.
  if (name === "StorageWriterLeaseError") return true;
  const message = error instanceof Error ? error.message : String(error);
  // "must be restarted": the route table is closed, which is not a fault in the package either.
  if (/must be restarted/u.test(message)) return true;
  return /Root plugin has already booted|Fastify instance is already listening/u.test(message);
}

type Cleanup = () => void | Promise<void>;
type CapabilityActivationContext = {
  /** The older way to reach the server. New code uses api.registerRoutes and api.files (Capability API 1.866). */
  app: FastifyInstance;
  /** The older way to keep and read files. New code uses api.files (1.866) and api.media (1.867). */
  dataDir: string;
  package: InstalledCapabilityPackage;
  api: {
    runtime: CapabilityRuntimeHost;
    /** Capability API 1.866. This package's own folder in the data folder. Requires the `storage` permission. */
    files: CapabilityPackageFiles;
    /** Capability API 1.867. The Engine's pictures by URL, read-only, and the pictures a package saves for a chat. */
    media: CapabilityMedia;
    /** Capability API 1.866. Routes on standard Request and Response under /api/<package id>. Requires `routes`. */
    registerRoutes(routes: readonly CapabilityWebRoute[], options: { prefix: string }): Promise<Cleanup>;
    registerTurnGameEngine(engine: AnyTurnGameEngine): Cleanup;
    registerConversationCommand(registration: CapabilityConversationCommandRegistration): Cleanup;
    /** `hostOnly` (Capability API 1.388) keeps the service from `runtime.services.get`; only the Engine reads it. */
    registerService<T>(key: string, service: T, options?: { hostOnly?: boolean }): Cleanup;
    /** Contribute text to each turn's system prompt. Requires the `prompt-context` permission. */
    registerPromptContext(
      contributor: CapabilityPromptContextContributor,
      options?: CapabilityPromptContextOptions,
    ): Cleanup;
    registerLorebookClaims(resolver: CapabilityLorebookClaimResolver): Cleanup;
    registerLorebookProvider(handler: CapabilityLorebookProviderFn, options?: { timeoutMs?: number }): Cleanup;
    /** Offer the model a tool this package handles. Requires the `tools` permission. */
    registerTool(registration: CapabilityToolRegistration): Cleanup;
    /** Contribute badges to the Home achievements panel, shown under this package's own section.
     *  Requires the `achievements` permission. */
    registerAchievements(achievements: readonly PackagedAchievementDefinition[]): Cleanup;
    /** Let this package's threads be the origin of a roleplay scene. Requires the `scenes` permission. */
    registerSceneOrigin(provider: SceneOriginProvider): Cleanup;
    /** The older way to add routes, on Fastify. New code uses registerRoutes (Capability API 1.866). */
    registerPrivilegedRoutes(
      routes: import("fastify").FastifyPluginAsync,
      options: { prefix: string },
    ): Promise<Cleanup>;
    /** Run an active route owned by this package as trusted server work. */
    runInternalRoute?: (options: InjectOptions | string) => Promise<InjectResponse>;
  };
};

const HOST_ONLY_SERVICE_PREFIXES = ["agent-runtime:", "mari-actions:"] as const;

async function createCapabilityRuntimeHost(
  app: FastifyInstance,
  packageId: string,
  permissions: readonly string[],
  /** The add-on's name, for the top bar's Working list. */
  workLabel?: string,
): Promise<CapabilityRuntimeHost> {
  const canReadAgentLorebooks = permissions.includes("agent-runtime") && permissions.includes("chat-read");
  const agents = app.db ? createAgentsStorage(app.db) : null;
  const config = await agents?.getByType(packageId);
  const embeddings = app.db
    ? await createConfiguredCapabilityEmbeddingHost(app.db, config?.connectionId)
    : createCapabilityEmbeddingHost();
  return Object.freeze({
    capabilityApi: supportedCapabilityApi,
    embeddings,
    async resolveEmbeddings() {
      const config = await agents?.getByType(packageId);
      return app.db
        ? createConfiguredCapabilityEmbeddingHost(app.db, config?.connectionId)
        : createCapabilityEmbeddingHost();
    },
    async embeddingsFor(connectionId: string | null) {
      // A package written in plain JavaScript may pass undefined for "no connection".
      if (connectionId === null || connectionId === undefined) return createCapabilityEmbeddingHost();
      return app.db ? createConnectionCapabilityEmbeddingHost(app.db, connectionId) : null;
    },
    async getAgentConfig() {
      const config = await agents?.getByType(packageId);
      return config ? { connectionId: config.connectionId, settings: parseAgentSettingsRecord(config.settings) } : null;
    },
    async resolveAgentLorebookEntries(options: { chatId: string; signal?: AbortSignal }) {
      if (!canReadAgentLorebooks) {
        throw new Error("Resolving an agent reference lorebook requires agent-runtime and chat-read permissions.");
      }
      return resolvePackageAgentLorebookEntries(app.db, packageId, {
        chatId: options.chatId,
        signal: options.signal,
      });
    },
    isDebugAgentsEnabled,
    json: Object.freeze({ parseJsonish: parseGameJsonish }),
    languageModels: createCapabilityLanguageModelHost(app.db, workLabel),
    integrations: createCapabilityIntegrationHost(permissions, app.db, workLabel),
    logger: Object.freeze({
      debug: (message: string, ...args: CapabilityRuntimeLogArgument[]) =>
        Reflect.apply(logger.debug, logger, [message, ...args]),
      info: (message: string, ...args: CapabilityRuntimeLogArgument[]) =>
        Reflect.apply(logger.info, logger, [message, ...args]),
      warn: (message: string, ...args: CapabilityRuntimeLogArgument[]) =>
        Reflect.apply(logger.warn, logger, [message, ...args]),
      error: (error: unknown, message: string, ...args: CapabilityRuntimeLogArgument[]) =>
        Reflect.apply(logger.error, logger, [error, message, ...args]),
      debugOverride: (overrideEnabled: boolean, message: string, ...args: CapabilityRuntimeLogArgument[]) =>
        logDebugOverride(overrideEnabled, message, ...args),
      isLevelEnabled: (level: "trace" | "debug" | "info" | "warn" | "error" | "fatal") => logger.isLevelEnabled(level),
    }),
    achievements: createCapabilityAchievementHost(app.db, packageId, permissions),
    decisions: createCapabilityDecisionHost(app.db),
    persistence: createCapabilityPersistenceHost(app.db, permissions),
    resources: createCapabilityResourceHost(app.db, permissions),
    sprites: createCapabilitySpriteHost(app.db),
    wardrobe: createCapabilityWardrobeHost(app.db, permissions),
    services: Object.freeze({
      // Agent runtime hooks, Mari actions and services registered with `hostOnly` are read only by the Engine
      // itself, so a package can't call another package's hooks through this lookup.
      get: <T>(key: string) =>
        HOST_ONLY_SERVICE_PREFIXES.some((prefix) => key.startsWith(prefix)) || isHostOnlyCapabilityService(key)
          ? null
          : getCapabilityService<T>(key),
    }),
    commands: Object.freeze({
      parse: (content: string) => parseCapabilityConversationCommands(content),
      strip: (content: string) => stripCapabilityConversationCommands(content),
      instructions: () => listCapabilityConversationCommandInstructions(),
    }),
  });
}
type CapabilityModule = {
  activate?: (context: CapabilityActivationContext) => void | Cleanup | Promise<void | Cleanup>;
  selfCheck?: (context: CapabilityActivationContext) => void | Promise<void>;
};

export function prepareCapabilityRuntimeEnvironment(dataDir = DATA_DIR, envFile = getEnvFilePath()): void {
  // Downloaded runtimes bundle Engine utilities and evaluate them before
  // activate(context). Give those bundles the host's absolute resolved paths:
  // a relative DATA_DIR would resolve beside the nested server.mjs, and without
  // MARINARA_ENV_FILE their runtime-config looks for (and creates) .env two
  // folders above the data folder, "/" for a short DATA_DIR (Pasta-Devs/Marinara-Agents#2036). A bundle also loads that
  // .env into this process's environment, where it adds what is not set, so what a server keeps from its start
  // (START_KEYS in platform/env.ts) has to be set, or a line written since would change it here too (#11270).
  process.env.DATA_DIR = dataDir;
  process.env.MARINARA_ENV_FILE = envFile;
  process.env.FILE_STORAGE_DIR = getFileStorageDir();
  process.env.MARINARA_PACKAGED_APP ??= "false";
}

async function runCleanups(cleanups: Cleanup[]): Promise<void> {
  let firstError: unknown;
  for (const cleanup of cleanups.splice(0).reverse()) {
    try {
      await withDeadline(cleanup(), "Capability cleanup", 8000);
    } catch (error) {
      firstError ??= error;
    }
  }
  if (firstError) throw firstError;
}

/**
 * How long one package may take to start. Long, because reading a large package table for the first time
 * counts too, and the other packages start beside a slow one anyway.
 */
export const CAPABILITY_START_TIMEOUT_MS = 15 * 60_000;
/** How long the package that is starting may still take once the server is shutting down. */
const CAPABILITY_STOP_GRACE_MS = 2_000;
/** After this the next package starts beside one that has not finished. */
const CAPABILITY_SLOW_START_MS = 3_000;
const slowStart = () => new Promise<void>((resolve) => void setTimeout(resolve, CAPABILITY_SLOW_START_MS).unref());

class CapabilityStartTimeoutError extends Error {
  constructor() {
    super("Didn't start within 15 minutes. Restart Marinara Engine to try again, or remove the package.");
  }
}
class CapabilityStartStoppedError extends Error {
  constructor() {
    super("Marinara Engine shut down before the package started");
  }
}
export class CapabilityServerStoppingError extends Error {
  readonly statusCode = 503;
  constructor() {
    super("Marinara Engine is shutting down. Try again after it restarts.");
  }
}

function withStartLimit(work: Promise<void>, stopping: AbortSignal): Promise<void> {
  let timer: ReturnType<typeof setTimeout>;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let onStop = () => {};
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new CapabilityStartTimeoutError()), CAPABILITY_START_TIMEOUT_MS);
    onStop = () => (grace = setTimeout(() => reject(new CapabilityStartStoppedError()), CAPABILITY_STOP_GRACE_MS));
    if (stopping.aborted) onStop();
    else stopping.addEventListener("abort", onStop, { once: true });
  });
  return Promise.race([work, limit]).finally(() => {
    clearTimeout(timer);
    clearTimeout(grace);
    stopping.removeEventListener("abort", onStop);
  });
}

// The runtime copies' disk work moved to platform/capability-runtime-snapshots.ts; importers keep this path.
export { sweepCapabilityRuntimeSnapshots };

/** The last activation failure of one package in this process (admin runtime diagnostics). */
export interface CapabilityActivationErrorRecord {
  message: string;
  at: string;
}

class CapabilityModuleRuntime {
  private cleanups = new Map<string, Cleanup>();
  /** Which package brought a turn game. Read while packages start, when its package may not be ready yet. */
  readonly turnGameOwners = new Map<string, string>();
  // Installed packages that start() has not settled yet, ready or failed.
  private starting = new Map<
    string,
    { installed: InstalledCapabilityPackage; settled: Promise<void>; settle: () => void }
  >();
  private queue: Awaited<ReturnType<typeof capabilityPackageManager.runtimePackages>> = [];
  private serverPackageIds = new Set<string>();
  private createPackageApp: CreatePackageApp | undefined;
  private stopping = new AbortController();
  private loading: Promise<void> = Promise.resolve();
  // Last activation failure per package in this process, cleared by the next
  // successful activation. Read-only diagnostics state.
  private activationErrors = new Map<string, CapabilityActivationErrorRecord>();

  /** Read-only view for diagnostics: which package runtimes are live now, and recent activation failures. */
  runtimeState(): { live: string[]; activationErrors: Record<string, CapabilityActivationErrorRecord> } {
    return { live: [...this.cleanups.keys()].sort(), activationErrors: Object.fromEntries(this.activationErrors) };
  }

  startingPackages(): InstalledCapabilityPackage[] {
    return [...this.starting.values()].map((entry) => entry.installed);
  }

  /** Whether the path segment after /api is the id of an installed server package. */
  isServerPackage(id: string): boolean {
    return this.serverPackageIds.has(id);
  }

  get isStopping(): boolean {
    return this.stopping.signal.aborted;
  }

  /** The server is closing: nothing further starts, and whatever waits for a package is refused. */
  beginStop(): void {
    this.stopping.abort();
  }

  /** Resolves when none of these packages (all of them for null) is still starting. Rejects when `signal` aborts. */
  async waitForPackages(packageIds: readonly string[] | null, signal?: AbortSignal): Promise<void> {
    const waiting = [...this.starting].filter(([id]) => !packageIds || packageIds.includes(id));
    if (waiting.length === 0) return;
    // The loop waits for the package that is starting, so that package must never wait for the loop.
    if (isInsideActivation()) {
      throw new InjectDuringRegistrationError("A package cannot wait for packages while it is starting");
    }
    const names = waiting.map(([id]) => id).join(", ");
    logger.info("Waiting for capability packages to start: %s", names);
    const stopping = this.stopping.signal;
    try {
      await untilAborted(
        Promise.all(waiting.map(([, entry]) => entry.settled)),
        signal ? AbortSignal.any([signal, stopping]) : stopping,
      );
    } catch (error) {
      if (stopping.aborted && !signal?.aborted) throw new CapabilityServerStoppingError();
      throw error;
    }
    logger.info("Continuing, capability packages have finished starting: %s", names);
  }

  private settleStarting(packageId: string): void {
    capabilityPackageManager.startingIds.delete(packageId);
    this.starting.get(packageId)?.settle();
    this.starting.delete(packageId);
  }

  /**
   * Marks every server package as starting, so nothing reads the last run's "ready". `createPackageApp` means
   * the server listens before the packages load: each gets its own Fastify instance, and those a chat can
   * wait for go first.
   */
  async prepare(createPackageApp?: CreatePackageApp): Promise<void> {
    this.createPackageApp = createPackageApp;
    this.stopping = new AbortController();
    await sweepCapabilityRuntimeSnapshots(dataPath(DATA_DIR, "capabilityRuntimeSnapshots"));
    // Bundled package modules execute before activate(context), so give their
    // shared Engine utilities the host's already-resolved data root up front.
    // Without this, a package can derive DATA_DIR from its nested server.mjs
    // location and fail to see host-owned models and storage.
    prepareCapabilityRuntimeEnvironment();
    await linkCapabilityRuntimeDependencies();
    const runtimePackages = await capabilityPackageManager.runtimePackages();
    const late = ({ installed }: (typeof runtimePackages)[number]) =>
      Number(!installed.manifest.permissions?.includes("agent-runtime"));
    this.queue = createPackageApp ? runtimePackages.sort((a, b) => late(a) - late(b)) : runtimePackages;
    this.serverPackageIds = new Set(this.queue.map(({ installed }) => installed.id));
    for (const { installed } of this.queue) {
      capabilityPackageManager.markRuntimeReadiness(installed.id, "pending");
      capabilityPackageManager.startingIds.add(installed.id);
      let settle = () => {};
      const settled = new Promise<void>((resolve) => (settle = resolve));
      this.starting.set(installed.id, { installed, settled, settle });
    }
  }

  /** Starts the prepared packages one after another. `settled` runs after each one, before its waiters go on. */
  load(app: FastifyInstance, settled?: () => Promise<void>): Promise<void> {
    this.loading = this.loadPrepared(app, settled);
    return this.loading;
  }

  private async loadPrepared(app: FastifyInstance, settled?: () => Promise<void>): Promise<void> {
    const began = performance.now();
    const running: Promise<void>[] = [];
    const startNext = async (runtimePackage: (typeof this.queue)[number]) => {
      const { id } = runtimePackage.installed;
      try {
        await this.activateOne(app, runtimePackage, true, false, false);
      } catch (error) {
        // Its rollback or saving its error failed. The other packages still start.
        logger.error(error, "Could not recover capability package %s", id);
        capabilityPackageManager.markRuntimeReadiness(id, "error", errorMessage(error));
      }
      // Requests are answered between two packages.
      await new Promise((resolve) => setImmediate(resolve));
      if (this.isStopping) return;
      capabilityPackageManager.startingIds.delete(id);
      try {
        await settled?.();
      } catch (error) {
        logger.warn(error, "Could not refresh the Engine after capability package %s started", id);
      }
      this.settleStarting(id);
    };
    try {
      for (const runtimePackage of this.queue) {
        if (this.isStopping) return;
        const current = startNext(runtimePackage);
        running.push(current);
        // Once the server listens, a package that waits for something does not hold up the others for long.
        await (this.createPackageApp ? Promise.race([current, slowStart()]) : current);
      }
      await Promise.all(running);
    } finally {
      await Promise.allSettled(running);
      // A start that threw leaves nothing to wait for. One that is shutting down refuses its waiters instead.
      if (!this.isStopping) for (const packageId of [...this.starting.keys()]) this.settleStarting(packageId);
      // One write for all that started, and none when every package ended as installed.json already says.
      await capabilityPackageManager.saveRuntimeStates();
    }
    await capabilityPackageManager.pruneVersions();
    if (this.queue.length > 0) {
      logger.info("Capability packages loaded in %d ms", Math.round(performance.now() - began));
    }
  }

  async start(app: FastifyInstance): Promise<void> {
    await this.prepare();
    await this.load(app);
  }

  private async activateOne(
    app: FastifyInstance,
    runtimePackage: Awaited<ReturnType<typeof capabilityPackageManager.runtimePackages>>[number],
    allowRollback: boolean,
    throwOnFailure: boolean,
    // False for start(), which writes what all of its packages changed at its end.
    saveWhenReady: boolean,
  ): Promise<void> {
    const { installed } = runtimePackage;
    const registeredCleanups: Cleanup[] = [];
    const toolCleanups: Array<() => void> = [];
    const achievementCleanups: Array<() => void> = [];
    // The prompt contributor and lorebook claims, released together and before package cleanup is awaited: a
    // package shutting down must not keep books hidden from the scan, nor inject them once they are back.
    const promptCleanups: Array<() => void> = [];
    let moduleCleanup: Cleanup | undefined;
    // A package can keep hold of the activation context and call back into it later. Once this
    // activation has been torn down, those calls must not reach the host: a tool registered after
    // cleanup belongs to a package that is no longer running, and a re-activated package would have
    // its live tool replaced by the dead runtime's.
    let activationLive = true;
    let packageApp: FastifyInstance | undefined;
    // Runs last of the cleanups, so first in the list, which is worked off from its end.
    registeredCleanups.push(async () => packageApp?.close());
    try {
      capabilityPackageManager.markRuntimeReadiness(installed.id, "pending");
      const blockReason = capabilityPackageManager.runtimeBlockReason(installed);
      if (blockReason) throw new Error(blockReason);
      const startPackage = async () => {
        const verified = await capabilityPackageManager.verifiedRuntimeFiles(installed);
        const runtimeSnapshot = await createVerifiedRuntimeSnapshot(installed, verified);
        // Given up on while its files were checked: the cleanups have already run.
        if (!activationLive) return void (await runtimeSnapshot.cleanup());
        registeredCleanups.push(runtimeSnapshot.cleanup);
        const module = (await importRuntimeEntrypoint(runtimeSnapshot.entrypoint)) as CapabilityModule;
        if (typeof module.activate !== "function") throw new Error("Server entrypoint must export activate(context)");
        const trackCleanup = (cleanup: Cleanup) => {
          // A package that was given up on, or torn down, keeps nothing it registers afterwards.
          if (!activationLive) {
            void cleanup();
            throw new Error(`Capability package ${installed.id} cannot register after its activation ended`);
          }
          let called = false;
          const guardedCleanup = () => {
            if (called) return;
            called = true;
            return cleanup();
          };
          registeredCleanups.push(guardedCleanup);
          return guardedCleanup;
        };
        // A route registered after teardown would turn its slot back on with nothing left to turn it off.
        const trackRoutes = async (register: () => Promise<() => void>) => {
          const ended = () =>
            new Error(`Capability package ${installed.id} cannot register routes after its activation ended`);
          if (!activationLive) throw ended();
          const release = await register();
          if (!activationLive) {
            release();
            throw ended();
          }
          return trackCleanup(release);
        };
        packageApp = await this.createPackageApp?.();
        const host = packageApp ?? app;
        const context: CapabilityActivationContext = {
          app: host,
          dataDir: DATA_DIR,
          package: installed,
          api: {
            runtime: await createCapabilityRuntimeHost(
              host,
              installed.id,
              installed.manifest.permissions ?? [],
              installed.manifest.name,
            ),
            files: createCapabilityPackageFiles(installed, DATA_DIR, () => capabilityPackageManager.installed()),
            media: createCapabilityMedia(installed.id, installed.manifest.permissions ?? []),
            registerRoutes: (routes, options) =>
              trackRoutes(() => registerCapabilityWebRoutes(host, installed, routes, options)),
            registerTurnGameEngine: (engine) => {
              const cleanup = trackCleanup(registerTurnGameEngine(engine));
              this.turnGameOwners.set(engine.gameType, installed.id);
              return cleanup;
            },
            registerConversationCommand: (registration) => {
              if (registration.handler && !installed.manifest.permissions?.includes("conversation-actions")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "conversation-actions" permission to handle model actions`,
                );
              }
              return trackCleanup(registerCapabilityConversationCommand(registration));
            },
            registerService: (key, service, options) => {
              assertCapabilityAgentRuntimeServiceRegistration(installed.id, installed.manifest.permissions ?? [], key);
              assertCapabilityMariActionsServiceRegistration(installed.id, installed.manifest.permissions ?? [], key);
              return trackCleanup(registerCapabilityService(key, service, options));
            },
            // Gated on the permission the manifest already declares, so a package can't reach the prompt
            // without asking for it up front. Contract in capability-prompt-context.service.ts.
            registerPromptContext: (contributor, options) => {
              if (!installed.manifest.permissions?.includes("prompt-context")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "prompt-context" permission to contribute prompt context`,
                );
              }
              // Registered after teardown released the claims, it would inject lore the native scan also restores.
              if (!activationLive) {
                throw new Error(
                  `Capability package ${installed.id} cannot contribute prompt context after its activation ended`,
                );
              }
              const release = trackCleanup(registerCapabilityPromptContext(installed.id, contributor, options));
              promptCleanups.push(() => void release());
              return release;
            },
            // Claims change what the Engine injects, so they ride on the same permission as prompt context.
            // Contract in capability-lorebook-claims.service.ts.
            registerLorebookProvider: (handler, options) => {
              if (!installed.manifest.permissions?.includes("prompt-context")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "prompt-context" permission to provide lorebooks`,
                );
              }
              // The handler receives the chat's message text (`scanMessages`), so it needs the chat-read permission too.
              if (!installed.manifest.permissions?.includes("chat-read")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "chat-read" permission to provide lorebooks`,
                );
              }
              if (!activationLive) {
                throw new Error(
                  `Capability package ${installed.id} cannot provide lorebooks after its activation ended`,
                );
              }
              const release = trackCleanup(
                registerCapabilityLorebookProvider({
                  packageId: installed.id,
                  version: installed.manifest.version,
                  handler,
                  timeoutMs: options?.timeoutMs,
                }),
              );
              // Teardown releases it with the claims, before the module cleanup wait.
              promptCleanups.push(() => void release());
              return release;
            },
            registerLorebookClaims: (resolver) => {
              if (!installed.manifest.permissions?.includes("prompt-context")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "prompt-context" permission to claim lorebooks`,
                );
              }
              // A stale claim would keep hiding books from the scan with no package left to inject them.
              if (!activationLive) {
                throw new Error(`Capability package ${installed.id} cannot claim lorebooks after its activation ended`);
              }
              const release = trackCleanup(
                registerCapabilityLorebookClaims(installed.id, resolver, installed.manifest.name),
              );
              promptCleanups.push(() => void release());
              return release;
            },
            registerTool: (registration) => {
              if (!installed.manifest.permissions?.includes("tools")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "tools" permission to register a tool`,
                );
              }
              if (!activationLive) {
                throw new Error(`Capability package ${installed.id} cannot register a tool after its activation ended`);
              }
              const release = registerCapabilityTool(installed.id, registration);
              toolCleanups.push(release);
              return trackCleanup(release);
            },
            registerSceneOrigin: (provider) => {
              if (!installed.manifest.permissions?.includes("scenes")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "scenes" permission to be a scene origin`,
                );
              }
              // It would replace the provider of the activation that took over.
              if (!activationLive) {
                throw new Error(
                  `Capability package ${installed.id} cannot be a scene origin after its activation ended`,
                );
              }
              return trackCleanup(registerCapabilitySceneOrigin(installed.id, provider));
            },
            registerAchievements: (achievements) => {
              if (!installed.manifest.permissions?.includes("achievements")) {
                throw new Error(
                  `Capability package ${installed.id} must declare the "achievements" permission to register achievements`,
                );
              }
              if (!activationLive) {
                throw new Error(
                  `Capability package ${installed.id} cannot register achievements after its activation ended`,
                );
              }
              const release = registerCapabilityAchievements(
                {
                  packageId: installed.id,
                  packageName: installed.manifest.name,
                  packageVersion: installed.version,
                },
                achievements,
              );
              achievementCleanups.push(release);
              return trackCleanup(release);
            },
            registerPrivilegedRoutes: (routes, options) =>
              trackRoutes(() => registerCapabilityPrivilegedRoutes(host, installed, routes, options)),
            runInternalRoute: (options) => runCapabilityInternalRoute(host, installed.id, options),
          },
        };
        // Given up on while it was imported: it must not run migrations now.
        if (!activationLive) return void (await packageApp?.close());
        // A package that awaits runInternalRoute here during startup gets an error at once instead of hanging startup.
        const activate = module.activate;
        const cleanup = await activate.call(module, context);
        if (typeof cleanup === "function") {
          if (activationLive) moduleCleanup = cleanup;
          else return void (await cleanup());
        }
        if (!activationLive) return;
        capabilityPackageManager.markRuntimeReadiness(installed.id, "registered");
        await module.selfCheck?.(context);
        if (!activationLive || !packageApp) return;
        await packageApp.ready();
        if (!activationLive) return;
        openCapabilityRoutes(app, installed.id, packageApp);
      };
      // From the import on: an inject() or a package wait made while starting fails at once, never waits for itself.
      await withStartLimit(failInjectFastDuring(startPackage), this.stopping.signal);
      capabilityPackageManager.markRuntimeStatus(installed.id, "active");
      capabilityPackageManager.markRuntimeReadiness(installed.id, "ready");
      if (saveWhenReady) await capabilityPackageManager.saveRuntimeStates();
      this.cleanups.set(installed.id, async () => {
        // A module cleanup that throws must not strand the host-side registrations. A tool left in
        // the registry would be offered to a model whose package is no longer there to answer it,
        // so tracked cleanups and the tool release run either way and the first error is rethrown.
        activationLive = false;
        closeCapabilityRoutes(app, installed.id, packageApp);
        // Release only this activation's tools before awaiting package cleanup. An old
        // teardown cannot delete replacements registered by a concurrent activation.
        for (const release of toolCleanups.splice(0)) release();
        for (const release of achievementCleanups.splice(0)) release();
        for (const release of promptCleanups.splice(0)) release();
        try {
          if (moduleCleanup) await withDeadline(moduleCleanup(), "Capability module cleanup", 8000);
        } finally {
          await runCleanups(registeredCleanups);
        }
      });
      this.activationErrors.delete(installed.id);
      logger.info("Activated and verified capability package %s@%s", installed.id, installed.version);
    } catch (error) {
      const hostLifecycleError = isHostLifecycleActivationError(error);
      // A phone (#11270) refuses a package that brings no server file for phones, and a feature it does not have. The
      // host lacks it, as it can lack a dependency, and the package keeps its version.
      const refusedOnDevice = error instanceof NotAvailableOnDeviceError;
      const hostDependencyError = refusedOnDevice || error instanceof CapabilityHostDependencyError;
      if (error instanceof CapabilityStartStoppedError) {
        logger.info("Capability package %s was still starting at shutdown", installed.id);
      } else if (error instanceof CapabilityStartTimeoutError) {
        logger.warn("Capability package %s@%s %s", installed.id, installed.version, error.message);
      } else if (refusedOnDevice) {
        logger.info(
          "Capability package %s@%s keeps its version; its server code does not run here: %s",
          installed.id,
          installed.version,
          error.message,
        );
      } else if (hostDependencyError) {
        logger.warn(
          error,
          "Capability package %s@%s could not load Engine dependencies; its version is unchanged and activation will be retried on the next start",
          installed.id,
          installed.version,
        );
      } else if (hostLifecycleError) {
        // Not the package's fault and retried on the next start: one warning instead of an error.
        logger.warn(
          error,
          "Capability package %s@%s was not activated because %s; it will be retried on the next start",
          installed.id,
          installed.version,
          (error as Error).name === "StorageWriterLeaseError"
            ? "the server is stopping"
            : "the server finished starting too early",
        );
      } else {
        logger.error(error, "Failed to activate capability package %s@%s", installed.id, installed.version);
      }
      this.activationErrors.set(installed.id, {
        message: error instanceof Error ? error.message : String(error),
        at: new Date().toISOString(),
      });
      activationLive = false;
      closeCapabilityRoutes(app, installed.id, packageApp);
      for (const release of toolCleanups.splice(0)) release();
      for (const release of achievementCleanups.splice(0)) release();
      for (const release of promptCleanups.splice(0)) release();
      try {
        try {
          if (moduleCleanup) await withDeadline(moduleCleanup(), "Capability module cleanup", 8000);
        } finally {
          await runCleanups(registeredCleanups);
        }
      } catch (cleanupError) {
        logger.warn(cleanupError, "Capability package %s cleanup failed after activation error", installed.id);
      }
      if (error instanceof CapabilityStartStoppedError) return;
      if (error instanceof CapabilityStartTimeoutError) {
        // Shown to the user for this run. The status stays, so the next start tries again.
        capabilityPackageManager.markRuntimeReadiness(installed.id, "error", error.message);
        if (throwOnFailure) throw error;
        return;
      }
      if (hostLifecycleError || hostDependencyError) {
        // A host failure cannot be repaired by changing package versions. Retry the requested version next start.
        if (throwOnFailure) throw error;
        return;
      }
      const previous = allowRollback ? await capabilityPackageManager.rollbackRuntime(installed.id) : null;
      if (previous) {
        logger.warn("Rolling capability package %s back to %s", installed.id, previous.installed.version);
        await this.activateOne(app, previous, false, false, saveWhenReady);
        if (throwOnFailure) {
          throw new Error(
            `Could not activate ${installed.id}@${installed.version}; restored ${previous.installed.version}`,
            { cause: error },
          );
        }
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      capabilityPackageManager.markRuntimeStatus(installed.id, "error", message);
      capabilityPackageManager.markRuntimeReadiness(installed.id, "error", message);
      // Written now, since the Engine can stop before the rest of the start is done.
      await capabilityPackageManager.saveRuntimeStates();
      if (throwOnFailure) throw error;
    }
  }

  async activatePackage(app: FastifyInstance, packageId: string): Promise<InstalledCapabilityPackage> {
    prepareCapabilityRuntimeEnvironment();
    await linkCapabilityRuntimeDependencies();
    const runtimePackage = (await capabilityPackageManager.runtimePackages()).find(
      ({ installed }) => installed.id === packageId,
    );
    if (!runtimePackage) throw new Error(`Installed capability package ${packageId} has no server runtime`);
    await this.deactivatePackage(packageId);
    try {
      await this.activateOne(app, runtimePackage, true, true, true);
    } finally {
      // What a package that did not start has marked, such as one a phone refuses.
      await capabilityPackageManager.saveRuntimeStates();
    }
    await capabilityPackageManager.pruneVersions(packageId);
    const installed = (await capabilityPackageManager.installed()).find((item) => item.id === packageId);
    if (!installed) throw new Error(`Capability package ${packageId} disappeared during activation`);
    return installed;
  }

  async deactivatePackage(packageId: string): Promise<void> {
    const cleanup = this.cleanups.get(packageId);
    if (!cleanup) return;
    this.cleanups.delete(packageId);
    try {
      await cleanup();
    } catch (error) {
      logger.warn(error, "Capability package %s cleanup failed during deactivation", packageId);
    }
    logger.info("Deactivated capability package %s", packageId);
  }

  async stop(): Promise<void> {
    this.beginStop();
    await this.loading.catch(() => undefined);
    for (const [packageId, cleanup] of [...this.cleanups.entries()].reverse()) {
      this.cleanups.delete(packageId);
      try {
        await cleanup();
      } catch (error) {
        logger.warn(error, "Capability package cleanup failed");
      }
    }
  }
}

export const capabilityModuleRuntime = new CapabilityModuleRuntime();
