import {
  copyNewFile,
  fileInfo,
  hardLinkFile,
  listFolderEntries,
  makeFolder,
  pathExists,
  removeEmptyFolder,
  removeFile,
  writeFileBytes,
} from "../../platform/files.js";
import { basename, dirname, fileURLToPath, join, relative, resolve } from "../../platform/host-path.js";
import { readWorkspaceText, writeWorkspaceText } from "../../platform/workspace-change-files.js";
import type { FastifyInstance } from "fastify";
import { executeMariDecisionAction, withMariDecisionContext } from "./decision-authoring.js";
import {
  getDataDir,
  getEngineSourceRoot,
  getFileStorageDir,
  getMonorepoRoot,
  getPort,
  getServerProtocol,
} from "../../config/runtime-config.js";
import { getHostCapabilities } from "../../platform/host.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { logger } from "../../lib/logger.js";
import { matchingIndexesWithTimeout } from "../lorebook/regex-timeout.js";
import {
  documentationOverview,
  formatDocumentationRead,
  formatDocumentationSearch,
  readCanonicalDocumentation,
  searchCanonicalDocumentation,
} from "./documentation-tools.js";
import { type MariPermissionsMode } from "@marinara-engine/shared";
import type {
  MariDbCommandResult,
  MariDependencyTarget,
  MariWorkspaceActionResult,
  MariWorkspaceTraceItem,
} from "@marinara-engine/shared";
import { getMariDbService, normalizeAppDataActionName, probeAppDataCall } from "../mari-db/mari-db.service.js";
import { collectArgumentNotes } from "../mari-db/tool-error.js";
import { isMariFlagWord, parseDirectMariArgv } from "./mari-argv.js";
import { executeSourceCli, isSourceMode, isSourceRebuildArgv, refuseWhileAppBuilds } from "./source-mode-cli.js";
import { mariWorkspaceSessionId } from "./mari-session.js";
import {
  elideDataUrls,
  listCapabilityMariActions,
  runCapabilityMariAction,
} from "../capability-packages/capability-mari-actions.service.js";
import {
  detectUnreviewedSensitiveChanges,
  restoreReplacedStoreLinks,
  getWorkspaceShellSandboxStatus,
  killSandboxedProcessTree,
  quarantineByRename,
  quarantineNewRootSecrets,
  snapshotSensitiveWorkspaceFiles,
  spawnWorkspaceSandboxedShell,
  workspaceShellRefusal,
  type SensitiveScanResult,
  type SensitiveWorkspaceSnapshot,
} from "../../platform/workspace-shell-sandbox.js";
import { personalServerExtensionRuntime } from "../extensions/personal-server-extension-runtime.js";
import {
  BUILD_OUTPUT_WRITE_REFUSAL,
  bashCommandTargetsSensitivePath,
  bashCommandWritesBuildOutput,
  INSTALLED_APP_COMMAND_REFUSAL,
  isPackageManagerMutationCommand,
  isPackageStorePath,
  SOURCE_MODE_CHECK_REFUSAL,
  SOURCE_MODE_DEPENDENCY_REFUSAL,
  WorkspaceChangeReviewService,
  workspacePathAccessPolicy,
} from "./workspace-change-review.service.js";

import {
  CODE_CHECK_TIMEOUT_SECONDS,
  COMMAND_FILE_READ_LIMIT,
  COMMAND_OUTPUT_LIMIT,
  DEFAULT_BASH_TIMEOUT_SECONDS,
  APP_DATA_DRY_RUN_SENTINEL,
  LIBRARY_LEFTOVER_HEADER,
  MARI_DRY_RUN_SENTINEL,
  MAX_BASH_TIMEOUT_SECONDS,
  MAX_PARALLEL_READONLY_COMMANDS,
  MAX_WALK_ENTRIES,
  type PromptEventSink,
  READ_BACK_MISMATCH_SENTINEL,
  READ_BACK_VERIFIED_SENTINEL,
  RUNTIME_API_KEY,
  SKIPPED_DIRS,
  STAGED_SENSITIVE_CHANGE_PREFIX,
  type WorkspaceCommandCall,
  type WorkspaceCommandExecution,
  type WorkspaceCommandResult,
  booleanArg,
  buildMariFailedActionResult,
  buildMariWorkspaceActionResult,
  compactMutationResult,
  compactOutput,
  engineLineText,
  formatMariReadTruncation,
  globToRegExp,
  isMariCodeCheckArgv,
  isMutatingWorkspaceCommand,
  isPreviewOnlyAppDataCommand,
  isReadOnlyWorkspaceCommand,
  normalizeSlashPath,
  numberArg,
  packageServiceInput,
  powershellQuote,
  shellEmbedsMariWrite,
  shellQuote,
  stringArg,
  stringifyOutput,
  upsertTraceTool,
  workspaceCommandValidationIssue,
  readStoredMariSkillGate,
} from "./workspace-agent.service.js";
import {
  isWithin,
  prependPathEntry,
  windowsShellCompatibilityIssue,
  workspaceMutationTargetForPath,
  workspacePlaceOf,
} from "../../platform/workspace-paths.js";
import { NotAvailableOnDeviceError } from "../../lib/app-error.js";
import { isRecord } from "../../utils/large-json.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";

// The model writes grep and find patterns, and they run on the server's event loop. One test stops at the first limit
// and one grep or find call at the second, so a pattern that backtracks without end cannot stall the server file after
// file. A grep of this whole repository spends about half a second testing on a laptop.
const PATTERN_TIMEOUT_MS = 1_000;
const PATTERN_BUDGET_MS = 5_000;

/** What one grep or find call has left of PATTERN_BUDGET_MS. */
type PatternBudget = { leftMs: number };

export type WorkspaceRunScope = {
  permissionsMode: MariPermissionsMode;
  manualSilentMutationBlocked: boolean;
  askLatchSilentMutationBlocked: boolean;
  /** The user accepted these exact held calls; the skill gate does not apply to them. */
  acceptedHeldCalls?: boolean;
  decisionContext: { db: FastifyInstance["db"]; chatId: string; userMessageId: string } | null;
};

/**
 * Professor Mari's workspace tool commands. Long-lived state (workspace root, change reviews and
 * the single mutation queue) lives here; run-scoped state is read through `getRun` at call time.
 */
/**
 * Action prefix -> shipped skill. A failed call is the one moment the model already knows which
 * surface it is on, so the error names the handbook instead of leaving it to inference (#7827).
 */
// Prefixes are in normalizeAppDataActionName's form (lowercase, no "-" or "_"), the name mari-db
// dispatches on, so "lorebooks.create" or "home-widget.create" cannot skip the gate.
const SKILL_BY_ACTION_PREFIX: ReadonlyArray<readonly [string, string]> = [
  ["character.onboarding.", "builtin-onboarding"],
  ["character.", "builtin-characters"],
  ["persona.", "builtin-characters"],
  ["lorebook.", "builtin-lorebook"],
  ["preset.", "builtin-presets"],
  ["theme.", "builtin-themes"],
  ["personalextension.", "builtin-extensions"],
  ["homewidget.", "builtin-home-widgets"],
  ["chat.diagnose", "builtin-repair"],
  ["chat.updatemessage", "builtin-repair"],
];

// A `decision:` / `decision_choice:` operand inside `{{#if …}}` or `{{else if …}}`, or a Decision field by
// name. Prose such as `Her decision: "stay"` is not decision work.
const DECISION_CONTENT =
  /\{\{\s*(?:#if|else if)\b[^}]*\bdecision(?:_choice)?:|"(?:decisionStatement|activationQuestion)"/u;

function skillForAction(action: string): string | undefined {
  const key = normalizeAppDataActionName(action);
  return SKILL_BY_ACTION_PREFIX.find(([prefix]) => key.startsWith(prefix))?.[1];
}

// A character-lorebook link is documented in both handbooks, so whichever one was read covers it.
const LINK_ACTIONS = new Set(["lorebook.linkcharacter", "lorebook.unlinkcharacter"]);
const LINK_SKILLS = ["builtin-lorebook", "builtin-characters"];

// onboarding.md tells her to send the card patch with the block, so that handbook covers character.update too.
const CHARACTER_UPDATE_SKILLS = ["builtin-characters", "builtin-onboarding"];

function actionSkillNeeded(action: string, seen: Set<string>): string | undefined {
  if (normalizeAppDataActionName(action) === "character.update" && CHARACTER_UPDATE_SKILLS.some((id) => seen.has(id))) {
    return undefined;
  }
  if (LINK_ACTIONS.has(normalizeAppDataActionName(action)) && LINK_SKILLS.some((id) => seen.has(id))) {
    return undefined;
  }
  return skillForAction(action);
}

/**
 * Every handbook an app_data call works on, for #8391's sticky handbooks: a successful call keeps these
 * active. It over-includes on purpose (character.update counts for both character handbooks, a link for
 * both sides), the same set the gate accepts for that call.
 */
export function handbooksForAction(action: string, args: Record<string, unknown> = {}): string[] {
  const key = normalizeAppDataActionName(action);
  const ids = new Set<string>();
  const skillId = skillForAction(action);
  if (skillId) ids.add(skillId);
  if (key === "character.update") CHARACTER_UPDATE_SKILLS.forEach((id) => ids.add(id));
  if (LINK_ACTIONS.has(key)) LINK_SKILLS.forEach((id) => ids.add(id));
  // The design handbook rides along with the theme one while she works on a theme (two fit the sticky limit).
  if (key.startsWith("theme.")) ids.add("builtin-theme-design");
  if (DECISION_CONTENT.test(JSON.stringify(args))) ids.add("builtin-decisions");
  return [...ids];
}

export function skillHintForFailedAction(action: string): string | null {
  const skillId = action ? skillForAction(action) : undefined;
  if (!skillId) return null;
  const label = skillId.slice("builtin-".length).replace(/-/gu, " ");
  return `Hint: this is the ${label} surface - read skill \`${skillId}\` with skill.get (id: "${skillId}") before retrying; it documents the arguments and this error.`;
}

// The user's switch is the "Read the handbook before the first write" setting, read per call. This
// override is for regressions that script a model around other behaviour: they turn the gate off rather
// than add a skill round to every write; app-data-envelope-errors.regression.ts pins the gate itself.
let skillGateEnabled = true;
export function setSkillGateEnabled(enabled: boolean) {
  skillGateEnabled = enabled;
}

// The mari CLI flags that read a text file (mari-db's parseJsonInput, parseCssInput and resolveJsonInput).
// ponytail: checked on the argv before the CLI runs, so a new file-reading mari flag must join this set. The upgrade
// is to read them through executeCli's resolveReadPath instead, as mari images already reads its image files.
const DIRECT_MARI_TEXT_FILE_FLAGS = new Set(["--json-file", "--file", "--css-file"]);

const DRY_RUN_FOOTER =
  '\n\nNOT SAVED. Nothing changed and the user sees nothing. If the user asked for this change, send this same call again with top-level "apply": true to save it.';
/** `mari` in a longer shell line, whether the text check or the stand-in in the sandbox found it. */
const MARI_IN_SANDBOX_REFUSAL =
  "mari CLI commands cannot run inside the shell sandbox (its network access is denied, so the CLI cannot reach the server). Run the mari command by itself - no ; | && or redirection around it - so it uses the direct runtime, and pass --apply when you want the change saved.";
/** Starts the line that says a shell command left a manifest in a library folder. */
const LIBRARY_LEFTOVER_PREFIX = "Unreviewed sensitive file in a library folder:";
// Guards read these on an output's first line only (see isDryRunResult, the read-back check and the
// bash "Command: " header in isStagedSensitiveMutation).
// Built per call: workspace-agent.service imports this module, so its constants are not set at load.
function leadingSentinel(output: string): string | undefined {
  const sentinel = [
    MARI_DRY_RUN_SENTINEL,
    APP_DATA_DRY_RUN_SENTINEL,
    READ_BACK_VERIFIED_SENTINEL,
    READ_BACK_MISMATCH_SENTINEL,
  ].find((line) => output.startsWith(`${line}\n`));
  if (sentinel || !output.startsWith("Command: ")) return sentinel;
  const end = output.indexOf("\n");
  return end === -1 ? output : output.slice(0, end);
}

function missingApplyMessage(action: string, args: Record<string, unknown>): string {
  const nested = ["patch", "data"].find((key) => isRecord(args[key]) && "apply" in (args[key] as object));
  return `Nothing was saved: ${action} changes existing data, so it needs a top-level "apply". Send this same call again with "apply": true next to "action" to save it${nested ? ` (the "apply" inside "${nested}" is ignored)` : ""}. Send "apply": false only when the user asked for a preview.`;
}

/**
 * The failure hint never fires on a write that succeeds wrongly (a live 12b saved both words of an AND
 * entry as primary keys, no skill read). So the first write, or preview, on a handbook surface in a
 * turn is refused once until its skill is read. `seen` holds the skills read or already gated, and
 * each turn starts it from the handbooks still in <active_handbooks> (#8391); a gated skill passes next time, so a disabled or unreadable skill cannot lock the surface.
 */
export function skillGateRefusal(
  action: string,
  args: Record<string, unknown>,
  seen: Set<string>,
  enabled = true,
): string | null {
  if (!skillGateEnabled || !enabled) return null;
  const command = { id: "skill-gate", name: "app_data" as const, arguments: args };
  if (!isMutatingWorkspaceCommand(command) && !isPreviewOnlyAppDataCommand(command)) return null;
  // Decision content rides on a lorebook or preset write, so the payload, not the action, routes it.
  const skillId = [
    DECISION_CONTENT.test(JSON.stringify(args)) ? "builtin-decisions" : undefined,
    actionSkillNeeded(action, seen),
  ].find((id): id is string => id !== undefined && !seen.has(id));
  if (!skillId) return null;
  seen.add(skillId);
  return `Nothing was saved: read skill \`${skillId}\` first with app_data {"action":"skill.get","id":"${skillId}"}, then send this ${action} again. Its handbook names the fields and the silent traps on this surface; this check runs once per turn.`;
}

export class WorkspaceCommands {
  // #11270: the installed app has no program files (its folder holds the build and every update replaces it), so her
  // workspace there is its data folder, where workspaceMutationTargetForPath opens only the folders she adds files to.
  // #11632: in source mode it is the app's copy of the source, and those folders stay in her reach beside it.
  workspaceRoot = getEngineSourceRoot() ?? resolve(getDataDir());
  readonly workspaceChangeReviews = new WorkspaceChangeReviewService(this.workspaceRoot);
  // Professor Mari is the only untrusted workspace writer. Serialize all of
  // her mutations so path validation and the operation cannot overlap another
  // agent mutation; user and host processes remain outside this sandbox boundary.
  private workspaceMutationTail: Promise<void> = Promise.resolve();
  /** Tells the desktop app that a run of hers is over, by the run's signal: it waits for that to restart the Engine. */
  private readonly saidToApp = new Map<AbortSignal, Array<() => void>>();
  /** Handbook skills read (or gated once) per Mari chat session; see skillGateRefusal. */
  private readonly skillsSeenBySession = new Map<string, Set<string>>();

  /** #8391: start a turn's gate from the handbooks she still has in context, so a dropped one is asked for again. */
  armSkillGate(sessionId: string, activeIds: Iterable<string>) {
    this.skillsSeenBySession.set(sessionId, new Set(activeIds));
  }

  constructor(
    private readonly app: FastifyInstance,
    private readonly getRun: () => WorkspaceRunScope,
  ) {}

  /** This run is over and saved, so the app may restart the Engine for what she asked it in the run (#11632). */
  runEnded(signal: AbortSignal) {
    for (const said of this.saidToApp.get(signal) ?? []) said();
    this.saidToApp.delete(signal);
  }

  setWorkspaceRoot(workspaceRoot: string) {
    this.workspaceRoot = resolve(workspaceRoot);
    this.workspaceChangeReviews.setWorkspaceRoot(this.workspaceRoot);
  }

  /** Where docs_search and docs_read find README.md and docs/: her workspace, or the installed app's own folder. */
  get docsRoot() {
    return getHostCapabilities().sourceCheckout ? this.workspaceRoot : getMonorepoRoot();
  }

  async executeWorkspaceCommandBatch(
    commands: WorkspaceCommandCall[],
    signal: AbortSignal,
    trace: MariWorkspaceTraceItem[],
    onEvent: PromptEventSink,
    actionResults: MariWorkspaceActionResult[],
    beforeRun?: () => Promise<void>,
  ): Promise<WorkspaceCommandResult[]> {
    const results: WorkspaceCommandResult[] = [];
    for (let index = 0; index < commands.length;) {
      const command = commands[index]!;
      if (!isReadOnlyWorkspaceCommand(command)) {
        results.push(await this.executeWorkspaceCommand(command, signal, trace, onEvent, actionResults, beforeRun));
        index += 1;
        continue;
      }
      const group: WorkspaceCommandCall[] = [];
      while (
        index < commands.length &&
        group.length < MAX_PARALLEL_READONLY_COMMANDS &&
        isReadOnlyWorkspaceCommand(commands[index]!)
      ) {
        group.push(commands[index]!);
        index += 1;
      }
      results.push(
        ...(await Promise.all(
          group.map((entry) => this.executeWorkspaceCommand(entry, signal, trace, onEvent, actionResults, beforeRun)),
        )),
      );
    }
    return results;
  }

  async executeWorkspaceCommand(
    command: WorkspaceCommandCall,
    signal: AbortSignal,
    trace: MariWorkspaceTraceItem[],
    onEvent: PromptEventSink,
    actionResults: MariWorkspaceActionResult[],
    /** Runs once the call's turn has come and no floor refused it, right before it starts. */
    beforeRun?: () => Promise<void>,
  ): Promise<WorkspaceCommandResult> {
    const input = command.arguments;
    const startedAt = Date.now();
    upsertTraceTool(trace, {
      id: command.id,
      name: command.name,
      status: "running",
      input,
      output: null,
      startedAt,
      updatedAt: startedAt,
    });
    onEvent({ type: "tool_start", data: { id: command.id, name: command.name, input } });
    try {
      const run = async () => {
        signal.throwIfAborted();
        // #5725 Plan mode: a hard server-side floor, not a prompt suggestion.
        // Dry-run previews (apply:false) are read-only and stay allowed.
        if (this.getRun().permissionsMode === "plan" && isMutatingWorkspaceCommand(command)) {
          throw new Error(
            'The "Only plan" mode is active: do not stage changes. Describe the exact edits you would make in chat (app_data with apply:false is available for validated previews); the user can switch modes from the Mari panel or Settings.',
          );
        }
        // #5725 Manual mode floor: silent mutating frames need a preceding
        // approved deferral - otherwise describe-and-ask first.
        if (this.getRun().manualSilentMutationBlocked && isMutatingWorkspaceCommand(command)) {
          throw new Error(
            'The "Always ask first" mode is active: describe the change you intend in say WITH the commands in the same response; Marinara will hold them and show the user an Accept action. Apply only after they approve.',
          );
        }
        // #5748 ask-latch floor: this run already asked the user whether to
        // apply, so the answer must come from them - a silent mutating frame
        // in a later round cannot be it.
        if (this.getRun().askLatchSilentMutationBlocked && isMutatingWorkspaceCommand(command)) {
          throw new Error(
            "You already asked the user for approval in this run, so only their reply or Accept can answer it. Describe the change in say WITH the commands in the same response; Marinara will hold them and show the user an Accept action.",
          );
        }
        const validationIssue = workspaceCommandValidationIssue(command);
        if (validationIssue) throw new Error(validationIssue);
        await beforeRun?.();
        const context = this.getRun().decisionContext;
        return context
          ? withMariDecisionContext(context, () => this.runWorkspaceCommand(command, signal))
          : this.runWorkspaceCommand(command, signal);
      };
      const argumentNotes: string[] = [];
      const execution = await collectArgumentNotes(argumentNotes, () =>
        isReadOnlyWorkspaceCommand(command) ? run() : this.serializeWorkspaceMutation(run),
      );
      const result = typeof execution === "string" ? execution : execution.output;
      // #7999: near the top, so output compaction cannot cut the note off; under a leading sentinel,
      // which the dry-run and read-back guards only trust on line 1.
      // Guide links rely on the returned path and heading staying at the start of a successful read.
      const sentinel =
        command.name === "docs_read" && result.startsWith("Source: ")
          ? result.split("\n\n", 1)[0]
          : leadingSentinel(result);
      const notes = argumentNotes.join("\n");
      const output = !argumentNotes.length
        ? result
        : sentinel
          ? `${sentinel}\n${notes}${result.slice(sentinel.length)}`
          : `${notes}\n${result}`;
      // The NOT SAVED line is the last thing a model reads before it answers, so truncation keeps it.
      const compacted = output.endsWith(DRY_RUN_FOOTER)
        ? `${compactOutput(output.slice(0, -DRY_RUN_FOOTER.length))}${DRY_RUN_FOOTER}`
        : compactOutput(output);
      const endedAt = Date.now();
      upsertTraceTool(trace, {
        id: command.id,
        name: command.name,
        status: "done",
        output: compacted,
        startedAt,
        updatedAt: endedAt,
      });
      onEvent({
        type: "tool_end",
        data: {
          id: command.id,
          name: command.name,
          isError: false,
          output: compacted,
          durationMs: endedAt - startedAt,
        },
      });
      if (typeof execution !== "string" && execution.actionResult) {
        actionResults.push(execution.actionResult);
        onEvent({ type: "metadata", data: { actionResult: execution.actionResult } });
      }
      const images = typeof execution !== "string" && execution.images?.length ? execution.images : undefined;
      return {
        id: command.id,
        name: command.name,
        input,
        output: compacted,
        success: true,
        ...(typeof execution !== "string" && execution.guide ? { guide: execution.guide } : {}),
        ...(images ? { images } : {}),
      };
    } catch (err) {
      const output = err instanceof Error ? err.message : String(err);
      // Trying it again fails the same way, so the client does not offer that.
      const notOnDevice = err instanceof NotAvailableOnDeviceError ? { notOnDevice: true } : {};
      const endedAt = Date.now();
      // An apply that did not save leaves its "Not saved" card on the message.
      const failed =
        err instanceof Error ? (err as { actionResult?: MariWorkspaceActionResult }).actionResult : undefined;
      if (failed) {
        actionResults.push(failed);
        onEvent({ type: "metadata", data: { actionResult: failed } });
      }
      upsertTraceTool(trace, {
        id: command.id,
        name: command.name,
        status: "error",
        output,
        ...notOnDevice,
        startedAt,
        updatedAt: endedAt,
      });
      onEvent({
        type: "tool_end",
        data: {
          id: command.id,
          name: command.name,
          isError: true,
          ...notOnDevice,
          output,
          durationMs: endedAt - startedAt,
        },
      });
      return { id: command.id, name: command.name, input, output, success: false };
    }
  }

  async serializeWorkspaceMutation<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.workspaceMutationTail;
    let release!: () => void;
    this.workspaceMutationTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  }

  private async runWorkspaceCommand(
    command: WorkspaceCommandCall,
    signal: AbortSignal,
  ): Promise<WorkspaceCommandExecution | string> {
    if (["edit", "write", "copy", "move", "remove"].includes(command.name)) {
      await refuseWhileAppBuilds();
      signal.throwIfAborted();
    }
    switch (command.name) {
      case "docs_search": {
        const query = stringArg(command.arguments, "query");
        const limit = numberArg(command.arguments, "limit", 5, 1, 8);
        const search = await searchCanonicalDocumentation(this.docsRoot, query, limit);
        return formatDocumentationSearch(query, search);
      }
      case "docs_read": {
        const result = await readCanonicalDocumentation(
          this.docsRoot,
          stringArg(command.arguments, "path"),
          stringArg(command.arguments, "heading") || undefined,
          numberArg(command.arguments, "maxChars", 8_000, 1_000, 16_000),
        );
        const guide = documentationOverview(result);
        return {
          output: formatDocumentationRead(result),
          guide: guide ?? { path: result.path, heading: result.heading, text: result.content },
        };
      }
      case "read":
        return this.commandRead(command.arguments);
      case "ls":
        return this.commandLs(command.arguments);
      case "find":
        return this.commandFind(command.arguments);
      case "grep":
        return this.commandGrep(command.arguments, signal);
      case "write":
        return this.commandWrite(command.arguments);
      case "edit":
        return this.commandEdit(command.arguments);
      case "copy":
        return this.commandCopy(command.arguments);
      case "move":
        return this.commandMove(command.arguments);
      case "remove":
        return this.commandRemove(command.arguments);
      case "dependency":
        return this.commandDependency(command.arguments);
      case "app_data":
        return this.commandAppData(command.arguments);
      case "package_service":
        return this.commandPackageService(command.arguments, signal);
      case "bash":
        return this.commandBash(command.arguments, signal);
      default:
        return `Unknown workspace command: ${(command as WorkspaceCommandCall).name}`;
    }
  }

  private resolveWorkspacePath(inputPath: string, options: Parameters<typeof workspaceMutationTargetForPath>[2] = {}) {
    return this.resolveWorkspaceMutationTarget(inputPath, options).absolute;
  }

  private resolveWorkspaceMutationTarget(
    inputPath: string,
    options: Parameters<typeof workspaceMutationTargetForPath>[2] = {},
  ): { absolute: string; sensitiveTarget: string | null } {
    return workspaceMutationTargetForPath(this.workspaceRoot, inputPath, options);
  }

  private placeOf(absolute: string) {
    return workspacePlaceOf(this.workspaceRoot, absolute);
  }

  private displayPath(absolute: string) {
    return normalizeSlashPath(relative(this.placeOf(absolute), absolute) || ".");
  }

  private storageTableReadWarning(absolute: string): string | null {
    const tablesRoot = resolve(getFileStorageDir(), "tables");
    if (!isWithin(tablesRoot, absolute) || !absolute.endsWith(".json")) return null;
    return [
      "Warning: this is a raw file-backed storage table, not parsed app data.",
      "JSON columns in this file are intentionally serialized strings.",
      "Use mari db, mari characters get/search, mari personas, or mari lorebooks for parsed data, and never pass a storage table file to --json-file.",
    ].join(" ");
  }

  private storageTableJsonFileIssue(command: string): string | null {
    if (!/\bmari\b/i.test(command) || !/--(?:json-file|file)\b/i.test(command)) return null;
    const normalized = normalizeSlashPath(command);
    const tablesRoot = normalizeSlashPath(resolve(getFileStorageDir(), "tables"));
    const tablesRel = normalizeSlashPath(relative(this.workspaceRoot, resolve(getFileStorageDir(), "tables")));
    if (
      !normalized.includes("data/storage/tables/") &&
      !normalized.includes(tablesRoot) &&
      !normalized.includes(tablesRel)
    ) {
      return null;
    }
    return "Do not pass DATA_DIR/storage/tables/*.json to mari --json-file/--file. Those are full raw table exports; create a temp file containing one row/card payload instead.";
  }

  private async commandRead(args: Record<string, unknown>): Promise<string> {
    const filePath = this.resolveWorkspacePath(stringArg(args, "path"), { readOnly: true });
    const stats = await fileInfo(filePath);
    if (!stats.isFile)
      throw new Error(`read path must be a file: ${this.displayPath(filePath)} is a directory. Use ls to list it.`);
    if (stats.size > COMMAND_FILE_READ_LIMIT) {
      return `File ${this.displayPath(filePath)} is ${stats.size} bytes; refusing to read more than ${COMMAND_FILE_READ_LIMIT} bytes. Use grep or a narrower file.`;
    }
    const text = await readWorkspaceText(filePath);
    const lines = text.split(/\r?\n/);
    const offset = numberArg(args, "offset", 1, 1, Math.max(1, lines.length));
    const limit = numberArg(args, "limit", 2000, 1, 2000);
    const selected = lines.slice(offset - 1, offset - 1 + limit);
    const endLine = offset + selected.length - 1;
    const truncated = endLine < lines.length;
    return [
      `File: ${this.displayPath(filePath)}`,
      `Lines: ${offset}-${endLine} of ${lines.length}${truncated ? " (truncated)" : ""}`,
      this.storageTableReadWarning(filePath),
      "",
      selected.map((line, index) => `${offset + index}: ${line}`).join("\n"),
    ]
      .filter((part): part is string => part !== null)
      .join("\n");
  }

  private async commandLs(args: Record<string, unknown>): Promise<string> {
    const dirPath = this.resolveWorkspacePath(stringArg(args, "path", "."), { readOnly: true });
    const stats = await fileInfo(dirPath);
    if (!stats.isDirectory)
      throw new Error(`ls path must be a directory: ${this.displayPath(dirPath)} is a file. Use read to open it.`);
    const limit = numberArg(args, "limit", 500, 1, 1000);
    const entries = await listFolderEntries(dirPath);
    const names = entries
      .map((entry) => `${entry.name}${entry.isDirectory ? "/" : ""}`)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, limit);
    const truncated = entries.length > names.length;
    return [
      `Directory: ${this.displayPath(dirPath)}`,
      ...names,
      truncated ? `… ${entries.length - names.length} more` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  private async walkFiles(root: string, limit = MAX_WALK_ENTRIES): Promise<string[]> {
    const files: string[] = [];
    const visit = async (dir: string) => {
      if (files.length >= limit) return;
      const entries = await listFolderEntries(dir);
      for (const entry of entries) {
        if (files.length >= limit) return;
        if (entry.isDirectory && SKIPPED_DIRS.has(entry.name)) continue;
        const absolute = join(dir, entry.name);
        if (workspacePathAccessPolicy(this.placeOf(absolute), absolute) === "forbidden") continue;
        if (entry.isDirectory) await visit(absolute);
        else if (entry.isFile) files.push(absolute);
      }
    };
    await visit(root);
    return files;
  }

  /** The indexes of the texts a model-written pattern matches, or a clear error when it takes too long. */
  private patternMatches(regex: RegExp, texts: readonly string[], what: string, budget: PatternBudget): number[] {
    const startedAt = performance.now();
    try {
      const timeoutMs = Math.min(PATTERN_TIMEOUT_MS, Math.ceil(budget.leftMs));
      if (timeoutMs <= 0) throw new Error("Script execution timed out.");
      return matchingIndexesWithTimeout(regex, texts, timeoutMs);
    } catch (error) {
      if (!String(error instanceof Error ? error.message : error).includes("timed out")) throw error;
      throw new Error(
        `The ${what} took too long to test (over ${PATTERN_TIMEOUT_MS / 1000}s for one file or ${PATTERN_BUDGET_MS / 1000}s in all) and was stopped. Use a simpler pattern, or literal:true for plain text.`,
      );
    } finally {
      budget.leftMs -= performance.now() - startedAt;
    }
  }

  /** The files whose workspace path or name matches the glob. */
  private filterByGlob(files: string[], glob: string, budget: PatternBudget): string[] {
    const pattern = glob || "**/*";
    const patterns = pattern.startsWith("**/") ? [pattern, pattern.slice(3)] : [pattern];
    // Two texts per file: its path in the workspace, then its name.
    const texts = files.flatMap((file) => [normalizeSlashPath(relative(this.placeOf(file), file)), basename(file)]);
    const matched = new Set<number>();
    for (const candidate of patterns) {
      for (const index of this.patternMatches(globToRegExp(candidate), texts, `glob ${glob}`, budget)) {
        matched.add(Math.floor(index / 2));
      }
    }
    return files.filter((_, index) => matched.has(index));
  }

  private async commandFind(args: Record<string, unknown>): Promise<string> {
    const root = this.resolveWorkspacePath(stringArg(args, "path", "."), { readOnly: true });
    const stats = await fileInfo(root);
    const pattern = stringArg(args, "pattern", "**/*");
    const limit = numberArg(args, "limit", 1000, 1, 2000);
    const files = stats.isFile ? [root] : await this.walkFiles(root);
    const matched = this.filterByGlob(files, pattern, { leftMs: PATTERN_BUDGET_MS }).slice(0, limit);
    return matched.length
      ? matched.map((file) => this.displayPath(file)).join("\n")
      : `No files matched ${pattern} under ${this.displayPath(root)}.`;
  }

  private async commandGrep(args: Record<string, unknown>, signal: AbortSignal): Promise<string> {
    const root = this.resolveWorkspacePath(stringArg(args, "path", "."), { readOnly: true });
    const stats = await fileInfo(root);
    const pattern = stringArg(args, "pattern");
    if (!pattern) throw new Error("grep requires pattern");
    const glob = stringArg(args, "glob", "**/*");
    const limit = numberArg(args, "limit", 100, 1, 500);
    const context = numberArg(args, "context", 0, 0, 20);
    const ignoreCase = booleanArg(args, "ignoreCase");
    const literal = booleanArg(args, "literal");
    const matcher = literal ? null : new RegExp(pattern, ignoreCase ? "i" : "");
    const literalNeedle = ignoreCase ? pattern.toLowerCase() : pattern;
    const budget: PatternBudget = { leftMs: PATTERN_BUDGET_MS };
    const files = stats.isFile ? [root] : this.filterByGlob(await this.walkFiles(root), glob, budget);
    const output: string[] = [];
    for (const file of files) {
      if (output.length >= limit) break;
      // Stop ends a long grep between files.
      signal.throwIfAborted();
      const fileStats = await fileInfo(file);
      if (fileStats.size > 1_000_000) continue;
      let text = "";
      try {
        text = await readWorkspaceText(file);
      } catch {
        continue;
      }
      if (text.includes("\u0000")) continue;
      const lines = text.split(/\r?\n/);
      const hits = literal
        ? lines.flatMap((line, index) =>
            (ignoreCase ? line.toLowerCase() : line).includes(literalNeedle) ? [index] : [],
          )
        : this.patternMatches(matcher!, lines, `pattern ${pattern}`, budget);
      for (const index of hits) {
        if (output.length >= limit) break;
        const start = Math.max(0, index - context);
        const end = Math.min(lines.length - 1, index + context);
        for (let lineIndex = start; lineIndex <= end && output.length < limit; lineIndex += 1) {
          const marker = lineIndex === index ? ":" : "-";
          output.push(`${this.displayPath(file)}${marker}${lineIndex + 1}: ${lines[lineIndex] ?? ""}`.slice(0, 1000));
        }
      }
    }
    return output.length ? output.join("\n") : `No matches for ${pattern}.`;
  }

  private async commandWrite(args: Record<string, unknown>): Promise<string> {
    // #5778: stage on where the write would really land - a symlink to a
    // sensitive file must not slip past review under a "normal" name.
    const { absolute: filePath, sensitiveTarget } = this.resolveWorkspaceMutationTarget(stringArg(args, "path"), {
      allowMissing: true,
      forbidStorageMutation: true,
    });
    const content = stringArg(args, "content");
    if (sensitiveTarget !== null) {
      const approval = await this.workspaceChangeReviews.stageSensitiveFileChange({
        absolutePath: sensitiveTarget,
        afterContent: content,
        reason: stringArg(args, "reason") || null,
        sessionId: this.runSessionId(),
      });
      return [
        `${STAGED_SENSITIVE_CHANGE_PREFIX} ${approval.path}`,
        `Approval: ${approval.id}`,
        "The file was not changed. Continue with unrelated source work, but do not claim this change is applied.",
      ].join("\n");
    }
    await makeFolder(dirname(filePath));
    await writeWorkspaceText(filePath, content);
    return `Wrote ${Buffer.byteLength(content, "utf8")} bytes to ${this.displayPath(filePath)}.`;
  }

  private ordinaryMutationPath(inputPath: string, options: { allowMissing?: boolean; readOnly?: boolean } = {}) {
    const filePath = this.resolveWorkspacePath(inputPath, {
      allowMissing: options.allowMissing,
      forbidStorageMutation: true,
      requireOrdinaryMutationPath: true,
      readOnly: options.readOnly,
    });
    if (resolve(filePath) === resolve(this.workspaceRoot))
      throw new Error("The workspace root cannot be moved or removed.");
    return filePath;
  }

  private async commandCopy(args: Record<string, unknown>): Promise<string> {
    // A copy only reads its source, so a build file may be copied out but never in.
    const source = this.ordinaryMutationPath(stringArg(args, "source"), { readOnly: true });
    const destination = this.ordinaryMutationPath(stringArg(args, "destination"), { allowMissing: true });
    if (!(await fileInfo(source)).isFile)
      throw new Error(
        `copy source must be a file: ${this.displayPath(source)} is a directory. Copy one file at a time.`,
      );
    await makeFolder(dirname(destination));
    try {
      await copyNewFile(source, destination);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error("copy destination already exists");
      throw error;
    }
    return `Copied ${this.displayPath(source)} to ${this.displayPath(destination)}.`;
  }

  private async commandMove(args: Record<string, unknown>): Promise<string> {
    const source = this.ordinaryMutationPath(stringArg(args, "source"));
    const destination = this.ordinaryMutationPath(stringArg(args, "destination"), { allowMissing: true });
    if (!(await fileInfo(source)).isFile)
      throw new Error(
        `move source must be a file: ${this.displayPath(source)} is a directory. Move one file at a time.`,
      );
    await makeFolder(dirname(destination));
    try {
      // A hard link is an atomic, no-replace claim on the destination and keeps
      // it tied to the exact source inode until the source name is removed.
      await hardLinkFile(source, destination);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "EEXIST") throw new Error("move destination already exists");
      if (code !== "EXDEV" && code !== "EPERM") throw error;
      try {
        await copyNewFile(source, destination);
      } catch (copyError) {
        if ((copyError as NodeJS.ErrnoException).code === "EEXIST") {
          throw new Error("move destination already exists");
        }
        throw copyError;
      }
    }
    try {
      await removeFile(source);
    } catch (error) {
      await removeFile(destination).catch(() => undefined);
      throw error;
    }
    return `Moved ${this.displayPath(source)} to ${this.displayPath(destination)}.`;
  }

  private async commandRemove(args: Record<string, unknown>): Promise<string> {
    const target = this.ordinaryMutationPath(stringArg(args, "path"));
    const targetStat = await fileInfo(target);
    if (targetStat.isFile) await removeFile(target);
    else if (targetStat.isDirectory) await removeEmptyFolder(target);
    else throw new Error("remove path must be a file or empty directory");
    return `Removed ${this.displayPath(target)}.`;
  }

  private async commandEdit(args: Record<string, unknown>): Promise<string> {
    // #5778: stage on where the edit would really land (see commandWrite).
    const { absolute: filePath, sensitiveTarget } = this.resolveWorkspaceMutationTarget(stringArg(args, "path"), {
      forbidStorageMutation: true,
    });
    const edits = Array.isArray(args.edits) ? args.edits : [];
    if (edits.length === 0) {
      throw new Error('edit needs a non-empty "edits" array: [{"oldText":"exact old lines","newText":"replacement"}].');
    }
    const text = await readWorkspaceText(filePath);
    const ranges: Array<{ start: number; end: number; oldText: string; newText: string }> = [];
    for (const rawEdit of edits) {
      if (!isRecord(rawEdit) || typeof rawEdit.oldText !== "string" || typeof rawEdit.newText !== "string") {
        throw new Error(
          'Each entry in "edits" needs "oldText" and "newText" strings: [{"oldText":"exact old lines","newText":"replacement"}].',
        );
      }
      const start = text.indexOf(rawEdit.oldText);
      if (start < 0) {
        throw new Error(
          `oldText not found in ${this.displayPath(filePath)}: matching is exact, including whitespace and indentation. Read the file again and copy the lines verbatim.`,
        );
      }
      if (text.indexOf(rawEdit.oldText, start + rawEdit.oldText.length) >= 0) {
        throw new Error(
          `oldText is not unique in ${this.displayPath(filePath)}: it matches more than once. Include surrounding lines so it matches exactly once.`,
        );
      }
      ranges.push({ start, end: start + rawEdit.oldText.length, oldText: rawEdit.oldText, newText: rawEdit.newText });
    }
    ranges.sort((a, b) => a.start - b.start);
    for (let index = 1; index < ranges.length; index += 1) {
      if (ranges[index]!.start < ranges[index - 1]!.end) {
        throw new Error("edits overlap: two oldText blocks share lines. Merge them into one edit.");
      }
    }
    let next = "";
    let cursor = 0;
    for (const range of ranges) {
      next += text.slice(cursor, range.start) + range.newText;
      cursor = range.end;
    }
    next += text.slice(cursor);
    if (sensitiveTarget !== null) {
      const approval = await this.workspaceChangeReviews.stageSensitiveFileChange({
        absolutePath: sensitiveTarget,
        afterContent: next,
        reason: stringArg(args, "reason") || null,
        sessionId: this.runSessionId(),
      });
      return [
        `${STAGED_SENSITIVE_CHANGE_PREFIX} ${approval.path}`,
        `Approval: ${approval.id}`,
        "The file was not changed. Continue with unrelated source work, but do not claim this change is applied.",
      ].join("\n");
    }
    await writeWorkspaceText(filePath, next);
    return `Applied ${ranges.length} edit${ranges.length === 1 ? "" : "s"} to ${this.displayPath(filePath)}.`;
  }

  private storageMutationIssue(command: string): string | null {
    const storageRoot = resolve(getFileStorageDir());
    const normalizedCommand = normalizeSlashPath(command);
    const storageMarkers = [
      normalizeSlashPath(storageRoot),
      normalizeSlashPath(relative(this.workspaceRoot, storageRoot)),
      "data/storage",
      "./data/storage",
    ].filter(Boolean);
    if (!storageMarkers.some((marker) => normalizedCommand.includes(marker))) return null;
    if (command.includes("mari db") || command.includes("mari storage tx")) return null;
    const looksMutating = /\b(rm|mv|cp|truncate|tee|sed\s+-i|perl\s+-i|python|node|bash|sh)\b/.test(command);
    return looksMutating
      ? "Shell command appears to mutate DATA_DIR/storage. Use mari db --apply so the browser user can approve the change."
      : null;
  }

  private async commandBash(
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<WorkspaceCommandExecution | string> {
    const command = stringArg(args, "command");
    if (!command.trim()) throw new Error("bash requires command");
    const directMariArgv = parseDirectMariArgv(command, this.workspaceRoot);
    const { engineSource, mariWorkspace } = getHostCapabilities();
    // #11270: the installed app has no program files, so a mari command sent alone is all that runs there. A phone has
    // no shell either and refuses the same. There a plain shell command and mari code count as not available on the
    // device, while a mari command mixed with other shell text only has to be sent again alone.
    if (!engineSource && (!directMariArgv || directMariArgv[0] === "code")) {
      throw mariWorkspace || (!directMariArgv && /\bmari\s/.test(command))
        ? new Error(INSTALLED_APP_COMMAND_REFUSAL)
        : new NotAvailableOnDeviceError("That command", INSTALLED_APP_COMMAND_REFUSAL);
    }
    if (isPackageManagerMutationCommand(command)) {
      if (isSourceMode()) throw new Error(SOURCE_MODE_DEPENDENCY_REFUSAL);
      throw new Error(
        "Raw package-manager installs are blocked, including cached installs. Use the dependency tool so the user can approve an exact public npm version and integrity.",
      );
    }
    const compatibilityIssue = windowsShellCompatibilityIssue(command);
    if (compatibilityIssue) throw new Error(compatibilityIssue);
    const storageIssue = this.storageMutationIssue(command);
    if (storageIssue) throw new Error(storageIssue);
    const storageTableJsonIssue = this.storageTableJsonFileIssue(command);
    if (storageTableJsonIssue) throw new Error(storageTableJsonIssue);
    const codeCheck = directMariArgv !== null && isMariCodeCheckArgv(directMariArgv);
    if (directMariArgv && !codeCheck) return this.commandMariDirect(command, directMariArgv, signal);
    if (codeCheck && isSourceMode()) throw new Error(SOURCE_MODE_CHECK_REFUSAL);
    const sandboxStatus = codeCheck ? getWorkspaceShellSandboxStatus() : null;
    if (sandboxStatus && !sandboxStatus.available) {
      throw new Error(
        `mari code check runs the workspace's own scripts, so it needs the shell sandbox. ${sandboxStatus.reason} Ask the user to run pnpm check themselves.`,
      );
    }
    const timeoutSeconds = codeCheck
      ? CODE_CHECK_TIMEOUT_SECONDS
      : numberArg(args, "timeout", DEFAULT_BASH_TIMEOUT_SECONDS, 1, MAX_BASH_TIMEOUT_SECONDS);
    // #5776: past this point the command runs in the sandbox, where the mari
    // CLI can never reach the server (network denied) - a mutation embedded
    // in a compound would fail silently and still count as applied.
    // The usual forms are refused here; the stand-in catches any other once the line has run (#11471).
    if (shellEmbedsMariWrite(command)) throw new Error(MARI_IN_SANDBOX_REFUSAL);
    // #5777: the sandbox denies these writes SILENTLY - in a compound command
    // the denial is swallowed and exit 0 would count as an applied mutation.
    // Refuse loudly before running instead, pointing at the reviewed path.
    if (bashCommandTargetsSensitivePath(command)) {
      throw new Error(
        "This command touches a supply-chain-sensitive file (package manifests, launcher, installer, or workflow files). The shell sandbox blocks writes to those silently, so the command cannot work as intended. To change one, use the write or edit command - it stages the change for the user's approval. To copy content OUT of one, read it and write the copy to the destination instead.",
      );
    }
    // #6984: the sandbox keeps build output read-only; refuse the common write shapes loudly first.
    if (bashCommandWritesBuildOutput(command)) throw new Error(BUILD_OUTPUT_WRITE_REFUSAL);
    // #10138: with no sandbox (Termux reports "android") refuse before the scan below. It walks the whole
    // workspace without watching Stop, so on a phone the refusal could take minutes and Stop waited for it.
    const shellSandbox = getWorkspaceShellSandboxStatus();
    if (!shellSandbox.available) throw new Error(workspaceShellRefusal(shellSandbox.reason));
    await refuseWhileAppBuilds();
    // #5786: the deny list is spawn-time-only, so a command can create a NEW
    // sensitive-by-name file no rule covers. Fingerprint the sensitive set
    // before the run; whatever changed unreviewed afterwards is reverted and
    // staged for approval - the net under the pre-execution heuristics above.
    const sensitiveSnapshot = await snapshotSensitiveWorkspaceFiles(this.workspaceRoot);
    // A Stop during that scan starts nothing: no command has run yet, so there is no aftermath to check.
    signal.throwIfAborted();
    const sandboxed = await spawnWorkspaceSandboxedShell({
      command: codeCheck ? "pnpm check" : command,
      workspaceRoot: this.workspaceRoot,
      env: process.env,
      codeCheck,
    });
    type SandboxRun = { stdout: string; stderr: string; exitCode: number | null; timedOut: boolean };
    const ABORT_TEARDOWN_GRACE_MS = 5_000;
    const KILL_ESCALATION_MS = 2_000;
    let aborted = false;
    let run: SandboxRun;
    try {
      run = await new Promise<SandboxRun>((resolveRun, rejectRun) => {
        const child = sandboxed.child;
        let stdout = "";
        let stderr = "";
        let settled = false;
        let timedOut = false;
        let graceTimer: ReturnType<typeof setTimeout> | null = null;
        let hardKillTimer: ReturnType<typeof setTimeout> | null = null;
        const finish = (callback: () => void) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (graceTimer) clearTimeout(graceTimer);
          // A stale escalation must never fire a raw group SIGKILL at a pid
          // the OS may have recycled after the tree already died.
          if (hardKillTimer) clearTimeout(hardKillTimer);
          signal.removeEventListener("abort", abortHandler);
          void sandboxed.cleanup().finally(callback);
        };
        let killIssued = false;
        const killChild = () => {
          // #5892: group kill - the detached spawn makes the child a group
          // leader, so backgrounded grandchildren die with it (the macOS
          // teardown-survivor residual). Escalates for TERM-trapping trees.
          // Idempotent: abort and timeout can BOTH fire, and a second call
          // would overwrite hardKillTimer, orphaning the first escalation to
          // SIGKILL a possibly recycled process group after close.
          if (killIssued) return;
          killIssued = true;
          killSandboxedProcessTree(child, "SIGTERM");
          hardKillTimer = setTimeout(() => killSandboxedProcessTree(child, "SIGKILL"), KILL_ESCALATION_MS);
          hardKillTimer.unref?.();
        };
        const abortHandler = () => {
          aborted = true;
          killChild();
          // Do NOT settle here: the post-execution scan must not race a
          // dying child's final writes, so the close handler (or the grace
          // timer below, if the child ignores the kill) settles instead.
          graceTimer = setTimeout(() => {
            finish(() => resolveRun({ stdout, stderr, exitCode: null, timedOut }));
          }, ABORT_TEARDOWN_GRACE_MS);
          graceTimer.unref?.();
        };
        const timer = setTimeout(() => {
          timedOut = true;
          killChild();
          // Same bounded settle as the abort path: without it, a child that
          // swallows the kill leaves the promise unsettled forever and the
          // post-execution scan never runs at all.
          graceTimer = setTimeout(() => {
            finish(() => resolveRun({ stdout, stderr, exitCode: null, timedOut }));
          }, ABORT_TEARDOWN_GRACE_MS);
          graceTimer.unref?.();
        }, timeoutSeconds * 1000);
        timer.unref?.();
        if (signal.aborted) abortHandler();
        else signal.addEventListener("abort", abortHandler, { once: true });
        child.stdout?.on("data", (chunk) => {
          stdout += String(chunk);
          if (stdout.length > COMMAND_OUTPUT_LIMIT) stdout = stdout.slice(0, COMMAND_OUTPUT_LIMIT);
        });
        child.stderr?.on("data", (chunk) => {
          stderr += String(chunk);
          if (stderr.length > COMMAND_OUTPUT_LIMIT) stderr = stderr.slice(0, COMMAND_OUTPUT_LIMIT);
        });
        child.on("error", (err) => finish(() => rejectRun(err)));
        child.on("close", (exitCode) => finish(() => resolveRun({ stdout, stderr, exitCode, timedOut })));
      });
    } catch (err) {
      // Spawn failure: the round's result is discarded, but a write that
      // already landed must still be reverted and surfaced as pending.
      const lines = await this.revertAndStageSensitiveAftermath(sensitiveSnapshot);
      if (lines.length) logger.warn("[mari] After a failed shell spawn: %s", lines.join(" "));
      throw err;
    }
    if (aborted) {
      // The child has closed (or exhausted its teardown grace); revert and
      // stage the aftermath, then report the abort as before.
      const lines = await this.revertAndStageSensitiveAftermath(sensitiveSnapshot);
      if (lines.length) logger.warn("[mari] After an aborted shell run: %s", lines.join(" "));
      throw new Error("aborted");
    }
    const stagedLines = await this.revertAndStageSensitiveAftermath(sensitiveSnapshot);
    const output = compactOutput(
      [
        `Command: ${engineLineText(command)}`,
        `Sandbox: ${sandboxed.backend} (network denied; writes confined to workspace)`,
        // Engine region: staged lines sit BEFORE the stdout/stderr markers,
        // where script text cannot reach - isStagedSensitiveMutation keys on
        // exactly this placement.
        ...stagedLines,
        `Exit code: ${run.exitCode}${run.timedOut ? ` (timeout after ${timeoutSeconds}s)` : ""}`,
        run.stdout ? `\nstdout:\n${run.stdout.trimEnd()}` : "",
        run.stderr ? `\nstderr:\n${run.stderr.trimEnd()}` : "",
      ].join("\n"),
    );
    // #11471: whatever the exit code says, a `mari` command in the line did not run.
    if (sandboxed.mariCalled?.()) {
      throw new Error(`${MARI_IN_SANDBOX_REFUSAL}\n\nOther parts of the line may have run:\n${output}`);
    }
    if (run.timedOut || run.exitCode !== 0) throw new Error(output);
    // A manifest in a library folder does not stay as the line wrote it, so the line does not count as applied.
    if (stagedLines.some((line) => line.startsWith(LIBRARY_LEFTOVER_PREFIX))) {
      throw new Error(`${LIBRARY_LEFTOVER_HEADER}${output}`);
    }
    return output;
  }

  /**
   * #5786: revert every sensitive file the run changed without review and
   * stage each one through the normal approval pipeline. Returns the engine
   * lines describing what happened. Capped so a hostile command cannot mint
   * unbounded approval cards; everything past the cap is still reverted.
   */
  private async revertAndStageSensitiveAftermath(snapshot: SensitiveWorkspaceSnapshot): Promise<string[]> {
    const MAX_POSTEXEC_STAGED = 5;
    let linkLines: string[] = [];
    try {
      linkLines = await restoreReplacedStoreLinks(snapshot);
    } catch (err) {
      logger.error(err, "[mari] Store-link integrity pass failed");
      linkLines = ["Store-link integrity check failed; treat package-store paths as unreviewed."];
    }
    // Before the scan, so a root .git or .env the run created is moved away even when the scan fails.
    const rootSecretLines = await quarantineNewRootSecrets(snapshot);
    let scan: SensitiveScanResult;
    try {
      scan = await detectUnreviewedSensitiveChanges(this.workspaceRoot, snapshot);
    } catch (err) {
      logger.error(err, "[mari] Post-execution sensitive-file scan failed");
      // What was already moved aside still has to be reported, even when the scan itself failed.
      return [
        ...linkLines,
        ...rootSecretLines,
        "Post-execution sensitive-file scan failed; treat this run's file changes as unreviewed.",
      ];
    }
    const lines: string[] = [...linkLines, ...rootSecretLines];
    if (snapshot.entryCapExceeded || scan.entryCapExceeded) {
      lines.push(
        "Post-execution scan stopped at its entry cap; part of the workspace went uninspected - treat this run's file changes as unreviewed.",
      );
    }
    for (const path of new Set([...snapshot.unscannable, ...scan.unscannable])) {
      lines.push(
        `Post-execution scan could not inspect ${engineLineText(path)}; treat its contents as unreviewed and ask the user to check it.`,
      );
    }
    let stagedCount = 0;
    for (const hit of scan.hits) {
      const shownPath = engineLineText(hit.relativePath);
      try {
        if (hit.attributionUncertain) {
          // The pre-run walk could not see this subtree, so "created" may
          // simply mean "previously invisible" - deleting here could destroy
          // a pre-existing user file. Report, never delete.
          lines.push(
            `Sensitive file ${shownPath} appeared under a path the pre-run snapshot could not inspect; left in place unreviewed - ask the user to check it.`,
          );
          continue;
        }
        // A command can make a library folder where there was none. A manifest it left there gets no approval card,
        // because an approval would write it there again. It is moved aside and not removed, so that what somebody
        // else wrote there meanwhile is not lost.
        if (hit.change === "created" && isPackageStorePath(this.workspaceRoot, hit.absolutePath)) {
          const aside = await quarantineByRename(hit.absolutePath).catch((err: unknown) => {
            logger.error(err, "[mari] Could not move a leftover manifest in a library folder aside");
            return null;
          });
          lines.push(
            `${LIBRARY_LEFTOVER_PREFIX} ${shownPath} ${aside ? `was moved to ${basename(aside)}` : "could not be moved aside"} - ask the user to inspect it.`,
          );
          continue;
        }
        if (hit.change === "created") {
          await removeFile(hit.absolutePath);
        } else if (hit.beforeContent !== null) {
          // Bytes, not text: a utf8 round-trip would corrupt binary
          // lockfiles (bun.lockb) on restore.
          await writeFileBytes(hit.absolutePath, hit.beforeContent);
        } else {
          lines.push(
            `Unreviewed change to sensitive file ${shownPath} could not be reverted (pre-run content was not retainable); ask the user to inspect it.`,
          );
          continue;
        }
        if (hit.afterContent === null) {
          lines.push(
            `Reverted unreviewed sensitive file ${hit.change === "created" ? "creation" : "change"}: ${shownPath} (not stageable for review: binary, oversize, unreadable, or not a regular file).`,
          );
          continue;
        }
        // Count actual cards, not loop positions: earlier report-only hits
        // must not consume approval slots.
        if (stagedCount >= MAX_POSTEXEC_STAGED) {
          lines.push(
            `Reverted unreviewed sensitive file change: ${shownPath} (approval cap reached; re-run for this file alone).`,
          );
          continue;
        }
        const approval = await this.workspaceChangeReviews.stageSensitiveFileChange({
          absolutePath: hit.absolutePath,
          afterContent: hit.afterContent,
          // Attribution-neutral on purpose: a concurrent legitimate writer
          // (the user's editor, an approval applying mid-run) can also land
          // in this window; the staged card restores either way.
          reason:
            "Changed during a sandboxed shell command without review; reverted and staged by the post-execution scan.",
          sessionId: this.runSessionId(),
        });
        stagedCount += 1;
        lines.push(`${STAGED_SENSITIVE_CHANGE_PREFIX} ${engineLineText(approval.path)}`);
      } catch (err) {
        logger.error(err, "[mari] Could not revert/stage a sensitive file the sandbox run changed");
        lines.push(
          `Unreviewed change to sensitive file ${shownPath} could not be fully processed; ask the user to inspect it.`,
        );
      }
    }
    if (lines.length > 0) {
      logger.warn("[mari] Post-execution scan intercepted %d unreviewed sensitive file change(s)", scan.hits.length);
    }
    return lines;
  }

  private async commandDependency(args: Record<string, unknown>): Promise<string> {
    // #11270: the installed app has no manifest or lockfile, and every update replaces its libraries.
    if (!getHostCapabilities().sourceCheckout) {
      throw new Error(isSourceMode() ? SOURCE_MODE_DEPENDENCY_REFUSAL : INSTALLED_APP_COMMAND_REFUSAL);
    }
    const approval = await this.workspaceChangeReviews.requestDependencyInstall({
      packageName: stringArg(args, "packageName"),
      version: stringArg(args, "version") || "latest",
      target: stringArg(args, "target") as MariDependencyTarget,
      dev: booleanArg(args, "dev"),
      reason: stringArg(args, "reason") || null,
      sessionId: this.runSessionId(),
    });
    return [
      `Dependency request staged for user approval: ${approval.packageName}@${approval.version}`,
      `Target: ${approval.target} (${approval.dependencyType})`,
      `Integrity: ${approval.integrity}`,
      `Approval: ${approval.id}`,
      "Nothing has been installed. Do not import the package or claim it is available until the user approves it.",
    ].join("\n");
  }

  /** The file a `mari` command names, held to the read tool's rule. A phone has no files she could name. */
  private resolveMariCommandFile(path: string): string {
    if (getHostCapabilities().mariWorkspace) return this.resolveWorkspacePath(path, { readOnly: true });
    throw new NotAvailableOnDeviceError(
      "Reading a file",
      "Reading a file is not available on this device: give JSON or CSS in the command itself (--json, --css) and name a picture by its asset ID or app URL.",
    );
  }

  private async commandMariDirect(
    command: string,
    argv: string[],
    signal: AbortSignal,
  ): Promise<WorkspaceCommandExecution> {
    // This runs in the server process, outside the shell sandbox, and these flags read the file they name. Hold
    // them to the read tool's rule: inside the workspace, never .env, the encryption key or Git internals. The scan
    // matches how the mari CLI reads its flags: `--flag=value`, or `--flag value` unless the value is a flag itself.
    for (const [index, token] of argv.entries()) {
      const equals = token.indexOf("=");
      if (!DIRECT_MARI_TEXT_FILE_FLAGS.has(equals > 0 ? token.slice(0, equals) : token)) continue;
      const value = equals > 0 ? token.slice(equals + 1) : argv[index + 1];
      if (!value || (equals < 0 && isMariFlagWord(value))) continue;
      const file = this.resolveMariCommandFile(value);
      // In source mode a name can lead to the data folder: the CLI reads the file that was checked.
      if (isSourceMode())
        argv[equals > 0 ? index : index + 1] = `${equals > 0 ? token.slice(0, equals + 1) : ""}${file}`;
    }
    const result: MariDbCommandResult =
      argv[0] === "source" || isSourceRebuildArgv(argv)
        ? {
            mode: "read",
            command,
            ...(await executeSourceCli(argv, {
              signal,
              onSaid: (said) => void this.saidToApp.set(signal, [...(this.saidToApp.get(signal) ?? []), said]),
              waitsForApproval: this.workspaceChangeReviews.getPendingApprovals().length > 0,
            })),
          }
        : await getMariDbService(this.app.db).executeCli({
            argv,
            command,
            cwd: this.workspaceRoot,
            sessionId: this.runSessionId(),
            // mari images takes an asset id, app URL, data URL or file for its source; the same rule covers the file.
            resolveReadPath: (path) => this.resolveMariCommandFile(path),
            signal,
          });
    // A failed read can carry both an error and an output; the error is the part the model needs.
    const printable =
      isRecord(result) && "output" in result && !("summary" in result)
        ? result.ok === false && typeof result.error === "string"
          ? { error: result.error, output: result.output }
          : result.output
        : compactMutationResult(result);
    const output = compactOutput(
      [
        // A sentinel MUST be the output's first line: everything after it can
        // contain model-authored text (the command string, echoed rows), so
        // the verification guard only trusts position zero. The read-back and
        // dry-run (#5776) sentinels are mutually exclusive - a read-back only
        // rides applied mutations, and a dry-run never applies - so position
        // zero stays deterministic.
        ...(isRecord(result.readBack) && result.readBack.status === "verified"
          ? [READ_BACK_VERIFIED_SENTINEL]
          : isRecord(result.readBack) && result.readBack.status === "mismatch"
            ? [READ_BACK_MISMATCH_SENTINEL]
            : []),
        ...(isRecord(result) && result.mode === "dry-run" ? [MARI_DRY_RUN_SENTINEL] : []),
        `Command: ${engineLineText(command)}`,
        `Exit code: ${result.ok === false ? 1 : 0} (direct mari runtime)`,
        "",
        "stdout:",
        stringifyOutput(printable),
      ].join("\n"),
    );
    if (result.ok === false) throw new Error(output);
    return result.images?.length ? { output, images: result.images } : { output };
  }

  private async commandPackageService(args: Record<string, unknown>, signal: AbortSignal): Promise<string> {
    const packageId = stringArg(args, "package").trim();
    const action = stringArg(args, "action").trim();
    if (!action) {
      const offered = (await listCapabilityMariActions(signal)).filter(
        (entry) => !packageId || entry.package === packageId,
      );
      if (offered.length === 0) {
        return packageId
          ? `Package "${packageId}" offers no Mari actions, or it is not installed and enabled.`
          : "No installed package offers Mari actions.";
      }
      return stringifyOutput(offered);
    }
    const value = await runCapabilityMariAction(packageId, action, packageServiceInput(args), signal);
    return `${packageId} ${action} succeeded.\n${elideDataUrls(stringifyOutput(value ?? null))}`;
  }

  private async commandAppData(args: Record<string, unknown>): Promise<WorkspaceCommandExecution> {
    // mari-db also takes "type" for the action; the gate must see the same name.
    const action =
      typeof args.action === "string" ? args.action : typeof args.type === "string" ? args.type : "unknown";
    if (action === "decision.get" || action === "decision.record") {
      return { output: stringifyOutput(await executeMariDecisionAction(action, args.data)) };
    }
    const sessionId = this.runSessionId();
    let skillsSeen = this.skillsSeenBySession.get(sessionId);
    if (!skillsSeen) this.skillsSeenBySession.set(sessionId, (skillsSeen = new Set()));
    const service = getMariDbService(this.app.db);
    const envelope = { ...args, cwd: this.workspaceRoot, sessionId: this.runSessionId() };
    const gateOn =
      !this.getRun().acceptedHeldCalls && (await readStoredMariSkillGate(createAppSettingsStorage(this.app.db)));
    const gate = skillGateRefusal(action, args, skillsSeen, gateOn);
    if (gate) {
      // #7949 run 3: refusing before the call ran hid its own error (a bogus `linked_characters`
      // field), so a 12b fixed one problem per round. A dry run of the same call saves nothing and
      // names that error in the same answer.
      // The same holds for a missing "apply", which only showed on the resend.
      const { result: probe, savesWithoutApply } = await probeAppDataCall(() =>
        service.executeAction({ ...envelope, apply: false }),
      );
      const probeError = probe.ok === false && typeof probe.error === "string" ? probe.error : null;
      throw new Error(
        probeError
          ? `${gate}

The call itself would also have failed:
${probeError}`
          : args.apply === undefined && !savesWithoutApply
            ? `${gate}

The call itself would also not have saved:
${missingApplyMessage(action, args)}`
            : gate,
      );
    }
    // Every applied change keeps a restore copy in every permissions mode; the mode only
    // decides whether she asks first.
    const result = await service.executeAction(envelope);
    // #7949 run 3: a 12b sent one character.update without "apply" five times; each dry run read as a
    // success, so the repeated-failure stop never fired. Only an explicit "apply": false previews.
    if (isRecord(result) && result.mode === "dry-run" && result.ok !== false && args.apply === undefined) {
      throw new Error(missingApplyMessage(action, args));
    }
    if (result.ok !== false && (action === "personal_extension.create" || action === "personal_extension.update")) {
      await personalServerExtensionRuntime.reloadAll();
    }
    const readSkillId =
      normalizeAppDataActionName(action) === "skill.get" && result.ok !== false ? (args.id ?? args.skillId) : undefined;
    if (typeof readSkillId === "string") skillsSeen.add(readSkillId.trim());
    // A failed read can carry both an error and an output; the error is the part the model needs.
    const printable =
      isRecord(result) && "output" in result && !("summary" in result)
        ? result.ok === false && typeof result.error === "string"
          ? { error: result.error, output: result.output }
          : result.output
        : compactMutationResult(result, { dropCommand: true });
    const truncationNote = formatMariReadTruncation(result.truncation);
    const dryRun = isRecord(result) && result.mode === "dry-run" && result.ok !== false;
    const output =
      compactOutput(
        [
          // The sentinel MUST be the output's first line: everything after it
          // can contain model-authored text (the action string, echoed rows),
          // so the verification guard only trusts position zero. Read-back and
          // dry-run are exclusive: a read-back only rides an applied write.
          ...(isRecord(result.readBack) && result.readBack.status === "verified"
            ? [READ_BACK_VERIFIED_SENTINEL]
            : isRecord(result.readBack) && result.readBack.status === "mismatch"
              ? [READ_BACK_MISMATCH_SENTINEL]
              : dryRun
                ? [APP_DATA_DRY_RUN_SENTINEL]
                : []),
          `Command: app_data ${action}`,
          `Exit code: ${result.ok === false ? 1 : 0} (structured app-data runtime)`,
          "",
          "stdout:",
          stringifyOutput(printable),
          ...(truncationNote ? ["", truncationNote] : []),
        ].join("\n"),
      ) +
      // Last, past any truncation: the line a model reads just before it answers.
      (dryRun ? DRY_RUN_FOOTER : "");
    if (result.ok === false) {
      const hint = skillHintForFailedAction(action);
      const failure = new Error(hint ? `${output}\n\n${hint}` : output) as Error & {
        actionResult?: MariWorkspaceActionResult;
      };
      const reason =
        typeof (result as { error?: unknown }).error === "string" ? (result as { error: string }).error : output;
      failure.actionResult = buildMariFailedActionResult(action, args, reason) ?? undefined;
      throw failure;
    }
    return { output, actionResult: buildMariWorkspaceActionResult(action, result, args.reason) ?? undefined };
  }

  /**
   * The session id this run's database commands carry, naming its Mari chat, so the
   * change cards they create belong to that chat (#6842).
   */
  private runSessionId(): string {
    return mariWorkspaceSessionId(this.getRun().decisionContext?.chatId);
  }

  private withMariRuntimeEnv(env: NodeJS.ProcessEnv, mariCliBinDir: string) {
    env.MARI_WORKSPACE_SESSION_ID = this.runSessionId();
    env.MARI_SERVER_URL = `${getServerProtocol()}://127.0.0.1:${getPort()}`;
    env.MARINARA_PI_API_KEY = RUNTIME_API_KEY;
    env.DATA_DIR = DATA_DIR;
    return prependPathEntry(env, mariCliBinDir);
  }

  async ensureMariCliShim() {
    // #11270: only her shell puts these on its PATH, and the installed app gives her none. Its shims would also find no
    // `node` there (the app runs on Electron's) and no source to fall back on.
    if (!getHostCapabilities().sourceCheckout) return null;
    const binDir = dataPath(DATA_DIR, "mariWorkspace", "bin");
    await makeFolder(binDir);
    const posixCliPath = join(binDir, "mari");
    const cmdCliPath = join(binDir, "mari.cmd");
    const powershellCliPath = join(binDir, "mari.ps1");
    const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
    const distCli = join(packageRoot, "dist", "bin", "mari.js");
    const sourceCli = join(packageRoot, "src", "bin", "mari.ts");
    const posixShell = process.platform === "android" ? "/data/data/com.termux/files/usr/bin/sh" : "/bin/sh";
    const posixScript = `#!${posixShell}
DIST_CLI=${shellQuote(distCli)}
SOURCE_CLI=${shellQuote(sourceCli)}
if [ -f "$DIST_CLI" ]; then
  exec node "$DIST_CLI" "$@"
fi
exec pnpm exec tsx "$SOURCE_CLI" "$@"
`;
    const cmdScript = `@echo off\r
setlocal\r
set "DIST_CLI=${distCli}"\r
set "SOURCE_CLI=${sourceCli}"\r
if exist "%DIST_CLI%" (\r
  node "%DIST_CLI%" %*\r
  exit /b %ERRORLEVEL%\r
)\r
pnpm exec tsx "%SOURCE_CLI%" %*\r
exit /b %ERRORLEVEL%\r
`;
    const powershellScript = `$DistCli = ${powershellQuote(distCli)}
$SourceCli = ${powershellQuote(sourceCli)}
if (Test-Path -LiteralPath $DistCli) {
  & node $DistCli @args
  exit $LASTEXITCODE
}
& pnpm exec tsx $SourceCli @args
exit $LASTEXITCODE
`;
    await Promise.all([
      writeWorkspaceText(posixCliPath, posixScript, 0o755),
      writeWorkspaceText(cmdCliPath, cmdScript),
      writeWorkspaceText(powershellCliPath, powershellScript),
    ]);
    this.withMariRuntimeEnv(process.env, binDir);
    if (!pathExists(posixCliPath) || !pathExists(cmdCliPath) || !pathExists(powershellCliPath)) {
      logger.warn("[Professor Mari] failed to create one or more mari CLI shims at %s", binDir);
    }
    return binDir;
  }
}
