import assert from "node:assert/strict";
import {
  projectMultiplayerGame,
  gameNarrationForParticipant,
} from "../../../packages/server/src/services/multiplayer/game-projection.js";
import {
  MultiplayerSnapshotTooLargeError,
  projectRoomSnapshot,
} from "../../../packages/server/src/services/multiplayer/room-projection.js";
import {
  characterStatTrackerLockKey,
  personaStatTrackerLockKey,
  multiplayerGameStateSchema,
  worldTrackerLockKey,
  createMarinaraProgression,
  questTrackerLockKey,
  questObjectiveTrackerLockKey,
  type MultiplayerStoredRoom,
} from "../../../packages/shared/src/index.js";
const room = {
  roomId: "room_fixture",
  participants: [
    { id: "host_fixture", displayName: "Mari", persona: { name: "Luna", description: "" }, isHost: true },
    { id: "guest_fixture", displayName: "Alex", persona: { name: "Rowan", description: "" }, isHost: false },
  ],
  characters: [
    { id: "character_fixture", name: "Guide", role: "character" },
    { id: "gm_fixture", name: "GM", role: "gm" },
  ],
} as MultiplayerStoredRoom;
const content =
  "[Narrator][main]A public harbor.\n[choices: Visit docks | Ask Guide]\n[Guide][whisper:Rowan]Private letter.\n[choices: SECRET OPTION | Another secret]\n[Guide][thought]SECRET THOUGHT\n[Narrator][main]The fog lifts.";
const audience = {
  roomId: room.roomId,
  participants: room.participants.map((p) => ({ id: p.id, name: p.persona.name })),
};
assert.ok(gameNarrationForParticipant(content, room, "guest_fixture", audience).includes("Private letter"));
assert.ok(!gameNarrationForParticipant(content, room, "host_fixture", audience).includes("Private letter"));
assert.ok(
  !gameNarrationForParticipant(content, room, "guest_fixture").includes("Private letter"),
  "unbound history hides private blocks",
);
assert.ok(
  !gameNarrationForParticipant(content, room, "guest_fixture", { ...audience, roomId: "other_room" }).includes(
    "Private letter",
  ),
);
assert.equal(gameNarrationForParticipant("[Guide][thought: truncated secret", room, "host_fixture"), "");
const publicLine = 'A sigh (thought so). [Guide] [main]: "Come on." [choices: Speech | Thought | Exit]';
assert.equal(gameNarrationForParticipant(publicLine, room, null), publicLine);
for (const name of ["Whisper", "Thought"]) {
  const spoken = `[${name}] [main]: The bell rings.`;
  assert.equal(gameNarrationForParticipant(spoken, room, null), spoken);
  assert.equal(gameNarrationForParticipant(`[${name}] [whisper:Rowan]: Secret`, room, "host_fixture", audience), "");
}
const publicReturn = "[Thistle](/main): The ferry is here.";
const privatePassage = "[Guide](/whisper:Rowan): Hide the key.\nKeep this quiet.";
const narration = "Narration: The ferry arrives.";
const crossing = `${privatePassage}\n${narration}`;
assert.equal(gameNarrationForParticipant(crossing, room, "guest_fixture", audience), crossing);
assert.equal(gameNarrationForParticipant(crossing, room, "host_fixture", audience), narration);
assert.equal(gameNarrationForParticipant(crossing, room, null, audience), narration);
assert.equal(gameNarrationForParticipant(`${privatePassage}\nNarration: [Guide][thought]Secret`, room, null), "");
for (const viewer of ["host_fixture", null]) {
  assert.equal(gameNarrationForParticipant(`${privatePassage}\n${publicReturn}`, room, viewer, audience), publicReturn);
}
for (const privateLine of [
  "Outside. [Guide] [whisper:Rowan]: Open it.",
  "[Guide](/whisper:Rowan) [main] [smiling]: Open it.",
  "[Guide] [whisper:Rowan|smiling]: Open it.",
]) {
  const mixed = `${privateLine}\n[choices: Open the box | Wait]\n[Narrator][main]Sunrise.`;
  const forPlayer = (id: string) => gameNarrationForParticipant(mixed, room, id, audience);
  assert.match(forPlayer("guest_fixture"), /Open it/);
  assert.doesNotMatch(forPlayer("host_fixture"), /Open it|Open the box/);
  assert.match(forPlayer("host_fixture"), /Sunrise/);
  if (mixed.startsWith("Outside")) assert.match(forPlayer("host_fixture"), /Outside/);
  const view = (viewerId: string) =>
    projectMultiplayerGame({
      room,
      viewerId,
      metadata: {},
      messages: [{ role: "assistant", content: mixed, extra: { multiplayerGameAudience: audience } }],
    });
  assert.deepEqual(view("guest_fixture").choices, ["Open the box", "Wait"]);
  assert.deepEqual(view("host_fixture").choices, []);
}
for (const privateLine of [
  "Outside. [Guide] [thought]: Secret",
  "[Guide] [main]: Story. [whisper:Rowan] Secret",
  "[Guide] [whisper:Rowan]Hello. [Guide] [whisper:Mari]Secret",
  "[Guide] [main] [thought]: Secret",
]) {
  const mixed = `${privateLine}\nSecret continuation\n[Narrator][main]Sunrise.`;
  for (const id of ["guest_fixture", "host_fixture", null])
    assert.doesNotMatch(gameNarrationForParticipant(mixed, room, id, audience), /Secret/);
}

const renamedRoom = {
  ...room,
  revision: 3,
  status: "active",
  generation: "idle",
  generations: 1,
  maxGenerations: 10,
  automaticReplies: true,
  round: null,
  participants: [
    ...room.participants.map((p) => ({
      ...p,
      persona: p.id === "guest_fixture" ? { ...p.persona, name: "Ash" } : p.persona,
      lastSequence: 0,
      joinsNextRound: false,
    })),
    {
      id: "later_fixture",
      displayName: "Later",
      persona: { name: "Rowan", description: "" },
      isHost: false,
      lastSequence: 0,
      joinsNextRound: false,
    },
  ],
} as MultiplayerStoredRoom;
const historicalSnapshot = (selfId: string, bound: boolean) =>
  projectRoomSnapshot({
    room: renamedRoom,
    chat: { name: "Shared Game", mode: "game" },
    selfId,
    connected: new Set(),
    messages: [
      {
        id: "message_fixture",
        role: "assistant",
        characterId: "gm_fixture",
        content,
        extra: bound ? { multiplayerGameAudience: audience } : {},
        createdAt: "2026-09-29T12:00:00.000Z",
      },
    ],
  });
assert.ok(
  historicalSnapshot("guest_fixture", true).messages[0]!.text.includes("Private letter"),
  "the original recipient retains their old whisper after switching persona",
);
assert.ok(
  !historicalSnapshot("later_fixture", true).messages[0]!.text.includes("Private letter"),
  "reusing an old persona name never grants old whispers",
);
assert.ok(
  !historicalSnapshot("guest_fixture", false).messages[0]!.text.includes("Private letter"),
  "missing historical audience remains private in reconnect snapshots",
);
const formerAiSnapshot = projectRoomSnapshot({
  room: { ...renamedRoom, characters: [] },
  chat: { name: "Shared Roleplay", mode: "roleplay" },
  selfId: "guest_fixture",
  connected: new Set(),
  messages: [
    {
      id: "private_history",
      role: "user",
      characterId: "character_fixture",
      content: "Ordinary chat history must never follow a character into a room.",
      extra: { multiplayerActor: { id: "character_fixture", name: "Original Guide", role: "character" } },
      createdAt: "2026-09-29T11:59:59.000Z",
    },
    {
      id: "old_character",
      role: "assistant",
      characterId: "character_fixture",
      content: "A prior reply.",
      extra: { multiplayerActor: { id: "character_fixture", name: "Original Guide", role: "character" } },
      createdAt: "2026-09-29T12:00:00.000Z",
    },
    {
      id: "old_gm_fixture",
      role: "assistant",
      characterId: "gm_fixture",
      content: "The scene opens.",
      extra: {
        multiplayerActor: { id: "gm_fixture", name: "Original Narrator", role: "gm" },
        cyoaChoices: [
          { label: "SECRET label", text: "Ask for the map." },
          { text: " /trigger" },
          { text: "x".repeat(301) },
        ],
      },
      createdAt: "2026-09-29T12:00:01.000Z",
    },
  ],
});
assert.equal(formerAiSnapshot.messages.length, 2, "an AI identity cannot authorize a private user message");
assert.deepEqual(formerAiSnapshot.suggestions, ["Ask for the map."]);
assert.equal(formerAiSnapshot.messages[0]?.actorName, "Original Guide");
assert.equal(formerAiSnapshot.messages[0]?.actorId, "character_fixture");
assert.equal(formerAiSnapshot.messages[0]?.kind, "assistant");
assert.equal(formerAiSnapshot.messages[1]?.actorName, "Original Narrator");
assert.equal(formerAiSnapshot.messages[1]?.kind, "narrator", "a removed GM keeps their original speaking role");
const character = {
  characterId: "guest_fixture",
  name: "Rowan",
  stats: [{ name: "HP", value: 7, max: 10 }],
  thoughts: "PRIVATE THOUGHT",
  customFields: { secret: "PRIVATE CUSTOM" },
};
const base = {
  room,
  metadata: {
    gameActiveState: "dialogue",
    gameCharacterCards: [{ name: "Rowan", rpgStats: { hp: { value: 7, max: 10 } }, notes: "SECRET SHEET" }],
    gameWidgetState: [{ label: "SECRET WIDGET" }],
    gamePlotTwists: ["SECRET PLOT"],
  },
  state: {
    location: "Harbor",
    weather: "fog",
    time: "noon",
    presentCharacters: [
      character,
      { characterId: "private_card", name: "Secret stranger", stats: [{ name: "Secret stat", value: 99, max: 100 }] },
    ],
  },
  messages: [
    {
      role: "assistant",
      content,
      extra: { diceRollResults: [{ notation: "SECRET ROLL", total: 20 }], prompt: "SECRET PROMPT" },
    },
  ],
};
const projected = projectMultiplayerGame(base);
assert.deepEqual(projected.choices, ["Visit docks", "Ask Guide"]);
assert.deepEqual(projected.rolls, [], "untargeted dice from mixed private/public narration remain private");
assert.deepEqual(projected.trackers, [
  { ownerId: "guest_fixture", name: "Rowan", values: [{ label: "HP", value: "7 / 10" }] },
]);
assert.equal(projected.location, "Harbor");
assert.ok(!JSON.stringify(projected).includes("SECRET"));
assert.ok(!JSON.stringify(projected).includes("PRIVATE"));
const hidden = projectMultiplayerGame({
  ...base,
  state: {
    ...base.state,
    hiddenTrackerFields: {
      [worldTrackerLockKey("location")]: true,
      [characterStatTrackerLockKey(character, 0, { name: "HP" }, "value")]: true,
    },
  },
});
assert.equal(hidden.location, null);
assert.deepEqual(hidden.trackers, [], "a hidden authoritative stat never reappears from the initial card fallback");
const longStat = { name: "Private ".repeat(12), value: 99, max: 100 };
const unnamedStat = { name: " ", value: 777, max: 999 };
const namedOnlyCharacter = { name: "Rowan", stats: [longStat, unnamedStat] };
const namedOnlyIdentity = { characterId: "", name: namedOnlyCharacter.name };
const identityHidden = projectMultiplayerGame({
  ...base,
  state: {
    ...base.state,
    presentCharacters: [namedOnlyCharacter],
    personaStats: [longStat, unnamedStat],
    hiddenTrackerFields: {
      [characterStatTrackerLockKey(namedOnlyIdentity, 0, longStat, "value", 0)]: true,
      [characterStatTrackerLockKey(namedOnlyIdentity, 0, unnamedStat, "max", 1)]: true,
      [personaStatTrackerLockKey(longStat, "name", 0)]: true,
      [personaStatTrackerLockKey(unnamedStat, "value", 1)]: true,
    },
  },
});
assert.deepEqual(
  identityHidden.trackers,
  [],
  "hidden keys use the stored row identity, full stat name and actual fallback index for persona and character stats",
);
const publicRoll = projectMultiplayerGame({
  ...base,
  messages: [
    { role: "assistant", content: "A public roll.", extra: { diceRollResults: [{ notation: "1d6", total: 4 }] } },
    { role: "assistant", content: "[choices: HIDDEN MESSAGE CHOICE]", extra: { hiddenFromUser: true } },
  ],
});
assert.deepEqual(publicRoll.rolls, [{ label: "1d6", total: 4 }]);
assert.deepEqual(publicRoll.choices, []);
assert.equal(multiplayerGameStateSchema.safeParse({ ...projected, rawMetadata: {} }).success, false);
assert.equal(
  multiplayerGameStateSchema.safeParse({ ...projected, rolls: [{ label: "roll", total: Infinity }] }).success,
  false,
);
// Each viewer's own checks and bag, and nobody else's.
{
  const check = (who: string, skill: string, total: number, result: string) =>
    `[skill_check: skill="${skill}" dc="12" rolls="${total}" used="${total}" modifier="0" total="${total}" result="${result}" mode="normal" resolution="sum" dice="1d20"${who ? ` who="${who}"` : ""}]`;
  const own = {
    ...base,
    metadata: {
      ...base.metadata,
      gameInventory: [
        { name: "Rope", quantity: 2 },
        { name: "Lute", quantity: 1, holder: "Rowan" },
        { name: "Chain shirt", quantity: 1, holder: "rowan", equipped: true },
        { name: "Map of the coast", quantity: 1, holder: "Guide" },
      ],
    },
    messages: [
      {
        role: "assistant",
        content: `[Narrator][main]They try. ${check("Rowan", "Stealth", 14, "success")} ${check("", "Perception", 8, "failure")} ${check("Guide", "History", 15, "success")}`,
        extra: {},
      },
    ],
  };
  const guest = projectMultiplayerGame({ ...own, viewerId: "guest_fixture" });
  assert.deepEqual(guest.ownRolls, [{ skill: "Stealth", total: 14, dc: 12, success: true }]);
  assert.deepEqual(guest.bag, [
    { name: "Lute", quantity: 1, equipped: false },
    { name: "Chain shirt", quantity: 1, equipped: true },
  ]);
  const hosted = projectMultiplayerGame({ ...own, viewerId: "host_fixture" });
  assert.deepEqual(
    hosted.ownRolls,
    [{ skill: "Perception", total: 8, dc: 12, success: false }],
    "a check naming nobody is the host's",
  );
  assert.deepEqual(hosted.bag, [{ name: "Rope", quantity: 2, equipped: false }]);
  const nobody = projectMultiplayerGame(own);
  assert.deepEqual([nobody.ownRolls, nobody.bag], [[], []]);
  assert.ok(!JSON.stringify(guest).includes("Map of the coast"), "another's bag never reaches a guest");
  // A check whispered to its player is theirs, by the audience the reply was saved with.
  const whispered = (extra: unknown) => ({
    ...own,
    messages: [
      {
        role: "assistant",
        content: `[GM][whisper:Rowan]You sense a lie. ${check("Rowan", "Insight", 15, "success")}`,
        extra,
      },
    ],
  });
  const bound = whispered({ multiplayerGameAudience: audience });
  const insight = [{ skill: "Insight", total: 15, dc: 12, success: true }];
  assert.deepEqual(projectMultiplayerGame({ ...bound, viewerId: "guest_fixture" }).ownRolls, insight);
  assert.deepEqual(projectMultiplayerGame({ ...bound, viewerId: "host_fixture" }).ownRolls, []);
  assert.deepEqual(projectMultiplayerGame(bound).rolls, [], "a whispered check stays out of the public rolls");
  assert.deepEqual(
    projectMultiplayerGame({ ...whispered({}), viewerId: "guest_fixture" }).ownRolls,
    [],
    "a whisper with no saved audience stays private",
  );
}
{
  const quest = {
    questEntryId: "quest-1",
    name: "Find the ferryman",
    completed: false,
    objectives: [
      { text: "Reach the pier", completed: true },
      { text: "PRIVATE OBJECTIVE", completed: false },
    ],
  };
  const secret = { ...quest, questEntryId: "second", name: "SECRET QUEST" };
  const party = {
    ...base,
    metadata: {
      ...base.metadata,
      gameMap: {
        type: "node",
        nodes: [
          { label: "Pier", discovered: true, description: "PRIVATE HINT" },
          { label: "SECRET PASSAGE", discovered: false },
        ],
      },
      gameCharacterCards: [
        { name: "Luna", multiplayerParticipantId: "host_fixture", class: "PRIVATE CLASS" },
        {
          name: "Rowan",
          multiplayerParticipantId: "guest_fixture",
          marinara: createMarinaraProgression({ primary: "guard", temperament: "protective", seed: "test" }),
        },
      ],
    },
    state: {
      ...base.state,
      date: "Monday",
      temperature: "SECRET TEMPERATURE",
      playerStats: JSON.stringify({ activeQuests: [quest, secret], inventory: ["PRIVATE INVENTORY"] }),
      hiddenTrackerFields: JSON.stringify({
        [worldTrackerLockKey("temperature")]: true,
        [questTrackerLockKey(secret, 1, "name")]: true,
        [questObjectiveTrackerLockKey(quest, 0, quest.objectives[1], "completed", 1)]: true,
      }),
    },
    messages: [
      {
        role: "assistant",
        content: "[Guide][whisper:Rowan]Open it.\n[choices: Open the box | Wait]",
        extra: { multiplayerGameAudience: audience },
      },
    ],
  };
  const view = projectMultiplayerGame({ ...party, viewerId: "guest_fixture" });
  assert.deepEqual(view.choices, ["Open the box", "Wait"], "an addressed player gets their own choices");
  assert.deepEqual(projectMultiplayerGame({ ...party, viewerId: "host_fixture" }).choices, []);
  assert.equal(view.adventure?.sheet?.level, 1);
  assert.equal(view.adventure?.date, "Monday");
  assert.deepEqual(view.adventure?.places, ["Pier"]);
  assert.deepEqual(view.adventure?.quests, [{ name: quest.name, completed: false, objectives: [quest.objectives[0]] }]);
  assert.doesNotMatch(JSON.stringify(view), /SECRET|PRIVATE|aptitudes|questEntryId/);
  const hidden = projectMultiplayerGame({
    ...party,
    state: { ...party.state, hiddenTrackerFields: { [worldTrackerLockKey("location")]: true } },
    metadata: { ...party.metadata, gameMap: { type: "grid", cells: [{ label: "Pier", discovered: true }] } },
  });
  assert.deepEqual(hidden.adventure?.places, []);
  assert.equal(hidden.adventure?.sheet, undefined);
  assert.equal(
    multiplayerGameStateSchema.safeParse({ ...view, adventure: { ...view.adventure, privateNotes: "unsafe" } }).success,
    false,
  );
}
{
  const gameMap = {
    type: "node",
    partyPosition: "PRIVATE dock id",
    nodes: [
      {
        id: "PRIVATE dock id",
        x: 10,
        y: 80,
        emoji: "⚓",
        label: "Dock",
        discovered: true,
        description: "PRIVATE note",
      },
      { id: "private", x: 20, y: 20, label: "SECRET library", discovered: false },
      {
        id: "PRIVATE tower id",
        x: 80,
        y: 10,
        emoji: "https://SECRET",
        label: "Tower",
        discovered: true,
        spatialLocationId: "SECRET location",
      },
    ],
    edges: [
      { from: "PRIVATE dock id", to: "PRIVATE tower id", label: "PRIVATE path" },
      { from: "PRIVATE dock id", to: "private" },
    ],
  };
  const turn = {
    ...base,
    metadata: { gameMap, multiplayerGameTurn: { qte: { actions: ["SECRET action"], timer: 9 } } },
    messages: [
      {
        role: "assistant",
        content: "[Narrator][main]Waves rise.\n[GM][whisper:Rowan]React now.\n[qte: Jump | Dodge, timer: 5s]",
        extra: { multiplayerGameAudience: audience },
      },
    ],
  };
  const guest = projectMultiplayerGame({ ...turn, viewerId: "guest_fixture" });
  assert.deepEqual(guest.adventure?.qte, { actions: ["Jump", "Dodge"], timer: 5 });
  assert.deepEqual(guest.adventure?.map, {
    type: "node",
    party: 0,
    edges: [[0, 1]],
    points: [
      { x: 10, y: 80, label: "Dock", emoji: "⚓" },
      { x: 80, y: 10, label: "Tower", emoji: "" },
    ],
  });
  assert.doesNotMatch(JSON.stringify(guest), /SECRET|PRIVATE/);
  assert.equal(projectMultiplayerGame({ ...turn, viewerId: "host_fixture" }).adventure?.qte, undefined);
  const sharedTurn = {
    ...turn,
    messages: [{ role: "assistant", content: "[qte: Jump | Dodge, timer: 5s]", extra: {} }],
  };
  for (const selfId of ["host_fixture", "guest_fixture"]) {
    const snapshot = projectRoomSnapshot({
      room: renamedRoom,
      chat: { name: "Shared Game", mode: "game" },
      selfId,
      forLocalHost: selfId === "host_fixture",
      connected: new Set(),
      messages: [],
      game: projectMultiplayerGame({ ...sharedTurn, viewerId: selfId }),
    });
    assert.deepEqual(snapshot.game?.adventure?.map, guest.adventure?.map);
    assert.deepEqual(snapshot.game?.adventure?.qte, guest.adventure?.qte);
  }
  const hidden = projectMultiplayerGame({
    ...turn,
    state: { hiddenTrackerFields: { [worldTrackerLockKey("location")]: true } },
  });
  assert.equal(hidden.adventure?.map, undefined);
  const grid = projectMultiplayerGame({
    ...turn,
    metadata: {
      gameMap: {
        type: "grid",
        partyPosition: { x: 4, y: 2 },
        cells: [
          { x: 3, y: 2, label: "Beach", discovered: true },
          { x: 4, y: 2, label: "Cave", discovered: true },
          { x: 5, y: 2, label: "SECRET", discovered: false },
        ],
      },
    },
    messages: [{ role: "assistant", content: "[qte: Jump | Dodge, timer: 9999s]", extra: {} }],
  });
  assert.equal(grid.adventure?.map?.party, 1);
  assert.equal(grid.adventure?.map?.points.length, 2);
  const nodes = Array.from({ length: 145 }, (_, x) => ({
    id: String(x),
    x,
    y: 0,
    label: `Dock ${x}`,
    discovered: true,
  }));
  const dockMap = projectMultiplayerGame({
    ...turn,
    metadata: {
      gameMap: {
        type: "node",
        partyPosition: "144",
        nodes,
        edges: [
          { from: "0", to: "144" },
          { from: "143", to: "144" },
        ],
      },
    },
  }).adventure!.map!;
  assert.equal(dockMap.points.length, 144);
  assert.equal(dockMap.points[dockMap.party!]?.label, "Dock 144");
  assert.deepEqual(
    dockMap.edges.map(([a, b]) => [dockMap.points[a]!.label, dockMap.points[b]!.label]),
    [["Dock 0", "Dock 144"]],
  );
  const large = projectMultiplayerGame({
    ...turn,
    metadata: {
      gameMap: {
        type: "grid",
        partyPosition: { x: 12, y: 12 },
        cells: Array.from({ length: 169 }, (_, index) => ({
          x: index % 13,
          y: Math.floor(index / 13),
          label: String(index),
          discovered: index !== 154,
        })),
      },
    },
  }).adventure!.map!;
  assert.equal(large.points.length, 144);
  assert.equal(large.points[large.party!]!.label, "168");
  assert.ok(["155", "167"].every((label) => large.points.some((point) => point.label === label)));
  assert.ok(!large.points.some((point) => point.label === "154"));
  assert.equal(grid.adventure?.qte, undefined, "a malformed timer cannot strand the room");
}
{
  const snapshot = projectRoomSnapshot({
    room: renamedRoom,
    chat: { name: "Shared Game", mode: "game" },
    selfId: "guest_fixture",
    connected: new Set(),
    messages: [
      {
        id: "current_turn",
        role: "assistant",
        characterId: "gm_fixture",
        content: "A new day.",
        extra: {},
        createdAt: "2026-09-29T12:00:00.000Z",
      },
    ],
    scene: {
      guests: false,
      current: {
        id: "scene_photo",
        sender: "host_fixture",
        media: { kind: "image", data: Buffer.alloc(224 * 126 * 3).toString("base64") },
      },
    },
    game: {
      state: "exploration",
      location: null,
      weather: null,
      time: null,
      choices: [],
      rolls: [],
      ownRolls: [],
      trackers: [],
      bag: Array.from({ length: 48 }, () => ({
        name: "Wand",
        quantity: 1,
        equipped: false,
        control: {
          version: "x".repeat(43),
          gear: true,
          bound: false,
          on: false,
          actions: ["use", "wear"],
          useOptions: Array.from({ length: 128 }, () => ({ label: "x".repeat(140) })),
        },
      })),
    },
  });
  assert.equal(snapshot.messages[0]?.text, "A new day.");
  assert.equal(snapshot.scene?.current, null);
  assert.equal(snapshot.game?.bag.length, 48);
  for (const item of snapshot.game!.bag) {
    assert.equal(item.control!.actions.includes("use"), !!item.control!.useOptions);
    assert.ok(item.control!.actions.includes("wear"));
  }
}
{
  // Charge each guest only for the shape their Engine understands. This map would displace
  // several full moves, and with a large tracker roster it would prevent the update entirely.
  const input: Parameters<typeof projectRoomSnapshot>[0] = {
    room: renamedRoom,
    chat: { name: "Shared Game", mode: "game" },
    selfId: "guest_fixture",
    connected: new Set(),
    messages: Array.from({ length: 29 }, (_, index) => ({
      id: "message_" + index,
      role: "assistant",
      characterId: "gm_fixture",
      content: "x".repeat(8000),
      extra: {},
      createdAt: "2026-09-29T12:00:00.000Z",
    })),
    game: {
      state: "exploration",
      location: null,
      weather: null,
      time: null,
      choices: [],
      rolls: [],
      ownRolls: [],
      trackers: [],
      bag: [],
      adventure: {
        date: null,
        temperature: null,
        places: [],
        quests: [],
        map: {
          type: "grid",
          party: 0,
          edges: [],
          points: Array.from({ length: 144 }, (_, x) => ({ x, y: 0, label: "海".repeat(120), emoji: "" })),
        },
      },
    },
  };
  const old = projectRoomSnapshot({ ...input, legacy: true });
  assert.equal(old.game?.adventure, undefined);
  assert.deepEqual(
    old.messages.map((one) => one.id),
    input.messages.map((one) => one.id),
  );
  const modern = projectRoomSnapshot(input);
  assert.ok(modern.game?.adventure?.map);
  assert.ok(modern.messages.length < old.messages.length);
  assert.deepEqual(modern.messages, old.messages.slice(-modern.messages.length));
  input.game!.trackers = Array.from({ length: 76 }, (_, i) => ({
    ownerId: "tracker_" + i,
    name: "Hero",
    values: Array.from({ length: 16 }, () => ({ label: "a".repeat(80), value: "b".repeat(80) })),
  }));
  assert.throws(() => projectRoomSnapshot(input), MultiplayerSnapshotTooLargeError);
  const fitting = projectRoomSnapshot({ ...input, legacy: true });
  assert.equal(fitting.messages.at(-1)?.id, input.messages.at(-1)?.id);
  assert.deepEqual(fitting.game?.trackers, input.game!.trackers);
}
process.stdout.write("Multiplayer Game projection regression passed.\n");
