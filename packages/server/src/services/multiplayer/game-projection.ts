import {
  characterStatTrackerLockKey,
  personaStatTrackerLockKey,
  worldTrackerLockKey,
  questTrackerLockKey,
  questObjectivesTrackerLockPrefix,
  questObjectiveTrackerLockKey,
  readMarinaraCardProgression,
  marinaraClass,
  marinaraUsableSkills,
  MARINARA_STATS,
  parseTrackerHiddenFields,
  parseGmTags,
  multiplayerGameStateSchema,
  multiplayerQteSchema,
  normalizeCharacterLookupName,
  normalizeInlineVnDialogueLines,
  repairGameSpeakerLine,
  normalizeGameInventoryStacks,
  gameInventoryBagKey,
  gameInventoryStackLabel,
  type MultiplayerGameState,
  type GameInventoryStack,
  type MultiplayerStoredRoom,
} from "@marinara-engine/shared";

function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return record(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function array(value: unknown): unknown[] {
  if (typeof value === "string") {
    try {
      return array(JSON.parse(value));
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}
const shortText = (value: unknown, length: number): string => (typeof value === "string" ? value.slice(0, length) : "");
const numeric = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1_000_000;

/** null requests public narration only. Unknown/ambiguous whisper recipients fail closed. */
export function gameNarrationForParticipant(
  content: string,
  room: MultiplayerStoredRoom,
  selfId: string | null,
  audienceSnapshot?: unknown,
): string {
  // Match the Game reader's inline dialogue, merged slots, and link-shaped speakers.
  // Keep plain turns byte-for-byte unchanged for the public dice check below.
  const privateMarker = /(?:\[(?:[^[\]:\n]*\|)?\s*|\]\([\s/]*)(?:thought|whisper)\b/iu;
  if (!privateMarker.test(content)) return content;
  // A name can be reassigned after a persona change. Only the audience bound when this message
  // was committed can authorize a whisper; old/unbound messages expose public narration only.
  const audience = record(audienceSnapshot);
  const entries = Array.isArray(audience.participants) ? audience.participants.map(record) : [];
  const participants =
    audience.roomId === room.roomId &&
    entries.length > 0 &&
    entries.every(
      (entry) =>
        typeof entry.id === "string" &&
        /^[A-Za-z0-9_-]{8,64}$/u.test(entry.id) &&
        typeof entry.name === "string" &&
        entry.name.length > 0 &&
        entry.name.length <= 80,
    )
      ? entries
      : [];
  let privateBlock = false;
  return normalizeInlineVnDialogueLines(content)
    .split(/\r?\n/u)
    .filter((line) => {
      const repaired = repairGameSpeakerLine(line.trim());
      // A speaker can be named Whisper or Thought. Only remove the name when
      // the line has a separate, recognizable channel slot.
      const channels = repaired.replace(/^\[[^[\]:|]+\]\s*(?=\[(?:main|side|extra|action|thought|whisper)\b)/iu, "");
      const marker = privateMarker.exec(channels);
      if (marker) {
        // A malformed or second private slot on the same line has no reliable audience.
        const ambiguous = privateMarker.test(channels.slice(marker.index + marker[0].length));
        const target = /^\s*\[[^[\]]+\]\s*\[whisper:([^[\]]+)\]/iu.exec(repaired)?.[1];
        const name = !ambiguous && target ? normalizeCharacterLookupName(target) : "";
        const recipients = name
          ? participants.filter((p) => normalizeCharacterLookupName(p.name as string) === name)
          : [];
        privateBlock = recipients.length !== 1 || recipients[0]!.id !== selfId;
      } else if (
        /^\s*\[[^[\]]+\]\s*\[(?:main|side|extra|action)\]/iu.test(repaired) ||
        /^\s*\[(?:narrator|narration|scene|party-turn|party-chat)\]/iu.test(line) ||
        /^\s*Narration\s*:\s*\S/iu.test(line)
      )
        privateBlock = false;
      return !privateBlock;
    })
    .join("\n");
}

type Adventure = NonNullable<MultiplayerGameState["adventure"]>;

/** Leave out both endpoints and paths through undiscovered territory. The room only needs
 * the current tactical map, never spatial bindings, map generation prompts or descriptions. */
function discoveredMap(raw: unknown): Pick<Adventure, "places" | "map"> {
  const map = record(raw);
  if (map.type !== "node" && map.type !== "grid") return { places: [] };
  const visible: NonNullable<Adventure["map"]> = { type: map.type, points: [], edges: [], party: null };
  const places = new Set<string>();
  const indices = new Map<string, number>();
  const position = record(map.partyPosition);
  let points = array(map.type === "node" ? map.nodes : map.cells);
  if (map.type === "node" && points.length > 144 && typeof map.partyPosition === "string") {
    const party = points.find((entry) => record(entry).id === map.partyPosition && record(entry).discovered === true);
    if (party) points = [party, ...points.filter((point) => point !== party)];
  } else if (map.type === "grid" && points.length > 144 && numeric(position.x) && numeric(position.y)) {
    const { x, y } = position;
    const nearby = (entry: unknown) => {
      const point = record(entry);
      return numeric(point.x) && numeric(point.y) && Math.abs(point.x - x) <= 1 && Math.abs(point.y - y) <= 1;
    };
    points = [...points.filter(nearby), ...points.filter((point) => !nearby(point))];
  }
  for (const entry of points) {
    const point = record(entry);
    const label = shortText(point.label, 120).trim();
    if (!label || point.discovered !== true) continue;
    if (places.size < 32) places.add(label);
    const { x, y } = point;
    if (!numeric(x) || !numeric(y) || x < 0 || y < 0 || x > 255 || y > 255) continue;
    const index = visible.points.length;
    if (map.type === "node") {
      if (typeof point.id !== "string" || !point.id || indices.has(point.id)) continue;
      indices.set(point.id, index);
      if (map.partyPosition === point.id) visible.party = index;
    } else {
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
      if (position.x === x && position.y === y) visible.party = index;
    }
    const glyph = shortText(point.emoji, 16);
    visible.points.push({
      x,
      y,
      label,
      emoji: /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200D\uFE0F]*$/u.test(glyph)
        ? glyph
        : "",
    });
    if (visible.points.length === 144) break;
  }
  if (map.type === "node") {
    for (const entry of array(map.edges)) {
      const edge = record(entry);
      if (typeof edge.from !== "string" || typeof edge.to !== "string") continue;
      const from = indices.get(edge.from);
      const to = indices.get(edge.to);
      if (from !== undefined && to !== undefined && from !== to) visible.edges.push([from, to]);
      if (visible.edges.length === 288) break;
    }
  }
  return { places: [...places], ...(visible.points.length > 0 && { map: visible }) };
}

function visibleQuests(playerStats: unknown, hidden: Record<string, boolean>): Adventure["quests"] {
  const visible: Adventure["quests"] = [];
  for (const [index, raw] of array(record(playerStats).activeQuests).entries()) {
    const quest = record(raw);
    if (typeof quest.name !== "string" || !quest.name.trim() || /\p{Surrogate}/u.test(quest.name)) continue;
    const questEntryId = typeof quest.questEntryId === "string" ? quest.questEntryId : "";
    if (/\p{Surrogate}/u.test(questEntryId)) continue;
    const key = { name: quest.name, questEntryId };
    if (hidden[questTrackerLockKey(key, index, "name")] || hidden[questTrackerLockKey(key, index, "completed")])
      continue;
    const objectives: Adventure["quests"][number]["objectives"] = [];
    for (const [i, entry] of array(quest.objectives).entries()) {
      const { text, completed } = record(entry);
      if (typeof text !== "string" || !text.trim() || /\p{Surrogate}/u.test(text)) continue;
      const hiddenObjective = (field: "text" | "completed") =>
        hidden[questObjectiveTrackerLockKey(key, index, { text }, field, i)] ||
        hidden[`${questObjectivesTrackerLockPrefix(key, index)}.${i}.${field}`];
      if (hiddenObjective("text") || hiddenObjective("completed")) continue;
      objectives.push({ text: text.trim().slice(0, 200), completed: completed === true });
      if (objectives.length === 8) break;
    }
    visible.push({ name: quest.name.trim().slice(0, 120), completed: quest.completed === true, objectives });
    if (visible.length === 12) break;
  }
  return visible;
}

/** Only known public fields are copied; model-authored records are never serialized wholesale. */
export function projectMultiplayerGame(input: {
  room: MultiplayerStoredRoom;
  metadata: unknown;
  state?: unknown;
  messages: readonly { role: string; content: string; extra: unknown }[];
  /** Who the snapshot is for: their own rolls and bag are shown to them alone. */
  viewerId?: string | null;
  itemControl?: (stack: GameInventoryStack) => MultiplayerGameState["bag"][number]["control"];
}): MultiplayerGameState {
  const meta = record(input.metadata);
  const state = record(input.state);
  const hidden = parseTrackerHiddenFields(state.hiddenTrackerFields);
  const latest = [...input.messages]
    .reverse()
    .find(
      (message) =>
        message.role === "assistant" &&
        record(message.extra).hiddenFromUser !== true &&
        record(message.extra).commandOnly !== true,
    );
  const content = (latest?.content ?? "")
    .slice(0, 64_000)
    .replace(/<(think|thinking|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/giu, "");
  const publicContent = gameNarrationForParticipant(content, input.room, null);
  const tags = parseGmTags(publicContent);
  const rolls: MultiplayerGameState["rolls"] = tags.skillChecks
    .flatMap((check) =>
      check.resolvedResult && numeric(check.resolvedResult.total)
        ? [
            {
              label: shortText(check.who ? `${check.who}: ${check.skill}` : check.skill, 100) || "1d20",
              total: check.resolvedResult.total,
            },
          ]
        : [],
    )
    .slice(0, 12);
  // Untargeted extra dice have no audience attribution. Do not export them from a mixed private/public turn.
  if (latest && publicContent === content && !/<(?:think|thinking|analysis|reasoning)\b/iu.test(latest.content)) {
    const extra = record(latest.extra);
    for (const value of array(extra.diceRollResults)) {
      const roll = record(value);
      if (numeric(roll.total) && typeof roll.notation === "string" && rolls.length < 12)
        rolls.push({ label: roll.notation.slice(0, 100) || "Dice", total: roll.total });
    }
  }
  const owners = [
    ...input.room.participants.map((p) => ({ id: p.id, name: p.persona.name, isHost: p.isHost })),
    ...input.room.characters.filter((character) => character.role !== "gm").map((c) => ({ ...c, isHost: false })),
  ];
  const cards = array(meta.gameCharacterCards).map(record);
  const present = array(state.presentCharacters).map(record);
  const trackers: MultiplayerGameState["trackers"] = [];
  let sheet: Adventure["sheet"];
  let choices = tags.choices;
  let quickTime = tags.qte;
  for (const owner of owners) {
    const ownerKey = owner.name.trim().toLocaleLowerCase();
    if (owners.filter((candidate) => candidate.name.trim().toLocaleLowerCase() === ownerKey).length !== 1) continue;
    const matches = cards.filter((card) => shortText(card.name, 80).trim().toLocaleLowerCase() === ownerKey);
    const card = matches.length === 1 ? matches[0] : undefined;
    const classic = readMarinaraCardProgression(card?.marinara);
    if (card && owner.id === input.viewerId && card.multiplayerParticipantId === owner.id) {
      const className = marinaraClass(classic?.activeClass ?? "")?.label ?? shortText(card.class, 80);
      const skills =
        classic?.classLevels && Array.isArray(classic.carried)
          ? marinaraUsableSkills(classic).map((skill) => skill.label)
          : array(card.abilities);
      const abilities = skills
        .map((skill) => shortText(skill, 100).trim())
        .filter(Boolean)
        .slice(0, 16);
      if (className || abilities.length) {
        sheet = { className, abilities };
        if (classic && Number.isInteger(classic.level) && classic.level >= 1 && classic.level <= 1000)
          sheet.level = classic.level;
      }
    }
    const values: MultiplayerGameState["trackers"][number]["values"] = [];
    const addStat = (value: unknown, hiddenKey: (label: string, field: "name" | "value" | "max") => string) => {
      const stat = record(value);
      const rawName = typeof stat.name === "string" ? stat.name : "";
      const label = rawName.slice(0, 80);
      if (
        /\p{Surrogate}/u.test(rawName) ||
        !label ||
        !numeric(stat.value) ||
        ["name", "value", "max"].some((field) => hidden[hiddenKey(rawName, field as "name" | "value" | "max")])
      )
        return;
      if (values.some((entry) => entry.label === label)) return;
      values.push({ label, value: numeric(stat.max) ? `${stat.value} / ${stat.max}` : String(stat.value) });
    };
    const rowIndex = present.findIndex(
      (row) => row.characterId === owner.id || shortText(row.name, 80).trim().toLocaleLowerCase() === ownerKey,
    );
    if (rowIndex >= 0) {
      const row = present[rowIndex]!;
      if ([row.name, row.characterId].some((value) => typeof value === "string" && /\p{Surrogate}/u.test(value)))
        continue;
      for (const [statIndex, stat] of array(row.stats).entries())
        addStat(stat, (label, field) =>
          characterStatTrackerLockKey(
            {
              characterId: typeof row.characterId === "string" ? row.characterId : "",
              name: typeof row.name === "string" ? row.name : "",
            },
            rowIndex,
            { name: label },
            field,
            statIndex,
          ),
        );
    }
    if (owner.isHost)
      for (const [statIndex, stat] of array(state.personaStats).entries())
        addStat(stat, (label, field) => personaStatTrackerLockKey({ name: label }, field, statIndex));
    // Starting sheet numbers are room-local and public. Never copy descriptions, inventories or arbitrary extra fields.
    if (rowIndex < 0 && !(owner.isHost && array(state.personaStats).length) && Object.keys(hidden).length === 0) {
      if (classic) {
        for (const stat of MARINARA_STATS) {
          if (numeric(classic.stats[stat]))
            values.push({ label: stat === "hp" ? "HP" : stat, value: String(classic.stats[stat]) });
        }
      } else if (card) {
        const rpg = record(card.rpgStats);
        const hp = record(rpg.hp);
        if (numeric(hp.value) && numeric(hp.max)) values.push({ label: "HP", value: `${hp.value} / ${hp.max}` });
        for (const stat of array(rpg.attributes).slice(0, 12)) {
          const attribute = record(stat);
          if (typeof attribute.name === "string" && numeric(attribute.value))
            values.push({ label: attribute.name.slice(0, 80) || "Stat", value: String(attribute.value) });
        }
      }
    }
    if (values.length) trackers.push({ ownerId: owner.id, name: owner.name, values: values.slice(0, 16) });
  }
  // The viewer's own: their checks in the latest reply as they may read it, and their bag. A name
  // two of the room share is nobody's, as with the trackers.
  const viewer = input.room.participants.find((participant) => participant.id === input.viewerId);
  const ownRolls: MultiplayerGameState["ownRolls"] = [];
  const bag: MultiplayerGameState["bag"] = [];
  if (viewer) {
    const bound = cards.filter((card) => card.multiplayerParticipantId === viewer.id);
    const names = new Set(
      [viewer.persona.name, ...(bound.length === 1 ? [shortText(bound[0]!.name, 80)] : [])]
        .map((one) => normalizeCharacterLookupName(one))
        .filter(Boolean),
    );
    const others = owners
      .filter((owner) => owner.id !== viewer.id)
      .map((owner) => normalizeCharacterLookupName(owner.name));
    for (const one of [...names]) if (others.includes(one)) names.delete(one);
    const seen = gameNarrationForParticipant(
      content,
      input.room,
      viewer.id,
      record(latest?.extra).multiplayerGameAudience,
    );
    const personal = seen === publicContent ? tags : parseGmTags(seen);
    quickTime = personal.qte ?? quickTime;
    choices = [...new Set([...(tags.choices ?? []), ...(personal.choices ?? [])])];
    for (const check of personal.skillChecks) {
      const result = check.resolvedResult;
      const mine = check.who ? names.has(normalizeCharacterLookupName(check.who)) : viewer.isHost;
      if (!mine || !result || !numeric(result.total) || !numeric(result.dc) || ownRolls.length >= 8) continue;
      ownRolls.push({
        skill: shortText(result.skill || check.skill, 100) || "Check",
        total: result.total,
        dc: result.dc,
        success: result.success === true,
      });
    }
    const keys = new Set([...names].map((one) => gameInventoryBagKey(one)));
    for (const stack of normalizeGameInventoryStacks(meta.gameInventory)) {
      const own = stack.holder ? keys.has(gameInventoryBagKey(stack.holder)) : viewer.isHost;
      const label = shortText(gameInventoryStackLabel(stack), 120);
      if (!own || !label || stack.quantity < 1 || bag.length >= 48) continue;
      bag.push({
        name: label,
        quantity: Math.min(1_000_000, Math.floor(stack.quantity)),
        equipped: stack.equipped === true,
        ...(input.itemControl && { control: input.itemControl(stack) }),
      });
    }
  }
  const field = (name: "location" | "weather" | "time" | "date" | "temperature") =>
    hidden[worldTrackerLockKey(name)] ? null : shortText(state[name], 200) || null;
  // The host's saved turn includes all private dialogue. Use only this viewer's visible tags.
  const qte = multiplayerQteSchema.safeParse(quickTime);
  const adventure: Adventure = {
    ...(hidden[worldTrackerLockKey("location")] ? { places: [] } : discoveredMap(meta.gameMap)),
    ...(qte.success && { qte: qte.data }),
    quests: visibleQuests(state.playerStats, hidden),
    date: field("date"),
    temperature: field("temperature"),
    ...(sheet ? { sheet } : {}),
  };
  return multiplayerGameStateSchema.parse({
    state: ["exploration", "dialogue", "combat", "travel_rest"].includes(String(meta.gameActiveState))
      ? meta.gameActiveState
      : "exploration",
    location: field("location"),
    weather: field("weather"),
    time: field("time"),
    adventure,
    choices: (choices ?? [])
      .map((choice) => choice.slice(0, 300))
      .filter(Boolean)
      .slice(0, 8),
    rolls,
    trackers,
    ownRolls,
    bag,
  });
}
