import { translate } from "../../../localization/i18n";
export function normalizeCharacterCustomFieldName(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ");
}

export function makeUniqueCharacterCustomFieldName(customFields: Record<string, string> | null | undefined) {
  const existing = new Set(Object.keys(customFields ?? {}).map(normalizeCharacterCustomFieldName));
  let index = 1;
  let name = translate("ui.chat.roleplayhudpanels.newField");
  while (existing.has(normalizeCharacterCustomFieldName(name))) {
    index += 1;
    name = translate("ui.trackerPanel.charactertrackercard.newFieldNumber", { number: index });
  }
  return name;
}

export function resolveCharacterCustomFieldName(nextName: string, currentName: string) {
  return nextName.trim() || currentName.trim() || translate("ui.trackerPanel.charactertrackercard.field");
}
