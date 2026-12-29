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

## Fourth round: older texts read again, and number forms

English source: the same file on `staging` with Pasta-Devs/Marinara-Engine#12059, #12060 and #12055.

- About 1,450 older translations per pack belonged to an English text that changed at some time. All of them were compared with the present English. 182 to 265 per pack followed an older text and were corrected, together with 25 to 156 neighbours that named the same thing differently.
- #12059 turned about 80 messages that glued an English plural ending to a word into whole sentences. With the calendar's text that made 165 new texts per language. Polish and Russian got 325 and Arabic got 485, with their extra plural forms.
- The old pieces of those messages stay in the packs until 3.0.0 is out, because `main` still shows them.
- 37 Arabic texts showed backticks around a value. They now have invisible direction marks there.
- In six languages `media/tts-setup.md` called the voice ID by another name than the app. It follows the app now.

Nobody has read the texts on the screen in every language yet. Each glossary lists the places where a native reader should start.

## Fifth round: numbers, and words that were still English

English source: the same file on `staging` with Pasta-Devs/Marinara-Engine#12067 and #12068.

- #12067 gave about 200 messages with a number a singular and a plural in English, and #12068 made whole texts of counters that were put together from pieces, such as "3" + "selected". That made 403 new texts per language. Polish and Russian got 793 and Arabic got 1,183, with their extra plural forms.
- The translators read every text whose translation was the same as the English, 216 to 875 per language. Names of products, agents and Marinara's own parts stay English on purpose. Forgotten words were translated, above all the classes, values and temperaments of Game's own combat.
- 32 to 93 older translations per pack were corrected, so that a button and the texts that mention it use one name.
- The classes inside a combat tree, such as Blade or Duelist, still show in English in every language, because they come from the Engine's code.
- `agents/advanced-memory.md` and `roleplay/commands.md` follow the new names of two settings.
