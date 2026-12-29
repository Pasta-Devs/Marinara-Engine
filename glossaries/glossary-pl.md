# Polish (`pl`) documentation-pack glossary

## Provenance

This is the **second-generation** glossary for the `pl` documentation pack on the
`docs-i18n` branch. It was **re-derived on 2026-09-01**, after the original
working glossaries were lost to temp-directory cleanup, from three sources in
authority order:

1. **The shipped pack itself** (`pl/`, 125 guides + `manifest.json`) — treated as
   ground truth. Every prescriptive rule below is either verified against the pack
   by scan and cited as `path:line`, or explicitly marked as a recorded ruling.
   All scans were run in Python with `str` regexes, never with shell `grep` —
   see T-5, which explains why the distinction is load-bearing for Polish and not
   pedantry.
2. **The pack's shipping PR decision write-up** — Marinara-Engine PR
   [#4235](https://github.com/Pasta-Devs/Marinara-Engine/pull/4235) ("Polish
   documentation language pack", closes #4258), plus the Polish clause added by
   that PR to `CONTRIBUTING.md § Translated documentation` (line 238 on
   `staging`). That one line is a genuinely independent check on this glossary,
   because it states the same rules in prose without reference to the pack bytes:
   *"ty" with 2nd-person imperatives* (R-1), *avoid reader-gendering past-tense
   forms* (R-3), *product names stay UNDECLINED with a carrier noun where the case
   demands — "w aplikacji Marinara Engine", never "w Marinarze" — while assimilated
   loanwords decline normally* (R-8/R-9/R-10/R-20), *straight ASCII quotes only,
   never „…", and no non-breaking spaces* (R-95/R-98), *mode names
   Conversation/Roleplay/Game Mode stay English* (R-14). Where a rule below is
   corroborated there as well as in the pack, it is about as settled as anything
   in this document gets.
3. **The 2026-09-01 mirror-cycle notes** (`prd-notes-pl.md`) — per-row,
   evidence-cited choices made while mirroring three English deltas (storage
   table, security table, Termux troubleshooting) plus three new UI labels. All
   of those choices are now landed in the pack and are re-verified here against
   the shipped text, not against the notes.

Where a source ruling is a **process rule** or a **claim about app behavior** that
the pack's own bytes cannot demonstrate, it is kept but labelled `RR-n`
(**recorded ruling**) rather than counted as verified.

Rule IDs: `R-n` = verified against the pack. `RR-n` = recorded maintainer/cycle
ruling, no in-pack evidence possible. Counts of "0 hits" are themselves evidence —
a pack-wide scan returning nothing is how a prohibition gets verified, *provided*
the scanner can see Polish letters (T-5).

Where the pack contradicts itself, this document says so rather than picking a
winner silently: the rule states the target form and a numbered entry under §7
records the counter-evidence with counts and file cites. §7 residuals 1, 6 and 7
are live splits, not stray typos — treat them as open work, not as noise.

Pack facts at the time of derivation: 125 files, 1:1 with English `docs/`, no
extra and no missing files, and `manifest.json` lists exactly those 125; all
NFC-normalized (0 combining marks); no BOM; LF endings; no trailing whitespace;
exactly one `# ` H1 per file.

---

## 1. Register & address

**R-1 — Informal `ty`, second-person singular imperatives.** The reader is
addressed directly and informally, with 2sg imperatives for every instruction.
*Evidence:* `chats/slash-commands.md:7` — "wpisz ją w polu wiadomości na dole
czatu i naciśnij przycisk **Send**"; `lorebooks/overview.md:25` — "Otwórz go z
paska bocznego aplikacji."

**R-2 — No formal register.** `Pan` / `Pani` / `Państwo` and the corporate
`proszę + infinitive` construction never appear. *Evidence:* 0 hits pack-wide for
`\bPan(i|u|a|ie)?\b`, `\bPaństw\w*` and `proszę \w+ć`.

**R-3 — Gender-neutrality is absolute for the reader.** Polish past-tense verbs
encode gender, so 2sg past forms in `-łeś` / `-łaś` are banned outright.
*Evidence:* 0 hits pack-wide for `\w+ł[ae]ś\b` across all 125 files, and 0 for the
conditionals `\w+ł[ab]yś\b`. (The 42 hits for `-łem/-łam` are all false positives
inside ordinary nouns in the instrumental case — `hasłem`, `tłem`, `źródłem`,
`kanałem` — not verbs.) This is the rule whose check is easiest to fake a pass on;
read T-5 before you trust a clean result here.

**R-4 — The gender-neutral toolkit.** To avoid gendered past tense, the pack uses,
in rough order of frequency: 2sg imperatives; present tense; impersonal `-się`
constructions; and the modal frames `da się`, `można`, `warto`, `trzeba`.
*Evidence:* `CONFIGURATION.md:9` — "Konfigurację zmienia się zwykle po to, żeby";
`lorebooks/overview.md:21` — "Marinara umie też dopasowywać wpisy po znaczeniu";
`lorebooks/overview.md:31` — "dzięki czemu da się naraz wyeksportować lub usunąć
kilka lorebooków"; `UPGRADING.md:19` — "Warto ją zrobić przed każdym większym
skokiem".

**R-5 — Reader pronouns are lowercase.** `ciebie`, `tobie`, `twój/twoja/twoje` are
written lowercase mid-sentence; the capitalized epistolary forms `Ciebie`,
`Tobie`, `Twój` are not the pack's convention. *Evidence:* 51 lowercase `ciebie`
vs. 7 capitalized mid-sentence occurrences — `home/achievements.md:53` "profil,
który reprezentuje ciebie w czacie"; `appearance/chat-backgrounds.md:80` "Marinara
wraca za ciebie do tła wbudowanego". The 7 capitalized cases are a known residual
(§7 residual 2).

**R-6 — Address is used sparingly.** Capability and behavior statements are
impersonal; the second person is reserved for actions the reader performs.
*Evidence:* `CONFIGURATION.md:7` — "Marinara Engine działa od razu po instalacji"
(impersonal statement) immediately followed by the imperative instruction block at
`CONFIGURATION.md:9`.

**R-7 — Definitional glosses use the `X to …` copula, not a verb.** Jargon is
introduced with a bare nominal definition. *Evidence:* `chats/peek-prompt.md:5`
"Prompt to cały blok instrukcji i historii czatu"; `agents/built-in-agents.md:7`
"Agent to niewielki pomocnik AI"; `characters/personas.md:7` "Persona to ktoś, kim
jesteś w czacie"; `chats/chat-settings.md:28` "Połączenie to zapisany skrót do
dostawcy AI".

**RR-1 — Why informal `ty`.** Chosen to match the informal-register precedent set
by every earlier pack (es/de/fr/pt-br) and Polish consumer-software convention.
The result is verifiable (R-1); the cross-pack rationale is a PR #4235 ruling.

---

## 2. Product, feature & mode names

**R-8 — Marinara product names are never declined.** No case-inflected form of the
brand exists anywhere in the pack. *Evidence:* 0 hits pack-wide for
`Marinar(ze|y|ą|ę|om|ami|ach)\b`.

**R-9 — Oblique cases take a declinable carrier noun.** The standard carrier is
`aplikacja`, inflected while the name stays frozen. *Evidence:* 427 hits for
`aplikacj\w+ Marinara Engine`, distributed `aplikacji` 319 / `aplikację` 57 /
`aplikacja` 33 / `aplikacją` 18. `CONFIGURATION.md:3` — "zmieniać ustawienia
serwera w aplikacji Marinara Engine"; `TROUBLESHOOTING.md:63` — "uruchom aplikację
Marinara Engine ponownie".

**R-10 — A preposition takes the carrier noun, not the bare frozen name.**
`w Marinara Engine`, `do Marinara`, `z Marinara` do not occur anywhere.
*Evidence:* 0 hits pack-wide for `\bw(e)? Marinara`, `\bdo Marinara`,
`\bz Marinara`, and 427 carrier-noun constructions instead (R-9). The rule is not
absolute in the shipped pack: 6 bare-preposition uses survive with `przez` and
`pod`, all in the same two files. See §7 residual 11. New text should use the
carrier.

**R-11 — Bare `Marinara` is allowed as a nominative subject, with feminine
agreement.** *Evidence:* `CONFIGURATION.md:20` — "Marinara sama wybiera z katalogu
… ścieżkę"; `CONFIGURATION.md:71` — "Marinara nie wykonuje znaku `$`";
`lorebooks/overview.md:21` — "Marinara umie też dopasowywać wpisy".

**R-12 — `silnik Marinara` is not a carrier.** The engine-as-noun framing is never
attached to the brand. *Evidence:* 0 hits pack-wide for `silnik\w* Marinara`. The
word `silnik` itself is common (28 occurrences across 15 files) but always in the
generic sense — a game engine, an ONNX engine, "the engine" as the codebase
(`agents/built-in-agents.md:202` "silnik od wersji `2.3.5`";
`conversation/calls.md:241` "ONNX to silnik, który uruchamia lokalny model mowy";
`CONFIGURATION.md:278`).

**R-13 — Third-party product names take the same carrier-noun treatment.**
*Evidence:* `system Windows` ×20 (`FAQ.md:15` "W systemie Windows uruchom to
polecenie"); `środowisko Termux` ×18 (`CONFIGURATION.md:278`); `kontener Docker`
×20 (`CONFIGURATION.md:25` "w kontenerze Docker") plus `obraz Docker` ×2;
`serwis GitHub` ×9 (`CONFIGURATION.md:27` "gdy połączenie HTTPS z serwisem GitHub
jest niedostępne"). `Termux`, `GitHub` and `Windows` are never declined (0 hits
for `Termuxie`, `Termuxa`, `GitHubie`, `GitHuba`, `Windowsie`, `Windowsa`);
`Docker` is declined 3 times — see §7 residual 8.

**R-14 — Mode names stay English behind the carrier noun `tryb`.**
`Conversation`, `Roleplay`, `Game Mode` are never translated. *Evidence:*
`FAQ.md:53-55` — "**Conversation**: czat w stylu SMS-ów…", "**Game Mode**:
prowadzona przygoda tekstowa"; `agents/knowledge-sources.md:16` — "Obaj agenci
działają wyłącznie na czatach w trybie **Roleplay**. W trybie Conversation Mode
ani w trybie Game Mode nie da się ich dodać."; `characters/sprites.md:12` — "tylko
w trybie **Roleplay Mode** i **Game Mode**".

**R-15 — Panel, section, tab and control names stay English, in bold.**
*Evidence:* `CONFIGURATION.md:20` — "Otwórz sekcję **Agents → Agent Organizer**";
`lorebooks/overview.md:25` — "Panel **Lorebooks**"; `UPGRADING.md:128` — "Lista
rozwijana **Release Channel**".

**R-16 — Named features stay English.** Peek Prompt, Memory Recall, Impersonate,
Chat Summary, Release Channel, Support Diagnostics, Danger Zone, World Info.
*Evidence:* `chats/peek-prompt.md:5` "Dzięki funkcji **Peek Prompt**";
`chats/guided-and-impersonate.md:59` "Funkcja Impersonate każe AI napisać";
`TROUBLESHOOTING.md:330` "kopia z sekcji Support Diagnostics";
`characters/personas.md:101` / `lorebooks/overview.md:7` "**World Info**".

**R-17 — Agent names stay English.** *Evidence:* `FAQ.md:173` "Agent
**Storyboard**"; `agents/built-in-agents.md:111` "Character Tracker";
`agents/approvals-and-agent-suite.md:40` "Agent **Card Evolution Auditor**".

**R-18 — Professor Mari is frozen and takes the feminine carrier `asystentka`.**
*Evidence:* `FAQ.md:161` — "Professor Mari to wbudowana asystentka na ekranie
głównym"; `CONFIGURATION.md:322` — "Jak długo asystentka Professor Mari trzyma w
pamięci podręcznej odczyt z wiki."

**R-19 — A heading may stay English when the heading *is* the UI control name.**
*Evidence:* `UPGRADING.md:126` "### Release Channel"; `UPGRADING.md:137`
"### Check for Updates"; `agents/approvals-and-agent-suite.md:91` "## Panel Cached
prompt injections" (carrier + English name).

**R-20 — Ordinary loanwords, unlike product names, decline fully.** The freeze
applies to *names*, not to vocabulary — the two policies coexist in a single
sentence. *Evidence:* `lorebooks/overview.md:9` — "Marinara Engine dodaje tekst
tego wpisu do promptu" (frozen name, declined loanword); `CONFIGURATION.md:18` —
"klucze API dostawców AI, postacie i opcje czatu". Full paradigms in §6.

**RR-2 — Why the freeze.** A declined product name fragments the docs viewer's
literal substring search: "Marinarze" does not contain-match "Marinara". Recorded
in PR #4235 and in `CONTRIBUTING.md:238`. The rule's *effect* is verified (R-8);
the search-behavior claim is not observable from pack bytes.

---

## 3. Core terminology

Table conventions: **Term** is the English source word. **Pack's term** is the
form the shipped `pl/` pack uses, with the inflections it actually shows.
**Banned** lists alternates that must not be introduced (including forms that are
*correct Polish* but split the substring search, and forms that are reserved for a
different sense). **Evidence** is one file in the pack that shows the term.

| # | English term | Pack's term | Banned alternates | Evidence |
|---|---|---|---|---|
| R-21 | prompt | `prompt`, declines fully: promptu, promptem, prompcie, prompty, promptów | podpowiedź (reserved: tooltip), monit, polecenie (reserved: shell command), zachęta, znak zachęty | `chats/peek-prompt.md:5` |
| R-22 | prompt (first-use gloss) | "prompt to tekst, który Marinara wysyła do AI" — in parentheses on first use per file | ad-hoc paraphrases of the gloss | `lorebooks/entries.md:5`, `game/storyboard.md:5` |
| R-23 | token | `token`, declines: tokeny, tokenów, tokenach | żeton (reserved: poker chips, `conversation/table-games.md:109`), znacznik | `chats/slash-commands.md:17` |
| R-24 | token (first-use gloss) | "token to mały kawałek tekstu" / "jednostka, którą większość dostawców AI mierzy i rozlicza tekst" | — | `chats/messages.md:95`, `lorebooks/entries.md:19` |
| R-25 | preset | `preset`, declines: presetu, presetem, presety, presetów | ustawienie wstępne, szablon (bare — reserved: template), profil (reserved: settings profile / persona profile) | `prompts/presets.md:7` |
| R-26 | lorebook | `lorebook`, declines: lorebooka, lorebookiem, lorebooki, lorebooków | księga wiedzy (this is the app's `pl.json` UI string — see §7 residual 10), zbiór wiedzy, kompendium | `lorebooks/overview.md:7` |
| R-27 | World Info | `World Info` — kept English as the stated synonym of lorebook | Informacje o świecie | `lorebooks/overview.md:7` |
| R-28 | lorebook entry | `wpis` (wpisu, wpisy, wpisów) | pozycja, rekord, notka | `lorebooks/entries.md:5` |
| R-29 | keyword / key | `słowo kluczowe` (słowa kluczowe, słów kluczowych) | klucz, hasło | `agents/custom-agents.md:122` |
| R-30 | character card | `karta postaci` | karta znaku, karta bohatera | `FAQ.md:99` |
| R-31 | chat (the object) | `czat`, fully assimilated and declined: czatu, czacie, czatem, czaty, czatów, czatach | chat (English spelling in Polish prose), pogawędka, konwersacja | `CONFIGURATION.md:18` |
| R-32 | conversation (human sense) | `rozmowa` | — (do not use `rozmowa` for the chat object; that is `czat`) | `agents/built-in-agents.md:153` |
| R-33 | message | `wiadomość` (wiadomości, wiadomościach) | komunikat (reserved: system/error message, `TROUBLESHOOTING.md:330`) | `chats/messages.md:95` |
| R-34 | agent | `agent`, declines: agenta, agentem, agenci, agentów | asystent (reserved for Professor Mari), bot | `agents/built-in-agents.md:7` |
| R-35 | connection | `połączenie` (połączenia, połączeniu) — gloss "zapisany skrót do dostawcy AI" | łącze, konfiguracja połączenia | `chats/chat-settings.md:28` |
| R-36 | provider | `dostawca (AI)` (dostawcy, dostawców) | usługodawca, provider | `connections/connecting-to-a-provider.md:7` |
| R-37 | launcher | `program uruchamiający` (programy uruchamiające) ×46 is the dominant form; two rival forms survive — `launcher` in `UPGRADING.md`, `skrypt startowy` throughout `installation/macos-linux.md` — see §7 residual 1 | uruchamiacz (0 hits), skrypt uruchomieniowy | `TROUBLESHOOTING.md:324`, `CONFIGURATION.md:278` |
| R-38 | update (noun) | `aktualizacja` (aktualizacje, aktualizacji) | uaktualnienie (0 hits pack-wide), upgrade | `UPGRADING.md:19` |
| R-39 | apply (an update) | `wgrać` / `wgrywanie` / `wgranie aktualizacji` | zastosować aktualizację (reserved for the *remote* apply framing, `installation/windows.md:213`), zaaplikować, nałożyć | `CONFIGURATION.md:239` |
| R-40 | release channel | `kanał wydań`; channel switch = `zmiana kanału` | kanał wersji, tor wydawniczy | `UPGRADING.md:128`, `CONFIGURATION.md:237` |
| R-41 | checkout (a Git working copy) | `kopia repozytorium`; the literal string `git checkout` stays frozen in quotes | kopia robocza (**reserved**: an editor draft, `agents/hierarchical-maps.md:100`), wypożyczenie, kasa | `TROUBLESHOOTING.md:39`, `UPGRADING.md:33` |
| R-42 | development checkout | `deweloperska kopia repozytorium` | deweloperska kopia robocza | `CONFIGURATION.md:238` |
| R-43 | loopback | `pętla zwrotna` | interfejs zwrotny, localhost (as a translation) | `CONFIGURATION.md:238` |
| R-44 | wake lock | `blokada uśpienia`; the commands `termux-wake-lock` / `termux-wake-unlock` stay byte-exact in backticks | blokada wybudzenia, wake lock (untranslated in prose) | `TROUBLESHOOTING.md:324`, `:326` |
| R-45 | battery optimization | `optymalizacja baterii` (wyłącz … optymalizację baterii) | oszczędzanie baterii, optymalizacja zużycia energii | `TROUBLESHOOTING.md:326` |
| R-46 | background activity | `działanie w tle` (zezwól aplikacji Termux na działanie w tle) | aktywność w tle, praca w tle | `TROUBLESHOOTING.md:326`, `:332` |
| R-47 | memory (RAM) / in memory | `pamięć`; residency = `trzymać w pamięci`, `żyć wyłącznie w pamięci` | RAM (as a prose noun outside hardware requirements) | `CONFIGURATION.md:155`, `characters/bot-browser.md:116`, `TROUBLESHOOTING.md:182` |
| R-48 | dropped from memory / evicted | `usuwany z pamięci (nigdy z dysku)`; the concept = `usuwanie z pamięci` | eksmisja, wyrzucanie, usuwanie danych (ambiguous with deletion) | `CONFIGURATION.md:155` |
| R-49 | least-recently-used | `najdawniej używany` | najrzadziej używany (that is LFU, a different policy), ostatnio nieużywany | `CONFIGURATION.md:155` |
| R-50 | memories (agent memory vault) | `wspomnienia` (wspomnienie, wspomnień) — distinct from R-47 `pamięć` | pamięci (plural of RAM sense) | `TROUBLESHOOTING.md:163`, `agents/built-in-agents.md:153` |
| R-51 | phone memory | `pamięć telefonu` | pamięć urządzenia mobilnego | `TROUBLESHOOTING.md:347` |
| R-52 | cache | prose: `pamięć podręczna` (w pamięci podręcznej) ×24; developer docs keep `cache` with an apostrophe before Polish endings (`cache'u` ×2) | bufor / buforowanie (**leaks twice** for *prompt caching* — §7 residual 12), podręczna pamięć (word order), keszowanie | `TROUBLESHOOTING.md:80`, `development/frontend.md:559` |
| R-53 | backup | `kopia zapasowa` (kopię zapasową, kopii zapasowych) | backup (in Polish prose), zabezpieczenie danych | `FAQ.md:132`, `UPGRADING.md:19` |
| R-54 | snapshot | `migawka` (migawki, migawkę) | zrzut (reserved: screenshot/dump), stan zapisany, snapshot | `characters/creating-and-editing-characters.md:128`, `agents/hierarchical-maps.md:381` |
| R-55 | checkpoint | `punkt kontrolny` (×17) | checkpoint (**reserved**: the ComfyUI/LTX model file, `game/ltx-2-3-storyboards.md:43`), punkt zapisu | `agents/built-in-agents.md:153` |
| R-56 | extension | `rozszerzenie` (rozszerzenia, rozszerzeń); the panel/menu name **Extensions** stays English | dodatek (**reserved**: glosses the **Addons** settings section, `CONFIGURATION.md:312`), wtyczka (reserved: a build-tool plugin, `development/frontend.md:372`), plugin | `CONFIGURATION.md:57`, `development/personal-extensions.md:93` |
| R-57 | NPC | `NPC` frozen and undeclined, behind the carrier noun `postać`: `postać NPC`, `postaci NPC`; first-use gloss "(postaci niezależnej)" | BN, NPC-e, NPC-ów, postać niezależna as the standing term | `game/dice-and-skill-checks.md:68`, `game/party-and-npcs.md:79` |
| R-58 | persona | `persona` (persony, personie, person) — gloss "postać, w którą się wcielasz" | profil użytkownika (ambiguous with settings profile), awatar | `characters/personas.md:7`, `chats/slash-commands.md:98` |
| R-59 | slash command | `komenda slash` (komendy slash, komendę) | polecenie slash, ukośnikowe polecenie | `chats/slash-commands.md:1` |
| R-60 | shell / CLI command | `polecenie` (poleceniem, polecenia) | komenda (reserved for R-59), rozkaz | `TROUBLESHOOTING.md:23`, `FAQ.md:15` |
| R-61 | sprite | `sprite` with an ASCII apostrophe before Polish endings: sprite'y, sprite'ów, sprite'ami, sprite'a | sprajt, duszek, spritey (no apostrophe) | `CONFIGURATION.md:104`, `characters/sprites.md:12` |
| R-62 | swipe (response variant) | `swipe` with apostrophe: swipe'y, swipe'em | przesunięcie, machnięcie | `agents/hierarchical-maps.md:379` |
| R-63 | variant (of a response) | `wariant` (warianty, wariantów) | wersja (reserved: version) | `TROUBLESHOOTING.md:260` |
| R-64 | widget | `widget` in Latin spelling, declines: widgety, widgetach, widgetów | widżet (0 hits in the pack; this *is* the app's `pl.json` spelling — see §7 residual 10) | `game/hud-widgets.md:1`, `roleplay/hud-and-trackers.md:3` |
| R-65 | tracker | `tracker` (trackery, trackerów) | śledzik, monitor | `CONFIGURATION.md:206`, `roleplay/hud-and-trackers.md:3` |
| R-66 | HUD | `HUD` frozen and undeclined, behind the carrier `pasek HUD` | interfejs nagłówkowy, HUD-u | `roleplay/hud-and-trackers.md:3`, `roleplay/getting-started.md:9` |
| R-67 | branch (chat or Git) | `gałąź` (gałęzi, gałęzie) | odnoga, branch | `CONFIGURATION.md:316` |
| R-68 | summary | `podsumowanie` (podsumowania); the shortened text = `streszczenie` | skrót, sumaryzacja | `FAQ.md:128` |
| R-69 | embedding | `embedding` (embeddingów, embeddingi) | osadzenie, wektor (reserved: vector) | `CONFIGURATION.md:15`, `agents/memory.md:36` |
| R-70 | macro | `makro` (makra) | makropolecenie | `agents/custom-agents.md:166` |
| R-71 | sandbox | `piaskownica` (piaskownicy) | sandbox, izolatka | `FAQ.md:145`, `TROUBLESHOOTING.md:419` |
| R-72 | theme (CSS) | `motyw` (motywu, motywy) | temat, skórka | `appearance/custom-css-themes.md:31` |
| R-73 | sticker | `naklejka` (naklejki) | stiker, nalepka | `characters/galleries.md:43` |
| R-74 | badge | `plakietka` (plakietkę) ×25 | odznaka (**reserved**: the collectible achievement badge, `home/achievements.md:7`), znaczek | `agents/custom-agents.md:40`, `lorebooks/overview.md:35` |
| R-75 | tooltip | `podpowiedź` ("jej podpowiedź brzmi **Edit theme CSS**") | dymek (**reserved**: the chat message bubble / `.mari-message-bubble`, `appearance/card-css-theming.md:83`), tooltip, chmurka | `appearance/custom-css-themes.md:31` |
| R-76 | toggle / switch | `przełącznik` | suwak (reserved: R-77), włącznik | `CONFIGURATION.md:31` |
| R-77 | slider | `suwak` | pasek przewijania | `appearance/appearance-settings.md:90` |
| R-78 | dropdown | `lista rozwijana` | rozwijane menu, dropdown | `UPGRADING.md:128` |
| R-79 | checkbox | `pole wyboru` | checkbox, kratka | `characters/bot-browser.md:77` |
| R-80 | placeholder text | `tekst zastępczy` | placeholder (**reserved**: the byte-exact English label **Upload a 1x1 placeholder…**, `media/comfyui.md:141`), tekst podpowiedzi | `REMOTE_ACCESS.md:190`, `lorebooks/overview.md:33` |
| R-81 | tab | `zakładka` (zakładce, zakładki) | karta (reserved: character card / browser tab — "w osobnej karcie", `agents/built-in-agents.md:186`) | `FAQ.md:51` |
| R-82 | panel | `panel` (panelu, panele) | okienko (**reserved**: a small floating/minimized window, `conversation/calls.md:159`) | `lorebooks/overview.md:25` |
| R-83 | modal / dialog | `okno` (okno **Create Lorebook**, w oknie) | modal, dialog, okienko dialogowe | `lorebooks/overview.md:29`, `CONFIGURATION.md:124` |
| R-84 | folder (on disk / in library) | `folder` (folderu, foldery, folderach) | katalog (reserved: R-85), teczka | `CONFIGURATION.md:26`, `lorebooks/overview.md:37` |
| R-85 | catalog (of agent packages) | `katalog` | sklep, repozytorium (reserved: Git repo) | `CONFIGURATION.md:20` |
| R-86 | storage (as a subsystem) | `przechowywanie`; the on-disk area = the frozen path `storage` | składowanie, magazynowanie | `CONFIGURATION.md:22`, `data/where-data-is-stored.md:21` |
| R-87 | restart | `restart` / `uruchomić ponownie` (uruchom ponownie) | reset (reserved: **Reset** control), przeładowanie | `CONFIGURATION.md:92`, `TROUBLESHOOTING.md:23` |
| R-88 | game master (GM) | `mistrz gry`; the character name **GM** stays English | narrator (reserved: Narrative Director) | `FAQ.md:55` |
| R-89 | party | `drużyna` (drużyny) | grupa, ekipa | `game/party-and-npcs.md:19` |
| R-90 | dice / dice roll | `kość`, `rzut kością` (kostka for the die object) | kostki do gry, dice | `agents/built-in-agents.md:226` |
| R-91 | env default: empty | `pusta` (feminine, agreeing with the implied `wartość`) | puste, brak | `CONFIGURATION.md:154` |
| R-92 | env default: unset | `nieustawiona` in the Defaults column — the pack's **only** occurrence, so treat it as the form to reuse rather than as an attested paradigm; there is no established prose form (`brak ustawienia` and `nieustawione` have 0 hits) | niezdefiniowana, pusta (reserved: R-91) | `CONFIGURATION.md:238` |
| R-93 | env default: off | `wyłączone` | off, nieaktywne | `CONFIGURATION.md:156` |
| R-94 | `0` (unlimited) | `` `0` (bez limitu) `` | nieograniczone, bez ograniczeń | `CONFIGURATION.md:155` |

---

## 4. Typography & punctuation

**R-95 — Straight ASCII double quotes only.** Polish typographic quotes `„…"` are
banned outright, as are curly `""`. *Evidence:* 0 hits pack-wide for U+201E,
U+201C, U+201D; 1500 ASCII `"` across 99 files. `TROUBLESHOOTING.md:330` —
`komunikacie "Opening chat..."`; `UPGRADING.md:133` — `wyświetla ostrzeżenie:
"Staging builds are pre-release tester builds. …"`.

**R-96 — No curly apostrophe.** *Evidence:* 0 hits pack-wide for U+2019, including
inside declined loanwords. (Note this diverges from the app's own `pl.json`, which
writes `sprite’ów` — see §7 residual 10.)

**R-97 — ASCII apostrophe `'` carries Polish endings on Latin-final loanwords.**
*Evidence:* `sprite'y`, `sprite'ów`, `sprite'ami` (`CONFIGURATION.md:104`,
`characters/sprites.md:12`); `swipe'em` (`agents/hierarchical-maps.md:379`);
`cache'u` (`development/frontend.md:215`, `:559`).

**R-98 — No non-breaking spaces, anywhere.** *Evidence:* 0 hits pack-wide for
U+00A0. Polish orthography tolerates NBSP after one-letter prepositions; the pack
does not use it, because it is not a plain ASCII space for search and copy-paste
purposes.

**R-99 — The en dash `–`, spaced, is the default parenthetical/interruption
dash.** *Evidence:* 279 occurrences across 74 files. `CONFIGURATION.md:18` —
"Prawie całą resztę – klucze API dostawców AI, postacie i opcje czatu – ustawia
się w aplikacji"; `lorebooks/overview.md:17` — "każda wzmianka o mieście Eldoria –
twoja albo postaci – sprawia".

**R-100 — Em dash `—` is a minority form confined to a handful of files; do not
introduce new ones.** *Evidence:* 14 occurrences in 7 files, against 279 en
dashes. Within `TROUBLESHOOTING.md` the em dash is the local precedent (lines 49,
260, 326, 330) and the 2026-09-01 delta deliberately followed it; outside that
file, use the en dash. See §7 residual 5.

**R-101 — U+2026 `…` never appears in freeform Polish prose.** Of the 15
occurrences, 12 are byte-exact English UI labels and 3 are elisions carried over
unchanged from the English source inside code spans or code blocks.
*Evidence, labels:* `UPGRADING.md:139` **Checking…**, `data/backup-and-restore.md:30`
**Creating backup…**, `lorebooks/entries.md:31` **Autosaving…** / **Saving…**,
`UPGRADING.md:27` **Creating backup…**, `:135` **Switching…**, `:182`
**Refreshing…**, `characters/creating-and-editing-characters.md:29` **Uploading…**
/ **Embedding…** / **Saving…**, `connections/connecting-to-a-provider.md:34`
**Search models…**, `lorebooks/entries.md:13` **Search entries…**. Each matches
`en.json` exactly (`settings.notifications.customSound.status.loading` =
`"Checking…"`, `ui.panels.advancedsettings.creatingBackup` = `"Creating
backup…"`, `editor.save.uploading` = `"Uploading…"`).
*The 3 non-label uses,* each identical to the English source line:
`TROUBLESHOOTING.md:275` `` `messages.post-unshard-…` `` (elided path),
`agents/built-in-agents.md:160` `` `<context><memory_nags>…</memory_nags></context>` ``
(elided XML body), `development/localization.md:53` `"chat.input.placeholder":
"Napisz odpowiedź…"` (a locale-file example that is Polish in `docs/` too).
Do not add a fourth: outside a quoted label or a mirrored code fence, write out the
sentence. Where the app itself writes three ASCII dots, the pack does too:
`TROUBLESHOOTING.md:330` `"Opening chat..."` = `ui.chat.chatarea.openingChat`.

**R-102 — Decimal separator is a comma.** *Evidence:*
`connections/local-model.md:73` "około 3,2 GB"; `:77` "około 5,9 GB pobierania i
około 7,5 GB RAM".

**R-103 — Thousands separator is a plain space, never a comma.** *Evidence:* 13
space-grouped figures — `conversation/table-games.md:109` "od 100 do 1 000 000";
`development/code-cleanup-audit.md:46` "478 000 linii";
`development/hierarchical-locations-prd-v3.md:356` "2 048 tokenów", `:289` "4 000
znaków"; `extending/writing-personal-extensions.md:225` "1 000 000 bajtów".
(One residual comma-grouped English figure survives — see §7 residual 4.)

**R-104 — Headings never end with a period.** *Evidence:* 0 of 1861 headings.
Question headings keep `?` (24 of them, e.g. `FAQ.md` "## Czym jest karta
postaci?"; `CONFIGURATION.md:5` "## Kiedy warto zmieniać konfigurację?").

**R-105 — No space before `:` `;` `!` `?`.** Polish is not French. *Evidence:* all
13 pack-wide hits for `" [;:!?]"` are inside fenced code blocks (CSS `!important`,
JS `?.`, `!==`); prose has zero.

**R-106 — Bullets that are full sentences end with a period; a fragment series may
be chained with semicolons.** *Evidence:* 2343 of 3184 bullets end with `.`;
`development/personal-extensions.md:93-95` shows the semicolon-chained fragment
style.

**R-107 — Ranges use a plain ASCII hyphen.** *Evidence:*
`agents/built-in-agents.md:200` "(1-100)", "(1-20)"; `chats/slash-commands.md:50`
"`/hide 2-5,9,12`".

**R-108 — `→` is the target UI-path separator, but the pack has not settled.**
*Evidence:* 80 U+2192 across 21 files, of which ~74 are UI paths —
`CONFIGURATION.md:20` "**Agents → Agent Organizer**"; `CONFIGURATION.md:31`
"**Settings → Advanced → Danger Zone**". The remaining ~6 arrows are not paths:
in-world location chains (`agents/hierarchical-maps.md:366` `Tower → Floor 7 →
Alchemy Lab`, `:490`), sort-option labels (`lorebooks/entries.md:14` **Name A→Z**)
and a logical "leads to" (`:377`). Two rival separators are nearly as common — `>`
(74 UI-path occurrences) and the prose connector `, dalej` (28) — so this is a
forward rule, not a description of a consistent pack. See §7 residual 6.

**R-109 — Files are NFC-normalized, LF-terminated, BOM-free, with no trailing
whitespace, and exactly one `# ` H1.** *Evidence:* verified across all 125 files;
0 combining marks pack-wide.

**RR-3 — Why straight quotes.** PR #4235 records two reasons: the app's own Quote
style default is Straight, and mixing quote forms splits search hits. The outcome
is verified (R-95); the app-behavior reasoning is not observable in the pack.

---

## 5. UI labels & glosses

**R-110 — English UI labels are reproduced byte-exactly, in bold.** Casing,
punctuation, ellipsis character and spelling all follow the app string, not
Polish orthography. *Evidence:* `UPGRADING.md:139` **Check for Updates**,
**Checking…**; `characters/creating-and-editing-characters.md:29` **Uploading…**,
**Embedding…**, **Saving…**; each matches `packages/client/src/localization/locales/en.json`
verbatim.

**R-111 — The gloss pattern is: bold English label, one space, Polish gloss in
parentheses.** *Evidence:* 962 instances of `**Label** (gloss)` pack-wide.
`chats/chat-settings.md:28` — "Sekcja **Connection** (połączenie)";
`UPGRADING.md:128` — "**Release Channel** (kanał wydań)";
`agents/custom-agents.md:40` — "przycisk **Save** (zapis)".

**R-112 — The gloss is lowercase descriptive Polish, usually a verbal noun.**
*Evidence:* `CONFIGURATION.md:20` "(agenci, pobieranie agentów)";
`characters/personas.md` "(powiązane postacie)"; `data/backup-and-restore.md`
"(pobranie kopii zapasowej)". Of 962 glosses, 836 begin lowercase, 116 begin
uppercase and 10 begin with something else (a digit, a backtick or a quote). (The
116 capitalized ones are a residual — §7 residual 3.)

**R-113 — Gloss once per document, on first use; later mentions are the bare bold
label.** *Evidence:* `lorebooks/overview.md:3` glosses "**Lorebooks**
(Lorebooki)"; `:25`, `:29`, `:30` then use **Lorebooks**, **New**, **Import**
with icon-shape glosses only.

**R-114 — Icon-only controls get a shape-describing gloss.** *Evidence:*
`lorebooks/overview.md:29` "Przycisk **New** (nowy, znak plus)"; `:30`
"**Import** (import, strzałka w dół)"; `:31` "**Select** (wybór, znak
zaznaczenia)"; `characters/galleries.md:48` "przycisk oznaczania z podpowiedzią
**Tag as emoji or sticker**".

**R-115 — A quoted runtime string (not a control label) is set in straight ASCII
double quotes and needs no gloss.** *Evidence:* `UPGRADING.md:133`; `TROUBLESHOOTING.md:129`
"This parameter is sent to the model"; `integrations/haptic-feedback.md:38`
"Allow this agent to send touch cues during the chat."

**R-116 — A label with no natural Polish gloss stays bare English behind a carrier
noun.** *Evidence:* `TROUBLESHOOTING.md:330` — "kopia z sekcji Support
Diagnostics" (no parenthetical); `agents/approvals-and-agent-suite.md:91` —
"## Panel Cached prompt injections".

**R-117 — A bold label that *does* carry a gloss keeps it even when the label is
long.** *Evidence:* `TROUBLESHOOTING.md:330` — "**Unreachable (request timed
out)** (nieosiągalny, przekroczono limit czasu żądania)"; "**Server unreachable**
(serwer nieosiągalny)".

**R-118 — UI path arrows are glossed as a Polish chain in one parenthesis.**
*Evidence:* `CONFIGURATION.md:20` "**Agents → Agent Organizer** (agenci,
pobieranie agentów)"; `CONFIGURATION.md:31` "**Settings → Advanced → Danger Zone**
(ustawienia, zaawansowane, strefa zagrożenia)".

**R-119 — The pack does not import the app's shipped Polish UI strings as
glosses.** The `pl.json` locale covers only 592 of `en.json`'s 9121 translatable
keys (6.5%; flattened leaf keys, `_meta` excluded), so
almost every label a Polish reader sees is still English — which is why the
English-label-plus-gloss convention holds throughout. Where `pl.json` *does*
translate a label, the pack still uses its own gloss: `pl.json`
`navigation.topbar.lorebooks` = "Księgi wiedzy", while the pack writes "**Lorebooks**
(Lorebooki)" (`lorebooks/overview.md:3`). *Evidence:* both files as cited.

**RR-4 — Forward rule for gloss capitalization.** Write glosses lowercase (R-112).
Capitalize a gloss only when it is verbatim the app's shipped Polish string from
`pl.json` (e.g. "Ustawienia" = `navigation.topbar.settings`). The pack mostly
already behaves this way: **Settings** is glossed `(Ustawienia)` 49 times against
`(ustawienia)` 6, and `Ustawienia` *is* the shipped string. What is genuinely
unresolved is the 116 uppercase glosses overall (R-112) and the 58 labels carrying
more than one gloss (§7 residual 3). This is a cycle ruling because the criterion —
"is this string in `pl.json`?" — was chosen here, not inherited from the pack.

Note for anyone re-deriving this: a pack-wide count of `(Ustawieni*` vs
`(ustawieni*` gives 51 vs 59 and looks like an even split. It is an artifact — the
lowercase bucket is dominated by `(ustawienia czatu)` ×44 glossing **Chat
Settings**, a different label. Always count per label.

---

## 6. Language-specific mechanics

**R-120 — Assimilated loanwords take full Polish inflection.** prompt →
promptu / prompcie / prompty / promptów; token → tokeny / tokenów; czat → czatu /
czacie / czatów; preset → presetu / presety / presetów; lorebook → lorebooka /
lorebooki / lorebooków; agent → agenta / agenci / agentów; tracker → trackery /
trackerów; embedding → embeddingów; widget → widgety / widgetach. *Evidence:*
`lorebooks/overview.md:31` "kilka lorebooków"; `CONFIGURATION.md:15`
"embeddingów"; `chats/slash-commands.md:17` "zużywać tokeny".

**R-121 — Genitive plural of these borrowings is `-ów`.** *Evidence:* lorebooków,
presetów, tokenów, agentów, widgetów, trackerów, promptów — all attested above.

**R-122 — The apostrophe is used only where the Latin stem ends in a silent or
foreign-sounding letter.** `sprite'y` / `swipe'em` / `cache'u` take it (stem-final
silent `e`); `prompty`, `tokeny`, `presety`, `czaty`, `widgety` do not. *Evidence:*
the two groups as cited in R-97 and R-120; no `prompt'y`-style forms occur.

**R-123 — Frozen acronyms take a carrier noun instead of an inflected ending.**
`postać NPC` / `postaci NPC` rather than `NPC-a`; `pasek HUD` rather than `HUD-u`.
*Evidence:* `game/party-and-npcs.md:79` "co każda postać NPC do Ciebie czuje";
`roleplay/hud-and-trackers.md:3` "czym jest pasek HUD w trybie Roleplay". 0 hits
for hyphen-inflected `NPC-` or `HUD-` forms.

**R-124 — First-use glossing of a frozen acronym goes in parentheses after the
carrier phrase.** *Evidence:* `game/dice-and-skill-checks.md:68` — "przekonanie
postaci NPC (postaci niezależnej)".

**R-125 — Impersonal `-się` is the default voice for capability and behavior
statements; the imperative is the default for steps.** *Evidence:*
`CONFIGURATION.md:9` "Konfigurację zmienia się zwykle po to, żeby";
`CONFIGURATION.md:18` "ustawia się w aplikacji, a nie tutaj"; against
`lorebooks/overview.md:25` "Otwórz go z paska bocznego aplikacji."

**R-126 — Possibility is expressed with `da się` / `można` / `warto` / `trzeba`,
never with a gendered past modal.** *Evidence:* `lorebooks/overview.md:31` "da się
naraz wyeksportować"; `UPGRADING.md:19` "Warto ją zrobić"; `FAQ.md:136` "można też
włączyć". 0 hits pack-wide for the conditional forms `-łbyś` / `-łabyś`.

**R-127 — Verbal nouns (`pobranie`, `wgrywanie`, `import`, `zapis`) carry
action-label glosses, keeping them gender-free.** *Evidence:*
`CONFIGURATION.md:221` "kopie zapasowe, czyszczenie danych, wgrywanie
aktualizacji"; `agents/custom-agents.md:40` "**Save** (zapis)".

**R-128 — Polish diacritics are mandatory and complete.** No ASCII-stripped forms
(`pamieci`, `wlacz`, `czesc`) appear in the pack; all 125 files are NFC.
*Evidence:* R-109 plus every quoted line above. Note that intermediate cycle notes
may be written ASCII-stripped for tooling reasons — the pack never is.

**R-129 — Link text is the target file's H1, or a clean prefix of it.**
*Evidence:* the pack has 910 intra-pack `.md` links. 128 of them (in 37 files) use
text that is not literally the target's H1, but 109 of those are clean prefixes —
`FAQ.md` "[Dostęp zdalny]" → H1 "Dostęp zdalny: Basic Auth i lista dozwolonych
adresów IP". Only 19 links (in 10 files) are neither the H1 nor a prefix of it;
they are listed in §7 residual 7. The English source, measured the same way, has
208 non-literal link texts of 912 and 102 non-prefix ones, so the pack really did
normalize link text toward the translated H1 — by roughly 5× on the
non-prefix count.

**R-130 — Code, paths, URLs and link targets are byte-identical to English.**
*Evidence:* comparing all 125 pl files with `docs/`: 0 fence-sequence differences;
link-target lists match on 120 of 125 files, with the 5 differences all being
links present only in the newer English source (upstream drift, §7 residual 9).

---

## 7. QA checks & known traps

### Mechanical checks (run these on any pl pack edit)

Each check is written so that **a non-empty result is a defect**.

**Run every one of these in Python, not `grep`.** Checks 1–3 and 15 all hinge on
`\w` or `\b` next to a Polish diacritic, and command-line `grep` gets that wrong —
see T-5 below, which is the single most dangerous trap on this list. The patterns
are written in Python `re` syntax against `str` (not `bytes`), which is
Unicode-aware by default:

```python
import re, pathlib
files = {p: p.read_text(encoding="utf-8") for p in pathlib.Path("pl").rglob("*.md")}
def check(pattern):
    rx = re.compile(pattern)
    return [(p, i, ln) for p, t in files.items()
            for i, ln in enumerate(t.split("\n"), 1) if rx.search(ln)]
```

1. **Declined product name** — `check(r'Marinar(ze|y|ą|ę|om|ami|ach)\b')`.
   Must be empty (R-8). Also `check(r'\b(w|we|do|z|od|dla|na|przez|pod|przy) Marinar')`
   for missing carrier nouns (R-10) — this one currently returns the 6 known
   residuals in §7 residual 11, so diff against that list rather than expecting
   zero.
2. **Reader gendering** — `check(r'\w+ł[ae]ś\b')`. Must be empty (R-3).
   Extend with `\w+ł[ab]yś\b` for conditionals (also currently 0).
3. **Formal register leak** — `check(r'\bPan(i|u|a|ie)?\b|proszę \w+ć|\bPaństw\w*')`.
   Must be empty (R-2).
4. **Typographic quotes** — grep for U+201E, U+201C, U+201D, U+2019, U+00AB,
   U+00BB. Must be empty (R-95, R-96).
5. **Non-breaking space** — grep for U+00A0. Must be empty (R-98).
6. **Curly apostrophe in declension** — grep for `’`. Must be empty; the correct
   form is `sprite'y` with ASCII `'` (R-97).
7. **New em dashes** — grep for U+2014 outside `TROUBLESHOOTING.md`. Any hit in a
   file that had none is a regression toward the wrong dash (R-99, R-100). Baseline
   is 14 occurrences in 7 files (§7 residual 5).
8. **Ellipsis in prose** — grep for U+2026 and confirm every hit sits inside a
   bold English label, a quoted app string, or one of the 3 code-span/code-block
   elisions mirrored from English (R-101). Baseline is 15.
9. **English thousands separator** — `check(r'[0-9],[0-9]{3}')` and check each hit
   is a real decimal comma and not a copied English figure (R-103). Two hits are
   expected: `agents/built-in-agents.md:200` (the known residual 4) and
   `REMOTE_ACCESS.md:90` `IP_ALLOWLIST=192.168.1.0/24,203.0.113.42`, which is a
   comma-separated CIDR list, not a number.
10. **Space before punctuation** — `check(r' [;:!?]')` and confirm every hit is
    inside a fenced code block (R-105). Baseline is 13, all fenced.
11. **Heading terminators** — no heading may end in `.` (R-104); every file has
    exactly one `# ` H1 (R-109).
12. **Normalization** — assert `NFC(text) == text` for every file, no BOM, LF
    endings, no trailing whitespace (R-109).
13. **Structural parity vs English** — same file set as `docs/`; identical fenced
    code-block sequence; identical link-target list. The link-target check is what
    catches a translated `#fragment` or a rewritten relative path (R-130).
14. **Link text ↔ H1** — for every intra-pack `.md` link, the link text must equal
    the target's H1 or be a prefix of it (R-129).
15. **Terminology split** — check each banned alternate in §3. The ones that
    currently return **zero** and must stay at zero: `księg\w* wiedzy`, `widżet`,
    `uaktualnieni`, `polecen\w* slash`, `ukośnikow`, `sprajt`, `duszek`,
    `usługodawc`, `skórk`, `stiker`, `nalepk`, `teczk`, `checkbox`, `dropdown`,
    `włącznik`, `makropolecen`, `izolatk`, `kanał\w* wersji`, `wypożyczeni`.
    The ones that return hits **in a reserved sense only** — read the §3 row before
    calling any of them a defect: `podpowied` (tooltip, R-75), `żeton` (poker
    chips, R-23), `szablon`/`profil` (template / settings profile, R-25),
    `komunikat` (system message, R-33), `klucz` (API key, R-29), `kopi\w* robocz`
    (editor draft, R-41), `dymek` (message bubble, R-75), `odznak` (achievement
    badge, R-74), `dodatk` (**Addons**, R-56), `checkpoint` (ComfyUI model file,
    R-55), `okienk` (small floating window, R-82).
16. **Gloss shape** — every new `**English Label**` on first use in a file should
    carry `(gloss)` or sit behind a carrier noun (R-111, R-116); the gloss should
    start lowercase unless it is a verbatim `pl.json` string (RR-4). Count per
    label, never pack-wide — see the note under RR-4.
17. **Manifest** — after any content edit run
    `node scripts/docs-i18n/build-manifest.mjs <pack>/pl --source-commit <sha>`
    then `node scripts/docs-i18n/validate-pack.mjs <pack>/pl` from an Engine
    checkout, and commit content plus manifest together (RR-5). `--source-commit`
    is optional in the script and no shipped pack currently carries a
    `sourceCommit` key — `pl/manifest.json` has only `language` and `files` (125
    entries, matching the 125 `.md` files), as do all nine sibling packs. Passing
    it is still the README's instruction; just do not read its absence in the
    current manifest as a pl-specific defect.

### Tooling traps

**T-1 — ASCII-stripped intermediate notes.** Working notes for this language are
sometimes produced without diacritics (`pamieci`, `wylacz`) because of Windows
console encoding. Never paste from such a note into the pack; re-type with full
diacritics (R-128). When scripting greps on Windows, set `PYTHONIOENCODING=utf-8`
and read/write with `encoding='utf-8'` — the default `cp1252` codec throws on
`ś`, `ż`, `ł` and will silently truncate a scan.

**T-2 — Git Bash `$'\uXXXX'` does not expand.** The `\uXXXX` escape is
not supported in this shell's `$'...'` quoting, so the pattern reaches `grep` as
the six literal characters `\u2014` and matches nothing — another false clean:

```
$ printf '%s' $'\u2014' | xxd | head -1
00000000: 5c75 3230 3134                           \u2014
$ grep -rl $'\u2014' pl/ | wc -l
0                                    # <- wrong, reads as a clean pack
$ grep -rl '—' pl/ | wc -l
7                                    # correct: 7 files carry an em dash
```

Pasting the literal character works, but then you cannot tell by reading the
command whether you pasted an em dash or an en dash — and that is exactly the
distinction R-99/R-100 turn on. Use a Python scan with an explicit `chr(0x2014)`
for every codepoint-level check above.

**T-3 — Cross-file `#fragment` links point at English anchors.** Because link
targets stay byte-identical to English (R-130) while headings are translated, 8 of
the pack's cross-file fragment links have no matching Polish heading slug (e.g.
`lorebooks/overview.md` → `entries.md#authoring-strategy-choosing-the-right-entry`,
`UPGRADING.md` → `TROUBLESHOOTING.md#chats-show-no-messages-after-switching-to-an-older-version`).
This is the intended trade-off, not a bug to "fix" by translating the fragment —
translating it would break the link for every reader whose pack falls back to
English. Do not add same-file fragment links: the pack currently has 0.

**T-4 — Declension is not the only search hazard.** A gloss written two ways
(`(Ustawienia)` vs `(ustawienia)`) splits a reader's literal search just as a
declined name would. Prefer the §3 form over a synonym even when the synonym reads
better.

**T-5 — `\w` and `\b` do not see Polish letters. This is the worst trap here.**
Polish `ą ć ę ł ń ó ś ż ź` are outside ASCII, and a regex engine in byte or
ASCII mode treats them as *non-word* characters. `\w+` then refuses to cross them
and `\b` fires in the wrong places, so a pattern built around a Polish stem
matches **nothing** — and a check whose contract is "empty output means clean"
reports a clean pack that was never scanned. Reproduction, on a line that plainly
contains three banned forms:

```
$ printf 'Jeśli wpisałeś tekst, to zrobiłaś to dobrze. Wybrałeś?\n' > t.txt
$ grep -cE '\w+ł[ae]ś\b' t.txt      # the check as it is tempting to write
0                                    # <- silently, catastrophically wrong
$ grep -cE '[[:alpha:]]+ł[ae]ś' t.txt
1                                    # correct
```

Python's `re` on `str` is Unicode-aware and gets it right
(`re.findall(r'\w+ł[ae]ś\b', t)` → `['wpisałeś', 'zrobiłaś', 'Wybrałeś']`), but
the same pattern on `bytes`, or with `re.ASCII`, returns `[]`. So: decode to
`str`, never pass `re.ASCII`, never scan `bytes`. If a shell grep is unavoidable,
use POSIX classes (`[[:alpha:]]`) and drop `\b` entirely rather than trusting it
next to a diacritic. Note this cuts both ways for verification too — a "0 hits"
result is only evidence of a prohibition (per the header) if the tool that
produced it can see Polish letters at all.

### Known pack residuals (documented, not silently fixed)

1. **Three words for "launcher".** The dominant form is `program uruchamiający`,
   46 occurrences across 6 files (`TROUBLESHOOTING.md` ×16, `CONFIGURATION.md` ×14,
   `installation/windows.md` ×12, `home/professor-mari.md` ×2, `FAQ.md` ×1,
   `UPGRADING.md` ×1). Against it:
   - the bare loanword `launcher`, 12 times in prose — `UPGRADING.md:37`, `:46`,
     `:48`, `:52`, `:62`, `:66`, `:82`, `:85`, `:101`, `:194`, plus `FAQ.md:167`
     and `development/file-storage.md:31`. (`TROUBLESHOOTING.md:270` and `:277`
     also contain the string, but only inside the script path
     `scripts/protect-launcher-data.mjs`, which is code and correctly frozen.)
   - `skrypt startowy`, 11 times, **all** in `installation/macos-linux.md`
     (`:3`, `:70`, `:86`, `:102`, `:104`, `:115`, `:128`, `:132`, `:181`, `:217`,
     `:225`).
     English calls it "the launcher" throughout that file, so this is a whole-file
     divergence, not a slip — and it is the alternate R-37 previously listed as
     banned with 0 hits, which was wrong.

   New text should use `program uruchamiający` (R-37). Do not mass-rewrite
   `installation/macos-linux.md` as a side effect of an unrelated edit; that file
   is internally consistent and deserves its own change.
2. **Capitalized reader pronouns.** 7 mid-sentence `Ciebie` / `Tobie` against 51
   lowercase `ciebie`: `conversation/profiles.md:5` (×2), `:78`,
   `game/party-and-npcs.md:19`, `:79`, `:90`, `:105`. Lowercase is the rule (R-5).
3. **Gloss capitalization split.** 116 of 962 glosses start uppercase (836 start
   lowercase, 10 start with a digit/backtick/quote). Per label the picture is much
   less even than a naive pack-wide count suggests: `**Settings**` is glossed
   `(Ustawienia)` 49 times against `(ustawienia)` 6 — see the note under RR-4.
   Separately, 58 of 609 distinct labels carry more than one gloss — some
   legitimately (icon shape vs meaning, e.g. **Chat Settings** → "ikona koła
   zębatego" / "ustawienia czatu", and it also has "ikona zębatki" and the combined
   "ustawienia czatu, ikona koła zębatego"), some not (**Admin Access** → "dostęp
   administracyjny" / "dostęp administratora"; **Review Agent Outputs** →
   "przeglądanie wyników agentów" / "sprawdzanie wyników agentów").
4. **English thousands separator survives once.** `agents/built-in-agents.md:200`
   — "limit tokenów przywołania (128-16,384)". Polish wants `16 384` (R-103).
5. **Em dashes in 7 files.** 14 U+2014 against 279 U+2013 (R-100):
   `TROUBLESHOOTING.md:49`, `:260`, `:326`, `:330`;
   `agents/custom-agents.md:113`, `:114`; `data/where-data-is-stored.md:21`;
   `development/file-storage.md:35`; `extending/personal-extensions.md:67`;
   `lorebooks/entries.md:189`; `noodle/settings.md:84`.
6. **UI-path separator split — much closer to even than it looks.** `→` ×80 in 21
   files (≈74 of them actual UI paths) against `>` ×74 in 14 files, plus the prose
   connector `, dalej` ×28 in 15 files. The `>` total is 43 occurrences between two
   bold spans (`TROUBLESHOOTING.md:425` "**Settings** > **Advanced** > **Message
   Tools**") and 31 inside a single bold span (`FAQ.md:175` "**Agents > Download
   Agents**"); `, dalej` is at e.g. `agents/agents-overview.md:76`. The split runs
   by file, not by sentence, which is what makes it fixable: `game/storyboard.md`
   (`>` ×14, arrows 0), `settings/settings-overview.md` (8, 0) and
   `extending/writing-personal-extensions.md` (7, 0) never use the arrow at all,
   while `conversation/calls.md` leans on `, dalej` (×11) and
   `agents/hierarchical-maps.md` (arrows ×17, `>` 0) and `CONFIGURATION.md`
   (12, 0) are already clean. Only `TROUBLESHOOTING.md` (arrows ×6, `>` ×15) and
   `FAQ.md` (2, 3) mix the two inside one file. `→` is the target form (R-108) but
   this is a live inconsistency, not a stray residual: converging it is a
   deliberate per-file sweep, not a drive-by fix.
7. **Nineteen link texts that are neither the H1 nor a prefix of it** (R-129),
   in 10 files. The clearest violations, where a title was paraphrased:
   `extending/personal-extensions.md` links to `writing-personal-extensions.md` as
   "Tworzenie rozszerzeń osobistych" (×1) and "przewodnika tworzenia rozszerzeń
   osobistych" (×1) while that file's H1 is "Pisanie własnych rozszerzeń";
   `extending/writing-personal-extensions.md` links back with untranslated text
   "Personal Extensions" (×2) and "Architektura Personal Extension" against the
   Polish H1s "Rozszerzenia osobiste" / "Architektura rozszerzeń osobistych";
   `agents/built-in-agents.md` → `noodle/overview.md` as "Noodle: oś czasu
   społeczności w aplikacji" against H1 "Noodle: wbudowana oś czasu
   społecznościowa"; `characters/colors-and-stats.md` and
   `roleplay/getting-started.md` (×2) → "HUD i trackery" / "HUD i trackery w trybie
   Roleplay" against H1 "Pasek HUD i trackery w trybie Roleplay";
   `FAQ.md` → "PWA na iOS" against H1 "Przewodnik po PWA na iOS / iPadOS";
   `settings/settings-overview.md` → "Muzyka" against H1 "Music DJ: Spotify,
   YouTube i muzyka lokalna". The rest are mid-sentence descriptive links where the
   text is a noun phrase rather than a title (`extending/writing-personal-extensions.md`
   "tabelę platform", "kontekstu aktywnego czatu", "paneli renderowanych przez
   aplikację Marinara"; `roleplay/getting-started.md` "tryb Conversation";
   `lorebooks/overview.md` "Strategia pisania", "Przykład w praktyce";
   `UPGRADING.md` "Po przejściu na starszą wersję czaty nie pokazują wiadomości",
   which is a section title used as whole-file link text;
   `chats/sending-and-streaming.md` "Galerie postaci → Ponowne używanie obrazu z
   galerii w wiadomościach i powitaniach"). Those read fine and are only
   technically R-129 violations; fix the paraphrased titles first.
8. **Third-party name declined 3 times.** `Dockera` / `w Dockerze` at
   `TROUBLESHOOTING.md:245`, `:404`, `:417`, against 22 carrier-noun uses
   (`kontener Docker` ×20, `obraz Docker` ×2). Docker is the only third-party name
   the pack ever declines — `Termux`, `GitHub` and `Windows` are clean. Prefer the
   carrier (R-13).
9. **Upstream drift: 5 English links not yet mirrored.** English `docs/` has since
   gained links absent from the pack — `CONFIGURATION.md#restart-or-hot-reload`;
   `agents/built-in-agents.md` → huggingface.co/GetBeholder/Beholder-GGUF;
   `characters/creating-and-editing-characters.md` →
   `galleries.md#reuse-a-gallery-image-in-messages-and-greetings`;
   `extending/personal-extensions.md` →
   `../TROUBLESHOOTING.md#a-server-extension-says-no-supported-sandbox-is-available`;
   `media/tts-setup.md` → github.com/kyutai-labs/pocket-tts. These are English-side
   additions, not dropped Polish links.
10. **Pack/app vocabulary divergence.** The pack says `lorebook` (R-26) and
    `widget` (R-64) where the shipped `pl.json` says "Księgi wiedzy" and "Widżety
    gry"; the pack says `prompt` (R-21) where `pl.json` says "polecenie"
    (`onboarding.presets.body`). The pack's forms are the standing convention —
    the locale covers only 6.5% of keys, so the docs' readers overwhelmingly see
    English labels, and switching the docs to the sparse UI vocabulary would split
    every prompt/lorebook search (R-119). Flag it if the locale coverage ever
    grows substantially. (The apostrophe diverges too: `pl.json` writes `sprite’ów`
    with U+2019 in 10 strings, the pack writes `sprite'ów` with ASCII — R-96.)
11. **Bare preposition plus the frozen name, 6 times.** R-10 holds for `w`, `we`,
    `do` and `z` (0 hits each), but not for `przez` and `pod`:
    `extending/personal-extensions.md:27` "panelu rysowanego przez Marinara
    Engine", `:67`, `:140`, `:155`; `characters/import-export.md:3` "typy plików
    obsługiwane przez Marinara"; `FAQ.md:37` "nie mogła podszyć się pod Marinara
    Engine". All six read as the frozen name standing in for an accusative, which
    is exactly what the carrier noun exists to avoid. Prefer "przez aplikację
    Marinara Engine" in new text.
12. **`buforowanie` for caching, twice.** `connections/providers-reference.md:30`
    "Obsługuje buforowanie promptu" and `:76` "wysyła wskazówki o buforowaniu"
    translate *prompt caching* with the alternate R-52 bans. The prose form is
    `pamięć podręczna` (24 occurrences); `buforowanie` should become
    `zapisywanie promptu w pamięci podręcznej` or similar. Unrelated `bufor` hits
    at `development/code-cleanup-audit.md:16` and `development/file-storage.md:33`
    are genuine buffers and are fine.

### Recorded rulings without in-pack evidence

- **RR-1** — informal `ty` chosen for cross-pack register consistency (§1).
- **RR-2** — the frozen-name rule exists because declension breaks the viewer's
  literal substring search (§2).
- **RR-3** — straight quotes chosen because the app's Quote style default is
  Straight and mixed quote forms split search hits (§4).
- **RR-4** — forward rule for gloss capitalization: lowercase unless the gloss is
  verbatim a shipped `pl.json` string (§5). The criterion is the ruling; the pack
  largely already complies for **Settings** (49 `(Ustawienia)` vs 6
  `(ustawienia)`), so what this actually resolves is the wider 116-gloss
  uppercase tail and the 58 multi-gloss labels (§7 residual 3).
- **RR-5** — process: after editing, run `build-manifest.mjs` then
  `validate-pack.mjs` and commit content plus manifest together
  (`docs-i18n/README.md`, `CONTRIBUTING.md:244`).
- **RR-6** — process: renames and deletions under `docs/` MUST be mirrored here,
  or a `[docs-i18n] <affected paths>` follow-up issue opened; a translation left
  at an old path is silently ignored by the app (`CONTRIBUTING.md:231`).
- **RR-7** — process: PR #4235 mandates a mechanical declension/address/typography/
  terminology sweep plus an independent language-QA panel before a pack ships;
  §7's checks are the mechanical half of that sweep.
- **RR-8** — process: PR #4235 records runtime verification against a throwaway
  data dir with a materialized pack (viewer categories, titles, diacritic search,
  Settings coverage counts, switch flows) as part of shipping validation.

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**opis postaci**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **temperament**; a ruleset uses **zestaw zasad**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **legendarne akcje**; triggered reactions use **reakcje**
  (AI design, section 16). Neither means a free ordinary turn or an ordinary
  exchange counterattack.
- Keep policy/class identifiers such as Mindless, Protective, Bruiser, Classic,
  Tactical, Traditional and Counterspell recognizable in Latin script. They name
  specific policies or mechanics; translate the explanations, not code values.
- The source intentionally retains historical audits and proposed future work
  alongside implemented boundaries. Preserve those distinctions and the original
  validation limitations; a translated test report is not a new test run.
- In `media/image-providers.md`, keep fal.ai and endpoint/model IDs unchanged.
  **Test Connection** checks configuration; **Test Image** can incur generation
  charges. In `conversation/selfies.md`, preserve the exact case-insensitive
  marker examples and their Conversation-only scope.

These are documented translation choices from this cycle, not a claim of a new
independent native-reader panel review. Existing pack-wide rules still apply.

## Decision-model catchup (2026-09-24)

- Decision model: **model decyzyjny**; decision statement: **stwierdzenie decyzyjne**; activation question: **pytanie aktywacyjne**; threshold: **próg**. Keep UI labels such as **Decision model**, **Activation questions**, and **Decision sidecar** in English, with a native gloss at first mention.
- Keep all example statements, choice values, macro syntax, code fences, URLs and link fragments in English exactly as in the source. Translate explanations and link text. Preserve the distinct no-answer behavior for prompt conditions, lorebook activation and agent activation.
- Wound track: **tor ran**; maintain existing **zestaw zasad** for ruleset. Capability identifiers and catalog keys stay unchanged.
- **Narration Passthrough** replaces the old formatter label **LTX Director Video**; preserve this exact current UI name. PocketTTS now uses the official server by default, with the existing wrapper still supported.

These are documented choices for this catchup, not a claim of independent native-reader review.

## Voice tab and per-character voices (2026-10-03)

- **Preview** is glossed by sense. On an audio control (the Voice tab's
  sample-line button) it is *(Odsłuchaj)*: verbatim the shipped `pl.json` string
  `settings.notifications.customSound.actions.preview` that this button renders,
  hence the capital (RR-4). A visual preview keeps *(podgląd)*
  (`appearance/custom-css-themes.md:26`, `characters/colors-and-stats.md:13`). Do
  not unify the two.
- *AU copy* is **kopia AU** (frozen acronym behind a carrier noun, R-123); *the
  original of an AU copy* is **oryginał kopii AU**. Keep it identical in
  `characters/creating-and-editing-characters.md` and `media/tts-setup.md`.
- The character editor's **Voice** tab gets its one-time gloss *(głos)* in the
  lead sentence of `## Zakładka Voice`, not in the intro and tab-order lists,
  where that file leaves every tab name unglossed.
- Unbolded *Text to Speech* (the feature) takes the carrier **funkcja Text to
  Speech** (`TROUBLESHOOTING.md:260`), glossed once as *(synteza mowy)*; the TTS
  card in **Connections** stays a **sekcja**, never a *karta* (R-81).
- New button glosses: **Use a voice per character** *(osobny głos dla każdej
  postaci)*; **Open Text to Speech settings** *(otwarcie ustawień syntezy mowy)*.
- Build output is **zbudowane pliki aplikacji Marinara Engine** (cf.
  `INSTALLATION.md:28` "gotową, zbudowaną aplikację"); the folder stays in
  backticks behind a carrier noun: **foldery `dist`**.

## Send without wrapper (2026-10-03)

- A section's *wrapper* (its tag or heading) is **opakowanie**, matching the
  pack's existing **format opakowania** / **bez opakowania**
  (`prompts/presets.md`). **Send without wrapper** is a **przełącznik** (R-76)
  glossed once as *(wysyłanie bez opakowania)*.
- Reader-gendered `sam`/`sama` ("decydujesz sam", "ustawiasz sam") is replaced by
  the adverb **samodzielnie** or an emphatic **ty** ("nadal decydujesz ty"), per
  R-3/R-4. Fixed on 2026-10-03 in `media/tts-setup.md`,
  `characters/creating-and-editing-characters.md`, `prompts/presets.md` and
  `chats/group-chats.md`.

## Noodle auto-translation (2026-10-03)

- The Noodle settings section **Translation** keeps the pack's *(tłumaczenie)*
  gloss (`integrations/message-translation.md`), and so does the **Translate**
  button.
- *Translator defaults* are **domyślne ustawienia tłumaczenia** (not *tłumacza*,
  which reads as a human translator). **Save translator defaults** is glossed once
  as *(zapisanie domyślnych ustawień tłumaczenia)*; reuse it when
  `integrations/message-translation.md` documents that button.
- The toggle **Translate posts automatically** is glossed *(automatyczne
  tłumaczenie wpisów)*, following the file's **Professor Mari participates**
  bullet; *post* stays **wpis** in `noodle/settings.md`.
- *Google Translate* in prose takes the carrier **usługa Google Translate**
  (R-13). *Leaving Noodle* is **wyjście z zakładki Noodle**, the carrier from
  `noodle/overview.md`.
- **Reset Noodle Timeline** now first appears in the new `## Translation`
  section, so its one-time gloss *(wyczyszczenie osi czasu Noodle)* sits there,
  parallel to the section gloss *(wyczyszczenie Noodle)*.

## Professor Mari and Search, older-messages note, Re-scan scenes, interactive onboarding (2026-10-11)

Cycle precedents from the #7382 / #7396 / #7372 / #7309 sync:

- **Search** (the `Cmd/Ctrl+K` surface) takes the carrier **wyszukiwarka Search**
  (w wyszukiwarce Search, z wyszukiwarki Search), R-13 style, so a search for the
  English name still hits. A bold **Search** is glossed once as *(wyszukiwarka)*.
  The developer name of the same surface in extension docs, **Command Center**,
  stays English behind the carrier **okno Command Center**. Neither replaces
  *wyszukiwarka dokumentacji* (the docs viewer search).
- The section about the **Quick answers in Search** toggle is headed
  `## Funkcja Quick answers in Search` (R-19 carrier plus control name), which keeps
  the literal label searchable.
- Prof. Mari rename: the bold labels **Ask Prof. Mari**, **Prof. Mari** (the chat
  widget preset, unglossed like **Dottore**), **Continue with Prof. Mari**, **Same as
  Prof. Mari** and **Ask Prof. Mari more…** stay byte-exact. Prose *Mari* becomes
  *Professor Mari*; *a Professor Mari chat* is **czat z Professor Mari**. The
  developer-doc *Mari sprite* in `development/code-cleanup-audit.md` stays *Mari*,
  because English kept it.
- Lowercase English *permissions mode* is **tryb uprawnień**; its mode names stay
  English (**w trybie Manual**). The old prose *Permissions Mode* is retired.
- Her review card is now a **karta zmiany** (change card). Glosses: **Undo**
  *(cofnięcie)*, **Undo until** *(cofnięcie możliwe do)*, **Undo closed** *(cofnięcie
  niedostępne)*, **Not saved** *(nie zapisano)*, **Turn on** *(włączenie)* (replaces
  **Keep & Enable**), **Show all** *(pokaż wszystko)*, **Technical details**
  *(szczegóły techniczne)*, **Apply** *(zastosowanie)*, **Don't apply** *(rezygnacja
  z zastosowania)*, **Delete** *(usunięcie)*, **Put back** *(przywrócenie)* in the
  restore-a-deleted-item sense (the window control in
  `appearance/custom-css-themes.md` keeps *(włożenie z powrotem)*), **Open**
  *(otwarcie)*, **Review** keeps *(przejrzyj)*, **Retry** *(ponów)* (as
  **Retry connection** *(ponów połączenie)*), **Try again** *(ponowna próba)*,
  **Aware of** *(o czym wie)*. A handoff is a **przekazanie**; a context item is an
  **element kontekstu**.
- Quick answers: **Quick answer · Read-only** *(szybka odpowiedź, tylko do
  odczytu)*, **Quick answers** *(szybkie odpowiedzi)*, **Quick answers in Search**
  *(szybkie odpowiedzi w wyszukiwarce)*, **Answer with** *(źródło odpowiedzi)*,
  **Wait after typing** *(czas oczekiwania po wpisaniu)*, **Copy** *(kopiowanie)*,
  **Answer again** *(ponowna odpowiedź)*, **Continue with Prof. Mari**
  *(kontynuacja z Professor Mari)*, **Ask Prof. Mari more…** *(dalsze pytania do
  Professor Mari)*, **Choose a model** *(wybór modelu)*, **Details** *(szczegóły)*.
- Settings: **Search and Professor Mari settings** *(ustawienia wyszukiwarki i
  asystentki Professor Mari)*; **Ask Professor Mari from Search** *(pytania do
  Professor Mari z wyszukiwarki)*; **Enter sends to Professor Mari** *(wysyłanie do
  Professor Mari klawiszem Enter)*, parallel to **Send on Enter** *(wysyłanie
  klawiszem Enter)*. In the settings-overview group lists, the unbolded setting
  names (Ask Professor Mari from Search, Enter sends to Professor Mari, Mini
  Professor Mari visits) stay English, as in the source.
- **Show "older messages not sent" note** keeps its straight ASCII quotes inside the
  bold and is glossed *(pokazanie informacji o niewysłanych starszych wiadomościach)*,
  a verbal noun like **Show rewritten version** *(pokazanie wersji przepisanej)*; the
  note itself is an **informacja**.
- The Professor Mari setting *reply chips* is **kafelki z podpowiedziami**, the same
  chips as the `## Kafelki z podpowiedziami` section of `home/professor-mari.md`.
- `agents/memory.md`: *scene check* is **sprawdzenie sceny** (sprawdzenia scen),
  matching the existing *Standalone scene check interval* gloss; the *scene-end
  check* form *sprawdzenie końca sceny* is retired. *Scene starts* are **początki
  scen**. **Re-scan scenes** *(ponowne skanowanie scen)*, **Re-scan** *(uruchomienie
  skanowania)*; the section `### Ponowne skanowanie scen` has no anchor and sits
  above the `optional-jev-decisions` / `optional-decision-model` anchors.
- *Interactive onboarding* is **interaktywny onboarding** (onboardingu,
  onboardingiem), declined like any assimilated loanword (R-20); the guide's H1 is
  `# Interaktywny onboarding`, and links to it use that text. Do not use
  *wprowadzenie*, which already names the first-run tour (`home/tutorial.md:7`).
  Label glosses: **Interactive onboarding** *(interaktywny onboarding)*, **How
  onboarding works** *(jak działa onboarding)*, **Onboarding Questions** *(pytania
  onboardingu)*, **Add Question** *(dodanie pytania)*, **Help text for players**
  *(tekst pomocy dla graczy)*, **Allow own answer** *(zezwolenie na własną
  odpowiedź)*, **Write your own** *(własna odpowiedź)*, **Available variables**
  *(dostępne zmienne)*, **Rendered preview** *(podgląd wyniku)*, **Create your
  persona** *(utworzenie własnej persony)*, **Create persona** *(utworzenie
  persony)*, **Your Persona** *(twoja persona)*, **Persona & Characters** *(persona i
  postacie)*, **Value** *(wartość)* here (the preset editor's *(tekst wstawiany do
  promptu)* describes a different target). **Variable Name**, **Question (shown to
  user)** and **Multi-Select** reuse the `prompts/preset-variables.md` glosses.
  **Options** is glossed lowercase *(opcje)* per RR-4, against the single older
  *(Opcje)* at `prompts/preset-variables.md:32`. The wizard **Next** is *(dalej)*,
  not the Card Browser page button's *(następna)*.
- Residual 5 update: the three em dashes in the `extending/personal-extensions.md`
  contribution-kinds paragraph became en dashes (R-99) when that paragraph was
  rewritten for `kind: "command"`; that file no longer carries an em dash. The same
  rewrite gave its "obsługiwaną przez Marinara Engine" the carrier noun
  ("przez aplikację Marinara Engine", R-10); the file's other residual 11 uses stay.

These are documented choices for this sync, not a claim of independent native-reader review.

## DeepSeek provider (2026-10-11)

- The reasoning level **Medium** is glossed *(średni)*, completing the Z.AI set
  **Low** *(niski)*, **High** *(wysoki)*, **Maximum** *(maksymalny)*
  (`connections/providers-reference.md:124`); `prompts/generation-parameters.md:43`
  lists the levels unglossed.
- *DeepSeek* stays undeclined behind **usługa DeepSeek** / **model DeepSeek**
  (R-13). *The penalties* are **kary za powtórzenia**
  (`prompts/generation-parameters.md:41`); **Verbosity**, **Top K** and **Top P**
  stay unglossed behind the carriers **ustawienia** / **parametry**.
- *The usual thought display* is **zwykły podgląd myśli**, after the **View
  thoughts** *(podgląd myśli)* gloss (`chats/sending-and-streaming.md:98`), not
  *podgląd myślenia*.

## Game HUD sections and Advanced Memory setup (2026-10-14)

Precedent from the #7604 / #7595 sync (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`):

- Game Mode logs are **dzienniki**, following **Logs** *(dzienniku)* in `game/dice-and-skill-checks.md` and *dziennik walki* in `game/combat.md:79`.
- The **Journal** tab is glossed *(dziennik)* in `game/sessions-and-saves.md`, so prose that names it beside the logs keeps the English name behind the carrier **zakładka Journal** (R-81), and it does not read as one of the *dzienniki*.
- Game dialogs (interrupt, end session, JSON repair, widget editors) are **okna dialogowe**; R-83's bare *okno* would blur them with "Game content in a window" (**treści Game w oknie**). The narration box stays *pole dialogowe Game*.
- Combat panels are **panele walki**; Game choices are **opcje wyboru** (bare *wybory* reads as elections); the Inventory panel is **ekwipunek** in prose, while the widget label **Inventory** stays English.
- Advanced Memory setup: context that is cut off is **odcięty** (*To, co odcięto, zostaje podsumowane*); an excerpt stays **fragment**, introduced with the R-7 copula (*Fragment to dokładne wiadomości z przywołanej sceny*).

## Character recollections (2026-10-14)

Precedent from the #7605 sync (`agents/memory.md`: the new section `### Osobiste wspomnienia postaci` and the Setup priority sentence):

- A character recollection is **osobiste wspomnienie** (osobiste wspomnienia, osobistych wspomnień, osobistym wspomnieniem), always with *osobiste*. Bare *wspomnienia* stays R-50 memories (**Delete all memories** *(usuń wszystkie wspomnienia)*, *wybrane wspomnienia*), and the qualifier keeps the two apart. It also matches the "personal recollections" of the prompt line. Inside one bullet that has already named it, a back-reference may drop the qualifier (*wygenerowane wspomnienie*, *Edytowane wspomnienie*).
- The setting **Character recollections** is glossed once as *(osobiste wspomnienia postaci)*. The section heading and the Setup link text use the same words.
- The translated heading follows the file's `<a id="fixing-memory-problems"></a>` pattern: `<a id="character-recollections"></a>`, a blank line, then `### Osobiste wspomnienia postaci`. The English same-file link `(#character-recollections)` stays byte-identical. T-3's "do not add same-file fragment links" means links the English lacks; a same-file link mirrored from English keeps its target and gets this anchor.
- The four-word copy check is described rather than named: a recollection *powtarza cztery słowa z rzędu* and *zostaje pominięte*. If a later source names it, call it **sprawdzenie kopiowania**, parallel to *sprawdzenie sceny*.
- The prompt-line example `Kaito's personal recollections from this scene: *…*` stays an English code span.
- **Writing character recollections** sits behind the carrier **zadanie**, like *zadanie **Updating continuity***, glossed *(pisanie osobistych wspomnień postaci)*. The badge **Manually edited** sits behind **etykieta**, glossed *(edytowano ręcznie)* like **Not saved** *(nie zapisano)*. The new bare button **Prepare** is glossed *(przygotuj)*, the imperative this file uses for **Prepare existing history** *(przygotuj dotychczasową historię)*.
- "The model is told to" is **Instrukcje nakazują modelowi**, never *polecenie* (R-21, R-60). "Because you edited it" stays gender-free: *bo zostało edytowane przez ciebie*, *jeśli je edytowano* (R-3/R-4).
- Other renderings: "knowledge start" *początek zakresu wiedzy*; "the Helper's room for the scene" *miejsce, jakie model pomocniczy ma na scenę*; "recollection run" *tworzenie osobistych wspomnień*; "a logical character" *postać myśląca logicznie*; "left out of prompts" *nie trafiają do promptów*; "never cut short" *nigdy nie jest ucinane*.

## TTS emotion indicators (2026-10-17)

Translation choices for `media/tts-setup.md` in #7763, matching English source `5ae55e73`:

- **Roleplay speaker extractor** is glossed once as *(rozpoznawanie mówców w trybie Roleplay)*, using the guide's speaker-detection wording with the mode carrier required by R-14.
- **Enable emotion indicators** is glossed once as *(włącz oznaczenia emocji)*. Later prose uses *oznaczenia emocji*; voice directions are *wskazówki dotyczące głosu*.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Connections redesign and HTML artifacts (2026-11-01)

Precedents from the #8464 and #8603 catch-up against Engine `staging` `6d96cf919`:

- *Account* is **konto** (konta, kont, koncie, kontem): "**Konto** to jeden klucz,
  jedno logowanie albo jeden adres u dostawcy AI"
  (`connections/connecting-to-a-provider.md:7`). *Connection* stays **połączenie**
  (R-35). Where English now defines it as "one API key, account, or endpoint", the
  gloss is "jeden klucz API, jedno konto albo jeden endpoint (adres) usługi AI"
  (`FAQ.md:83`, `chats/chat-settings.md:133`, `home/welcome.md:55`). R-35's
  *zapisany skrót* gloss still applies in the five files whose English keeps "a
  saved link to an AI provider" (`agents/memory.md:36`,
  `chats/guided-and-impersonate.md:92`, `conversation/getting-started.md:31`,
  `media/animated-expressions.md:17`, `media/illustrator-agent.md:15`). An AI
  *service* is **usługa** ("Marinara obsługuje wiele usług", `FAQ.md:91`);
  *provider* stays **dostawca** (R-36).
- *Endpoint* in that definition is the loanword plus gloss, **endpoint (adres)**. It
  does not replace **punkt końcowy** for API paths
  (`connections/providers-reference.md:105`) or the bare loanword in
  `connections/local-self-hosted.md:9`. The connection field is **Address**
  *(adres)*. English names the field per file (**Address**, **Endpoint**, **Base
  URL**; also **API key** beside the older **API Key**), so copy each file's label
  (R-110): `local-self-hosted.md:35` mirrors English's own parenthesis as
  **Address** *(nazywane też Base URL)*, and `media/image-providers.md:9` keeps
  **Base URL** *(adres bazowy)* "w połączeniu widoczne jako **Endpoint**".
- The **Jobs** box is **sekcja Jobs**, glossed once *(zadania)*; a job is
  **zadanie** (zadania, zadań), the carrier already used for background tasks
  (2026-10-14). Groups: **Chat** *(czat)*, **Omnibar** *(wyszukiwarka)*, reusing the
  gloss of **Search** (2026-10-11), **Pictures & sound** *(obrazy i dźwięk)*,
  **Behind the scenes** *(za kulisami)*. Rows: **Main** *(główny)*, **Agents**
  *(agenci)*, **Impersonate** *(pisanie za ciebie)*, **Voice (Text to Speech)**
  *(głos, synteza mowy)*, **Decision** *(decyzje)*, **Embeddings** *(embeddingi)*,
  **Image reading** *(odczytywanie obrazów)*; also **Parallel jobs** *(zadania
  równoległe)* and **Max Parallel Agent Jobs** *(maksymalna liczba równoległych
  zadań agentów)*. The Decision row's gear is **ikona zębatki**, then **zębatka**
  (`connections/decision-models.md:51`, `:100`), as in the pack's existing "ikona
  zębatki" (§7 residual 3).
- 2026-11-24 (#9760): the **Jobs** box is retired; the summary is **podsumowanie Jobs** and the page **strona Jobs** (*na stronie **Jobs***), glossed once *(zadania)*, with page parts as **części** and *the gear beside* as *koło zębate obok*; new glosses **All jobs** *(wszystkie zadania)*, **Own model** *(własny model)*, **Follow Agents** *(podążanie za modelem agentów)*, **Saved** *(zapisane)*, **Browse all N models** *(przeglądanie wszystkich N modeli)*, **Low balance** *(niskie saldo)*, **No credit left** *(brak środków)*; **Off** stays bare.
- **Main** stays English in prose behind *model* (**model Main**, *nie masz modelu
  Main*); in the connection docs *model główny* appears only inside glosses:
  **Follow Main** *(podążanie za modelem głównym)*, **Make it my Main model**
  *(ustaw jako mój model główny)*, **Make … my Main** *(ustaw jako mój główny)*.
  English writes that last label with three ASCII dots in `FAQ.md` and
  `chats/managing-chats.md` and with `…` in
  `connections/connecting-to-a-provider.md`; copy each file's form. Status strings
  stay bare and unglossed: **Follows Main**, **follows Main** (lowercase, as in
  English), **Off**, **Needs key**, **Connected**, **This chat only**.
- In the connection docs, **Shuffle** replaces **Random** / **🎲 Random** and *pula
  losowa*. The feature stays English behind **funkcja Shuffle** (R-16), heading
  `## Funkcja Shuffle`; the pool is **pula Shuffle** (*z twojej puli Shuffle*). A
  bold **Shuffle** is glossed *(losowanie)*; **Add to Shuffle** *(dodanie do
  losowania)*, **Remove from Shuffle** *(usunięcie z losowania)*. The **Quick
  Connection Switcher** *(szybkie przełączanie połączeń)* is retired with it. *Puli
  losowego wyboru* in `lorebooks/entries.md:345` is a different feature; leave it.
- Pickers: the **Model for** picker is **okno wyboru Model for**
  (`connections/decision-models.md:45`) or **okno Model for**
  (`connections/connecting-to-a-provider.md:57`), glossed *(model dla)*; **Model for
  this chat** *(model dla tego czatu)*. A generic model picker is **selektor
  modeli** (`connections/organizing-connections.md:34`), the chat's connection
  picker was already a **selektor** (`connections/providers-reference.md:112`), and
  the developer heading *Shared connection picker* is
  `### Wspólny selektor połączeń` (`development/optional-agent-packages.md:27`).
  **Starred** *(oznaczone gwiazdką)*, **Star** *(oznaczenie gwiazdką)*; prose
  **modele oznaczone gwiazdką**, heading `## Modele oznaczone gwiazdką`. This
  retires the connection docs' **Pinned** *(przypięte)* and *przypięte modele*,
  because English renamed them; other features' pinning keeps *przypiąć*.
- Other new glosses. Add-account flow: **Add** *(dodaj)*, **Add account** *(dodanie
  konta)*, **Connect** *(połącz)*, **Done** *(gotowe)*, **Start chatting**
  *(rozpocznij czat)*, **Continue anyway** *(kontynuuj mimo to)*, **Where do I find
  my key?** *(gdzie znajdę klucz?)*, **More options** *(więcej opcji)*, **On your
  computer** *(na twoim komputerze)*, **All providers** *(wszyscy dostawcy)*,
  **Search providers** *(wyszukiwanie dostawców)*, **Built-in model** *(model
  wbudowany)*; image flow: **Add connection** *(dodanie połączenia)*, **Images,
  video & voice** *(obrazy, wideo i głos)*, **Save and test** *(zapisanie i test)*.
  Picker: **All models** *(wszystkie modele)*, **Browse** *(przeglądanie)*, **If it
  fails** *(jeśli zawiedzie)*, **Search all models or paste a model ID**
  *(przeszukiwanie wszystkich modeli lub wklejenie identyfikatora modelu)*, **Search
  models or paste an ID…** *(wyszukiwanie modeli lub wklejenie identyfikatora)*,
  **Needs an image model** *(potrzebny model obrazów)*, **Set up** *(konfiguracja)*.
- Account and model menus: **More actions** *(więcej działań)*, with *trzy kropki*
  (R-114) in `connecting-to-a-provider.md`; **Search models and accounts**
  *(wyszukiwanie modeli i kont)*, **Import account** *(import konta)*, **Export all
  accounts** *(eksport wszystkich kont)*, **Fold all accounts** *(zwinięcie
  wszystkich kont)*, **Open all accounts** *(rozwinięcie wszystkich kont)*, **Show
  only Off or Needs key** *(pokazanie tylko kont wyłączonych lub bez klucza)*,
  **Show cost badges** *(pokazanie plakietek kosztów)*, **Custom settings** *(własne
  ustawienia)*, **Edit account** *(edycja konta)*, **Test account** *(test konta)*,
  **Use this account** *(używanie tego konta)*, **Replace key** *(zastąpienie
  klucza)*, **Add model** *(dodanie modelu)*, **Add image model** *(dodanie modelu
  obrazów)*, **Select models** *(zaznaczanie modeli)*, **Turn off** *(wyłączenie)*,
  paired with **Turn on** *(włączenie)*, **Delete account** *(usunięcie konta)*,
  **Make default for…** *(ustawienie jako domyślny)*, **Edit model** *(edycja
  modelu)*, **Move to account…** *(przeniesienie do konta)*, **Group by folder**
  *(grupowanie według folderów)*, **Change picture** *(zmiana obrazka)*. Usage:
  **Usage and balance** *(zużycie i saldo)*, **Usage and limits** *(zużycie i
  limity)*, **Show usage** *(pokazanie zużycia)*, **Show the usage meter on the
  card** *(pokazywanie wskaźnika zużycia na karcie)*, **Add a usage-only key**
  *(dodanie klucza tylko do odczytu zużycia)*, after the existing **Usage only**
  *(tylko odczyt zużycia)*. **Management token** *(token zarządzania, zalecany)*
  folds English's own "(recommended)" into the one parenthesis. **Show subscription
  usage** *(pokaż zużycie subskrypcji)* and the **5-hour window** / **Weekly
  window** checkboxes are retired.
- An HTML artifact (#8603) is **artefakt** (artefakty, artefaktu), the word the
  developer docs already use for release artifacts; context keeps the two apart.
  **HTML Artifacts** is glossed *(artefakty HTML)* and **Documents** *(dokumenty)*:
  the words of `ui/pl.json` `roleplay.commands.html.label` ("Artefakty HTML") and
  `roleplay.commands.document.label` ("Dokumenty"), lowercase per R-112, although
  RR-4 would allow the capital. The section is `## Artefakty na żądanie`
  (`roleplay/getting-started.md:116`). The marker is a **znacznik**; its runtime
  string "used html command" stays English in straight quotes (R-115), and
  `/html [what you want]`, `/html <what you want>` and `[html: prompt="..."]` stay
  byte-exact code spans.
- New `<a id>` anchors follow the 2026-10-14 pattern:
  `choosing-the-model-for-each-job` and `choosing-a-model-for-one-chat`
  (`connections/connecting-to-a-provider.md`), `shuffle`
  (`connections/organizing-connections.md`) and `artifacts-on-demand`
  (`roleplay/getting-started.md`). The anchor
  `the-random-pool-and-quick-connection-switcher` is retired with its English
  heading; no pl link targets it.
- Gloss moved to a new first use (R-113): where English deleted the sentence that
  held a label's first mention, its one-time gloss moved, byte-identical, to the
  next mention: **Connections** *(Połączenia)*
  (`connections/providers-reference.md:238`), **Save** *(Zapisz)*
  (`connections/subscription-clis.md:130`) and **Send Test Message** *(Wyślij
  wiadomość testową)* (`:142`). Their capitals are verbatim shipped `ui/pl.json`
  strings (RR-4), not a new ruling.
- Coined glosses, to recheck when the UI pack ships the keys: `ui/pl.json` has no
  Polish value for any key under `connections.add`, `connections.accounts`,
  `connections.defaults`, `connections.switcher`, `connections.picker`,
  `connections.usage`, `connections.list`, `connections.row` or
  `connections.folders`, so the Connections glosses above were coined here. When the
  keys ship, recheck them for RR-4 capitals and wording drift; R-119 still applies,
  so a shipped string does not replace a gloss automatically. **Behind the scenes**,
  **Pictures & sound**, **Connect** and **Done** reuse the words of "Za kulisami",
  "Obrazy i dźwięk", "Połącz" and "Gotowe" from other keys; **Model for this chat**
  matches `commandCenter.controls.chatModel` "Model dla tego czatu". The stale
  `ui.panels.connectionspanel.importConnection` value "Importuj połączenie" (now
  **Import account** in English) is not a gloss source.

These are documented choices for this catch-up, not a claim of independent
native-reader review.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Precedents from the #8654 / #8657 / chat-profiles (`10d6d34e08`) catch-up against Engine `staging` `7450d4e70`:

- Faceted sprite names (`characters/sprites.md`): the extra words are **kolejne
  słowa** written after the **wyraz twarzy**; *outfit or condition* is "strój albo
  stan postaci". No noun was coined for *facet* or *faceted name*. *A `happy_pajamas`
  sprite* is "sprite `happy_pajamas`" and *any happy sprite* "dowolny sprite happy",
  like the file's "warianty happy".
- A *rig* is **układ kości**, as the MMD paragraph already had it ("nadmiernie
  złożonym układem kości"); *rigged* is **z układem kości** ("model `.glb` z układem
  kości", heading `## Awatary GLB i FBX: modele z układem kości`), and *rig the model
  with Mixamo* is "nadaj modelowi układ kości w serwisie Mixamo" (cf. "Nadaj modelowi
  humanoidalny szkielet"). *Bone* stays **kość** (kości), as in `agents/avatars.md`;
  R-90's dice *kość* is a different sense, kept apart by context. Third-party rig
  sources take carriers (R-13): "z programów i serwisów Mixamo, Unity, …", "w
  konwencji VRoid, VRChat i Oculus", "w konwencji ARKit".
- *Blend shapes* are **blend shape'y** (blend shape'ów, R-97/R-122), introduced as
  "(nazywanych też shape keys albo morph targets)"; those two stay undeclined, like
  the file's "poruszać shape key". *A-pose* is **poza A (A-pose)**, after "w pozie T
  (T-pose)"; *waiting poses* keep **pozy oczekiwania**; *talking nods* are "kiwanie
  głową przy mówieniu".
- The new heading carries `<a id="glb-and-fbx-avatars-rigged-models"></a>` (2026-10-14
  pattern); link text "Awatary GLB i FBX", like "Awatary 3D".
- Glosses: **GLB or FBX model** *(model GLB lub FBX)*, after **MMD PMX model**
  *(model MMD PMX)*; **Import GLB or FBX** *(import pliku GLB lub FBX)*, after
  **Import PMX or ZIP**. **Faces and mouth shapes** and **Avatar type** were already
  glossed earlier in the file and stay bare. The FBX exporter options **Embed Media**
  and **Embed Textures** are another app's labels and stay unglossed, like
  **Get Extensions** and **Preferences** (Blender).
- Profile builder (`chats/settings-profiles.md`): a *slot* and the drop target
  *field* are both **pole**, as the file already called slots; *a single-item field*
  is "pole na jeden element". The **Tools** slot is glossed *(narzędzia)*;
  *multi-select* is described ("przytrzymaj Ctrl (w systemie macOS Command), żeby
  wybrać kilka elementów"); *selection controls* are **kontrolki zaznaczania**; a
  *library sidebar* is **pasek boczny biblioteki**. **Clear selection** is glossed
  *(wyczyszczenie zaznaczenia)*, a verbal noun (R-127) from "Wyczyść zaznaczenie"
  of the other `clearSelection` keys; **None** keeps *(brak)*, as in
  `agents/avatars.md`, the lowercase word of `avatars.vrm.expressions.none` "Brak".
- Coined glosses, to recheck when the UI pack ships the keys: `ui/pl.json` has no
  value for `avatars.glbFbx.*`, `avatars.setup.kind.glbFbx`,
  `chat.settingsProfile.builder.clear` or `chat.settingsProfile.builder.none`, so
  *(model GLB lub FBX)*, *(import pliku GLB lub FBX)* and *(wyczyszczenie
  zaznaczenia)* were set here, and *(brak)* was carried over. *(narzędzia)* is the
  lowercase word of `chat.settingsProfile.builder.slot.tool` "Narzędzia" (R-112).

These are documented choices for this catch-up, not a claim of independent
native-reader review.

## Scoped regex in favorite layouts, embedding test and Termux upgrade (2026-11-02, #8681)

Precedents from the #8681 catch-up against Engine `staging` `db2d6ead7`:

- Renamed connection-editor labels follow English byte-exactly (R-110). **Embedding
  Connection** is now **Embedding provider**, glossed once as *(dostawca embeddingów)*
  (R-36). **Same as this connection** is now **Same as this provider** *(ten sam
  dostawca)*, after the old *(to samo połączenie)*. **Semantic Search (Embeddings)** is
  now **Semantic search (embeddings)**, still unglossed in `lorebooks/semantic-search.md`,
  with the heading `## Panel Semantic search (embeddings)`. **Local Model (sidecar)** is
  now **Built-in model** *(model wbudowany)*, the 2026-11-01 gloss.
- The connection editor's **Advanced** and **More** take the pack's existing glosses
  *(zaawansowane)* and *(więcej)*. **Test embedding** is *(test embeddingu)*, after
  **Test account** *(test konta)*. Its result "1536 dimensions" stays English in
  straight quotes (R-115).
- In prose, the Scoped Regex Scripts mode is **tryb Scoped Regex Scripts**, unbolded as
  in English. **Use preset default** is glossed *(użyj ustawienia domyślnego presetu)*,
  the lowercase shipped `ui/pl.json` `chat.settings.regex.usePreset` string.
  **Scoped regex default** reuses *(domyślny tryb skryptów regex przypisanych do
  postaci)* from `prompts/presets.md:53`, not the shipped "Domyślny regex z zakresem",
  so *scoped* stays **przypisane do postaci** across the pack (T-4). The preset's default
  is **ustawienie domyślne presetu promptu**. The per-script on/off switch is
  **przełącznik samego skryptu** (R-76).
- English now links two translated headings by fragment, so they get `<a id>` anchors
  (2026-10-14 pattern): `the-per-chat-scoped-regex-scripts-setting`
  (`extending/regex-scripts.md`) and `choosing-the-default-profile`
  (`chats/settings-profiles.md`). The link texts are "domyślnym profilu ustawień", a
  descriptive phrase like the English, and "Wybieranie układu dla nowych czatów", the
  target heading.
- Termux: `pkg upgrade` is **aktualizuje / zaktualizuj wszystkie pakiety środowiska
  Termux** (R-38). "Termux does not support upgrading only some packages" is "Środowisko
  Termux nie obsługuje aktualizowania tylko części pakietów" (R-13 carrier). A
  configuration file is a **plik konfiguracyjny**; *press Enter* is **naciśnij Enter**.
  The new heading `### Termux: CANNOT LINK EXECUTABLE "node"` has no prose to translate
  and stays byte-identical to English. The Android message **Could not verify that this
  Marinara Android build can safely read your stored data** stays bold and unglossed,
  like the file's other full-sentence bold messages (**The file is not a readable ZIP
  archive**, `TROUBLESHOOTING.md:396`). *The Android app* there is **aplikacja na system
  Android**, the local precedent (`:425`); *the updated Termux launcher* is
  **zaktualizowany program uruchamiający dla środowiska Termux** (R-37).
- Coined glosses, to recheck when the UI pack ships or refreshes the keys: `ui/pl.json`
  has no value for `connections.embeddingTest.button`, so *(test embeddingu)* was set
  here; `connections.editor.more` and `connections.editor.section.advanced` have none
  either, so *(więcej)* and *(zaawansowane)* were carried over from other files.
  `ui.connections.connectioneditor.embeddingConnection` ("Połączenie embeddingów") and
  `.sameAsThisConnection` ("Takie samo jak to połączenie") still translate the pre-rename
  English, so *(dostawca embeddingów)* and *(ten sam dostawca)* were coined; align them
  when those values are retranslated.
- Found while scanning, not fixed: `TROUBLESHOOTING.md:183` "Zapomniałeś hasła?",
  `:189` "straciłeś dostęp" and `REMOTE_ACCESS.md:314` "nigdy nie ustawiłeś hasła" are
  reader-gendered past forms that R-3 bans (its check reported 0). English did not
  change there, so they await a separate sweep.

These are documented choices for this catch-up, not a claim of independent
native-reader review.

## GPT Image 2.6 and animated GIFs (2026-11-05, #8872)

Precedents from the #8872 mirror against Engine `21da93b590` (`media/image-providers.md`,
`development/optional-agent-packages.md`):

- **Image quality** is glossed once as *(jakość obrazu)*, the shipped `ui/pl.json` value of
  `ui.connections.connectioneditor.gptImageQuality`. Its option **Max** is *(maksymalny)*:
  the shipped options are masculine (`Niski`, `Średni`, `Wysoki`, `Maks.`), as is the reasoning
  level **Maximum** (maksymalny) (2026-10-11).
- A *still* is **nieruchomy obraz**, after *nieruchome sprite'y*
  (`media/animated-expressions.md`) and *obrazy nieruchome* (`game/storyboard.md`); a GIF
  frame is **klatka**. GIF declines with a hyphen, like the attested *GIF-y* / *GIF-ów*:
  *GIF-a*, *GIF-ie*.
- **Custom Parameters** now first appears in `### GPT Image 2.6`, so its one-time gloss
  *(parametry niestandardowe)* moved there byte-identical (R-113) and the fal.ai mention is
  bare.
- Numbers follow the English grouping: `8,294,400` is **8 294 400** (R-103), while an
  ungrouped English `2000` stays `2000`, as at `development/optional-agent-packages.md:647`.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed once as *(własne nagłówki żądań)*: *własny* is the
  pack's word for *custom* (`media/comfyui.md:19` "Własny workflow"), *żądanie* its word for
  request ("żądani-" ×276 before this change), lowercase per R-112. `ui/pl.json` has no value for it,
  so the gloss is coined; recheck it when the key ships. **API key** *(klucz API)*, **Video
  defaults** *(domyślne ustawienia wideo)* and **Test video** *(test wideo)* reuse the existing
  glosses (`media/scene-video.md`), not `pl.json`'s "Testuj wideo".
- The heading is `## Korzystanie z proxy wymagającego uwierzytelniania`, a verbal noun like
  `## Korzystanie z obrazów referencyjnych`, with `<a id="use-an-authenticated-proxy"></a>`
  above it (2026-10-14 pattern). Both same-file links use that heading as link text.
- *Proxy* stays the indeclinable neuter loanword of `REMOTE_ACCESS.md` ("proxy odrzuciło");
  *in front of ComfyUI* is **przed ComfyUI**. *Headers* are **nagłówki HTTP** in prose, so they
  do not read as UI headers. *Credentials* are **dane uwierzytelniające**
  (`connections/providers-reference.md:107`); *secrets* are **sekrety** (`REMOTE_ACCESS.md`);
  *a scheme* (`Basic ...`) is **schemat uwierzytelniania**; *sent as-is* is **wysyłana bez
  zmian**. *Account exports leave the key out* is "Eksport konta nie zawiera klucza API", after
  `connections/organizing-connections.md:105`. *ComfyUI answers 401 or 403* is "ComfyUI zwraca
  błąd 401 lub 403", after `TROUBLESHOOTING.md` "zwraca błąd 403".

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- **Apply to** is glossed *(zastosowanie do)*, the verbal noun already at `characters/sprites.md:94`
  (R-112, R-127), not `ui/pl.json`'s "Zastosuj do" (R-119). Other new glosses: **In use:**
  *(w użyciu)*, as for **Map position:** (pozycja na mapie); **This chat** *(ten czat)*;
  **All chats (default)** *(wszystkie czaty, domyślnie)*; **From** *(od)*;
  **Default** *(domyślny)*; **Use default** *(użycie domyślnego folderu)*;
  **Unlink from** *(odłączenie od)*; **Choose Folder** *(wybór folderu)*;
  **Music folder on this device** *(folder muzyki na tym urządzeniu)*;
  **Default music folder on this device** *(domyślny folder muzyki na tym urządzeniu)*;
  **Reinstall** *(ponowna instalacja)*. `ui/pl.json` has no values for the new keys, so these
  are coined; recheck them when the keys ship. The statuses **Needs reinstall** and
  **Not set up** stay bare.
- The heading is `### Osobny folder dla czatu lub postaci`, a noun phrase like
  `### Wybór źródła muzyki`, with `<a id="use-a-different-folder-for-a-chat-or-character"></a>`
  above it; the `game/game-assets.md` link uses it as link text.
- Terms: **czat grupowy**, **gałąź**, **imię postaci**, **profile ustawień**, **eksporty
  czatów** and **agentów**, **środowisko uruchomieniowe** (runtime), **pakiety Python**. A chat
  **odtwarza muzykę z folderu** and a character's folder **obowiązuje** in a chat; a folder
  never "gra". *Missing or out of date* is "brakuje jego plików lub środowiska
  uruchomieniowego albo są one nieaktualne", so each verb gets its own case. In
  `game/game-assets.md` *its settings* is "ustawienia Music DJ w tym czacie", because "jego"
  could mean the chat.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- The tooltip **Open character card** stays bare behind **podpowiedź** (R-75), like the other
  tooltips in the same table ("(podpowiedź **Enable in chat**)"), so it takes no gloss.
  **Game Assets Music Folder** is glossed *(folder muzyki z Game Assets)*, after **Use Game
  Assets music folder** *(użycie folderu muzyki z Game Assets)* in `media/music.md:91`, not
  `ui/pl.json`'s "Folder muzyki Zasobów gry" (R-119); the gloss is coined, so recheck it if
  the pack ever adopts the shipped string. The English capitalises it like the add-agent setup
  string (`ui.chat.musicdjsetupfields.gameAssetsMusicFolder`), while Chat Settings shows the
  field as **Game Assets music folder**, the bare label at `:93`; keep the English casing of
  each.
- **Add Character** *(dodanie postaci)* and **On this device** *(na tym urządzeniu)* keep their
  earlier first-use glosses (`chats/group-chats.md:26`, `media/tts-setup.md:17`); the new uses
  are later mentions or unchanged.
- Terms: the Chat Settings drawer is **panel Chat Settings** as a subject ("Panel **Chat
  Settings** zamyka się"); a character card is **karta postaci** (R-30); members already in
  the chat are "Obecni uczestnicy czatu są zaznaczeni", which avoids a doubled "są"; a group
  member is **uczestnik**. The **This chat** choice is **opcja This chat**, which "pokazuje też
  pole"; a chat still **odtwarza muzykę z** Game Assets or a subfolder. A local voice server is
  **serwer głosu** (`media/tts-setup.md:72`), "na twoim komputerze lub w twojej sieci
  prywatnej".

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`, #8954; `development/optional-agent-packages.md`,
#8951), against Engine `dd85f7b40d`:

- New terms, coined because the pack had no earlier use: the **hosts file** is **plik hosts**
  (the system file's name left bare, not a code span, as in the English); **DNS servers** are
  **serwery DNS**, to which Marinara "wysyła zapytania bezpośrednio"; "in the hosts file or
  DNS" is "w pliku hosts albo w DNS". "Names that only your local network knows" is "nazwy
  znane tylko twojej sieci lokalnej", and "short names without a domain other than
  `localhost`" is "krótkie nazwy bez domeny inne niż `localhost`". This is not the
  `TRUSTED_HOSTS` row's "jednoczłonowe nazwy w sieci lokalnej" (`CONFIGURATION.md:85`),
  because the English wording differs there too.
- `$PREFIX/etc/resolv.conf` stays a code span: "serwery DNS to te zapisane w pliku
  `$PREFIX/etc/resolv.conf`: serwery Google `8.8.8.8` i `8.8.4.4`, chyba że zmienisz ten plik"
  (`CONFIGURATION.md:220`); Termux keeps "w środowisku Termux". The outbound proxy link text
  is "wychodzącym proxy", the indeclinable neuter loanword after `### Wychodzące proxy HTTP`
  (`:408`), and the link keeps `#outbound-http-proxy`, which already has an `<a id>`. In the
  `MARINARA_NOTICES_URL` row (`:324`), "Its host" is "Host tego adresu", because the row's
  subject is the notices file.
- The heading is `### Capability API 1.817: powiadamianie pakietu o utworzeniu gałęzi czatu`
  (`development/optional-agent-packages.md:1133`), a verbal noun like its 1.814 and 1.815
  siblings, with `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>`
  above it; no guide links it yet. A branched chat is **gałąź czatu** (R-67), and "when a chat
  is branched" is "gdy powstaje gałąź czatu". The branch route is **trasa tworzenia gałęzi**,
  after "trasa generowania"; snapshots are **migawki** (R-54); "awaits it once" is "wywołuje ją
  raz i czeka na jej zakończenie"; "logged and ignored" is "zapisywane w logach i ignorowane",
  after "jest zapisywany w logach" (`:344`); "soft seam" keeps **miękki interfejs**; "must
  still cope when it is missing" is "musi sobie radzić także bez tego wywołania".

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (edytor interfejsu), **Whole app** as (cała aplikacja) and **Choose what to change…** as (wybór tego, co zmienić); the heading is "Tło aplikacji i Accent Color". The steps use "Kliknij" and "lista rozwijana".

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (alternatywne pola karty) at its first bold use in
  `creating-and-editing-characters.md` and again in the personas bullet, inside the combined
  **Chat Settings → Card Field Alternatives** (ustawienia czatu → alternatywne pola karty) pair.
  The first rule never names the label; it writes **Chat Settings** bare. The pack calls an
  alternative field **wariant** in this section, so the section label names the card fields it
  holds (*alternatywne pola karty*) instead of inventing a second word for "alternative".
- **Original** takes (oryginał) once, in the paragraph: the picker row restores a field's original
  text, and the pack already writes **oryginalne pole** in the same section.
- Step 2's example title, **Backstory alternative 1**, is the app's own string:
  `ui/pl.json` `ui.cardFields.alternativeTitle` is **{{field}} – alternatywa {{index}}** with
  `chat.settings.inlineEditor.fields.backstory` = Historia postaci, hence
  **Backstory alternative 1** (Historia postaci – alternatywa 1), reusing the dash of the template.
- *Optional* opens the step as **Opcjonalnie:** (`agents/hierarchical-maps.md:76`). *Its title* is
  **jego tytuł**, masculine for **wariant**. *Up to 60 characters* is **najwyżej 60 znaków**, the
  pack's **najwyżej** for a cap (`home/professor-mari.md:133` **najwyżej 60 000 znaków**);
  *leave the name empty to keep the numbered title* is
  **Zostaw nazwę pustą, żeby zachować numerowany tytuł**, with **zachować** for a preserved value.
- *Pick* in the new paragraph is **Wybierz**, as in the section's other steps. *Applies from the
  next reply* is **obowiązuje od następnej odpowiedzi**, after `home/professor-mari.md:262`
  **od jej następnej odpowiedzi**. *The section is hidden* is **Sekcja jest ukryta**, after
  `TROUBLESHOOTING.md:493` **Sekcja pozostaje ukryta**.
- The first rule keeps **Czat może używać tylko jednego wariantu danego pola** and adds
  **albo wybranie innego wariantu w Chat Settings**; **Chat Settings** runs bare after its gloss,
  as in `home/professor-mari.md` and the rest of the file.
- In the personas bullet, *name each alternative* is **Każdy wariant można nazwać** and *switch
  between them* is **między wariantami przełączać się**; the path is
  **Chat Settings → Card Field Alternatives** (ustawienia czatu → alternatywne pola karty), one
  gloss pair for the bold span. No product name is declined (§3).

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page reuses the Game Mode vocabulary: *ruleset* **zestaw zasad**, *sheet* **arkusz** (postaci), *check* **test**, *skill* **umiejętność**, *difficulty* **trudność**, *turn* **tura**, *swipe* **swipe** (kept Latin, in the inflected forms the pack already uses: "swipe'ami", "swipe'a"), *branch* **gałąź**. *Dice card* is **karta rzutu**, the form `game/dice-and-skill-checks.md` uses; *tracker panel* keeps Latin **Tracker Panel**, as `roleplay/hud-and-trackers.md` writes it; a sheet *resource* is **zasoby**, the word `game/rulesets.md` uses.
- Its labels use the pack's gloss form (English bold, Polish in parentheses): **Chat Settings** (ustawienia czatu), **Ruleset** (zestaw zasad), **Build sheet** (utwórz arkusz), **Open sheet** (otwórz arkusz), **Remove sheet** (usuń arkusz), **Add missing sheets** (dodaj brakujące arkusze), **No sheet:** (brak arkusza), **Give Mira a sheet** (daj Mirze arkusz), **Edit ruleset sheet** (edycja arkusza zestawu zasad), **Save sheet** (zapisz arkusz), **Rest** (odpoczynek), **Success** (sukces), **Failure** (porażka). **None** in the picker is (brak), and the UI string `chat.settings.ruleset.none` capitalises it as **Brak** for a bare list entry.
- UI cross-references quote the pack's own translated label in straight double quotes and point with **→**: `chat.settings.ruleset.noMembers` says "Dodaj brakujące arkusze" and `removeMessage` says `Ustawienia czatu → Zestaw zasad`. The strings use the pack's second-person "ty" imperatives (Dodaj, Daj, Usuń, Otwórz) and undeclined product names.
- `game/rulesets.md` gains the Roleplay sentence after the Official/Community bullets and, with it, `<a id="get-a-ruleset"></a>` above **Uzyskanie zestawu zasad**: the new page links `#get-a-ruleset`, and a translated heading yields no English slug.
- **Scroll button** is **Przycisk ze zwojem**, not *Przycisk przewijania*: *Use the character sheets* in `roleplay/rulesets.md` describes the parchment-scroll control (`ScrollText` in `TrackerDataSidebar.tsx`) that opens your persona's sheet, and the pack's word for a parchment scroll is **zwój** (`chats/guided-and-impersonate.md:42`, "zapisana wskazówka, zwój"). Przewijanie stays reserved for actual scrolling, per R-77 (*scrollbar* = pasek przewijania).
- *Dice checks* in `chats/chat-settings.md` is **rzuty kośćmi i testy umiejętności**, the collocation `roleplay/getting-started.md` and every `dice-and-skill-checks.md` link already use — never "testy kośćmi".

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, "Trzy kolory", against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The verb is **skalować** ("Suwak skaluje przezroczystość zapisaną w kolorze pola wiadomości"), matching the pack's use of the verb where a value scales another. *Alpha* is **wartość alfa**. *Fill* is **wypełnienie** (noun) with **ustalać** for the slider, after **Background Color** (kolor tła) wypełnia…; *chat widget* is **widget czatu**, matching **Chat widget style** (styl widgetów czatu). The new paragraph reuses the pack's **Apply preset colors** (zastosowanie kolorów presetu) from the same bold label convention in this file and runs it bare afterwards.

## NovelAI V5 references and automatic defaults (2026-11-25, #9772)

Precedents from the #9772 sync of `media/image-providers.md`: the empty **Steps** and **Prompt guidance** fields show the placeholder *Automatic (23)*, which `ui/pl.json` renders *Automatycznie (23)*; the new paragraph keeps the English label (R-110) and writes **Automatic** (automatycznie); the defaults-table cell is plain **Automatycznie**, like the word defaults in `CONFIGURATION.md`. *Guidance* in prose is **współczynnik guidance**, a carrier noun before the undeclined loanword, because `ui/pl.json`'s Prowadzenie promptu reads poorly next to a number; counts agree as **23 kroki** and **28 kroków**, and decimals take a comma (**5,5**) while model names keep **V4.5**. **Style fidelity (V4.5 only)** takes the carrier noun **ustawienie** and runs bare because the sentence names **wierność stylu**. NovelAI's currency **Anlas** stays Latin and undeclined (5 Anlas za obraz).

## v2.5.3 catch-up (2026-11-28)

Precedents from the catch-up against Engine `staging` `f9fdcdb48d`:

- A *network share* is **udział sieciowy** (w udziale sieciowym, z udziału sieciowego), glossed once per file as *(folder udostępniony w sieci)*; *the share is connected* is **udział jest podłączony**, *disconnected* **odłączony**. The *home folder* is **folder domowy** and the *in-app folder browser* **przeglądarka folderów w aplikacji**, after `data/importing-from-sillytavern.md`. Replacing a folder with a link to another drive is **zastąpienie dowiązaniem**, the pack's *dowiązanie* from `development/optional-agent-packages.md`. The new headings `### Brak dostępu do folderu sieciowego lub zewnętrznego` (`TROUBLESHOOTING.md`) and `## Przechowywanie danych` (`CONFIGURATION.md`) carry `<a id="cannot-access-a-network-or-external-folder"></a>` and `<a id="storage"></a>`, because English now links both by fragment.
- Rulesets: a skill's *check value* is **wartość testu**; a *proficiency tier* keeps **poziom wyszkolenia** (`extending/ruleset-checks.md`); *practice* is **postęp ćwiczenia**, after **Practice meter** (wskaźnik ćwiczenia). New glosses: **Show ranks on the sheet as** (sposób pokazywania rang w arkuszu), **Check value (+2)** (wartość testu), **Rank name** (nazwa rangi), **Dots (●●○)** (kropki), **Roman numerals (II)** (cyfry rzymskie), **Rank number (2)** (numer rangi). In `appearance/custom-css-themes.md` *data attributes* are **atrybuty danych**; ruleset data names such as Health and Gear stay English.
- Packages: *love interests* are **obiekty westchnień (love interests)** on first use; the currency **Starlight** stays Latin and undeclined; **Lines & Veils** (granice i zasłony), **Remind Me** (przypomnij mi), **Nook** (kącik), **Menagerie** (menażeria). *Against the house* is **przeciwko kasynu**; *from a character prompt* is **po zaproszeniu od postaci**, after the invitation wording of `conversation/getting-started.md`.
- Agent guides: **Read how this agent works** (przeczytaj, jak działa ten agent) is the lowercase shipped `ui/pl.json` string; **View source** (wyświetlenie źródła), **Show older versions** (pokazanie starszych wersji), **Show fewer versions** (pokazanie mniejszej liczby wersji) are coined. **What's new** now first appears in `### Czytanie przewodników agenta`, so its *(co nowego)* gloss moved there (R-113).
- Professor Mari's floating window: **Float Prof. Mari** (pływające okno Professor Mari), **Dock Prof. Mari back** (powrót Professor Mari na środek ekranu), **Back to Search** (powrót do wyszukiwarki); the window is **pływające okno**, *dock* is **zadokować**, the *editor companion* is **towarzyszka edytora** (feminine, R-18). *Workspace mode* is **tryb Workspace**, unbolded as in English.
- Picture editing (`media/image-providers.md`): **Edit image** (edycja obrazu), **Edit avatar** (edycja awatara), **Strength** (siła), **Apply edit** (zastosowanie edycji), **Inpaint image** (przerysowanie zamalowanego obszaru), **Noise** (szum), **Reuse original seed** (ponowne użycie pierwotnego ziarna), **Use as avatar** (użycie jako awatara); a painted mask is **namalowana maska**, the source canvas **płótno źródłowe**. Portraits: **Revert to card portrait** (powrót do portretu z karty), **Rewrite portrait prompts with AI** (przepisywanie promptów portretów przez AI). These are coined; recheck them when the UI pack ships the keys.
- Found while scanning, not fixed: `roleplay/rulesets.md:5` "zrobiłeś" and `:41` "skończyłeś" are reader-gendered past forms that R-3 bans. English did not change there, so they await the separate sweep noted on 2026-11-02.

These are documented choices for this catch-up, not a claim of independent native-reader review.

## v2.5.3 security guides (2026-11-28, #9918, #9920, #9924)

- `REMOTE_ACCESS.md` gains `### Dodawanie nagłówka przekazywania` under `<a id="add-a-forwarding-header"></a>`. English now links three older headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` sit above them. *Forwarding header* is **nagłówek przekazywania**, *single-label name* **jednoczłonowa nazwa**, *this computer's own name* **własna nazwa tego komputera**.
- Coined glosses: **These can open Marinara without a password:** (lista urządzeń wpuszczanych bez hasła), **Permissions mode** (tryb uprawnień) and **Too many wrong admin secrets** (zbyt wiele błędnych sekretów administratora), the last after **Too many wrong passwords** in `TROUBLESHOOTING.md`.
- Professor Mari's limits: *dependency patches* **łatki zależności**, *background jobs* **zadania w tle**, *symbolic links* **dowiązania symboliczne**.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

- `prompts/macros.md` gains `### Odwołanie do innej karty przez jej ID` under `<a id="reference-another-card-by-its-id"></a>`, because the macro table and `chats/group-chats.md` link that fragment.
- *Reference* is **odwołanie** (odwołać się do), as in the file's persona paragraph. The suffixes after the ID are **słowa**, a *field word* is **słowo pola**, and the *card added* column is **Dodana karta** with **Brak**.
- **ID Macro Cards** keeps the `prompts/presets.md` gloss (karty wstawiane makrem identyfikatora) behind the carrier **znacznik**. **Author's Notes** (notatki autora) takes the carrier **sekcja** after a preposition (R-15). The unbolded *Author's Note* in `chats/group-chats.md` is Author's Note (notatka autora).
- *Tracker defaults* is **domyślne wartości trackerów** and *RPG attributes* **atrybuty RPG**. Group modes: **w grupie Merged**, **w grupie Individual**, **w grupie Roleplay w trybie Individual**. A *member* is **członek grupy**, a *turn* **tura**, *knowledge range* **zakres wiedzy**, and the `<Bob>` *tags* are **tagi**.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the sync of `agents/hierarchical-maps.md`, `chats/chat-settings.md` and `development/frontend.md` against Engine `4fde7f0e34`, and of `media/tts-setup.md` against `3b0b4a2342`:

- `agents/hierarchical-maps.md` gains `<a id="which-location-text-the-model-reads"></a>` above `### Jaki tekst lokalizacji czyta model` and `<a id="choose-a-destination-and-how-to-travel"></a>` above `### Wybór celu i sposobu podróży`, because the awareness-summary bullet and step 4 of the Story location steps link them. `development/frontend.md` gains `<a id="panel-system-componentspanels"></a>` above `` ### System paneli (`components/panels/`) ``, which the Panels bullet links. The renamed Troubleshooting entries (`### Zakolejkowana podróż ma status Needs review`, `### Podróż krok po kroku nie posuwa się dalej`, `### Miejsce pokazuje komunikat No available route from here`) and the new Chat Settings headings are not linked and carry none.
- World Maps labels are package strings with no `ui/pl.json` key and stay bare, like the old **Set destination** and **Plan route**: **Step by step**, **Travel now**, **Shortest route**, **No available route from here**, **Needs review**, **Show in bar** with **As much as fits**, **Current place only**, **Current and two above** and **Full path**, and **Leave**, **Enter** and **Nearby**. Most take an R-15 carrier: "pod nagłówkiem **Shortest route**", "komunikat **No available route from here**", "status **Needs review**", "w sekcji **Show in bar**", "w grupach **Leave**, **Enter** i **Nearby**". **Next stop** and **Replace move** follow the Polish that describes them: "następny przystanek (**Next stop**)", "czy zastąpić ruch (**Replace move**)". **Talk to Party** (rozmowa z drużyną) and **Talk to GM** (rozmowa z GM) reuse `game/getting-started.md`.
- Terms: a *stop* is **przystanek**, *queued travel* **zakolejkowana podróż** (*po zakolejkowaniu*), *step-by-step travel* **podróż krok po kroku**. The location control is **pasek Story location**, replacing **kontrolka**; the map stays **panel Story map**, **mapa fabuły** in prose. The phone's map pin and the section pin are both **pinezka**.
- The new field table glosses the file's prose words: **Public description** (jawny opis), **Private model memory** (prywatna pamięć modelu), **Awareness summary** (podsumowanie tego, co widać na miejscu).
- Chat Settings: **Search settings…** (wyszukiwanie ustawień) takes the R-112 verbal noun and the carrier **pole**; **Pin Translation to Quick Access** (przypięcie tłumaczenia do szybkiego dostępu), with **szybki dostęp** after `settings.common.quickAccess`; **Edit** (edycja), **Done** (gotowe). Quick Access takes the carrier **pasek**: `## Przypinanie sekcji do paska Quick Access`, "Pasek Quick Access zapisuje się"; the other heading is `## Wyszukiwanie ustawień`.
- Top bar (`development/frontend.md`): the *Home browser tab strip* is **pasek zakładek przeglądarki Home** (**przeglądarka Home** as in `development/optional-agent-packages.md`), the *pasta logo* **logo z makaronem**, an *upright phone* **telefon trzymany pionowo**. The Home button stays **Strona główna**, and Home's main page is **strona główna ekranu Home**.
- Narrator source (`media/tts-setup.md`): **Narrator source** (źródło narratora) and **Same as character voices** (tak jak głosy postaci) are coined; **This device** (to urządzenie) and **Local PocketTTS** (lokalny PocketTTS) are the `ui/pl.json` values in lowercase (R-112); **Built-in model (TTS)** takes the pack's **Built-in model** gloss (model wbudowany), without the "(TTS)" of the `ui/pl.json` value. The *main voice model* is **główny model głosu**, a *source* **źródło**, the *character voices' model* **model głosów postaci**; *Auto-play* in prose is **automatyczne odtwarzanie**, as elsewhere in the file. **Roleplay speaker extractor** (rozpoznawanie mówców w trybie Roleplay) moved its gloss to the new first mention in the narrator section (`:106`, R-113); the emotion-indicators sentence and the **Speak** bullet run it bare, the bullet as **rozpoznawanie mówców**.
- Residuals: `ui/pl.json` says "Rozpoznawanie mówiących w trybie Roleplay" where the pack's gloss says **mówców**, and "Szukaj w ustawieniach" for `settings.common.search`. `chat.settings.find.placeholder`, `chat.settings.quickAccess.*` and `tts.narratorSource.*` have no `ui/pl.json` value yet; recheck these glosses when the UI pack ships them.

These are translation choices, not a new native-reader review.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **waga** (*wagi, wag, wagą*); the input is **pole wagi** (pl. *pola wag*). A *share* is **udział**; a model's *chance* is **szansa**.
- **Weighted Shuffle** is glossed (losowanie ważone), after **Shuffle** (losowanie); the switch heading is `### Losowanie ważone` and the guide heading `### Częstsze losowanie niektórych modeli`. In the genitive the label takes the carrier **przełącznik** (*po wyłączeniu przełącznika **Weighted Shuffle***).
- **Skipped** is a status string: bold English with the carrier **status** and no gloss (*pokazuje status **Skipped***).
- *Hover* is **najedź kursorem na**; *untick* is **odznacz**; *waiting for review* is **czeka na sprawdzenie**; the model picker is **selektor modeli**.
- Structure fix: `configuration/features.md` had `<a id="precedence"></a>` above the Vectors section instead of above `## Pierwszeństwo`, so `#precedence` opened the wrong section. The anchor now sits above `## Pierwszeństwo`, and the new section follows Vectors, as in English.
- `ui/pl.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/pl.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (własny serwer mowy) and **Own music server** (własny serwer muzyki) are coined after the pack's **Own decision server** (własny serwer decyzyjny). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/pl.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (pływające okno czatów) follows **Float Settings**; **Drag and drop it** (przeciągnij i upuść) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **wektory wyszukiwania**; a *range export* is **eksport zakresu**, after **Export a range** (eksport zakresu); characters are matched **po identyfikatorze**, then **po imieniu**.

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/pl.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (pola postaci) and **Default custom fields** (domyślne pola własne) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851 (2026-12-06, #10311)

- New headings in `development/optional-agent-packages.md` carry English anchors: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>`, and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>` (the `api.registerPromptContext` paragraph links `#capability-api-1849-lorebook-management-for-packages`).
- Terms in `development/optional-agent-packages.md`: *lorebook claim* is **przejęcie lorebooka** (`przejęcia lorebooków`, `przejęty lorebook`); *lorebook provider* is **dostawca lorebooków** (`dostawca`); *picker* keeps **selektor** (`przeszukiwalne selektory`), *floating window* keeps **pływające okno**; *help icon* is **ikona pomocy**; *dry run* is **próbny przebieg (dry run)** on first use, then **próbny przebieg**. Package name **Lorebook Manager** stays Latin and undeclined; quoted runtime string `"Handled by <package name>"` stays English (R-115).

These are translation choices, not a new native-reader review.

## Folders inside folders (2026-12-07, #10403, #10404)

- `ui/pl.json` has no `ui.folders.newSubfolder`, `ui.folders.moveFolder`, `ui.folders.topLevel` or `ui.folders.deleteTitle` value yet. **New subfolder** (nowy podfolder) is coined after **New Folder** (nowy folder) and the pack's **podfolder**; **Move folder** (przeniesienie folderu) after **Move to folder** (przeniesienie do folderu). **Top level** (poziom główny) reuses **No folder (top level)** (bez folderu, poziom główny), not `ui/pl.json`'s "najwyższy poziom" (R-119); **Delete folder** (usunięcie folderu) reuses `lorebooks/entries.md`, and the dialog in `chats/managing-chats.md`, now **Delete folder**, keeps that gloss. Recheck them when the UI pack ships those keys.
- *Subfolder* is **podfolder**, *nest* **zagnieżdżać** (`lorebooks/entries.md`), *level* **poziom**, *the folder above it* **folder nadrzędny** (cf. **lokalizacja nadrzędna**, `agents/hierarchical-maps.md`); a picker stays **selektor**.
- The heading `### Foldery w folderach` (`characters/library-organization.md`) carries `<a id="folders-inside-folders"></a>`; six other guides link it with that text.

These are translation choices, not a new native-reader review.

## Wardrobe, floating panels and shared card libraries (2026-12-08, #10070, #10079, #10086)

- Wardrobe is **garderoba**, an outfit **strój**, a transformation **przemiana**, and the **Form** menu **forma**. A default outfit is **domyślny strój**. These follow current `ui/pl.json` (`ui.cards.wardrobe.*`, `ui.chatSettings.wardrobe.form`), with lowercase descriptive glosses under R-112. The wardrobe menu's **Original** is *(pierwotna forma)*, distinct from an original card/version's *(oryginał)*. **Default (name)** is glossed *(domyślny strój z nazwą)*. Evidence: `pl/characters/creating-and-editing-characters.md`, "Ubieranie postaci przy użyciu garderoby"; `pl/chats/chat-settings.md`, Wardrobe bullet.
- Actions use descriptive verbal nouns: **Add outfit** *(dodanie stroju)*, **Add transformation** *(dodanie przemiany)*, **Add image** *(dodanie obrazu)*, **Move to Characters** *(przeniesienie do postaci)*, **Move to Personas** *(przeniesienie do person)* and **Edit in card** *(edycja na karcie)*. **Outfit 1** is *(strój 1)*; **Outfit** *(strój)*; **Transformation** *(przemiana)*; **Prose** *(proza)*; **Image tags** *(tagi obrazów)*. Evidence: `pl/characters/creating-and-editing-characters.md`, wardrobe steps and editor menu; `pl/characters/personas.md`, editor menu and library-move section; `pl/chats/chat-settings.md`.
- **Keyword tags** are *(tagi będące słowami kluczowymi)*: the tags themselves can be keywords and are never sent to the model. **Current Wardrobe** is *(bieżąca garderoba)*. **Change outfits and forms from the story** is *(zmiana strojów i form na podstawie fabuły)*; **Wardrobe instruction** *(instrukcja garderoby)*. Evidence: `pl/characters/creating-and-editing-characters.md`; `pl/agents/built-in-agents.md`, Character Tracker; `pl/prompts/presets.md`.
- Per-picture controls: **Only the outfit** *(tylko strój)*, **Avatar while worn** *(awatar podczas używania)*, **Reference for image generation** *(obraz referencyjny do generowania obrazów)* and **Adjust crop** *(dostosowanie kadrowania)*. The last follows current `ui.noodle.noodlehome.adjustCrop` = "Dostosuj kadrowanie", adapted to R-112's noun form. The shipped pack still lacks `ui.cards.wardrobe.imageAsAvatar` and `ui.cards.wardrobe.imageAsReference`, so the two corresponding glosses are coined. Evidence: `pl/characters/creating-and-editing-characters.md`, avatar and per-picture paragraphs.
- NovelAI labels: **Reference pictures per image** *(obrazy referencyjne na obraz)*, **Prefer same outfit** *(preferowanie tego samego stroju)* and **Character references without their art style** *(obrazy referencyjne postaci bez ich stylu graficznego)*. Documentation keeps established **obrazy referencyjne** where current UI uses **referencje**. Evidence: `pl/media/image-providers.md`, NovelAI precise-reference paragraphs. Existing **Send Avatar References**, **Reference pictures go to**, **Expression Avatars** and **Use expression sprites for tracker portraits** keep their established glosses.
- UI paths keep a single Polish chain: **Chat Settings › Wardrobe** *(ustawienia czatu, garderoba)* and **Images › Sprites** *(obrazy, sprite'y)*. Example labels preserve the literal name: **Outfit · White Raven** *(strój White Raven)* and **Show White Raven in Sprites** *(pokazanie White Raven w sekcji Sprites)*. Evidence: `pl/characters/creating-and-editing-characters.md`.
- Floating-panel text reuses **Float Chats** *(pływające okno czatów)* and **Drag and drop it** *(przeciągnij i upuść)*. **Chats** *(Czaty)* follows current `navigation.topbar.chats`; **Connections** *(Połączenia)* keeps the pack precedent. Evidence: `pl/settings/settings-overview.md` and `pl/chats/managing-chats.md`.

Earlier glossary UI-coverage counts and missing-key notes describe historical snapshots. Current `ui/pl.json` has extensive wardrobe and library-move translations; those historical notes do not establish that these labels remain untranslated. These choices received AI-assisted independent review, not native-human review.

## Scene Summary Prompt, Content Security Policy and cleanSpeechText (2026-12-15, #10837, #10859, #10860, #10839)

- `ui/pl.json` has no `chat.sceneSummary.*` value yet. **Scene Summary Prompt** (prompt podsumowania sceny), **Save as template** (zapisanie jako szablon), **Maximum words** (maksymalna liczba słów) and **Delete template** (usunięcie szablonu, after "Usuń szablon") are coined in `roleplay/scenes.md`. **Built-in default** reuses `ui.chat.summarypopover.builtInDefault`, but its gloss (wbudowany domyślny) agrees with *prompt*, not "Wbudowane domyślne" (R-119). Recheck them when the UI pack ships those keys.
- English dropped the **End and save summary?** step, so the one-time **Yes** (tak) gloss moved to the **Discard** row (`roleplay/scenes.md:44`, R-113).
- `development/optional-agent-packages.md`: *Content Security Policy* stays English and unbolded behind the carrier **zasady** (podlegają zasadom Content Security Policy strony aplikacji Marinara Engine); `development/personal-extensions.md`'s "polityka strony … CSP" is a different sentence and stays. *Clean speech text* is **czyszczenie tekstu mowy** (cleaned text **oczyszczony tekst**), and unbolded *Speak* (the feature) is **funkcja Speak**, after **funkcja Text to Speech**.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/pl.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet. Coined verbal-noun glosses (R-112): **Edit image appearance** (edycja wyglądu na obrazach, ikona palety, with the R-114 shape gloss), **Image appearance** (wygląd na obrazach), **Voice:** (głos), **Automatic** (automatyczny), **Use automatic voice** (użycie automatycznego głosu); recheck them when the UI pack ships those keys. **Preview** (Odsłuchaj) is the shipped string, as in `media/tts-setup.md` (RR-4), and **Random NPC voices** (losowe głosy postaci NPC) keeps that file's gloss. The status line is bold English, no gloss.
- *Scene illustrations* are **ilustracje scen**, an NPC's *look* **wygląd**, a *voice model* **model głosowy**; the Adventure Journal takes the carrier **panel** (`w panelu Adventure Journal`), as the file's heading.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **runda**.
- Two chats *tied together* for a while are **związane**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Menus in the theme guide (#11166)

- `appearance/custom-css-themes.md`: *see-through* is **półprzezroczysty** and *solid* (not see-through) **nieprzezroczysty**; a phone *sheet* is **panel wysuwany od dołu ekranu**, then **taki panel**. An accent *toned down* for readability is **łagodzony**, not **przygaszany**: in `appearance/appearance-settings.md` **przygasać** is a color getting darker, and a very dark accent gets lighter. The three **Use widget … in chat** switches (were **Apply preset …**) are glossed *(użycie czcionki / kształtu / kolorów widgetu w czacie)*.

## The linked chat choice (#11192)

Terms in `chats/connected-chats.md`:

- Glosses: **The Conversation is** (czat Conversation jest), **Out of character** (poza fabułą), **Part of the story** (część fabuły), **Roleplay counts as time together** (Roleplay liczy się jako wspólny czas), **Game counts as time together** (Game liczy się jako wspólny czas).
- *Out of character* (OOC) is **poza fabułą** everywhere in this file, also in the gloss of the label.

These are translation choices, not a new native-reader review.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **aplikacja desktopowa**; the *npm registry* is **rejestr npm**.
- Glosses: **Provider tests** (testy połączenia), which follows the shipped UI pack string, and **Try again** (spróbuj ponownie).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (walka opowiadana) at first use. The section in `game/combat.md` is **Walki Narrated**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (narracja bitwy).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Precedents from `installation/desktop-app.md`, `installation/android-app.md` and the nine guides changed with them:

- The *desktop app* stays **aplikacja desktopowa** (#11285). The *Android app* is **aplikacja na system Android**, now only for `marinara-engine-android-app.apk`. The *Termux APK* (`marinara-engine-android.apk`) is **plik APK dla środowiska Termux**; its launcher screen stays **ekran uruchamiania**. The two headings that still said "Android app" for it were renamed with #11610 (last section).
- *Tray icon* is **ikona w zasobniku**; the *notification area* (Windows) **obszar powiadomień paska zadań**, the *menu bar* (macOS) **pasek menu**, the *system tray* (Linux) **zasobnik systemowy**, a *Linux desktop* **środowisko graficzne**. An *earlier install* is **wcześniejsza instalacja**, *quit* the app **zakończyć pracę aplikacji**, the *data folder* **folder danych**, *moved data folder* **folder został przeniesiony** (no reader gender, R-3).
- Desktop app labels (`desktop.*`) have shipped `ui/pl.json` values, and the app shows them in Polish. Their glosses are those strings verbatim, capitalized as RR-4 allows: **Start fresh** (Zacznij od nowa), **Bring my data** (Skopiuj moje dane), **Copy** (Kopiuj), **Cancel** (Anuluj), **Your data is in the app** (Twoje dane są w aplikacji), **Open Marinara Engine** (Otwórz Marinara Engine), **Open in browser** (Otwórz w przeglądarce), **Check for updates now** (Sprawdź aktualizacje teraz), **Check for updates automatically** (Automatycznie sprawdzaj aktualizacje), **Keep running when the window is closed** (Działaj dalej po zamknięciu okna), **Hardware acceleration** (Akceleracja sprzętowa), **Move data folder…** (Przenieś folder danych…), **Make the folder** (Utwórz folder), **Move** (Przenieś), **Quit Marinara Engine** (Zakończ Marinara Engine), **Install and restart** (Zainstaluj i uruchom ponownie), **Later** (Później), **Open the download page** (Otwórz stronę pobierania), **Try again** (Spróbuj ponownie), **Choose where it is now** (Wskaż, gdzie jest teraz), **Use the default folder** (Użyj domyślnego folderu), and the questions and error titles.
- The Android app's start screen and errors are English only, so their glosses are coined and lowercase (R-112): **Start Marinara Engine** (uruchomienie aplikacji Marinara Engine), **Click here to connect to it** (kliknij tutaj, żeby się połączyć), **Connect to your Engine** (połączenie z twoją aplikacją Marinara Engine), **Scan** (skanowanie), **Change server** (zmiana serwera), **Open the app's settings** (otwórz ustawienia aplikacji), **Finishing your reply** (kończenie odpowiedzi). Full-sentence messages get a full Polish sentence in the parentheses.
- Coined, because `ui/pl.json` has no value yet: **Engine in This App** (Marinara Engine w tej aplikacji), **Connect to another device** (połączenie z innym urządzeniem), **Switch Engine** (zmiana urządzenia), **App Version** (wersja aplikacji), **No phone version yet** (jeszcze bez wersji na telefon). Recheck them when the UI pack ships those keys. **Data** (dane), **Backup & Restore** (kopia zapasowa i przywracanie) and **Server & Updates** (serwer i aktualizacje) follow the current English, not the older `ui/pl.json` values.
- System labels: **Nearby devices** (urządzenia w pobliżu), **Restricted** (z ograniczeniami), **Clear storage** (wyczyść pamięć), **Installed apps** (zainstalowane aplikacje). The macOS Applications folder is **folder Aplikacje**.
- English anchors: every heading of the two new guides that another guide links carries one, and so do `move-an-existing-install-into-an-app`, `desktop-app` and `android-app` in `UPGRADING.md`, `desktop-app-problems`, `android-app-problems` and `android-problems` in `TROUBLESHOOTING.md`, `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`, `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`, and `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **sprawdzanie pisowni**.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **kliknąć prawym przyciskiem myszy**, and an *underlined word* is **podkreślone słowo**. Glosses: **Add to dictionary** (Dodaj do słownika), **Cut** (Wytnij), **Paste** (Wklej), in the menu form that other programs use, like **Copy** (Kopiuj) in the same guide. **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Instalacja przez plik APK dla środowiska Termux" (`installation/android-termux.md`) and "Aplikacja z pliku APK dla środowiska Termux stoi na Connecting albo Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (Dane), **Backup & Restore** (kopia zapasowa i przywracanie).
- "There is no replacement" was already "Nie da się tego obejść." (`installation/android-app.md`, Professor Mari's work on program files).
- 33 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (żądania w tle), with the switches **Marinara notices** (powiadomienia Marinara) and **Background model list refresh** (odświeżanie list modeli w tle). The glosses follow the pack's headings for the same two features.
- "The phone app" is "aplikacja mobilna" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **tryb kodu źródłowego** in prose, and the bold **Source mode** takes the gloss (tryb kodu źródłowego). *The source* is **kod źródłowy**, *the built-in version* is **wersja wbudowana**, *to build* and *a build* are **kompilować, kompilacja**, and *the npm registry* is **rejestr npm**.
- **Build again** is glossed (Skompiluj ponownie).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **przechodzić do nowej wersji**, *a change fits* is **pasować do nowej wersji**, and *the old copy* is **stara kopia**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "Gdy kompilacja się nie uda", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **agent śledzący**, *the short form* of a reply is **krótka forma**, *a whole list* is **cała lista**, and a JSON *key* is **klucz**.
- **Tracker data** (dane trackerów), **All** (wszystkie) and **Custom fields** (własne pola) under **Context Sources** take their glosses from the UI pack. Elsewhere the pack glosses the **Custom fields** switch of **Persona fields** as (pola niestandardowe). That is another control, and the UI pack has no value for it yet.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (myśli agentów) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **myśli**, and one *call* of an agent to its model is **wywołanie**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **bez okna (headless)**. A *headless server* in `REMOTE_ACCESS.md` stays **serwer bez interfejsu**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (zmiana mówiącego) has no value in the UI pack yet. A *speaker* in a group chat is **mówiący**.
- `media/tts-setup.md`: **Voice script & takes** (tekst dla głosu i nagrania) has no value in the UI pack yet. A *whisper* that is read aloud is **szept**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (rozwinięcie edytora), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are glossed like **Finishing in background...** in the same guide.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **zakres**, its *effect* **wpływ** and its *label* **etykieta**. **More options** (więcej opcji), **Bad end** (zły koniec) and **Tracking note** (notatka do śledzenia) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **maska**, the *phrase* it shows is **określenie**, and the *truth* behind it is **prawda**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Data (Settings tab) = Dane
- Server & Updates = Serwer i aktualizacje
- Backup & Restore = Kopia zapasowa i przywracanie
- Debug & Support = Debugowanie i wsparcie
- Player Setup = Konfiguracja gracza
- Conversation Presentation = Prezentacja trybu Conversation
- Weather effects = Efekty pogody
- Reduce motion and effects = Ogranicz ruch i efekty
- Speech-to-text = Zamiana mowy na tekst
- Reply sound = Dźwięk odpowiedzi
- Revision history = Historia wersji
- Model Request Parameters = Parametry żądań do modelu
- Background Requests = Żądania w tle
- Marinara notices = Komunikaty Marinara (kept apart from notifications = powiadomienia)
- App icon = Ikona aplikacji
- Home tabs = karty strony głównej
- Switch Engine = Zmień urządzenie
- Source mode = Tryb kodu źródłowego; built-in version = wbudowana wersja; sandbox = piaskownica
- Professor Mari looks: Klasyczna Mari, Złota Chad Mari, Mari po imprezie, Imprezowa Mari, Zdziczała szopica Mari, Mari na safari, Biurowa Mari
- Backfill Trackers = Uzupełnij trackery; Sync from card = Synchronizuj z karty
- Shared time = Wspólny czas; Follows / Leads / Together = Dostosowuje się / Wyznacza plan / Razem; Redraft = Ułóż na nowo; Out of date = Nieaktualne
- Mask = Maska; masked phrase = określenie maskujące
- Pending influences = Oczekujące wpływy
- Story phone = Telefon w historii
- Part of the story = Częścią historii; Out of character = Poza fabułą
- Outfit = strój; Transformation = przemiana; wardrobe item = element garderoby; Current Wardrobe = Aktualna garderoba
- Negative tags = Tagi negatywne; Image appearance = Wygląd na obrazach
- Voice script & takes = Tekst dla głosu i nagrania; take = nagranie; line = kwestia; speaker = mówiący; emotion cues = oznaczenia emocji
- GM voice = Głos mistrza gry
- Private notes = Prywatne notatki; Re-summarize = Podsumuj ponownie; Keep as is = Zostaw bez zmian; Read behind = Opóźnienie odczytu
- Guidance = wskazówki; Guided re-roll = Ponowne losowanie ze wskazówką
- RPG pools = Pule RPG; Status bars = Paski stanu; Status = Stan; Ranges = Zakresy; Tracking note = Notatka do śledzenia; Bad end = Zły koniec (Dużo to źle / Mało to źle / Żaden)
- DC = ST; recovery check = rzut na odzyskanie sił; basic save = podstawowy rzut obronny; Narrated combat = Opisywany
- Import / Export = Importuj / eksportuj; Native = Natywny; Compatible JSON = Zgodny JSON; PNG Card = Karta PNG; batch ZIP = zbiorczy plik ZIP
- Float X = Otwórz w pływającym oknie: X; Dock back = Przywróć na pasek boczny: X; Back to a full page = Wróć do pełnej strony
- Top level (folders) = Najwyższy poziom; Fold / Open all folders = Zwiń / Rozwiń wszystkie foldery
- Older Summaries = Starsze podsumowania; Recent History = Najnowsza historia; Others' Public Faces = Wizerunki publiczne innych; marker = znacznik
- Tag match mode = Tryb dopasowania tagów (Wszystkie / Dowolny)
- Icon pack = pakiet ikon; Your bag = Twoja torba
- Terms of use = warunki użytkowania; Report (a problem) = Zgłoszenie / Zgłoś problem
- Android app = aplikacja na system Android; Termux APK = plik APK dla środowiska Termux; headless server = serwer bez interfejsu
- 'in chat' = 'w czacie' in the new texts (the older translations mix 'w czacie' and 'na czacie')

Places that a native reader should look at first:

- Presets and appearance: 'Zdziczała szopica Mari' (feral raccoon look) and the jokes in ui.modals.whatsnewmodal.release254.* deserve a native reader for tone
- roleplay.commands.mask.*: 'określenie maskujące' for a masked phrase is my own wording
- ui.personas.personastatstab.direction 'Zły koniec' for Bad end, with 'Dużo to źle / Mało to źle / Żaden'
- 'Konfiguracja gracza' for Player Setup, 'Stan' for Status, 'wpływ' for influence, 'Opisywany' for Narrated, 'Poległa postać' for Fallen, 'rzut na odzyskanie sił' for recovery check: correct, but choices a player may see differently
- ui.presets.addsection.lorebookAfterHint / lorebookBeforeHint: 'ustawione jako późniejsze (po) / wcześniejsze (przed)' is a little stiff
- ui.chatSettings.wardrobe.help: long rule about transformations and default outfits, check that it reads clearly
- ui.modals.whatsnewmodal.release254.paragraphs.settings: the search word 'sidebar' stays English because the settings search accepts it as an English word; chat and item names from the screenshots stay English too
- Older Polish, not changed: settings.modes.conversation/roleplay/game say Rozmowa / Odgrywanie roli / Gra, although mode names stay English elsewhere, and the introduction inserts them
- Older Polish, not changed: desktop.channel.builtInDetail and desktop.channel.noSourceMode still say 'Zaawansowane > Aktualizacje', but that section is now 'Serwer i aktualizacje'; desktop.* texts also write 'Twoje' with a capital letter
- Older Polish, not changed: masculine forms for the user or a character in multiplayer.host.consent ('Przejrzałem'), multiplayer.joinConsent ('Zweryfikowałem'), home.professorMari.widgetDescription ('zagubiony'), chat.presence.status.busy ('Zajęty') and the 'gdy jesteś zajęty' delay text
- Older Polish, not changed: Text to Speech has three names ('Synteza mowy', 'Zamiana tekstu na mowę', and English 'Text to Speech' in ui.characters.voice.* and tts.errors.timeout); I used the card title 'Zamiana tekstu na mowę' in ui.game.gmVoice.recipient
- Older Polish, not changed: Advanced Memory appears both in English and as 'Zaawansowane przywoływanie pamięci' (chat.advancedMemory.title); Impersonate both as 'Impersonate' and 'Podszyj się'; tools are 'funkcje' in ui.panels.functionssection.* and 'narzędzia' elsewhere
- Older Polish, not changed: settings.sections.promptOverrides.title 'Nadpisania poleceń' while prompt is 'prompt' everywhere else; my texts quote the present title
- Older Polish, not changed: ui.game.gamesetupwizard.tactical 'Taktyczny' next to English 'Turn-Based'; ui.agents.agenteditor.knowledgeRetrieval 'Wyszukiwanie wiedzy' while the agent's name stays Knowledge Retrieval; settings.transfer.importLorebook 'księgę wiedzy'; chat.help.targets.widgets.title 'Widżety' where the app says 'widgety'
- Older Polish, not changed: navigation.sidebarHelp.personas says 'na czacie', its new phone version says 'w czacie'; ui.chat.chatsettingsdrawer.videoFirstFrame.prompt_only_avatar quotes the English label 'Send Avatar References', which is translated as 'Wysyłaj referencje awatarów'
- Older Polish, not changed: chat.presence.sceneBusyNotice and multiplayer.host.retryLimitReached quote English button names; ui.chat.slash.usage.impersonate_draft and _post are still in English
- chat.rangeExport.summary uses Polish quotes „ ” while the rest uses straight quotes; I kept them in its new plural forms

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Latest Stable = Najnowsza stabilna ("kanał Najnowsza stabilna" inside sentences)
- Pre-Generation / Parallel / Post-Processing = Przed generowaniem / Równolegle / Przetwarzanie końcowe
- Trigger Cadence = Częstotliwość wyzwalania
- Concurrency limit = Limit równoczesnych żądań; Rate limit = Limit żądań
- Chat Summary (marker) = Podsumowanie czatu; Recent History = Najnowsza historia; Memory Recall = Przywoływanie pamięci
- Lorebook Marker (All / After / Before) = Znacznik lorebooka (wszystkie / po / przed)
- Agent Data = Dane agentów; Character Info = Informacje o postaciach; Dialogue Examples = Przykłady dialogów
- Agent result types: Character Tracker = Tracker postaci, Custom Tracker = Własny tracker, Persona Stats = Statystyki persony, Game State = Stan gry, Context Injection = Wstawianie kontekstu, Frontend Style = Styl interfejsu, Prompt Patch = Poprawka promptu, Text Rewrite = Przepisanie tekstu (the agents themselves keep their English names)
- Avatar styles None / Small Circles / Small Rectangles / Glued Side Panel = Brak / Małe kółka / Małe prostokąty / Przyklejony panel boczny
- Classic Dialogue Box = Klasyczne okno dialogowe; History Above Dialogue Box = Historia nad oknem dialogowym
- Active & Hovered = Aktywny i wskazany; Every Row = Każdy wiersz; Off = Wył.
- Compact / Standard / Expanded = Kompaktowy / Standardowy / Rozszerzony
- Docked / Floating (thoughts) = Przypięte / Pływające; Bubbles / Linear = Dymki / Liniowy
- Custom Music = Własna muzyka; Any Spotify = Całe Spotify; Liked Songs = Polubione utwory
- Popular NSFW = Popularne NSFW; Hot this month / week = Na topie w tym miesiącu / tygodniu; Fresh = Świeże; Recent Hits = Ostatnie hity
- Strict lore = Tylko wiedza; Lore + AI = Wiedza + AI; Game setup = Konfiguracja gry
- Difficulties Casual / Normal / Hard / Brutal = Swobodny / Normalny / Trudny / Brutalny
- Tones Campy / Comedic / Dark / Gritty / Heroic / Serious / Whimsical = Kiczowaty / Komediowy / Mroczny / Surowy / Heroiczny / Poważny / Fantazyjny
- Reputation Devoted / Allied / Friendly / Neutral / Unfriendly / Hostile / Enemy = Oddanie / Sojusz / Przyjaźń / Neutralność / Niechęć / Wrogość / Wróg
- Tactical classes = Łucznik / Wojownik / Uzdrowiciel / Rycerz / Mag / Łotr
- Turn-Based = Turowy (beside Taktyczny and Opisywany)
- Narration badges Direction = Reżyseria, State = Stan, Status = Status, Element = Żywioł, Skill Check = Test umiejętności
- Talkativeness Rare / Quiet / Balanced / Social / Very frequent = Rzadka / Cicha / Umiarkowana / Towarzyska / Bardzo częsta (gadatliwość)
- Check-in = odezwanie
- Calls = Rozmowy głosowe; Cross-Post = Przekierowanie do czatu; Last Card = Ostatnia karta; 8-Ball Pool = Bilard 8-ball
- Emote = ekspresja; Injections = Wstawki; Slash command = Komenda slash
- Idle loop / Talking loop = Pętla bezczynności / Pętla mówienia; tracker art = obraz w trackerze
- Sprite cleanup tools Erase / Wand / Blur / Brush / Clean = Gumka / Różdżka / Rozmycie / Pędzel / Czyszczenie
- Tracker card colors Display = Napisy, Surface = Powierzchnia, Material / Glow / Contrast = Materiał / Poświata / Kontrast; Stage = Tło portretu
- Tracker card stages Ambient / Haze / Plain / Spotlight = Nastrojowe / Zamglone / Gładkie / Z reflektorem; presets Crisp / Soft / Vivid = Wyraźne / Miękkie / Żywe
- AND All / AND Any / NOT All / NOT Any = AND wszystkie / AND dowolny / NOT wszystkie / NOT dowolny; Fired = Aktywacje
- Built-in model = Model wbudowany (one name now; it was also Local Model, sidecar and model lokalny)
- Text to Speech = Zamiana tekstu na mowę; Speech to text = Zamiana mowy na tekst (one name each now)
- Prompt Overrides = Nadpisania promptów (was Nadpisania poleceń)
- Conversation / Roleplay / Game as mode names stay English everywhere, also in Settings, multiplayer, the tour and help; CONVO stays CONVO
- Agent Organizer stays English on its buttons (they still read Pobierz agentów)
- Busy (presence) = Brak czasu; own status Active / Idle / Invisible = Online / Bezczynność / Tryb niewidoczny
- Decision model = Model decyzyjny (window title was Decyzyjny sidecar)

Places that a native reader should look at first:

- chat.presence.status.busy: 'Brak czasu' replaces 'Zajęty' so the user gets no gender; a native speaker should judge whether it reads well as a badge
- commandCenter.presence.active / idle / invisible: 'Online', 'Bezczynność', 'Tryb niewidoczny' replace the masculine 'Aktywny', 'Bezczynny', 'Niewidoczny'. The glossary did not list these; restore them if they are read as describing the word 'stan'
- ui.chat.conversationview.multiplePeople: 'Różne osoby' was chosen because it must fit the plural verbs in the typing and away sentences
- ui.game.gamejournal.reputation*: nouns (Sojusz, Przyjaźń, Wrogość) avoid giving an NPC a gender, except 'Wróg'
- ui.game.gamesetupwizard.buildFromLoreStrict and gamesetupsummary.strictLore: 'Tylko wiedza' is short but does not say 'strict' literally
- ui.game.gamesetupwizard.tones.whimsical / campy: 'Fantazyjny' and 'Kiczowaty' are close, not exact
- game.narration.badge.state / status: 'Stan' and 'Status' sit side by side, although the glossary has Status = Stan elsewhere
- ui.chat.conversationcommands.lastCard: 'Ostatnia karta' translates the game's name; the installed game package may show 'Last Card'
- ui.ui.trackercardcolorcontrols.*: names of the stages and presets (Zamglone, Z reflektorem, Wyraźne, Miękkie) should be looked at in the panel
- ui.ui.trackercardcolorcontrols.stageFinishMGC: the sentence is glued together in code, so the Polish uses brackets and the initials M/P/K
- ui.panels.functionssection.*: this section still says 'funkcje' while the tool editor says 'narzędzia' (left as it was)
- ui.panels.ttsconfigcard.characterVoices and assignVoicesToSpecificCharacters...: the Polish still speaks only of characters, although the English now includes personas (not in the lists given)
- Older texts outside the lists may also lag behind reworded English: ui.chat.chatsettingsdrawer.memoryNagSetupMessage and ui.chatSettings.connectionsection.whichAiProviderAndModelToUseForThis did and are corrected, but I did not compare every older text
- ui.chat.chatsettingsdrawer.memoryNagSetupMessage: 'Create Memories' stays English because I found no translated button of that name in the app
- ui.game.gamesetupwizard.*StoryboardGamePrompt*: 'Storyboard Game Prompt' stays English as the prompt's own name
- ui.game.gamesetupshare.saved*: written in lower case because they are inserted after a colon ('Niedostępne: zapisany lorebook')
- mari.table.agent_configs_few: 'Agentów', because the name is shown after its number ('3 agentów')
- chat.advancedMemory.*: Advanced Memory still appears both in English and as 'Zaawansowane przywoływanie pamięci' (left as it was)

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **identyfikator głosu** (**ID głosu** in the app's labels) and ElevenLabs' *Default voices* are **domyślne głosy**, with the English name once in brackets. **Add voice ID** (dodaj ID głosu) follows the app's own label.
- **My Voices** (moje głosy) and **Copy voice ID** (kopiuj ID głosu) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Tools (tab in Presets) = Narzędzia (the whole ui.panels.functionssection.* group moved from 'funkcje' to 'narzędzia', in recheck.json)
- Model override = Zastąpienie modelu (the section label ui.agents.agenteditor.connectionOverride now matches the editor tab, in recheck.json)
- Voice settings = Ustawienia: Głos (synteza mowy) (what the '{{role}} settings' pattern shows)
- Decision settings = Ustawienia: Decyzje
- Top issue (FAQ category) = Częsty problem
- Setup (FAQ category) = Konfiguracja
- Calls = Calls for the agent package, Rozmowy głosowe for the command
- World map source = Źródło mapy świata
- fire / holy / ice / lightning / poison / shadow = ogień / świętość / lód / błyskawica / trucizna / cień
- updater = aktualizator
- stronger model = mocniejszy model
- tiny placeholder (image) = malutki obraz zastępczy
- Character and persona voices = Głosy postaci i person
- Embedding model = Model embeddingów

Places that a native reader should look at first:

- ui.faq.audioCalls.voice, ui.faq.voices.autoPlay, tts.errors.timeout, ui.characters.voice.help: the window name 'Ustawienia: Głos (synteza mowy)' follows the interface exactly but is long inside a sentence
- ui.faq.imageSize.answer: 'Canvases' is 'Obszary robocze' in the interface; it reads oddly for picture sizes, 'Rozmiary obrazów' would be clearer if the label itself is ever changed
- chat.advancedMemory.recallHelp and chat.activeContext.summary.advancedMemoryManages: the interface names the same feature both 'Zaawansowane przywoływanie pamięci' and 'Advanced Memory'; I kept each text's present name
- ui.cards.wardrobe.transfer.capWarning_*, ui.chat.slash.selfie.withTooMany_other: reworded with 'tyle elementów/osób: {{max}}' because the second number has no plural form of its own; correct but a little stiff
- ui.connections.connectioneditor.fastModeHelp / fastModeConfirm: 'może to kosztować dodatkowo, poza twoim planem' for 'cost extra on top of your plan'
- ui.characters.onboarding.tutorialResult: I assumed <option/> is the name of a choice the player clicks; worth a look on the screen
- multiplayer.guest.fightLift: 'Na jaką wysokość unieść' leaves out 'them', because the target's gender and number are unknown
- ui.faq.gameSetup.repair: 'Repair Game Setup JSON' stays in English because the server sends that window title untranslated

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Provider = dostawca (was połączenie) wherever the English now says provider
- Account = konto (was połączenie), for example in the Decision, audio and model picker texts
- Image model, Video model, Audio model, Selfie model = Model obrazów, Model wideo, Model audio, Model selfie (was Połączenie obrazów and so on)
- Captioning model / Captioning provider = Model opisywania obrazów / Dostawca opisywania obrazów (was Połączenie opisywania obrazów)
- Generation model = Model generowania; Video generation model = Model generowania wideo (was Połączenie do generowania, Połączenie generowania wideo)
- Game Master model = Model mistrza gry (was Model mistrza gry / drużyny)
- Embedding provider = Dostawca embeddingów (was Połączenie embeddingów); Embedding model stays model embeddingów
- Decision provider = dostawca modelu decyzyjnego (was połączenie decyzyjne); Decision model was already Model decyzyjny everywhere
- Built-in model = Model wbudowany (was also Wbudowany model, Skonfigurowany model lokalny)
- Image model override = Zastąpienie modelu obrazów (was Zastąpienie połączenia do generowania obrazów), matching Zastąpienie modelu
- Image reading model = Model odczytywania obrazów (was also Model odczytujący obrazy)
- Advanced Memory = Zaawansowane przywoływanie pamięci, the name on its own switch (was Advanced Memory in English)
- The Engine = aplikacja in rules, battle and storage texts (was silnik)
- Service in the model editor = Usługa (was Dostawca); Model ID = ID modelu (was Model)
- Parameters and More sections of the model editor = Parametry, Więcej (was Domyślne ustawienia czatu, Zaawansowane)
- Provider tests = Testy dostawcy (was Testy połączenia)
- Same as narrator = Tak samo jak narrator (was Takie samo jak narrator)
- Trim incomplete sentences from the response = Przycinaj niedokończone zdania w odpowiedzi (was Przycinaj niedokończone zakończenia modelu)
- Custom agents = własni agenci (was once Własne agenty)

Messages with a number, and the last new texts:

- Counted nouns get real forms for one / few / many. The "other" form (fractions only in Polish) mostly uses the pack's colon or bracket pattern, for example "Usunięto pliki: {{count}}" or "Usunąć pliki ({{count}})?"
- regex / regexes (exported) = skrypt regex / skrypty regex / skryptów regex, as in the import and delete messages
- disabled draft (Personal Extensions) = wyłączony szkic / wyłączone szkice, as in the neighbouring messages; the old glued text said "kopie robocze"
- Removed / failed to remove agents = Usunięto / Nie udało się usunąć, matching the button "Usuń agentów"; the old text said "Odłączono"
- item in a game assets folder = element (the old piece said "przedmiot", which stays for inventory items)
- memory chunk = fragment pamięci; provider block = blok dostawcy; section = sekcja; line = wiersz; match = dopasowanie; schedule block = blok
- agents triggered = Uruchomiono {{count}} agentów
- extra calls/turn = dodatkowe wywołania/turę
- {{chars}} chars = "znaków: {{chars}}", because the second number has no plural form of its own
- characters: few = postacie, many = postaci, as in the present translation
- embedding vector = wektor embeddingu (one), wektory embeddingów (more)
- sprite as the object of a counted sentence = "1 sprite", as in the same window and tab ("Zapisano 1 sprite", "Usuń sprite")
- seconds unit = s after a space ("{{seconds}} s"), as in settings.units.secondsShort
- Follow Main = Podążaj za Main, Shuffle = Shuffle, Shuffle pool = pula Shuffle
- FAQ labels: Local runtime unavailable = Lokalne środowisko uruchomieniowe niedostępne, Retry = Ponów, Runtime settings = Ustawienia środowiska uruchomieniowego, Reinstall runtime = Zainstaluj ponownie środowisko

Places that a native reader should look at first:

- ui.game.gamesetupshare.savedGmConnection and its neighbours, chat.advancedMemory.decisionConnection, chat.advancedMemory.decisionHelp and several agent editor texts still say "połączenie" because their English still says connection. They stand next to labels that now say "model" or "dostawca".
- Length: "Zaawansowane przywoływanie pamięci" is much longer than "Advanced Memory". Check the notices chat.advancedMemory.fix.attention, chat.advancedMemory.failed and chat.advancedMemory.fix.notice_few on a phone.
- game.combat.ruleset.event.drawn, game.combat.ruleset.event.inside, game.combat.ruleset.event.thrown, game.combat.ruleset.event.turnedOn and game.combat.ruleset.event.skipWild: reworded so that no fighter gets a gender. Names stay uninflected. "wypada z siodła" for being thrown from a mount deserves a look by a native speaker who plays tabletop games.
- game.combat.ruleset.event.reason.holding and similar reasons are now in the present tense where the English uses the past, because the Polish past tense would show a gender.
- ui.chat.chatsettingsdrawer.youtubeModeUsesTheMusicDjAgentSYoutube and ui.chat.musicdjsetupfields.youtubeModeUsesTheMusicDjAgentSSaved: "dostawca YouTube" follows the English "YouTube provider", though it is really a linked YouTube access.
- ui.characters.charactersheet.remove: "Usuń arkusz postaci" could sound like deleting the picture itself. I did not verify what the button does beyond the English label.
- ui.chatSettings.functioncallingsection.*: still "funkcje", because the English there still says Function Calling and Add Functions, while the Presets tab says Tools.
- ui.chatSettings.combatstylesection.narrationHelp: I only corrected the model's name. The Polish text was already shorter than the English.
- home.professorMari.placeholder: "@ dodaje link, / otwiera polecenia" uses the word of her own menu (Polecenia), while other places in the app call slash commands "komendy".
- home.learn.title: still "Poznaj silnik", left as a set title although the Engine is "aplikacja" elsewhere.
- ui.characters.spritestab.exported*SpritesAsFolder_one, ui.ui.spritegenerationmodal.save*Sprites_one: "1 sprite" follows the same window and tab, but sprites.library.* says "1 sprite'a" (Zaimportowano, Oczyść). Both are heard in Polish; the older texts should be made uniform one day
- ui.chat.chatsettingsdrawer.extraCallsPerTurn_*: "~5 dodatkowych wywołań/turę" keeps the slash to stay short, because the line is cut off on narrow phones; "na turę" would read more naturally. I have not looked at it on a screen
- ui.chat.conversationnotessection.notesSummary_*: "2 notatki · znaków: 1203" is correct for every number but a little stiff
- ui.panels.ttsconfigcard.pauseBetweenDialogues_other: the number may be shown with a point ("1.5 sekundy") where Polish writes a comma; that comes from the code, not from the translation
- ui.game.gamesetupwizard.mapFollowsOnlySelectedLorebooks_*: "zgodne z" for "supported by" is kept from the old text and is slightly weaker than the English
- ui.ui.spritegenerationmodal.sliceAgainHelp_*: "odstępy" for gutters and "nierówne rozmieszczenie" for uneven spacing are kept from the old text; "Zastosowanie tnie na nowo" is my own wording
- ui.panels.imagestyleprofileseditor.fragmentsCleaned_*: "Wyczyszczono … fragmentów" is kept from the old text; "Usunięto" may be clearer if the fragments are always removed
- ui.chat.homeprofessormarichat.imagesResizedForVision_*: "prompt wizyjny" is kept from the old text and sounds technical
- ui.panels.agentspanel.failedToDeleteAgents_* and failedToRemoveAgents_* now read the same in Polish, because both buttons say "Usuń"

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- Shuffle pool = pula Shuffle
- _other (fractions only) mostly uses a number-proof form with a colon or bracket, e.g. 'Tokeny: {{tokens}}'; _few and _many are full phrases (2 tokeny, 5 tokenów, 21 tokenów)
- A second number without its own form is written so that it always fits, e.g. '(żądania: {{requests}})', '(zakresy: {{ranges}})'
- Selected in lists = Zaznaczono: {{count}}; chosen in the game wizard and sprite generator = (wybrano: {{count}})
- Combat trees: Blade = Szermierz, Guard = Strażnik, Scout = Zwiadowca, Marksman = Strzelec, Channeler = Mag żywiołów, Hexer = Klątwiarz, Mender = Uzdrowiciel, Herald = Herold; the multiplayer guest builds use the same names
- Combat values: Siła (Sił), Magia (Mag), Biegłość (Bie), Szybkość (Szy), Obrona (Obr), Odporność (Odp), Szczęście (Szc)
- Temperaments use the same adjectives as game.combat.ai.adjective: Ostrożny, Lekkomyślny, Zgrany, Honorowy, Opiekuńczy and so on
- Pure = Czysty {{tree}}; Stamina stays Stamina and is declined (staminy)
- Impersonate = Podszywanie się for the feature, Podszyj się for the button; 6 older texts were changed to agree
- Overworld = Mapa świata; Permadeath = Trwała śmierć; Lorebook Assistant (trigger) = Asystent lorebooków
- Inventory Tracker as a section or data type = Tracker ekwipunku; 9 older error texts were changed to agree; the agent keeps its English name
- decision model = model decyzyjny; agent provider = dostawca agentów; music and sound account = konto muzyki i efektów dźwiękowych
- Names of characters and creatures are not declined: '{{label}} ({{actor}})', 'Dług ({{actor}})', 'Postać {{name}}'

Places that a native reader should look at first:

- game.combat.marinara.archetype.* and multiplayer.guest.build*: 'Klątwiarz' (Hexer), 'Mag żywiołów' (Channeler) and 'Szermierz' (Blade) are my own choices; 'Mag żywiołów' is longer than the English, so check it on a narrow phone.
- game.combat.marinara.archetype.blade: class names such as Blade or Duelist come from the shared package in English, so an English 'Blade' can stand beside the tree 'Szermierz'. This needs a code change, not a translation.
- game.combat.marinara.legacy.sister and legacy.pure: the code passes the raw English temperament into them, so an English word still appears inside a Polish sentence.
- game.combat.marinara.stat.defense: 'Obr' (Obrona) could be read as 'obrażenia' (damage) in a status chip such as 'Obr -20%'. For that reason item.defense and item.resistance use the full words.
- game.combat.marinara.card.statName.skill: 'Biegłość' for Skill; 'Umiejętność' would clash with the skills in the same screen.
- game.combat.marinara.sheet.pure, sheet2.pureTree, sheet2.pureOnly: 'czysty/czyste' for Pure is literal; a player of the system should confirm it is understood as 'only one tree'.
- connections.picker.job.impersonate and ui.chat.impersonateDraft.*: these texts said Impersonate in English until now, while the menu command and quick reply already said 'Podszyj się'. I made them agree in Polish.
- game.combat.ruleset.board.foesAway_one: 'Pokaż go' refers to the grammatical gender of 'przeciwnik', not to the gender of the character.
- chat.replyCheckup.title.cutOff: 'Urwana po ...' is feminine because it refers to 'odpowiedź' (reply); it assumes that this title always speaks about a reply.
- chatInsights.stats.speakerMessages: shortened to 'wiad.' in all forms to stay as short as 'msgs'.
- The Polish guides in the docs pack still use the English names of the combat trees and values, so guide and screen differ until the guides are updated.

These are translation choices, not a native-reader review.
