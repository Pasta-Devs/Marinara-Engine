import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The parameter panel only shows settings that change the request for the selected provider and model. This test is
// the source of truth for those rules: it changes one setting at a time and records which changes alter the request.
// Most providers use a fetch stub after request construction; ChatGPT uses its production Responses body builder before transport, and the
// subscription provider uses an SDK stub.
// The shared rules must match exactly, for effort on and effort off, so a provider change that makes a hidden setting
// matter (or a shown one stop mattering) fails here instead of silently misleading the panel.
const originalFetch = globalThis.fetch;
const root = mkdtempSync(join(tmpdir(), "marinara-param-relevance-"));
const previousCodexHome = process.env.CODEX_HOME;
process.env.DATA_DIR = root;
process.env.FILE_STORAGE_DIR = `${process.env.DATA_DIR}/storage`; // never the live store named in .env
process.env.CODEX_HOME = join(root, "codex-home");
mkdirSync(process.env.CODEX_HOME, { recursive: true });
const testTokenPayload = Buffer.from(JSON.stringify({ exp: 9_999_999_999 })).toString("base64url");
writeFileSync(
  join(process.env.CODEX_HOME, "auth.json"),
  JSON.stringify({
    auth_mode: "chatgpt",
    last_refresh: new Date().toISOString(),
    tokens: { access_token: `test.${testTokenPayload}.signature` },
  }),
);
// Every stubbed request fails on purpose; keep those expected provider errors out of the output.
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";

type ProbedKey =
  | "temperature"
  | "maxTokens"
  | "topP"
  | "topK"
  | "frequencyPenalty"
  | "presencePenalty"
  | "reasoningEffort"
  | "verbosity"
  | "serviceTier";
const PROBED: ProbedKey[] = [
  "temperature",
  "maxTokens",
  "topP",
  "topK",
  "frequencyPenalty",
  "presencePenalty",
  "reasoningEffort",
  "verbosity",
  "serviceTier",
];

try {
  const { createLLMProvider } = await import("../../packages/server/src/services/llm/provider-registry.js");
  const { OpenAIProvider } = await import("../../packages/server/src/services/llm/providers/openai.provider.js");
  const { OpenAIChatGPTProvider } =
    await import("../../packages/server/src/services/llm/providers/openai-chatgpt.provider.js");
  const { __setSdkForTesting, ClaudeSubscriptionProvider } =
    await import("../../packages/server/src/services/llm/providers/claude-subscription.provider.js");
  const {
    MODEL_LISTS,
    isClaudeNoSamplingModel,
    isGeminiArgonOrCarbonModel,
    resolveProviderReasoningEffort,
    shouldSuppressUnknownModelParameters,
  } = await import("../../packages/shared/src/constants/model-lists.js");
  const { resolveAgentConnectionParameters, withAlwaysOnThinkingHeadroom, withThinkingHeadroom } =
    await import("../../packages/server/src/services/generation/agent-generation-parameters.js");
  const { relevantGenerationParameters, reasoningEffortChoices, verbosityChoices } =
    await import("../../packages/shared/src/constants/generation-parameter-relevance.js");
  const { readOpenRouterModelCapabilities } =
    await import("../../packages/server/src/services/connections/model-catalog.js");
  const { resolveStoredChatOptions, supportsAssistantReasoningPrefill } =
    await import("../../packages/server/src/services/generation/generation-parameters.js");

  assert.deepEqual(
    readOpenRouterModelCapabilities({
      supported_parameters: ["temperature", "reasoning", "max_completion_tokens", "unknown"],
    }),
    { supportedParameters: ["temperature", "reasoningEffort", "maxTokens"] },
    "OpenRouter catalog capabilities map only controls recognized by the panel",
  );
  assert.equal(
    readOpenRouterModelCapabilities({ supported_parameters: ["unknown"] }),
    undefined,
    "an unrecognized OpenRouter parameter list does not hide all controls",
  );
  let firstBody: string | null = null;
  globalThis.fetch = async (_url, init) => {
    if (firstBody === null) firstBody = String(init?.body ?? "");
    return new Response(JSON.stringify({ error: { message: "stub", type: "invalid_request_error" } }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  };
  const base = "http://127.0.0.1:7860";

  let sdkOptions: string | null = null;
  __setSdkForTesting({
    query: ((args: { options: Record<string, unknown> }) => {
      const {
        env: _env,
        abortController: _abort,
        canUseTool: _tool,
        hooks: _hooks,
        stderr: _stderr,
        ...rest
      } = args.options;
      if (sdkOptions === null) sdkOptions = JSON.stringify(rest);
      return (async function* () {
        yield { type: "result", subtype: "success", result: "", usage: { input_tokens: 1, output_tokens: 1 } };
      })();
    }) as never,
  });

  const requireRequestCapture = (captured: string | null, provider: string, model: string): string => {
    assert.ok(captured, `${provider}/${model} did not produce a request body`);
    return captured;
  };
  assert.throws(
    () => requireRequestCapture(null, "capture-fixture", "no-request"),
    /capture-fixture\/no-request did not produce a request body/,
    "a provider probe without a captured body must fail instead of comparing a sentinel",
  );

  type Values = {
    temperature: number;
    maxTokens: number;
    topP: number;
    topK: number;
    frequencyPenalty: number;
    presencePenalty: number;
    reasoningEffort: "minimal" | "low" | "medium" | "high" | "xhigh" | "maximum" | null;
    verbosity: string;
    serviceTier: string;
  };

  // Mirrors provider-generation-runtime.ts and the generate route's option mapping.
  const chatOptions = (provider: string, model: string, values: Values) => {
    const lower = model.toLowerCase();
    let temperature: number | undefined = values.temperature;
    let topP: number | undefined = values.topP;
    let topK = values.topK;
    let frequencyPenalty = values.frequencyPenalty;
    let presencePenalty = values.presencePenalty;
    if (isClaudeNoSamplingModel(lower)) {
      temperature = undefined;
      topP = undefined;
      topK = 0;
      frequencyPenalty = 0;
      presencePenalty = 0;
    } else if (/claude-(opus|sonnet)-4-[56]/.test(lower) || /claude-(opus|sonnet)-4\.[56]/.test(lower)) {
      topP = undefined;
      frequencyPenalty = 0;
      presencePenalty = 0;
    }
    const resolved = resolveProviderReasoningEffort({
      provider,
      model: lower,
      reasoningEffort: values.reasoningEffort,
    });
    return {
      model,
      stream: true,
      temperature,
      maxTokens: values.maxTokens,
      topP,
      topK: topK > 0 ? topK : undefined,
      frequencyPenalty: frequencyPenalty || undefined,
      presencePenalty: presencePenalty || undefined,
      enableThinking: !!resolved,
      reasoningEffort: values.reasoningEffort === null && !resolved ? "none" : (resolved ?? undefined),
      verbosity: values.verbosity,
      serviceTier: values.serviceTier,
      enabledParameters: Object.fromEntries(PROBED.map((key) => [key, true])),
    };
  };

  const capture = async (make: () => any, provider: string, model: string, values: Values, sdk: boolean) => {
    firstBody = null;
    sdkOptions = null;
    const instance = make();
    if (provider === "openai_chatgpt") {
      const delegated = await instance.delegate();
      const body = delegated.buildResponsesBody(
        [{ role: "user", content: "test" }],
        chatOptions(provider, model, values),
      );
      return JSON.stringify(body);
    }
    const run = (async () => {
      try {
        for await (const _chunk of instance.chat(
          [{ role: "user", content: "test" }],
          chatOptions(provider, model, values),
        )) {
          // drain
        }
      } catch {
        // The stub rejects every request; only the request body matters.
      }
    })();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        run,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error(`${provider}/${model} request capture timed out`)), 5000);
        }),
      ]);
    } finally {
      if (timeout) clearTimeout(timeout);
    }
    return requireRequestCapture(sdk ? sdkOptions : firstBody, provider, model);
  };

  const registry = (id: string, url: string) => () => createLLMProvider(id, url, "test");
  const cases: Array<{ provider: string; baseUrl: string; models: string[]; make: () => any; sdk?: boolean }> = [
    {
      provider: "openai",
      baseUrl: `${base}/v1`,
      models: [
        "gpt-4o",
        "gpt-4.1",
        "o3",
        "gpt-5",
        "gpt-5-mini-2025-08-07",
        "gpt-5-chat-latest",
        "gpt-5.1",
        "gpt-5.3-codex",
        "gpt-5.4",
        "gpt-5.6-sol",
        "gpt-6-astra",
        "gpt-6-sol",
        "gpt-6-luna",
        "gpt-6.1-sol",
        "gpt-6.2-sol",
        "gpt-6.2-astra",
        "gpt-6.3-astra",
        "some-unknown-model",
      ],
      make: registry("openai", `${base}/v1`),
    },
    {
      provider: "openrouter",
      baseUrl: `${base}/openrouter.ai/api/v1`,
      models: [
        "openai/gpt-5",
        "anthropic/claude-sonnet-4.5",
        "anthropic/claude-opus-5",
        "anthropic/claude-sonnet-5.5",
        "anthropic/claude-opus-5.6",
        "anthropic/claude-sonnet-5.6",
        "deepseek/deepseek-v4-pro",
        "meta-llama/llama-3.3-70b-instruct",
        "x-ai/grok-4.3",
        "google/gemini-3.5-flash",
        "google/gemini-3.1-pro",
        "google/gemini-4-argon",
        "google/gemini-4-argon:online",
        "google/gemini-4-carbon",
        "google/gemini-4-hydrogen",
        "google/gemini-4-neon",
        "google/gemini-helium",
        "google/gemini-3.8-flash",
      ],
      make: registry("openrouter", `${base}/openrouter.ai/api/v1`),
    },
    {
      provider: "nanogpt",
      baseUrl: `${base}/nano-gpt.com/api/v1`,
      models: [
        "TheDrummer/Artemis-v1.1",
        "gpt-5",
        "glm-4.6",
        "deepseek-v4-pro",
        "claude-opus-5",
        "claude-sonnet-5.6",
        "google/gemini-4-argon",
        "google/gemini-4-carbon",
        "gemini-3.7-flash",
      ],
      make: registry("nanogpt", `${base}/nano-gpt.com/api/v1`),
    },
    {
      provider: "xai",
      baseUrl: `${base}/api.x.ai/v1`,
      models: [
        "grok-4.3",
        "grok-4.5",
        "grok-4-1-fast",
        "grok-3",
        "grok-4.20-multi-agent",
        "grok-4",
        "grok-4-fast-reasoning",
        "grok-4-fast-non-reasoning",
        "grok-code-fast-1",
        "grok-4.20-0309-reasoning",
        "grok-4.20-0309-non-reasoning",
      ],
      make: registry("xai", `${base}/api.x.ai/v1`),
    },
    {
      provider: "mistral",
      baseUrl: `${base}/v1`,
      models: [
        "mistral-large-latest",
        "magistral-medium-latest",
        "unknown-mistral",
        "mistral-large-4-0",
        "mistral-medium-3-5",
        "mistral-small-latest",
        "zai-glm-5-3",
      ],
      make: registry("mistral", `${base}/v1`),
    },
    {
      provider: "zai",
      baseUrl: `${base}/api.z.ai/api/paas/v4`,
      models: ["glm-5.3", "glm-5.2", "glm-4.7", "glm-4.5-air", "glm-4-32b-0414-128k"],
      make: registry("zai", `${base}/api.z.ai/api/paas/v4`),
    },
    {
      provider: "cohere",
      baseUrl: `${base}/v1`,
      models: ["command-a-03-2025", "unknown-cohere"],
      make: registry("cohere", `${base}/v1`),
    },
    {
      provider: "arli",
      baseUrl: `${base}/v1`,
      models: ["Mistral-Nemo-12B-Instruct-2407", "unknown-arli"],
      make: registry("arli", `${base}/v1`),
    },
    {
      provider: "deepseek",
      baseUrl: `${base}/v1`,
      models: ["deepseek-flash", "deepseek-v4-pro", "deepseek-v4-flash", "some-unknown-deepseek-model"],
      make: registry("deepseek", `${base}/v1`),
    },
    {
      provider: "custom",
      baseUrl: `${base}/v1`,
      models: [
        "llama-3.3-70b",
        "gpt-5.5",
        "glm-4.6",
        "claude-opus-5",
        "claude-opus-4-5",
        "claude-sonnet-4-6",
        "gemini-3.8-flash",
      ],
      make: registry("custom", `${base}/v1`),
    },
    {
      provider: "some_future_provider",
      baseUrl: `${base}/v1`,
      models: ["whatever-1"],
      make: registry("some_future_provider", `${base}/v1`),
    },
    {
      provider: "anthropic",
      baseUrl: base,
      models: [
        "claude-haiku-4-5-20251001",
        "claude-sonnet-4-5",
        "claude-opus-4-6",
        "claude-opus-5",
        "claude-sonnet-5-5",
        "claude-3-7-sonnet-20250219",
        "claude-opus-4-20250514",
        "claude-opus-4-7",
        "claude-haiku-5-5",
        "claude-unknown-9",
      ],
      make: registry("anthropic", base),
    },
    {
      provider: "google",
      baseUrl: `${base}/v1beta`,
      models: [
        "gemini-2.5-pro",
        "gemini-2.5-flash",
        "gemini-3-pro-preview",
        "gemini-3.5-flash",
        "gemini-3.1-pro",
        "gemini-4-argon",
        "gemini-4-carbon",
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-helium",
        "gemini-3.6-flash",
        "gemini-3.5-flash-lite",
        "gemini-2.0-flash",
        "gemma-3-27b-it",
        "gemini-unknown",
      ],
      make: registry("google", `${base}/v1beta`),
    },
    {
      provider: "google_vertex",
      baseUrl: `${base}/v1/projects/p/locations/global`,
      models: [
        "gemini-2.5-flash",
        "gemini-3-pro-preview",
        "gemini-4-argon",
        "gemini-4-carbon",
        "gemini-4-neon",
        "gemini-helium",
        "gemini-3.8-flash",
        "gemini-unknown",
      ],
      make: registry("google_vertex", `${base}/v1/projects/p/locations/global`),
    },
    {
      provider: "openai_chatgpt",
      baseUrl: `${base}/v1`,
      models: [
        "gpt-6.2-sol",
        "gpt-6.2-astra",
        "gpt-6.1-sol",
        "gpt-5.6-sol",
        "gpt-5.6-luna",
        "gpt-6-astra",
        "gpt-5.5",
        "gpt-4o",
        "some-future-model",
      ],
      make: () => new OpenAIChatGPTProvider(`${base}/v1`, "test"),
    },
    {
      provider: "local_sidecar",
      baseUrl: `${base}/v1`,
      models: ["gemma-3-12b", "qwen3-8b"],
      make: () => new OpenAIProvider(`${base}/v1`, "local-sidecar", undefined, undefined, undefined, "local-sidecar"),
    },
    {
      provider: "claude_subscription",
      baseUrl: "",
      models: [
        "claude-opus-5",
        "claude-sonnet-5-5",
        "claude-fable-5-1",
        "claude-haiku-4-5-20251001",
        "claude-sonnet-4-6",
        "claude-unknown-9",
      ],
      make: () => new ClaudeSubscriptionProvider("", ""),
      sdk: true,
    },
  ];

  // Families without a saved list: the levels come from what each maker documents (REASONING_FAMILIES).
  const decemberModels = [
    "mistralai/mistral-5-flash",
    "moonshotai/kimi-k3.2-flash",
    "moonshotai/kimi-k3.1-pro",
    "minimax/minimax-m4",
    "deepseek/deepseek-v4.1-flash-1214",
    "qwen/qwen4-max",
    "z-ai/glm-5.4",
    "amazon/ergo-1.0",
    "meta/muse-ember-1.1",
    "stepfun/step-5",
    "prime-intellect/intellect-4",
    "upstage/solar-mini-4-5",
  ];
  const auditedModels: Record<string, string[]> = {
    openai: [
      "gpt-6.1-terra",
      "gpt-5-mini",
      "gpt-5-nano",
      "gpt-5.2",
      "gpt-5.2-codex",
      "gpt-5.3-codex",
      "gpt-5.4-pro",
      "gpt-5.5-pro",
    ],
    openai_chatgpt: ["gpt-6.1-terra", "gpt-6.3-astra", "gpt-5.2-codex", "gpt-5.3-codex", "gpt-5.4-pro", "gpt-5.5-pro"],
    anthropic: [
      "claude-opus-4-5",
      "claude-sonnet-4-6",
      "claude-opus-4-7",
      "claude-opus-4-8",
      "claude-opus-5-5",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "claude-haiku-5-5",
      "claude-fable-5",
      "claude-fable-5-1",
      "claude-fable-5-2",
      "claude-mythos-5",
      "claude-mythos-5-1",
      "claude-mythos-5-2",
    ],
    claude_subscription: [
      "claude-opus-4-5",
      "claude-sonnet-4-5",
      "claude-opus-4-6",
      "claude-opus-4-7",
      "claude-opus-4-8",
      "claude-opus-5-5",
      "claude-opus-5-6",
      "claude-sonnet-5-6",
      "claude-haiku-5-5",
      "claude-fable-5",
      "claude-fable-5-2",
      "claude-mythos-5",
      "claude-mythos-5-1",
      "claude-mythos-5-2",
    ],
    google: [
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.5-flash",
      "gemini-3.1-pro-preview",
      "gemini-3.1-pro-preview-customtools",
      "gemini-3.1-pro",
      "gemini-3-flash-preview",
      "gemini-3-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.1-flash-image",
      "gemini-3.1-flash-image-preview",
      "gemini-3.1-flash-lite-image",
      "gemini-3-pro-image",
      "gemini-3-pro-image-preview",
      "gemini-2.5-flash-image",
      "gemini-2.5-flash-image-preview",
      // Google answers these with Gemini 3.8 Flash and 3.5 Flash-Lite, which ignore the samplers.
      "gemini-2.5-pro",
      "gemini-2.5-flash",
    ],
    google_vertex: [
      "gemini-4-hydrogen",
      "gemini-3.5-flash",
      "gemini-3.1-flash-image",
      "gemini-3-pro-image",
      "gemini-2.5-flash-image",
      "gemini-2.5-pro",
    ],
    xai: ["grok-4.5-latest", "grok-4.6", "grok-4.7"],
    openrouter: [
      "x-ai/grok-4.5",
      "x-ai/grok-4.6",
      "x-ai/grok-4.7",
      "openai/gpt-5.5",
      "openai/gpt-5.6-sol",
      "moonshotai/kimi-k3",
      "moonshotai/kimi-k2.6",
      "xiaomi/mimo-v2.5-pro",
      "openai/gpt-6.1-terra",
      ...decemberModels,
    ],
    nanogpt: [
      ...decemberModels,
      "google/gemini-4-helium",
      "openai/gpt-5.5",
      "openai/gpt-5.6-sol",
      "moonshotai/kimi-k3",
      "moonshotai/kimi-k2.6",
      "xiaomi/mimo-v2.5-pro",
      "minimax/minimax-m3.1-flash",
    ],
    custom: [
      "gpt-6-astra",
      "gpt-6.1-sol",
      "gpt-6.2-sol",
      "gpt-6.2-astra",
      "gpt-6.3-astra",
      "gpt-6-sol",
      "gpt-6-luna",
      "kimi-k3",
      "kimi-k2.6",
      "mimo-v2.5-pro",
      "gpt-6.1-terra",
      "MiniMax-M4-Highspeed",
      "DeepSeek-Flash",
      "doubao-seed-2-2-turbo-261215",
      "us.amazon.ergo-1.0",
      "qwen-4-35b-a3b",
      ...decemberModels,
    ],
    cohere: ["command-a-reasoning-08-2025", "command-a-plus-05-2026", "command-a-plus-08-2025"],
    mistral: [
      "mistral-small-2603",
      "mistral-5-flash",
      "mistral-5-0-nano",
      "zai-glm-5-3",
      "zai-glm-5-4",
      "mistral-large-latest",
      "mistral-medium-latest",
    ],
  };
  for (const testCase of cases) testCase.models.push(...(auditedModels[testCase.provider] ?? []));
  cases.push({
    provider: "zai",
    baseUrl: `${base}/v1`,
    make: registry("zai", `${base}/v1`),
    models: ["glm-5.3", "glm-5.3-flash", "glm-5.2", "glm-5.1", "glm-5", "glm-4.7", "glm-4.6", "glm-5.3-flashx"],
  });

  const mismatches: string[] = [];
  for (const effort of ["high", null] as const) {
    const baseline: Values = {
      temperature: 0.7,
      maxTokens: 777,
      topP: 0.9,
      topK: 40,
      frequencyPenalty: 0.3,
      presencePenalty: 0.4,
      reasoningEffort: effort,
      verbosity: "low",
      serviceTier: "flex",
    };
    const changes: Array<[ProbedKey, unknown]> = [
      ["temperature", 0.3],
      ["maxTokens", 1555],
      ["topP", 0.5],
      ["topK", 20],
      ["frequencyPenalty", 0.6],
      ["presencePenalty", 0.8],
      ["reasoningEffort", "low"],
      ["reasoningEffort", "maximum"],
      ["reasoningEffort", effort === null ? "high" : null],
      ["verbosity", "high"],
      ["serviceTier", "priority"],
    ];
    for (const testCase of cases) {
      for (const model of testCase.models) {
        const modelBaseline = model.startsWith("gemini-2.5-pro") ? { ...baseline, maxTokens: 32768 } : baseline;
        const before = await capture(testCase.make, testCase.provider, model, modelBaseline, !!testCase.sdk);
        const sent = new Set<ProbedKey>();
        for (const [key, value] of changes) {
          const after = await capture(
            testCase.make,
            testCase.provider,
            model,
            { ...modelBaseline, [key]: value } as Values,
            !!testCase.sdk,
          );
          if (after !== before) sent.add(key);
        }
        const shown = relevantGenerationParameters({
          provider: testCase.provider,
          model,
          reasoningEffort: effort,
          baseUrl: testCase.baseUrl,
        });
        const expected = PROBED.filter((key) => sent.has(key)).join(", ");
        const actual = PROBED.filter((key) => shown.has(key)).join(", ");
        if (expected !== actual) {
          mismatches.push(
            `${testCase.provider} ${model} (effort ${effort ?? "off"}): request uses [${expected}] but panel shows [${actual}]`,
          );
        }
      }
    }
  }
  assert.deepEqual(mismatches, [], `panel rules disagree with the providers:\n${mismatches.join("\n")}`);

  // Check SDK fields as well as the request-difference probe: adaptive is invalid on 4.5, and Off on 4.7/4.8 must disable.
  const sdkCase = cases.find((testCase) => testCase.provider === "claude_subscription")!;
  const sdkBody = async (model: string, reasoningEffort: Values["reasoningEffort"]) =>
    JSON.parse(
      await capture(
        sdkCase.make,
        sdkCase.provider,
        model,
        {
          temperature: 0.7,
          maxTokens: 777,
          topP: 0.9,
          topK: 40,
          frequencyPenalty: 0,
          presencePenalty: 0,
          reasoningEffort,
          verbosity: "low",
          serviceTier: "flex",
        },
        true,
      ),
    );
  for (const model of ["claude-opus-4-7", "claude-opus-4-8"]) {
    assert.deepEqual((await sdkBody(model, null)).thinking, { type: "disabled" });
    assert.equal(
      reasoningEffortChoices({
        provider: "claude_subscription",
        model,
        capabilities: { adaptiveThinking: true, effortLevels: ["low", "high", "maximum"] },
      })[0]?.value,
      null,
    );
  }
  for (const model of ["claude-opus-4-5", "claude-sonnet-4-5", "claude-haiku-4-5"]) {
    for (const level of [null, "low", "maximum"] as const) {
      const body = await sdkBody(model, level);
      assert.equal(body.thinking, undefined);
      assert.equal(body.effort, undefined);
    }
  }
  for (const [level, sent] of [
    [null, "medium"],
    ["low", "low"],
    ["medium", "medium"],
    ["high", "high"],
    ["xhigh", "xhigh"],
    ["maximum", "max"],
  ] as const) {
    const body = await sdkBody("claude-haiku-5-5", level);
    assert.equal(body.thinking.type, "adaptive");
    assert.equal(body.effort, sent);
  }

  // Claude (Subscription) 4.5 thinks with a fixed budget when thinking is on; Custom parameters reach the SDK as set.
  const sdkRaw = async (model: string, overrides: Record<string, unknown>) => {
    sdkOptions = null;
    try {
      for await (const _chunk of new ClaudeSubscriptionProvider("", "").chat([{ role: "user", content: "test" }], {
        model,
        maxTokens: 4000,
        stream: true,
        ...overrides,
      } as never)) {
        // drain
      }
    } catch {
      // The stub returns no content; only the SDK options matter.
    }
    return JSON.parse(sdkOptions ?? "{}");
  };
  {
    const on = await sdkRaw("claude-opus-4-5", { enableThinking: true });
    assert.deepEqual(on.thinking, { type: "enabled", budgetTokens: 4000 });
    assert.equal(on.effort, undefined);
    assert.equal((await sdkRaw("claude-sonnet-4-5", { enableThinking: false })).thinking, undefined);
    assert.equal((await sdkRaw("claude-opus-4-5", { reasoningEffort: "none" })).thinking, undefined);
    const custom = await sdkRaw("claude-opus-4-5", {
      enableThinking: true,
      customParameters: { maxThinkingTokens: 2000 },
    });
    assert.equal(custom.maxThinkingTokens, 2000);
    assert.equal(custom.thinking, undefined);
  }

  // Codex models always reason: Off resolves to their default level, the panel offers no Off, and no "none" is sent.
  for (const model of [
    "gpt-5-codex",
    "gpt-5.1-codex",
    "gpt-5.1-codex-max",
    "gpt-5.1-codex-mini",
    "codex-mini-latest",
  ]) {
    assert.equal(resolveProviderReasoningEffort({ provider: "openai", model, reasoningEffort: null }), "medium", model);
    assert.ok(
      !reasoningEffortChoices({ provider: "openai", model }).some(
        (choice: { value: unknown }) => choice.value === null,
      ),
      `${model} offers no Off`,
    );
    const body = JSON.parse(
      await capture(
        registry("openai", `${base}/v1`),
        "openai",
        model,
        {
          temperature: 0.7,
          maxTokens: 777,
          topP: 0.9,
          topK: 40,
          frequencyPenalty: 0,
          presencePenalty: 0,
          reasoningEffort: null,
          verbosity: "low",
          serviceTier: "flex",
        },
        false,
      ),
    );
    assert.notEqual(body.reasoning?.effort ?? body.reasoning_effort, "none", `${model} sends no "none"`);
  }
  assert.equal(
    resolveProviderReasoningEffort({ provider: "openai", model: "gpt-5.1-codex-max", reasoningEffort: "maximum" }),
    "xhigh",
  );

  // OpenRouter lists xhigh for Helium, Hydrogen and Neon. Carbon stops at high.
  for (const [model, top] of [
    ["google/gemini-4-neon", "xhigh"],
    ["google/gemini-helium", "xhigh"],
    ["google/gemini-4-hydrogen", "xhigh"],
    ["google/gemini-4-carbon", "high"],
  ] as const) {
    assert.equal(
      reasoningEffortChoices({ provider: "openrouter", model }).at(-1)?.label,
      top,
      `OpenRouter ${model} tops out at ${top}`,
    );
    const levels =
      model === "google/gemini-helium" ? (["minimal", "xhigh", "maximum"] as const) : (["xhigh", "maximum"] as const);
    for (const level of levels) {
      const body = JSON.parse(
        await capture(
          registry("openrouter", `${base}/openrouter.ai/api/v1`),
          "openrouter",
          model,
          {
            temperature: 0.7,
            maxTokens: 777,
            topP: 0.9,
            topK: 40,
            frequencyPenalty: 0,
            presencePenalty: 0,
            reasoningEffort: level,
            verbosity: "low",
            serviceTier: "flex",
          },
          false,
        ),
      );
      const expected = level === "minimal" ? level : top;
      assert.equal(body.reasoning?.effort, expected, `OpenRouter ${model} sends ${expected} for ${level}`);
    }
  }

  // With no stored effort the native request leaves thinking off and keeps both samplers, as the panel shows.
  {
    const body = JSON.parse(
      await capture(
        registry("anthropic", base),
        "anthropic",
        "claude-opus-4-5",
        {
          temperature: 0.7,
          maxTokens: 777,
          topP: 0.9,
          topK: 40,
          frequencyPenalty: 0,
          presencePenalty: 0,
          reasoningEffort: undefined as never,
          verbosity: "low",
          serviceTier: "flex",
        },
        false,
      ),
    );
    assert.equal(body.thinking, undefined);
    assert.equal(body.temperature, 0.7);
    assert.equal(body.top_k, 40);
  }
  // Claude 4.5/4.6 thinking refuses temperature and top_k on every route, not only the native API.
  for (const [provider, model] of [
    ["anthropic", "claude-opus-4-5"],
    ["anthropic", "claude-sonnet-4-6"],
    ["openrouter", "anthropic/claude-opus-4.5"],
    ["custom", "claude-opus-4-5"],
    ["custom", "claude-sonnet-4-6"],
  ] as const) {
    const thinking = relevantGenerationParameters({ provider, model, reasoningEffort: "high" });
    assert.ok(!thinking.has("temperature") && !thinking.has("topK"), `${provider} ${model} thinking hides both`);
    const off = relevantGenerationParameters({ provider, model, reasoningEffort: null });
    const unset = relevantGenerationParameters({ provider, model });
    assert.ok(unset.has("temperature"), `${provider} ${model} with no stored effort keeps temperature`);
    if (provider !== "openrouter") assert.ok(unset.has("topK"), `${model} with no stored effort keeps top_k`);
    assert.ok(off.has("temperature"), `${provider} ${model} with thinking off keeps temperature`);
    if (provider !== "openrouter") assert.ok(off.has("topK"), `${model} with thinking off keeps top_k`);
  }

  // Live data only narrows: OpenRouter's per-model list hides what the model ignores upstream.
  const openRouterGpt5 = relevantGenerationParameters({
    provider: "openrouter",
    model: "openai/gpt-5",
    reasoningEffort: "high",
    capabilities: { supportedParameters: ["maxTokens", "reasoningEffort"] },
  });
  assert.deepEqual(
    PROBED.filter((key) => openRouterGpt5.has(key)),
    ["maxTokens", "reasoningEffort", "serviceTier"],
  );

  // A provider this build has never heard of keeps its controls.
  const future = relevantGenerationParameters({ provider: "brand_new_provider", model: "", reasoningEffort: "high" });
  for (const key of ["temperature", "maxTokens", "topP", "topK", "reasoningEffort", "verbosity"] as const) {
    assert.ok(future.has(key), `unknown providers keep ${key}`);
  }

  // Effort buttons use the provider's names. Live names come first; otherwise the value actually sent, once each.
  assert.deepEqual(
    reasoningEffortChoices({
      provider: "claude_subscription",
      model: "claude-opus-5",
      capabilities: {
        effortLevels: ["low", "medium", "high", "xhigh", "maximum"],
        effortLabels: { low: "low", medium: "medium", high: "high", xhigh: "xhigh", maximum: "max" },
        adaptiveThinking: true,
      },
    }).map((choice) => choice.label),
    [null, "low", "medium", "high", "xhigh", "max"],
    "Opus 5 can turn thinking off, so Off stays",
  );
  assert.deepEqual(
    reasoningEffortChoices({
      provider: "claude_subscription",
      model: "claude-fable-5-1",
      capabilities: {
        effortLevels: ["low", "high", "maximum"],
        effortLabels: { maximum: "max" },
        adaptiveThinking: true,
      },
    }).map((choice) => choice.label),
    ["low", "high", "max"],
    "Fable always thinks, so there is no Off",
  );
  assert.deepEqual(
    reasoningEffortChoices({ provider: "openai", model: "o3", selected: "maximum" }).map((choice) => [
      choice.value,
      choice.label,
    ]),
    [
      [null, null],
      ["low", "low"],
      ["medium", "medium"],
      ["maximum", "high"],
    ],
    "levels that send the same value appear once, keeping the selected one",
  );
  assert.deepEqual(
    reasoningEffortChoices({ provider: "openai", model: "gpt-5.6-sol" }).map((choice) => choice.label),
    [null, "low", "medium", "high", "xhigh", "max"],
  );
  assert.deepEqual(
    reasoningEffortChoices({ provider: "mistral", model: "mistral-large-4-0", selected: "xhigh" }).map((choice) => [
      choice.value,
      choice.label,
    ]),
    [
      ["low", "low"],
      ["medium", "medium"],
      ["xhigh", "high"],
    ],
    "Mistral Large 4 offers low, medium and high without Off",
  );
  assert.deepEqual(
    reasoningEffortChoices({ provider: "mistral", model: "zai-glm-5-3" }).map((choice) => choice.label),
    ["low", "high", "max"],
    "GLM 5.3 on Mistral offers its low, high and max levels",
  );
  assert.ok(
    !relevantGenerationParameters({ provider: "mistral", model: "mistral-large-4-0", reasoningEffort: "high" }).has(
      "assistantReasoningPrefill",
    ),
    "Mistral has no reasoning prefill field",
  );

  // DeepSeek's own levels: it takes low/high/max, treats medium as high, and never takes xhigh.
  assert.deepEqual(
    reasoningEffortChoices({ provider: "deepseek", model: "deepseek-flash" }).map((choice) => choice.label),
    [null, "low", "high", "max"],
    "DeepSeek offers Off, low, high and max, with no Medium",
  );
  for (const model of ["deepseek-flash", "deepseek-v4-pro", "deepseek-v4-flash", "some-unknown-deepseek-model"]) {
    assert.equal(
      resolveProviderReasoningEffort({ provider: "deepseek", model, reasoningEffort: "maximum" }),
      "max",
      `${model} maps maximum to max`,
    );
    assert.equal(
      resolveProviderReasoningEffort({ provider: "deepseek", model, reasoningEffort: "medium" }),
      "high",
      `${model} maps medium to high, the level DeepSeek actually serves`,
    );
    assert.equal(
      resolveProviderReasoningEffort({ provider: "deepseek", model, reasoningEffort: "xhigh" }),
      "high",
      `${model} has no xhigh level`,
    );
    assert.equal(
      resolveProviderReasoningEffort({ provider: "deepseek", model, reasoningEffort: "none" }),
      null,
      `${model} can turn thinking off`,
    );
  }

  // DeepSeek ignores topK, verbosity and both penalties, and the live sampler swaps with the mode.
  for (const model of ["deepseek-flash", "deepseek-v4-pro", "deepseek-v4-flash"]) {
    for (const reasoningEffort of ["high", null] as const) {
      const set = relevantGenerationParameters({ provider: "deepseek", model, reasoningEffort });
      for (const key of ["topK", "verbosity", "frequencyPenalty", "presencePenalty"] as const) {
        assert.ok(!set.has(key), `${model} hides ${key} with effort ${reasoningEffort ?? "off"}`);
      }
      assert.equal(
        set.has("topP"),
        model === "deepseek-v4-pro" ? reasoningEffort === null : reasoningEffort === "high",
        `${model} shows topP only in its documented mode`,
      );
      assert.equal(
        set.has("temperature"),
        reasoningEffort === null,
        `${model} shows temperature only while not thinking`,
      );
    }
  }

  // A DeepSeek model name this build does not know falls back to the unknown-model rule, which is the same rule that
  // made the reported "my controls disappeared" case: the panel then offers only max tokens. Pinned here so the
  // fallback stays deliberate, and so a model-list change that silently widens or narrows it is caught.
  assert.ok(
    shouldSuppressUnknownModelParameters("deepseek", "some-unknown-deepseek-model"),
    "an unrecognized DeepSeek model id suppresses the sampled controls",
  );
  assert.deepEqual(
    [
      ...relevantGenerationParameters({
        provider: "deepseek",
        model: "some-unknown-deepseek-model",
        reasoningEffort: "high",
      }),
    ]
      .filter((key) => PROBED.includes(key))
      .sort(),
    ["maxTokens"],
    "an unrecognized DeepSeek model id keeps only max tokens",
  );

  // customParameters are applied before the sampler strip, so they can flip the reasoning mode after the built-in
  // reasoning branch has run. The strip must follow whatever the body actually ships: picking from options alone
  // left a non-thinking request carrying top_p and no temperature, the exact opposite of DeepSeek's rules.
  {
    const deepseek = registry("deepseek", `${base}/v1`);
    const withOverride = async (custom: Record<string, unknown>, reasoningEffort: "high" | "none") => {
      firstBody = null;
      const instance = deepseek();
      const request = instance.chat([{ role: "user", content: "hi" }], {
        ...chatOptions("deepseek", "deepseek-flash", {
          temperature: 0.7,
          maxTokens: 64,
          topP: 0.9,
          topK: 0,
          frequencyPenalty: 0,
          presencePenalty: 0,
          reasoningEffort: "high",
          verbosity: "medium",
          serviceTier: "auto",
        }),
        reasoningEffort: reasoningEffort === "none" ? "none" : "high",
        customParameters: custom,
      });
      await request.next().catch(() => undefined);
      const body = JSON.parse(requireRequestCapture(firstBody, "deepseek", "deepseek-flash")) as Record<
        string,
        unknown
      >;
      return { temperature: "temperature" in body, topP: "top_p" in body, effort: body.reasoning_effort };
    };

    const forcedOff = await withOverride({ reasoning_effort: "none" }, "high");
    assert.equal(forcedOff.effort, "none", "the override reaches the request body");
    assert.equal(forcedOff.temperature, true, "a non-thinking override keeps temperature");
    assert.equal(forcedOff.topP, false, "a non-thinking override drops top_p");

    const forcedOn = await withOverride({ reasoning_effort: "high" }, "none");
    assert.equal(forcedOn.effort, "high", "the override reaches the request body");
    assert.equal(forcedOn.temperature, false, "a thinking override drops temperature");
    assert.equal(forcedOn.topP, true, "a thinking override keeps top_p");
  }

  // DeepSeek's reasoning prefill needs chat prefix completion: the /beta endpoint plus a `prefix: true` flag on the
  // final assistant message. The shipped /v1 endpoint has neither, so the panel must not offer the control and the
  // request must not carry a prefill. Pinned on both sides so the pair cannot drift apart.
  assert.ok(
    !relevantGenerationParameters({ provider: "deepseek", model: "deepseek-flash" }).has("assistantReasoningPrefill"),
    "the panel does not offer a reasoning prefill for DeepSeek",
  );
  assert.equal(
    supportsAssistantReasoningPrefill("deepseek"),
    false,
    "the request builder refuses a DeepSeek reasoning prefill",
  );
  assert.equal(
    supportsAssistantReasoningPrefill("zai"),
    true,
    "the sibling OpenAI-shaped provider still takes a reasoning prefill",
  );
  const chatGptChoices = reasoningEffortChoices({
    provider: "openai_chatgpt",
    model: "gpt-5.6-sol",
    capabilities: {
      effortLevels: ["low", "medium", "high", "xhigh", "maximum"],
      effortLabels: { low: "low", medium: "medium", high: "high", xhigh: "xhigh", maximum: "max" },
      defaultEffort: "low",
    },
  });
  assert.deepEqual(
    chatGptChoices.map((choice) => [choice.label, choice.kind ?? ""]),
    [
      [null, "default"],
      ["low", ""],
      ["medium", ""],
      ["high", ""],
      ["xhigh", ""],
      ["max", ""],
    ],
    "ChatGPT offers its own levels plus the model default instead of an Off it cannot honour",
  );
  const miniMax = { provider: "nanogpt", model: "minimax/minimax-m3.1-flash" };
  assert.deepEqual(
    reasoningEffortChoices(miniMax).map(({ label }) => label),
    ["low", "medium", "high", "xhigh", "max"],
  );
  assert.equal(resolveProviderReasoningEffort({ ...miniMax, reasoningEffort: undefined }), null);
  const miniMaxOff = resolveAgentConnectionParameters({ ...miniMax, defaultParameters: { reasoningEffort: null } });
  assert.equal(miniMaxOff.generation.reasoning?.reasoningEffort, "low");
  assert.ok(withThinkingHeadroom(4096, miniMaxOff.generation, miniMaxOff.enabledParameters) > 4096);

  for (const [provider, model, defaultLevel] of [
    ["google", "gemini-helium", "high"],
    ["google_vertex", "gemini-helium", "high"],
    ["openrouter", "google/gemini-helium", "medium"],
  ] as const) {
    const choices = reasoningEffortChoices({ provider, model });
    assert.deepEqual(
      choices.map(({ value }) => value),
      ["minimal", "low", "medium", "high", "xhigh"],
    );
    assert.equal(resolveStoredChatOptions({ reasoningEffort: null }, provider, model).reasoningEffort, defaultLevel);
    assert.equal(resolveStoredChatOptions({ reasoningEffort: "minimal" }, provider, model).reasoningEffort, "minimal");
    const agent = resolveAgentConnectionParameters({
      provider,
      model,
      defaultParameters: { reasoningEffort: "minimal" },
    });
    assert.equal(agent.generation.reasoning?.reasoningEffort, "minimal");
    assert.equal(withThinkingHeadroom(4096, agent.generation, agent.enabledParameters), 5120);
  }
  assert.equal(
    resolveStoredChatOptions({ reasoningEffort: "minimal" }, "google", "gemini-4-hydrogen").reasoningEffort,
    "low",
  );
  assert.equal(resolveStoredChatOptions({ reasoningEffort: "minimal" }, "openai", "gpt-5.5").reasoningEffort, "low");

  // Hydrogen and Neon cannot turn thinking off either. Their default is high and they add xhigh, so the panel offers four
  // levels, a saved Off or no level sends high, and Max or Maximum sends xhigh on Google and Vertex.
  for (const [provider, model] of [
    ["google", "gemini-4-hydrogen"],
    ["google", "gemini-4-neon"],
    ["google_vertex", "gemini-4-neon"],
    ["google_vertex", "gemini-4-hydrogen"],
  ] as const) {
    assert.deepEqual(
      reasoningEffortChoices({ provider, model }).map(({ value, label }) => [value, label]),
      [
        ["low", "low"],
        ["medium", "medium"],
        ["high", "high"],
        ["xhigh", "xhigh"],
      ],
      `${provider} ${model} offers no Off and adds xhigh`,
    );
    assert.deepEqual(
      [null, undefined, "none", "low", "medium", "high", "xhigh", "max", "maximum"].map((reasoningEffort) =>
        resolveProviderReasoningEffort({ provider, model, reasoningEffort: reasoningEffort as never }),
      ),
      ["high", "high", "high", "low", "medium", "high", "xhigh", "xhigh", "xhigh"],
      `${provider} ${model} levels`,
    );
  }

  // Argon and Carbon cannot turn thinking off. A saved Off or no level sends their default, medium, everywhere: in the
  // request, in the agent's thinking room and in the panel, so the panel offers only their three levels.
  for (const [provider, model] of ["google", "google_vertex"].flatMap((provider) =>
    ["gemini-4-argon", "gemini-4-carbon"].map((model) => [provider, model] as const),
  )) {
    assert.deepEqual(
      reasoningEffortChoices({ provider, model }).map((choice) => [
        choice.value,
        choice.label,
        choice.kind ?? "",
        choice.description ?? "",
      ]),
      [
        ["low", "low", "", ""],
        ["medium", "medium", "", ""],
        ["high", "high", "", ""],
      ],
      `${provider} ${model} offers no Off it cannot honour`,
    );
    assert.deepEqual(
      [null, undefined, "none"].map((reasoningEffort) =>
        resolveProviderReasoningEffort({
          provider,
          model,
          reasoningEffort: reasoningEffort as never,
        }),
      ),
      ["medium", "medium", "medium"],
      `${provider} ${model} without a level sends medium`,
    );
    const agentOn = (defaultParameters: unknown, agentModel: string = model) => {
      const resolved = resolveAgentConnectionParameters({ provider, model: agentModel, defaultParameters });
      return {
        reasoning: resolved.generation.reasoning,
        maxTokens: withThinkingHeadroom(4096, resolved.generation, resolved.enabledParameters),
      };
    };
    assert.deepEqual(
      agentOn({ reasoningEffort: null }),
      agentOn({ reasoningEffort: "medium" }),
      `${provider} an agent on a ${model} connection saved as Off gets medium and its thinking room`,
    );
    // A connection that never saved a level (the panel was never opened) thinks at medium too, so it gets the same.
    for (const defaultParameters of [{ reasoningEffort: null }, null, {}]) {
      const label = `${provider} ${model} saved as ${JSON.stringify(defaultParameters)}`;
      assert.deepEqual(
        agentOn(defaultParameters).reasoning,
        { reasoningEffort: "medium", enableThinking: true },
        `${label}: agent calls send medium`,
      );
      assert.ok(agentOn(defaultParameters).maxTokens > 4096, `${label}: agent calls keep room for thinking`);
    }
    assert.deepEqual(
      resolveStoredChatOptions(null, provider, model),
      { reasoningEffort: "medium" },
      `${provider} ${model} helper calls on a connection with nothing saved send medium`,
    );
    // Helper calls size their answer with that medium in mind, as agents do; another model's helper budget stays.
    const helperMaxTokens = (helperModel: string, defaultParameters: unknown) =>
      withAlwaysOnThinkingHeadroom({
        provider,
        model: helperModel,
        maxTokens: 4096,
        reasoningEffort: resolveStoredChatOptions(defaultParameters, provider, helperModel).reasoningEffort,
      });
    assert.equal(
      helperMaxTokens(model, null),
      agentOn(null).maxTokens,
      `${provider} ${model} helper calls with nothing saved keep an agent's room for thinking`,
    );
    assert.equal(
      helperMaxTokens("gemini-3-pro-preview", { reasoningEffort: "high" }),
      4096,
      `${provider} Gemini 3 helper calls keep the budget they always had`,
    );
    assert.deepEqual(
      agentOn(null, "gemini-3-pro-preview"),
      { reasoning: undefined, maxTokens: 4096 },
      `${provider} Gemini 3 with nothing saved still sends no level`,
    );
    assert.deepEqual(
      resolveStoredChatOptions(null, provider, "gemini-3-pro-preview"),
      {},
      `${provider} Gemini 3 helper calls with nothing saved still send nothing`,
    );
    assert.deepEqual(
      reasoningEffortChoices({ provider, model: "gemini-3-pro-preview" })[0],
      { value: null, label: null },
      `${provider} Gemini 3 keeps its Off choice`,
    );
  }
  // Aggregators list google/gemini-4-argon and -carbon too; the request leaves out what they ignore or reject (#7534).
  for (const provider of ["openrouter", "nanogpt"]) {
    for (const model of [
      "google/gemini-4-argon",
      "google/gemini-4-carbon",
      "google/gemini-4-neon",
      "google/gemini-helium",
    ]) {
      const shown = relevantGenerationParameters({ provider, model, reasoningEffort: "high" });
      for (const key of ["temperature", "topP", "topK", "frequencyPenalty", "presencePenalty"] as const) {
        assert.ok(!shown.has(key), `${provider} ${model} must not offer ${key}`);
      }
    }
  }
  // New Google and Vertex connections start on the first listed model; Argon, Carbon and Neon need a paid key and a
  // global location. Carbon and Neon are listed, so they can be picked.
  for (const provider of ["google", "google_vertex"] as const) {
    assert.ok(
      !isGeminiArgonOrCarbonModel(MODEL_LISTS[provider][0]!.id) && MODEL_LISTS[provider][0]!.id !== "gemini-4-neon",
      `${provider} new connections must not start on Argon, Carbon or Neon`,
    );
    for (const id of ["gemini-4-carbon", "gemini-4-neon"]) {
      assert.ok(
        MODEL_LISTS[provider].some((known) => known.id === id),
        `${provider} lists ${id}`,
      );
    }
  }
  assert.deepEqual(
    verbosityChoices({
      provider: "openai_chatgpt",
      capabilities: { verbosity: { supported: true, default: "low" } },
    }).map((choice) => [choice.label, choice.description ?? ""]),
    [
      [null, "Provider default: low"],
      ["low", "Provider default"],
      ["medium", ""],
      ["high", ""],
    ],
  );

  // The panel shows those levels as people read them ("Low", "Extra high"), tooltips and effective values included,
  // while the values above stay the ones saved and sent.
  const clientRequire = createRequire(new URL("../../packages/client/package.json", import.meta.url));
  const React = clientRequire("react");
  // The Node regression host compiles JSX in classic mode; the client uses the automatic runtime.
  Object.assign(globalThis, { React });
  const { renderToStaticMarkup } = clientRequire("react-dom/server");
  const { I18nextProvider } = await import("../../packages/client/node_modules/react-i18next/dist/es/index.js");
  const { QueryClient, QueryClientProvider } =
    await import("../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  // The shared Select names its field through the Engine's own i18n instance (use-engine-translation), so that is the
  // instance set up here.
  const { i18n } = await import("../../packages/client/src/localization/engine-i18n.js");
  await i18n.init({
    lng: "en",
    keySeparator: false,
    nsSeparator: false,
    resources: {
      en: {
        translation: JSON.parse(
          readFileSync(new URL("../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
        ),
      },
    },
  });
  const { CHAT_PARAMETER_DEFAULTS, GenerationParametersFields, getEditableGenerationParameters } =
    await import("../../packages/client/src/components/ui/GenerationParametersEditor.js");
  const { generationLevelLabel, generationLevelOptions } =
    await import("../../packages/client/src/lib/generation-level-label.js");
  // Importing the panel may load the app's i18n setup, which configures the same instance for lazy-loaded packs:
  // the English strings go back in, so the field and its rows read as the app shows them.
  i18n.addResourceBundle(
    "en",
    "translation",
    JSON.parse(
      readFileSync(new URL("../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
    ),
    true,
    true,
  );
  await i18n.changeLanguage("en");
  // The levels are a dropdown (the shared Select): its closed field shows the picked level's name, and each row's
  // second line comes from generationLevelOptions, which the panel builds both dropdowns with.
  const render = (props: Record<string, unknown>, picked: Record<string, unknown> = {}): string =>
    renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          QueryClientProvider,
          { client: new QueryClient() },
          React.createElement(GenerationParametersFields, {
            value: { ...getEditableGenerationParameters(CHAT_PARAMETER_DEFAULTS), ...picked },
            onChange: () => {},
            ...props,
          }),
        ),
      ),
    );
  const panelRows = (props: Record<string, unknown>) => {
    const html = render(props);
    const context = {
      provider: props.provider as string,
      model: props.model as string,
      capabilities: (props.modelCapabilities as Record<string, unknown>) ?? null,
    };
    const row = (label: string, key: "reasoningEffort" | "verbosity") => {
      const options = generationLevelOptions(
        key === "reasoningEffort" ? reasoningEffortChoices(context) : verbosityChoices(context),
        (k: string, o?: Record<string, unknown>) => i18n.t(k, o),
        () => "",
        "__unset__",
      );
      // The field's text with each level picked, read from the panel itself.
      const field = (picked: string | null) =>
        new RegExp(`role="combobox" aria-label="${label}(?:: [^"]*)?"[^>]*><span[^>]*>([^<]*)</span>`, "u").exec(
          render(props, { [key]: picked }),
        )?.[1];
      const rest = html.slice(html.indexOf(`>${label}<`));
      return {
        effective: /data-effective-parameter="[^"]*">([^<]*)</u.exec(rest)?.[1],
        choices: options.map((option) => [
          field(option.value === "__unset__" ? null : option.value),
          option.description ?? "",
        ]),
      };
    };
    return { effort: row("Reasoning effort", "reasoningEffort"), verbosity: row("Verbosity", "verbosity") };
  };
  assert.deepEqual(
    panelRows({
      provider: "openai_chatgpt",
      model: "gpt-5.6-sol",
      modelCapabilities: {
        effortLevels: ["low", "medium", "high", "xhigh", "maximum"],
        effortLabels: { low: "low", medium: "medium", high: "high", xhigh: "xhigh", maximum: "max" },
        defaultEffort: "low",
      },
      effectiveParameters: { reasoningEffort: { value: "xhigh", source: "connection", enabled: true } },
    }).effort,
    {
      effective: "In use: Extra high · from connection",
      choices: [
        ["Default", "Provider default: Low"],
        ["Low", ""],
        ["Medium", ""],
        ["High", ""],
        ["Extra high", ""],
        ["Max", ""],
      ],
    },
    "Codex effort buttons, their default and the effective level are capitalized",
  );
  assert.deepEqual(
    panelRows({
      provider: "openai",
      model: "gpt-5.6-sol",
      modelCapabilities: { verbosity: { supported: true, default: "medium" } },
      effectiveParameters: {
        reasoningEffort: { value: "high", source: "chat", enabled: true },
        verbosity: { value: "low", source: "preset", enabled: true },
      },
    }),
    {
      effort: {
        effective: "In use: High · this chat",
        choices: [
          ["Off", ""],
          ["Low", ""],
          ["Medium", ""],
          ["High", ""],
          ["Extra high", ""],
          ["Max", ""],
        ],
      },
      verbosity: {
        effective: "In use: Low · from preset",
        choices: [
          ["None", "Provider default: Medium"],
          ["Low", ""],
          ["Medium", "Provider default"],
          ["High", ""],
        ],
      },
    },
    "OpenAI effort and verbosity buttons are capitalized",
  );
  // A level with no name of its own (a provider's own label) keeps its text with a capital first letter.
  assert.deepEqual(
    ["maximum", "ultra"].map((level) => generationLevelLabel(level, (key: string) => i18n.t(key))),
    ["Maximum", "Ultra"],
  );

  __setSdkForTesting(null);

  console.log("generation-parameter-relevance regression passed");
} finally {
  globalThis.fetch = originalFetch;
  if (previousCodexHome === undefined) delete process.env.CODEX_HOME;
  else process.env.CODEX_HOME = previousCodexHome;
  rmSync(root, { recursive: true, force: true });
}
