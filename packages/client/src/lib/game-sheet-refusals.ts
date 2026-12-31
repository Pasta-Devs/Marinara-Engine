// ──────────────────────────────────────────────
// Sheet commands of a turn, as lines for the narration: the ones the Engine refused, and the wounds
//
// Its own module, so the Game surface reads it without loading the ruleset sheet and its editor
// (GameRulesetSheet), which load only when a party sheet or character sheet shows (panel 4 #12).
// ──────────────────────────────────────────────
import type { TFunction } from "i18next";
import { readResolvedSheetCommandTags } from "@marinara-engine/shared";

/** Plain-language phrases for the reasons the Engine turns a sheet command down. A reason this
 *  Engine does not know (a newer one's, a hand-edited transcript) falls back to a generic line
 *  rather than showing the player a bare code. */
const SHEET_REFUSAL_KEYS: Readonly<Record<string, string>> = Object.freeze({
  "unknown-sheet": "game.ruleset.sheet.refusal.unknownSheet",
  "unknown-pool": "game.ruleset.sheet.refusal.unknownPool",
  "ambiguous-pool": "game.ruleset.sheet.refusal.ambiguousPool",
  insufficient: "game.ruleset.sheet.refusal.insufficient",
  "bad-amount": "game.ruleset.sheet.refusal.badAmount",
  "no-temp": "game.ruleset.sheet.refusal.noTemp",
  "unknown-track": "game.ruleset.sheet.refusal.unknownTrack",
  "wrong-track": "game.ruleset.sheet.refusal.wrongTrack",
  "unknown-kind": "game.ruleset.sheet.refusal.unknownKind",
  "no-box": "game.ruleset.sheet.refusal.noBox",
  "unknown-condition": "game.ruleset.sheet.refusal.unknownCondition",
  "unknown-state": "game.ruleset.sheet.refusal.unknownState",
  "unknown-value": "game.ruleset.sheet.refusal.unknownValue",
  "unknown-field": "game.ruleset.sheet.refusal.unknownField",
  "unknown-rest": "game.ruleset.sheet.refusal.unknownRest",
  "unknown-entry": "game.ruleset.sheet.refusal.unknownEntry",
  "ambiguous-entry": "game.ruleset.sheet.refusal.ambiguousEntry",
  "bad-pool": "game.ruleset.sheet.refusal.badPool",
  "cannot-heal": "game.ruleset.sheet.refusal.cannotHeal",
  "dying-saves-rolled": "game.ruleset.sheet.refusal.dyingSavesRolled",
  "rested-already": "game.ruleset.sheet.refusal.restedAlready",
  "not-prepared": "game.ruleset.sheet.refusal.notPrepared",
  "too-many-prepared": "game.ruleset.sheet.refusal.tooManyPrepared",
  "just-filled": "game.ruleset.sheet.refusal.justFilled",
  malformed: "game.ruleset.sheet.refusal.malformed",
  "unknown-character": "game.ruleset.sheet.refusal.unknownCharacter",
  "ambiguous-character": "game.ruleset.sheet.refusal.ambiguousCharacter",
  "too-many": "game.ruleset.sheet.refusal.tooMany",
});

/** The phrase for a reason, by the code before any detail after its colon ("not-prepared: ..."). */
function refusalKey(reason: string): string {
  return (
    SHEET_REFUSAL_KEYS[reason] ?? SHEET_REFUSAL_KEYS[reason.split(":")[0]!.trim()] ?? "game.ruleset.sheet.refusal.other"
  );
}

/** One line naming every sheet change the Engine refused in a turn, or null when it refused none.
 *  The narration may well claim the spend happened, so the player is told it did not. */
export function describeRefusedSheetCommands(content: string, t: TFunction): string | null {
  const refused = readResolvedSheetCommandTags(content).filter((entry) => !entry.ok);
  if (refused.length === 0) return null;
  const list = refused
    .map((entry) =>
      t("game.ruleset.sheet.refusal.entry", {
        who:
          entry.sheet === "party"
            ? t("game.ruleset.party.title")
            : entry.who || t("game.ruleset.sheet.refusal.someone"),
        reason: t(refusalKey(entry.reason ?? "")),
      }),
    )
    .join(" ");
  return t("game.ruleset.sheet.refusal.summary", { list });
}

/** The wounds and healing the Engine put on the sheets in a turn told in the story, a line each, or null for none.
 *  The numbers otherwise show only on the party's bars, so a fight told in words reads as if nobody was hurt. */
export function describeSheetWounds(content: string, t: TFunction): string[] {
  return readResolvedSheetCommandTags(content).flatMap(({ who, now, change, save }) => {
    if (save && who)
      return [t("game.ruleset.sheet.wound.dyingSave", { who, roll: save.roll, of: save.of, now: now ?? "" })];
    if (!change || !who || change.amount === 0) return [];
    const healed = change.op === "restore" || change.amount < 0;
    // At the full, the command may have asked for more than was missing: no number is claimed.
    const [value, full] = (now ?? "").match(/\d+/gu) ?? [];
    const key = healed
      ? change.op === "restore" && value !== undefined && value === full
        ? "healedFull"
        : "healed"
      : change.from
        ? "hurtBy"
        : "hurt";
    return [
      t(`game.ruleset.sheet.wound.${key}`, {
        who,
        amount: `${Math.abs(change.amount)}${change.kind ? ` ${change.kind}` : ""}`,
        from: change.from,
        of: change.of,
        now: now ?? "",
      }),
    ];
  });
}
