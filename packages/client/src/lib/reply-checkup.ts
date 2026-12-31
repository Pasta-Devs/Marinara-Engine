// The reply checkup's client side — run diagnoseReply on a loaded message and word its findings.
// The quiet line under a reply, the omnibar Fix row and the Peek header all read these.
import {
  diagnoseReply,
  REPLY_CHECKUP_LINE_CODES,
  type CharacterData,
  type ReplyCheckupFinding,
  type ReplyCheckupInput,
  type ReplyCheckupLink,
} from "@marinara-engine/shared";
import { parseMessageExtraRecord } from "./chat-message-extra";
import type { OmnibarTranslate } from "./omnibar-entity-rows";
import { formatNumber } from "./format";

export function checkReply(
  message: { content: string; extra?: unknown },
  options: { connectionId?: string | null; character?: { id: string; data: unknown } | null } = {},
): ReplyCheckupFinding[] {
  const { character } = options;
  const data = character ? parseMessageExtraRecord(character.data) : null;
  return diagnoseReply({
    message: {
      content: message.content ?? "",
      extra: parseMessageExtraRecord(message.extra) as NonNullable<ReplyCheckupInput["message"]["extra"]>,
    },
    connectionId: options.connectionId ?? null,
    character: character && data ? { id: character.id, data: data as Partial<CharacterData> } : null,
  });
}

/**
 * Findings about the reply itself: only these earn the quiet line and the Fix row.
 *
 * `showHistoryTrimNotice: false` drops the "older messages not sent" note. A chat past the model's
 * context window trims history on nearly every generation, so that note becomes steady company; the
 * checkup panel still lists it. The other codes stay, since a cut-off or empty reply is real news.
 */
export function replyLineFindings(
  findings: readonly ReplyCheckupFinding[],
  options: { showHistoryTrimNotice?: boolean } = {},
): ReplyCheckupFinding[] {
  return findings.filter(
    (finding) =>
      REPLY_CHECKUP_LINE_CODES.includes(finding.code) &&
      !(finding.code === "history_trimmed" && options.showHistoryTrimNotice === false),
  );
}

/**
 * The finding the quiet line leads with, or none to show nothing under the reply. A hidden trim note
 * still leads once the checkup is opened on request (the omnibar's Check row), so that request has
 * something to open and a Check button to close it again.
 */
export function replyLineLead(
  findings: readonly ReplyCheckupFinding[],
  options: { showHistoryTrimNotice?: boolean; open?: boolean } = {},
): ReplyCheckupFinding | undefined {
  return replyLineFindings(findings, options)[0] ?? (options.open ? replyLineFindings(findings)[0] : undefined);
}

const num = (value: string | number | undefined) => (typeof value === "number" ? formatNumber(value) : value);

/** The number that decides between "1 token" and "2 tokens". A formatted number can't. */
const countOf = (value: string | number | undefined) => Number(value) || 0;

/** Short label: the quiet line ("Cut off · Check") and the Fix row's detail. */
export function replyCheckupLabel(finding: ReplyCheckupFinding, t: OmnibarTranslate): string {
  const { values } = finding;
  switch (finding.code) {
    case "cut_off":
      return t("chat.replyCheckup.label.cutOff", "Cut off");
    case "empty_reply":
      return t("chat.replyCheckup.label.emptyReply", "Empty reply");
    case "history_trimmed":
      return t("chat.replyCheckup.label.historyTrimmed", "{{count}} older messages not sent", { count: values.count });
    case "prompt_sections_dropped":
      return t("chat.replyCheckup.label.promptSectionsDropped", "{{count}} preset sections left out", {
        count: values.count,
      });
    case "reply_budget_cut":
      return t("chat.replyCheckup.label.replyBudgetCut", "Reply limit cut to {{to}} tokens", {
        count: countOf(values.to),
        to: num(values.to),
      });
    case "lore_budget_skipped":
      return t("chat.replyCheckup.label.loreBudgetSkipped", "{{count}} lorebook entries left out", {
        count: values.count,
      });
    case "card_large":
      return t("chat.replyCheckup.label.cardLarge", "Large character card");
  }
}

/** One fact with its numbers, for the checkup list and the Peek header. */
export function replyCheckupFact(finding: ReplyCheckupFinding, t: OmnibarTranslate): string {
  const { values } = finding;
  switch (finding.code) {
    case "cut_off":
      return values.limit
        ? t("chat.replyCheckup.fact.cutOff", "The reply hit its {{limit}}-token limit and stopped mid-sentence.", {
            limit: num(values.limit),
          })
        : t("chat.replyCheckup.fact.cutOffNoLimit", "The reply hit its token limit and stopped mid-sentence.");
    case "empty_reply":
      return t("chat.replyCheckup.fact.emptyReply", "The model sent back no visible text.");
    case "history_trimmed":
      return t(
        "chat.replyCheckup.fact.historyTrimmed",
        "{{count}} older messages were not sent. The prompt needed {{before}} tokens; the budget was {{budget}}.",
        { count: values.count, before: num(values.before), budget: num(values.budget) },
      );
    case "prompt_sections_dropped":
      return t(
        "chat.replyCheckup.fact.promptSectionsDropped",
        "{{count}} preset sections were left out to make the prompt fit: {{names}}.",
        { count: values.count, names: values.names },
      );
    case "reply_budget_cut":
      return t(
        "chat.replyCheckup.fact.replyBudgetCut",
        "The reply limit went from {{from}} to {{to}} tokens to make room for the prompt.",
        { count: countOf(values.to), from: num(values.from), to: num(values.to) },
      );
    case "lore_budget_skipped":
      return t(
        "chat.replyCheckup.fact.loreBudgetSkipped",
        "{{count}} lorebook entries matched but did not fit the token budget: {{names}}.",
        { count: values.count, names: values.names },
      );
    case "card_large":
      return t(
        "chat.replyCheckup.fact.cardLarge",
        "The character card is about {{tokens}} tokens, {{percent}}% of the {{budget}}-token prompt budget.",
        {
          count: countOf(values.tokens),
          tokens: num(values.tokens),
          percent: values.percent,
          budget: num(values.budget),
        },
      );
  }
}

/** Names the setting a finding's link opens. */
export function replyCheckupLinkLabel(link: ReplyCheckupLink, t: OmnibarTranslate): string {
  if (link.kind === "chat-settings") {
    return link.section === "lorebooks"
      ? t("chat.replyCheckup.link.lorebookBudget", "Max lorebook tokens per reply")
      : t("chat.replyCheckup.link.maxTokens", "Max output tokens");
  }
  if (link.resource === "connection") return t("chat.replyCheckup.link.maxContext", "Max context window");
  if (link.resource === "lorebook") return t("chat.replyCheckup.link.lorebook", "Lorebook budget");
  return t("chat.replyCheckup.link.character", "Edit the card");
}

/**
 * A finding as a row of the opened checkup: the finding with its number as the title ("Cut off at
 * 512 tokens"), and a short why as the fact (the caller adds the setting's name after it).
 */
export function replyCheckupRow(finding: ReplyCheckupFinding, t: OmnibarTranslate): { title: string; why: string } {
  const { values } = finding;
  switch (finding.code) {
    case "cut_off":
      return {
        title: values.limit
          ? t("chat.replyCheckup.title.cutOff", "Cut off at {{limit}} tokens", {
              count: countOf(values.limit),
              limit: num(values.limit),
            })
          : replyCheckupLabel(finding, t),
        why: t("chat.replyCheckup.why.cutOff", "Stopped mid-sentence"),
      };
    case "empty_reply":
      return {
        title: replyCheckupLabel(finding, t),
        why: t("chat.replyCheckup.why.emptyReply", "No visible text came back"),
      };
    case "history_trimmed":
      return {
        title: replyCheckupLabel(finding, t),
        why: t("chat.replyCheckup.why.historyTrimmed", "Needed {{before}} tokens, budget {{budget}}", {
          count: countOf(values.before),
          before: num(values.before),
          budget: num(values.budget),
        }),
      };
    case "prompt_sections_dropped":
      return { title: replyCheckupLabel(finding, t), why: String(values.names ?? "") };
    case "reply_budget_cut":
      return {
        title: replyCheckupLabel(finding, t),
        why: t("chat.replyCheckup.why.replyBudgetCut", "Was {{from}} tokens, cut to fit the prompt", {
          count: countOf(values.from),
          from: num(values.from),
        }),
      };
    case "lore_budget_skipped":
      return { title: replyCheckupLabel(finding, t), why: String(values.names ?? "") };
    case "card_large":
      return {
        title: replyCheckupLabel(finding, t),
        why: t("chat.replyCheckup.why.cardLarge", "About {{tokens}} tokens, {{percent}}% of the budget", {
          count: countOf(values.tokens),
          tokens: num(values.tokens),
          percent: values.percent,
        }),
      };
  }
}
