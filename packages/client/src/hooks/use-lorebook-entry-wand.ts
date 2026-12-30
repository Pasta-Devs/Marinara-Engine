import { useEffect, useRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { escapeRegExp, type LorebookEntry } from "@marinara-engine/shared";
import { appendLorebookActivationKeys } from "../lib/lorebook-keys";
import { useEditorWand } from "./use-editor-wand";

/** Suggested keys that go into an empty Primary keys field. */
const MAX_SUGGESTED_KEYS = 8;

/**
 * What Add entry names a new entry (`chat.settings.inlineLorebook.newEntryName`) in English and in each language pack of
 * the docs-i18n branch. The entry keeps the name of the language it was added in, so each of them says nothing about it.
 */
const NEW_ENTRY_NAMES = new Set(
  [
    "New entry",
    "إدخال جديد",
    "Neuer Eintrag",
    "Entrada nueva",
    "Nouvelle entrée",
    "नई एंट्री",
    "新しいエントリー",
    "새 항목",
    "Nowy wpis",
    "Nova entrada",
    "Новая запись",
    "新条目",
  ].map((name) => name.toLowerCase()),
);

const hasKeys = (keys: string[] | undefined) => !!keys?.some((key) => key.trim());

/**
 * The wand above a lorebook entry's Content, as `CardFieldWand` props. It writes the content from the unsaved draft, and
 * primary keys with it when the entry has none and is not always on.
 */
export function useLorebookEntryWand({
  lorebookId,
  entryId,
  name,
  constant,
  useRegex,
  form,
  formRef,
  update,
}: {
  lorebookId: string;
  entryId: string;
  /** The row's own name, type and regex switch: they change before the saved entry does. */
  name: string;
  constant: boolean;
  useRegex: boolean;
  form: Partial<LorebookEntry>;
  /** The newest draft, for an answer that comes back after further edits. */
  formRef: RefObject<Partial<LorebookEntry>>;
  update: (patch: Partial<LorebookEntry>) => void;
}) {
  const { t } = useTranslation();
  const label = t("ui.lorebooks.expandeddrawer.content");
  const wand = useEditorWand<"content">(`${lorebookId}:${entryId}`);
  const isPending = wand.pendingTarget !== null;
  // As they are when an answer comes back, which can be after further clicks in the row.
  const rowRef = useRef({ constant, useRegex });
  useEffect(() => {
    rowRef.current = { constant, useRegex };
  }, [constant, useRegex]);

  const newEntryName = t("chat.settings.inlineLorebook.newEntryName").toLowerCase();
  const trimmedName = name.trim();
  const givenName =
    NEW_ENTRY_NAMES.has(trimmedName.toLowerCase()) || trimmedName.toLowerCase() === newEntryName ? "" : trimmedName;
  const isBlank =
    !givenName &&
    !form.description?.trim() &&
    !hasKeys(form.keys) &&
    !hasKeys(form.secondaryKeys) &&
    !form.content?.trim();

  const onGenerate = () => {
    const { description = "", keys = [], secondaryKeys = [], content = "" } = formRef.current;
    void wand.run<{ content: string; keys?: string[] }>({
      target: "content",
      path: `/lorebooks/${encodeURIComponent(lorebookId)}/entries/${encodeURIComponent(entryId)}/generate`,
      body: { entry: { name: givenName, description, keys, secondaryKeys, content, constant } },
      label,
      apply: (result) => {
        const current = formRef.current;
        if ((current.content ?? "") !== content) return false;
        const row = rowRef.current;
        // A key the author added while waiting stays, without the suggestions. An always-on entry needs none.
        const suggested =
          row.constant || hasKeys(current.keys)
            ? []
            : appendLorebookActivationKeys([], (result.keys ?? []).join(",")).slice(0, MAX_SUGGESTED_KEYS);
        // The suggestions are plain words, also where the keys are read as patterns.
        const keys = row.useRegex ? suggested.map(escapeRegExp) : suggested;
        update({ content: result.content, ...(keys.length ? { keys } : {}) });
        return true;
      },
      changedText: t("ui.lorebooks.contentWand.draftChanged"),
      failedText: t("ui.lorebooks.contentWand.failed"),
    });
  };

  return {
    label,
    onGenerate,
    disabled: isBlank || isPending,
    loading: isPending,
    tooltip: t(
      isBlank
        ? "ui.lorebooks.contentWand.nameFirst"
        : constant || hasKeys(form.keys)
          ? "ui.lorebooks.contentWand.tooltip"
          : "ui.lorebooks.contentWand.tooltipWithKeys",
    ),
  };
}
