// What the player said they pay on a roll, put on the check the reply asks for. The Game Master told an aspect being
// invoked and left it out of the check, so nothing was paid and nothing was gained.
import { createSkillCheckTagRegex, parseSkillCheckTagBody, type RulesetDefinition } from "@marinara-engine/shared";

const PAYS = "(?:spend|use|burn|pay|invoke|call on|push)";
const named = (text: string, word: string) => new RegExp(`(?<!\\p{L})${word}`, "iu").test(text);

/** The purchase the player's words ask for, by its id: every longer word of its name, and that it is being paid. */
export function askedBuy({ resolution }: RulesetDefinition, said: string): string | null {
  const buy = resolution.buys?.find(({ label }) => {
    const words = label.match(/\p{L}{4,}/gu) ?? [];
    if (!words.length || !words.every((word) => named(said, word))) return false;
    return (
      words.length > 1 || new RegExp(`(?<!\\p{L})${PAYS}(?:\\s+\\S+){0,4}\\s+${words[0]}(?!\\p{L})`, "iu").test(said)
    );
  });
  return buy?.id ?? null;
}

/** The points they say they spend for a sure success, as `spend=` has them: "I spend a point of Willpower". The ones that
 *  buy dice may be for something else (blood for speed, or to heal), so those stay the Game Master's to write. */
export function askedSpend({ resolution, sheet }: RulesetDefinition, said: string): string | null {
  if (resolution.kind !== "dice-pool") return null;
  for (const offer of resolution.spend ?? []) {
    if (!("successes" in offer) || !offer.successes) continue;
    const label = sheet.live.pools.find(({ id }) => id === offer.pool)?.label ?? offer.pool;
    const words = label.match(/\p{L}{4,}/gu) ?? [];
    if (
      words.length &&
      new RegExp(`(?<!\\p{L})${PAYS}(?:\\s+\\S+){0,4}\\s+${words.join("\\s+")}(?!\\p{L})`, "iu").test(said)
    )
      return `${offer.pool}:${offer.amount}`;
  }
  return null;
}

/** The reply with it on the first check of the player's own that isn't rolled yet and names no purchase. */
export function withAskedBuy(content: string, definition: RulesetDefinition, said: string, player: string): string {
  const buy = askedBuy(definition, said);
  // (a sheet command that takes the points has paid for something else, or for this)
  const spend = askedSpend(definition, said);
  const taken =
    spend &&
    [...content.matchAll(/\[sheet:[^\]]*\bop\s*=\s*"?(?:spend|use)\b[^\]]*\]/giu)].some(([tag]) =>
      named(tag, spend.split(":")[0]!),
    );
  if (!buy && (!spend || taken)) return content;
  const own = player.trim().toLowerCase();
  let done = false;
  return content.replace(createSkillCheckTagRegex(), (tag: string) => {
    if (done || /\s(?:buy|spend|total|result|rolls)\s*=/iu.test(tag)) return tag;
    const who = /\swho\s*=\s*"([^"]*)"/iu.exec(tag)?.[1]?.trim().toLowerCase();
    if (who && who !== own && who !== "player" && !own.startsWith(`${who} `)) return tag;
    done = true;
    return tag.replace(/\s*\]$/u, buy ? ` buy="${buy}"]` : ` spend="${spend}"]`);
  });
}

/**
 * One roll that is paid for, where the reply wrote its check twice: both were rolled and both were charged, so one point
 * of Willpower cost two. The one a branch hangs on stays, or else the first.
 */
export function withPaidCheckOnce(content: string, player: string): string {
  const own = player.trim().toLowerCase();
  const checks = [...content.matchAll(createSkillCheckTagRegex())].flatMap((match) => {
    const tag = parseSkillCheckTagBody(match[1] ?? "", { bare: true });
    if (!tag) return [];
    const who = tag.who?.trim().toLowerCase() ?? "";
    const pays = /\s(?:spend|buy)\s*=\s*"[^"]+"/iu.exec(match[0])?.[0];
    const key = [tag.skill, tag.withAbility, tag.dc, tag.difficulty, who === "player" || who === own ? "" : who]
      .map((part) => String(part ?? "").toLowerCase())
      .join("|");
    return [{ key, pays, at: match.index, tag: match[0], branch: /\sbranch\s*=/iu.test(match[0]) }];
  });
  const edits = checks.flatMap((one, index) => {
    const same = checks.filter(({ key }) => key === one.key);
    const pays = same.find((other) => other.pays)?.pays;
    if (same.length < 2 || !pays) return [];
    const kept = same.find(({ branch }) => branch) ?? same[0]!;
    if (kept !== checks[index]) return [{ ...one, text: "" }];
    return one.pays ? [] : [{ ...one, text: one.tag.replace(/\s*\]$/u, `${pays}]`) }];
  });
  return edits.reduceRight(
    (text, { at, tag, text: put }) => text.slice(0, at) + put + text.slice(at + tag.length),
    content,
  );
}
