import type { FastifyInstance, InjectOptions, LightMyRequestResponse as InjectResponse } from "fastify";
import {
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
import { failInjectFastDuring } from "../../lib/fastify-inject-gate.js";

/**
 * Errors raised by the host's own Fastify lifecycle (the app was booted or started listening before registration
 * finished) say nothing about the package. Rolling the package back or persisting "error" for them would disable a
 * healthy package on every later boot, so activation leaves its installed version and status untouched and the next
 * start retries it.
 */
export function isHostLifecycleActivationError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "FST_ERR_INSTANCE_ALREADY_LISTENING" || code === "AVV_ERR_ROOT_PLG_BOOTED") return true;
  const message = error instanceof Error ? error.message : String(error);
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
    languageModels: createCapabilityLanguageModelHost(app.db),
    integrations: createCapabilityIntegrationHost(permissions, app.db),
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

// The runtime copies' disk work moved to platform/capability-runtime-snapshots.ts; importers keep this path.
export { sweepCapabilityRuntimeSnapshots };

/** The last activation failure of one package in this process (admin runtime diagnostics). */
export interface CapabilityActivationErrorRecord {
  message: string;
  at: string;
}

class CapabilityModuleRuntime {
  private cleanups = new Map<string, Cleanup>();
  // Installed packages that start() has not settled yet, ready or failed.
  private starting = new Map<
    string,
    { installed: InstalledCapabilityPackage; settled: Promise<void>; settle: () => void }
  >();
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

  /** Resolves when none of these packages (all of them for null) is still starting. Rejects when `signal` aborts. */
  async waitForPackages(packageIds: readonly string[] | null, signal?: AbortSignal): Promise<void> {
    const waiting = [...this.starting].filter(([id]) => !packageIds || packageIds.includes(id));
    if (waiting.length === 0) return;
    const names = waiting.map(([id]) => id).join(", ");
    logger.info("Waiting for capability packages to start: %s", names);
    await untilAborted(Promise.all(waiting.map(([, entry]) => entry.settled)), signal);
    logger.info("Continuing, capability packages have finished starting: %s", names);
  }

  private settleStarting(packageId: string): void {
    this.starting.get(packageId)?.settle();
    this.starting.delete(packageId);
  }

  async start(app: FastifyInstance): Promise<void> {
    await sweepCapabilityRuntimeSnapshots(dataPath(DATA_DIR, "capabilityRuntimeSnapshots"));
    // Bundled package modules execute before activate(context), so give their
    // shared Engine utilities the host's already-resolved data root up front.
    // Without this, a package can derive DATA_DIR from its nested server.mjs
    // location and fail to see host-owned models and storage.
    prepareCapabilityRuntimeEnvironment();
    await linkCapabilityRuntimeDependencies();
    try {
      const runtimePackages = await capabilityPackageManager.runtimePackages();
      // All before the first activation, so the last run's "ready" is never read for a package that has not started.
      for (const { installed } of runtimePackages) {
        capabilityPackageManager.markRuntimeReadiness(installed.id, "pending");
        let settle = () => {};
        const settled = new Promise<void>((resolve) => (settle = resolve));
        this.starting.set(installed.id, { installed, settled, settle });
      }
      for (const runtimePackage of runtimePackages) {
        await this.activateOne(app, runtimePackage, true, false, false);
        this.settleStarting(runtimePackage.installed.id);
      }
    } finally {
      // A start that threw leaves nothing to wait for.
      for (const packageId of [...this.starting.keys()]) this.settleStarting(packageId);
      // One write for all that started, and none when every package ended as installed.json already says.
      await capabilityPackageManager.saveRuntimeStates();
    }
    await capabilityPackageManager.pruneVersions();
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
    try {
      capabilityPackageManager.markRuntimeReadiness(installed.id, "pending");
      const blockReason = capabilityPackageManager.runtimeBlockReason(installed);
      if (blockReason) throw new Error(blockReason);
      const verified = await capabilityPackageManager.verifiedRuntimeFiles(installed);
      const runtimeSnapshot = await createVerifiedRuntimeSnapshot(installed, verified);
      registeredCleanups.push(runtimeSnapshot.cleanup);
      const module = (await importRuntimeEntrypoint(runtimeSnapshot.entrypoint)) as CapabilityModule;
      if (typeof module.activate !== "function") throw new Error("Server entrypoint must export activate(context)");
      const trackCleanup = (cleanup: Cleanup) => {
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
      const context: CapabilityActivationContext = {
        app,
        dataDir: DATA_DIR,
        package: installed,
        api: {
          runtime: await createCapabilityRuntimeHost(app, installed.id, installed.manifest.permissions ?? []),
          files: createCapabilityPackageFiles(installed, DATA_DIR, () => capabilityPackageManager.installed()),
          media: createCapabilityMedia(installed.id, installed.manifest.permissions ?? []),
          registerRoutes: (routes, options) =>
            trackRoutes(() => registerCapabilityWebRoutes(app, installed, routes, options)),
          registerTurnGameEngine: (engine) => trackCleanup(registerTurnGameEngine(engine)),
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
              throw new Error(`Capability package ${installed.id} cannot provide lorebooks after its activation ended`);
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
            trackRoutes(() => registerCapabilityPrivilegedRoutes(app, installed, routes, options)),
          runInternalRoute: (options) => runCapabilityInternalRoute(app, installed.id, options),
        },
      };
      // A package that awaits runInternalRoute here during startup gets an error at once instead of hanging startup.
      const activate = module.activate;
      const cleanup = await failInjectFastDuring(() => activate.call(module, context));
      if (typeof cleanup === "function") moduleCleanup = cleanup;
      capabilityPackageManager.markRuntimeReadiness(installed.id, "registered");
      await failInjectFastDuring(() => module.selfCheck?.(context));
      capabilityPackageManager.markRuntimeStatus(installed.id, "active");
      capabilityPackageManager.markRuntimeReadiness(installed.id, "ready");
      if (saveWhenReady) await capabilityPackageManager.saveRuntimeStates();
      this.cleanups.set(installed.id, async () => {
        // A module cleanup that throws must not strand the host-side registrations. A tool left in
        // the registry would be offered to a model whose package is no longer there to answer it,
        // so tracked cleanups and the tool release run either way and the first error is rethrown.
        activationLive = false;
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
      if (refusedOnDevice) {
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
          "Capability package %s@%s was not activated because the server finished starting too early; it will be retried on the next start",
          installed.id,
          installed.version,
        );
      } else {
        logger.error(error, "Failed to activate capability package %s@%s", installed.id, installed.version);
      }
      this.activationErrors.set(installed.id, {
        message: error instanceof Error ? error.message : String(error),
        at: new Date().toISOString(),
      });
      activationLive = false;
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
