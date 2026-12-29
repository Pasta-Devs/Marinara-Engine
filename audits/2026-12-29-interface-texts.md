# Interface texts before 3.0.0 (2026-12-29)

English source: `packages/client/src/localization/locales/en.json` on `staging` at f8216f302c.

About one text in ten still showed in English in every language. All eleven UI packs now cover every key of that file.

- 2,302 texts had no translation, and 1,769 in Korean. Polish and Russian got 3,304 and Arabic got 4,308, because their extra plural forms are separate keys (`_few`, `_many`, `_zero` and `_two`).
- About 400 older translations per pack were corrected, because their English had changed since.
- Translations were removed when neither `staging` nor `main` has the key any more. Keys that only `main` has stay, because released versions download these packs too. The validator lists them as stale until 3.0.0 is out.
- `scripts/ui-i18n/validate-packs.mjs` accepts the extra plural forms and checks their placeholders against the English `_other` text. A form that stands for one number, such as the Arabic dual, may leave the number out.

Each glossary has a section "Interface texts for 3.0.0" with the terms that were chosen and the places that a native reader should look at first.

Not covered: English texts written directly in the code (Pasta-Devs/Marinara-Engine#12000), and texts that were added after f8216f302c.
