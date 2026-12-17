import {
  MARINARA_ACCESSORY_SLOTS,
  MARINARA_ARCHETYPES,
  MARINARA_CARRY_SLOTS,
  applyRulesetBuilder,
  catalogEntryHiddenByLayers,
  createRulesetSheetEnvelope,
  gameInventoryBagKey,
  isRulesetItemHidden,
  marinaraCanEquip,
  marinaraClassBlock,
  marinaraGameItemPlace,
  marinaraItemName,
  marinaraLearnedSkills,
  marinaraOpenClasses,
  marinaraOwnedGear,
  multiplayerGameProgressionSchema,
  normalizeCharacterLookupName,
  normalizeGameInventoryStacks,
  readMarinaraCardClassic,
  readMarinaraCardProgression,
  readRulesetBuilderState,
  readRulesetSheetEnvelope,
  recomputeScaledRows,
  rulesetBuilderCatalogIds,
  rulesetBuilderOptions,
  rulesetBuilderPickAdded,
  rulesetBuilderPickReason,
  rulesetBuilderPicks,
  rulesetBuilderStepCount,
  rulesetBuilderStepVisible,
  rulesetCatalogIdsForBuild,
  rulesetFieldMax,
  rulesetSheetBuildIssues,
  rulesetSheetStamp,
  setMarinaraCarried,
  storedRulesetSheetsSchema,
  utf8ByteLength,
  type MultiplayerGameProgression,
  type MultiplayerStoredRoom,
  type RulesetCatalogEntriesById,
  type RulesetSheetBuild,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { sha256Base64Url } from "../../utils/sha256.js";
import { gameRulesetLayerOptions } from "../game/game-inventory.service.js";
import { changeMarinaraProgression } from "../game/marinara-progression.service.js";
import { loadRulesetCatalogEntries } from "../game/ruleset-catalog.service.js";
import { loadRulesetRegistry, resolveGameRuleset } from "../game/ruleset-registry.service.js";
import { roomGameCard } from "./game-sheet.js";
import { record } from "./room-projection.js";
import { MultiplayerError } from "./room-store.js";

type CardPatch = { gameCharacterCards: Record<string, unknown>[] };
type Field = MultiplayerGameProgression["fields"][number];
type Owner = NonNullable<ReturnType<typeof roomGameCard>>;
type Rules = Awaited<ReturnType<typeof roomBuildRules>>;

/** Load the same pinned catalogs as the solo editor before entering the metadata queue.
 * A missing catalog must never take back an existing pick's grants. */
export async function roomBuildRules(db: DB, metadata: Record<string, unknown>, card: Record<string, unknown>) {
  if (!metadata.gameRuleset) return;
  const registry = await loadRulesetRegistry(db);
  const resolved = resolveGameRuleset(metadata, registry);
  if (resolved.status !== "ok") return;
  const { definition } = resolved;
  const envelope =
    card.rulesetSheet == null
      ? createRulesetSheetEnvelope(definition)
      : readRulesetSheetEnvelope(definition, card.rulesetSheet);
  const catalogs: RulesetCatalogEntriesById = {};
  if (envelope) {
    const ids = new Set([
      ...rulesetBuilderCatalogIds(definition),
      ...rulesetCatalogIdsForBuild(definition, envelope.build),
    ]);
    for (const id of ids) {
      const catalog = definition.catalogs?.find((one) => one.id === id);
      if (!catalog) return;
      const read = await loadRulesetCatalogEntries(resolved.packageId, definition, catalog, registry);
      if (!read.ok) return;
      catalogs[id] = read.entries;
    }
  }
  return { resolved, catalogs, envelope };
}

function invalid(): never {
  throw new MultiplayerError("invalid-message");
}

/** These commands and their underlying keys stay on the host. A guest chooses a field
 * and a value from a bounded view, never a character, a patch or a catalog reference. */
interface Control {
  field: Field;
  apply: (value: string | number) => CardPatch;
}

function pick<T>(
  kind: Field["kind"],
  choices: readonly T[],
  current: T | undefined,
  describe: (value: T) => string,
  apply: (choice: T) => CardPatch,
  label?: string,
): Control {
  return {
    field: { kind, label, choices: choices.map(describe), value: choices.findIndex((one) => one === current) },
    apply: (value) => {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= choices.length)
        return invalid();
      return apply(choices[value]!);
    },
  };
}

function classicControls(chatId: string, metadata: Record<string, unknown>, { card, participant }: Owner) {
  const name = participant.persona.name;
  const p = readMarinaraCardProgression(card.marinara);
  if (p?.fallen || (!p && card.marinara != null)) return [];
  // Legacy saves may still display stats without the training history required for edits.
  if (p && (!p.classLevels || !Array.isArray(p.carried))) return [];
  const controls: Control[] = [];
  const change = (patch: Omit<Parameters<typeof changeMarinaraProgression>[1], "chatId" | "name">) => {
    const classic = readMarinaraCardClassic(participant.persona.classic);
    const picks = new Map(classic ? [[normalizeCharacterLookupName(name), classic]] : []);
    const result = changeMarinaraProgression(metadata, { chatId, name, ...patch }, picks, card);
    if (result.refusal || !result.progression) return invalid();
    return result.patch;
  };
  if (!p || (p.level === 1 && p.xp === 0 && Object.keys(p.classLevels).length === 1)) {
    controls.push(
      pick(
        "tree",
        MARINARA_ARCHETYPES,
        p?.primary,
        (tree) => tree,
        (primary) => change({ primary }),
      ),
    );
  }
  if (!p) return controls;
  const classes = marinaraOpenClasses(p).filter((one) => !marinaraClassBlock(p, one.id));
  controls.push(
    pick(
      "class",
      classes,
      classes.find((one) => one.id === p.activeClass),
      (one) => one.label,
      (one) => change({ classId: one.id }),
    ),
  );
  controls.push(
    pick(
      "row",
      [null, "front", "back"] as const,
      p.row ?? null,
      (row) => row ?? "",
      (row) => change({ row }),
    ),
  );
  const companions = p.companions ?? [];
  if (companions.length)
    controls.push(
      pick(
        "companion",
        companions,
        companions.find((one) => one.id === p.activeCompanion),
        (one) => one.name,
        (one) => change({ activeCompanion: one.id }),
      ),
    );
  const skills = marinaraLearnedSkills(p);
  for (let i = 0; i < Math.min(p.carried.length + 1, MARINARA_CARRY_SLOTS); i++) {
    const others = p.carried.filter((_, n) => n !== i);
    const options = skills.filter(({ id }) => {
      if (others.includes(id)) return false;
      try {
        setMarinaraCarried(p, [...others, id]);
        return true;
      } catch {
        return false;
      }
    });
    if (options.length)
      controls.push(
        pick(
          "skill",
          [null, ...options],
          options.find((one) => one.id === p.carried[i]) ?? null,
          (one) => one?.label ?? "",
          (one) => change({ carried: one ? [...others, one.id] : others }),
          String(i + 1),
        ),
      );
  }
  const place = marinaraGameItemPlace(metadata);
  const gear = marinaraOwnedGear(
    normalizeGameInventoryStacks(metadata.gameInventory).filter(
      (stack) => stack.holder && gameInventoryBagKey(stack.holder) === gameInventoryBagKey(name),
    ),
    place,
  );
  const equipment = p.equipment ?? {};
  for (const slot of ["weapon", "armor", "accessory"] as const) {
    const worn = slot === "accessory" ? (equipment.accessories ?? []) : [equipment[slot]];
    for (let i = 0; i < (slot === "accessory" ? Math.min(worn.length + 1, MARINARA_ACCESSORY_SLOTS) : 1); i++) {
      const choices = gear
        .filter(
          (one) =>
            one.slot === slot &&
            marinaraCanEquip(p.activeClass, one.id, slot) &&
            one.count > worn.filter((id, index) => index !== i && id === one.id).length,
        )
        .map((one) => one.id);
      if (!choices.length && !worn[i]) continue;
      const selected = worn[i] ?? "";
      const available = [...new Set(["", ...choices, selected])];
      controls.push(
        pick(
          slot,
          available,
          selected,
          (id) => (id ? marinaraItemName(id, place) : ""),
          (id) => {
            const next = { ...equipment, accessories: equipment.accessories?.slice() };
            if (slot === "accessory") {
              const rest = (equipment.accessories ?? []).filter((_, n) => n !== i);
              next.accessories = id ? [...rest, id] : rest;
            } else if (id) next[slot] = id;
            else delete next[slot];
            return change({ equipment: next });
          },
          slot === "accessory" ? String(i + 1) : undefined,
        ),
      );
    }
  }
  return controls;
}

function rulesetControls(metadata: Record<string, unknown>, owner: Owner, rules: NonNullable<Rules>) {
  const { resolved, catalogs, envelope } = rules;
  if (!envelope) return [];
  const { definition } = resolved;
  const { sheet, resolution } = definition;
  const { build } = envelope;
  const state = readRulesetBuilderState(envelope);
  const layers = gameRulesetLayerOptions(resolved);
  const controls: Control[] = [];
  function commit(next: RulesetSheetBuild, builder = state, typed?: string) {
    // A manually edited class level must survive the next pass of the guided builder.
    const applied = builder.applied;
    if (typed && applied && typed in applied.fields)
      builder = {
        ...builder,
        applied: { ...applied, typedFields: [...new Set([...(applied.typedFields ?? []), typed])] },
      };
    const updated =
      sheet.builder && !builder.describing && (builder.applied || builder !== state)
        ? applyRulesetBuilder(definition, next, builder, catalogs)
        : undefined;
    const final = recomputeScaledRows(definition, updated?.build ?? next, catalogs);
    const rulesetSheet = {
      ...envelope,
      v: rulesetSheetStamp(definition, envelope),
      build: final,
      ...(updated ? { builder: updated.state } : {}),
    };
    if (
      rulesetSheetBuildIssues(definition, final).length ||
      !storedRulesetSheetsSchema.safeParse({ [definition.id]: rulesetSheet }).success
    )
      return invalid();
    const cards = metadata.gameCharacterCards;
    if (!Array.isArray(cards)) return invalid();
    return { gameCharacterCards: cards.map((card) => (card === owner.card ? { ...card, rulesetSheet } : card)) };
  }
  for (const step of sheet.builder?.steps ?? []) {
    if (
      step.kind !== "catalog" ||
      step.takesAll ||
      state.describing ||
      !rulesetBuilderStepVisible(definition, step, build)
    )
      continue;
    const picked = rulesetBuilderPicks(definition, step.id, state, catalogs, build);
    const stored = state.picks?.[step.id] ?? [];
    const options = rulesetBuilderOptions(definition, step, state, catalogs, build).filter(
      (entry) => !catalogEntryHiddenByLayers(definition, layers, step.catalog, entry),
    );
    const { max } = rulesetBuilderStepCount(definition, step, build);
    for (let i = 0; i < Math.min(picked.length + 1, max, 128) && controls.length < 128; i++) {
      const current = picked[i];
      if (current && !options.some((entry) => entry.id === current.id)) continue;
      const available = options.filter((entry) => entry.id === current?.id || !stored.includes(entry.id));
      if (!available.length || available.length > 511) continue;
      const others = stored.filter((id) => id !== current?.id);
      controls.push(
        pick(
          "ruleset",
          [null, ...available],
          available.find((entry) => entry.id === current?.id) ?? null,
          (entry) => entry?.label ?? "",
          (entry) => {
            const remaining = { ...state, picks: { ...state.picks, [step.id]: others } };
            if (entry && rulesetBuilderPickReason(definition, step, remaining, catalogs, build, entry.id))
              return invalid();
            const choices = entry ? rulesetBuilderPickAdded(step, others, entry.id, catalogs) : others;
            const chosen = { ...state, picks: { ...state.picks, [step.id]: choices } };
            const active = rulesetBuilderPicks(definition, step.id, chosen, catalogs, build);
            if (active.length > max || (entry && !active.some((one) => one.id === entry.id))) return invalid();
            return commit(build, chosen);
          },
          max > 1 ? [step.label, i + 1].join(" ") : step.label,
        ),
      );
    }
  }
  const numbers = (
    label: string,
    value: number,
    min: number,
    max: number,
    integer: boolean,
    save: (n: number) => CardPatch,
  ) => {
    controls.push({
      field: { kind: "ruleset", label, value, min, max, ...(integer && { integer: true as const }) },
      apply: (n) => {
        if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
          return invalid();
        return save(n);
      },
    });
  };
  for (const field of sheet.fields) {
    const { id, label } = field;
    // Approval flags are the GM's. Hidden fields cannot be read or named by a guest.
    if (
      isRulesetItemHidden(field, build, definition) ||
      sheet.builder?.constraints?.some((rule) => rule.approved === id)
    )
      continue;
    const value = build.fields[id] ?? field.default;
    const set = (next: number | string | boolean) =>
      commit({ ...build, fields: { ...build.fields, [id]: next } }, state, id);
    if (field.type === "number")
      numbers(
        label,
        typeof value === "number" ? value : Math.max(field.min, Math.min(field.max, 0)),
        field.min,
        rulesetFieldMax(definition, build, id),
        field.integer,
        set,
      );
    else if (field.type === "enum")
      controls.push(
        pick(
          "ruleset",
          field.values,
          typeof value === "string" ? value : field.values[0],
          (entry) => field.valueLabels?.[entry] ?? entry,
          set,
          label,
        ),
      );
    else if (field.type === "boolean")
      controls.push(pick("ruleset", [false, true], value === true, (entry) => String(entry), set, label));
    else if (field.type === "text" || field.type === "longtext") {
      const max = Math.min(800, field.maxLength);
      if (typeof value === "string" && value.length > max) continue;
      controls.push({
        field: {
          kind: "ruleset",
          label,
          value: typeof value === "string" ? value : "",
          max,
          ...(field.type === "longtext" && { multiline: true as const }),
        },
        apply: (text) => (typeof text === "string" && text.length <= max ? set(text) : invalid()),
      });
    }
  }
  for (const ability of sheet.abilities) {
    if (ability.value) continue;
    numbers(ability.label, build.abilities[ability.id] ?? ability.default, ability.min, ability.max, true, (n) =>
      commit({ ...build, abilities: { ...build.abilities, [ability.id]: n } }),
    );
  }
  for (const group of ["skills", "saves"] as const) {
    const allowed = group === "skills" ? sheet.skillTiers : sheet.saveTiers;
    const tiers = resolution.proficiencyTiers.filter((one) => !allowed || allowed.includes(one.id));
    if (!tiers.length) continue;
    for (const entry of sheet[group]) {
      const current = build[group][entry.id] ?? resolution.proficiencyTiers[0]?.id;
      controls.push(
        pick(
          "ruleset",
          tiers,
          tiers.find((one) => one.id === current),
          (one) => one.label,
          (one) => commit({ ...build, [group]: { ...build[group], [entry.id]: one.id } }),
          entry.label,
        ),
      );
    }
  }
  return controls;
}

/** Rebuild the choices from the transaction's current seat, never from a cached snapshot. */
export function roomGameBuild(
  chatId: string,
  room: MultiplayerStoredRoom,
  metadata: Record<string, unknown>,
  participantId: string,
  rules?: Rules,
) {
  const owner = roomGameCard(room, metadata, participantId);
  if (room.role !== "host" || room.status !== "active" || !owner || owner.participant.isHost) return;
  const classic = !metadata.gameRuleset && record(metadata.gameSetupConfig).marinaraClasses === true;
  const progression = classic ? readMarinaraCardProgression(owner.card.marinara) : undefined;
  const controls = classic
    ? classicControls(chatId, metadata, owner)
    : rules
      ? rulesetControls(metadata, owner, rules)
      : [];
  // Keep the projection bounded even for rulesets with large optional catalogs.
  const offered: Control[] = [];
  let bytes = 0;
  for (const control of controls) {
    const size = utf8ByteLength(JSON.stringify(control.field)) + 1;
    if (bytes + size > 47_000) continue;
    offered.push(control);
    bytes += size;
    if (offered.length === 128) break;
  }
  if (!offered.length) return;
  const fields = offered.map((one) => one.field);
  const version = sha256Base64Url(
    JSON.stringify([participantId, metadata.gameRuleset, owner.card.marinara, owner.card.rulesetSheet, fields]),
  );
  const parsed = multiplayerGameProgressionSchema.safeParse({
    version,
    fields,
    level: progression?.level,
    xp: progression?.xp,
  });
  if (!parsed.success) return;
  return {
    projection: parsed.data,
    apply(index: number, value: Field["value"]) {
      const control = offered[index];
      if (!control || control.field.value === value) return invalid();
      return control.apply(value);
    },
  };
}
