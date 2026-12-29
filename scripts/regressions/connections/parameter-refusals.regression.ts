import assert from "node:assert/strict";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// A service that blocks a setting says so only by refusing it. The Chat Completions path resends without the settings
// a refusal names, remembers them for that service and model, and leaves them out from then on; the panel reads the
// same memory and hides them.
const store = makeTempStore("parameter-refusals");
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";

try {
  const {
    detectRefusedParameterFields,
    parameterRefusalService,
    refusedGenerationParameters,
    refusedParameterFields,
    resetParameterRefusalsForTesting,
  } = await import("../../../packages/server/src/services/llm/parameter-refusals.js");
  const { createLLMProvider } = await import("../../../packages/server/src/services/llm/provider-registry.js");
  const { logger } = await import("../../../packages/server/src/lib/logger.js");
  const { relevantGenerationParameters } =
    await import("../../../packages/shared/src/constants/generation-parameter-relevance.js");

  const sent = { temperature: 0.7, top_p: 0.9, top_k: 40, frequency_penalty: 0.3, presence_penalty: 0.2 };
  const detect = (error: unknown, body: Record<string, unknown> = sent) =>
    detectRefusedParameterFields(typeof error === "string" ? error : JSON.stringify(error), body);

  // Refusals in the shapes services actually use.
  assert.deepEqual(
    detect({ error: { message: "Unsupported parameter: 'presence_penalty' is not supported with this model." } }),
    ["presence_penalty"],
  );
  assert.deepEqual(
    detect({
      error: {
        message:
          "Unsupported value: 'temperature' does not support 0.7 with this model. Only the default (1) value is supported.",
      },
    }),
    ["temperature"],
  );
  assert.deepEqual(
    detect({ detail: [{ type: "extra_forbidden", loc: ["body", "top_k"], msg: "Extra inputs are not permitted" }] }),
    ["top_k"],
  );
  assert.deepEqual(detect("Unrecognized request argument supplied: frequency_penalty"), ["frequency_penalty"]);
  assert.deepEqual(
    detect({
      message: "temperature/top_p must be omitted or 1.0",
      type: "invalid_request_message_error",
      code: "3051",
    }),
    ["temperature", "top_p"],
    "Mistral 5's refusal names both samplers",
  );
  assert.deepEqual(detect({ error: { message: "frequencyPenalty is not supported for this model" } }), [
    "frequency_penalty",
  ]);
  assert.deepEqual(
    detect({ error: { message: "`temperature` and `top_p` cannot both be specified for this model." } }),
    ["top_p"],
    "two samplers refused together drop only top_p",
  );
  assert.deepEqual(
    detect({ error: { message: "temperature and top_p are not supported together; only one of them may be set." } }),
    ["top_p"],
    "the temperature + top_p pair, both named, still drops only top_p",
  );
  assert.deepEqual(
    detect({ error: { message: "top_p and frequency_penalty are both not supported" } }).sort(),
    ["frequency_penalty", "top_p"],
    "together wording about other fields keeps every field it names",
  );
  assert.deepEqual(
    detect({ error: { message: "temperature, top_p and top_k are all not supported together for this model" } }).sort(),
    ["temperature", "top_k", "top_p"],
    "three fields refused together are all dropped",
  );
  // Not refusals of a setting: a value out of range, a refusal about something else, a field that was not sent.
  assert.deepEqual(detect({ error: { message: "temperature must be between 0 and 1" } }), []);
  assert.deepEqual(
    detect({ error: { message: "min_p is not allowed to be 1; it must be between 0 and 1" } }, { ...sent, min_p: 1 }),
    [],
    "refusal wording about a value out of range refuses the value, not the setting",
  );
  assert.deepEqual(
    detect({ error: { message: "Invalid 'top_k': not allowed. Expected a value <= 100, but got 400 instead." } }),
    [],
  );
  assert.deepEqual(
    detect({ error: { message: "top_k is not supported. Valid top_p values are between 0 and 1." } }),
    ["top_k"],
    "another field's bound in the next sentence does not cancel a refusal",
  );
  assert.deepEqual(detect({ error: { message: "messages: role 'tool' is not supported" } }), []);
  assert.deepEqual(detect({ error: { message: "top_k is not supported" } }, { temperature: 0.7 }), []);
  assert.deepEqual(
    detect(
      { error: { message: "The parameter 'min_p' is not supported by the AI Horde chat completions endpoint." } },
      { ...sent, min_p: 0.05 },
    ),
    ["min_p"],
    "AI Horde's refusal of min_p",
  );

  // The request path: refuse frequency_penalty and top_k, accept everything else.
  const bodies: Array<Record<string, unknown>> = [];
  const server = await startFakeProvider((request, response, raw) => {
    const body = JSON.parse(raw) as Record<string, unknown>;
    bodies.push(body);
    // Refuses a min_p value out of range, and takes any other request.
    if (request.url?.startsWith("/range/") && "min_p" in body) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "min_p is not allowed to be 1; it must be between 0 and 1" } }));
      return;
    }
    // Refuses top_k, then fails for another reason.
    if (request.url?.startsWith("/broken/")) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(
        JSON.stringify({ error: { message: "top_k" in body ? "top_k is not supported" : "model is busy" } }),
      );
      return;
    }
    // Like AI Horde: refuses top_k and min_p, naming only the first one it finds.
    const hordeRefuses = request.url?.startsWith("/horde/") ? ["top_k", "min_p"].find((field) => field in body) : "";
    if (hordeRefuses) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          error: {
            message: `The parameter '${hordeRefuses}' is not supported by the AI Horde chat completions endpoint.`,
            type: "invalid_request_error",
            param: hordeRefuses,
            code: "UnsupportedChatParameter",
          },
        }),
      );
      return;
    }
    if ("frequency_penalty" in body) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "frequency_penalty is not supported by this provider" } }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        id: "x",
        object: "chat.completion",
        choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
    );
  });
  const base = `${server.origin}/v1`;
  const service = parameterRefusalService("custom", base);
  resetParameterRefusalsForTesting();

  const ask = async (customParameters?: Record<string, unknown>) => {
    const provider = createLLMProvider("custom", base, "key");
    const result = await provider.chatComplete([{ role: "user", content: "hi" }], {
      model: "some-model",
      stream: false,
      temperature: 0.7,
      maxTokens: 50,
      frequencyPenalty: 0.4,
      ...(customParameters ? { customParameters } : {}),
    });
    assert.equal(result.content, "ok");
  };

  try {
    await ask();
    assert.equal(bodies.length, 2, "the refused request is sent once more");
    assert.equal(bodies[0]!.frequency_penalty, 0.4);
    assert.equal("frequency_penalty" in bodies[1]!, false);
    assert.equal(bodies[1]!.temperature, 0.7, "only the refused setting is dropped");
    assert.deepEqual(refusedParameterFields(service, "some-model"), ["frequency_penalty"]);
    assert.deepEqual(refusedGenerationParameters(service, "some-model"), ["frequencyPenalty"]);
    assert.deepEqual(refusedParameterFields(service, "other-model"), [], "remembered per model");
    assert.deepEqual(refusedParameterFields(parameterRefusalService("custom", `${base}x`), "some-model"), []);

    await ask();
    assert.equal(bodies.length, 3, "a remembered refusal is left out from the first try");
    assert.equal("frequency_penalty" in bodies[2]!, false);

    // Custom Parameters are the user's own: sent as asked, and their refusal is reported, not retried.
    await assert.rejects(ask({ frequency_penalty: 0.9 }), /frequency_penalty/);
    assert.equal(bodies.length, 4);
    assert.equal(bodies[3]!.frequency_penalty, 0.9);

    // A service that names one refused setting per answer gets a retry for each, and all of them are remembered.
    const hordeBase = base.replace(/\/v1$/u, "/horde/v1");
    const hordeService = parameterRefusalService("custom", hordeBase);
    const askHorde = async () => {
      const result = await createLLMProvider("custom", hordeBase, "0000000000").chatComplete(
        [{ role: "user", content: "hi" }],
        { model: "koboldcpp/some-model", stream: false, temperature: 0.7, maxTokens: 50, topK: 40, minP: 0.05 },
      );
      assert.equal(result.content, "ok");
    };
    bodies.length = 0;
    await askHorde();
    assert.equal(bodies.length, 3, "one retry per refused setting");
    assert.equal(bodies[0]!.top_k, 40);
    assert.equal(bodies[0]!.min_p, 0.05);
    assert.equal("top_k" in bodies[2]!, false);
    assert.equal("min_p" in bodies[2]!, false);
    assert.equal(bodies[2]!.temperature, 0.7);
    assert.deepEqual(refusedParameterFields(hordeService, "koboldcpp/some-model").sort(), ["min_p", "top_k"]);
    assert.deepEqual(refusedGenerationParameters(hordeService, "koboldcpp/some-model").sort(), ["minP", "topK"]);
    await askHorde();
    assert.equal(bodies.length, 4, "both are left out from the first try");

    // A value out of range is reported, not retried without the setting, and Min P stays in the panel.
    const rangeBase = base.replace(/\/v1$/u, "/range/v1");
    const rangeService = parameterRefusalService("custom", rangeBase);
    bodies.length = 0;
    await assert.rejects(
      createLLMProvider("custom", rangeBase, "key").chatComplete([{ role: "user", content: "hi" }], {
        model: "some-model",
        stream: false,
        maxTokens: 50,
        topK: 40,
        minP: 1,
      }),
      /must be between 0 and 1/,
    );
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0]!.min_p, 1);
    assert.deepEqual(refusedParameterFields(rangeService, "some-model"), []);
    assert.deepEqual(refusedGenerationParameters(rangeService, "some-model"), []);

    // A retry that fails for another reason stops there and remembers nothing.
    const brokenBase = base.replace(/\/v1$/u, "/broken/v1");
    bodies.length = 0;
    await assert.rejects(
      createLLMProvider("custom", brokenBase, "key").chatComplete([{ role: "user", content: "hi" }], {
        model: "some-model",
        stream: false,
        maxTokens: 50,
        topK: 40,
      }),
      /model is busy/,
    );
    assert.equal(bodies.length, 2);
    assert.deepEqual(refusedParameterFields(parameterRefusalService("custom", brokenBase), "some-model"), []);
  } finally {
    await server.close();
  }

  // AI Horde serves a key without kudos only up to a reply and a prompt size, and names both when it refuses more.
  // The request is made again within them, by the code and the wording alone: this address is not AI Horde's.
  {
    const free = { output: 512, input: 16_384 };
    const horde: Array<Record<string, unknown>> = [];
    let shrinkAfterFirst = false;
    const upfront = "without kudos held upfront.";
    const cost =
      "For more, the client needs to already have the required kudos. This request needs 793.52 kudos held upfront, the most it can cost.";
    const hordeServer = await startFakeProvider((request, response, raw) => {
      const body = JSON.parse(raw) as Record<string, unknown> & { max_tokens?: number; messages: unknown[] };
      horde.push(body);
      const refuse = (message: string, code = "KudosUpfront", status = 403) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { message, type: "permission_error", param: null, code, metadata: {} } }));
      };
      // Settings are looked at before the size, as AI Horde does.
      if ("min_p" in body) return refuse("The parameter 'min_p' is not supported.", "UnsupportedChatParameter", 400);
      // AI Horde counts three characters to a token.
      const prompt = Math.ceil(JSON.stringify([body.messages, body.tools]).length / 3);
      const over = { output: (body.max_tokens ?? 512) > free.output, input: prompt > free.input };
      const workers = "The workers eligible for this request currently serve";
      const about = `This request's prompt is about ${prompt} tokens.`;
      const { output, input } = free;
      if (shrinkAfterFirst) {
        shrinkAfterFirst = false;
        free.output = output - 40;
      }
      if (request.headers.authorization !== "Bearer has-kudos") {
        if (over.output && over.input)
          return refuse(
            `${workers} up to ${output} tokens, from prompts of up to ${input} tokens, ${upfront} ${about} ${cost}`,
          );
        if (over.input) return refuse(`${workers} prompts of up to ${input} tokens ${upfront} ${about} ${cost}`);
        if (over.output) return refuse(`${workers} up to ${output} tokens ${upfront} ${cost}`);
      }
      const message = body.tools
        ? { tool_calls: [{ index: 0, id: "c", type: "function", function: { name: "roll", arguments: "{}" } }] }
        : { content: "Welcome!" };
      if (!body.stream) {
        response.writeHead(200, { "content-type": "application/json" });
        return response.end(
          JSON.stringify({
            choices: [{ index: 0, message: { role: "assistant", ...message }, finish_reason: "stop" }],
          }),
        );
      }
      const chunks = [{ delta: message }, { delta: {}, finish_reason: "stop" }];
      return writeEventStream(response, [
        ...chunks.map((choice) => ({ choices: [{ index: 0, ...choice }] })),
        "[DONE]",
      ]);
    });
    const origin = `${hordeServer.origin}/v1`;
    const hello = [{ role: "user" as const, content: "Hi!" }];
    const roll = {
      type: "function" as const,
      function: { name: "roll", parameters: { type: "object", properties: {} } },
    };
    const connect = (key: string) => createLLMProvider("custom", origin, key);
    const sizes = () => horde.splice(0).map((body) => body.max_tokens);
    const logged: string[] = [];
    const warn = logger.warn;
    logger.warn = ((...args: unknown[]) => void logged.push(JSON.stringify(args))) as typeof logger.warn;
    const now = Date.now;
    try {
      // Streamed, with a setting that is refused first, as the first message of a new chat is.
      const model = "koboldcpp/large";
      const stream = async (key: string, options: Record<string, unknown> = {}) => {
        let text = "";
        for await (const chunk of connect(key).chat(hello, { model, maxTokens: 4096, stream: true, ...options }))
          text += chunk;
        return text;
      };
      assert.equal(await stream("secret-key", { minP: 0.05 }), "Welcome!", "the reply comes within the free size");
      assert.deepEqual(sizes(), [4096, 4096, 512], "asked again with the size the refusal names");
      assert.equal(await stream("secret-key", { minP: 0.05 }), "Welcome!");
      assert.deepEqual(sizes(), [512], "the next turn starts with both refusals in mind");

      // Whole answers and tool calls take the same way, and so does a limit set in Custom Parameters.
      free.output = 300;
      const called = await connect("tools-key").chatComplete(hello, { model, maxTokens: 4096, tools: [roll] });
      assert.equal(called.toolCalls[0]?.function.name, "roll");
      const own = { model, maxTokens: 100, stream: false, customParameters: { max_tokens: 2000 } };
      assert.equal((await connect("own-key").chatComplete(hello, own)).content, "Welcome!");
      assert.deepEqual(sizes(), [4096, 300, 2000, 300]);
      assert.ok(
        logged.some((line) => line.includes("Custom Parameters") && line.includes("2000")),
        "and the log says so",
      );
      assert.ok(!logged.some((line) => /secret-key|tools-key|own-key/.test(line)), "no key is ever logged");

      // Only for that key and that model, never for a limit that is small enough, and for some minutes.
      free.output = 512;
      assert.equal(await stream("has-kudos"), "Welcome!");
      assert.equal(await stream("secret-key", { model: "koboldcpp/other", maxTokens: 400 }), "Welcome!");
      Date.now = () => now() + 10 * 60_000;
      free.output = 1000;
      assert.equal(await stream("secret-key"), "Welcome!");
      assert.deepEqual(sizes(), [4096, 400, 4096, 1000], "after some minutes the full size is tried again");

      // The size can shrink between two requests.
      shrinkAfterFirst = true;
      assert.equal(await stream("moving-key"), "Welcome!");
      assert.deepEqual(sizes(), [4096, 1000, 960]);

      // Too little to say anything with, and other refusals: shown as they are.
      free.output = 20;
      await assert.rejects(stream("small-key"), /403: .*up to 20 tokens/);
      assert.deepEqual(sizes(), [4096]);

      // A long chat goes without its oldest messages. The character and the newest message stay whole.
      Object.assign(free, { output: 512, input: 4096 });
      const system = { role: "system" as const, content: `You are Robin. ${"An innkeeper. ".repeat(100)}` };
      const history = Array.from({ length: 60 }, (_, index) => ({
        role: index % 2 ? ("assistant" as const) : ("user" as const),
        content: `Message ${index}. ${"Rain on the roof tonight. ".repeat(12)}`,
        contextKind: "history" as const,
      }));
      const turn = { role: "user" as const, content: "And the soup?", contextKind: "history" as const };
      const long = [system, ...history, turn];
      const askLong = (messages: typeof long, extra = {}) =>
        connect("long-key").chatComplete(messages, { model, maxTokens: 4096, stream: false, ...extra });
      assert.equal((await askLong(long)).content, "Welcome!");
      const [whole, ...shorter] = horde.splice(0);
      assert.equal(whole!.messages.length, 62);
      assert.equal(shorter.length, 1, "one more request is enough");
      const kept = shorter[0]!.messages as Array<{ content: string }>;
      assert.equal(shorter[0]!.max_tokens, 512);
      assert.equal(kept[0]!.content, system.content);
      assert.equal(kept.at(-1)!.content, turn.content);
      assert.ok(kept.length > 20 && kept.length < 61, `the newest messages stay: ${kept.length}`);
      assert.equal(kept.at(-2)!.content, history.at(-1)!.content);
      assert.equal((await askLong(long)).content, "Welcome!");
      assert.deepEqual(sizes(), [512], "the next turn is short enough at once");

      // Not where that would cut into the character, or where the chat's memory decides what is sent.
      const plain = /too long for a free request right now\. It is about [\d,]+ tokens, and AI Horde takes up to 4,096/;
      const heavy = [{ ...system, content: "An innkeeper. ".repeat(1500) }, turn];
      await assert.rejects(askLong(heavy as typeof long), plain);
      await assert.rejects(askLong(long, { preserveContext: true, maxContext: 60_000 }), plain);
      assert.equal(horde.splice(0).length, 2, "neither is asked twice");
    } finally {
      Date.now = now;
      logger.warn = warn;
      await hordeServer.close();
    }
  }

  // The panel hides remembered settings, and "Show unsupported parameters" can still reveal them.
  const shown = relevantGenerationParameters({
    provider: "custom",
    model: "some-model",
    capabilities: { refusedParameters: ["frequencyPenalty"] },
  });
  assert.equal(shown.has("frequencyPenalty"), false);
  assert.equal(shown.has("presencePenalty"), true);
  // Min P shows where Top K does, and each refusal hides only the setting it names.
  const custom = (refusedParameters?: Array<"topK" | "minP">) =>
    relevantGenerationParameters({ provider: "custom", model: "some-model", capabilities: { refusedParameters } });
  assert.equal(custom().has("minP"), true);
  assert.equal(custom(["minP"]).has("minP"), false, "a remembered min_p refusal hides Min P");
  assert.equal(custom(["minP"]).has("topK"), true);
  assert.equal(custom(["topK"]).has("minP"), true, "min_p is still sent when only top_k was refused");
  assert.equal(relevantGenerationParameters({ provider: "openai", model: "gpt-4o" }).has("minP"), false);

  // Survives a restart: a fresh module reads the saved file.
  const fresh = await import(
    `../../../packages/server/src/services/llm/parameter-refusals.js?fresh=${Date.now()}` as string
  );
  assert.deepEqual(fresh.refusedParameterFields(service, "some-model"), ["frequency_penalty"]);
  console.log("parameter-refusals regression passed");
} finally {
  await store.remove();
}
