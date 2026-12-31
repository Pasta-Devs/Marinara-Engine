// Who a Choose Your Action fight is against, and where: read out of the story by the game's own model, from the kinds the
// ruleset has. One small question at the start of a fight; every turn after it is the Engine's.
import {
  COMBAT_TEMPERAMENTS,
  CYA_PLACE_OPENINGS,
  cyaFoeKinds,
  type CyaOpening,
  type CyaRulesetFoe,
  type RulesetCya,
  type RulesetDefinition,
} from "@marinara-engine/shared";
import { z } from "zod";
import type { ChatMessage } from "../llm/base-provider.js";

const FOES_MAX = 8;
const ALLIES_MAX = 3;
const said = z.string().trim().min(1).max(80);
const looks = z.string().trim().min(3).max(160).optional().catch(undefined);
const LOOKS =
  '"looks": what they look like as the story has it, in a dozen words beginning with man, woman or creature: "man of sixty, heavyset, gray hair, police uniform"';
const ARMED =
  '"armed": the weapons the story gives them on any page, each named exactly and on its own ("snub-nosed revolver", "rapier"), left out only where it names none';
const castSchema = z.object({
  foes: z
    .array(
      z.object({
        kind: z.string(),
        name: said.optional(),
        place: z.number().optional(),
        armed: z.array(said).max(3).optional().catch(undefined),
        looks,
        temper: z
          .string()
          .transform((word) => word.trim().toLowerCase())
          .pipe(z.enum(COMBAT_TEMPERAMENTS))
          .optional()
          .catch(undefined),
      }),
    )
    .min(1),
  allies: z
    .array(z.object({ kind: z.string(), name: said, armed: z.array(said).max(3).optional().catch(undefined), looks }))
    .optional()
    .catch(undefined),
  scene: z.string().trim().max(400).optional().catch(undefined),
  places: z.array(said).max(6).optional().catch(undefined),
  openings: z
    .array(
      z.object({
        label: said,
        kind: z.string().optional(),
        place: z.number().optional(),
        hidden: z.boolean().optional(),
      }),
    )
    .max(6)
    .optional()
    .catch(undefined),
});

export interface CyaCast {
  foes: CyaRulesetFoe[];
  allies?: CyaRulesetFoe[];
  scene?: string;
  zones?: string[];
  openings: CyaOpening[];
}

export function cyaCastPrompt(
  definition: RulesetDefinition,
  cya: RulesetCya,
  story: ReadonlyArray<{ role: string; content: string }>,
  party: readonly string[],
  note?: string,
): ChatMessage[] {
  const kinds = [...cya.foes.grades, ...cya.foes.creatures].map(
    (one) =>
      `- ${one.id}: ${one.label}${"threat" in one ? `, threat ${one.threat}` : ""}${one.text ? ` (${one.text})` : ""}`,
  );
  const zones = cya.zones
    ? `"places": two to five short names of the spots of this scene, in a row from where the party stands to the far end`
    : "";
  return [
    {
      role: "system",
      content: [
        `You set up a fight for a game of ${definition.name}. Read the story and answer with one JSON object and nothing else.`,
        `"foes": who the party fights, one entry each, at most ${FOES_MAX}: {"kind": an id from the list below, "name": what the story calls them${zones ? ', "place": the number of their spot, from 1' : ""}${cya.weapons ? ", " + ARMED : ""}, "temper": how they fight, one word of ${COMBAT_TEMPERAMENTS.join(", ")}, ${LOOKS}}. Take everybody on the last page who comes at the party, those who only now rise or step out included and each of them counted, and nobody of an earlier page who is not there now. Pick the kind that fits what each one is; for a person with no kind of their own, the grade that fits how capable they are. Never leave out anybody the story has. The game itself makes them stronger or weaker to suit the party and its difficulty, so nobody is given another kind to make the fight easier or harder: a cultist with a gun is somebody who fights, not a frightened bystander, whatever the odds.`,
        `Kinds:\n${kinds.join("\n")}`,
        `"allies": whoever else of the story fights at the party's side right now, at most ${ALLIES_MAX}: {"kind": an id from the list, "name": what the story calls them${cya.weapons ? ', "armed": as above' : ""}, "looks": as above}. Never one of the party, never one of the foes, and nobody who only watches, hides or has gone. Usually there is nobody: leave it out then.`,
        `"scene": where it happens, in one sentence.`,
        ...(zones ? [`${zones}.`] : []),
        `"openings": up to four things of the place that could be used in the fight: {"label": two to five words, "kind": one of ${CYA_PLACE_OPENINGS.join(", ")}${zones ? ', "place": the number of its spot' : ""}, "hidden": true if nobody has noticed it yet}. Only what the story has or what must be there.`,
        ...(note ? [note] : []),
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        `The party: ${party.join(", ")}.`,
        "The story so far, the latest last:",
        ...story.map((one) => `${one.role === "user" ? "PLAYER" : "GAME MASTER"}: ${one.content.slice(-3500)}`),
      ].join("\n\n"),
    },
  ];
}

/** Reads the model's answer against the kinds the ruleset has. Null where it names no foe there is. */
export function readCyaCast(cya: RulesetCya, answer: unknown, party: readonly string[] = []): CyaCast | null {
  const read = castSchema.safeParse(answer);
  if (!read.success) return null;
  const taken = new Set(party.map((name) => name.trim().toLowerCase()));
  const kinds = cyaFoeKinds(cya);
  const plain = (words: string) =>
    words
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const kindOf = (kind: string) =>
    kinds.find((one) => one.id === kind) ??
    (plain(kind) ? kinds.find((one) => plain(one.label) === plain(kind)) : undefined);
  const { scene, places, openings } = read.data;
  const zone = (place: number | undefined) =>
    cya.zones && place && place >= 1 && place <= (places?.length ?? 0) ? `zone${Math.round(place)}` : undefined;
  const foes = read.data.foes.slice(0, FOES_MAX).flatMap(({ kind, name, place, armed, looks, temper }) => {
    const found = kindOf(kind);
    return found
      ? [
          {
            kind: found.id,
            ...(name ? { name } : {}),
            ...(zone(place) ? { at: zone(place)! } : {}),
            ...(armed?.length ? { arms: armed } : {}),
            ...(looks ? { looks } : {}),
            ...(temper ? { temper } : {}),
          },
        ]
      : [];
  });
  if (!foes.length) return null;
  for (const foe of foes) if (foe.name) taken.add(foe.name.toLowerCase());
  const allies = (read.data.allies ?? []).flatMap(({ kind, name, armed, looks }) => {
    const found = kindOf(kind);
    if (!found || taken.has(name.toLowerCase())) return [];
    taken.add(name.toLowerCase());
    return [{ kind: found.id, name, ...(armed?.length ? { arms: armed } : {}), ...(looks ? { looks } : {}) }];
  });
  return {
    foes,
    ...(allies.length ? { allies: allies.slice(0, ALLIES_MAX) } : {}),
    ...(scene ? { scene } : {}),
    ...(cya.zones && (places?.length ?? 0) > 1 ? { zones: places! } : {}),
    openings: (openings ?? []).slice(0, 4).map((one, at) => ({
      id: `place${at + 1}`,
      kind: (CYA_PLACE_OPENINGS as readonly string[]).includes(one.kind ?? "") ? one.kind! : "place",
      label: one.label,
      ...(zone(one.place) ? { at: zone(one.place)! } : {}),
      ...(one.hidden ? { hidden: true } : {}),
    })),
  };
}
