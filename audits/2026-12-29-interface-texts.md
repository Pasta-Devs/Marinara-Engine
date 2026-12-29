# Interface texts before 3.0.0 (2026-12-29)

English source: `packages/client/src/localization/locales/en.json` on `staging` at f8216f302c.

About one text in ten still showed in English in every language. All eleven UI packs now cover every key of that file.

- 2,302 texts had no translation, and 1,769 in Korean. Polish and Russian got 3,304 and Arabic got 4,308, because their extra plural forms are separate keys (`_few`, `_many`, `_zero` and `_two`).
- About 400 older translations per pack were corrected, because their English had changed since.
- Translations were removed when neither `staging` nor `main` has the key any more. Keys that only `main` has stay, because released versions download these packs too. The validator lists them as stale until 3.0.0 is out.
- `scripts/ui-i18n/validate-packs.mjs` accepts the extra plural forms and checks their placeholders against the English `_other` text. A form that stands for one number, such as the Arabic dual, may leave the number out.

Each glossary has a section "Interface texts for 3.0.0" with the terms that were chosen and the places that a native reader should look at first.

## Second round

English source: the same file on `staging` at 720ee7f659.

Pasta-Devs/Marinara-Engine#12008, #12007 and #12025 took buttons, messages and option names out of the code and into that file. All eleven packs cover them.

- 1,650 texts were new in each language. Polish and Russian got 1,826 and Arabic got 2,002, with their extra plural forms.
- 53 to 479 older translations per pack were corrected. Most of them named a button or an option in English, or by a former name.
- `Keys:` and `Tag:` in the sample of a new lorebook entry (`ui.modals.agentwriteapprovalmodal.lorebookPlaceholder`) stay English in every language, because the server reads those words.

## Third round

English source: the same file on `staging` at c685d24457.

Pasta-Devs/Marinara-Engine#12044 brought the FAQ on Home into that file, #12046 corrected texts that named renamed buttons, and #12045 added the ElevenLabs voice IDs.

- 306 texts were new in each language. Polish and Russian got 346 and Arabic got 386, with their extra plural forms.
- 52 to 112 older translations per pack were corrected.
- 14 translations per pack were removed, because neither `staging` nor `main` has their key any more.

Still open: about 1,450 older translations per pack belong to an English text that changed at some time and were not read again in these rounds. Some of them still follow the earlier English.
