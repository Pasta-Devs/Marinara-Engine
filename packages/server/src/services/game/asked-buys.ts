// What the player said they pay on a roll, put on the check the reply asks for. The Game Master told an aspect being
// invoked and left it out of the check, so nothing was paid and nothing was gained.
import { createSkillCheckTagRegex, parseSkillCheckTagBody, type RulesetDefinition } from "@marinara-engine/shared";

const PAYS =
  "(?:spend(?:ing)?|us(?:e|ing)|burn(?:ing)?|pay(?:ing)?|invok(?:e|ing)|call(?:ing)? (?:up)?on|push(?:ing)?)(?!\\p{L})";
/** Words before it that make a payment none: "I won't spend", "should I use". */
const HOLDS = /(?<!\p{L})(?:not|never|without|no|cannot|instead of|rather than|should)(?!\p{L})|n['’]t(?!\p{L})/iu;
/** And these where they are about the payment itself: "I keep running and spend" keeps nothing back. */
const KEEPS = /(?<!\p{L})(?:keep(?:ing)?|sav(?:e|ing))(?!\p{L})/iu;
const named = (text: string, word: string) => new RegExp(`(?<!\\p{L})${word}`, "iu").test(text);

const endsWith = (line: string, words: string) =>
  line
    .toLowerCase()
    .replace(/[\s"”.*]+$/u, "")
    .endsWith(words);

/** Whether they say they pay it: a word for paying shortly before its name, in a sentence that does not take it back. */
function pays(said: string, words: readonly string[], whole: string): boolean {
  if (!words.length) return false;
  const paying = new RegExp(`(?<!\\p{L})${PAYS}(?:\\s+\\S+){0,4}\\s+${whole}(?!\\p{L})`, "iu");
  // "Push yourself" begins with its own.
  const itself = words.length > 1 && new RegExp(`^${PAYS}$`, "iu").test(words[0]!) ? words[0]! : null;
  return said.split(/[.!?;,\n]+|(?<!\p{L})but(?!\p{L})/iu).some((clause) => {
    const at = paying.exec(clause)?.index ?? (itself ? clause.search(new RegExp(`(?<!\\p{L})${itself}`, "iu")) : -1);
    if (at < 0 || !words.every((word) => named(clause, word))) return false;
    const before = clause.slice(0, at);
    return !HOLDS.test(before) && !KEEPS.test(before.split(/(?<!\p{L})(?:and|then)(?!\p{L})/iu).at(-1)!);
  });
}

/** The purchase the player's words ask for, by its id: every longer word of its name, and that it is being paid. */
export function askedBuy({ resolution }: RulesetDefinition, said: string): string | null {
  const buy = resolution.buys?.find(({ label }) => {
    // The choice the game itself offered after a failure: "Pay 1 Stamina to roll Stealth again (Second Wind)".
    const offered = `(${label.toLowerCase()})`;
    if (said.split("\n").some((line) => /\d/u.test(line) && !HOLDS.test(line) && endsWith(line, offered))) return true;
    const words = label.match(/\p{L}{4,}/gu) ?? [];
    return pays(said, words, words[0] ?? "");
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
    if (pays(said, words, words.join("\\s+"))) return `${offer.pool}:${offer.amount}`;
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
  return content.replace(createSkillCheckTagRegex(), (tag: string, body: string | undefined) => {
    if (done) return tag;
    const who = parseSkillCheckTagBody(body ?? "", { bare: true })
      ?.who?.trim()
      .toLowerCase();
    if (who && who !== own && who !== "player" && !own.startsWith(`${who} `)) return tag;
    // Where the reply did not forget it, nothing is added to another check.
    if (/\s(?:buy|spend)\s*=/iu.test(tag)) {
      done = true;
      return tag;
    }
    if (/\s(?:total|result|rolls)\s*=/iu.test(tag)) return tag;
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
    // (written with quotes or without)
    const paid = /\s(spend|buy)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'\]]+))/iu.exec(match[0]);
    const pays = paid ? ` ${paid[1]}="${paid[2] ?? paid[3] ?? paid[4]}"` : undefined;
    const branch = /\sbranch\s*=\s*["']?([^"'\s\]]+)/iu.exec(match[0])?.[1]?.toLowerCase() ?? "";
    const key = [tag.skill, tag.withAbility, tag.dc, tag.difficulty, who === "player" || who === own ? "" : who]
      .map((part) => String(part ?? "").toLowerCase())
      .join("|");
    return [{ key, pays, at: match.index, tag: match[0], branch }];
  });
  // Two branches are two rolls; a check without one is the first branch's, written again.
  for (const check of checks)
    check.branch ||= checks.find(({ key, branch }) => key === check.key && branch)?.branch ?? "";
  const edits = checks.flatMap((one, index) => {
    const same = checks.filter(({ key, branch }) => key === one.key && branch === one.branch);
    const pays = same.find((other) => other.pays)?.pays;
    if (same.length < 2 || !pays) return [];
    const kept = same.find(({ tag }) => /\sbranch\s*=/iu.test(tag)) ?? same[0]!;
    if (kept !== checks[index]) return [{ ...one, text: "" }];
    return one.pays ? [] : [{ ...one, text: one.tag.replace(/\s*\]$/u, `${pays}]`) }];
  });
  return edits.reduceRight(
    (text, { at, tag, text: put }) => text.slice(0, at) + put + text.slice(at + tag.length),
    content,
  );
}
