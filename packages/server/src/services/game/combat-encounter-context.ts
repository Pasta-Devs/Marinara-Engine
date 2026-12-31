// What a combat encounter's prompts say about the party: the characters, the player, the tracked game state and the
// spellbook.
import {
  gameDmSettingsFromMetadata,
  normalizeCharacterLookupName,
  normalizeRpgStatPools,
  omitCharacterTrackerFields,
  parseTrackerHiddenFields,
  personaStatMin,
  type CharacterTrackerField,
  type PersonaStatBar,
  type RPGStatsConfig,
} from "@marinara-engine/shared";
import type { createCharactersStorage } from "../storage/characters.storage.js";
import type { createGameStateStorage } from "../storage/game-state.storage.js";
import type { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { cardPromptText } from "../prompt/card-text.js";
import { compactPresentCharactersForHiddenFields } from "../agents/agent-tracker-context.js";
import { mapSheetAttributesToRPG } from "./skill-check.service.js";

function configuredHpMax(rpgStats: RPGStatsConfig | undefined): number | null {
  if (!rpgStats?.enabled) return null;
  const hpPool = normalizeRpgStatPools(rpgStats).find((pool) =>
    /^(?:hp|health|health points?|hit points?)$/i.test(pool.name.trim()),
  );
  const max = Number(hpPool?.max ?? rpgStats.hp?.max);
  return Number.isFinite(max) && max > 0 ? max : null;
}

export async function buildCharacterContext(
  chars: ReturnType<typeof createCharactersStorage>,
  characterIds: string[],
  chatId?: string,
) {
  let ctx = "";
  for (const cid of characterIds) {
    const row = await chars.getById(cid, chatId);
    if (!row) continue;
    const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
    ctx += `<character="${data.name}">\n`;
    if (data.description) ctx += `${data.description}\n`;
    if (data.personality) ctx += `${data.personality}\n`;
    // RPG stats from the character card (Marinara extension). Surface the
    // configured max HP so the combat-init AI honors the user-defined value
    // instead of inventing one for allies. Only `max` is exposed because
    // combat should always start at full HP regardless of the card's stale
    // `value` field — narrative damage applies after combat begins.
    const rpg = data.extensions?.rpgStats as RPGStatsConfig | undefined;
    const allyMaxHp = configuredHpMax(rpg);
    if (rpg?.enabled && allyMaxHp) {
      ctx += `Max HP: ${allyMaxHp}\n`;
      if (Array.isArray(rpg.attributes) && rpg.attributes.length > 0) {
        ctx += `Attributes: ${rpg.attributes.map((a: { name: string; value: number }) => `${a.name} ${a.value}`).join(", ")}\n`;
      }
    }
    ctx += `</character>\n\n`;
  }
  return ctx;
}

/** A ruleset game with no persona plays its first character card as the player, as its sheets, bags
 *  and fights do: a fight is set up and told around that character, never a "User" with no sheet. */
export function withStandIn(
  identity: { personaName: string; personaCtx: string; found: boolean },
  chatMeta: Record<string, unknown> | null,
): { personaName: string; personaCtx: string } {
  const cards = Array.isArray(chatMeta?.gameCharacterCards)
    ? (chatMeta.gameCharacterCards as Array<{ name?: unknown; multiplayerParticipantId?: unknown }>)
    : [];
  const nameOf = (card: { name?: unknown } | undefined) =>
    typeof card?.name === "string" && card.name.trim() ? card.name.trim() : undefined;
  const firstCard = nameOf(cards[0]);
  // A human Dungeon Master is no combatant: the party's first member leads the fight in their place. In a room the
  // host is the DM, so a card still bound to the host is passed over.
  const dmRun = gameDmSettingsFromMetadata(chatMeta).mode === "player";
  const participants = (chatMeta?.multiplayer as { participants?: unknown } | undefined)?.participants;
  const hostId = Array.isArray(participants)
    ? (participants as Array<{ id?: unknown; isHost?: unknown }>).find((p) => p?.isHost === true)?.id
    : undefined;
  const leader = dmRun
    ? nameOf(cards.find((card) => nameOf(card) && (!hostId || card.multiplayerParticipantId !== hostId)))
    : firstCard;
  if (dmRun && leader)
    return {
      personaName: leader,
      personaCtx: `Name: ${leader}\nA human Dungeon Master runs this game and is not in the fight: the party, which ${leader} leads, are the protagonists.`,
    };
  const standIn = !identity.found && chatMeta?.gameRuleset != null ? leader : undefined;
  if (!standIn) return { personaName: identity.personaName, personaCtx: identity.personaCtx };
  return {
    personaName: standIn,
    personaCtx: `Name: ${standIn}\nThe player has no persona of their own: they control the whole party, and ${standIn} leads it.`,
  };
}

/** The host's own room character as the player, with the room's other players' characters named as
 *  fighting beside them. */
export function roomPersonaContext(
  host: { name: string; description: string },
  others: readonly string[],
): { personaName: string; personaCtx: string } {
  let personaCtx = `Name: ${host.name}\n`;
  const description = cardPromptText(host.description);
  if (description) personaCtx += `${description}\n`;
  if (others.length > 0)
    personaCtx += `This is a shared game. Other players play ${others.join(", ")}, each their own character, and every one of them is in the party and fights.\n`;
  return { personaName: host.name, personaCtx };
}

/** Every room player's character in the fight's party: one the model left out goes in with a plain
 *  attack, as a ruleset fight reads its numbers off the character's sheet anyway. */
export function withRoomCharacters(party: unknown, others: readonly string[]): Array<Record<string, unknown>> {
  const members = Array.isArray(party) ? (party as Array<Record<string, unknown>>) : [];
  const present = new Set(
    members.map((member) => (typeof member.name === "string" ? normalizeCharacterLookupName(member.name) : "")),
  );
  const missing = others.filter((name) => !present.has(normalizeCharacterLookupName(name)));
  if (missing.length === 0) return members;
  const template = members[0] ?? {};
  const hp = typeof template.maxHp === "number" && template.maxHp > 0 ? template.maxHp : 10;
  return [
    ...members,
    ...missing.map((name) => ({
      name,
      hp,
      maxHp: hp,
      attacks: [{ name: "Attack", type: "single-target", description: "A basic attack", power: 1, cooldown: 0 }],
      items: [],
      statuses: [],
    })),
  ];
}

export function readChatMeta(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== "string") return (raw as Record<string, unknown> | null) ?? null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Build context from the chat's selected Persona or character identity.
 * Chats without an explicit identity remain Persona-less in combat prompts.
 */
export async function buildPersonaContext(
  chars: ReturnType<typeof createCharactersStorage>,
  chatPersonaId: string | null,
  chatMode?: string | null,
  personaCharacterId?: string | null,
  chatId?: string,
) {
  const persona = await resolveChatUserIdentity(chars, {
    id: chatId,
    personaId: chatPersonaId,
    personaCharacterId,
    mode: chatMode,
  });
  if (!persona) return { personaName: "User", personaCtx: "No persona information available.", found: false };
  let ctx = `Name: ${persona.name}\n`;
  const description = cardPromptText(persona.description);
  const personality = cardPromptText(persona.personality);
  const backstory = cardPromptText(persona.backstory);
  const appearance = cardPromptText(persona.appearance);
  if (description) ctx += `${description}\n`;
  if (personality) ctx += `${personality}\n`;
  if (backstory) ctx += `${backstory}\n`;
  if (appearance) ctx += `${appearance}\n`;
  // Surface configured persona stats (status bars + RPG attributes) so the
  // combat-init AI uses the user-defined HP instead of inventing values.
  // `personaStats` is stored as a JSON string of { enabled, bars, rpgStats? }.
  let personaStats: Record<string, unknown> | null = null;
  const personaStatsValue = (persona as typeof persona & { personaStats?: unknown }).personaStats;
  if (personaStatsValue) {
    if (typeof personaStatsValue === "string") {
      try {
        personaStats = JSON.parse(personaStatsValue);
      } catch {
        personaStats = null;
      }
    } else {
      personaStats = personaStatsValue as Record<string, unknown>;
    }
  }
  // Only configured maxes are exposed — combat always starts at full HP.
  // The bar/stat `value` field is the running gameplay value and is not
  // authoritative for combat entry.
  if (personaStats?.enabled && Array.isArray(personaStats.bars) && personaStats.bars.length > 0) {
    const renderedBars: string[] = [];
    for (const bar of personaStats.bars as PersonaStatBar[]) {
      const max = Number(bar.max);
      const min = personaStatMin(bar, max);
      if (Number.isFinite(max) && max > min) {
        renderedBars.push(`- ${bar.name} ${min !== 0 ? `min: ${min}, ` : ""}max: ${max}\n`);
      }
    }
    if (renderedBars.length > 0) {
      ctx += `Persona Stat Bars (configured max for each):\n${renderedBars.join("")}`;
    }
  }
  const personaRpg = personaStats?.rpgStats as RPGStatsConfig | undefined;
  const personaMaxHp = configuredHpMax(personaRpg);
  if (personaRpg?.enabled && personaMaxHp) {
    ctx += `Persona RPG Stats:\n`;
    ctx += `- Max HP: ${personaMaxHp}\n`;
    if (Array.isArray(personaRpg.attributes) && personaRpg.attributes.length > 0) {
      ctx += `- Attributes: ${personaRpg.attributes.map((a) => `${a.name} ${a.value}`).join(", ")}\n`;
    }
  }
  return { personaName: persona.name, personaCtx: ctx, found: true };
}

export async function buildGameStateContext(
  gsStorage: Pick<ReturnType<typeof createGameStateStorage>, "getLatest">,
  chatId: string,
  personaName: string,
  chatMeta?: Record<string, unknown> | null,
  /** Fields switched off in the Character Tracker's settings (#10266). */
  characterFieldsOff: readonly CharacterTrackerField[] = [],
) {
  const gs = await gsStorage.getLatest(chatId);
  if (!gs) return "";
  let ctx = "";
  if (gs.location) ctx += `Location: ${gs.location}\n`;
  if (gs.weather) ctx += `Weather: ${gs.weather}\n`;
  if (gs.time) ctx += `Time: ${gs.time}\n`;
  if (gs.date) ctx += `Date: ${gs.date}\n`;

  const playerStats = gs.playerStats
    ? typeof gs.playerStats === "string"
      ? JSON.parse(gs.playerStats)
      : gs.playerStats
    : null;
  if (playerStats) {
    ctx += `\n${personaName}'s Stats:\n`;
    if (playerStats.stats?.length) {
      for (const s of playerStats.stats) ctx += `  ${s.name}: ${s.value}/${s.max}\n`;
    }
    if (playerStats.inventory?.length) {
      ctx += `${personaName}'s Inventory:\n`;
      for (const item of playerStats.inventory) {
        ctx += `  - ${item.name}${item.quantity > 1 ? ` x${item.quantity}` : ""}\n`;
      }
    }
    if (playerStats.attributes) {
      const a = playerStats.attributes;
      ctx += `Attributes: STR ${a.str}, DEX ${a.dex}, CON ${a.con}, INT ${a.int}, WIS ${a.wis}, CHA ${a.cha}\n`;
    }
  }

  // Fallback: if playerStats.attributes is missing (it is never seeded today),
  // surface the player's Game Mode character-sheet attributes so the encounter
  // init prompt can scale combat stats to match the build.
  if (!playerStats?.attributes && chatMeta) {
    const cards = Array.isArray(chatMeta.gameCharacterCards)
      ? (chatMeta.gameCharacterCards as Array<Record<string, unknown>>)
      : [];
    const playerCard = cards[0];
    const rpgStats = playerCard?.rpgStats as { attributes?: Array<{ name: string; value: number }> } | undefined;
    const mapped = mapSheetAttributesToRPG(rpgStats?.attributes);
    const ordered: Array<keyof typeof mapped> = ["str", "dex", "con", "int", "wis", "cha"];
    const present = ordered.filter((k) => mapped[k] != null);
    if (present.length > 0) {
      const labels: Record<string, string> = {
        str: "STR",
        dex: "DEX",
        con: "CON",
        int: "INT",
        wis: "WIS",
        cha: "CHA",
      };
      const line = present.map((k) => `${labels[k]} ${mapped[k]}`).join(", ");
      ctx += `${personaName}'s Character Sheet Attributes: ${line}\n`;
    }
  }

  const presentChars = gs.presentCharacters
    ? typeof gs.presentCharacters === "string"
      ? JSON.parse(gs.presentCharacters)
      : gs.presentCharacters
    : [];
  if (presentChars.length) {
    ctx += `\nPresent Characters:\n`;
    // A hidden or switched-off mood keeps its stored text, so it is dropped here rather than sent to the model.
    const visibleChars = omitCharacterTrackerFields(
      compactPresentCharactersForHiddenFields(presentChars, parseTrackerHiddenFields(gs.hiddenTrackerFields)),
      characterFieldsOff,
    ) as Array<{ name: string; mood?: string; action?: string }>;
    for (const pc of visibleChars) {
      ctx += `  - ${pc.name} (${pc.mood ?? ""}): ${pc.action}\n`;
    }
  }
  return ctx;
}

export async function loadSpellbookContext(
  lbStorage: ReturnType<typeof createLorebooksStorage>,
  spellbookId: string | null | undefined,
): Promise<string> {
  if (!spellbookId) return "";
  const entries = await lbStorage.listEntriesByLorebooks([spellbookId]);
  if (!entries.length) return "";
  let ctx = "";
  for (const entry of entries) {
    if (!entry.enabled) continue;
    const e = entry as Record<string, unknown>;
    ctx += `<spell name="${e.name}">\n${e.content}\n</spell>\n`;
  }
  return ctx;
}
