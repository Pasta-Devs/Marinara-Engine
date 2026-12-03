// ──────────────────────────────────────────────
// Editor Inspector: what a character or persona card costs, field by field
//
// The Inspector beside the character and persona editors on an ultrawide window lists each prompt field with its
// estimated tokens. The rows and total come from shared, so the Inspector, the Library grid, the detail header and
// the server's token sort show the same number (panel 4 #24).
// ──────────────────────────────────────────────
export {
  cardTokenTotal,
  characterPromptTokenRows as characterTokenRows,
  largestGreetingTokens,
  personaPromptTokenRows as personaTokenRows,
  type CardTokenRow,
} from "@marinara-engine/shared";
