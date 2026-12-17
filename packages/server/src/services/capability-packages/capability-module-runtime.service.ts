import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { chmod, lstat, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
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
import { getEnvFilePath, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { parseGameJsonish } from "../game/jsonish.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { capabilityPackageManager, normalizeArchivePath } from "./package-manager.service.js";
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
import {
  CapabilityHostDependencyError,
  linkCapabilityNativeDependencies,
  linkCapabilityPackageDependencies,
  linkCapabilitySnapshotDependencies,
} from "./capability-native-dependencies.service.js";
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
  /** The older way to keep files. New code uses api.files (Capability API 1.866). */
  dataDir: string;
  package: InstalledCapabilityPackage;
  api: {
    runtime: CapabilityRuntimeHost;
    /** Capability API 1.866. This package's own folder in the data folder. Requires the `storage` permission. */
    files: CapabilityPackageFiles;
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
  // folders above the data folder, "/" for a short DATA_DIR (Pasta-Devs/Marinara-Agents#2036).
  process.env.DATA_DIR = dataDir;
  process.env.MARINARA_ENV_FILE = envFile;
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

/** The last activation failure of one package in this process (admin runtime diagnostics). */
export interface CapabilityActivationErrorRecord {
  message: string;
  at: string;
}

/** Bytes of the regular files under a path. Links are counted as nothing and never followed. */
async function treeBytes(path: string): Promise<number> {
  const stats = await lstat(path);
  if (!stats.isDirectory()) return stats.isFile() ? stats.size : 0;
  let total = 0;
  for (const name of await readdir(path)) total += await treeBytes(join(path, name));
  return total;
}

/** Runtime copies are written read-only (0400), which Windows refuses to delete. Links are skipped, so nothing
 *  outside the copy changes. */
async function makeTreeWritable(path: string): Promise<void> {
  const stats = await lstat(path);
  if (stats.isSymbolicLink()) return;
  if (!stats.isDirectory()) return chmod(path, 0o600);
  await chmod(path, 0o700);
  for (const name of await readdir(path)) await makeTreeWritable(join(path, name));
}

async function removeRuntimeSnapshot(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true });
  } catch {
    // EPERM or EACCES on Windows and for read-only folders; some Node versions report the latter as ENOTEMPTY.
    await makeTreeWritable(path);
    await rm(path, { recursive: true, force: true });
  }
}

/**
 * Deletes every runtime copy in `snapshotsRoot` except the shared `node_modules` links. A copy lives only as long as
 * the process that made it, and a crash or a kill skips its cleanup, so at startup none of them can be in use. Only
 * `start()` calls this, and it runs after storage.open took the writer lease: a second Engine on the same data folder
 * stops there and never reaches a running Engine's copies. Never throws.
 */
export async function sweepCapabilityRuntimeSnapshots(
  snapshotsRoot: string,
): Promise<{ removed: number; bytes: number }> {
  let names: string[];
  try {
    names = await readdir(snapshotsRoot);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn(error, "Could not read the package runtime copies in %s", snapshotsRoot);
    }
    return { removed: 0, bytes: 0 };
  }
  let removed = 0;
  let bytes = 0;
  for (const name of names) {
    if (name === "node_modules") continue;
    const path = join(snapshotsRoot, name);
    try {
      const size = await treeBytes(path).catch(() => 0);
      await removeRuntimeSnapshot(path);
      removed += 1;
      bytes += size;
    } catch (error) {
      logger.warn(error, "Could not remove the old package runtime copy %s", path);
    }
  }
  if (removed > 0) {
    logger.info("Removed %d old package runtime copies (%s MB)", removed, (bytes / 1e6).toFixed(1));
  }
  return { removed, bytes };
}

class CapabilityModuleRuntime {
  private cleanups = new Map<string, Cleanup>();
  // Last activation failure per package in this process, cleared by the next
  // successful activation. Read-only diagnostics state.
  private activationErrors = new Map<string, CapabilityActivationErrorRecord>();

  /** Read-only view for diagnostics: which package runtimes are live now, and recent activation failures. */
  runtimeState(): { live: string[]; activationErrors: Record<string, CapabilityActivationErrorRecord> } {
    return { live: [...this.cleanups.keys()].sort(), activationErrors: Object.fromEntries(this.activationErrors) };
  }

  async start(app: FastifyInstance): Promise<void> {
    await sweepCapabilityRuntimeSnapshots(dataPath(DATA_DIR, "capabilityRuntimeSnapshots"));
    // Bundled package modules execute before activate(context), so give their
    // shared Engine utilities the host's already-resolved data root up front.
    // Without this, a package can derive DATA_DIR from its nested server.mjs
    // location and fail to see host-owned models and storage.
    prepareCapabilityRuntimeEnvironment();
    await this.ensureModuleResolution();
    for (const runtimePackage of await capabilityPackageManager.runtimePackages()) {
      await this.activateOne(app, runtimePackage, true, false);
    }
    await capabilityPackageManager.pruneVersions();
  }

  private async ensureModuleResolution(): Promise<void> {
    try {
      await linkCapabilityNativeDependencies(dataPath(DATA_DIR, "capabilityRuntimeSnapshots"));
    } catch (error) {
      logger.warn(error, "Could not link native package runtime dependencies");
    }
    await linkCapabilityPackageDependencies(
      dataPath(DATA_DIR, "capabilityPackages"),
      resolve(dirname(fileURLToPath(import.meta.url)), "../../../node_modules"),
    );
  }

  private async createVerifiedRuntimeSnapshot(
    installed: InstalledCapabilityPackage,
    verified: Awaited<ReturnType<typeof capabilityPackageManager.verifiedRuntimeFiles>>,
  ) {
    const snapshotsRoot = dataPath(DATA_DIR, "capabilityRuntimeSnapshots");
    const root = join(snapshotsRoot, `${installed.id}-${installed.version}-${crypto.randomUUID()}`);
    const clientEntrypoint = installed.manifest.entrypoints.client
      ? normalizeArchivePath(installed.manifest.entrypoints.client)
      : null;
    await mkdir(snapshotsRoot, { recursive: true, mode: 0o700 });
    await mkdir(root, { mode: 0o700 });
    try {
      for (const [relativePath, data] of verified.files) {
        // The server never loads the browser bundle, about half of a copy's bytes. Every other file is copied:
        // a package server may read its own assets (Quartermaster reads icons/ beside server.mjs).
        if (relativePath === clientEntrypoint && relativePath !== verified.entrypoint) continue;
        const output = join(root, relativePath);
        await mkdir(dirname(output), { recursive: true, mode: 0o700 });
        await writeFile(output, data, { flag: "wx", mode: 0o400 });
      }
      await writeFile(join(root, "manifest.json"), JSON.stringify(installed.manifest), { flag: "wx", mode: 0o400 });
      if (!existsSync(join(root, "node_modules"))) {
        await linkCapabilitySnapshotDependencies(
          root,
          resolve(dirname(fileURLToPath(import.meta.url)), "../../../node_modules"),
        );
      }
      return {
        entrypoint: join(root, verified.entrypoint),
        cleanup: () => removeRuntimeSnapshot(root),
      };
    } catch (error) {
      try {
        await removeRuntimeSnapshot(root);
      } catch (cleanupError) {
        logger.warn(cleanupError, "Could not remove failed package runtime snapshot %s", root);
      }
      throw error;
    }
  }

  private async activateOne(
    app: FastifyInstance,
    runtimePackage: Awaited<ReturnType<typeof capabilityPackageManager.runtimePackages>>[number],
    allowRollback: boolean,
    throwOnFailure: boolean,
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
      await capabilityPackageManager.markRuntimeReadiness(installed.id, "pending");
      const blockReason = capabilityPackageManager.runtimeBlockReason(installed);
      if (blockReason) throw new Error(blockReason);
      const verified = await capabilityPackageManager.verifiedRuntimeFiles(installed);
      const runtimeSnapshot = await this.createVerifiedRuntimeSnapshot(installed, verified);
      registeredCleanups.push(runtimeSnapshot.cleanup);
      const module = (await import(pathToFileURL(runtimeSnapshot.entrypoint).href)) as CapabilityModule;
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
      await capabilityPackageManager.markRuntimeReadiness(installed.id, "registered");
      await failInjectFastDuring(() => module.selfCheck?.(context));
      await capabilityPackageManager.markRuntimeStatus(installed.id, "active");
      await capabilityPackageManager.markRuntimeReadiness(installed.id, "ready");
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
      const hostDependencyError = error instanceof CapabilityHostDependencyError;
      if (hostDependencyError) {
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
        await this.activateOne(app, previous, false, false);
        if (throwOnFailure) {
          throw new Error(
            `Could not activate ${installed.id}@${installed.version}; restored ${previous.installed.version}`,
            { cause: error },
          );
        }
        return;
      }
      await capabilityPackageManager.markRuntimeStatus(
        installed.id,
        "error",
        error instanceof Error ? error.message : String(error),
      );
      await capabilityPackageManager.markRuntimeReadiness(
        installed.id,
        "error",
        error instanceof Error ? error.message : String(error),
      );
      if (throwOnFailure) throw error;
    }
  }

  async activatePackage(app: FastifyInstance, packageId: string): Promise<InstalledCapabilityPackage> {
    prepareCapabilityRuntimeEnvironment();
    await this.ensureModuleResolution();
    const runtimePackage = (await capabilityPackageManager.runtimePackages()).find(
      ({ installed }) => installed.id === packageId,
    );
    if (!runtimePackage) throw new Error(`Installed capability package ${packageId} has no server runtime`);
    await this.deactivatePackage(packageId);
    await this.activateOne(app, runtimePackage, true, true);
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
