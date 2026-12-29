import { artPortraitFor } from "@marinara-engine/shared";
import { ArtIcon } from "./ArtIcon";
import { CombatAiControls } from "./CombatAiControls";
import { RulesetSpendToggle } from "./RulesetSpendToggle";
// Game: Turn-Based Combat UI
//
// Classic JRPG/FF-style battle screen with:
// - Party members (left/bottom) vs. Enemies (right/top)
// - HP/MP bars with animated depletion
// - Turn order timeline
// - Action menu (Attack, Skill, Special, Defend, Item, Flee)
// - Floating damage numbers
// - Status effect icons
// - Victory / defeat overlays
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { marinaraSkillEstimateLabel } from "../../lib/marinara-skill-estimate";
import { cn } from "../../lib/utils";
import { GAME_SECTION_CLASS } from "../../lib/chat-widget-colors";
import { useRenderTimer } from "../../lib/perf-diagnostics";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { audioManager } from "../../lib/game-audio";
import { getOrCreateCachedTTSAudioBlob } from "../../lib/tts-audio-cache";
import {
  getTTSNpcChosenVoice,
  normalizeTTSCharacterName,
  resolveTTSVoiceForSpeaker,
  splitTTSChunks,
} from "../../lib/tts-dialogue";
import { normalizeGameTtsEmotion } from "../../lib/game-tts-emotion";
import { ttsService } from "../../lib/tts-service";
import { useGameAssetManifest } from "../../hooks/use-game-assets";
import { useCombatRound } from "../../hooks/use-game";
import { useTTSConfig } from "../../hooks/use-tts";
import { useGameModeStore } from "../../stores/game-mode.store";
import { AnimatedText } from "./AnimatedText";
import {
  combatInterruptFields,
  worldElementId,
  type CombatOrders,
  type WorldElementSet,
} from "@marinara-engine/shared";
import type {
  Combatant,
  CombatAttackResult,
  CombatRoundResult,
  CombatPlayerAction,
  CombatSummary,
  CombatDialogueCue,
  CombatItemEffect,
  CombatMechanic,
  CombatSkill,
  CombatStatus,
  DirectedRulesetView,
  PartyDialogueLine,
  TTSConfig,
} from "@marinara-engine/shared";
import { RulesetCombatMenu } from "./RulesetCombatMenu";
import { RulesetInHand } from "./RulesetInHand";
import {
  Heart,
  Droplets,
  Sword,
  Shield,
  Sparkles,
  Backpack,
  Wind,
  Skull,
  Zap,
  ChevronRight,
  Trophy,
  SkullIcon,
  ScrollText,
  X,
  Pause,
  Play,
  RotateCcw,
  VolumeX,
} from "lucide-react";
import { CombatSpoils } from "./CombatSpoils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { TokenPicture } from "./TokenPicture";
import { useCombatNarration } from "../../lib/combat-narration";
import { COMBAT_NARRATION_MAX_BEATS, type CombatNarrationBeat } from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import { Spinner } from "../ui/Spinner";
import { NARROW_PHONE_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import { useDismiss } from "../../hooks/use-dismiss";
import { translate } from "../../localization/i18n";

// `combatant.sprite` is populated either from a real avatar URL (player party,
// from the character sheet's `avatarUrl`) or from the encounter LLM, which is
// instructed to emit "emoji or brief visual description" (see
// `packages/server/src/services/game/combat-encounter-prompts.ts`). Treat the field as a
// shape-tagged value so the renderer picks `<img>`, an emoji glyph, or the
// initials fallback instead of stuffing free text into `<img src>`.
type SpriteKind = { kind: "url"; value: string } | { kind: "emoji"; value: string } | { kind: "none" };
type CombatantCardStyle = CSSProperties & {
  "--combat-card-width": string;
  "--combat-avatar-size": string;
  "--combat-dialogue-width": string;
  "--combat-dialogue-max-height": string;
  "--combat-info-width": string;
};

type CombatSkillType = NonNullable<Combatant["skills"]>[number]["type"];
type CombatStatusStat = NonNullable<Combatant["statusEffects"]>[number]["stat"];

function resolveSpriteKind(sprite: string | null | undefined): SpriteKind {
  if (!sprite) return { kind: "none" };
  const trimmed = sprite.trim();
  if (!trimmed) return { kind: "none" };
  if (/^(https?:|\/|data:|blob:)/i.test(trimmed)) return { kind: "url", value: trimmed };
  // Emoji / single glyph: short strings (≤12 chars to allow ZWJ sequences and
  // skin-tone modifiers) that contain at least one Extended_Pictographic codepoint.
  if (trimmed.length <= 12 && /\p{Extended_Pictographic}/u.test(trimmed)) {
    return { kind: "emoji", value: trimmed };
  }
  return { kind: "none" };
}

function stringFromUnknown(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return (
      stringFromUnknown(record.name) ??
      stringFromUnknown(record.label) ??
      stringFromUnknown(record.id) ??
      stringFromUnknown(record.type)
    );
  }
  return undefined;
}

function numberFromUnknown(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function normalizeCombatSkillType(value: unknown): CombatSkillType {
  return value === "heal" || value === "buff" || value === "debuff" ? value : "attack";
}

function combatSkillTargetsAllies(type: CombatSkillType | undefined): boolean {
  return type === "heal" || type === "buff";
}

function combatSkillTargetsEnemies(type: CombatSkillType | undefined): boolean {
  return type === "attack" || type === "debuff";
}

function combatSkillTypeLabelKey(type: CombatSkillType): string {
  if (type === "heal") return "ui.game.gamecombatui.heal";
  if (type === "buff") return "ui.game.gamecombatui.buff";
  if (type === "debuff") return "ui.game.gamecombatui.debuff";
  return "ui.game.gamecombatui.atk";
}

function combatSkillDescriptionKey(type: CombatSkillType): string {
  if (type === "heal") return "ui.game.gamecombatui.restoresHp";
  if (type === "buff") return "ui.game.gamecombatui.strengthensAnAlly";
  if (type === "debuff") return "ui.game.gamecombatui.weakensAnEnemy";
  return "ui.game.gamecombatui.specialAttack";
}

function normalizeCombatStatusStat(value: unknown): CombatStatusStat {
  return value === "attack" || value === "defense" || value === "speed" || value === "hp" ? value : "hp";
}

/** What a skill costs, as shown on its button: a spell slot, stamina or MP. A Classic Marinara skill
 *  that costs nothing (Power Strike pays with time on the timeline) shows no cost rather than "0 MP". */
function skillCostLabel(
  skill: CombatSkill,
  localizeUi: (key: string, options?: Record<string, unknown>) => string,
): string | null {
  if (skill.slotLevel) return localizeUi("game.combat.director.slotCost", { level: skill.slotLevel });
  if (skill.staminaCost) return localizeUi("game.combat.marinara.staminaCost", { amount: skill.staminaCost });
  if (skill.aims !== undefined && !skill.mpCost) return null;
  return localizeUi("game.combat.director.mpCost", { amount: skill.mpCost });
}

function sanitizeCombatSkills(skills: unknown): Combatant["skills"] {
  if (!Array.isArray(skills)) return undefined;
  const sanitized: CombatSkill[] = [];
  for (const [index, raw] of skills.entries()) {
    if (!raw || typeof raw !== "object") continue;
    const skill = raw as Record<string, unknown>;
    const name = stringFromUnknown(skill.name);
    if (!name) continue;
    const next: CombatSkill = {
      id: stringFromUnknown(skill.id) ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${index}`,
      name,
      type: normalizeCombatSkillType(skill.type),
      mpCost: Math.max(0, numberFromUnknown(skill.mpCost, 0)),
      power: Math.max(0.1, numberFromUnknown(skill.power, 1)),
    };
    // Classic Marinara: what a skill costs in stamina, when it's ready and why it can't be used now.
    const staminaCost = numberFromUnknown(skill.staminaCost, 0);
    if (staminaCost > 0) next.staminaCost = staminaCost;
    const readyIn = numberFromUnknown(skill.readyIn, 0);
    if (readyIn > 0) next.readyIn = readyIn;
    if (
      skill.unavailable === "cost" ||
      skill.unavailable === "cooldown" ||
      skill.unavailable === "used" ||
      skill.unavailable === "row" ||
      skill.unavailable === "immune" ||
      skill.unavailable === "companion" ||
      skill.unavailable === "unchanneled"
    )
      next.unavailable = skill.unavailable;
    if (skill.takesAction === true) next.takesAction = true;
    if (typeof skill.aims === "string") next.aims = skill.aims as CombatSkill["aims"];
    const estimate = skill.estimate as CombatSkill["estimate"] | undefined;
    if (
      estimate &&
      (estimate.kind === "damage" || estimate.kind === "heal") &&
      Number.isFinite(estimate.min) &&
      Number.isFinite(estimate.max)
    )
      next.estimate = estimate;
    for (const [field, schema] of Object.entries(combatInterruptFields)) {
      const parsed = schema.safeParse(skill[field]);
      if (parsed.success && parsed.data !== undefined) Object.assign(next, { [field]: parsed.data });
    }
    const description = stringFromUnknown(skill.description);
    if (description) next.description = description;
    if (typeof skill.cooldown === "number" && Number.isFinite(skill.cooldown)) next.cooldown = skill.cooldown;
    const element = stringFromUnknown(skill.element);
    if (element) next.element = element;
    const statusEffect = stringFromUnknown(skill.statusEffect);
    if (statusEffect) next.statusEffect = statusEffect;
    sanitized.push(next);
  }
  return sanitized.length > 0 ? sanitized : undefined;
}

function sanitizeCombatStatusEffects(statusEffects: unknown): Combatant["statusEffects"] {
  if (!Array.isArray(statusEffects)) return undefined;
  const sanitized = statusEffects
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const effect = raw as Record<string, unknown>;
      const name = stringFromUnknown(effect.name);
      if (!name) return null;
      return {
        name,
        modifier: numberFromUnknown(effect.modifier, 0),
        stat: normalizeCombatStatusStat(effect.stat),
        turnsLeft: Math.max(1, Math.floor(numberFromUnknown(effect.turnsLeft, 1))),
      };
    })
    .filter((effect): effect is NonNullable<Combatant["statusEffects"]>[number] => !!effect);
  return sanitized.length > 0 ? sanitized : undefined;
}

function sanitizeElementAura(elementAura: unknown): Combatant["elementAura"] | undefined {
  if (elementAura == null) return elementAura as null | undefined;
  if (!elementAura || typeof elementAura !== "object") return undefined;
  const aura = elementAura as Record<string, unknown>;
  const element = stringFromUnknown(aura.element);
  const sourceId = stringFromUnknown(aura.sourceId);
  if (!element || !sourceId) return undefined;
  return {
    element,
    gauge: numberFromUnknown(aura.gauge, 1),
    sourceId,
  };
}

function sanitizeCombatItemEffect(effect: unknown): CombatItemEffect | undefined {
  if (!effect || typeof effect !== "object") return undefined;
  const raw = effect as Record<string, unknown>;
  const name = stringFromUnknown(raw.name);
  if (!name) return undefined;
  const target =
    raw.target === "self" || raw.target === "ally" || raw.target === "enemy" || raw.target === "any"
      ? raw.target
      : "any";
  const type =
    raw.type === "heal" ||
    raw.type === "damage" ||
    raw.type === "buff" ||
    raw.type === "debuff" ||
    raw.type === "status" ||
    raw.type === "utility"
      ? raw.type
      : "utility";
  const status =
    raw.status && typeof raw.status === "object"
      ? (() => {
          const rawStatus = raw.status as Record<string, unknown>;
          const statusName = stringFromUnknown(rawStatus.name);
          if (!statusName) return undefined;
          const status: CombatStatus = {
            name: statusName,
            emoji: stringFromUnknown(rawStatus.emoji) ?? "",
            duration: Math.max(1, Math.floor(numberFromUnknown(rawStatus.duration, 2))),
          };
          if (typeof rawStatus.modifier === "number" && Number.isFinite(rawStatus.modifier)) {
            status.modifier = rawStatus.modifier;
          }
          if (
            rawStatus.stat === "attack" ||
            rawStatus.stat === "defense" ||
            rawStatus.stat === "speed" ||
            rawStatus.stat === "hp"
          ) {
            status.stat = rawStatus.stat;
          }
          return status;
        })()
      : undefined;
  return {
    name,
    target,
    type,
    description: stringFromUnknown(raw.description) ?? name,
    power: typeof raw.power === "number" && Number.isFinite(raw.power) ? raw.power : undefined,
    element: stringFromUnknown(raw.element),
    status,
    consumes: typeof raw.consumes === "boolean" ? raw.consumes : undefined,
  };
}

function sanitizeCombatMechanics(mechanics: unknown): CombatMechanic[] | undefined {
  if (!Array.isArray(mechanics)) return undefined;
  const sanitized: CombatMechanic[] = [];
  for (const raw of mechanics) {
    if (!raw || typeof raw !== "object") continue;
    const mechanic = raw as Record<string, unknown>;
    const name = stringFromUnknown(mechanic.name);
    const description = stringFromUnknown(mechanic.description);
    if (!name || !description) continue;
    const next: CombatMechanic = {
      name,
      description,
      trigger:
        mechanic.trigger === "round_interval" ||
        mechanic.trigger === "hp_threshold" ||
        mechanic.trigger === "on_hit" ||
        mechanic.trigger === "on_attack" ||
        mechanic.trigger === "passive"
          ? mechanic.trigger
          : "passive",
    };
    const ownerName = stringFromUnknown(mechanic.ownerName);
    if (ownerName) next.ownerName = ownerName;
    if (typeof mechanic.interval === "number" && Number.isFinite(mechanic.interval)) next.interval = mechanic.interval;
    if (typeof mechanic.hpThreshold === "number" && Number.isFinite(mechanic.hpThreshold)) {
      next.hpThreshold = mechanic.hpThreshold;
    }
    const counterplay = stringFromUnknown(mechanic.counterplay);
    if (counterplay) next.counterplay = counterplay;
    if (
      mechanic.effectType === "damage_all" ||
      mechanic.effectType === "damage_one" ||
      mechanic.effectType === "buff_self" ||
      mechanic.effectType === "debuff_party" ||
      mechanic.effectType === "status_party" ||
      mechanic.effectType === "status_enemy"
    ) {
      next.effectType = mechanic.effectType;
    }
    if (typeof mechanic.power === "number" && Number.isFinite(mechanic.power)) next.power = mechanic.power;
    const element = stringFromUnknown(mechanic.element);
    if (element) next.element = element;
    const status = sanitizeCombatItemEffect({ name, target: "any", type: "status", status: mechanic.status })?.status;
    if (status) next.status = status;
    sanitized.push(next);
  }
  return sanitized.length > 0 ? sanitized : undefined;
}

function sanitizeCombatantForRound(combatant: Combatant): Omit<Combatant, "sprite"> {
  return {
    tactics: combatant.tactics,
    controller: combatant.controller,
    skillCooldowns: combatant.skillCooldowns,
    spellSlots: combatant.spellSlots,
    id: stringFromUnknown(combatant.id) ?? combatant.id,
    name: stringFromUnknown(combatant.name) ?? combatant.name,
    hp: numberFromUnknown(combatant.hp, 0),
    maxHp: Math.max(1, numberFromUnknown(combatant.maxHp, 1)),
    mp: combatant.mp == null ? undefined : numberFromUnknown(combatant.mp, 0),
    maxMp: combatant.maxMp == null ? undefined : Math.max(0, numberFromUnknown(combatant.maxMp, 0)),
    attack: Math.max(1, numberFromUnknown(combatant.attack, 1)),
    defense: Math.max(0, numberFromUnknown(combatant.defense, 0)),
    speed: Math.max(0, numberFromUnknown(combatant.speed, 0)),
    level: Math.max(1, numberFromUnknown(combatant.level, 1)),
    side: combatant.side,
    skills: sanitizeCombatSkills(combatant.skills),
    statusEffects: sanitizeCombatStatusEffects(combatant.statusEffects),
    element: stringFromUnknown(combatant.element),
    elementAura: sanitizeElementAura(combatant.elementAura),
  };
}

type MobileDrawerKind = null | "mechanics" | "cues" | "log" | "party";

// Types

type CombatPhase =
  | "intro"
  | "player-turn"
  | "skill-select"
  | "item-select"
  | "custom-action"
  | "target-select"
  | "resolving"
  | "animating"
  | "round-end"
  | "victory"
  | "defeat";

interface DamagePopup {
  id: string;
  targetId: string;
  amount: number;
  isCritical: boolean;
  isMiss: boolean;
  isHeal?: boolean;
  /** Elemental reaction label shown above the damage number */
  reactionLabel?: string;
}

interface CombatLogEntry {
  id: string;
  text: string;
  tone?: "system" | "action" | "status";
  /** The blow this line tells, for battle narration: its prose replaces `text` once it arrives. */
  beat?: string;
  /** The blow's numbers, shown after its prose ("24 damage!"). */
  tail?: string;
}

type CombatImpactTone = "hit" | "critical" | "miss" | "heal" | "reaction";

type CombatVoiceEntry =
  { status: "loading"; urls?: undefined } | { status: "ready"; urls: string[] } | { status: "error"; urls?: undefined };

type CombatVoiceLine = PartyDialogueLine & {
  chunks: string[];
  voice?: string;
  voiceKey: string;
};

function CombatantSpriteVisual({
  combatant,
  imageClassName,
  textClassName,
  emojiClassName,
}: {
  combatant: Combatant;
  imageClassName: string;
  textClassName: string;
  emojiClassName?: string;
}) {
  const spriteKind = resolveSpriteKind(combatant.sprite);
  // No picture of their own: their pixel bust from the portraits pack (1.338), else their initial.
  const portrait = (
    <ArtIcon
      kind="portraits"
      ids={[artPortraitFor(combatant.name)]}
      label={combatant.name}
      className={imageClassName}
      fallback={<span className={textClassName}>{combatant.name.charAt(0).toUpperCase()}</span>}
    />
  );
  if (spriteKind.kind === "url") {
    return <TokenPicture src={spriteKind.value} alt={combatant.name} className={imageClassName} fallback={portrait} />;
  }

  if (spriteKind.kind === "emoji") {
    return (
      <span className={emojiClassName ?? textClassName} aria-hidden="true">
        {spriteKind.value}
      </span>
    );
  }

  return portrait;
}

interface GameCombatUIProps {
  /** The game's elements, whose own colours mark an aura. */
  elements?: WorldElementSet;
  directed?: {
    /** The fight's own identity: a restored or branched fight under the same screen is told afresh. */
    instanceId?: string;
    actorId?: string;
    canAct: boolean;
    /** The fight waits on a choice shown beside it (sparing yielded foes): no "resolving" spinner. */
    paused?: boolean;
    round: number;
    outcome?: "victory" | "defeat" | "flee";
    /** What the won fight gave, once it is over. */
    spoils?: import("@marinara-engine/shared").DirectedCombatView["spoils"];
    onAction: (action: CombatPlayerAction) => void;
    onControl: (id: string, controller: "manual" | "ai") => void;
    /** The director's log, its lines already in the player's language: what the combat log shows. */
    log?: Array<{ id: number; kind: string; text: string; params?: Record<string, string | number> }>;
    /** A companion's standing orders, or null to go back to its default. */
    onOrders?: (id: string, orders: CombatOrders | null) => void;
    /** Present only for a fight the game's own ruleset resolves. The stage above is unchanged (the
     *  server keeps `party` and `enemies` in step with the fight), and this replaces the hardcoded
     *  attack/skill/defend menu with the ruleset's own legal menu. Absent, every path below is the
     *  Classic one. */
    ruleset?: {
      view: DirectedRulesetView;
      /** The ruleset's own name for a budget id. */
      budgetLabel: (id: string) => string;
      /** What the ruleset calls its defense. */
      defenseLabel?: string;
      busy: boolean;
      onChoose: (optionId: string, targetIds: string[], payWith?: string) => void;
      onFlee: () => void;
      onYield?: () => void;
      /** Whether the player picks their own symbol spends (1.382). */
      onSpends?: (choose: boolean) => void;
      /** A carried item taken in hand, and the stack a weapon shoots first. */
      onDraw?: (unitId: string, item: number) => void;
      onAmmo?: (unitId: string, weapon: number, stack: number) => void;
    };
  };
  chatId: string;
  /** Player party combatants. */
  party: Combatant[];
  /** Enemy combatants. */
  enemies: Combatant[];
  /** Player inventory items available during combat. */
  inventoryItems?: Array<{ name: string; quantity: number }>;
  /** Called when combat ends (victory, defeat, or flee). Receives a summary for GM narration. */
  onCombatEnd: (outcome: "victory" | "defeat" | "flee", summary: CombatSummary) => void;
  /** Called after a combat item successfully resolves so the used item can be consumed. */
  onInventoryItemUsed?: (itemName: string) => void | Promise<void>;
  /** Mirrors internal combatant HP/status changes back to the game surface. */
  onCombatantsChange?: (party: Combatant[], enemies: Combatant[]) => void;
  /** Opens the full inventory panel for inspection/management. */
  onOpenInventory?: () => void;
  /** Lets the GM adjudicate a freeform combat maneuver. */
  onCustomInstruction?: (instruction: string) => void;
  /** GM narration to display alongside combat. */
  narration?: string;
  /** GM-produced battle dialogue lines shown in the combat UI. */
  combatDialogue?: PartyDialogueLine[];
  /** GM-produced battle dialogue cues from the encounter blueprint. */
  combatDialogueCues?: CombatDialogueCue[];
  /** GM interpretation of the player's inventory for this encounter. */
  combatItemEffects?: CombatItemEffect[];
  /** GM-authored special encounter rules, usually for bosses. */
  combatMechanics?: CombatMechanic[];
  /** Speaker names eligible for combat voice-over. Unnamed enemies are intentionally omitted by the caller. */
  voicedCombatSpeakerNames?: string[];
  /** Effective game-mode TTS playback volume, 0–1. */
  gameVoiceVolume?: number;
  /** Optional controls rendered immediately above the bottom combat panel. */
  combatControlsSlot?: ReactNode;
  /** Suggested sprite focus for the full-body overlay. */
  onSpriteSuggestionChange?: (suggestion: { name: string; pose: string } | null) => void;
  /** Whether we're waiting for a GM response. */
  isStreaming?: boolean;
}

// Constants

const ACTION_MENU = [
  { id: "attack", label: "ui.game.tacticalcombatui.attack", icon: Sword, color: "text-red-400" },
  { id: "skill", label: "ui.game.gamecombatui.actionSkills", icon: Sparkles, color: "text-blue-400" },
  { id: "custom", label: "ui.game.gamecombatui.actionSpecial", icon: Zap, color: "text-violet-300" },
  { id: "defend", label: "ui.game.tacticalcombatui.defend", icon: Shield, color: "text-amber-400" },
  { id: "item", label: "ui.game.gamecombatui.actionItems", icon: Backpack, color: "text-green-400" },
  { id: "flee", label: "ui.game.tacticalcombatui.flee", icon: Wind, color: "text-gray-400" },
] as const;

const COMBAT_SFX = {
  start: "sfx:combat:sword-unsheathe",
  attack: "sfx:combat:sword-swing",
  criticalHit: "sfx:combat:sword-swing-2",
  miss: "sfx:combat:sword-swing-3",
  defend: "sfx:combat:chainmail",
  magic: "sfx:combat:magic-cast",
  hit: "sfx:combat:spell-hit",
  item: "sfx:ui:potion",
  menuSelect: "sfx:ui:menu-confirm",
  menuHover: "sfx:ui:menu-hover",
  victory: "sfx:ui:coin-pickup",
  defeat: "sfx:ui:menu-cancel",
} as const;

const DAMAGE_DISPLAY_MS = 1200;
const INTRO_DURATION_MS = 1500;
const COMBAT_ACTION_DELAY_MS = 1800;
const COMBAT_REACTION_DELAY_MS = 2200;
const COMBAT_ACTION_START_DELAY_MS = 400;

/** Element‐to‐color mapping for aura badges. */
const ELEMENT_AURA_COLORS: Record<string, string> = {
  fire: "#ff4500",
  pyro: "#ff4500",
  ice: "#00bfff",
  cryo: "#00bfff",
  lightning: "#8b5cf6",
  electro: "#9b59b6",
  hydro: "#4169e1",
  anemo: "#77dd77",
  wind: "#77dd77",
  geo: "#daa520",
  dendro: "#228b22",
  poison: "#9400d3",
  holy: "#fffacd",
  shadow: "#4a0080",
  physical: "#c0c0c0",
  quantum: "#6a0dad",
  imaginary: "#ffd700",
};

const STATUS_EFFECT_EMOJI_RULES: Array<{ pattern: RegExp; emoji: string }> = [
  { pattern: /bleed|hemorrhage/i, emoji: "🩸" },
  { pattern: /poison|venom|toxin/i, emoji: "☠️" },
  { pattern: /burn|ignite|scorch/i, emoji: "🔥" },
  { pattern: /bless|holy|radiant/i, emoji: "✨" },
  { pattern: /regen|recover|mend|heal/i, emoji: "💚" },
  { pattern: /shield|barrier|ward|guard|fortify/i, emoji: "🛡️" },
  { pattern: /haste|swift|quick/i, emoji: "💨" },
  { pattern: /slow|chill|freeze/i, emoji: "🧊" },
  { pattern: /stun|shock|paraly/i, emoji: "⚡" },
  { pattern: /curse|weaken|blind|fear/i, emoji: "💀" },
];

function getStatusEffectEmoji(effect: NonNullable<Combatant["statusEffects"]>[number]): string {
  for (const rule of STATUS_EFFECT_EMOJI_RULES) {
    if (rule.pattern.test(effect.name)) return rule.emoji;
  }

  if (effect.modifier > 0) {
    if (effect.stat === "attack") return "⚔️";
    if (effect.stat === "defense") return "🛡️";
    if (effect.stat === "speed") return "💨";
    return "💚";
  }

  if (effect.stat === "attack") return "⚔️";
  if (effect.stat === "defense") return "🪨";
  if (effect.stat === "speed") return "⚡";
  return "💥";
}

function hashCombatVoiceKey(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function buildCombatVoiceConfigSignature(config?: TTSConfig | null): string {
  if (!config) return "combat-tts:none";
  return [
    config.connectionId,
    config.source,
    config.baseUrl,
    config.model,
    config.voice,
    config.skipTagContent ? "skip-tags" : "read-tags",
    config.skipCodeBlocks !== false ? "skip-code" : "read-code",
    config.skipBracketedText ? "skip-brackets" : "read-brackets",
    config.roleplaySpeakerExtractorEmotionsEnabled ? "emotions" : "no-emotions",
    config.narratorVoiceEnabled ? "narrator-voice" : "narrator-global",
    config.narratorVoice,
    config.voiceMode,
    JSON.stringify(config.voiceAssignments ?? []),
    config.npcDefaultVoicesEnabled ? "npc-defaults" : "npc-global",
    JSON.stringify(config.npcDefaultMaleVoices ?? []),
    JSON.stringify(config.npcDefaultFemaleVoices ?? []),
    config.speed,
    config.elevenLabsStability,
    config.elevenLabsLanguageCode,
  ].join("|");
}

function buildCombatVoiceLineKey(
  configSignature: string,
  line: PartyDialogueLine,
  chunks: string[],
  voice?: string,
): string {
  return `combat-voice-v1:${hashCombatVoiceKey(
    [configSignature, line.character, line.type, line.expression ?? "", voice ?? "", JSON.stringify(chunks)].join("\n"),
  )}`;
}

function isSpokenCombatDialogue(line: PartyDialogueLine): boolean {
  return line.type === "main" || line.type === "side" || line.type === "extra" || line.type === "whisper";
}

function isShoutedCombatDialogue(line: PartyDialogueLine): boolean {
  return /angry|furious|shout|roar|rage|battle|determined|panic|scared/i.test(line.expression ?? "");
}

function normalizeCombatCueName(value?: string): string {
  return (value ?? "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function buildCombatDialogueLineKey(line: PartyDialogueLine): string {
  return [
    normalizeCombatCueName(line.character),
    line.type,
    normalizeCombatCueName(line.target),
    line.expression ?? "",
    line.content.trim(),
  ].join("\u0001");
}

function findDialogueCombatant(
  line: PartyDialogueLine,
  party: Combatant[],
  enemies: Combatant[],
): { combatant: Combatant; side: "player" | "enemy" } | null {
  const speakerKey = normalizeCombatCueName(line.character);
  if (!speakerKey) return null;

  const partyMatch = party.find(
    (combatant) =>
      normalizeCombatCueName(combatant.name) === speakerKey || normalizeCombatCueName(combatant.id) === speakerKey,
  );
  if (partyMatch) return { combatant: partyMatch, side: "player" };

  const enemyMatch = enemies.find(
    (combatant) =>
      normalizeCombatCueName(combatant.name) === speakerKey || normalizeCombatCueName(combatant.id) === speakerKey,
  );
  if (enemyMatch) return { combatant: enemyMatch, side: "enemy" };

  return null;
}

function combatCueToPartyLine(cue: CombatDialogueCue): PartyDialogueLine {
  return {
    character: cue.speaker,
    type: cue.type === "extra" ? "side" : cue.type,
    content: cue.content,
    expression: cue.expression,
    target: cue.target,
  };
}

function getCombatItemEffect(itemName: string, effects: CombatItemEffect[]): CombatItemEffect | undefined {
  const normalizedName = normalizeCombatCueName(itemName.replace(/\s+x\d+$/i, ""));
  return effects.find((effect) => normalizeCombatCueName(effect.name.replace(/\s+x\d+$/i, "")) === normalizedName);
}

function combatItemTargetsAllies(effect?: CombatItemEffect): boolean {
  return !effect || effect.target === "self" || effect.target === "ally" || effect.target === "any";
}

function combatItemTargetsEnemies(effect?: CombatItemEffect): boolean {
  return effect?.target === "enemy" || effect?.target === "any";
}

// Component

export function GameCombatUI({
  elements,
  directed,
  chatId,
  party: initialParty,
  enemies: initialEnemies,
  inventoryItems = [],
  onCombatEnd,
  onInventoryItemUsed,
  onCombatantsChange,
  onOpenInventory,
  onCustomInstruction,
  narration,
  combatDialogue = [],
  combatDialogueCues = [],
  combatItemEffects = [],
  combatMechanics = [],
  voicedCombatSpeakerNames = [],
  gameVoiceVolume = 1,
  combatControlsSlot,
  onSpriteSuggestionChange,
  isStreaming,
}: GameCombatUIProps) {
  const { t: localizeUi } = useUiTranslation();
  useRenderTimer("game-combat"); // [#3104 diagnostic]
  // Combat state
  const [phase, setPhase] = useState<CombatPhase>(() =>
    !initialEnemies.some((c) => c.hp > 0) ? "victory" : !initialParty.some((c) => c.hp > 0) ? "defeat" : "intro",
  );
  const [round, setRound] = useState(Math.max(1, ...initialParty.map((c) => c.combatRound ?? 1)));
  const [queuedOrders, setQueuedOrders] = useState<Record<string, CombatPlayerAction>>({});
  const [party, setParty] = useState<Combatant[]>(initialParty);
  const [enemies, setEnemies] = useState<Combatant[]>(initialEnemies);
  const lastPartyProp = useRef(initialParty);
  const lastEnemiesProp = useRef(initialEnemies);
  const [activePlayerIndex, setActivePlayerIndex] = useState(
    Math.max(
      0,
      initialParty.findIndex((c) => c.hp > 0),
    ),
  );
  const [selectedAction, setSelectedAction] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedItemName, setSelectedItemName] = useState<string | null>(null);
  const [turnOrder, setTurnOrder] = useState<Array<{ id: string; name: string }>>([]);
  const [damagePopups, setDamagePopups] = useState<DamagePopup[]>([]);
  const [roundResult, setRoundResult] = useState<CombatRoundResult | null>(null);
  const [animatingActionIndex, setAnimatingActionIndex] = useState(-1);
  const [actionMenuIndex, setActionMenuIndex] = useState(0);
  const [customInstruction, setCustomInstruction] = useState("");
  const [customInstructionPending, setCustomInstructionPending] = useState(false);
  const [customInstructionSawStreaming, setCustomInstructionSawStreaming] = useState(false);
  const [combatLogEntries, setCombatLogEntries] = useState<CombatLogEntry[]>(() =>
    narration ? [{ id: "combat-start", text: narration, tone: "system" }] : [],
  );
  const [combatVoiceVersion, setCombatVoiceVersion] = useState(0);
  const [combatVoicePlaying, setCombatVoicePlaying] = useState(false);
  const [combatVoicePaused, setCombatVoicePaused] = useState(false);
  const [lastCombatVoiceKeys, setLastCombatVoiceKeys] = useState<string[]>([]);
  const [dismissedCombatDialogueKeys, setDismissedCombatDialogueKeys] = useState<Set<string>>(() => new Set());
  const [mobileCombatDialogueKey, setMobileCombatDialogueKey] = useState<string | null>(null);

  const combatRound = useCombatRound();
  const { data: ttsConfig } = useTTSConfig();
  const gameNpcs = useGameModeStore((s) => s.npcs);
  const { data: manifest } = useGameAssetManifest();
  const assets = manifest?.assets ?? null;

  const popupCounter = useRef(0);
  const combatLogCounter = useRef(0);
  const combatLogEndRef = useRef<HTMLDivElement | null>(null);
  const introTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const combatVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const combatVoiceCacheRef = useRef<Map<string, CombatVoiceEntry>>(new Map());
  const combatVoicePendingRef = useRef<Map<string, AbortController>>(new Map());
  const combatVoiceSequenceRef = useRef(0);
  const lastAutoPlayedCombatVoiceGroupRef = useRef<string | null>(null);
  // Mobile is treated as a separate render path below — `isMobile` toggles
  // between the desktop tree and a sticky-bottom-action-sheet layout. Drawers
  // (Mechanics / Cues / Log / Party) replace inline panels that don't fit on small screens.
  // Tailwind's `sm` boundary, so the desktop classes (`sm:`, `md:`, `lg:`, `xl:`) still apply on the desktop branch.
  const isMobile = useMatchMedia(NARROW_PHONE_QUERY);
  // Classic Marinara fights stand east-west on wide screens; phones keep the stacked stage.
  const eastWest = !isMobile && [...enemies, ...party].some((combatant) => combatant.marinara);
  const crowdedStage = enemies.length > 4 || party.length > 4;
  const eastWestStageRef = useRef<HTMLDivElement>(null);
  const [eastWestBox, setEastWestBox] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const stage = eastWestStageRef.current;
    if (!eastWest || !stage || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setEastWestBox({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [eastWest]);
  // One card size for both sides, fitting the tallest column in the stage height and every column in its width.
  const eastWestLayout = useMemo(() => {
    if (!eastWest || !eastWestBox) return undefined;
    // How many cards a column holds: whichever of 3, 2 or 1 gives the biggest cards. A short stage
    // (a laptop at 720px with the skill menu open) spreads a row over more columns rather than
    // squeezing its cards (a card is its width of art plus about 110px of name and bars).
    // A column is 120px across (the card's name and bars), 24px between columns, 48px between the
    // sides and 48px of padding; an arrangement wider than the stage is never taken. The art is
    // what's left of the column's height after about 80px of name and bars a card.
    let best: { perColumn: number; art: number } | null = null;
    for (const perColumn of [3, 2, 1]) {
      const columns = [...stageColumns(enemies, "enemy", perColumn), ...stageColumns(party, "player", perColumn)];
      const count = Math.max(1, columns.length);
      const tallest = Math.max(1, ...columns.map((column) => column.length));
      if (count * 120 + Math.max(0, count - 2) * 24 + 48 + 48 > eastWestBox.width) continue;
      const art = Math.min(96, (eastWestBox.height - (tallest - 1) * 8) / tallest - 80);
      if (!best || art > best.art + 4) best = { perColumn, art };
    }
    best ??= { perColumn: 3, art: (eastWestBox.height - 16) / 3 - 80 };
    return { perColumn: best.perColumn, artSize: Math.round(Math.max(32, best.art)) };
  }, [eastWest, eastWestBox, enemies, party]);
  const [openDrawer, setOpenDrawer] = useState<MobileDrawerKind>(null);

  const appendCombatLog = useCallback(
    (text: string, tone: CombatLogEntry["tone"] = "action", told?: { beat: string; tail: string }) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setCombatLogEntries((prev) =>
        [...prev, { id: `combat-log-${++combatLogCounter.current}`, text: trimmed, tone, ...told }].slice(-80),
      );
    },
    [],
  );
  const { prose: narrated, narrate, reset: resetNarration } = useCombatNarration();

  // A directed fight's own log, new lines only, each blow told as prose. What was on the log when the
  // fight opened (a fight read back) is shown as it was, never sent for narration again.
  const directedLog = directed?.log;
  const directedLogSeen = useRef<number | null>(null);
  // Blows wait here until the player's next choice, the round's end or the fight's end, so one request
  // tells them all even when the director stops between them (a GM decision, a reaction).
  const directedPending = useRef<{ round: number; beats: CombatNarrationBeat[] }>({ round: 0, beats: [] });
  const flushDirected = useCallback(() => {
    const { beats } = directedPending.current;
    if (beats.length === 0) return;
    directedPending.current = { round: directedPending.current.round, beats: [] };
    narrate(beats);
  }, [narrate]);
  const [directedBlow, setDirectedBlow] = useState<CombatLogEntry | null>(null);
  const directedInstance = useRef(directed?.instanceId);
  useEffect(() => {
    if (directedInstance.current !== directed?.instanceId) {
      // Another fight took this screen: its log starts over, and nothing of the last one is told.
      directedInstance.current = directed?.instanceId;
      directedLogSeen.current = null;
      directedPending.current = { round: 0, beats: [] };
      resetNarration();
      setCombatLogEntries([]);
    }
    if (!directedLog) return;
    const first = directedLogSeen.current === null;
    const fresh = directedLog.filter((entry) => entry.id > (directedLogSeen.current ?? -1));
    if (fresh.length === 0) {
      directedLogSeen.current ??= -1;
      return;
    }
    directedLogSeen.current = fresh.at(-1)!.id;
    const beats: CombatNarrationBeat[] = [];
    let blow: CombatLogEntry | null = null;
    for (const entry of first ? fresh.slice(-12) : fresh) {
      const beat = entry.kind === "action" ? directedLogBeat(entry) : null;
      if (beat && !first) {
        beats.push(beat);
        blow = { id: beat.id, text: entry.text, beat: beat.id, tail: directedLogTail(entry.params!, beat, localizeUi) };
      }
      appendCombatLog(
        entry.text,
        entry.kind === "action" ? "action" : entry.kind === "status" ? "status" : "system",
        beat ? { beat: beat.id, tail: directedLogTail(entry.params!, beat, localizeUi) } : undefined,
      );
    }
    if (beats.length) {
      const round = directed?.round ?? 0;
      if (round !== directedPending.current.round) flushDirected();
      directedPending.current = { round, beats: [...directedPending.current.beats, ...beats] };
      if (directedPending.current.beats.length >= COMBAT_NARRATION_MAX_BEATS) flushDirected();
    }
    if (blow) setDirectedBlow(blow);
  }, [directedLog, directed?.round, directed?.instanceId, appendCombatLog, flushDirected, resetNarration, localizeUi]);
  const directedWaits = !!(directed?.canAct || directed?.outcome || directed?.paused);
  useEffect(() => {
    if (directedWaits) {
      flushDirected();
      return;
    }
    // A fight the player never steps into (every fighter on AI) still gets told, a little later.
    if (directedPending.current.beats.length === 0) return;
    const timer = setTimeout(flushDirected, 15_000);
    return () => clearTimeout(timer);
  }, [directedWaits, directedLog, flushDirected]);
  // The phone stage scrolls when the action panel under it grows (a target or skill list): it stays at its
  // foot, so the party's HP and MP bars stay in view and the room above the foes goes first (game panel 6, M3).
  const stageObserver = useRef<ResizeObserver | null>(null);
  const stageRef = useCallback((el: HTMLDivElement | null) => {
    stageObserver.current?.disconnect();
    stageObserver.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    const keepFoot = () => {
      if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
    };
    keepFoot();
    stageObserver.current = new ResizeObserver(keepFoot);
    stageObserver.current.observe(el);
  }, []);
  // The new layout has no floating buttons over the stage, so the newest blow shows at its top, clear of the
  // party's bars; the old layout keeps it at the foot, clear of its buttons.
  const blowAtTop = useOverhaulLook();
  // The newest blow stays up a while, longer once its prose is in, then makes way for the stage.
  const directedBlowTold = directedBlow?.beat ? narrated.has(directedBlow.beat) : false;
  useEffect(() => {
    if (!directedBlow) return;
    const timer = setTimeout(() => setDirectedBlow(null), directedBlowTold ? 7000 : 12000);
    return () => clearTimeout(timer);
  }, [directedBlow, directedBlowTold]);

  useEffect(() => {
    if (combatLogEntries.length === 0 && narration) {
      setCombatLogEntries([{ id: "combat-start", text: narration, tone: "system" }]);
    }
  }, [combatLogEntries.length, narration]);

  useEffect(() => {
    combatLogEndRef.current?.scrollIntoView({ block: "end" });
  }, [combatLogEntries.length]);

  const visibleCombatDialogue = useMemo(() => {
    const combatants = [...party, ...enemies];
    const activeAction =
      phase === "animating" && roundResult && animatingActionIndex >= 0
        ? (roundResult.actions[animatingActionIndex] ?? null)
        : null;
    const attacker = activeAction ? combatants.find((combatant) => combatant.id === activeAction.attackerId) : null;
    const defender = activeAction ? combatants.find((combatant) => combatant.id === activeAction.defenderId) : null;

    const cueLines = combatDialogueCues
      .filter((cue) => {
        if (!cue.speaker?.trim() || !cue.content?.trim()) return false;
        const speakerKey = normalizeCombatCueName(cue.speaker);
        const speaker = combatants.find((combatant) => normalizeCombatCueName(combatant.name) === speakerKey);
        const hpPercent = speaker && speaker.maxHp > 0 ? (speaker.hp / speaker.maxHp) * 100 : 100;

        if (cue.trigger === "intro") return round === 1 && phase !== "intro";
        if (cue.trigger === "round") return (cue.round ?? round) === round && phase !== "intro";
        if (cue.trigger === "charge") {
          const every = Math.max(1, Math.floor(Number(cue.everyNRounds) || Number(cue.round) || 0));
          return phase !== "intro" && !!every && round % every === 0;
        }
        if (cue.trigger === "phase_75") return phase !== "intro" && hpPercent <= 75;
        if (cue.trigger === "phase_50") return phase !== "intro" && hpPercent <= 50;
        if (cue.trigger === "phase_25" || cue.trigger === "low_hp") return phase !== "intro" && hpPercent <= 25;
        if (cue.trigger === "attack")
          return phase === "animating" && normalizeCombatCueName(attacker?.name) === speakerKey;
        if (cue.trigger === "hit")
          return phase === "animating" && normalizeCombatCueName(defender?.name) === speakerKey;
        if (cue.trigger === "victory") return phase === "victory";
        if (cue.trigger === "defeat") return phase === "defeat";
        return false;
      })
      .map(combatCueToPartyLine);

    return [...combatDialogue, ...cueLines].filter((line) => line.content.trim() && line.type !== "action");
  }, [animatingActionIndex, combatDialogue, combatDialogueCues, enemies, party, phase, round, roundResult]);

  useEffect(() => {
    const visibleKeys = new Set(visibleCombatDialogue.map(buildCombatDialogueLineKey));
    setDismissedCombatDialogueKeys((previous) => {
      if (previous.size === 0) return previous;

      let changed = false;
      const next = new Set<string>();
      for (const key of previous) {
        if (visibleKeys.has(key)) {
          next.add(key);
        } else {
          changed = true;
        }
      }

      return changed ? next : previous;
    });
  }, [visibleCombatDialogue]);

  const dismissCombatDialogueLine = useCallback((line: PartyDialogueLine) => {
    const key = buildCombatDialogueLineKey(line);
    setDismissedCombatDialogueKeys((previous) => {
      if (previous.has(key)) return previous;
      const next = new Set(previous);
      next.add(key);
      return next;
    });
  }, []);

  const displayableCombatDialogue = useMemo(
    () => visibleCombatDialogue.filter((line) => !dismissedCombatDialogueKeys.has(buildCombatDialogueLineKey(line))),
    [dismissedCombatDialogueKeys, visibleCombatDialogue],
  );

  useEffect(() => {
    if (!isMobile || displayableCombatDialogue.length === 0) {
      setMobileCombatDialogueKey(null);
      return;
    }

    setMobileCombatDialogueKey((current) => {
      if (current && displayableCombatDialogue.some((line) => buildCombatDialogueLineKey(line) === current)) {
        return current;
      }
      return buildCombatDialogueLineKey(displayableCombatDialogue[0]!);
    });
  }, [displayableCombatDialogue, isMobile]);

  const renderedCombatDialogue = useMemo(() => {
    if (!isMobile) return displayableCombatDialogue;
    if (displayableCombatDialogue.length === 0) return [];
    const selected =
      displayableCombatDialogue.find((line) => buildCombatDialogueLineKey(line) === mobileCombatDialogueKey) ??
      displayableCombatDialogue[0]!;
    return [selected];
  }, [displayableCombatDialogue, isMobile, mobileCombatDialogueKey]);

  const combatDialogueLayout = useMemo(() => {
    const byCombatantId = new Map<string, PartyDialogueLine[]>();
    const unanchored: PartyDialogueLine[] = [];

    for (const line of renderedCombatDialogue) {
      const match = findDialogueCombatant(line, party, enemies);
      if (!match) {
        unanchored.push(line);
        continue;
      }

      const existing = byCombatantId.get(match.combatant.id) ?? [];
      byCombatantId.set(match.combatant.id, [...existing, line].slice(-2));
    }

    return { byCombatantId, unanchored: unanchored.slice(-3) };
  }, [enemies, party, renderedCombatDialogue]);

  const voicedCombatSpeakerSet = useMemo(
    () => new Set(voicedCombatSpeakerNames.map(normalizeTTSCharacterName).filter(Boolean)),
    [voicedCombatSpeakerNames],
  );

  const combatVoiceConfigSignature = useMemo(() => buildCombatVoiceConfigSignature(ttsConfig), [ttsConfig]);
  const normalizedGameVoiceVolume = Math.max(0, Math.min(1, gameVoiceVolume));

  const combatVoiceLines = useMemo<CombatVoiceLine[]>(() => {
    if (!ttsConfig?.enabled || !ttsConfig.autoplayGame) return [];

    const lines: CombatVoiceLine[] = [];
    for (const line of renderedCombatDialogue) {
      if (!isSpokenCombatDialogue(line)) continue;
      const speaker = normalizeTTSCharacterName(line.character);
      if (!voicedCombatSpeakerSet.has(speaker)) continue;

      // An NPC's own voice from the Adventure Journal, as in Game narration.
      const npc = gameNpcs.find((candidate) => normalizeTTSCharacterName(candidate.name) === speaker);
      const voice =
        getTTSNpcChosenVoice(ttsConfig, npc?.ttsVoice) || resolveTTSVoiceForSpeaker(ttsConfig, line.character);
      if (ttsConfig.source === "elevenlabs" && !voice) continue;

      const chunks = splitTTSChunks(line.content, ttsConfig);
      if (chunks.length === 0) continue;

      lines.push({
        ...line,
        chunks,
        voice: voice || undefined,
        voiceKey: buildCombatVoiceLineKey(combatVoiceConfigSignature, line, chunks, voice),
      });
    }

    return lines;
  }, [combatVoiceConfigSignature, gameNpcs, renderedCombatDialogue, ttsConfig, voicedCombatSpeakerSet]);

  const stopCombatVoicePlayback = useCallback(() => {
    combatVoiceSequenceRef.current += 1;
    if (combatVoiceAudioRef.current) {
      combatVoiceAudioRef.current.pause();
      combatVoiceAudioRef.current.onended = null;
      combatVoiceAudioRef.current.onerror = null;
      combatVoiceAudioRef.current = null;
    }
    setCombatVoicePlaying(false);
    setCombatVoicePaused(false);
  }, []);

  const playCombatVoiceKeys = useCallback(
    (keys: string[]) => {
      const playableKeys = keys.filter((key) => {
        const entry = combatVoiceCacheRef.current.get(key);
        return entry?.status === "ready" && entry.urls.length > 0;
      });
      if (playableKeys.length === 0) return;

      audioManager.unlock();
      stopCombatVoicePlayback();
      const sequence = ++combatVoiceSequenceRef.current;
      setLastCombatVoiceKeys(playableKeys);
      setCombatVoicePaused(false);
      let keyIndex = 0;
      let urlIndex = 0;

      const playNext = () => {
        if (combatVoiceSequenceRef.current !== sequence) return;
        const key = playableKeys[keyIndex];
        if (!key) {
          combatVoiceAudioRef.current = null;
          setCombatVoicePlaying(false);
          setCombatVoicePaused(false);
          return;
        }

        const entry = combatVoiceCacheRef.current.get(key);
        if (!entry || entry.status !== "ready" || entry.urls.length === 0) {
          keyIndex += 1;
          urlIndex = 0;
          playNext();
          return;
        }

        const url = entry.urls[urlIndex];
        if (!url) {
          keyIndex += 1;
          urlIndex = 0;
          playNext();
          return;
        }

        const audio = new Audio(url);
        audio.preload = "auto";
        audioManager.setMediaElementVolume(audio, normalizedGameVoiceVolume);
        audio.muted = normalizedGameVoiceVolume <= 0;
        combatVoiceAudioRef.current = audio;
        setCombatVoicePlaying(true);
        setCombatVoicePaused(false);
        audio.onended = () => {
          if (combatVoiceSequenceRef.current !== sequence || combatVoiceAudioRef.current !== audio) return;
          urlIndex += 1;
          playNext();
        };
        audio.onerror = () => {
          if (combatVoiceSequenceRef.current !== sequence || combatVoiceAudioRef.current !== audio) return;
          combatVoiceAudioRef.current = null;
          setCombatVoicePlaying(false);
          setCombatVoicePaused(false);
        };
        audio.play().catch(() => {
          if (combatVoiceSequenceRef.current !== sequence || combatVoiceAudioRef.current !== audio) return;
          combatVoiceAudioRef.current = null;
          setCombatVoicePlaying(false);
          setCombatVoicePaused(false);
        });
      };

      playNext();
    },
    [normalizedGameVoiceVolume, stopCombatVoicePlayback],
  );

  const playableCombatVoiceKeys = combatVoiceLines
    .filter((line) => {
      const entry = combatVoiceCacheRef.current.get(line.voiceKey);
      return entry?.status === "ready" && entry.urls.length > 0;
    })
    .map((line) => line.voiceKey);
  const activeMobileCombatDialogue = isMobile ? (renderedCombatDialogue[0] ?? null) : null;
  const activeMobileCombatDialogueKey = activeMobileCombatDialogue
    ? buildCombatDialogueLineKey(activeMobileCombatDialogue)
    : null;
  const activeMobileCombatDialogueMatch = activeMobileCombatDialogue
    ? findDialogueCombatant(activeMobileCombatDialogue, party, enemies)
    : null;
  const activeMobileCombatDialogueIsEnemy =
    activeMobileCombatDialogueMatch?.combatant.side === "enemy" ||
    (!activeMobileCombatDialogueMatch &&
      !!activeMobileCombatDialogue &&
      !voicedCombatSpeakerSet.has(normalizeTTSCharacterName(activeMobileCombatDialogue.character)));
  const showNextMobileCombatDialogue = useCallback(() => {
    if (!isMobile || !activeMobileCombatDialogue || !activeMobileCombatDialogueKey) return;
    const currentIndex = displayableCombatDialogue.findIndex(
      (line) => buildCombatDialogueLineKey(line) === activeMobileCombatDialogueKey,
    );
    const nextLine = currentIndex >= 0 ? displayableCombatDialogue[currentIndex + 1] : undefined;
    setDismissedCombatDialogueKeys((previous) => {
      if (previous.has(activeMobileCombatDialogueKey)) return previous;
      const next = new Set(previous);
      next.add(activeMobileCombatDialogueKey);
      return next;
    });
    setMobileCombatDialogueKey(nextLine ? buildCombatDialogueLineKey(nextLine) : null);
  }, [activeMobileCombatDialogue, activeMobileCombatDialogueKey, displayableCombatDialogue, isMobile]);

  const pauseCombatVoicePlayback = useCallback(() => {
    if (!combatVoiceAudioRef.current || !combatVoicePlaying || combatVoicePaused) return;
    combatVoiceAudioRef.current.pause();
    setCombatVoicePaused(true);
  }, [combatVoicePaused, combatVoicePlaying]);

  const resumeCombatVoicePlayback = useCallback(() => {
    const audio = combatVoiceAudioRef.current;
    if (!audio || !combatVoicePlaying || !combatVoicePaused) return;
    setCombatVoicePaused(false);
    void audio.play().catch(() => {
      if (combatVoiceAudioRef.current !== audio) return;
      combatVoiceAudioRef.current = null;
      setCombatVoicePlaying(false);
      setCombatVoicePaused(false);
    });
  }, [combatVoicePaused, combatVoicePlaying]);

  const restartCombatVoicePlayback = useCallback(() => {
    const keys = lastCombatVoiceKeys.length > 0 ? lastCombatVoiceKeys : playableCombatVoiceKeys;
    if (keys.length > 0) playCombatVoiceKeys(keys);
  }, [lastCombatVoiceKeys, playableCombatVoiceKeys, playCombatVoiceKeys]);

  useEffect(() => {
    if (!combatVoiceAudioRef.current) return;
    audioManager.setMediaElementVolume(combatVoiceAudioRef.current, normalizedGameVoiceVolume);
    combatVoiceAudioRef.current.muted = normalizedGameVoiceVolume <= 0;
  }, [normalizedGameVoiceVolume]);

  useEffect(() => {
    if (!ttsConfig || combatVoiceLines.length === 0) return;

    for (const line of combatVoiceLines) {
      if (combatVoiceCacheRef.current.has(line.voiceKey) || combatVoicePendingRef.current.has(line.voiceKey)) continue;
      const controller = new AbortController();
      combatVoicePendingRef.current.set(line.voiceKey, controller);
      combatVoiceCacheRef.current.set(line.voiceKey, { status: "loading" });
      setCombatVoiceVersion((version) => version + 1);

      void (async () => {
        const blobs: Blob[] = [];
        let failed = false;
        for (const [chunkIndex, chunk] of line.chunks.entries()) {
          if (controller.signal.aborted) break;
          const chunkKey = `${line.voiceKey}:${chunkIndex}`;
          try {
            const blob = await getOrCreateCachedTTSAudioBlob(chunkKey, () =>
              ttsService.generateAudio(chunk, {
                speaker: line.character,
                tone: normalizeGameTtsEmotion(line.expression) ?? undefined,
                voice: line.voice,
                signal: controller.signal,
              }),
            );
            blobs.push(blob);
          } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) break;
            failed = true;
            console.warn(
              `[combat-tts] Failed to generate combat voice line chunk ${chunkIndex + 1}/${line.chunks.length}`,
              err,
            );
            break;
          }
        }

        try {
          if (controller.signal.aborted) return;
          const urls = blobs.map((blob) => URL.createObjectURL(blob));
          if (failed || urls.length !== line.chunks.length) {
            for (const url of urls) URL.revokeObjectURL(url);
          }
          combatVoiceCacheRef.current.set(
            line.voiceKey,
            !failed && urls.length === line.chunks.length ? { status: "ready", urls } : { status: "error" },
          );
        } finally {
          combatVoicePendingRef.current.delete(line.voiceKey);
          if (!controller.signal.aborted) {
            setCombatVoiceVersion((version) => version + 1);
          }
        }
      })();
    }
  }, [combatVoiceLines, ttsConfig]);

  useEffect(() => {
    const groupKey = combatVoiceLines.map((line) => line.voiceKey).join("|");
    if (!groupKey) {
      lastAutoPlayedCombatVoiceGroupRef.current = null;
      stopCombatVoicePlayback();
      return;
    }
    if (lastAutoPlayedCombatVoiceGroupRef.current === groupKey) return;

    const entries = combatVoiceLines.map((line) => combatVoiceCacheRef.current.get(line.voiceKey));
    if (entries.some((entry) => !entry || entry.status === "loading")) return;

    lastAutoPlayedCombatVoiceGroupRef.current = groupKey;
    playCombatVoiceKeys(
      combatVoiceLines.filter((_, index) => entries[index]?.status === "ready").map((line) => line.voiceKey),
    );
  }, [combatVoiceLines, combatVoiceVersion, playCombatVoiceKeys, stopCombatVoicePlayback]);

  useEffect(() => {
    const pending = combatVoicePendingRef.current;
    const cached = combatVoiceCacheRef.current;
    return () => {
      stopCombatVoicePlayback();
      for (const controller of pending.values()) {
        controller.abort();
      }
      pending.clear();
      for (const entry of cached.values()) {
        if (entry.status === "ready") {
          for (const url of entry.urls) URL.revokeObjectURL(url);
        }
      }
      cached.clear();
    };
  }, [stopCombatVoicePlayback]);

  const combatVoiceControls =
    playableCombatVoiceKeys.length > 0 || combatVoicePlaying ? (
      <div className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-black/45 p-0.5 shadow-lg backdrop-blur-md">
        {combatVoicePlaying ? (
          <>
            <button
              type="button"
              onClick={combatVoicePaused ? resumeCombatVoicePlayback : pauseCombatVoicePlayback}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sky-100 transition-colors hover:bg-white/10"
              title={
                combatVoicePaused
                  ? localizeUi("ui.game.gamecombatui.resumeCombatVoiceOver")
                  : localizeUi("ui.game.gamecombatui.pauseCombatVoiceOver")
              }
              aria-label={
                combatVoicePaused
                  ? localizeUi("ui.game.gamecombatui.resumeCombatVoiceOver")
                  : localizeUi("ui.game.gamecombatui.pauseCombatVoiceOver")
              }
            >
              {combatVoicePaused ? <Play size={12} /> : <Pause size={12} />}
            </button>
            <button
              type="button"
              onClick={restartCombatVoicePlayback}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sky-100 transition-colors hover:bg-white/10"
              title={localizeUi("ui.game.gamecombatui.restartCombatVoiceOver")}
              aria-label={localizeUi("ui.game.gamecombatui.restartCombatVoiceOver")}
            >
              <RotateCcw size={12} />
            </button>
            <button
              type="button"
              onClick={stopCombatVoicePlayback}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-sky-100 transition-colors hover:bg-white/10"
              title={localizeUi("ui.game.gamecombatui.stopCombatVoiceOver")}
              aria-label={localizeUi("ui.game.gamecombatui.stopCombatVoiceOver")}
            >
              <VolumeX size={12} />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => playCombatVoiceKeys(playableCombatVoiceKeys)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
            title={localizeUi("ui.game.gamecombatui.playCombatVoiceOver")}
            aria-label={localizeUi("ui.game.gamecombatui.playCombatVoiceOver")}
            disabled={playableCombatVoiceKeys.length === 0}
          >
            <Play size={12} />
          </button>
        )}
      </div>
    ) : null;

  useEffect(() => {
    if (phase !== "resolving" && phase !== "animating" && initialParty !== lastPartyProp.current) {
      lastPartyProp.current = initialParty;
      setParty(initialParty);
    }
  }, [initialParty, phase]);

  useEffect(() => {
    if (phase !== "resolving" && phase !== "animating" && initialEnemies !== lastEnemiesProp.current) {
      lastEnemiesProp.current = initialEnemies;
      setEnemies(initialEnemies);
    }
  }, [initialEnemies, phase]);

  const directedRound = directed?.round,
    directedActorId = directed?.actorId,
    directedOutcome = directed?.outcome,
    directedCanAct = directed?.canAct;
  useEffect(() => {
    if (directedRound === undefined) return;
    setParty(initialParty);
    setEnemies(initialEnemies);
    setRound(directedRound);
    const index = initialParty.findIndex((c) => c.id === directedActorId);
    if (index >= 0) setActivePlayerIndex(index);
    setPhase(
      directedOutcome === "victory"
        ? "victory"
        : directedOutcome === "defeat"
          ? "defeat"
          : directedCanAct
            ? "player-turn"
            : "resolving",
    );
  }, [directedRound, directedActorId, directedOutcome, directedCanAct, initialParty, initialEnemies]);

  useEffect(() => {
    if (phase !== "intro" || directed) return;
    introTimer.current = setTimeout(() => {
      setPhase("player-turn");
    }, INTRO_DURATION_MS);
    return () => clearTimeout(introTimer.current);
  }, [phase, directed]);

  // All combatants merged for server requests
  const allCombatants = useMemo(
    () => [
      ...party.map((c) => ({ ...c, side: "player" as const })),
      ...enemies.map((c) => ({ ...c, side: "enemy" as const })),
    ],
    [party, enemies],
  );

  const buildSummary = useCallback(
    (outcome: "victory" | "defeat" | "flee"): CombatSummary => {
      return {
        outcome,
        rounds: round,
        party: party.map((c) => ({
          name: c.name,
          hp: c.hp,
          maxHp: c.maxHp,
          ko: c.hp <= 0,
          // Carried like the director's and the tactical summary do: what a battle spent is what a
          // ruleset sheet has to be told about afterwards.
          mp: c.mp,
          maxMp: c.maxMp,
          spellSlots: c.spellSlots,
          statusEffects: (c.statusEffects ?? []).map((e) => e.name),
        })),
        enemies: enemies.map((c) => ({
          name: c.name,
          defeated: c.hp <= 0,
          hp: c.hp,
          maxHp: c.maxHp,
        })),
      };
    },
    [party, enemies, round],
  );

  const activePlayer = party[activePlayerIndex] ?? null;
  const selectedSkill = activePlayer?.skills?.find((skill) => skill.id === selectedSkillId) ?? null;
  const selectedItemEffect = selectedItemName ? getCombatItemEffect(selectedItemName, combatItemEffects) : undefined;
  const selectingAllyTarget =
    (selectedAction === "skill" && combatSkillTargetsAllies(selectedSkill?.type)) ||
    (selectedAction === "item" &&
      combatItemTargetsAllies(selectedItemEffect) &&
      !combatItemTargetsEnemies(selectedItemEffect));
  const selectingEnemyTarget =
    selectedAction === "attack" ||
    (selectedAction === "skill" && combatSkillTargetsEnemies(selectedSkill?.type)) ||
    (selectedAction === "item" && combatItemTargetsEnemies(selectedItemEffect));
  const activeCombatAction =
    phase === "animating" && roundResult && animatingActionIndex >= 0
      ? (roundResult.actions[animatingActionIndex] ?? null)
      : null;
  const activeImpactTone = activeCombatAction ? getCombatImpactTone(activeCombatAction) : null;

  const combatSpriteSuggestion = useMemo(() => {
    if (phase === "victory") {
      const celebrant = activePlayer ?? party.find((member) => member.hp > 0) ?? party[0] ?? null;
      return celebrant ? { name: celebrant.name, pose: "victory" } : null;
    }

    if (phase === "defeat") {
      const fallenMember = activePlayer ?? party[0] ?? null;
      return fallenMember ? { name: fallenMember.name, pose: "hurt" } : null;
    }

    if (phase === "animating" && roundResult && animatingActionIndex >= 0) {
      if (activeCombatAction) {
        const attacker = allCombatants.find((combatant) => combatant.id === activeCombatAction.attackerId) ?? null;
        const defender = allCombatants.find((combatant) => combatant.id === activeCombatAction.defenderId) ?? null;

        if (attacker?.side === "player") {
          return { name: attacker.name, pose: activeCombatAction.skillName ? "casting" : "attack" };
        }
        if (defender?.side === "player") {
          return { name: defender.name, pose: activeCombatAction.isHeal ? "casting" : "hurt" };
        }
      }
    }

    if (activePlayer) {
      if (phase === "resolving") {
        if (selectedAction === "defend") return { name: activePlayer.name, pose: "defend" };
        if (selectedAction === "item") return { name: activePlayer.name, pose: "casting" };
        if (selectedAction === "skill") return { name: activePlayer.name, pose: "casting" };
        if (selectedAction === "attack") return { name: activePlayer.name, pose: "attack" };
      }

      if (
        phase === "skill-select" ||
        phase === "item-select" ||
        phase === "custom-action" ||
        (phase === "target-select" && selectedAction === "skill")
      ) {
        return { name: activePlayer.name, pose: "casting" };
      }

      return { name: activePlayer.name, pose: "battle_stance" };
    }

    return null;
  }, [
    activeCombatAction,
    activePlayer,
    allCombatants,
    animatingActionIndex,
    party,
    phase,
    roundResult,
    selectedAction,
  ]);

  useEffect(() => {
    onSpriteSuggestionChange?.(combatSpriteSuggestion);
    return () => {
      onSpriteSuggestionChange?.(null);
    };
  }, [combatSpriteSuggestion, onSpriteSuggestionChange]);

  const playSfx = useCallback(
    (tag: string) => {
      audioManager.playSfx(tag, assets);
    },
    [assets],
  );

  useEffect(() => {
    if (phase !== "intro" || directed) return;
    playSfx(COMBAT_SFX.start);
  }, [phase, playSfx, directed]);

  const spawnDamage = useCallback(
    (
      targetId: string,
      amount: number,
      isCritical: boolean,
      isMiss: boolean,
      reactionLabel?: string,
      isHeal = false,
    ) => {
      const id = `dmg-${++popupCounter.current}`;
      const popup: DamagePopup = { id, targetId, amount, isCritical, isMiss, reactionLabel, isHeal };
      setDamagePopups((prev) => [...prev, popup]);
      setTimeout(() => {
        setDamagePopups((prev) => prev.filter((p) => p.id !== id));
      }, DAMAGE_DISPLAY_MS);
    },
    [],
  );

  const updateCombatantHp = useCallback((id: string, newHp: number) => {
    setParty((prev) => prev.map((c) => (c.id === id ? { ...c, hp: Math.max(0, newHp) } : c)));
    setEnemies((prev) => prev.map((c) => (c.id === id ? { ...c, hp: Math.max(0, newHp) } : c)));
  }, []);

  // Apply round end — check victory/defeat
  const applyRoundEnd = useCallback(
    (updatedCombatants: Combatant[]) => {
      const updatedParty = party.map((p) => {
        const u = updatedCombatants.find((c) => c.id === p.id);
        return u
          ? {
              ...p,
              hp: u.hp,
              mp: u.mp ?? p.mp,
              maxMp: u.maxMp ?? p.maxMp,
              spellSlots: u.spellSlots ?? p.spellSlots,
              statusEffects: u.statusEffects,
              elementAura: u.elementAura,
              element: u.element,
              tactics: u.tactics,
              controller: u.controller,
              skillCooldowns: u.skillCooldowns,
              combatRound: u.combatRound,
            }
          : p;
      });
      const updatedEnemies = enemies.map((e) => {
        const u = updatedCombatants.find((c) => c.id === e.id);
        return u
          ? {
              ...e,
              hp: u.hp,
              mp: u.mp ?? e.mp,
              maxMp: u.maxMp ?? e.maxMp,
              spellSlots: u.spellSlots ?? e.spellSlots,
              statusEffects: u.statusEffects,
              elementAura: u.elementAura,
              element: u.element,
              tactics: u.tactics,
              controller: u.controller,
              skillCooldowns: u.skillCooldowns,
              combatRound: u.combatRound,
            }
          : e;
      });

      setParty(updatedParty);
      setEnemies(updatedEnemies);
      onCombatantsChange?.(updatedParty, updatedEnemies);
      setAnimatingActionIndex(-1);

      const partyAlive = updatedParty.some((c) => c.hp > 0);
      const enemiesAlive = updatedEnemies.some((c) => c.hp > 0);

      if (!enemiesAlive) {
        playSfx(COMBAT_SFX.victory);
        setPhase("victory");
        return;
      }

      if (!partyAlive) {
        playSfx(COMBAT_SFX.defeat);
        setPhase("defeat");
        return;
      }

      setRound((r) => r + 1);
      setPhase("player-turn");
      setSelectedAction(null);
      setSelectedSkillId(null);
      setSelectedItemName(null);
      setActivePlayerIndex(
        Math.max(
          0,
          updatedParty.findIndex((c) => c.hp > 0),
        ),
      );
      setQueuedOrders({});
    },
    [party, enemies, onCombatantsChange, playSfx],
  );

  const animateRoundResults = useCallback(
    (result: CombatRoundResult, updatedCombatants: Combatant[]) => {
      setPhase("animating");
      let actionIdx = 0;
      const combatantsForLog = allCombatants;

      const playNextAction = () => {
        if (actionIdx >= result.actions.length) {
          for (const tick of result.statusTicks) {
            const combatant = combatantsForLog.find((c) => c.id === tick.id);
            appendCombatLog(
              tick.expired
                ? localizeUi("ui.game.gamecombatui.log.effectFades", {
                    effect: tick.effect,
                    name: combatant?.name ?? localizeUi("ui.game.gamecombatui.log.aCombatant"),
                  })
                : localizeUi("ui.game.gamecombatui.log.affectedBy", {
                    name: combatant?.name ?? localizeUi("ui.game.gamecombatui.log.aCombatant"),
                    effect: tick.effect,
                  }),
              "status",
            );
          }
          appendCombatLog(localizeUi("ui.game.gamecombatui.log.roundEnds", { round: result.round }), "system");
          applyRoundEnd(updatedCombatants);
          return;
        }

        const action = result.actions[actionIdx]!;
        setAnimatingActionIndex(actionIdx);
        const beat = classicBeatId(result, actionIdx);
        appendCombatLog(
          formatCombatActionNarration(action, combatantsForLog),
          "action",
          action.note
            ? undefined
            : { beat, tail: classicActionTail(action, combatantsForLog, localizeUi as unknown as TFunction) },
        );

        if (action.isMiss) playSfx(COMBAT_SFX.miss);
        else if (action.isCritical) playSfx(COMBAT_SFX.criticalHit);
        else playSfx(COMBAT_SFX.hit);

        if (action.reaction) {
          spawnDamage(
            action.defenderId,
            action.finalDamage,
            action.isCritical,
            action.isMiss,
            action.reaction.reaction,
            action.isHeal ?? false,
          );
        } else {
          spawnDamage(
            action.defenderId,
            action.finalDamage,
            action.isCritical,
            action.isMiss,
            undefined,
            action.isHeal ?? false,
          );
        }

        if (!action.isMiss) updateCombatantHp(action.defenderId, action.remainingHp);

        actionIdx++;
        setTimeout(playNextAction, action.reaction ? COMBAT_REACTION_DELAY_MS : COMBAT_ACTION_DELAY_MS);
      };

      setTimeout(playNextAction, COMBAT_ACTION_START_DELAY_MS);
    },
    [allCombatants, appendCombatLog, playSfx, spawnDamage, applyRoundEnd, updateCombatantHp, localizeUi],
  );

  // Resolve a combat round on the server
  const resolveRound = useCallback(
    (playerAction: CombatPlayerAction) => {
      if (directed) {
        if (directed.canAct) directed.onAction(playerAction);
        return;
      }
      if (!activePlayer) return;
      const orders = { ...queuedOrders, [activePlayer.id]: playerAction };
      const nextManual = party.findIndex(
        (member, index) =>
          member.hp > 0 &&
          !(member.id in orders) &&
          (index === party.findIndex((c) => c.hp > 0) || member.controller === "manual"),
      );
      if (nextManual >= 0) {
        setQueuedOrders(orders);
        setActivePlayerIndex(nextManual);
        setSelectedAction(null);
        setSelectedSkillId(null);
        setSelectedItemName(null);
        setPhase("player-turn");
        return;
      }
      setPhase("resolving");

      combatRound.mutate(
        {
          chatId,
          combatants: allCombatants.filter((c) => c.hp > 0).map((c) => sanitizeCombatantForRound(c)),
          round,
          partyActions: orders,
          controlledId: activePlayer.id,
          playerAction:
            playerAction.type === "item"
              ? { ...playerAction, itemEffect: sanitizeCombatItemEffect(playerAction.itemEffect) }
              : playerAction,
          mechanics: sanitizeCombatMechanics(combatMechanics),
        },
        {
          onSuccess: (data) => {
            const result = data.result as CombatRoundResult;
            const updatedCombatants = (data.combatants as Combatant[]).map((c) => ({
              ...c,
              combatRound: result.round + 1,
            }));
            onCombatantsChange?.(
              party.map((c) => ({ ...c, ...updatedCombatants.find((u) => u.id === c.id) })),
              enemies.map((c) => ({ ...c, ...updatedCombatants.find((u) => u.id === c.id) })),
            );
            // Consume from accepted orders, never a discarded choice from an earlier failed request.
            // Only the leader has an item menu; a KO/skipped turn must not spend the queued item.
            // ponytail: legacy rounds retain separate inventory persistence; migrate them to the
            // director ledger for atomic round/item commits and idempotent persistence retries.
            for (const [actorId, order] of Object.entries(orders)) {
              if (
                order.type === "item" &&
                (order.itemEffect?.consumes !== false || order.itemEffect?.charges) &&
                result.actions.some((action) => action.attackerId === actorId && action.skillName === order.itemId)
              )
                void onInventoryItemUsed?.(order.itemId);
            }
            setRoundResult(result);
            setTurnOrder(result.initiative.map((e) => ({ id: e.id, name: e.name })));
            narrate(
              result.actions.flatMap((action, index) =>
                action.note ? [] : [classicActionBeat(action, allCombatants, classicBeatId(result, index))],
              ),
            );
            animateRoundResults(result, updatedCombatants);
          },
          onError: () => setPhase("player-turn"),
        },
      );
    },
    [
      directed,
      chatId,
      allCombatants,
      round,
      combatRound,
      combatMechanics,
      onInventoryItemUsed,
      animateRoundResults,
      activePlayer,
      queuedOrders,
      party,
      enemies,
      onCombatantsChange,
      narrate,
    ],
  );

  // A fight the game's own ruleset resolves brings its whole menu with it, so none of the Classic
  // menu, its sub-phases or its keyboard handling is reachable while this is set.
  const rulesetFight = directed?.ruleset;
  const rulesetMenu = rulesetFight ? (
    <>
      {rulesetFight.onDraw && rulesetFight.onAmmo && (
        <RulesetInHand
          view={rulesetFight.view}
          busy={rulesetFight.busy}
          onDraw={rulesetFight.onDraw}
          onAmmo={rulesetFight.onAmmo}
        />
      )}
      <RulesetCombatMenu
        view={rulesetFight.view}
        budgetLabel={rulesetFight.budgetLabel}
        defenseLabel={rulesetFight.defenseLabel}
        busy={rulesetFight.busy}
        onChoose={rulesetFight.onChoose}
        onFlee={rulesetFight.onFlee}
        onYield={rulesetFight.onYield}
      />
    </>
  ) : null;

  const actionMenu = (
    activePlayerIndex === party.findIndex((c) => c.hp > 0)
      ? ACTION_MENU
      : ACTION_MENU.filter((a) => a.id === "attack" || a.id === "skill" || a.id === "defend")
  ).filter((a) => !directed || a.id !== "custom");

  const handleActionSelect = useCallback(
    (actionId: string) => {
      if (directed && actionId === "custom") return;
      if (directed && actionId === "flee") {
        directed.onAction({ type: "flee" });
        return;
      }
      playSfx(COMBAT_SFX.menuSelect);

      if (actionId === "flee") {
        onCombatEnd("flee", buildSummary("flee"));
        return;
      }
      if (actionId === "defend") {
        setSelectedAction("defend");
        playSfx(COMBAT_SFX.defend);
        appendCombatLog(
          localizeUi("ui.game.gamecombatui.log.defends", {
            name: activePlayer?.name ?? localizeUi("ui.game.gamecombatui.log.theParty"),
          }),
          "system",
        );
        resolveRound({ type: "defend" });
        return;
      }
      if (actionId === "attack") {
        setSelectedAction("attack");
        setSelectedSkillId(null);
        setSelectedItemName(null);
        setPhase("target-select");
        return;
      }
      if (actionId === "skill") {
        setSelectedAction("skill");
        setSelectedSkillId(null);
        setSelectedItemName(null);
        setPhase("skill-select");
        return;
      }
      if (actionId === "item") {
        setSelectedAction("item");
        setSelectedSkillId(null);
        setSelectedItemName(null);
        setPhase("item-select");
        return;
      }
      if (actionId === "custom") {
        setSelectedAction("custom");
        setSelectedSkillId(null);
        setSelectedItemName(null);
        setPhase("custom-action");
        return;
      }
    },
    [directed, activePlayer?.name, appendCombatLog, playSfx, onCombatEnd, resolveRound, buildSummary, localizeUi],
  );

  const submitCustomInstruction = useCallback(() => {
    const instruction = customInstruction.trim();
    if (!instruction || !onCustomInstruction) return;
    playSfx(COMBAT_SFX.menuSelect);
    setSelectedAction("custom");
    setCustomInstruction("");
    setCustomInstructionPending(true);
    setCustomInstructionSawStreaming(false);
    setPhase("resolving");
    onCustomInstruction(instruction);
  }, [customInstruction, onCustomInstruction, playSfx]);

  useEffect(() => {
    if (!customInstructionPending) return;
    if (isStreaming) {
      setCustomInstructionSawStreaming(true);
      return;
    }
    if (!customInstructionSawStreaming) return;
    setCustomInstructionPending(false);
    setCustomInstructionSawStreaming(false);
    setSelectedAction(null);
    setSelectedItemName(null);
    setPhase("player-turn");
  }, [isStreaming, customInstructionPending, customInstructionSawStreaming]);

  const handleItemSelect = useCallback(
    (itemName: string) => {
      const normalizedItemName = itemName.trim();
      if (!activePlayer || !normalizedItemName) return;
      playSfx(COMBAT_SFX.item);
      setSelectedAction("item");
      setSelectedSkillId(null);
      setSelectedItemName(normalizedItemName);
      const itemEffect = getCombatItemEffect(normalizedItemName, combatItemEffects);
      if (combatItemTargetsEnemies(itemEffect) || (itemEffect?.target === "ally" && party.length > 1)) {
        setPhase("target-select");
        return;
      }
      const targetId = itemEffect?.target === "ally" ? party.find((member) => member.hp > 0)?.id : activePlayer.id;
      resolveRound({ type: "item", itemId: normalizedItemName, targetId, itemEffect });
    },
    [activePlayer, combatItemEffects, party, playSfx, resolveRound],
  );

  const handleTargetSelect = useCallback(
    (targetId: string) => {
      playSfx(
        selectedAction === "skill" ? COMBAT_SFX.magic : selectedAction === "item" ? COMBAT_SFX.item : COMBAT_SFX.attack,
      );
      const action: CombatPlayerAction =
        selectedAction === "skill" && selectedSkillId
          ? { type: "skill", skillId: selectedSkillId, targetId }
          : selectedAction === "item" && selectedItemName
            ? {
                type: "item",
                itemId: selectedItemName,
                targetId,
                itemEffect: selectedItemEffect,
              }
            : { type: "attack", targetId };
      resolveRound(action);
    },
    [selectedAction, selectedItemEffect, selectedItemName, selectedSkillId, playSfx, resolveRound],
  );

  const spendsShown = rulesetFight?.view.spends;
  const aiControls = (
    <>
      {spendsShown && rulesetFight?.onSpends && (
        <RulesetSpendToggle
          choose={spendsShown.choose}
          locked={rulesetFight.busy}
          onChange={rulesetFight.onSpends}
          className="px-3 py-1"
        />
      )}
      <CombatAiControls
        // In a shared room's ruleset fight only the viewer's own are offered, as on a board.
        party={
          rulesetFight?.view.yours ? party.filter((member) => rulesetFight.view.yours!.includes(member.id)) : party
        }
        defaultController="ai"
        // A ruleset fight has no queued orders and lets anybody be handed over at any point, so the
        // only thing that locks the toggle is a step already on its way to the server.
        locked={rulesetFight ? rulesetFight.busy : phase !== "player-turn" || Object.keys(queuedOrders).length > 0}
        onChange={(id, controller) => {
          if (directed) {
            directed.onControl(id, controller);
            return;
          }
          const updated = party.map((c) => (c.id === id ? { ...c, controller } : c));
          setParty(updated);
          onCombatantsChange?.(updated, enemies);
        }}
        onOrders={directed?.onOrders}
      />
    </>
  );

  // Keyboard navigation for action menu
  useEffect(() => {
    // The ruleset's own menu is a list of ordinary buttons, reached with Tab, so the Classic
    // menu's arrow keys must not also be sending Classic actions the fight would refuse.
    if (phase !== "player-turn" || rulesetFight) return;

    const handleKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest(
          "input, select, [role='combobox'], textarea, summary, [data-chat-floating-panel], [role='dialog']",
        )
      )
        return;
      if (e.key === "ArrowUp" || e.key === "w") {
        e.preventDefault();
        setActionMenuIndex((i) => (i - 1 + actionMenu.length) % actionMenu.length);
        playSfx(COMBAT_SFX.menuHover);
      } else if (e.key === "ArrowDown" || e.key === "s") {
        e.preventDefault();
        setActionMenuIndex((i) => (i + 1) % actionMenu.length);
        playSfx(COMBAT_SFX.menuHover);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleActionSelect(actionMenu[actionMenuIndex % actionMenu.length]!.id);
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [phase, actionMenuIndex, handleActionSelect, playSfx, actionMenu, rulesetFight]);

  // Keyboard parity for tablets / external keyboards: Escape dismisses the drawer, like its close button and a tap on
  // its backdrop. The backdrop is the press outside, and the drawer never closed on Back.
  const drawerRef = useRef<HTMLDivElement | null>(null);
  useDismiss(drawerRef, !!openDrawer, () => setOpenDrawer(null), { outsideClick: false, back: false });

  // Render

  if (isMobile) {
    return (
      <div className="absolute inset-0 z-30 flex h-full flex-col overflow-hidden">
        {/* Impact flash overlay */}
        {activeImpactTone && activeImpactTone !== "miss" && (
          <div
            key={`${animatingActionIndex}-${activeImpactTone}-mobile`}
            className={cn(
              "pointer-events-none absolute inset-0 z-20",
              activeImpactTone === "critical" && "game-combat-impact-flash game-combat-impact-flash--critical",
              activeImpactTone === "reaction" && "game-combat-impact-flash game-combat-impact-flash--reaction",
              activeImpactTone === "hit" && "game-combat-impact-flash",
              activeImpactTone === "heal" && "game-combat-impact-flash game-combat-impact-flash--heal",
            )}
          />
        )}

        {phase === "intro" && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 animate-in fade-in duration-300">
            <div className="flex flex-col items-center gap-3 px-6 text-center animate-in zoom-in-50 duration-500">
              <Sword className="h-9 w-9 text-red-400" />
              <AnimatedText
                html={localizeUi("game.combat.banner.battleStart")}
                className="text-xl font-bold tracking-wide text-white"
              />
              <span className="text-xs text-white/60">{enemies.map((e) => e.name).join(", ")}</span>
            </div>
          </div>
        )}

        {/* Middle: touch battle stage */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {phase === "animating" && roundResult && animatingActionIndex >= 0 && (
            <div
              data-game-section="combat-banner"
              className={cn(
                GAME_SECTION_CLASS,
                "pointer-events-none absolute inset-x-2 top-2 z-10 rounded-lg border border-white/10 bg-black/75 px-3 py-2 backdrop-blur-md",
              )}
            >
              <ActionNarration
                action={roundResult.actions[animatingActionIndex]!}
                allCombatants={allCombatants}
                told={narrated.get(classicBeatId(roundResult, animatingActionIndex))}
              />
            </div>
          )}
          {directedBlow && phase !== "resolving" && (
            // A phone keeps the log in a drawer, so a directed fight's newest blow is shown at the foot of the
            // stage, clear of the floating buttons along its top.
            <div
              data-game-section="combat-banner"
              className={cn(
                GAME_SECTION_CLASS,
                "pointer-events-none absolute inset-x-2 z-10 rounded-lg border border-white/10 bg-black/75 px-3 py-2 text-sm leading-snug text-white/85 backdrop-blur-md",
                blowAtTop ? "top-2" : "bottom-2",
              )}
            >
              <CombatLogLine
                entry={directedBlow}
                told={directedBlow.beat ? narrated.get(directedBlow.beat) : undefined}
              />
            </div>
          )}
          {phase === "resolving" && !directed?.paused && (
            <div
              data-game-section="combat-banner"
              className={cn(
                GAME_SECTION_CLASS,
                "absolute inset-x-2 top-2 z-10 flex items-center gap-2 rounded-lg border border-white/10 bg-black/75 px-3 py-2 text-xs text-white/70 backdrop-blur-md",
              )}
            >
              <Spinner size="sm" className="text-white" />
              {selectedAction === "custom"
                ? localizeUi("ui.game.gamecombatui.theGameMasterIsAdjudicatingYourManeuver")
                : localizeUi("ui.game.gamecombatui.resolvingActions")}
            </div>
          )}

          <div
            ref={stageRef}
            // Both rows are sized to their cards, foes at the top and the party at the foot: WebKit squeezed the
            // party's auto row to 34 px beside a 1fr row, which cut it off at the avatars (game panel 6, M3).
            className={cn(
              "relative z-0 grid min-h-0 flex-1 grid-rows-[auto_max-content] content-between overflow-y-auto overflow-x-hidden px-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              // A crowded stage (more than four on a side) spends its height on cards, not spacing.
              crowdedStage ? "gap-y-2 py-1" : "gap-y-[clamp(1.25rem,5svh,2.5rem)] py-[clamp(0.5rem,2svh,1rem)]",
            )}
          >
            <div
              className={cn(
                // A scroll box's automatic minimum height is 0: hold it to its cards.
                "min-h-min overflow-x-auto overflow-y-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                // Clear of the floating buttons over the stage's top (about 44px).
                crowdedStage ? "pt-11" : "pt-[clamp(2.75rem,9svh,4rem)]",
              )}
            >
              <div
                className={cn(
                  "items-start justify-center gap-x-[clamp(0.25rem,1.5vw,0.5rem)]",
                  // More than four to a side on a phone: lines of three rather than one line off the edge.
                  enemies.length > 4
                    ? "grid w-full grid-cols-3 justify-items-center gap-y-2"
                    : "flex w-max min-w-full flex-nowrap",
                )}
              >
                {enemies.map((enemy) => (
                  <div
                    key={`stage-${enemy.id}`}
                    className="relative flex flex-col items-center"
                    data-row={enemy.marinara?.row}
                  >
                    <CombatantCard
                      elements={elements}
                      combatant={enemy}
                      side="enemy"
                      isTargetable={phase === "target-select" && selectingEnemyTarget}
                      isActive={turnOrder[0]?.id === enemy.id && phase === "animating"}
                      onSelect={() => handleTargetSelect(enemy.id)}
                      damagePopups={damagePopups.filter((p) => p.targetId === enemy.id)}
                      sideCount={enemies.length > 4 ? 3 : enemies.length}
                      lines={(enemies.length > 4 ? 2 : 1) + (party.length > 4 ? 2 : 1)}
                      compact
                    />
                    {enemy.marinara?.row === "back" && (
                      <span className="pointer-events-none absolute right-1 top-1 z-10 rounded bg-black/60 px-1 text-[0.5rem] uppercase tracking-wide text-white/70">
                        {localizeUi("game.combat.marinara.row.back")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div
              className={cn(
                "min-h-min shrink-0 overflow-x-auto overflow-y-visible [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                crowdedStage ? "pb-1" : "pb-[clamp(0.75rem,3svh,1.5rem)]",
              )}
            >
              <div
                className={cn(
                  "items-end justify-center gap-x-[clamp(0.25rem,1.5vw,0.5rem)]",
                  // More than four to a side on a phone: lines of three rather than one line off the edge.
                  party.length > 4
                    ? "grid w-full grid-cols-3 justify-items-center gap-y-2"
                    : "flex w-max min-w-full flex-nowrap",
                )}
              >
                {party.map((member, i) => (
                  <div
                    key={`stage-${member.id}`}
                    className="relative flex flex-col items-center"
                    data-row={member.marinara?.row}
                  >
                    <CombatantCard
                      elements={elements}
                      combatant={member}
                      side="player"
                      isTargetable={phase === "target-select" && selectingAllyTarget}
                      isActive={
                        (phase === "player-turn" && i === activePlayerIndex) ||
                        (turnOrder[0]?.id === member.id && phase === "animating")
                      }
                      onSelect={
                        phase === "target-select" && selectingAllyTarget
                          ? () => handleTargetSelect(member.id)
                          : undefined
                      }
                      damagePopups={damagePopups.filter((p) => p.targetId === member.id)}
                      sideCount={party.length > 4 ? 3 : party.length}
                      lines={(enemies.length > 4 ? 2 : 1) + (party.length > 4 ? 2 : 1)}
                      compact
                    />
                    {member.marinara?.row === "back" && (
                      <span className="pointer-events-none absolute right-1 top-1 z-10 rounded bg-black/60 px-1 text-[0.5rem] uppercase tracking-wide text-white/70">
                        {localizeUi("game.combat.marinara.row.back")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Victory / defeat overlays — full-screen on mobile, not buried in the bottom sheet */}
          {phase === "victory" && (
            <div className="absolute inset-0 z-50 flex flex-col items-center overflow-y-auto bg-black/85 px-6 py-6 text-center animate-in fade-in duration-500">
              {/* my-auto centers a short screen; a long list of spoils starts at the top, where it can be scrolled. */}
              <div className="my-auto flex w-full flex-col items-center gap-4">
                <Trophy className="h-12 w-12 text-amber-400" />
                <AnimatedText
                  html={`{bounce:${localizeUi("game.combat.banner.victory")}}`}
                  className="text-2xl font-bold text-amber-200"
                />
                <CombatSpoils spoils={directed?.spoils} />
                <button
                  onClick={() => onCombatEnd("victory", buildSummary("victory"))}
                  className="rounded-lg bg-amber-500/20 px-6 py-2.5 text-sm font-semibold text-amber-200 ring-1 ring-amber-400/30 transition-colors hover:bg-amber-500/30"
                >
                  {localizeUi("ui.noodle.wizardfooter.continue")}
                </button>
              </div>
            </div>
          )}
          {phase === "defeat" && (
            <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/85 px-6 text-center animate-in fade-in duration-500">
              <SkullIcon className="h-12 w-12 text-red-400" />
              <AnimatedText
                html={`{shake:${localizeUi("game.combat.banner.defeat")}}`}
                className="text-2xl font-bold text-red-200"
              />
              <AnimatedText
                html={`{pulse:${localizeUi("game.combat.banner.partyFallen")}}`}
                className="text-xs text-white/55"
              />
              <button
                onClick={() => onCombatEnd("defeat", buildSummary("defeat"))}
                className="rounded-lg bg-red-500/20 px-6 py-2.5 text-sm font-semibold text-red-200 ring-1 ring-red-400/30 transition-colors hover:bg-red-500/30"
              >
                {localizeUi("ui.noodle.wizardfooter.continue")}
              </button>
            </div>
          )}
        </div>

        {activeMobileCombatDialogue && phase !== "intro" && phase !== "victory" && phase !== "defeat" && (
          <div className="relative z-30 shrink-0 px-2 pb-2">
            <button
              type="button"
              onClick={showNextMobileCombatDialogue}
              className={cn(
                "game-combat-action-bark mx-auto block max-h-[18svh] w-full overflow-y-auto rounded-xl border px-3 py-2 text-left shadow-lg backdrop-blur-md animate-party-slide-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50",
                activeMobileCombatDialogueIsEnemy
                  ? "border-red-300/25 bg-red-950/70 text-red-50/90"
                  : "border-sky-300/25 bg-sky-950/70 text-sky-50/90",
                isShoutedCombatDialogue(activeMobileCombatDialogue) && "game-combat-action-bark--shout",
              )}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "truncate text-[0.68rem] font-bold",
                    activeMobileCombatDialogueIsEnemy ? "text-red-200" : "text-sky-200",
                  )}
                >
                  {activeMobileCombatDialogue.character}
                </span>
                {activeMobileCombatDialogue.expression && (
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[0.5rem] font-semibold uppercase tracking-wide text-white/55">
                    {activeMobileCombatDialogue.expression}
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "mt-0.5 break-words text-xs leading-relaxed [overflow-wrap:anywhere]",
                  activeMobileCombatDialogue.type === "thought" && "italic opacity-80",
                  activeMobileCombatDialogue.type === "whisper" && "italic",
                )}
              >
                {activeMobileCombatDialogue.content}
              </p>
            </button>
          </div>
        )}

        {/* Bottom action sheet — sticky, always shows current player + active phase content */}
        <div
          data-game-section="combat-sheet"
          className={cn(
            GAME_SECTION_CLASS,
            "relative z-30 shrink-0 border-t border-white/10 bg-gradient-to-t from-black/95 to-black/85 pb-(--mari-bottom-clearance) backdrop-blur-md",
          )}
        >
          {/* Drawer toggle bar */}
          <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/5 px-1.5 py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {combatControlsSlot && <div className="flex shrink-0 items-center gap-1">{combatControlsSlot}</div>}
            <button
              type="button"
              onClick={() => setOpenDrawer((d) => (d === "party" ? null : "party"))}
              className={cn(
                "shrink-0 rounded border px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide",
                openDrawer === "party"
                  ? "border-blue-400/40 bg-blue-500/15 text-blue-100"
                  : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10",
              )}
            >
              {localizeUi("ui.game.gamecombatui.party")}
            </button>
            {combatMechanics.length > 0 && (
              <button
                type="button"
                onClick={() => setOpenDrawer((d) => (d === "mechanics" ? null : "mechanics"))}
                className={cn(
                  "shrink-0 rounded border px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide",
                  openDrawer === "mechanics"
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-100"
                    : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10",
                )}
              >
                {localizeUi("ui.game.gamecombatui.mech")} {combatMechanics.length}
              </button>
            )}
            {visibleCombatDialogue.length > 0 && (
              <button
                type="button"
                onClick={() => setOpenDrawer((d) => (d === "cues" ? null : "cues"))}
                className={cn(
                  "shrink-0 rounded border px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide",
                  openDrawer === "cues"
                    ? "border-sky-400/40 bg-sky-500/15 text-sky-100"
                    : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10",
                )}
              >
                {localizeUi("ui.game.gamecombatui.cues")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpenDrawer((d) => (d === "log" ? null : "log"))}
              className={cn(
                "shrink-0 rounded border px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-wide",
                openDrawer === "log"
                  ? "border-white/30 bg-white/15 text-white"
                  : "border-white/10 bg-white/5 text-white/55 hover:bg-white/10",
              )}
            >
              {localizeUi("ui.game.gamecombatui.log")}
            </button>
            {turnOrder.length > 0 && (
              <span className="ml-auto shrink-0 truncate rounded bg-white/5 px-2 py-1 text-[0.55rem] font-semibold uppercase tracking-wide text-white/45">
                {localizeUi("ui.game.gamecombatui.next")} {turnOrder[0]?.name ?? "—"}
              </span>
            )}
          </div>

          {/* Active player mini bar (shown when an action is required) */}
          {activePlayer &&
            (phase === "player-turn" ||
              phase === "skill-select" ||
              phase === "item-select" ||
              phase === "custom-action" ||
              phase === "target-select") && (
              <div className="flex shrink-0 items-center gap-2 border-b border-white/5 px-3 py-1.5">
                <div className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/40">
                  <CombatantSpriteVisual
                    combatant={activePlayer}
                    imageClassName="h-full w-full object-cover"
                    textClassName="text-[0.65rem] font-bold"
                    emojiClassName="text-base leading-none"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-white">{activePlayer.name}</div>
                  <div className="text-[0.55rem] tabular-nums text-white/45">
                    {localizeUi("ui.game.gamecharactersheet.hp")} {activePlayer.hp}/{activePlayer.maxHp}
                    {activePlayer.marinara
                      ? [
                          " · ",
                          localizeUi("game.combat.marinara.stamina", {
                            amount: activePlayer.marinara.stamina,
                            max: activePlayer.marinara.maxStamina,
                          }),
                        ].join("")
                      : ""}
                    {activePlayer.maxMp
                      ? localizeUi("ui.game.gamecombatui.mpValue1Value2", {
                          value1: activePlayer.mp ?? 0,
                          value2: activePlayer.maxMp,
                        })
                      : ""}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-center gap-0.5 text-center">
                  <span className="min-w-[4.25rem] rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[0.5rem] font-semibold uppercase tracking-wide text-white/45">
                    {localizeUi("ui.game.gamecombatui.round")} {round}
                  </span>
                  <span className="min-w-[4.25rem] rounded bg-amber-500/20 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-amber-200">
                    {localizeUi("ui.game.gamecombatui.yourTurn")}
                  </span>
                </div>
              </div>
            )}

          {aiControls}
          {/* Phase-specific content — bounded so the action sheet never grows past ~half the screen */}
          <div className="max-h-[42svh] overflow-y-auto">
            {phase === "player-turn" && rulesetMenu}
            {phase === "player-turn" && activePlayer && !rulesetFight && (
              <div className="grid grid-cols-3 gap-1.5 p-2">
                {actionMenu.map((action, i) => (
                  <button
                    key={action.id}
                    onClick={() => {
                      setActionMenuIndex(i);
                      handleActionSelect(action.id);
                    }}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-[0.65rem] font-medium transition-all duration-150",
                      actionMenuIndex === i
                        ? "border-[var(--primary)]/50 bg-[var(--primary)]/20 text-white"
                        : "border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <action.icon size={16} className={action.color} />
                    {localizeUi(action.label)}
                  </button>
                ))}
              </div>
            )}

            {phase === "skill-select" && activePlayer && (
              <div className="flex flex-col gap-2 p-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={13} className="text-blue-400" />
                  <div className="text-[0.65rem] text-white/60">
                    {localizeUi("ui.game.gamecombatui.pickASkillThenATargetGreyedOutNot")}
                  </div>
                </div>
                {activePlayer.skills && activePlayer.skills.some((skill) => !skill.reaction) ? (
                  <div className="grid grid-cols-1 gap-1.5">
                    {activePlayer.skills
                      .filter((s) => !s.reaction)
                      .map((skill) => {
                        const insufficientMp =
                          // A Classic Marinara skill says itself why it can't be used now (cost, cooldown, once a fight).
                          !!skill.unavailable ||
                          (activePlayer.skillCooldowns?.[skill.id] ?? 0) > 0 ||
                          (skill.slotLevel
                            ? (activePlayer.spellSlots?.[String(skill.slotLevel)] ?? 0) <= 0
                            : (activePlayer.mp ?? 0) < skill.mpCost);
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            disabled={insufficientMp}
                            onClick={() => {
                              // A Classic skill on the user, the whole party or every foe has no one to
                              // pick, so it goes at once.
                              if (skill.aims === "self" || skill.aims === "party" || skill.aims === "all-enemies") {
                                playSfx(COMBAT_SFX.magic);
                                resolveRound({ type: "skill", skillId: skill.id, targetId: activePlayer.id });
                                return;
                              }
                              setSelectedAction("skill");
                              setSelectedSkillId(skill.id);
                              setSelectedItemName(null);
                              setPhase("target-select");
                            }}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all",
                              insufficientMp
                                ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                                : "border-blue-400/20 bg-blue-500/10 text-white/85 hover:border-blue-400/40 hover:bg-blue-500/15",
                            )}
                          >
                            <span className="min-w-0 truncate font-semibold text-white/90">{skill.name}</span>
                            <span className="shrink-0 text-[0.6rem] tabular-nums text-white/45">
                              {[
                                localizeUi(combatSkillTypeLabelKey(skill.type)),
                                marinaraSkillEstimateLabel(skill, localizeUi),
                                skillCostLabel(skill, localizeUi),
                                skill.readyIn
                                  ? localizeUi("game.combat.marinara.readyIn", { turns: skill.readyIn })
                                  : null,
                                skill.unavailable === "row" ? localizeUi("game.combat.marinara.frontRowOnly") : null,
                                skill.unavailable === "immune"
                                  ? localizeUi("game.combat.marinara.noneCanBeAffected")
                                  : null,
                                skill.unavailable === "companion"
                                  ? localizeUi("game.combat.marinara.needsCompanion")
                                  : null,
                                skill.unavailable === "unchanneled"
                                  ? localizeUi("game.combat.marinara.channelFirst")
                                  : null,
                                skill.takesAction && !skill.unavailable
                                  ? localizeUi("game.combat.marinara.bonusSpent")
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/45">
                    {localizeUi("ui.game.gamecombatui.noCombatSkillsAreAvailableForThisCombatant")}
                  </div>
                )}
                <button
                  onClick={() => {
                    setPhase("player-turn");
                    setSelectedAction(null);
                    setSelectedSkillId(null);
                    setSelectedItemName(null);
                  }}
                  className="self-start rounded border border-white/15 px-2 py-0.5 text-[0.65rem] text-white/60 hover:bg-white/10 hover:text-white"
                >
                  {localizeUi("ui.noodle.noodlerframe.back")}
                </button>
              </div>
            )}

            {phase === "item-select" && activePlayer && (
              <div className="flex flex-col gap-2 p-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Backpack size={13} className="text-green-400" />
                    <span className="text-[0.65rem] text-white/60">
                      {localizeUi("ui.game.gamecombatui.pickAnItemToUseThisTurn")}
                    </span>
                  </div>
                  {onOpenInventory && (
                    <button
                      type="button"
                      onClick={onOpenInventory}
                      className="rounded border border-white/15 px-2 py-0.5 text-[0.6rem] text-white/60 hover:bg-white/10 hover:text-white"
                    >
                      {localizeUi("ui.game.gamecombatui.fullInventory")}
                    </button>
                  )}
                </div>
                {inventoryItems.length > 0 ? (
                  <div className="grid grid-cols-1 gap-1.5">
                    {inventoryItems.map((item) => {
                      const itemEffect = getCombatItemEffect(item.name, combatItemEffects);
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => handleItemSelect(item.name)}
                          className="rounded-lg border border-green-400/20 bg-green-500/10 px-3 py-2 text-left text-xs text-white/85 transition-all hover:border-green-400/40 hover:bg-green-500/15"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 flex-1 whitespace-normal break-words font-semibold leading-tight text-white/90 [overflow-wrap:anywhere]">
                              {item.name}
                            </span>
                            {item.quantity > 1 && (
                              <span className="shrink-0 rounded-full bg-white/10 px-1.5 text-[0.55rem] tabular-nums text-white/60">
                                {localizeUi("ui.panels.imagedimensionrow.x")}
                                {item.quantity}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[0.6rem] text-white/45">
                            {itemEffect?.description || localizeUi("ui.game.gamecombatui.useOnActiveMember")}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/45">
                    {localizeUi("ui.game.gamecombatui.noItemsAreAvailableInYourInventory")}
                  </div>
                )}
                <button
                  onClick={() => {
                    setPhase("player-turn");
                    setSelectedAction(null);
                    setSelectedSkillId(null);
                    setSelectedItemName(null);
                  }}
                  className="self-start rounded border border-white/15 px-2 py-0.5 text-[0.65rem] text-white/60 hover:bg-white/10 hover:text-white"
                >
                  {localizeUi("ui.noodle.noodlerframe.back")}
                </button>
              </div>
            )}

            {phase === "custom-action" && activePlayer && (
              <div className="flex flex-col gap-2 p-2">
                <div className="flex items-center gap-2">
                  <Zap size={13} className="text-violet-300" />
                  <span className="text-[0.65rem] text-white/60">
                    {localizeUi("ui.game.gamecombatui.describeWhatYouAttemptTheGmResolvesIt")}
                  </span>
                </div>
                <textarea
                  value={customInstruction}
                  onChange={(event) => setCustomInstruction(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setPhase("player-turn");
                      setSelectedAction(null);
                      setSelectedItemName(null);
                      setCustomInstruction("");
                    }
                    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                      event.preventDefault();
                      submitCustomInstruction();
                    }
                  }}
                  className="min-h-20 w-full resize-none rounded-lg border border-violet-300/20 bg-violet-500/10 px-2.5 py-2 text-sm leading-relaxed text-white/85 outline-none transition-colors placeholder:text-white/35 focus:border-violet-300/45"
                  placeholder={localizeUi("ui.game.gamecombatui.iKickSandIntoTheRuinGuardSCracked")}
                  autoFocus
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={submitCustomInstruction}
                    disabled={!customInstruction.trim() || !onCustomInstruction}
                    className="rounded-lg border border-violet-300/25 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {localizeUi("ui.game.gamecombatui.askGm")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhase("player-turn");
                      setSelectedAction(null);
                      setSelectedItemName(null);
                      setCustomInstruction("");
                    }}
                    className="rounded border border-white/15 px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                  >
                    {localizeUi("ui.noodle.noodlerframe.back")}
                  </button>
                </div>
              </div>
            )}

            {phase === "target-select" && (
              <div className="flex flex-col gap-2 px-3 py-2">
                <div className="flex items-start gap-2">
                  <Zap size={13} className="mt-0.5 shrink-0 text-amber-400" />
                  <AnimatedText
                    html={
                      selectedAction === "skill" && selectedSkill
                        ? localizeUi(
                            selectingAllyTarget
                              ? "ui.game.gamecombatui.tapMemberFor"
                              : "ui.game.gamecombatui.tapTargetFor",
                            { name: selectedSkill.name },
                          )
                        : selectedAction === "item" && selectedItemName
                          ? localizeUi(
                              selectingAllyTarget
                                ? "ui.game.gamecombatui.tapMemberFor"
                                : "ui.game.gamecombatui.tapTargetFor",
                              { name: selectedItemName },
                            )
                          : localizeUi("ui.game.gamecombatui.tapTarget")
                    }
                    className="min-w-0 break-words text-xs text-amber-200 [overflow-wrap:anywhere]"
                  />
                </div>
                {selectingAllyTarget && (
                  <div className="grid grid-cols-1 gap-1.5">
                    {party.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        disabled={member.hp <= 0}
                        onClick={() => handleTargetSelect(member.id)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs",
                          member.hp <= 0
                            ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                            : "border-blue-400/30 bg-blue-500/10 text-white/85 hover:bg-blue-500/15",
                        )}
                      >
                        <span className="min-w-0 truncate font-semibold">{member.name}</span>
                        <span className="shrink-0 text-[0.6rem] tabular-nums text-white/55">
                          {localizeUi("ui.game.gamecharactersheet.hp")} {member.hp}/{member.maxHp}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {selectingEnemyTarget && (
                  <div className="grid grid-cols-1 gap-1.5">
                    {enemies.map((enemy) => (
                      <button
                        key={enemy.id}
                        type="button"
                        disabled={enemy.hp <= 0}
                        onClick={() => handleTargetSelect(enemy.id)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs",
                          enemy.hp <= 0
                            ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                            : "border-amber-400/30 bg-amber-500/10 text-white/85 hover:bg-amber-500/15",
                        )}
                      >
                        <span className="min-w-0 truncate font-semibold">{enemy.name}</span>
                        <span className="shrink-0 text-[0.6rem] tabular-nums text-white/55">
                          {localizeUi("ui.game.gamecharactersheet.hp")} {enemy.hp}/{enemy.maxHp}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => {
                    setPhase(
                      selectedAction === "skill"
                        ? "skill-select"
                        : selectedAction === "item"
                          ? "item-select"
                          : "player-turn",
                    );
                    if (selectedAction !== "skill" && selectedAction !== "item") {
                      setSelectedAction(null);
                      setSelectedSkillId(null);
                      setSelectedItemName(null);
                    }
                  }}
                  className="self-start rounded border border-white/15 px-2 py-0.5 text-[0.65rem] text-white/60 hover:bg-white/10 hover:text-white"
                >
                  {localizeUi("ui.noodle.noodlerframe.back")}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Slide-up drawer */}
        {openDrawer && (
          <div
            ref={drawerRef}
            className="absolute inset-0 z-40 flex flex-col bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setOpenDrawer(null)}
          >
            <div className="mt-auto" />
            <div
              data-game-section="combat-drawer"
              className={cn(
                GAME_SECTION_CLASS,
                "relative max-h-[60svh] min-h-[20svh] overflow-y-auto rounded-t-xl border-t border-white/10 bg-gradient-to-t from-black/95 to-black/90 px-3 pt-3 pb-[calc(0.75rem+var(--mari-bottom-clearance))] animate-in slide-in-from-bottom-4 duration-200",
              )}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between">
                <div className="text-[0.65rem] font-semibold uppercase tracking-wide text-white/65">
                  {openDrawer === "party" && localizeUi("ui.game.gamecombatui.party")}
                  {openDrawer === "mechanics" && localizeUi("ui.game.gamecombatui.bossMechanics")}
                  {openDrawer === "cues" && localizeUi("ui.game.gamecombatui.drawerDialogue")}
                  {openDrawer === "log" && localizeUi("ui.game.gamecombatui.combatLog")}
                </div>
                <button
                  type="button"
                  onClick={() => setOpenDrawer(null)}
                  className="rounded p-1 text-white/55 hover:bg-white/10 hover:text-white"
                  aria-label={localizeUi("ui.game.gamecombatui.closeDrawer")}
                >
                  <X size={14} />
                </button>
              </div>
              {openDrawer === "party" && (
                <div className="grid grid-cols-2 gap-2">
                  {party.map((member, i) => (
                    <CombatantCard
                      elements={elements}
                      key={member.id}
                      combatant={member}
                      side="player"
                      isTargetable={phase === "target-select" && selectingAllyTarget}
                      isActive={
                        (phase === "player-turn" && i === activePlayerIndex) ||
                        (turnOrder[0]?.id === member.id && phase === "animating")
                      }
                      onSelect={
                        phase === "target-select" && selectingAllyTarget
                          ? () => {
                              handleTargetSelect(member.id);
                              setOpenDrawer(null);
                            }
                          : undefined
                      }
                      damagePopups={damagePopups.filter((p) => p.targetId === member.id)}
                    />
                  ))}
                </div>
              )}
              {openDrawer === "mechanics" && <CombatMechanicsPanel mechanics={combatMechanics} round={round} />}
              {openDrawer === "cues" && (
                <CombatDialoguePanel
                  lines={visibleCombatDialogue}
                  voiceableSpeakers={voicedCombatSpeakerSet}
                  voiceControls={combatVoiceControls}
                />
              )}
              {openDrawer === "log" && (
                <div className="space-y-1 pr-1">
                  {combatLogEntries.length === 0 ? (
                    <div className="rounded border border-white/10 bg-white/5 px-2 py-1.5 text-[0.65rem] text-white/45">
                      {localizeUi("ui.game.gamecombatui.noCombatEventsRecordedYet")}
                    </div>
                  ) : (
                    combatLogEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className={cn(
                          "min-w-0 break-words rounded border px-2 py-1 text-xs leading-relaxed [overflow-wrap:anywhere]",
                          entry.tone === "system" && "border-white/5 bg-white/[0.03] text-white/55",
                          entry.tone === "status" && "border-amber-300/10 bg-amber-500/8 text-amber-100/75",
                          (!entry.tone || entry.tone === "action") && "border-white/5 bg-black/20 text-white/75",
                        )}
                      >
                        <CombatLogLine entry={entry} told={entry.beat ? narrated.get(entry.beat) : undefined} />
                      </div>
                    ))
                  )}
                  <div ref={combatLogEndRef} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-30 flex min-h-0 flex-col overflow-hidden">
      {/* Battle scene */}
      <div
        className={cn(
          // The enemy row keeps its cards' height and the scene scrolls, rather than the cards spilling over the party when the menu below grows.
          "relative grid min-h-0 flex-1 gap-y-[clamp(0.25rem,2svh,1.25rem)] overflow-y-auto overflow-x-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          // An east-west stage fills the scene and sizes its cards to it, so it never grows the row.
          eastWest ? "grid-rows-[minmax(0,1fr)]" : "grid-rows-[minmax(min-content,1fr)_auto]",
          activeImpactTone === "critical" && "game-combat-scene--critical",
          activeImpactTone === "hit" && "game-combat-scene--hit",
          activeImpactTone === "reaction" && "game-combat-scene--reaction",
        )}
      >
        {activeImpactTone && activeImpactTone !== "miss" && (
          <div
            key={`${animatingActionIndex}-${activeImpactTone}`}
            className={cn(
              "pointer-events-none absolute inset-0 z-20",
              activeImpactTone === "critical" && "game-combat-impact-flash game-combat-impact-flash--critical",
              activeImpactTone === "reaction" && "game-combat-impact-flash game-combat-impact-flash--reaction",
              activeImpactTone === "hit" && "game-combat-impact-flash",
              activeImpactTone === "heal" && "game-combat-impact-flash game-combat-impact-flash--heal",
            )}
          />
        )}

        {phase === "intro" && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 animate-in fade-in duration-300">
            <div className="flex flex-col items-center gap-3 animate-in zoom-in-50 duration-500">
              <Sword className="h-10 w-10 text-red-400" />
              <AnimatedText
                html={localizeUi("game.combat.banner.battleStart")}
                className="text-xl font-bold tracking-wide text-white"
              />
              <span className="text-sm text-white/60">{enemies.map((e) => e.name).join(", ")}</span>
            </div>
          </div>
        )}

        {eastWest ? (
          // Classic Marinara: an east-west stage, foes on the left and the party on the right, each
          // side's front row the column nearer the other side; a row of more than three takes two
          // columns.
          <div
            ref={eastWestStageRef}
            className="relative flex h-full min-h-0 w-full flex-nowrap items-stretch justify-evenly gap-12 overflow-visible px-3 pb-[clamp(0.25rem,1.5svh,0.75rem)] pt-10 sm:px-6"
          >
            {(["enemy", "player"] as const).map((side) => {
              const list = side === "enemy" ? enemies : party;
              const columns = stageColumns(list, side, eastWestLayout?.perColumn ?? 3);
              return (
                <div key={side} data-stage-side={side} className="flex flex-nowrap items-stretch gap-6">
                  {columns.map((column, c) => (
                    <div
                      key={`${side}-${c}`}
                      data-row={column[0]?.marinara?.row}
                      className="flex min-w-[120px] shrink-0 flex-col items-center justify-center gap-2"
                    >
                      {column.map((combatant) => {
                        const i = party.indexOf(combatant);
                        return (
                          <div key={combatant.id} className="relative flex shrink-0 flex-col items-center">
                            <CombatantCard
                              elements={elements}
                              combatant={combatant}
                              side={side}
                              isTargetable={
                                phase === "target-select" &&
                                (side === "enemy" ? selectingEnemyTarget : selectingAllyTarget)
                              }
                              isActive={
                                side === "player"
                                  ? (phase === "player-turn" && i === activePlayerIndex) ||
                                    (turnOrder[0]?.id === combatant.id && phase === "animating")
                                  : turnOrder[0]?.id === combatant.id && phase === "animating"
                              }
                              onSelect={
                                side === "enemy"
                                  ? () => handleTargetSelect(combatant.id)
                                  : phase === "target-select" && selectingAllyTarget
                                    ? () => handleTargetSelect(combatant.id)
                                    : undefined
                              }
                              damagePopups={damagePopups.filter((p) => p.targetId === combatant.id)}
                              dialogueLines={combatDialogueLayout.byCombatantId.get(combatant.id)}
                              artSize={eastWestLayout?.artSize}
                              onDismissDialogue={dismissCombatDialogueLine}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* Enemy area (top section) */}
            <div className="relative flex flex-nowrap items-start justify-center gap-[clamp(0.25rem,1vw,1rem)] overflow-visible px-3 pt-[clamp(3.25rem,13svh,5.5rem)] sm:px-6">
              {enemies.map((enemy) => (
                <div key={enemy.id} className="relative flex flex-col items-center">
                  <CombatantCard
                    elements={elements}
                    combatant={enemy}
                    side="enemy"
                    isTargetable={phase === "target-select" && selectingEnemyTarget}
                    isActive={turnOrder[0]?.id === enemy.id && phase === "animating"}
                    onSelect={() => handleTargetSelect(enemy.id)}
                    damagePopups={damagePopups.filter((p) => p.targetId === enemy.id)}
                    dialogueLines={combatDialogueLayout.byCombatantId.get(enemy.id)}
                    sideCount={enemies.length}
                    onDismissDialogue={dismissCombatDialogueLine}
                  />
                  {enemy.marinara?.row === "back" && (
                    <span className="pointer-events-none absolute right-1 top-1 z-10 rounded bg-black/60 px-1 text-[0.5rem] uppercase tracking-wide text-white/70">
                      {localizeUi("game.combat.marinara.row.back")}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Party area (bottom section) */}
            <div className="relative flex shrink-0 flex-nowrap items-end justify-center gap-[clamp(0.25rem,1vw,1rem)] overflow-visible px-3 pb-[clamp(0.25rem,2svh,1rem)] sm:px-6">
              {party.map((member, i) => (
                <div key={member.id} className="relative flex flex-col items-center">
                  <CombatantCard
                    elements={elements}
                    combatant={member}
                    side="player"
                    isTargetable={phase === "target-select" && selectingAllyTarget}
                    isActive={
                      (phase === "player-turn" && i === activePlayerIndex) ||
                      (turnOrder[0]?.id === member.id && phase === "animating")
                    }
                    onSelect={
                      phase === "target-select" && selectingAllyTarget ? () => handleTargetSelect(member.id) : undefined
                    }
                    damagePopups={damagePopups.filter((p) => p.targetId === member.id)}
                    dialogueLines={combatDialogueLayout.byCombatantId.get(member.id)}
                    sideCount={party.length}
                    onDismissDialogue={dismissCombatDialogueLine}
                  />
                  {member.marinara?.row === "back" && (
                    <span className="pointer-events-none absolute right-1 top-1 z-10 rounded bg-black/60 px-1 text-[0.5rem] uppercase tracking-wide text-white/70">
                      {localizeUi("game.combat.marinara.row.back")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {combatDialogueLayout.unanchored.length > 0 && phase !== "intro" && (
        <CombatDialoguePanel
          lines={combatDialogueLayout.unanchored}
          voiceableSpeakers={voicedCombatSpeakerSet}
          voiceControls={combatVoiceControls}
        />
      )}

      {combatDialogueLayout.unanchored.length === 0 &&
        visibleCombatDialogue.length > 0 &&
        phase !== "intro" &&
        combatVoiceControls && (
          <div className="relative z-30 flex shrink-0 justify-end px-3 pb-1.5 sm:px-4 sm:pb-2">
            {combatVoiceControls}
          </div>
        )}

      {combatMechanics.length > 0 && phase !== "intro" && (
        <CombatMechanicsPanel mechanics={combatMechanics} round={round} />
      )}

      {(combatControlsSlot || phase !== "intro") && (
        <div className="relative z-30 flex shrink-0 items-center justify-between gap-2 px-3 pb-1.5 sm:px-4 sm:pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">{combatControlsSlot}</div>
          {phase !== "intro" && (
            <div
              data-game-section="combat-round"
              className={cn(
                GAME_SECTION_CLASS,
                "shrink-0 rounded-lg border border-white/10 bg-black/65 px-2.5 py-1 text-center shadow-lg backdrop-blur-md",
              )}
            >
              <div className="text-[0.55rem] font-semibold uppercase tracking-widest text-white/40">
                {localizeUi("ui.game.gamecombatui.round")}
              </div>
              <div className="text-lg font-bold leading-none tabular-nums text-white">{round}</div>
            </div>
          )}
        </div>
      )}

      {turnOrder.length > 0 && phase !== "intro" && (
        <div
          data-game-section="combat-turn-order"
          className={cn(
            GAME_SECTION_CLASS,
            "relative z-30 shrink-0 border-y border-white/10 bg-black/60 px-3 py-1.5 backdrop-blur-md sm:px-4",
          )}
        >
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 shrink-0 text-[0.6rem] font-semibold uppercase tracking-widest text-white/50">
              {localizeUi("ui.game.gamesurfacecomponent.turn")}
            </span>
            {turnOrder.map((entry, i) => {
              const isParty = party.some((p) => p.id === entry.id);
              return (
                <div
                  key={`${entry.id}-${i}`}
                  className={cn(
                    "flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[0.65rem] font-medium transition-all",
                    i === 0
                      ? "bg-amber-500/30 text-amber-200 ring-1 ring-amber-400/40"
                      : isParty
                        ? "bg-blue-500/15 text-blue-300/80"
                        : "bg-red-500/15 text-red-300/80",
                  )}
                >
                  <ChevronRight size={10} className={i === 0 ? "text-amber-400" : "opacity-0"} />
                  <span className="max-w-28 truncate sm:max-w-40">{entry.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom panel: Action menu / Narration */}
      <div
        data-game-section="combat-actions"
        className={cn(
          GAME_SECTION_CLASS,
          "relative z-20 max-h-[52svh] shrink-0 overflow-y-auto border-t border-white/10 bg-gradient-to-t from-black/90 to-black/70 backdrop-blur-md sm:max-h-none",
        )}
      >
        {/* Resolving / animating state */}
        {(phase === "resolving" || phase === "animating") && (
          <div className="flex flex-col gap-2 px-4 py-3">
            {phase === "resolving" && !directed?.paused && (
              <div className="flex items-center gap-2 text-sm text-white/60">
                <Spinner size="sm" className="text-white" />
                {selectedAction === "custom"
                  ? localizeUi("ui.game.gamecombatui.theGameMasterIsAdjudicatingYourManeuver")
                  : localizeUi("ui.game.gamecombatui.resolvingActions")}
              </div>
            )}
            {phase === "animating" && roundResult && animatingActionIndex >= 0 && (
              <ActionNarration
                action={roundResult.actions[animatingActionIndex]!}
                allCombatants={allCombatants}
                told={narrated.get(classicBeatId(roundResult, animatingActionIndex))}
              />
            )}
          </div>
        )}

        {aiControls}
        {phase === "player-turn" && rulesetMenu}
        {phase === "player-turn" && activePlayer && !rulesetFight && (
          <div className="flex flex-col gap-2 p-3 sm:flex-row sm:items-end sm:gap-4">
            {/* Active character indicator */}
            <div className="mb-1 flex items-center gap-2 sm:mb-0 sm:min-w-[140px]">
              <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/40">
                <CombatantSpriteVisual
                  combatant={activePlayer}
                  imageClassName="h-full w-full object-cover"
                  textClassName="text-xs font-bold"
                  emojiClassName="text-lg leading-none"
                />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">{activePlayer.name}</div>
                <div className="text-[0.6rem] text-white/40">{localizeUi("ui.game.gamecombatui.chooseAction")}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {actionMenu.map((action, i) => (
                <button
                  key={action.id}
                  onClick={() => {
                    setActionMenuIndex(i);
                    handleActionSelect(action.id);
                  }}
                  onMouseEnter={() => {
                    setActionMenuIndex(i);
                    playSfx(COMBAT_SFX.menuHover);
                  }}
                  className={cn(
                    "group flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-all duration-150",
                    actionMenuIndex === i
                      ? "border-[var(--primary)]/50 bg-[var(--primary)]/20 text-white shadow-[0_0_12px_rgba(var(--primary-rgb),0.15)]"
                      : "border-white/10 bg-white/5 text-white/70 hover:border-white/20 hover:bg-white/10 hover:text-white",
                  )}
                >
                  <action.icon size={14} className={action.color} />
                  {localizeUi(action.label)}
                </button>
              ))}
            </div>
          </div>
        )}

        {phase === "skill-select" && activePlayer && (
          <div className="flex flex-col gap-3 p-3">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-blue-400" />
              <div>
                <div className="text-xs font-semibold text-white">
                  {activePlayer.name}
                  {localizeUi("ui.game.gamecombatui.sSkills")}
                </div>
                <div className="text-[0.65rem] text-white/45">
                  {localizeUi("ui.game.gamecombatui.chooseACombatAbilityThenPickATarget")}
                </div>
              </div>
            </div>

            {activePlayer.skills && activePlayer.skills.some((skill) => !skill.reaction) ? (
              <div className="flex flex-wrap gap-2">
                {activePlayer.skills
                  .filter((s) => !s.reaction)
                  .map((skill) => {
                    const insufficientMp =
                      !!skill.unavailable ||
                      (activePlayer.skillCooldowns?.[skill.id] ?? 0) > 0 ||
                      (skill.slotLevel
                        ? (activePlayer.spellSlots?.[String(skill.slotLevel)] ?? 0) <= 0
                        : (activePlayer.mp ?? 0) < skill.mpCost);
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        disabled={insufficientMp}
                        onClick={() => {
                          setSelectedAction("skill");
                          setSelectedSkillId(skill.id);
                          setSelectedItemName(null);
                          setPhase("target-select");
                        }}
                        className={cn(
                          "rounded-lg border px-3 py-2 text-left text-xs transition-all",
                          insufficientMp
                            ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                            : "border-blue-400/20 bg-blue-500/10 text-white/80 hover:border-blue-400/40 hover:bg-blue-500/15",
                        )}
                      >
                        <div className="font-semibold text-white/90">{skill.name}</div>
                        <div className="mt-0.5 text-[0.65rem] text-white/45">
                          {localizeUi(combatSkillTypeLabelKey(skill.type))} ·{" "}
                          {skill.description || localizeUi(combatSkillDescriptionKey(skill.type))}
                          {marinaraSkillEstimateLabel(skill, localizeUi)
                            ? [" · ", marinaraSkillEstimateLabel(skill, localizeUi)].join("")
                            : ""}
                          {skillCostLabel(skill, localizeUi) ? [" • ", skillCostLabel(skill, localizeUi)].join("") : ""}
                          {skill.readyIn
                            ? [" · ", localizeUi("game.combat.marinara.readyIn", { turns: skill.readyIn })].join("")
                            : ""}
                          {skill.unavailable === "row"
                            ? [" · ", localizeUi("game.combat.marinara.frontRowOnly")].join("")
                            : ""}
                          {skill.unavailable === "immune"
                            ? [" · ", localizeUi("game.combat.marinara.noneCanBeAffected")].join("")
                            : ""}
                          {skill.unavailable === "companion"
                            ? [" · ", localizeUi("game.combat.marinara.needsCompanion")].join("")
                            : ""}
                          {skill.unavailable === "unchanneled"
                            ? [" · ", localizeUi("game.combat.marinara.channelFirst")].join("")
                            : ""}
                          {skill.takesAction && !skill.unavailable
                            ? [" · ", localizeUi("game.combat.marinara.bonusSpent")].join("")
                            : ""}
                        </div>
                      </button>
                    );
                  })}
              </div>
            ) : (
              <div className="text-xs text-white/45">
                {localizeUi("ui.game.gamecombatui.noCombatSkillsAreAvailableForThisCombatant")}
              </div>
            )}

            <div>
              <button
                onClick={() => {
                  setPhase("player-turn");
                  setSelectedAction(null);
                  setSelectedSkillId(null);
                  setSelectedItemName(null);
                }}
                className="rounded border border-white/15 px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
              >
                {localizeUi("ui.noodle.noodlerframe.back")}
              </button>
            </div>
          </div>
        )}

        {phase === "item-select" && activePlayer && (
          <div className="flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Backpack size={14} className="text-green-400" />
                <div>
                  <div className="text-xs font-semibold text-white">
                    {activePlayer.name}
                    {localizeUi("ui.game.gamecombatui.sItems")}
                  </div>
                  <div className="text-[0.65rem] text-white/45">
                    {localizeUi("ui.game.gamecombatui.chooseAnItemToUseThisTurn")}
                  </div>
                </div>
              </div>
              {onOpenInventory && (
                <button
                  type="button"
                  onClick={onOpenInventory}
                  className="rounded border border-white/15 px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                >
                  {localizeUi("ui.game.gamecombatui.openInventory")}
                </button>
              )}
            </div>

            {inventoryItems.length > 0 ? (
              <div className="grid max-h-[24svh] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:max-h-44 sm:grid-cols-2 lg:grid-cols-3">
                {inventoryItems.map((item) => {
                  const itemEffect = getCombatItemEffect(item.name, combatItemEffects);
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleItemSelect(item.name)}
                      className="rounded-lg border border-green-400/20 bg-green-500/10 px-3 py-2 text-left text-xs text-white/80 transition-all hover:border-green-400/40 hover:bg-green-500/15"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 flex-1 whitespace-normal break-words font-semibold leading-tight text-white/90 [overflow-wrap:anywhere]">
                          {item.name}
                        </span>
                        {item.quantity > 1 && (
                          <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[0.6rem] tabular-nums text-white/60">
                            {localizeUi("ui.panels.imagedimensionrow.x")}
                            {item.quantity}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[0.65rem] text-white/45">
                        {itemEffect?.description || localizeUi("ui.game.gamecombatui.useOnActiveMember")}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-3 text-xs text-white/45">
                {localizeUi("ui.game.gamecombatui.noItemsAreAvailableInYourInventory")}
              </div>
            )}

            <div>
              <button
                onClick={() => {
                  setPhase("player-turn");
                  setSelectedAction(null);
                  setSelectedSkillId(null);
                  setSelectedItemName(null);
                }}
                className="rounded border border-white/15 px-2 py-1 text-xs text-white/60 hover:bg-white/10 hover:text-white"
              >
                {localizeUi("ui.noodle.noodlerframe.back")}
              </button>
            </div>
          </div>
        )}

        {phase === "custom-action" && activePlayer && (
          <div className="flex flex-col gap-3 p-3">
            <div className="flex items-center gap-2">
              <Zap size={14} className="text-violet-300" />
              <div>
                <div className="text-xs font-semibold text-white">
                  {activePlayer.name}
                  {localizeUi("ui.game.gamecombatui.sSpecialManeuver")}
                </div>
                <div className="text-[0.65rem] text-white/45">
                  {localizeUi("ui.game.gamecombatui.describeWhatYouAttemptTheGmCanApplyStatuses")}
                </div>
              </div>
            </div>

            <textarea
              value={customInstruction}
              onChange={(event) => setCustomInstruction(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setPhase("player-turn");
                  setSelectedAction(null);
                  setSelectedItemName(null);
                  setCustomInstruction("");
                }
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submitCustomInstruction();
                }
              }}
              className="min-h-24 w-full resize-none rounded-lg border border-violet-300/20 bg-violet-500/10 px-3 py-2 text-sm leading-relaxed text-white/85 outline-none transition-colors placeholder:text-white/35 focus:border-violet-300/45"
              placeholder={localizeUi("ui.game.gamecombatui.exampleIKickSandIntoTheRuinGuardS")}
              autoFocus
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={submitCustomInstruction}
                disabled={!customInstruction.trim() || !onCustomInstruction}
                className="rounded-lg border border-violet-300/25 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-100 transition-colors hover:bg-violet-500/25 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {localizeUi("ui.game.gamecombatui.askGm")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase("player-turn");
                  setSelectedAction(null);
                  setSelectedItemName(null);
                  setCustomInstruction("");
                }}
                className="rounded border border-white/15 px-2 py-1.5 text-xs text-white/60 hover:bg-white/10 hover:text-white"
              >
                {localizeUi("ui.noodle.noodlerframe.back")}
              </button>
            </div>
          </div>
        )}

        {/* Target selection hint */}
        {phase === "target-select" && (
          <div className="flex flex-col items-start gap-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <Zap size={14} className="shrink-0 text-amber-400" />
              <AnimatedText
                html={
                  selectedAction === "skill" && selectedSkill
                    ? localizeUi(
                        selectingAllyTarget
                          ? "ui.game.gamecombatui.selectMemberFor"
                          : "ui.game.gamecombatui.selectTargetFor",
                        { name: selectedSkill.name },
                      )
                    : selectedAction === "item" && selectedItemName
                      ? localizeUi(
                          selectingAllyTarget
                            ? "ui.game.gamecombatui.selectMemberFor"
                            : "ui.game.gamecombatui.selectTargetFor",
                          { name: selectedItemName },
                        )
                      : localizeUi("ui.game.gamecombatui.selectTarget")
                }
                className="min-w-0 break-words text-sm text-amber-200 [overflow-wrap:anywhere]"
              />
            </div>
            {selectingEnemyTarget && (
              <div className="flex max-w-full flex-wrap gap-2">
                {enemies.map((enemy) => (
                  <button
                    key={enemy.id}
                    type="button"
                    disabled={enemy.hp <= 0}
                    onClick={() => handleTargetSelect(enemy.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                      enemy.hp <= 0
                        ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                        : "border-amber-400/25 bg-amber-500/10 text-white/85 hover:border-amber-300/45 hover:bg-amber-500/15",
                    )}
                  >
                    <div className="font-semibold text-white/90">{enemy.name}</div>
                    <div className="mt-0.5 text-[0.65rem] tabular-nums text-white/45">
                      {localizeUi("ui.game.gamecharactersheet.hp")} {enemy.hp}/{enemy.maxHp}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {selectingAllyTarget && (
              <div className="flex max-w-full flex-wrap gap-2">
                {party.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    disabled={member.hp <= 0}
                    onClick={() => handleTargetSelect(member.id)}
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                      member.hp <= 0
                        ? "cursor-not-allowed border-white/10 bg-white/5 text-white/30"
                        : "border-blue-400/25 bg-blue-500/10 text-white/85 hover:border-blue-300/45 hover:bg-blue-500/15",
                    )}
                  >
                    <div className="font-semibold text-white/90">{member.name}</div>
                    <div className="mt-0.5 text-[0.65rem] tabular-nums text-white/45">
                      {localizeUi("ui.game.gamecharactersheet.hp")} {member.hp}/{member.maxHp}
                    </div>
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => {
                setPhase(
                  selectedAction === "skill"
                    ? "skill-select"
                    : selectedAction === "item"
                      ? "item-select"
                      : "player-turn",
                );
                if (selectedAction !== "skill" && selectedAction !== "item") {
                  setSelectedAction(null);
                  setSelectedSkillId(null);
                  setSelectedItemName(null);
                }
              }}
              className="rounded border border-white/15 px-2 py-0.5 text-xs text-white/60 hover:bg-white/10 hover:text-white"
            >
              {localizeUi("ui.noodle.noodlerframe.back")}
            </button>
          </div>
        )}

        {phase === "victory" && (
          <div className="flex flex-col items-center gap-3 px-3 py-4 animate-in fade-in slide-in-from-bottom-4 duration-500 sm:px-4 sm:py-6">
            <Trophy className="h-8 w-8 text-amber-400" />
            <AnimatedText
              html={`{bounce:${localizeUi("game.combat.banner.victory")}}`}
              className="text-lg font-bold text-amber-200"
            />
            <CombatSpoils spoils={directed?.spoils} />
            <button
              onClick={() => onCombatEnd("victory", buildSummary("victory"))}
              className="mt-2 rounded-lg bg-amber-500/20 px-6 py-2 text-sm font-semibold text-amber-200 ring-1 ring-amber-400/30 transition-colors hover:bg-amber-500/30"
            >
              {localizeUi("ui.noodle.wizardfooter.continue")}
            </button>
          </div>
        )}

        {phase === "defeat" && (
          <div className="flex flex-col items-center gap-3 px-3 py-4 animate-in fade-in slide-in-from-bottom-4 duration-500 sm:px-4 sm:py-6">
            <SkullIcon className="h-8 w-8 text-red-400" />
            <AnimatedText
              html={`{shake:${localizeUi("game.combat.banner.defeat")}}`}
              className="text-lg font-bold text-red-200"
            />
            <AnimatedText
              html={`{pulse:${localizeUi("game.combat.banner.partyFallen")}}`}
              className="text-xs text-white/50"
            />
            <button
              onClick={() => onCombatEnd("defeat", buildSummary("defeat"))}
              className="mt-2 rounded-lg bg-red-500/20 px-6 py-2 text-sm font-semibold text-red-200 ring-1 ring-red-400/30 transition-colors hover:bg-red-500/30"
            >
              {localizeUi("ui.noodle.wizardfooter.continue")}
            </button>
          </div>
        )}

        {combatLogEntries.length > 0 && phase !== "victory" && phase !== "defeat" && (
          <div className="border-t border-white/5 px-3 py-2 sm:px-4">
            <div className="mb-1 flex items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-wide text-white/40">
              <ScrollText size={11} />
              {localizeUi("ui.game.gamecombatui.combatLog")}
            </div>
            <div className="max-h-24 space-y-1 overflow-y-auto pr-1 sm:max-h-32">
              {combatLogEntries.map((entry) => (
                <div
                  key={entry.id}
                  className={cn(
                    "min-w-0 break-words rounded border px-2 py-1 text-xs leading-relaxed [overflow-wrap:anywhere]",
                    entry.tone === "system" && "border-white/5 bg-white/[0.03] text-white/50",
                    entry.tone === "status" && "border-amber-300/10 bg-amber-500/8 text-amber-100/75",
                    (!entry.tone || entry.tone === "action") && "border-white/5 bg-black/20 text-white/70",
                  )}
                >
                  <CombatLogLine entry={entry} told={entry.beat ? narrated.get(entry.beat) : undefined} />
                </div>
              ))}
              <div ref={combatLogEndRef} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Sub-components

function CombatDialoguePanel({
  lines,
  voiceableSpeakers,
  voiceControls,
}: {
  lines: PartyDialogueLine[];
  voiceableSpeakers: Set<string>;
  voiceControls?: ReactNode;
}) {
  return (
    <div className="relative z-30 shrink-0 px-3 pb-1.5 sm:px-4 sm:pb-2">
      {voiceControls && <div className="mb-1 flex justify-end">{voiceControls}</div>}
      <div className="max-h-[18svh] space-y-1.5 overflow-y-auto pr-1 sm:max-h-28">
        {lines.map((line, index) => {
          const isEnemyLine = !voiceableSpeakers.has(normalizeTTSCharacterName(line.character));
          return (
            <div
              key={`${line.character}-${line.type}-${index}-${line.content}`}
              className={cn(
                "game-combat-action-bark mx-auto w-fit max-w-full rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md animate-party-slide-in sm:max-w-[75%]",
                isEnemyLine
                  ? "border-red-300/20 bg-red-950/40 text-red-50/85"
                  : "border-sky-300/20 bg-sky-950/40 text-sky-50/90",
                isShoutedCombatDialogue(line) && "game-combat-action-bark--shout",
              )}
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className={cn("text-[0.6875rem] font-bold", isEnemyLine ? "text-red-200" : "text-sky-200")}>
                  {line.character}
                </span>
                {line.expression && (
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-white/50">
                    {line.expression}
                  </span>
                )}
                {line.type === "whisper" && line.target && (
                  <span className="text-[0.5625rem] text-white/40">→ {line.target}</span>
                )}
              </div>
              <p
                className={cn(
                  "mt-0.5 min-w-0 whitespace-normal break-words text-xs leading-relaxed [overflow-wrap:anywhere]",
                  line.type === "thought" && "italic opacity-80",
                  line.type === "whisper" && "italic",
                )}
              >
                {line.content}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CombatMechanicsPanel({ mechanics, round }: { mechanics: CombatMechanic[]; round: number }) {
  const { t: localizeUi } = useUiTranslation();
  const visibleMechanics = mechanics.filter((mechanic) => mechanic.name?.trim() && mechanic.description?.trim());
  if (visibleMechanics.length === 0) return null;

  return (
    <div className="relative z-30 shrink-0 px-3 pb-1.5 sm:px-4 sm:pb-2">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleMechanics.map((mechanic, index) => {
          const interval = Math.max(0, Math.floor(Number(mechanic.interval) || 0));
          const charging = mechanic.trigger === "round_interval" && interval > 0 && round % interval === 0;
          return (
            <div
              key={`${mechanic.name}-${index}`}
              className={cn(
                "min-w-[13rem] max-w-[18rem] rounded-lg border bg-black/55 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur-md",
                charging ? "border-red-300/35 text-red-50" : "border-amber-300/15 text-amber-50/80",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{mechanic.name}</span>
                {interval > 0 && (
                  <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[0.55rem] text-white/50">
                    {localizeUi("ui.game.combatmechanicspanel.every")} {interval}
                  </span>
                )}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[0.65rem] leading-relaxed text-white/55">
                {charging && mechanic.counterplay ? mechanic.counterplay : mechanic.description}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * One side of an east-west stage as columns, from the middle of the stage outward: its front row,
 * then its back row, each at most `perColumn` to a column. The foes stand on the left, so their columns
 * are given back to front; the party's front to back.
 */
function stageColumns(list: readonly Combatant[], side: "player" | "enemy", perColumn = 3): Combatant[][] {
  const chunk = (row: Combatant[]) => {
    const out: Combatant[][] = [];
    for (let at = 0; at < row.length; at += perColumn) out.push(row.slice(at, at + perColumn));
    return out;
  };
  const front = list.filter((one) => one.marinara?.row !== "back");
  const back = list.filter((one) => one.marinara?.row === "back");
  const outward = [...chunk(front), ...chunk(back)];
  return side === "enemy" ? outward.reverse() : outward;
}

/** Individual combatant card with HP bar, sprite, and status effects. */
function CombatantCard({
  combatant,
  side,
  isTargetable,
  isActive,
  onSelect,
  damagePopups,
  dialogueLines,
  sideCount = 1,
  onDismissDialogue,
  compact = false,
  artSize,
  lines = 2,
  elements,
}: {
  combatant: Combatant;
  side: "player" | "enemy";
  isTargetable: boolean;
  isActive: boolean;
  onSelect?: () => void;
  damagePopups: DamagePopup[];
  dialogueLines?: PartyDialogueLine[];
  sideCount?: number;
  onDismissDialogue?: (line: PartyDialogueLine) => void;
  compact?: boolean;
  /** An east-west stage's art size in px: the card takes its column's 120px, its art this square. */
  artSize?: number;
  /** Lines of cards on a phone's stacked stage, both sides together. */
  lines?: number;
  elements?: WorldElementSet;
}) {
  const { t: localizeUi } = useUiTranslation();
  // A crowded phone stage (three or more lines of cards) shows name and HP only; stamina and MP are
  // in the Fighters list.
  const slim = compact && lines > 2;
  // An aura's colour is its element's own in a setting kit's set, else the fixed colour for its word, the
  // only one a game without a kit (Classic Game Mode) has.
  const auraColor = combatant.elementAura
    ? ((elements
        ? elements.elements.find((element) => element.id === worldElementId(elements, combatant.elementAura!.element))
            ?.color
        : undefined) ?? ELEMENT_AURA_COLORS[combatant.elementAura.element])
    : undefined;
  const hpPercent = combatant.maxHp > 0 ? (combatant.hp / combatant.maxHp) * 100 : 0;
  const mpPercent = combatant.maxMp && combatant.maxMp > 0 ? ((combatant.mp ?? 0) / combatant.maxMp) * 100 : null;
  const isKo = combatant.hp <= 0;
  const canSelect = isTargetable && !isKo && !!onSelect;

  const hpColor = hpPercent > 60 ? "bg-emerald-500" : hpPercent > 25 ? "bg-amber-500" : "bg-red-500";
  const hpGlow =
    hpPercent > 60 ? "shadow-emerald-500/30" : hpPercent > 25 ? "shadow-amber-500/30" : "shadow-red-500/30";
  const latestPopup = damagePopups[damagePopups.length - 1] ?? null;
  const impactTone = latestPopup
    ? latestPopup.isHeal
      ? "heal"
      : latestPopup.isMiss
        ? "miss"
        : latestPopup.reactionLabel
          ? "reaction"
          : latestPopup.isCritical
            ? "critical"
            : "hit"
    : null;
  const combatantCount = Math.max(1, sideCount);
  const desktopFitVw = Math.max(2.5, Math.min(40, 70 / combatantCount));
  const desktopDialogueFitWidth = `calc((100vw - 3rem) / ${combatantCount})`;
  const compactFitWidth = `calc((100vw - 2.5rem) / ${combatantCount})`;
  const cardStyle: CombatantCardStyle = {
    "--combat-card-width": artSize
      ? `${Math.max(120, artSize + 24)}px`
      : slim
        ? // A crowded phone stage: a line's share of the width (three across at most), for name and HP.
          `min(calc((100vw - 2.5rem) / ${combatantCount}), 7.5rem)`
        : compact
          ? `clamp(2.75rem, min(22vw, 9svh, ${compactFitWidth}), 5.5rem)`
          : `clamp(4rem, min(10vw, 12svh, ${desktopFitVw}vw), 7.5rem)`,
    "--combat-avatar-size": artSize
      ? `${artSize}px`
      : slim
        ? // Lines of cards share about 28svh of art, less ~2.25rem of name and HP bar a line.
          `clamp(2rem, calc(28svh / ${lines} - 2.25rem), 4rem)`
        : compact
          ? "calc(var(--combat-card-width) - 1rem)"
          : "calc(var(--combat-card-width) - 1.5rem)",
    "--combat-info-width":
      artSize || slim ? "calc(var(--combat-card-width) - 0.5rem)" : "calc(var(--combat-avatar-size) + 1rem)",
    "--combat-dialogue-width": compact
      ? "var(--combat-avatar-size)"
      : `clamp(6.5rem, min(15rem, ${desktopDialogueFitWidth}), 15rem)`,
    "--combat-dialogue-max-height": compact ? "clamp(3rem, 16svh, 5rem)" : "clamp(3rem, 12svh, 7rem)",
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!canSelect) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onSelect?.();
  };

  return (
    <div
      role={canSelect ? "button" : undefined}
      tabIndex={canSelect ? 0 : undefined}
      aria-disabled={!canSelect}
      onClick={canSelect ? onSelect : undefined}
      onKeyDown={handleKeyDown}
      style={cardStyle}
      className={cn(
        "relative flex min-w-0 flex-col items-center rounded-2xl border border-transparent p-1 text-center transition-all duration-200",
        "w-[var(--combat-card-width)]",
        isTargetable && !isKo && "cursor-pointer border-amber-400/35 bg-amber-400/5",
        !isTargetable && "cursor-default",
      )}
    >
      {dialogueLines && dialogueLines.length > 0 && onDismissDialogue && (
        <div
          className={cn(
            "pointer-events-auto absolute left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1",
            side === "enemy" ? "top-full mt-2" : "bottom-full mb-2",
            "w-[var(--combat-dialogue-width)]",
          )}
        >
          {dialogueLines.slice(-1).map((line, index) => (
            <button
              key={`${buildCombatDialogueLineKey(line)}-${index}`}
              type="button"
              title={localizeUi("ui.game.combatantcard.dismissDialogue")}
              onClick={(event) => {
                event.stopPropagation();
                onDismissDialogue(line);
              }}
              className={cn(
                "game-combat-action-bark max-h-[var(--combat-dialogue-max-height)] w-full overflow-y-auto rounded-xl border px-2 py-1.5 text-left shadow-lg backdrop-blur-md transition-colors animate-party-slide-in hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50",
                side === "enemy"
                  ? "border-red-300/25 bg-red-950/70 text-red-50/90"
                  : "border-sky-300/25 bg-sky-950/70 text-sky-50/90",
                isShoutedCombatDialogue(line) && "game-combat-action-bark--shout",
              )}
              style={{ animationDelay: `${index * 70}ms` }}
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "truncate text-[0.65rem] font-bold",
                    side === "enemy" ? "text-red-200" : "text-sky-200",
                  )}
                >
                  {line.character}
                </span>
                {line.expression && (
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[0.5rem] font-semibold uppercase tracking-wide text-white/55">
                    {line.expression}
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "mt-0.5 break-words text-[0.68rem] leading-snug [overflow-wrap:anywhere]",
                  line.type === "thought" && "italic opacity-80",
                  line.type === "whisper" && "italic",
                )}
              >
                {line.content}
              </p>
            </button>
          ))}
        </div>
      )}

      {damagePopups.map((popup) => (
        <DamageNumber key={popup.id} popup={popup} />
      ))}

      {/* Combatant sprite / avatar area */}
      <div
        className={cn(
          "relative flex aspect-square shrink-0 items-center justify-center rounded-xl border-2 transition-all duration-200",
          "h-[var(--combat-avatar-size)] w-[var(--combat-avatar-size)]",
          isKo && "grayscale opacity-40",
          isTargetable &&
            !isKo &&
            "cursor-pointer border-amber-400/60 hover:border-amber-400 hover:shadow-[0_0_20px_rgba(251,191,36,0.2)]",
          isActive && !isKo && "border-white/40 shadow-[0_0_16px_rgba(255,255,255,0.1)]",
          !isTargetable && !isActive && "border-white/10",
          side === "enemy" ? "bg-red-500/10" : "bg-blue-500/10",
          impactTone === "critical" && "game-combatant-impact--critical",
          impactTone === "hit" && "game-combatant-impact--hit",
          impactTone === "reaction" && "game-combatant-impact--reaction",
          impactTone === "heal" && "game-combatant-impact--heal",
          impactTone === "miss" && "game-combatant-impact--miss",
        )}
      >
        {/* Only the sprite is clipped to the box: the status badges and the turn marker sit past its edge. */}
        <div className="flex h-full min-h-0 w-full min-w-0 items-center justify-center overflow-hidden rounded-[10px]">
          <CombatantSpriteVisual
            combatant={combatant}
            imageClassName="h-full w-full rounded-lg object-cover"
            textClassName={cn(
              compact ? "text-lg font-bold" : "text-xl font-bold sm:text-2xl xl:text-3xl",
              side === "enemy" ? "text-red-300/60" : "text-blue-300/60",
            )}
            emojiClassName={compact ? "text-2xl leading-none" : "text-2xl leading-none sm:text-3xl xl:text-4xl"}
          />
        </div>

        {combatant.statusEffects && combatant.statusEffects.length > 0 && (
          <div className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex max-w-[calc(100%+0.75rem)] flex-wrap justify-end gap-0.5">
            {combatant.statusEffects.slice(0, 4).map((effect, i) => (
              <div
                key={`${effect.name}-${effect.turnsLeft}-${i}`}
                title={localizeUi("ui.game.combatantcard.value1Value2Turns", {
                  value1: effect.name,
                  value2: effect.turnsLeft,
                })}
                className={cn(
                  "relative flex h-5 min-w-5 items-center justify-center rounded-full border px-0.5 text-[0.65rem] shadow-[0_4px_12px_rgba(0,0,0,0.35)] backdrop-blur-sm",
                  effect.modifier > 0
                    ? "border-emerald-300/35 bg-emerald-500/25"
                    : "border-[color-mix(in_srgb,var(--destructive)_35%,transparent)] bg-[color-mix(in_srgb,var(--destructive)_25%,transparent)]",
                )}
              >
                <span aria-hidden="true">{getStatusEffectEmoji(effect)}</span>
                <span className="absolute -bottom-1 -right-1 rounded-full bg-black/85 px-0.5 text-[0.42rem] font-bold leading-none text-white/80">
                  {effect.turnsLeft}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* A foe who yielded waits on the party's spare-or-finish choice. */}
        {combatant.marinara?.yielded && !isKo && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 rounded-b-[10px] bg-amber-500/85 py-0.5 text-center text-[0.55rem] font-semibold uppercase tracking-wide text-black">
            {localizeUi("game.combat.marinara.yielded")}
          </div>
        )}

        {/* Level, on the portrait's corner, so the name below has the card's whole width (game panel 6, L9). */}
        <span className="pointer-events-none absolute -bottom-1 -right-1 z-10 whitespace-nowrap rounded-full bg-black/80 px-1 text-[0.5rem] tabular-nums text-white/60 ring-1 ring-white/10">
          {localizeUi("ui.game.combatantcard.lv")}
          {combatant.level}
        </span>

        {/* KO overlay */}
        {isKo && (
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/50">
            <Skull className="h-6 w-6 text-red-400/80" />
          </div>
        )}

        {isTargetable && !isKo && (
          <div className="absolute -inset-1 animate-pulse rounded-xl border-2 border-amber-400/40 at-rest:animate-none" />
        )}

        {/* Active turn indicator */}
        {isActive && !isKo && (
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
            <div className="h-1.5 w-6 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]" />
          </div>
        )}
      </div>

      {/* The name wraps by words onto a second line rather than being cut to "Hu…" (game panel 6, L9). */}
      <div
        title={combatant.name}
        className={cn(
          "mt-1.5 line-clamp-2 max-w-[var(--combat-info-width)] text-center text-[0.68rem] font-semibold leading-tight sm:text-xs",
          isKo ? "text-white/30" : "text-white/90",
        )}
      >
        {combatant.name}
      </div>

      {/* HP bar */}
      <div className="mt-1 w-[var(--combat-info-width)]">
        <div className="flex items-center gap-1">
          <Heart size={9} className={cn(isKo ? "text-white/20" : "text-red-400")} />
          <div className={cn("h-2 flex-1 overflow-hidden rounded-full bg-white/10", !isKo && `shadow-sm ${hpGlow}`)}>
            <div
              className={cn("h-full rounded-full transition-all duration-500 ease-out", hpColor)}
              style={{ width: `${hpPercent}%` }}
            />
          </div>
          <span className="min-w-[2.5rem] text-right text-[0.55rem] tabular-nums text-white/50">
            {combatant.hp}/{combatant.maxHp}
          </span>
        </div>

        {/* Stamina bar (Classic Marinara fighters) */}
        {!slim && combatant.marinara && combatant.marinara.maxStamina > 0 && (
          <div className="mt-0.5 flex items-center gap-1">
            <Zap size={9} className="text-emerald-400" />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{
                  width: `${Math.max(0, Math.min(100, (combatant.marinara.stamina / combatant.marinara.maxStamina) * 100))}%`,
                }}
              />
            </div>
            <span className="min-w-[2.5rem] text-right text-[0.55rem] tabular-nums text-white/40">
              {combatant.marinara.stamina}/{combatant.marinara.maxStamina}
            </span>
          </div>
        )}

        {/* MP bar (if applicable) */}
        {!slim && mpPercent !== null && (
          <div className="mt-0.5 flex items-center gap-1">
            <Droplets size={9} className="text-blue-400" />
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-500"
                style={{ width: `${mpPercent}%` }}
              />
            </div>
            <span className="min-w-[2.5rem] text-right text-[0.55rem] tabular-nums text-white/40">
              {combatant.mp}/{combatant.maxMp}
            </span>
          </div>
        )}
      </div>

      {/* Element aura indicator keeps a reserved row so one status never shifts the card. */}
      <div
        className={cn(
          "mt-0.5 flex items-center justify-center",
          slim && !combatant.elementAura ? "hidden" : compact ? "h-3" : "h-4",
        )}
      >
        {combatant.elementAura && (
          <div
            className="rounded-full px-1.5 py-0 text-[0.5rem] font-bold uppercase tracking-wider"
            style={{
              backgroundColor: `${auraColor ?? "#888"}20`,
              color: auraColor ?? "#aaa",
            }}
            title={localizeUi("ui.game.combatantcard.value1AuraGaugeValue2", {
              value1: combatant.elementAura.element,
              value2: combatant.elementAura.gauge,
            })}
          >
            {combatant.elementAura.element}
          </div>
        )}
      </div>
    </div>
  );
}

/** Floating damage number animation. */
function DamageNumber({ popup }: { popup: DamagePopup }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div
      className={cn(
        "pointer-events-none absolute -top-4 left-1/2 z-50 -translate-x-1/2 animate-in fade-in slide-in-from-bottom-2 duration-300",
        "text-sm font-bold tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]",
        popup.isMiss
          ? "text-gray-400"
          : popup.reactionLabel
            ? "text-lg text-amber-200"
            : popup.isCritical
              ? "text-lg text-amber-300"
              : popup.isHeal
                ? "text-emerald-400"
                : "text-red-300",
      )}
      style={{
        animation: `combat-damage-float ${DAMAGE_DISPLAY_MS}ms ease-out forwards`,
      }}
    >
      {popup.reactionLabel && (
        <div className="mb-0.5 text-center text-[0.6rem] font-bold uppercase tracking-wider text-yellow-300/90 drop-shadow-[0_0_8px_rgba(253,224,71,0.5)]">
          {popup.reactionLabel}
        </div>
      )}
      {popup.isMiss
        ? localizeUi("ui.game.damagenumber.miss")
        : popup.isCritical
          ? localizeUi("ui.game.damagenumber.value1", { value1: popup.amount })
          : popup.amount}
    </div>
  );
}

/** A Classic round's blow, keyed by its round and place in it. */
function classicBeatId(result: CombatRoundResult, index: number): string {
  return `r${result.round}:${index}`;
}

function classicActionBeat(action: CombatAttackResult, allCombatants: Combatant[], id: string): CombatNarrationBeat {
  const name = (combatantId: string) => allCombatants.find((c) => c.id === combatantId)?.name ?? "???";
  return {
    id,
    actor: name(action.attackerId),
    target: name(action.defenderId),
    ...(action.skillName ? { move: action.skillName } : {}),
    outcome: action.isHeal ? "heal" : action.isMiss ? "miss" : action.isCritical ? "critical" : "hit",
    ...(action.isKo ? { ko: true } : {}),
    ...(action.element ? { element: action.element } : {}),
    ...(action.reaction ? { reaction: action.reaction.reaction } : {}),
  };
}

/** The numbers that follow a blow's prose: "Critical hit! 24 damage! Houndoom is defeated!" */
function narrationTail(
  t: TFunction,
  told: { outcome: CombatNarrationBeat["outcome"]; amount: string | number; target?: string; ko?: boolean },
  reaction?: { name: string; multiplier: string | number },
): string {
  const parts = [
    told.outcome === "miss"
      ? t("game.combat.narration.tail.miss")
      : told.outcome === "heal"
        ? t("game.combat.narration.tail.heal", { amount: told.amount })
        : reaction
          ? t("game.combat.narration.tail.reaction", {
              reaction: reaction.name,
              amount: told.amount,
              multiplier: reaction.multiplier,
            })
          : told.outcome === "critical"
            ? t("game.combat.narration.tail.critical", { amount: told.amount })
            : t("game.combat.narration.tail.damage", { amount: told.amount }),
  ];
  if (told.ko && told.outcome !== "heal" && told.outcome !== "miss")
    parts.push(t("game.combat.narration.tail.ko", { target: told.target ?? "" }));
  return parts.join(" ");
}

function classicActionTail(action: CombatAttackResult, allCombatants: Combatant[], t: TFunction): string {
  return narrationTail(
    t,
    {
      outcome: action.isHeal ? "heal" : action.isMiss ? "miss" : action.isCritical ? "critical" : "hit",
      amount: action.finalDamage,
      target: allCombatants.find((c) => c.id === action.defenderId)?.name,
      ko: action.isKo,
    },
    action.reaction ? { name: action.reaction.reaction, multiplier: action.reaction.damageMultiplier } : undefined,
  );
}

const NARRATION_OUTCOMES = ["hit", "critical", "miss", "heal"] as const;

/** A director's "action" line as a blow. Lines saved before the director named outcomes read as a
 *  hit, or a heal when they gave health. */
function directedLogBeat(entry: { id: number; params?: Record<string, string | number> }): CombatNarrationBeat | null {
  const params = entry.params;
  if (!params || typeof params.actor !== "string" || !params.actor) return null;
  const outcome =
    NARRATION_OUTCOMES.find((one) => one === params.outcome) ??
    (String(params.amount).startsWith("+") ? "heal" : "hit");
  const effect = params.effect;
  return {
    id: `d${entry.id}`,
    actor: params.actor,
    ...(typeof params.target === "string" && params.target ? { target: params.target } : {}),
    ...(typeof params.skill === "string" && params.skill ? { move: params.skill } : {}),
    outcome,
    ...(params.ko ? { ko: true } : {}),
    ...(typeof params.element === "string" && params.element ? { element: params.element } : {}),
    ...(typeof params.reaction === "string" && params.reaction ? { reaction: params.reaction } : {}),
    ...(effect === "strong" || effect === "weak" || effect === "immune" ? { effect } : {}),
  };
}

function directedLogTail(params: Record<string, string | number>, beat: CombatNarrationBeat, t: TFunction): string {
  return narrationTail(
    t,
    {
      outcome: beat.outcome,
      amount: String(params.amount ?? "").replace(/^[+−-]/, ""),
      target: beat.target,
      ko: beat.ko,
    },
    beat.reaction && params.multiplier !== undefined
      ? { name: beat.reaction, multiplier: params.multiplier }
      : undefined,
  );
}

/** A log line: the blow's prose and its numbers once told, its plain line until then. */
function CombatLogLine({ entry, told }: { entry: CombatLogEntry; told?: string }) {
  if (!told) return <>{entry.text}</>;
  return (
    <span data-combat-narration="">
      {told}
      {entry.tail && <strong className="ml-1 font-semibold text-white/90">{entry.tail}</strong>}
    </span>
  );
}

function formatCombatActionNarration(action: CombatAttackResult, allCombatants: Combatant[]): string {
  const attacker = allCombatants.find((c) => c.id === action.attackerId);
  const defender = allCombatants.find((c) => c.id === action.defenderId);
  const attackerName = attacker?.name ?? "???";
  const defenderName = defender?.name ?? "???";

  let text: string;
  if (action.note) {
    text = action.note;
  } else if (action.isMiss) {
    text = action.skillName
      ? translate("ui.game.gamecombatui.log.skillMisses", {
          attacker: attackerName,
          skill: action.skillName,
          defender: defenderName,
        })
      : translate("ui.game.gamecombatui.log.attackMisses", { attacker: attackerName, defender: defenderName });
  } else if (action.isHeal) {
    text = action.skillName
      ? translate("ui.game.gamecombatui.log.skillHeals", {
          attacker: attackerName,
          skill: action.skillName,
          defender: defenderName,
          amount: action.finalDamage,
        })
      : translate("ui.game.gamecombatui.log.heals", {
          attacker: attackerName,
          amount: action.finalDamage,
          defender: defenderName,
        });
  } else if (action.reaction) {
    text = action.skillName
      ? translate("ui.game.gamecombatui.log.skillReacts", {
          attacker: attackerName,
          skill: action.skillName,
          reaction: action.reaction.reaction,
          defender: defenderName,
          damage: action.finalDamage,
          multiplier: action.reaction.damageMultiplier,
        })
      : translate("ui.game.gamecombatui.log.reacts", {
          attacker: attackerName,
          reaction: action.reaction.reaction,
          defender: defenderName,
          damage: action.finalDamage,
          multiplier: action.reaction.damageMultiplier,
        });
  } else if (action.isCritical) {
    text = action.skillName
      ? translate("ui.game.gamecombatui.log.skillCrits", {
          attacker: attackerName,
          skill: action.skillName,
          defender: defenderName,
          damage: action.finalDamage,
        })
      : translate("ui.game.gamecombatui.log.crits", {
          attacker: attackerName,
          defender: defenderName,
          damage: action.finalDamage,
        });
  } else if (action.skillName) {
    text = translate("ui.game.gamecombatui.log.skillHits", {
      attacker: attackerName,
      skill: action.skillName,
      defender: defenderName,
      damage: action.finalDamage,
    });
  } else {
    text = translate("ui.game.gamecombatui.log.hits", {
      attacker: attackerName,
      defender: defenderName,
      damage: action.finalDamage,
    });
  }

  if (action.isKo) {
    text += ` ${translate("ui.game.gamecombatui.log.defeated", { defender: defenderName })}`;
  }

  return text;
}

function getCombatImpactTone(action: CombatAttackResult): CombatImpactTone {
  if (action.isHeal) return "heal";
  if (action.isMiss) return "miss";
  if (action.reaction) return "reaction";
  if (action.isCritical || action.isKo) return "critical";
  return "hit";
}

/** Narration text for an individual combat action. */
function ActionNarration({
  action,
  allCombatants,
  told,
}: {
  action: CombatAttackResult;
  allCombatants: Combatant[];
  /** The blow's prose, once battle narration has told it. */
  told?: string;
}) {
  const { t } = useUiTranslation();
  const text = told
    ? `${told} ${classicActionTail(action, allCombatants, t as unknown as TFunction)}`
    : formatCombatActionNarration(action, allCombatants);
  const tone = getCombatImpactTone(action);

  return (
    <div
      className={cn(
        "game-combat-action-bark flex min-w-0 max-w-full items-start gap-2 rounded-xl border px-3 py-2 text-sm shadow-lg backdrop-blur-md",
        tone === "critical" && "game-combat-action-bark--shout border-red-300/30 bg-red-500/15",
        tone === "reaction" && "game-combat-action-bark--shout border-amber-200/30 bg-amber-500/15",
        tone === "heal" && "border-emerald-300/20 bg-emerald-500/10",
        tone === "miss" && "border-white/10 bg-white/5",
        tone === "hit" && "border-white/10 bg-black/30",
      )}
    >
      <Sword
        size={14}
        className={cn(
          "mt-0.5 shrink-0",
          tone === "critical" && "text-red-300",
          tone === "reaction" && "text-amber-200",
          tone === "heal" && "text-emerald-300",
          tone === "miss" && "text-white/40",
          tone === "hit" && "text-red-400",
        )}
      />
      <AnimatedText
        html={text}
        className={cn(
          "min-w-0 flex-1 break-words leading-relaxed text-white/80 [overflow-wrap:anywhere]",
          tone === "critical" && "font-bold text-red-50",
          tone === "reaction" && "font-bold text-amber-50",
          tone === "heal" && "text-emerald-50",
        )}
      />
    </div>
  );
}
