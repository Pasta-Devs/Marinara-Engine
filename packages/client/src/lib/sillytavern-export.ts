import { toSillyTavernRegexScript, type RegexScriptForSillyTavern } from "@marinara-engine/shared";
import { downloadJsonFile, sanitizeExportFilenamePart } from "./download-json";

/** One regex script as SillyTavern's Regex extension saves it, ready for its Import script. */
export function exportRegexScriptForSillyTavern(script: RegexScriptForSillyTavern) {
  void downloadJsonFile(toSillyTavernRegexScript(script), `${sanitizeExportFilenamePart(script.name, "regex")}.json`);
}
