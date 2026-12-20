// LLM Provider — Grok CLI (Subscription via local Grok Build auth)
//
// Routes chat requests through the locally-installed `grok` CLI so users can
// use their SuperGrok / X Premium+ CLI subscription without an xAI API key.
// This provider deliberately runs Grok in one-shot, no-tool mode: Marinara owns
// the prompt pipeline, command parsing, and tool execution.
import { BaseLLMProvider, type ChatMessage, type ChatOptions, type LLMUsage } from "../base-provider.js";
import { isDebugAgentsEnabled } from "../../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../../lib/logger.js";
import {
  getGrokScratchDir,
  removeGrokPromptFile,
  runGrokCliCommand,
  writeGrokPromptFile,
  type GrokCliCommandResult,
} from "../../../platform/grok-cli.js";
import { estimateTextTokens } from "@marinara-engine/shared";
import {
  buildGrokPrompt,
  compactGrokError,
  grokCliChatArgs,
  grokInstallHint,
  GROK_CLI_MAX_TURNS,
  GROK_CLI_SAFE_HEADLESS_MODEL_ID,
  normalizeGrokCliContextWindow,
  normalizeGrokCliModelForFlag,
  parseGrokCliJsonResult,
  parseGrokCliModelsOutput,
  preferHeadlessGrokCliModels,
  stripAnsi,
  type GrokCliModel,
} from "./grok-cli-format.js";

export { parseGrokCliJsonResult } from "./grok-cli-format.js";

const GROK_MODELS_TIMEOUT_MS = 30 * 1000;
const GROK_REQUEST_TIMEOUT_MS = 10 * 60 * 1000;

export async function fetchGrokCliModels(): Promise<GrokCliModel[]> {
  const result = await runGrokCliCommand(["models"], {
    timeoutMs: GROK_MODELS_TIMEOUT_MS,
    timeoutLabel: "models lookup",
  });
  if (result.code !== 0) {
    const detail = compactGrokError(
      result.stderr,
      result.stdout,
      `grok models exited with code ${result.code ?? "unknown"}`,
    );
    throw new Error(`Failed to fetch Grok CLI models: ${detail}. ${grokInstallHint()}`);
  }

  const models = parseGrokCliModelsOutput([result.stdout, result.stderr].filter((part) => part.trim()).join("\n"));
  if (!models.length) {
    throw new Error("Grok CLI did not return any model IDs. Run `grok models` in a terminal to inspect the output.");
  }
  return preferHeadlessGrokCliModels(models);
}

export class GrokSubscriptionProvider extends BaseLLMProvider {
  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    const configuredMaxTokens = this.applyMaxTokensCap(options.maxTokens ?? 4096);
    const maxContext = normalizeGrokCliContextWindow(options.maxContext ?? this.maxContextValue ?? undefined);
    const contextFit = this.fitMessagesToContext(messages, {
      ...options,
      maxContext,
      maxTokens: configuredMaxTokens,
      tools: undefined,
      suppressModelParameters: true,
    });
    this.logContextTrim(contextFit, options.model);

    const prompt = buildGrokPrompt(contextFit.messages);
    const cliModel = normalizeGrokCliModelForFlag(options.model);

    const debugOverrideEnabled = options.debugMode === true || isDebugAgentsEnabled();
    // The prompt goes via --prompt-file rather than an inline `-p` argv string:
    // OS argv limits (128 KiB per exec argument on Linux, ~32 KiB command lines
    // on Windows) kill the spawn once transcripts grow — reachable even under
    // the old 32k-token clamp, since it estimated chars while the OS counts
    // bytes (multibyte-heavy chats). Unique filename because parallel agent and
    // chat requests share the prompt dir; removed after the CLI exits. Keep
    // prompt files outside --cwd so the model's file tools cannot discover the
    // transcript by listing the CLI workspace.
    const grokScratchDir = await getGrokScratchDir();
    const promptFile = await writeGrokPromptFile(prompt);
    const args = grokCliChatArgs(promptFile, grokScratchDir, cliModel);

    logger.debug(
      "[grok-subscription] running grok CLI model=%s promptChars=%d maxContext=%d",
      cliModel || "(cli default)",
      prompt.length,
      maxContext,
    );
    logDebugOverride(debugOverrideEnabled, "[debug/grok-subscription] final prompt:\n%s", prompt);

    try {
      let result: GrokCliCommandResult;
      try {
        result = await runGrokCliCommand(args, {
          timeoutMs: GROK_REQUEST_TIMEOUT_MS,
          signal: options.signal,
          timeoutLabel: "request",
          inactivityTimeout: true,
        });
      } finally {
        await removeGrokPromptFile(promptFile);
      }

      if (result.code !== 0) {
        const detail = compactGrokError(
          result.stderr,
          result.stdout,
          `grok exited with code ${result.code ?? "unknown"}`,
        );
        if (cliModel && /unknown model id|couldn'?t set model|run `?grok models`?/i.test(detail)) {
          throw new Error(
            `Selected Grok CLI model "${cliModel}" is not available to this local CLI login. Click "Fetch Models from Grok CLI" and pick ${GROK_CLI_SAFE_HEADLESS_MODEL_ID} when it appears, or clear the model field to use the CLI default. Details: ${detail}`,
          );
        }
        if (/max turns reached/i.test(detail)) {
          throw new Error(
            `Grok CLI hit its headless turn limit after ${GROK_CLI_MAX_TURNS} turns. This usually happens when the CLI receives more context than the local subscription model can complete cleanly. Lower this connection's Max Context Window, leave the model blank, or select ${GROK_CLI_SAFE_HEADLESS_MODEL_ID}. Details: ${detail}`,
          );
        }
        throw new Error(
          `Grok CLI request failed: ${detail}. ${grokInstallHint()} HOME=${process.env.HOME ?? "unset"}.`,
        );
      }

      // A CLI that printed plain text instead still answers; its usage stays an estimate.
      const json = parseGrokCliJsonResult(result.stdout);
      const text = (json ? json.text : stripAnsi(result.stdout)).trim();
      if (!text) {
        const detail = compactGrokError(result.stderr, result.stdout, "empty response");
        throw new Error(`Grok CLI returned no content (${detail}).`);
      }

      yield text;
      if (json?.usage) return json.usage;
      const completionTokens = estimateTextTokens(text);
      const promptTokens = estimateTextTokens(prompt);
      return {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
        finishReason: "stop",
      };
    } catch (err) {
      // The caller logs the failure once; this names the model for debugging.
      logger.debug({ err }, "Grok CLI request failed for model %s", cliModel || "(cli default)");
      throw err;
    }
  }

  override async embed(_texts: string[], _model: string, _signal?: AbortSignal): Promise<number[][]> {
    throw new Error(
      "The Grok CLI (Subscription) provider does not support embeddings. Configure a separate embedding connection (OpenAI, Google, or local).",
    );
  }
}
