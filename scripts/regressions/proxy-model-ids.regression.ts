import assert from "node:assert/strict";
import { test } from "node:test";
import {
  capabilityModelId,
  catalogModelId,
  findKnownModel,
  impliesProxyThinking,
  isClaudeAlwaysThinkingMediumDefaultModel,
  isClaudeManualThinkingModel,
  isClaudePreservedThinkingModel,
  isClaudeSonnet55Model,
  isClaudeStrictRequestModel,
  isGeminiArgonOrCarbonModel,
  isXaiConfigurableReasoningModel,
  isZaiMaxReasoningEffortModel,
  rankModelMoveCandidates,
  resolveProviderReasoningEffort,
  shouldSuppressUnknownModelParameters,
  supportsXhighReasoningEffort,
} from "../../packages/shared/src/constants/model-lists.js";
import { relevantGenerationParameters } from "../../packages/shared/src/constants/generation-parameter-relevance.js";
import {
  AnthropicProvider,
  applyAnthropicToolChoice,
  supportsAnthropicThinkingDisable,
} from "../../packages/server/src/services/llm/providers/anthropic.provider.js";
import { OpenAIProvider } from "../../packages/server/src/services/llm/providers/openai.provider.js";
import {
  ClaudeSubscriptionProvider,
  __setSdkForTesting,
} from "../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import { rejectsFinalAssistantMessage } from "../../packages/server/src/services/generation/generation-parameters.js";
import { resolveReasoningMacroValue } from "../../packages/server/src/services/generation/provider-generation-runtime.js";
import type { APIProvider } from "../../packages/shared/src/types/connection.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

// Proxy and gateway ids on their native provider must get the catalog model's capabilities, while the request keeps
// the configured id. Ids come from the proxies' public model lists and docs (October 2026): LinkAPI and new-api,
// AiHubMix, Chutes, Poe, CLIProxyAPI, OpenRouter/NanoGPT, Bifrost/LiteLLM and Bedrock/Vertex naming.
// Wire-level fixture; no provider calls or credentials.
const requests: Array<Record<string, any>> = [];
const server = await startFakeProvider((request, response, raw) => {
  requests.push(JSON.parse(raw));
  response.writeHead(200, { "content-type": "application/json" });
  response.end(
    JSON.stringify(
      request.url?.endsWith("/chat/completions")
        ? {
            choices: [{ message: { content: "Hello" }, finish_reason: "stop" }],
            usage: { prompt_tokens: 1, completion_tokens: 1 },
          }
        : {
            content: [{ type: "text", text: "Hello" }],
            stop_reason: "end_turn",
            usage: { input_tokens: 1, output_tokens: 1 },
          },
    ),
  );
});
const anthropic = new AnthropicProvider(server.origin, "fixture");

try {
  await test("proxy ids resolve to the catalog model they serve", () => {
    const cases: Array<[APIProvider, string, string]> = [
      ["anthropic", "[次]claude-opus-4-6-thinking", "claude-opus-4-6"],
      ["anthropic", "[SP]claude-opus-4-6", "claude-opus-4-6"],
      ["anthropic", "claude-sonnet-4-6-thinking", "claude-sonnet-4-6"],
      ["anthropic", "claude-opus-4-7-r", "claude-opus-4-7"],
      ["anthropic", "【限时】 claude-opus-4-8", "claude-opus-4-8"],
      ["anthropic", "[次]claude-opus-5-5", "claude-opus-5-5"],
      ["anthropic", "[次]claude-opus-5-6", "claude-opus-5-6"],
      ["claude_subscription", "claude-sonnet-5-6[1m]", "claude-sonnet-5-6"],
      ["anthropic", "anthropic/claude-opus-4-6", "claude-opus-4-6"],
      ["google", "[次]gemini-2.5-pro", "gemini-2.5-pro"],
      ["google", "gemini-3.1-pro-preview-r", "gemini-3.1-pro-preview"],
      ["xai", "[次]grok-4.7", "grok-4.7"],
      ["deepseek", "[SP]deepseek-v4-pro", "deepseek-v4-pro"],
      ["zai", "[次]glm-5.3", "glm-5.3"],
      ["nanogpt", "claude-opus-4-6:thinking", "claude-opus-4-6"],
      ["custom", "[free]deepseek-v4-pro-nothinking", "deepseek-v4-pro"],
      // new-api / one-api forks: budget and effort tails, @-modifiers.
      ["anthropic", "claude-opus-4-6-thinking-8192", "claude-opus-4-6"],
      ["anthropic", "claude-opus-4-6-high", "claude-opus-4-6"],
      ["anthropic", "claude-opus-4-6@thinking:on", "claude-opus-4-6"],
      ["openai", "gpt-5.4-xhigh", "gpt-5.4"],
      // AiHubMix: -think / -nothink, -search, effort tails, Vertex-style @date.
      ["anthropic", "claude-sonnet-4-5-think", "claude-sonnet-4-5"],
      ["google", "gemini-3.1-flash-lite-nothink", "gemini-3.1-flash-lite"],
      ["google", "gemini-3-flash-preview-search", "gemini-3-flash-preview"],
      ["openai", "gpt-5.4-high", "gpt-5.4"],
      ["anthropic", "claude-3-haiku@20240307", "claude-3-haiku-20240307"],
      // Chutes: organisation path, casing, -TEE and a date pin.
      ["custom", "zai-org/GLM-5.1-TEE", "glm-5.1"],
      ["custom", "deepseek-ai/DeepSeek-V4-Flash-0731-TEE", "deepseek-v4-flash"],
      ["custom", "moonshotai/Kimi-K2.6-TEE", "kimi-k2.6"],
      // Poe and OpenRouter: dotted Claude versions.
      ["anthropic", "claude-opus-4.6", "claude-opus-4-6"],
      ["openrouter", "anthropic/claude-sonnet-4.5:thinking", "claude-sonnet-4-5"],
      ["openai", "o3-mini-high", "o3-mini"],
      // CLIProxyAPI: (level|budget) modifiers and provider:// prefixes.
      ["anthropic", "claude-sonnet-4.5(none)", "claude-sonnet-4-5"],
      ["google", "openrouter://gemini-3-flash-preview(high)", "gemini-3-flash-preview"],
      // Claude Code 1M context alias.
      ["claude_subscription", "claude-opus-4-6[1m]", "claude-opus-4-6"],
      // Bifrost / LiteLLM provider paths, including Bedrock and Vertex ids behind them.
      ["anthropic", "bedrock/us.anthropic.claude-opus-4-1-v1:0", "claude-opus-4-1"],
      ["anthropic", "anthropic.claude-3-5-sonnet-20241022-v2:0", "claude-3-5-sonnet-20241022"],
      ["anthropic", "vertex_ai/claude-opus-4-1@20250805", "claude-opus-4-1-20250805"],
      ["xai", "xai/grok-4.20-multi-agent-0309", "grok-4.20-multi-agent"],
      // Date pins.
      ["anthropic", "claude-sonnet-4-5-20250929", "claude-sonnet-4-5-20250929"],
      ["anthropic", "claude-opus-4-1-20250805", "claude-opus-4-1-20250805"],
      ["anthropic", "claude-opus-4-6-20260205", "claude-opus-4-6"],
      ["openai", "gpt-4o-2024-08-06", "gpt-4o-2024-08-06"],
      ["openai", "gpt-5.6-sol-2026-09-30", "gpt-5.6-sol"], // a newer pin than the catalog lists
    ];
    for (const [provider, id, expected] of cases) {
      assert.equal(findKnownModel(provider, id)?.id, expected, `${provider} ${id}`);
      assert.equal(shouldSuppressUnknownModelParameters(provider, id), false, `${provider} ${id}`);
    }
  });

  await test("Bedrock ids resolve with or without their version suffix", () => {
    // AWS lists Claude ids with `anthropic.`, after a region or `global` for an inference profile. Older models end in
    // `-v1:0` or `-v1`, Sonnet 4.6 and everything from Opus 4.7 on in nothing.
    // https://docs.aws.amazon.com/bedrock/latest/userguide/model-cards.html
    for (const provider of ["anthropic", "claude_subscription", "custom"] as const) {
      for (const [wrapped, expected] of [
        ["us.anthropic.claude-sonnet-5-5", "claude-sonnet-5-5"],
        ["global.anthropic.claude-fable-5-2", "claude-fable-5-2"],
        ["anthropic.claude-opus-5-6", "claude-opus-5-6"],
        ["eu.anthropic.claude-sonnet-4-6", "claude-sonnet-4-6"],
        ["jp.anthropic.claude-haiku-5-5", "claude-haiku-5-5"],
        ["us-gov.anthropic.claude-opus-5-5", "claude-opus-5-5"],
        ["bedrock/au.anthropic.claude-opus-4-7", "claude-opus-4-7"],
      ] as const) {
        for (const id of [wrapped, `${wrapped}-v1`, `${wrapped}-v1:0`]) {
          assert.equal(findKnownModel(provider, id)?.id, expected, `${provider} ${id}`);
          assert.equal(shouldSuppressUnknownModelParameters(provider, id), false, `${provider} ${id}`);
        }
      }
      // Claude 2's Bedrock ids, a later version and near misses do not borrow another model.
      for (const id of [
        "anthropic.claude-v2:1",
        "us.anthropic.claude-sonnet-5-50",
        "us.anthropic.xclaude-sonnet-5-5",
        "us.notanthropic.claude-sonnet-5-5",
        "claude-sonnet-5-5-v1",
      ]) {
        assert.equal(findKnownModel(provider, id), undefined, `${provider} ${id}`);
      }
    }
    // Only Claude's wrapper comes off: other vendors' Bedrock ids and names that end like a version stay.
    for (const id of [
      "amazon.nova-pro-v1",
      "deepseek.v3-v1",
      "mistral.mistral-large-3",
      "mimo-v2",
      "claude-opus-5-v2",
    ]) {
      assert.equal(catalogModelId(id), id, id);
    }
    // A Model that moves off a Bedrock gateway finds the same model by its plain id.
    assert.deepEqual(
      rankModelMoveCandidates("global.anthropic.claude-fable-5-2", [
        { id: "claude-fable-5-1" },
        { id: "claude-fable-5-2" },
      ]),
      [{ model: { id: "claude-fable-5-2" }, match: "catalog", variant: false }],
    );
  });

  await test("real ids are not over-normalized", () => {
    // Real catalog ids that end like a proxy suffix match as they are.
    for (const [provider, id] of [
      ["cohere", "command-r"],
      ["openai", "gpt-5.1-codex-max"],
      ["xai", "grok-4-0709"],
      ["xai", "grok-4-fast-reasoning"],
      ["zai", "glm-4-32b-0414-128k"],
    ] as const) {
      assert.equal(findKnownModel(provider, id)?.id, id, id);
    }
    // Real distinct models whose base is not a catalog model stay unknown rather than borrowing another model.
    assert.equal(findKnownModel("custom", "kimi-k2-thinking"), undefined);
    assert.equal(findKnownModel("custom", "grok-4-1-fast-reasoning"), undefined);
    // Dash-joined channel prefixes (AiHubMix `cc-`, `sf-`) cannot be told apart from a model name, so they stay.
    assert.equal(findKnownModel("custom", "cc-kimi-k2.6"), undefined);
    for (const id of ["claude-opus-4-6x", "claude-opus-4-6-thinking-extra", "[次]", "claude-opus-4-6-turbo"]) {
      assert.equal(findKnownModel("anthropic", id), undefined, id);
      assert.equal(shouldSuppressUnknownModelParameters("anthropic", id), true, id);
    }
    assert.equal(findKnownModel("custom", "claude-opus-5.50"), undefined);
    assert.equal(capabilityModelId(" Anthropic/Claude-Opus-4-6 "), "anthropic/claude-opus-4-6");
    assert.equal(capabilityModelId("[次][SP]claude-opus-4-6"), "claude-opus-4-6");
    assert.equal(capabilityModelId("claude-opus-4-6@thinking:on@effort:high"), "claude-opus-4-6");
    assert.equal(capabilityModelId("claude-opus-4-6 (high)"), "claude-opus-4-6");
    assert.equal(capabilityModelId("claude-opus-5-5 [1m]"), "claude-opus-5-5");
    assert.equal(capabilityModelId("claude-opus-5-5 @thinking:high"), "claude-opus-5-5");
    assert.equal(supportsAnthropicThinkingDisable("claude-opus-5[1m]"), true);
    // Crafted 100k-character ids (connections can be imported) must not stall the scans.
    const started = performance.now();
    findKnownModel("custom", "x" + "-1234".repeat(20_000));
    capabilityModelId("x" + ")@".repeat(50_000));
    assert.ok(performance.now() - started < 1000, "long ids resolve quickly");
    assert.equal(capabilityModelId("@cf/meta/llama-3-8b"), "@cf/meta/llama-3-8b");
    for (const id of [
      "claude-opus-4-6-nothinking",
      "claude-opus-4-6-no-thinking",
      "claude-opus-4-6-non-thinking",
      "claude-opus-4-6-nothink",
      "claude-opus-4-6-thinking-0",
      "claude-opus-4-6@thinking:off",
      "claude-sonnet-4.5(none)",
      "claude-sonnet-4-5(free)",
      "claude-sonnet-4-5(none)[free]",
      "claude-opus-4-6()",
      "claude-opus-4-6[1m]",
      "gemini-2.0-flash-thinking-exp",
      "claude-opus-4-6",
      "gpt-5.4",
    ]) {
      assert.equal(impliesProxyThinking(id), false, id);
    }
    for (const id of [
      "[次]claude-opus-4-6-thinking",
      "claude-opus-4-6-thinking-8192",
      "claude-sonnet-4-5-think",
      "claude-opus-4-6-high",
      "claude-opus-4-6@thinking:16000",
      "claude-sonnet-4.5(high)",
      "claude-sonnet-4-5(high)[free]",
      "claude-opus-4-6@thinking:on[1m]",
      "gpt-5.4-high",
      "o3-mini-high",
    ]) {
      assert.equal(impliesProxyThinking(id), true, id);
    }
  });

  await test("capability predicates read through the channel tag", () => {
    assert.equal(supportsXhighReasoningEffort("[次]claude-opus-4-7-thinking"), true);
    assert.equal(supportsXhighReasoningEffort("[次]claude-opus-4-6"), false);
    // Opus 5.5, Opus 5.6 and Sonnet 5.6 cannot turn thinking off and default to medium effort, behind any proxy form.
    for (const id of [
      "[SP]claude-opus-5-5-r",
      "claude-opus-5-5[1m]",
      "claude-opus-5-5@thinking:on",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "[次]claude-opus-5-6",
      "claude-sonnet-5-6[1m]",
      "claude-opus-5-6@thinking:on",
      "anthropic/claude-opus-5.6",
      "anthropic/claude-sonnet-5.6:thinking",
      "claude-sonnet-5.6",
      "global.anthropic.claude-opus-5-6",
    ]) {
      assert.equal(isClaudeAlwaysThinkingMediumDefaultModel(id), true, id);
      assert.equal(supportsAnthropicThinkingDisable(id), false, id);
    }
    // Sonnet 5.5 turns thinking off with between_tools, older 5.x ids with disabled; undocumented ids stay out.
    for (const id of ["claude-sonnet-5-5", "anthropic/claude-sonnet-5.5", "claude-opus-5", "claude-sonnet-5"]) {
      assert.equal(isClaudeAlwaysThinkingMediumDefaultModel(id), false, id);
    }
    for (const id of ["claude-opus-5-60", "claude-sonnet-5-7", "claude-opus-5-7", "claude-haiku-5-6"]) {
      assert.equal(isClaudeAlwaysThinkingMediumDefaultModel(id), false, id);
    }
    // Models with preserved thinking are recognized behind Bedrock's IDs too. Opus 5, Sonnet 5 and Fable 5 have none.
    for (const id of [
      "us.anthropic.claude-sonnet-5-5",
      "global.anthropic.claude-fable-5-2",
      "anthropic.claude-mythos-5-2",
      "us.anthropic.claude-fable-5-1",
      "anthropic.claude-haiku-5-5",
      "global.anthropic.claude-opus-5-6",
      "anthropic/claude-sonnet-5.5",
    ]) {
      assert.equal(isClaudePreservedThinkingModel(id), true, id);
    }
    for (const id of ["us.anthropic.claude-opus-5", "anthropic.claude-sonnet-5", "global.anthropic.claude-fable-5"]) {
      assert.equal(isClaudePreservedThinkingModel(id), false, id);
    }
    assert.equal(isGeminiArgonOrCarbonModel("[次]gemini-4-argon"), true);
    assert.equal(isGeminiArgonOrCarbonModel("[次]gemini-4-carbon"), true);
    assert.equal(isGeminiArgonOrCarbonModel("gemini-4-carbonate"), false);
    assert.equal(isXaiConfigurableReasoningModel("[次]grok-4.7"), true);
    assert.equal(isZaiMaxReasoningEffortModel("[次]glm-5.3"), true);
    assert.equal(
      resolveProviderReasoningEffort({
        provider: "anthropic",
        model: "[次]claude-opus-4-7-thinking",
        reasoningEffort: "maximum",
      }),
      "max",
    );
    assert.equal(
      resolveProviderReasoningEffort({ provider: "google", model: "[次]gemini-4-argon", reasoningEffort: null }),
      "medium",
    );

    const thinking = relevantGenerationParameters({ provider: "anthropic", model: "[次]claude-opus-4-6-thinking" });
    assert.equal(thinking.has("reasoningEffort"), true);
    assert.equal(thinking.has("temperature"), false);
    const plain = relevantGenerationParameters({
      provider: "anthropic",
      model: "[SP]claude-opus-4-6",
      reasoningEffort: null,
    });
    assert.equal(plain.has("reasoningEffort"), true);
    assert.equal(plain.has("temperature"), true);
    // A GPT-5 effort tail reasons upstream, so temperature is hidden even with effort off; the bare model keeps it.
    const tail = relevantGenerationParameters({ provider: "openai", model: "gpt-5.4-high", reasoningEffort: null });
    assert.equal(tail.has("temperature"), false);
    assert.equal(tail.has("reasoningEffort"), true);
    const bare = relevantGenerationParameters({ provider: "openai", model: "gpt-5.4", reasoningEffort: null });
    assert.equal(bare.has("temperature"), true);
  });

  await test("Anthropic sends effort for a proxy id and keeps the configured id", async () => {
    const model = "[次]claude-opus-4-6-thinking";
    const base = {
      model,
      stream: false,
      maxTokens: 100_000,
      temperature: 0.7,
      topK: 32,
      captureReasoning: true,
    } as const;

    await anthropic.chatComplete([{ role: "user", content: "Hi" }], {
      ...base,
      enableThinking: true,
      reasoningEffort: "high",
    });
    let body = requests.at(-1)!;
    assert.equal(body.model, model);
    assert.deepEqual(body.thinking, { type: "adaptive", display: "summarized" });
    assert.equal(body.output_config.effort, "high");
    // Opus 4.6 writes up to 128K tokens, so the 100K reply plus thinking headroom fits under its limit.
    // https://platform.claude.com/docs/en/about-claude/models/overview
    assert.ok(body.max_tokens > 100_000 && body.max_tokens <= 128_000, "Opus 4.6 output limit applies");
    for (const sampler of ["temperature", "top_k", "top_p"]) assert.equal(sampler in body, false, sampler);

    // Effort off: the proxy still thinks, so sampling and forced tool choice stay out.
    await anthropic.chatComplete([{ role: "user", content: "Hi" }], {
      ...base,
      tools: [
        { type: "function", function: { name: "lookup", description: "Look up", parameters: { type: "object" } } },
      ],
      toolChoice: "required",
    });
    body = requests.at(-1)!;
    assert.equal(body.model, model);
    assert.equal(body.thinking, undefined);
    assert.deepEqual(body.tool_choice, { type: "auto" });
    for (const sampler of ["temperature", "top_k", "top_p"]) assert.equal(sampler in body, false, sampler);

    // Custom parameters cannot bring a sampler back for a thinking id.
    await anthropic.chatComplete([{ role: "user", content: "Hi" }], {
      ...base,
      customParameters: { temperature: 0.2 },
    });
    body = requests.at(-1)!;
    assert.equal("temperature" in body, false, "custom temperature");

    // A tagged id without a thinking suffix keeps its samplers when effort is off.
    await anthropic.chatComplete([{ role: "user", content: "Hi" }], { ...base, model: "[SP]claude-opus-4-6" });
    body = requests.at(-1)!;
    assert.equal(body.model, "[SP]claude-opus-4-6");
    assert.equal(body.temperature, 0.7);
  });

  await test("Bedrock IDs for Sonnet 5.5, Fable 5.2 and Mythos 5.2 get their strict request rules", async () => {
    // Bedrock puts a region and `anthropic.` before the ID and may add a version. These models refuse thinking off
    // (Sonnet 5.5 skips it only with between_tools), forced tool choice and sampling there as everywhere.
    const sonnet = [
      "us.anthropic.claude-sonnet-5-5-v1:0",
      "bedrock/global.anthropic.claude-sonnet-5-5-v1",
      "anthropic.claude-sonnet-5-5",
    ];
    const ids = [
      ...sonnet,
      "global.anthropic.claude-fable-5-2-v1:0",
      "us.anthropic.claude-mythos-5-2-v1:0",
      "global.anthropic.claude-fable-5-2",
    ];
    for (const id of ids) {
      assert.equal(isClaudeStrictRequestModel(id), true, id);
      assert.equal(isClaudeSonnet55Model(id), sonnet.includes(id), id);
      // The Assistant Prefill goes into the history on a gateway too.
      assert.equal(rejectsFinalAssistantMessage("custom", id), true, id);
    }
    // Neighbouring IDs and later versions, whose rules are not published, stay out.
    for (const id of [
      "claude-sonnet-5-50",
      "us.anthropic.claude-sonnet-5-50",
      "us.anthropic.claude-sonnet-5-7",
      "anthropic.claude-sonnet-5",
      "global.anthropic.claude-fable-5-20",
      "us.anthropic.claude-mythos-5-3",
      "us.anthropic.xclaude-sonnet-5-5",
    ]) {
      assert.equal(isClaudeStrictRequestModel(id), false, id);
      assert.equal(isClaudeSonnet55Model(id), false, id);
    }
    const tools = [
      {
        type: "function" as const,
        function: { name: "lookup", description: "Look up", parameters: { type: "object" } },
      },
    ];

    // Anthropic-format gateway: Off goes out as between_tools on Sonnet 5.5 and as low effort on the others.
    for (const model of ids) {
      await anthropic.chatComplete([{ role: "user", content: "Hi" }], {
        model,
        stream: false,
        reasoningEffort: "none",
        captureReasoning: true,
        tools,
        toolChoice: "required",
        temperature: 0.7,
        topK: 32,
      });
      const body = requests.at(-1)!;
      assert.equal(body.model, model);
      if (sonnet.includes(model)) {
        assert.deepEqual(body.thinking, { type: "between_tools" }, model);
        assert.equal(body.output_config?.effort, undefined, model);
      } else {
        assert.deepEqual(body.thinking, { type: "adaptive", display: "summarized" }, model);
        assert.equal(body.output_config.effort, "low", model);
      }
      assert.deepEqual(body.tool_choice, { type: "auto" }, model);
      for (const sampler of ["temperature", "top_k", "top_p"])
        assert.equal(sampler in body, false, `${model} ${sampler}`);
    }

    // OpenAI-compatible gateway: Off goes out as low, and custom samplers and forced tools are dropped.
    const gateway = new OpenAIProvider(`${server.origin}/v1`, "fixture", undefined, undefined, undefined, "custom");
    for (const model of ids) {
      await gateway.chatComplete(
        [
          { role: "user", content: "Hi" },
          { role: "assistant", content: "The door" },
        ],
        {
          model,
          stream: false,
          reasoningEffort: "none",
          temperature: 0.5,
          customParameters: { temperature: 0.6, top_p: 0.9, top_k: 20 },
          tools,
          toolChoice: "required",
        },
      );
      const body = requests.at(-1)!;
      assert.equal(body.reasoning_effort, "low", model);
      assert.equal(body.tool_choice, "auto", model);
      for (const sampler of ["temperature", "top_p", "top_k"])
        assert.equal(sampler in body, false, `${model} ${sampler}`);
      assert.equal(body.messages.at(-1).role, "user", `${model} continues instead of prefilling`);
      assert.equal(
        resolveReasoningMacroValue({
          connection: { provider: "custom", model, defaultParameters: null },
          chatMode: "roleplay",
          chatParameters: null,
          baseReasoningEffort: null,
        }),
        "low",
        `${model} {{reasoning}}`,
      );
    }

    // Claude (Subscription) with Claude Code on Bedrock: the Agent SDK cannot send between_tools, so Off thinks at low.
    let sdkOptions: Record<string, any> = {};
    __setSdkForTesting({
      query: ((args: { options: Record<string, any> }) => {
        sdkOptions = args.options;
        return (async function* () {
          yield {
            type: "stream_event",
            event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hello" } },
          };
          yield {
            type: "result",
            subtype: "success",
            result: "",
            usage: { input_tokens: 1, output_tokens: 1 },
            modelUsage: { [args.options.model]: {} },
            fast_mode_state: "off",
          };
        })();
      }) as never,
    });
    try {
      const subscription = new ClaudeSubscriptionProvider("", "");
      for (const model of ids) {
        await subscription.chatComplete([{ role: "user", content: "Hi" }], {
          model,
          stream: true,
          reasoningEffort: "none",
          captureReasoning: true,
        });
        assert.deepEqual(sdkOptions.thinking, { type: "adaptive", display: "summarized" }, model);
        assert.equal(sdkOptions.effort, "low", model);
      }
      // Claude 4.5 thinks with a fixed budget and takes no effort, behind Bedrock's IDs as by its plain ID.
      for (const model of [
        "claude-haiku-4-5",
        "us.anthropic.claude-haiku-4-5",
        "anthropic.claude-sonnet-4-5",
        "us-gov.anthropic.claude-sonnet-4-5-20250929-v1:0",
        "bedrock/global.anthropic.claude-opus-4-5-20251101-v1:0",
      ]) {
        await subscription.chatComplete([{ role: "user", content: "Hi" }], {
          model,
          stream: true,
          maxTokens: 4000,
          enableThinking: true,
          reasoningEffort: "high",
        });
        assert.deepEqual(sdkOptions.thinking, { type: "enabled", budgetTokens: 4000 }, model);
        assert.equal(sdkOptions.effort, undefined, model);
        const shown = relevantGenerationParameters({ provider: "claude_subscription", model });
        assert.equal(shown.has("reasoningEffort"), false, model);
      }
      // Wrapped models with adaptive thinking keep it, and a look-alike wrapper is not Claude 4.5.
      for (const id of [
        "us.anthropic.claude-sonnet-4-6",
        "anthropic.claude-haiku-5-5",
        "global.anthropic.claude-opus-4-7",
        "us.notanthropic.claude-haiku-4-5",
      ]) {
        assert.equal(isClaudeManualThinkingModel(id), false, id);
      }
    } finally {
      __setSdkForTesting(null);
    }
  });

  await test("rules that name exact Claude models read Bedrock IDs as their plain ID", async () => {
    const tools = [
      {
        type: "function" as const,
        function: { name: "lookup", description: "Look up", parameters: { type: "object" } },
      },
    ];
    const send = async (model: string) => {
      await anthropic.chatComplete(
        [
          { role: "system", content: "Top" },
          { role: "user", content: "Hi" },
          { role: "system", content: "The door opens" },
        ],
        { model, stream: false, tools, toolChoice: "required" },
      );
      const body = requests.at(-1)!;
      assert.equal(body.model, model);
      return { toolChoice: body.tool_choice?.type, historyRole: body.messages[1]?.role ?? "user" };
    };
    const bedrockForms = (id: string) =>
      ["anthropic.", "us.anthropic.", "global.anthropic.", "us-gov.anthropic.", "bedrock/eu.anthropic."].flatMap(
        (wrapper) => ["", "-v1", "-v1:0"].map((version) => `${wrapper}${id}${version}`),
      );

    // These models take a system message inside the history. Fable 5.1 and the Mythos models refuse a forced tool choice.
    for (const [id, toolChoice] of [
      ["claude-opus-4-8", "any"],
      ["claude-opus-5", "any"],
      ["claude-haiku-5-5", "any"],
      ["claude-fable-5", "any"],
      ["claude-fable-5-1", "auto"],
      ["claude-mythos-5", "auto"],
      ["claude-mythos-5-1", "auto"],
    ] as const) {
      // A Vertex date pin comes off too, as it did before the Bedrock forms were read.
      for (const model of [id, `${id}@20261001`, ...bedrockForms(id)]) {
        assert.deepEqual(await send(model), { toolChoice, historyRole: "system" }, model);
      }
    }
    // Another Claude model keeps the forced tool choice and gets the text as the user's.
    for (const model of bedrockForms("claude-opus-4-7")) {
      assert.deepEqual(await send(model), { toolChoice: "any", historyRole: "user" }, model);
    }
    // So do later versions and look-alike wrappers. The catalog does not know them, so their requests carry no tools
    // and the tool rule is read on its own.
    for (const model of [
      "claude-fable-5-10",
      "us.anthropic.claude-fable-5-10",
      "global.anthropic.claude-fable-5-3-v1:0",
      "us.anthropic.claude-opus-4-80",
      "us.anthropic.claude-opus-5-7",
      "us.anthropic.claude-haiku-5-50",
      "us.notanthropic.claude-fable-5-1",
      "us.anthropic.xclaude-fable-5-1",
      "us.amazon.claude-fable-5-1-v1:0",
    ]) {
      assert.deepEqual(await send(model), { toolChoice: undefined, historyRole: "user" }, model);
      assert.equal(applyAnthropicToolChoice({}, { model, tools, toolChoice: "required" }), "applied", model);
    }
  });
} finally {
  await server.close();
}
