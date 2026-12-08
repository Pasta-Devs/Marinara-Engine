import assert from "node:assert/strict";
import { presentCommandCenterResults } from "../../../packages/client/src/lib/command-center.js";
import { buildOmnibarFeatureResults } from "../../../packages/client/src/lib/omnibar-feature-rows.js";
import {
  buildOmnibarGlobalMessageResults,
  matchesWholeWord,
} from "../../../packages/client/src/lib/omnibar-results.js";
import { searchOmnibar } from "../../../packages/client/src/lib/omnibar-search.js";
import { omnibarRecordRowId } from "../../../packages/client/src/lib/omnibar-row-visual.js";

// QC panel 4 #21 and #51: Ctrl+K ranking and docs matching.

const t = ((_key: string, fallback?: string) => fallback ?? _key) as never;

// "quick": a Feature row renders above the Chats group, so the chat that starts with the word is lifted into Top hit.
{
  const presented = presentCommandCenterResults(
    [
      { id: "feature:quick-replies", title: "Quick replies", category: "docs", group: "features", score: 900 },
      { id: "chat:harlan", title: "Quick question for Harlan", category: "chat", score: 230 },
    ],
    { query: "quick" },
  );
  assert.equal(presented.groups[0]?.id, "top-hit", "quick: a Top hit is shown");
  assert.equal(presented.results[0]?.id, "chat:harlan", "quick: the chat is the Top hit, above Feature");
}

// With nothing above it the chat is already the first row: no Top hit is added.
{
  const presented = presentCommandCenterResults(
    [{ id: "chat:harlan", title: "Quick question for Harlan", category: "chat", score: 230 }],
    { query: "quick" },
  );
  assert.notEqual(presented.groups[0]?.id, "top-hit", "a lone first row is not repeated as Top hit");
}

// "quick" only starts the SillyTavern word "quick reply": the feature row alone, without its action rows.
{
  const rows = buildOmnibarFeatureResults({ query: "quick", activeChatId: null, t });
  assert.ok(rows.length > 0, "quick still finds the feature");
  assert.ok(
    rows.every((row) => row.id.split(":").length === 2),
    `quick lists no feature actions (got ${rows.map((row) => row.id).join(", ")})`,
  );
  const named = buildOmnibarFeatureResults({ query: "quick reply", activeChatId: null, t });
  assert.ok(
    named.some((row) => row.id.split(":").length === 3),
    "the whole word still lists the feature's actions",
  );
}

// "prompt" in a chat: the chat's own Peek (a feature action on the open chat) beats Media's Prompt Overrides.
{
  const presented = presentCommandCenterResults(
    [
      {
        id: "chat-setting:preset",
        title: "Preset for this chat",
        category: "settings",
        group: "current-work",
        score: 300,
        control: { type: "choice" },
      },
      {
        id: "feature:peek:peek-chat",
        title: "Peek at this chat's prompt",
        category: "navigation",
        group: "features",
        score: 899,
        action: { kind: "open-chat-tool", chatId: "c1", tool: "peek" },
      } as never,
      { id: "settings-section-detail:prompt-overrides", title: "Prompt Overrides", category: "settings", score: 260 },
    ],
    { query: "prompt" },
  );
  assert.equal(presented.groups[0]?.id, "top-hit");
  assert.equal(presented.results[0]?.id, "feature:peek:peek-chat", "prompt: Peek is the Top hit");
}

// A junk query that only contains a chat's name inside a longer word opens nothing.
{
  const data = {
    commands: [],
    chats: [],
    resources: [{ id: "wren", kind: "character", name: "Wren" }],
    connections: [],
  };
  const junk = searchOmnibar("wrenquick", data as never).filter((row) => row.id === "character:wren");
  assert.equal(junk.length, 0, "wrenquick does not find Wren");
  const sentence = searchOmnibar("talk to wren", data as never).filter((row) => row.id === "character:wren");
  assert.equal(sentence.length, 1, "a sentence naming Wren still finds her");
}

// Docs: a short word must be a whole word of the passage.
assert.equal(matchesWholeWord("Hand me the wrench", "wren"), false);
assert.equal(matchesWholeWord("Wren's room", "wren"), true);
assert.equal(matchesWholeWord("the wren sings", "wren"), true);

// A message hit shows its speaker's picture; your own line borrows nobody's.
assert.equal(
  omnibarRecordRowId({
    id: "message:c1:3",
    category: "chat",
    action: { kind: "goto-message", chatId: "c1", messageNumber: 3 },
    pictureRowId: null,
  }),
  undefined,
);
assert.equal(
  omnibarRecordRowId({
    id: "message:c1:4",
    category: "chat",
    action: { kind: "goto-message", chatId: "c1", messageNumber: 4 },
    pictureRowId: "character:wren",
  }),
  "character:wren",
);
assert.equal(
  omnibarRecordRowId({
    id: "message:c1:5",
    category: "chat",
    action: { kind: "goto-message", chatId: "c1", messageNumber: 5 },
  }),
  "chat:c1",
);

{
  const hit = (messageNumber: number, role: string, characterId: string | null) =>
    ({
      chatId: "c1",
      chatName: "Tavern",
      messageNumber,
      role,
      characterId,
      speaker: characterId ? "Wren" : null,
      snippet: "the gate",
      createdAt: "",
    }) as never;
  const rows = buildOmnibarGlobalMessageResults({
    activeChatId: null,
    chats: [{ chatId: "c1", chatName: "Tavern", chatMode: "roleplay", matches: 2, cast: ["Wren"] } as never],
    hits: [hit(1, "user", null), hit(2, "assistant", "wren")],
    messageSearchQuery: "gate",
    t,
  });
  assert.equal(rows.find((row) => row.id === "message:c1:1")?.pictureRowId, null, "your own line: no character face");
  assert.equal(rows.find((row) => row.id === "message:c1:2")?.pictureRowId, "character:wren", "the speaker's face");
}

console.log("palette ranking: ok");

// QC panel 6, p5-04: words spread over a setting's title and aliases still find it.
{
  const { scoreOmnibarText } = await import("../../../packages/client/src/lib/omnibar-search.js");
  const values = ["Guide swipes/regens with chat input", "guided", "regenerate", "swipes", "generations"];
  assert.ok(scoreOmnibarText("guided regenerate", values) >= 100, "guided regenerate: a literal match");
  assert.ok(scoreOmnibarText("guide generations", values) >= 100, "guide generations: a literal match");
  assert.ok(scoreOmnibarText("guided pancakes", values) < 100, "a word found nowhere is not a literal match");
  console.log("palette ranking: spread words OK");
}
