import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findKnownModel,
  resolveProviderReasoningEffort,
  shouldSuppressUnknownModelParameters,
} from "../../packages/shared/src/constants/model-lists.js";
import { AnthropicProvider } from "../../packages/server/src/services/llm/providers/anthropic.provider.js";
import { OpenAIProvider } from "../../packages/server/src/services/llm/providers/openai.provider.js";
import {
  ClaudeSubscriptionProvider,
  __setSdkForTesting,
} from "../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import { reasoningEffortChoices } from "../../packages/shared/src/constants/generation-parameter-relevance.js";
import {
  ASSISTANT_CONTINUATION_PROMPT,
  withLlmInactivityTimeout,
  type ChatMessage,
  type ChatOptions,
} from "../../packages/server/src/services/llm/base-provider.js";
import { startFakeProvider, writeEventStream } from "./fixtures/fake-provider.js";

// Claude Opus 5.5, Opus 5.6 and Sonnet 5.6 share one request surface: thinking is always on ("disabled" and
// "between_tools" return 400), effort defaults to medium, and forced tool choice, samplers and prefill return 400.
// https://platform.claude.com/docs/en/models/opus-5-6/whats-new-opus-5-6
// https://platform.claude.com/docs/en/models/sonnet-5-6/whats-new-sonnet-5-6
// Wire-level fixtures; no paid provider calls or real credentials.
const requests: Array<Record<string, any>> = [];
const server = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw);
  requests.push(body);
  const native = request.url?.startsWith("/anthropic/");
  if (body.stream) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    const events = native
      ? [
          { type: "message_start", message: { usage: { input_tokens: 12 } } },
          { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
          { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Reasoned." } },
          { type: "content_block_stop", index: 0 },
          { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
          { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Hello " } },
          { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Mari" } },
          { type: "content_block_stop", index: 1 },
          { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 8 } },
          { type: "message_stop" },
        ]
      : [
          { choices: [{ delta: { content: "Hello " } }] },
          { choices: [{ delta: { content: "Mari" }, finish_reason: "stop" }] },
        ];
    response.end(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""));
  } else {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify(
        native
          ? {
              content: [
                { type: "thinking", thinking: "Reasoned." },
                { type: "text", text: "Hello Mari" },
              ],
              stop_reason: "end_turn",
              usage: { input_tokens: 12, output_tokens: 8 },
            }
          : {
              choices: [{ message: { content: "Hello Mari" }, finish_reason: "stop" }],
              usage: { prompt_tokens: 12, completion_tokens: 8 },
            },
      ),
    );
  }
});
const baseUrl = server.origin;
const tool = {
  type: "function" as const,
  function: { name: "lookup", description: "Look up a fact", parameters: { type: "object", properties: {} } },
};
const messages: ChatMessage[] = [
  { role: "system", content: "Chat normally." },
  { role: "user", content: "Hello" },
];
const native = new AnthropicProvider(`${baseUrl}/anthropic`, "fixture");

// A tool round as these models return it: a summarized thinking block, an empty one (its reasoning is in the
// signature), then the call. The next round must send all three back unchanged, after the same messages.
const thinkingBlocks = [
  { type: "thinking", thinking: "Look the fact up.", signature: "sig-a" },
  { type: "thinking", thinking: "", signature: "sig-b" },
];
const toolUse = { type: "tool_use", id: "toolu_1", name: "lookup", input: { topic: "doors" } };
// Opus 5.6 and Sonnet 5.6 write a thinking summary only once they finish reasoning; until then the stream carries
// empty thinking deltas, about one a second (here one every 100 ms, against a 300 ms inactivity timeout).
const SILENT_REASONING_MS = 1_000;
const loopRequests: Array<Record<string, any>> = [];
const loopServer = await startFakeProvider((_request, response, raw) => {
  const body = JSON.parse(raw);
  loopRequests.push(body);
  const toolResultTurn = JSON.stringify(body.messages.at(-1)).includes("tool_result");
  if (raw.includes("silent_reasoning")) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (event: Record<string, unknown>) => response.write(`data: ${JSON.stringify(event)}\n\n`);
    send({ type: "message_start", message: { usage: { input_tokens: 9 } } });
    send({ type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } });
    const beat = setInterval(
      () => send({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "" } }),
      100,
    );
    response.on("close", () => clearInterval(beat));
    setTimeout(() => {
      clearInterval(beat);
      send({ type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Weighed it." } });
      send({ type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig-s" } });
      send({ type: "content_block_stop", index: 0 });
      send({ type: "content_block_start", index: 1, content_block: { type: "text", text: "" } });
      send({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Answer." } });
      send({ type: "content_block_stop", index: 1 });
      send({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } });
      send({ type: "message_stop" });
      response.end();
    }, SILENT_REASONING_MS);
    return;
  }
  const content = toolResultTurn ? [{ type: "text", text: "Done." }] : [...thinkingBlocks, toolUse];
  const stopReason = toolResultTurn ? "end_turn" : "tool_use";
  if (!body.stream) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ content, stop_reason: stopReason, usage: { input_tokens: 9, output_tokens: 5 } }));
    return;
  }
  writeEventStream(response, [
    { type: "message_start", message: { usage: { input_tokens: 9 } } },
    ...content.flatMap((block, index) =>
      block.type === "thinking"
        ? [
            { type: "content_block_start", index, content_block: { type: "thinking", thinking: "", signature: "" } },
            { type: "content_block_delta", index, delta: { type: "thinking_delta", thinking: block.thinking } },
            { type: "content_block_delta", index, delta: { type: "signature_delta", signature: block.signature } },
            { type: "content_block_stop", index },
          ]
        : block.type === "tool_use"
          ? [
              { type: "content_block_start", index, content_block: { ...block, input: {} } },
              { type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: '{"topic":' } },
              { type: "content_block_delta", index, delta: { type: "input_json_delta", partial_json: '"doors"}' } },
              { type: "content_block_stop", index },
            ]
          : [
              { type: "content_block_start", index, content_block: { type: "text", text: "" } },
              { type: "content_block_delta", index, delta: { type: "text_delta", text: block.text } },
              { type: "content_block_stop", index },
            ],
    ),
    { type: "message_delta", delta: { stop_reason: stopReason }, usage: { output_tokens: 5 } },
    { type: "message_stop" },
  ]);
});
const looping = new AnthropicProvider(`${loopServer.origin}/v1`, "fixture");

try {
  for (const model of ["claude-opus-5-5", "claude-opus-5-6", "claude-sonnet-5-6"]) {
    // Gateways name Claude with a dotted version (anthropic/claude-opus-5.6).
    const dotted = model.replace(/-(\d+)-(\d+)$/u, "-$1.$2");
    await test(`${model} is selectable with correct limits, including dotted gateway IDs`, () => {
      for (const [provider, id] of [
        ["anthropic", model],
        ["claude_subscription", model],
        ["custom", model],
        ["openrouter", `anthropic/${dotted}`],
        ["openrouter", `anthropic/${dotted}:batch`],
        ["nanogpt", dotted],
      ] as const) {
        assert.equal(findKnownModel(provider, id)?.context, 1_000_000, `${provider} ${id}`);
        assert.equal(findKnownModel(provider, id)?.maxOutput, 128_000);
        assert.equal(shouldSuppressUnknownModelParameters(provider, id), false);
        // The reasoning choices offer no Off on any service.
        assert.ok(
          reasoningEffortChoices({ provider, model: id }).every((choice) => choice.value !== null),
          `${provider} ${id} offers no Off`,
        );
      }
      assert.equal(findKnownModel("custom", `${dotted}0`), undefined);
      assert.equal(resolveProviderReasoningEffort({ provider: "anthropic", model, reasoningEffort: "maximum" }), "max");
      assert.equal(resolveProviderReasoningEffort({ provider: "anthropic", model, reasoningEffort: "xhigh" }), "xhigh");
    });

    await test(`${model} native plain/tool requests stream text after thinking and send only supported effort/sampling`, async () => {
      for (const stream of [false, true]) {
        for (const tools of [undefined, [tool]]) {
          for (const reasoningEffort of [undefined, "none", "low", "medium", "high", "xhigh", "max"] as const) {
            const text: string[] = [];
            const thoughts: string[] = [];
            const result = await native.chatComplete(messages, {
              model,
              stream,
              tools,
              toolChoice: "required",
              reasoningEffort,
              captureReasoning: true,
              maxTokens: 128_000,
              temperature: 0.7,
              topP: 0.8,
              topK: 32,
              onToken: (token) => {
                text.push(token);
              },
              onThinking: (thought) => {
                thoughts.push(thought);
              },
            });
            assert.equal(result.content, "Hello Mari");
            assert.equal(thoughts.join(""), "Reasoned.");
            if (stream) assert.deepEqual(text, ["Hello ", "Mari"]);
            const body = requests.at(-1)!;
            assert.equal(body.model, model);
            assert.equal(body.max_tokens, 128_000);
            assert.deepEqual(body.thinking, { type: "adaptive", display: "summarized" });
            assert.equal(body.output_config.effort, reasoningEffort === "none" ? "low" : (reasoningEffort ?? "medium"));
            for (const sampler of ["temperature", "top_p", "top_k"]) assert.equal(sampler in body, false);
            assert.deepEqual(body.tool_choice, tools ? { type: "auto" } : undefined);
          }
        }
      }
    });

    await test(`${model} explicit effort works without thought capture; disabled controls preserve provider defaults`, async () => {
      for (const tools of [undefined, [tool]]) {
        await native.chatComplete(messages, { model, stream: false, tools, maxTokens: 200 });
        assert.equal(requests.at(-1)!.output_config.effort, "medium");
        assert.ok(requests.at(-1)!.max_tokens > 200, "connection pings retain output room for mandatory thinking");
        // Off with nothing else asked for still thinks, at the lowest effort.
        await native.chatComplete(messages, { model, stream: false, tools, reasoningEffort: "none" });
        assert.deepEqual(requests.at(-1)!.thinking, { type: "adaptive", display: "summarized" });
        assert.equal(requests.at(-1)!.output_config.effort, "low");
        await native.chatComplete(messages, { model, stream: false, tools, reasoningEffort: "xhigh" });
        assert.equal(requests.at(-1)!.output_config.effort, "xhigh");
        await native.chatComplete(messages, {
          model,
          stream: false,
          tools,
          reasoningEffort: "xhigh",
          enabledParameters: { reasoningEffort: false },
        });
        assert.equal(requests.at(-1)!.output_config, undefined);
        assert.equal(requests.at(-1)!.thinking, undefined);
        await native.chatComplete(messages, {
          model: "claude-opus-5",
          stream: false,
          tools,
          reasoningEffort: "none",
          captureReasoning: true,
          toolChoice: "required",
        });
        assert.deepEqual(requests.at(-1)!.thinking, { type: "disabled" });
        assert.deepEqual(requests.at(-1)!.tool_choice, tools ? { type: "any" } : undefined);
        await native.chatComplete(messages, {
          model: "claude-fable-5",
          stream: false,
          tools,
          reasoningEffort: "none",
          captureReasoning: true,
        });
        assert.equal(
          requests.at(-1)!.output_config.effort,
          "low",
          "other mandatory-thinking models honor the lightest effort",
        );
      }
    });

    await test(`${model} mandatory thinking headroom respects the connection's output cap`, async () => {
      const capped = new AnthropicProvider(`${baseUrl}/anthropic`, "fixture", undefined, undefined, 512);
      for (const tools of [undefined, [tool]]) {
        await capped.chatComplete(messages, { model, stream: false, tools, maxTokens: 4096, reasoningEffort: "max" });
        assert.equal(requests.at(-1)!.max_tokens, 512);
      }
    });

    await test(`${model} legacy custom budgets are normalized, structured output survives, continuation preserves history`, async () => {
      const customParameters = {
        thinking: { type: "enabled", budget_tokens: 2000 },
        output_config: { format: { type: "json_schema", schema: { type: "object", properties: {} } } },
        temperature: 0.4,
        top_p: 0.8,
        top_k: 8,
      };
      const original = structuredClone(customParameters);
      const history: ChatMessage[] = [
        ...messages,
        { role: "system", content: "Depth instruction" },
        { role: "assistant", content: "The door " },
      ];
      for (const tools of [undefined, [tool]]) {
        await native.chatComplete(history, { model, stream: false, tools, customParameters, captureReasoning: true });
        const body = requests.at(-1)!;
        assert.deepEqual(body.thinking, { type: "adaptive", display: "summarized" });
        assert.deepEqual(body.output_config, { ...customParameters.output_config, effort: "medium" });
        assert.equal(body.messages[1].role, "system", "depth system instruction retains its position");
        // The reply being continued ends with the continuation prompt, never with the assistant turn.
        assert.equal(body.messages.at(-1).role, "user", "no rejected assistant prefill");
        assert.ok(JSON.stringify(body.messages.at(-1)).includes(ASSISTANT_CONTINUATION_PROMPT));
        assert.ok(JSON.stringify(body.messages).includes("The door"));
        assert.equal(body.temperature, undefined);
        assert.deepEqual(customParameters, original, "stored parameters are not mutated");
        await native.chatComplete(messages, {
          model,
          stream: false,
          tools,
          customParameters: { thinking: { type: "disabled" } },
        });
        assert.deepEqual(requests.at(-1)!.thinking, { type: "adaptive", display: "summarized" });
        for (const type of ["disabled", "between_tools"]) {
          await native.chatComplete(messages, {
            model,
            stream: false,
            tools,
            reasoningEffort: "none",
            customParameters: { thinking: { type } },
          });
          assert.deepEqual(requests.at(-1)!.thinking, { type: "adaptive", display: "summarized" }, `saved ${type}`);
          assert.equal(requests.at(-1)!.output_config.effort, "low");
        }
      }
      assert.equal(history.at(-1)!.content, "The door ");
    });

    await test(`${model} on OpenRouter and OAI-compatible gateways keeps effort and tools without disabling reasoning`, async () => {
      for (const kind of ["openrouter", "custom", "nanogpt"] as const) {
        const provider = new OpenAIProvider(`${baseUrl}/proxy/v1`, "fixture", undefined, undefined, undefined, kind);
        for (const stream of [false, true]) {
          for (const reasoningEffort of ["none", "xhigh"] as const) {
            const options: ChatOptions = {
              model: kind === "openrouter" ? `anthropic/${dotted}` : kind === "nanogpt" ? dotted : model,
              stream,
              reasoningEffort,
              temperature: 0.5,
              topP: 0.8,
              customParameters: {
                temperature: 0.6,
                top_p: 0.9,
                top_k: 20,
                min_p: 0.1,
                frequency_penalty: 0.2,
                presence_penalty: 0.3,
              },
              tools: [tool],
              toolChoice: "required",
              onToken: () => {},
            };
            assert.equal(
              (await provider.chatComplete([...messages, { role: "assistant", content: "The door" }], options)).content,
              "Hello Mari",
            );
            const body = requests.at(-1)!;
            const effort = reasoningEffort === "none" ? "low" : reasoningEffort;
            assert.equal(kind === "openrouter" ? body.reasoning.effort : body.reasoning_effort, effort);
            assert.equal(body.tool_choice, "auto");
            assert.deepEqual(body.tools, [tool]);
            for (const sampler of Object.keys(options.customParameters!)) {
              assert.equal(sampler in body, false, `${kind} must omit saved ${sampler} for ${model}`);
            }
            assert.equal(body.chat_template_kwargs, undefined, "local proxy URLs must not disable mandatory thinking");
            assert.deepEqual(body.messages.at(-1), { role: "user", content: ASSISTANT_CONTINUATION_PROMPT });
            const chunks: string[] = [];
            for await (const chunk of provider.chat(messages, options)) chunks.push(chunk);
            assert.equal(chunks.join(""), "Hello Mari");
            assert.equal(requests.at(-1)!.tool_choice, "auto");
            for (const sampler of Object.keys(options.customParameters!)) {
              assert.equal(sampler in requests.at(-1)!, false, `${kind} streaming must omit saved ${sampler}`);
            }
          }
        }
      }
    });

    await test(`${model} on gateways sends an earlier reply's signed reasoning back only within its tool loop`, async () => {
      // With Exclude Past Reasoning off, a saved reply carries its signed reasoning into a prompt the Engine rebuilt,
      // so the messages before it may have changed. Only the tool round in progress keeps its own.
      const earlier = { type: "reasoning.text", text: "Greet back.", signature: "sig-earlier" };
      const current = { type: "reasoning.text", text: "Look it up.", signature: "sig-current" };
      const call = { id: "call_1", type: "function" as const, function: { name: "lookup", arguments: "{}" } };
      for (const kind of ["custom", "nanogpt"] as const) {
        const provider = new OpenAIProvider(`${baseUrl}/proxy/v1`, "fixture", undefined, undefined, undefined, kind);
        // Claude Opus 5 does not check what came before a block, so its saved reasoning still goes back.
        for (const [id, checked] of [
          [kind === "nanogpt" ? dotted : model, true],
          ["claude-opus-5", false],
        ] as const) {
          await provider.chatComplete(
            [
              ...messages,
              { role: "assistant", content: "Hi Pat", providerMetadata: { reasoning_details: [earlier] } },
              { role: "user", content: "Look up the doors." },
              {
                role: "assistant",
                content: "",
                tool_calls: [call],
                providerMetadata: { reasoning_details: [current] },
              },
              { role: "tool", content: "Doors open.", tool_call_id: "call_1" },
            ],
            { model: id, stream: false, tools: [tool] },
          );
          const sent = requests.at(-1)!.messages;
          assert.deepEqual(
            sent[2],
            checked
              ? { role: "assistant", content: "Hi Pat" }
              : { role: "assistant", content: "Hi Pat", reasoning_details: [earlier] },
            `${kind} ${id}: the earlier reply ${checked ? "goes without" : "keeps"} its reasoning`,
          );
          assert.deepEqual(
            sent[4],
            { role: "assistant", content: null, tool_calls: [call], reasoning_details: [current] },
            `${kind} ${id}: the tool round keeps its reasoning`,
          );
        }
      }
    });

    await test(`${model} on subscription uses adaptive thinking and never sends manual budgets or disabled thinking`, async () => {
      let sdkOptions: Record<string, any> = {};
      __setSdkForTesting({
        query: ((args: { options: Record<string, unknown> }) => {
          sdkOptions = args.options;
          return (async function* () {
            yield {
              type: "stream_event",
              event: { type: "content_block_delta", delta: { type: "text_delta", text: "Hello Mari" } },
            };
            yield {
              type: "result",
              subtype: "success",
              result: "",
              usage: { input_tokens: 12, output_tokens: 8 },
              modelUsage: { [model]: {} },
              fast_mode_state: "off",
            };
          })();
        }) as never,
      });
      try {
        const provider = new ClaudeSubscriptionProvider("", "");
        await provider.chatComplete(messages, { model, stream: true });
        assert.equal(sdkOptions.effort, "medium", "subscription requests use the documented default explicitly");
        await provider.chatComplete(messages, { model, stream: true, enabledParameters: { reasoningEffort: false } });
        assert.equal(sdkOptions.effort, undefined, "the connection can omit the effort parameter");
        for (const reasoningEffort of [undefined, "none", "max"] as const) {
          await provider.chatComplete(messages, {
            model,
            stream: true,
            reasoningEffort,
            enableThinking: true,
            captureReasoning: true,
          });
          assert.deepEqual(sdkOptions.thinking, { type: "adaptive", display: "summarized" });
          assert.equal(sdkOptions.effort, reasoningEffort === "none" ? "low" : (reasoningEffort ?? "medium"));
        }
        await provider.chatComplete(messages, {
          model,
          stream: true,
          customParameters: {
            thinking: { type: "enabled", budgetTokens: 2000 },
            maxThinkingTokens: 2000,
            effort: "none",
          },
        });
        assert.deepEqual(sdkOptions.thinking, { type: "adaptive" });
        assert.equal(sdkOptions.effort, "low");
        assert.equal(sdkOptions.maxThinkingTokens, undefined);
      } finally {
        __setSdkForTesting(null);
      }
    });

    await test(`${model} tool rounds send round one's prompt and thinking blocks back unchanged`, async () => {
      for (const stream of [false, true]) {
        // A plain turn, and Continue on a cut-off reply, which round one asks for with the continuation prompt.
        for (const start of [messages, [...messages, { role: "assistant" as const, content: "The door " }]]) {
          const options: ChatOptions = { model, stream, tools: [tool], toolChoice: "auto", reasoningEffort: "high" };
          const sent = loopRequests.length;
          const first = await looping.chatComplete(start, options);
          assert.equal(first.toolCalls.length, 1);
          const second = await looping.chatComplete(
            [
              ...start,
              {
                role: "assistant",
                content: first.content ?? "",
                tool_calls: first.toolCalls,
                ...(first.providerMetadata ? { providerMetadata: first.providerMetadata } : {}),
              },
              { role: "tool", content: "Doors open.", tool_call_id: first.toolCalls[0]!.id },
            ],
            options,
          );
          assert.equal(second.content, "Done.");
          const [roundOne, roundTwo] = loopRequests.slice(sent);
          assert.deepEqual(roundTwo.system, roundOne.system);
          assert.deepEqual(roundTwo.tools, roundOne.tools);
          assert.deepEqual(roundTwo.thinking, roundOne.thinking);
          const prefix = roundOne.messages.length;
          assert.deepEqual(roundTwo.messages.slice(0, prefix), roundOne.messages, "round two starts with round one");
          assert.deepEqual(
            roundTwo.messages[prefix],
            { role: "assistant", content: [...thinkingBlocks, toolUse] },
            "both thinking blocks go back unchanged and in order, before the tool call",
          );
          assert.equal(roundTwo.messages[prefix + 1].content[0].type, "tool_result");
          assert.equal(roundTwo.messages.length, prefix + 2);
        }
      }
    });

    await test(`${model} a tool round that the connection's context window trims goes without round one's thinking`, async () => {
      // Agents and Professor Mari have no fit of their own between rounds: the provider's is the only trim.
      const small = new AnthropicProvider(`${loopServer.origin}/v1`, "fixture", 6_000);
      const options: ChatOptions = { model, stream: false, tools: [tool], toolChoice: "auto", maxTokens: 500 };
      const start: ChatMessage[] = [
        { role: "system", content: "Chat normally." },
        { role: "user", content: `Old line. ${"lorem ".repeat(1_000)}`, contextKind: "history" },
        { role: "assistant", content: "Old reply.", contextKind: "history" },
        { role: "user", content: "Open the doors.", contextKind: "history" },
      ];
      const sent = loopRequests.length;
      const first = await small.chatComplete(start, options);
      await small.chatComplete(
        [
          ...start,
          { role: "assistant", content: "", tool_calls: first.toolCalls, providerMetadata: first.providerMetadata },
          // A long result pushes the round past the window, so the oldest exchange goes.
          { role: "tool", content: "lorem ".repeat(2_500), tool_call_id: first.toolCalls[0]!.id },
        ],
        options,
      );
      const [roundOne, roundTwo] = loopRequests.slice(sent);
      assert.ok(JSON.stringify(roundOne.messages).includes("Old line."), "round one fits whole");
      assert.ok(!JSON.stringify(roundTwo.messages).includes("Old line."), "round two is trimmed");
      assert.deepEqual(roundTwo.messages.at(-2), { role: "assistant", content: [toolUse] });
    });

    await test(`${model} reasoning that streams no text for longer than the inactivity timeout still answers`, async () => {
      const reasoningMessages: ChatMessage[] = [{ role: "user", content: "silent_reasoning" }];
      for (const tools of [undefined, [tool]]) {
        const thoughts: string[] = [];
        const tokens: string[] = [];
        const started = Date.now();
        const result = await withLlmInactivityTimeout(300, (signal) =>
          looping.chatComplete(reasoningMessages, {
            model,
            stream: true,
            tools,
            captureReasoning: true,
            signal,
            onThinking: (chunk) => void thoughts.push(chunk),
            onToken: (chunk) => void tokens.push(chunk),
          }),
        );
        assert.ok(Date.now() - started >= SILENT_REASONING_MS, "the reasoning outlasted the inactivity timeout");
        assert.equal(result.content, "Answer.");
        assert.deepEqual(tokens, ["Answer."]);
        assert.deepEqual(thoughts, ["Weighed it."], "the summary arrives; the empty deltas show nothing");
      }
    });
  }
} finally {
  await server.close();
  await loopServer.close();
}
