import { estimateCharacterCardTokens, estimateTextTokens } from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import { formatNumber } from "./format";

export { estimateCharacterCardTokens, estimateTextTokens };

export function formatEstimatedTokens(tokens: number, localizeUi: TFunction): string {
  return localizeUi("ui.tokens.estimate", { count: tokens, tokens: formatNumber(tokens) });
}
