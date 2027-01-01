import DOMPurify from "dompurify";
import {
  DICE_NOTATION_PATTERN,
  stripGameRewardPromptLine,
  stripSheetCommandTags,
  stripClockCommandTags,
  stripChoicesTags,
} from "@marinara-engine/shared";
import { escapeStandaloneGameNarrationAngleLines } from "../../lib/game-tag-parser";
import { HTML_SAFE_DIALOGUE_QUOTE_PATTERN_SOURCE } from "../../lib/dialogue-quotes";
import { translate } from "../../localization/i18n";

/** A `[dice: 2d6+3 = 11]` record, its notation read with the shared dice grammar. */
const DICE_RECORD_PATTERN = new RegExp(
  String.raw`\[dice:\s*(${DICE_NOTATION_PATTERN})\s*=\s*(-?\d+)(?:\s*\([^)\]]*\))?((?:\s+\w+="[^"\]]*")*)\s*\]`,
  "gi",
);

function commandBadge(className: string, label: string, detail?: string): string {
  return `<span class="inline-flex max-w-full flex-wrap items-center gap-1 rounded px-1.5 py-0.5 text-xs ${className}">${label}${
    detail ? ` <span class="opacity-75">${detail}</span>` : ""
  }</span>`;
}

function parseCommandAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(source)) !== null) {
    attrs[match[1]!] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attrs;
}

function formatSignedNumber(value: string): string {
  const numeric = Number(value.trim());
  if (!Number.isFinite(numeric)) return value.trim();
  return numeric > 0 ? `+${numeric}` : String(numeric);
}

export function formatNarration(content: string, boldDialogue = true): string {
  // `title` is allowed so the one-request dice marker can carry its roll breakdown as a
  // hover. It is an inert text attribute: no script, no URL, no style.
  return DOMPurify.sanitize(narrationHtml(content, boldDialogue), {
    ALLOWED_TAGS: ["strong", "em", "u", "small", "br", "span"],
    ALLOWED_ATTR: ["class", "title"],
  });
}

/** The narration's HTML before sanitizing: badges, emphasis and dialogue, with bookkeeping tags taken out. */
export function narrationHtml(content: string, boldDialogue = true): string {
  // Sheet commands get no badge: the Engine has already applied them and the sheet shows the
  // result, so leaving them in would narrate the bookkeeping twice. Stripped here as well as in
  // the tag parser because this formatter is also handed content that never passed through it
  // (a translated turn, a storyboard line).
  // Choices show as their own cards, never as raw `"A" | "B"` text in the narration, the log or a translation, even
  // when the tag was left in (QC7 p11-04).
  let html = escapeStandaloneGameNarrationAngleLines(
    stripChoicesTags(stripClockCommandTags(stripSheetCommandTags(content))),
  )
    .replace(/\[combat_result]\s*([\s\S]*?)\s*\[\/combat_result]/gi, (_match, recap: string) => {
      // What the recap asks of the Game Master is not the player's to read.
      const cleaned = stripGameRewardPromptLine(recap).trim();
      return `${commandBadge("bg-red-500/15 text-red-700 dark:text-red-200 ring-1 ring-red-400/20", translate("game.narration.badge.combatResult"))}${
        cleaned ? `\n${cleaned}` : ""
      }`;
    })
    // What the Engine did when the player used an item, which the Game Master narrates.
    .replace(/\[item_used]\s*([\s\S]*?)\s*\[\/item_used]/gi, (_match, report: string) => {
      const cleaned = report.trim();
      return `${commandBadge("bg-amber-500/15 text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/20", translate("game.narration.itemUsed"))}${
        cleaned ? `\n${cleaned}` : ""
      }`;
    })
    .replace(DICE_RECORD_PATTERN, (_match, notation: string, total: string, rawAttrs: string) => {
      // Who rolled, when the record names them.
      const who = parseCommandAttributes(rawAttrs ?? "").who;
      return commandBadge(
        "bg-[var(--foreground)]/10 text-[var(--foreground)] font-mono dark:bg-white/10 dark:text-white/60",
        "🎲",
        `${who ? `${who}: ` : ""}${notation} → ${total}`,
      );
    })
    .replace(/\[qte_bonus:\s*(-?\d+)\]/gi, (_match, bonus: string) =>
      commandBadge(
        "bg-amber-500/15 text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/20",
        translate("game.narration.badge.qteBonus"),
        formatSignedNumber(bonus),
      ),
    )
    .replace(/\[qte_result:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      const label =
        attrs.status === "fail"
          ? translate("game.narration.badge.qteFail")
          : attrs.status === "success"
            ? translate("game.narration.badge.qteSuccess")
            : translate("game.narration.badge.qteResult");
      const modifier = attrs.modifier ? formatSignedNumber(attrs.modifier) : "";
      return commandBadge(
        "bg-amber-500/15 text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/20",
        label,
        modifier,
      );
    })
    .replace(/\[skill_check:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      const name = attrs.skill || translate("game.narration.badge.skill");
      const skill = attrs.who ? `${attrs.who}: ${name}` : name;
      // A check that names its ladder step instead of a number shows the step's own name.
      const dc = attrs.dc ? translate("game.narration.badge.dc", { dc: attrs.dc }) : attrs.difficulty || "";
      const total = attrs.total ? translate("game.narration.badge.total", { total: attrs.total }) : "";
      const result = attrs.result ? attrs.result.replace(/_/g, " ") : "";
      return commandBadge(
        "bg-emerald-500/15 text-emerald-700 dark:text-emerald-200 ring-1 ring-emerald-400/20",
        translate("game.narration.badge.skillCheck"),
        [skill, dc, total, result].filter(Boolean).join(" · "),
      );
    })
    .replace(/\[combat:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-red-500/15 text-red-700 dark:text-red-200 ring-1 ring-red-400/20",
        translate("game.narration.badge.combat"),
        attrs.enemies || rawAttrs.trim(),
      );
    })
    .replace(/\[status:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      const modifier = attrs.modifier
        ? `${attrs.stat || translate("game.narration.badge.modifier")} ${formatSignedNumber(attrs.modifier)}`
        : "";
      const duration = attrs.turns || attrs.duration;
      const turns = duration
        ? Number.isFinite(Number(duration))
          ? translate("game.narration.badge.turns", { count: Number(duration) })
          : duration
        : "";
      return commandBadge(
        "bg-[var(--destructive)]/15 text-[var(--destructive)] ring-1 ring-[var(--destructive)]/20",
        translate("game.narration.badge.status"),
        [
          attrs.effect || attrs.name || translate("game.narration.badge.effect"),
          attrs.target ? translate("game.narration.badge.on", { target: attrs.target }) : "",
          turns,
          modifier,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    })
    .replace(/\[element_attack:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-orange-500/15 text-orange-700 dark:text-orange-200 ring-1 ring-orange-400/20",
        translate("game.narration.badge.element"),
        [attrs.element, attrs.target ? translate("game.narration.badge.on", { target: attrs.target }) : ""]
          .filter(Boolean)
          .join(" · ") || rawAttrs.trim(),
      );
    })
    .replace(/\[qte:\s*([^\]]+)\]/gi, (_match, body: string) =>
      commandBadge(
        "bg-amber-500/15 text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/20",
        translate("game.narration.badge.qte"),
        body.trim(),
      ),
    )
    .replace(/\[inventory:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-lime-500/15 text-lime-700 dark:text-lime-200 ring-1 ring-lime-400/20",
        translate("game.narration.badge.inventory"),
        [attrs.action, attrs.item].filter(Boolean).join(": "),
      );
    })
    .replace(/\[loot:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-lime-500/15 text-lime-700 dark:text-lime-200 ring-1 ring-lime-400/20",
        translate("game.narration.loot"),
        attrs.table || rawAttrs.trim(),
      );
    })
    .replace(/\[danger:\s*([^\]]*)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      // The story changes how dangerous a settlement's land is (region spawns).
      const reset = /\breset\b/iu.test(rawAttrs.replace(/"[^"]*"/gu, ""));
      const levels = attrs.low ? ` ${attrs.low}${attrs.high ? `–${attrs.high}` : ""}` : "";
      return commandBadge(
        "bg-rose-500/15 text-rose-700 dark:text-rose-200 ring-1 ring-rose-400/20",
        translate("game.narration.dangerSet"),
        `${attrs.place || attrs.name || rawAttrs.trim()}${reset ? "" : levels}`,
      );
    })
    .replace(/\[map:\s*([^\]]*)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      // A reveal opens a closed place to the party, not a map.
      const reveal = /^\s*reveal\b/iu.test(rawAttrs) || attrs.action === "reveal";
      return commandBadge(
        "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)] ring-1 ring-[var(--marinara-chat-chrome-button-border)]",
        reveal ? translate("game.narration.siteOpened") : `▦ ${translate("game.narration.placeMap")}`,
        attrs.name || rawAttrs.trim(),
      );
    })
    .replace(/\[map_update:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-sky-500/15 text-sky-700 dark:text-sky-200 ring-1 ring-sky-400/20",
        translate("game.narration.badge.map"),
        attrs.new_location || rawAttrs.trim(),
      );
    })
    .replace(/\[reputation:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)] ring-1 ring-[var(--marinara-chat-chrome-button-border)]",
        translate("game.narration.badge.reputation"),
        [attrs.npc, attrs.reason || attrs.action].filter(Boolean).join(": "),
      );
    })
    .replace(/\[party_change:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 ring-1 ring-cyan-400/20",
        translate("game.narration.badge.party"),
        [attrs.change, attrs.character].filter(Boolean).join(": "),
      );
    })
    .replace(/\[mrpg_join:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 ring-1 ring-cyan-400/20",
        translate("game.narration.badge.joins"),
        [attrs.character, attrs.level ? translate("game.narration.badge.level", { level: attrs.level }) : ""]
          .filter(Boolean)
          .join(": "),
      );
    })
    .replace(/\[party_add:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 ring-1 ring-cyan-400/20",
        translate("game.narration.badge.party"),
        attrs.character || rawAttrs.trim(),
      );
    })
    .replace(/\[session_end:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-violet-500/15 text-violet-700 dark:text-violet-200 ring-1 ring-violet-400/20",
        translate("game.narration.badge.sessionEnd"),
        attrs.reason,
      );
    })
    .replace(/\[(music|sfx|bg|ambient):\s*([^\]]+)\]/gi, (_match, kind: string, body: string) =>
      commandBadge(
        "bg-slate-500/15 text-slate-700 dark:text-slate-200 ring-1 ring-slate-400/20",
        kind.toUpperCase(),
        body.trim(),
      ),
    )
    .replace(/\[direction:\s*([^\]]+)\]/gi, (_match, body: string) =>
      commandBadge(
        "bg-zinc-500/15 text-zinc-700 dark:text-zinc-200 ring-1 ring-zinc-400/20",
        translate("game.narration.badge.direction"),
        body.trim(),
      ),
    )
    .replace(/\[widget:\s*([^\]]+)\]/gi, (_match, body: string) =>
      commandBadge(
        "bg-teal-500/15 text-teal-700 dark:text-teal-200 ring-1 ring-teal-400/20",
        translate("game.narration.badge.widget"),
        body.trim(),
      ),
    )
    .replace(/\[dialogue:\s*([^\]]+)\]/gi, (_match, rawAttrs: string) => {
      const attrs = parseCommandAttributes(rawAttrs);
      return commandBadge(
        "bg-blue-500/15 text-blue-700 dark:text-blue-200 ring-1 ring-blue-400/20",
        translate("game.narration.badge.dialogue"),
        attrs.npc || rawAttrs.trim(),
      );
    })
    .replace(/\[state:\s*(\w+)\]/gi, (_match, state: string) =>
      commandBadge("bg-sky-500/20 text-sky-700 dark:text-sky-300", translate("game.narration.badge.state"), state),
    )
    .replace(/(^|\n)[ \t]*-#(?:[ \t]+([^\n]*))?(?=\n|$)/g, '$1<small class="mari-md-subtext">$2</small>')
    .replace(/\*\*(.+?)\*\*/gs, "<strong>$1</strong>")
    .replace(/__(.+?)__/gs, '<u class="mari-md-underline">$1</u>')
    .replace(/\*(.+?)\*/gs, "<em>$1</em>")
    .replace(/\n/g, "<br />");

  if (boldDialogue) {
    const narrationQuoteRe = new RegExp(`(?<![=\\w])(?:${HTML_SAFE_DIALOGUE_QUOTE_PATTERN_SOURCE})`, "g");
    html = html.replace(narrationQuoteRe, (match) => `<strong>${match}</strong>`);
  }

  return html;
}
