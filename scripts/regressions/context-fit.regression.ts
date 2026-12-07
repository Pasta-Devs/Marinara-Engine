// Guards prompt survival when a connection's stored max_tokens eats most of the context window.
//
// Single-shot prompts (Noodle refreshes, summarizers) carry no messages marked contextKind
// "history", so the trimmer has nothing it may safely drop. It used to delete the prompt body
// anyway and send only the trailing instruction, which reaches the model as a request with no
// content to work from — and no error anywhere.
import assert from "node:assert/strict";
import {
  ContextFitError,
  estimateMessagesTokens,
  fitMessagesToContext,
} from "../../packages/server/src/services/llm/base-provider.js";
import type { ChatMessage } from "../../packages/server/src/services/llm/base-provider.js";
import { scopeIndividualGroupMessagesForTarget } from "../../packages/server/src/services/generation/prompt-message-scope.js";
import { postProcessMessages } from "../../packages/server/src/routes/generate/generate-route-utils.js";

const filler = (approximateTokens: number) => "word ".repeat(approximateTokens);

// Shaped like a Noodle timeline refresh: system rules, the context body, then the JSON format
// instruction. Nothing is annotated as history, because none of it is history.
const singleShotPrompt: ChatMessage[] = [
  { role: "system", content: filler(1000) },
  { role: "user", content: `# Active Noodle Accounts\n# Character Profiles\n${filler(3000)}` },
  { role: "user", content: `# JSON Output Format\n${filler(350)}` },
];

// A stored max_tokens of 32768 against a 36864 context window leaves an input budget far smaller
// than the prompt — the exact shape of the reported failure.
const squeezed = fitMessagesToContext(singleShotPrompt, { maxContext: 36864, maxTokens: 32768 });

// The prompt body must survive.
assert.equal(squeezed.messages.length, 3, "no message may be dropped from a single-shot prompt");
assert.match(squeezed.messages[1]!.content ?? "", /# Character Profiles/);

// The output budget yields instead, and must stay usable rather than collapsing to the floor.
assert.ok(
  squeezed.maxTokens !== undefined && squeezed.maxTokens < 32768,
  "max_tokens should be reduced to make room for the prompt",
);
assert.ok(squeezed.maxTokens! > 1000, `max_tokens collapsed to ${squeezed.maxTokens}`);

// A comfortable window changes nothing.
const roomy = fitMessagesToContext(singleShotPrompt, { maxContext: 98304, maxTokens: 32768 });
assert.equal(roomy.trimmed, false);
assert.equal(roomy.messages.length, 3);
assert.equal(roomy.maxTokens, 32768);

// Conversations still trim their history: that content is explicitly marked as expendable.
const conversation: ChatMessage[] = [
  { role: "system", content: filler(500) },
  { role: "user", content: `oldest turn ${filler(3000)}`, contextKind: "history" },
  { role: "assistant", content: `reply ${filler(3000)}`, contextKind: "history" },
  { role: "user", content: filler(200) },
];
const trimmedChat = fitMessagesToContext(conversation, { maxContext: 8192, maxTokens: 1024 });
assert.ok(trimmedChat.trimmed, "an oversized conversation should still trim history");
assert.ok(
  trimmedChat.messages.length < conversation.length,
  "history messages should still be removable when annotated",
);

// The caller's own budget travels with the result, so a reduction can be reported rather than
// silently changing what the user configured (#6614).
assert.equal(squeezed.requestedMaxTokens, 32768, "the requested reply budget must survive the fit");
assert.equal(roomy.requestedMaxTokens, 32768);

// A prompt that fills the window on its own leaves the reply at the floor: the shape of the
// reported failure, where a configured 1000 reached the provider as 128 with nothing logged.
const floored = fitMessagesToContext([{ role: "system", content: filler(8000) }], {
  maxContext: 8192,
  maxTokens: 1000,
});
assert.equal(floored.maxTokens, 128, `reply budget should rest on the floor, got ${floored.maxTokens}`);
assert.equal(floored.requestedMaxTokens, 1000, "the floor must still report what was asked for");

// With no context window configured nothing is touched at all.
const unbounded = fitMessagesToContext(singleShotPrompt, { maxTokens: 32768 });
assert.equal(unbounded.trimmed, false);
assert.equal(unbounded.messages.length, 3);

// A long chat far over its window keeps exactly the newest messages that fit, and fitting it stays quick. The fit
// used to recount the whole prompt after every message it dropped: over a minute for this chat. Memory Recall runs
// the same fit to learn which messages a request will send.
const longChat: ChatMessage[] = [
  { role: "system", content: filler(2000) },
  ...Array.from({ length: 2000 }, (_, index): ChatMessage => ({
    role: index % 2 ? "assistant" : "user",
    content: `M${index} ${filler(250)}`,
    contextKind: "history",
  })),
];
const fitStartedAt = performance.now();
const longFit = fitMessagesToContext(longChat, { maxContext: 128_000, maxTokens: 1024 });
const fitMs = performance.now() - fitStartedAt;
const keptHistory = longFit.messages.filter((message) => message.contextKind === "history");
assert.ok(keptHistory.length > 0 && keptHistory.length < 2000);
assert.deepEqual(
  keptHistory.map((message) => message.content),
  longChat.slice(-keptHistory.length).map((message) => message.content),
  "the newest messages stay, in order",
);
assert.equal(longFit.estimatedTokensAfter, estimateMessagesTokens(longFit.messages), "the running total is exact");
assert.ok(longFit.estimatedTokensAfter <= longFit.inputBudget!);
assert.ok(
  longFit.estimatedTokensAfter + estimateMessagesTokens([longChat[longChat.length - keptHistory.length - 1]!]) >
    longFit.inputBudget!,
  "the next older message would not have fit",
);
assert.ok(fitMs < 10_000, `fitting a long chat took ${Math.round(fitMs)} ms`);

// A preset section after the history (depth 0 or post-history) made the newest user message "removable" history,
// so it was dropped and the provider sent "Continue." instead. Every caller keeps the latest turn now; a chat send also
// keeps it whole.
{
  const chat: ChatMessage[] = [
    { role: "system", content: `<instructions>\n${filler(300)}\n</instructions>` },
    { role: "system", content: `<npc_playbook>\n${filler(300)}\n</npc_playbook>` },
    ...Array.from({ length: 6 }, (_, index) => ({
      role: (index % 2 ? "assistant" : "user") as ChatMessage["role"],
      content: `old ${index} ${filler(400)}`,
      contextKind: "history" as const,
    })),
    { role: "user", content: `NEWEST ${filler(200)}`, contextKind: "history" },
    { role: "system", content: `<post_history>\n${filler(50)}\n</post_history>`, contextKind: "injection" },
  ];
  for (const keepLatestUserTurn of [false, true]) {
    const fit = fitMessagesToContext(chat, { maxContext: 2200, maxTokens: 300, keepLatestUserTurn });
    assert.ok(
      fit.messages.some((message) => message.content.startsWith("NEWEST")),
      "the newest user message is never dropped",
    );
    assert.ok(fit.messages.some((message) => message.content.startsWith("<post_history>")));
  }
  const kept = fitMessagesToContext(chat, { maxContext: 2200, maxTokens: 300, keepLatestUserTurn: true });
  assert.equal(
    kept.messages.find((message) => message.content.startsWith("NEWEST"))!.content,
    chat.at(-2)!.content,
    "a chat send keeps the newest user message whole",
  );

  // Even when preset sections have to go, the newest user message stays.
  const tight = fitMessagesToContext(chat, { maxContext: 1300, maxTokens: 200, keepLatestUserTurn: true });
  // Preset sections left out to fit are named for the reply checkup.
  assert.deepEqual(tight.droppedPromptSections, ["Npc Playbook"]);
  assert.ok(tight.messages.some((message) => message.content.startsWith("NEWEST")));

  // When even the newest message cannot fit, a chat send stops with a clear error instead of cutting it.
  const huge: ChatMessage[] = [
    { role: "system", content: filler(100) },
    { role: "user", content: filler(4000), contextKind: "history" },
    { role: "system", content: filler(20), contextKind: "injection" },
  ];
  assert.throws(
    () => fitMessagesToContext(huge, { maxContext: 2000, maxTokens: 200, keepLatestUserTurn: true }),
    // A distinct error type: the Game dice rewrite recovers from this one only, not from other failures.
    (error: unknown) => error instanceof ContextFitError && /Max context window/.test(error.message),
  );
  // Other callers (agents, one-off prompts) keep their last-resort truncation.
  assert.doesNotThrow(() => fitMessagesToContext(huge, { maxContext: 2000, maxTokens: 200 }));
}

// Individual group replies: scoping sends the other character's newest reply with the user role. The person's message
// is the turn being answered, so it is the one kept, and the other reply gives way instead of the send failing.
{
  const scoped = scopeIndividualGroupMessagesForTarget(
    [
      { role: "system", content: filler(100) },
      { role: "user", content: `PERSON ${filler(100)}`, contextKind: "history" },
      { role: "assistant", content: `ALICE ${filler(1500)}`, contextKind: "history", characterId: "alice" },
    ],
    "bob",
    [
      { id: "alice", name: "Alice" },
      { id: "bob", name: "Bob" },
    ],
  );
  const alice = scoped.find((message) => message.content.startsWith("ALICE"))!;
  assert.equal(alice.role, "user");
  assert.equal(alice.scopedToUserRole, true, "another character's reply is marked when it is sent as user");
  assert.equal(scoped.find((message) => message.content.startsWith("PERSON"))!.scopedToUserRole, undefined);

  const chat: ChatMessage[] = scoped.map((message) => ({
    role: message.role,
    content: message.content,
    contextKind: message.contextKind,
    ...(message.scopedToUserRole ? { scopedToUserRole: true } : {}),
  }));
  const fit = fitMessagesToContext(chat, { maxContext: 1200, maxTokens: 200, keepLatestUserTurn: true });
  assert.equal(
    fit.messages.find((message) => message.content.startsWith("PERSON"))?.content,
    chat[1]!.content,
    "the person's message is kept whole",
  );
  const aliceAfter = fit.messages.find((message) => message.content.startsWith("ALICE"));
  assert.ok(!aliceAfter || aliceAfter.content.length < alice.content.length, "the other reply gives way instead");
}

// Strict formatting merges the person's message and another character's scoped reply into one user message. A smaller
// fallback connection fits that merged message again: the other reply still gives way, in either order, and the
// person's words stay whole instead of the send failing, even when the person quotes the other reply word for word.
for (const personFirst of [true, false]) {
  for (const quote of [false, true]) {
    const other: ChatMessage = {
      role: "user",
      content: `ALICE ${filler(quote ? 500 : 1500)}`,
      contextKind: "history",
      scopedToUserRole: true,
    };
    const person: ChatMessage = {
      role: "user",
      content: `PERSON ${quote ? other.content : filler(100)}`,
      contextKind: "history",
    };
    const formatted = postProcessMessages([
      { role: "system", content: filler(100) },
      { role: "assistant", content: "Bob earlier", contextKind: "history" },
      ...(personFirst ? [person, other] : [other, person]),
    ]);
    const turn = formatted.at(-1)!;
    assert.equal(formatted.length, 3, "the two user-role turns were merged");
    assert.equal(turn.scopedToUserRole, undefined, "the merged message is the person's turn");
    assert.equal(turn.scopedParts?.length, 1);
    assert.equal(turn.content.slice(turn.scopedParts![0]!.start).startsWith(other.content), true);

    const maxContext = quote ? 1600 : 1200;
    const fit = fitMessagesToContext(formatted, { maxContext, maxTokens: 200, keepLatestUserTurn: true });
    const sent = fit.messages.at(-1)!.content;
    assert.ok(sent.includes(person.content), "the person's message is kept whole");
    assert.ok(sent.length < turn.content.length, "the other reply gives way instead");
    assert.ok(estimateMessagesTokens(fit.messages) <= fit.inputBudget, "the merged message now fits");

    // A later fit of the same messages (the Game dice rewrite) can shorten the other reply further.
    const refit = fitMessagesToContext(fit.messages, {
      maxContext: maxContext - 150,
      maxTokens: 200,
      keepLatestUserTurn: true,
    });
    const resent = refit.messages.at(-1)!.content;
    assert.ok(resent.includes(person.content), "the person's message is still whole");
    assert.ok(resent.length < sent.length, "the other reply was shortened again");
  }
}

// A post-history section appended to the newest message must not make an older message look like the person's turn:
// the older turn is dropped to fit, and the newest is sent whole.
{
  const newest = `NEWEST ${filler(100)}`;
  const formatted = postProcessMessages([
    { role: "system", content: filler(100) },
    { role: "user", content: `OLDER ${filler(400)}`, contextKind: "history" },
    { role: "assistant", content: "reply", contextKind: "history" },
    { role: "user", content: newest, contextKind: "history" },
    { role: "system", content: `POST ${filler(30)}` },
  ]);
  assert.equal(formatted.at(-1)!.holdsPersonTurn, true, "the merged newest message is still the person's turn");
  const fit = fitMessagesToContext(formatted, { maxContext: 1000, maxTokens: 100, keepLatestUserTurn: true });
  assert.ok(!fit.messages.some((message) => message.content.startsWith("OLDER")), "the older turn gives way");
  assert.ok(fit.messages.at(-1)!.content.startsWith(newest), "the newest message is sent whole");
}

// Single user message merges the turns into one labelled transcript, which the provider fits again. A chat send never
// cuts that transcript: the system prompt gives way first, then the send stops with the clear error.
{
  const merged: ChatMessage[] = [
    { role: "system", content: filler(600) },
    { role: "user", content: `[USER]\nold ${filler(300)}\n\n[ASSISTANT]\nreply\n\n[USER]\nNEWEST ${filler(300)}` },
  ];
  const fit = fitMessagesToContext(merged, { maxContext: 2000, maxTokens: 200, keepLatestUserTurn: true });
  assert.equal(fit.messages.at(-1)!.content, merged[1]!.content, "the transcript with the newest turn is whole");
  assert.ok(fit.messages[0]!.content.length < merged[0]!.content.length, "the system prompt was shortened instead");
  assert.throws(
    () => fitMessagesToContext(merged, { maxContext: 700, maxTokens: 200, keepLatestUserTurn: true }),
    /Max context window/,
  );
}

process.stdout.write("Context fit regression passed.\n");
