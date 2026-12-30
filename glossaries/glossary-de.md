# German (de) — pack conventions

**Provenance.** This is the *second-generation* German glossary, re-derived on
2026-09-01 after the original working glossaries were lost to temp-directory
cleanup. It was rebuilt from three surviving sources, in authority order:
the **shipped `de/` pack itself** (125 docs — the ground truth), the **decision
write-up of the pack's shipping PR** ([#4157](https://github.com/Pasta-Devs/Marinara-Engine/pull/4157)),
and the **terminology notes from the 2026-09-01 mirror cycle**
(`prd-notes-de.md`). Every prescriptive rule below is either verified against
the pack as shipped — with a cited evidence file, and line numbers where they
pin a single sentence — or explicitly marked as a **recorded ruling** carried
forward from the original cycle (§7 collects all seven). Nothing here is
invented to fill a gap: where the pack is inconsistent, this file says so in §8
rather than pretending a rule exists.

**Verification pass, 2026-09-01.** Every count and absence claim in §§1–6 was
re-measured against the 125 shipped files with a Unicode-aware scanner, and
every cited evidence line was opened. That pass corrected the register counts
in §1, the navigation-separator rule in §3, the `endpoint` and `tool` rows in
§4, and the NBSP claim in §5; it withdrew one residual as a false positive and
added three new ones (7, 8, 9). Where a claim could not be checked from this
branch — anything about `de.json`, `validate-pack.mjs` or `build-manifest.mjs`,
none of which live here — it is now labelled as such at the point of use.

German is language #3 of the FIGS(P) → CJK rollout, and it is the pack that
**originated the anti-calque approach** later languages inherited. That is why
§1's naturalness rule outranks every term row in §4: the terms are the floor,
not the goal.

---

## 1. Register & address

- **Informal, lowercase `du`.** Consistently, in every document class —
  onboarding, reference tables, troubleshooting, and the developer docs under
  `development/`. Evidence: `agents/custom-agents.md:3`
  ("wie **du** in Marinara Engine einen eigenen Agenten baust"),
  `CONFIGURATION.md:37`, `development/frontend.md:397` ("bevor **du** an dieser
  Funktion etwas änderst").
- **Lowercase in mid-sentence, always.** Never the courtesy `Du`/`Dein`/`Dir`
  as a politeness marker. Note the counting trap: a naive
  `\b(Du|Dein|Dir|Dich)\b` grep returns **174 hits**, and **173** of them are
  ordinary sentence-initial capitalisation of the informal pronoun
  ("Du findest sie unter …"), which is correct German. Exactly **one** capital
  falls mid-sentence — `game/map-time-weather.md:30`, inside the gloss
  `**You are here** (Du bist hier)`, where it renders an English UI label and
  is likewise correct. So the rule is real but it is *not* mechanically
  checkable by that grep; see §8 for the anchored version.
- **No `Sie` addressing the reader.** Capitalised `Sie` appears **237** times
  and every one is sentence-initial third person or the plural pronoun; the
  lowercase `sie` adds **839**, `Ihre*` **13**, `Ihnen` **1**. Examples:
  `home/professor-mari.md:79` ("## **Ihre** Änderungen prüfen" = *her* changes,
  Professor Mari's) and `roleplay/getting-started.md:64` ("**Ihre**
  Schaltflächen" = *its* buttons). A `Sie`/`Ihnen` that addresses the reader is
  a defect; see §8 for the verb-anchored grep that finds only those.
- **Imperatives address the reader directly** and are usually the short
  (apocopated) `du`-imperative. `Klick auf …` is **307 occurrences**; counting
  every imperative `Klick` it is ~351, and `Klick` in any function (including
  the noun *ein Klick*, 110) is 461. **`Klicke` appears exactly zero times**
  (`chats/messages.md`, `noodle/settings.md:59`). This one is absolute.
- Other verbs are **mixed and that is accepted**: `Wähle` 123 / `Wähl` 50,
  `Prüfe` 32 / `Prüf` 47, `Setze` 17 / `Setz` 21. Pick by rhythm; do not
  "normalize" an existing file in either direction. `Öffne` (342 as the bare
  imperative, 378 counting inflected `Öffnen`/`Öffnest`) and `Nimm` (60) are
  the settled forms for those two verbs.
- **Tone: warm, plain, second person.** 82 of the 125 files open with the exact
  frame `In dieser Anleitung erfährst du, …` — reuse it verbatim when adding a
  guide, and keep the sentence a promise about *what the reader will learn*,
  never a summary of the feature.
- **Gender-neutrality: soft, never typographic.** The pack uses no Gendersternchen
  (`*innen`), no Binnen-I, no colon or underscore forms. Neutrality is achieved
  lexically where it is natural — `die Erstellerin` in
  `development/hierarchical-locations-prd-v3.md:126` reads as a role noun, not
  a marked form — and otherwise the generic form stands. Do not retro-fit
  gender markers into existing prose; introducing them would break the
  hit-count search and the pack's plain register at once.
- **Reformed orthography only:** `dass` 182 / `daß` 0, `muss` 122 / `muß` 0.
  `ß` is used normally (Germany/Austria spelling, not Swiss `ss`).

---

## 2. Product, feature & mode names

- **`Marinara Engine` and `Marinara` are frozen.** No article, no declension,
  no hyphenated German plural. In compounds the product name hyphenates
  normally: `Marinara-Versionen` (`TROUBLESHOOTING.md:260`),
  `Marinara-Agents` (25×), `Marinara-Server`.
- **The three chat modes stay English:** `Conversation`, `Roleplay`,
  `Game Mode`. This matches the Engine-side change in PR #4157, which kept the
  same three names in the German sidebar map so the docs and the UI agree.
  Evidence: `integrations/discord-mirror.md:3` ("Das klappt in Conversation,
  Roleplay und Game Mode."), `agents/hierarchical-maps.md:287`.
- **Carrier-noun pattern for modes.** A mode name takes a German carrier noun
  by hyphenated compound, never a translated mode name:
  `Conversation-Chat` (63), `Roleplay-Chat(s)` (52), `Game-Chat(s)` (34),
  `Chat-Modus`/`Chat-Modi` (36). Banned: `Rollenspiel-Modus`, `Spielmodus`,
  `Unterhaltungsmodus` — all confirmed absent from the pack.
- **Agent and feature names stay English, unglossed after first use:**
  `Prose Guardian`, `Narrative Director`, `World State`, `Quest Tracker`,
  `Memory Recall`, `Illustrator`, `Music DJ`, `World Maps`, `Noodle`,
  `Professor Mari`, `Local Model`, `Agent Suite`, `Support Diagnostics`
  (`agents/built-in-agents.md`, `TROUBLESHOOTING.md:330`).
  They take German carrier nouns the same way: `Tracker-Agenten` (16),
  `Storyboard-Agenten` (13).
- **`Personal Extensions` is a frozen product name; `Erweiterung` is the
  common noun.** Both live in the pack and they are not interchangeable:
  the feature is `Personal Extensions` (`data/backup-and-restore.md:10`,
  `development/frontend.md:393`), an individual instance in running prose is
  `die Erweiterung` (`data/backup-and-restore.md:75`, "Jede wiederhergestellte
  **Erweiterung** kommt deaktiviert an"). The first mention in a guide gets the
  gloss `**Personal Extensions** (persönliche Erweiterungen)`
  (`extending/personal-extensions.md:3`).
- **`Engine` takes an article when it means the runtime**, not the product,
  and it is **feminine — `die Engine`**: `die Engine` 13, `der Engine`
  (gen./dat.) 19, `von der Engine` (`development/optional-agent-packages.md:62`,
  "Die Sicherheitsregeln **der Engine** haben Vorrang", `:98`). `das/dem/den
  Engine` are absent. The single `vom Engine` at `development/file-storage.md:35`
  is a gender slip, not the pattern — see §8 residual 9.
- **Articles for the frozen English loans** are listed in §4 and are
  load-bearing — `der Prompt`, `das Token`, `das Lorebook`, `das Preset`,
  `der Chat`, `die Persona`, `der Swipe`. Get the gender wrong and the
  declension cascade goes with it.

---

## 3. UI labels & glosses

The pack's single most distinctive convention, and the reason it reads the way
it does: **instructions are written to be followed against the English
interface.** The app ships an incomplete and uneven German UI locale, so the
docs deliberately do *not* mirror it (see §8, tooling traps).

1. **UI labels are byte-exact English in bold.** `**Save**`, `**Download Backup**`,
   `**Max Output Tokens**`, `**Review Agent Outputs**`. Never translated,
   never re-cased, never pluralized into German.
2. **Navigational control labels get a one-time German gloss in parentheses,
   lowercase-or-natural-case, on first use per document:**
   `**Settings** (Einstellungen)`, `**Chat Settings** (Chat-Einstellungen)`,
   `**Appearance** (Darstellung)`, `**Import Character** (Charakter importieren)`,
   `**Extract Colors from Avatar** (Farben aus dem Avatar übernehmen)`
   (`characters/colors-and-stats.md:19`), `**Delete This Branch Only**
   (Nur diese Verzweigung löschen)` (`chats/managing-chats.md:64`). Subsequent
   mentions in the same document drop the gloss.
3. **App-rendered *status* and error strings are bold English with NO gloss.**
   This is the split the mirror cycle re-confirmed: `**Untrusted request host**`
   (`TROUBLESHOOTING.md:103`), `**Save blocked: missing CSRF header**` (L114),
   `**Waiting for vector**` / `**Embedding unavailable**` (L163–164),
   `**Server unreachable**` / `**Unreachable (request timed out)**` (L330),
   `**No API connection configured for this chat**` (L128). A parenthetical
   gloss on a string that already contains parentheses would also collide, so
   the no-gloss rule is mechanical as well as stylistic.
4. **Navigation paths use two co-existing separators, split by where the bold
   starts and stops.** Both are productive; neither is a residual.
   - `>` **between two separate bold spans**: `**Settings** > **Addons**`
     (`data/backup-and-restore.md:75`, `TROUBLESHOOTING.md:129`) — **43**
     occurrences across 7 files.
   - `→` **inside a single bold span**, the usual form for multi-level
     Settings paths: `**Settings → Advanced → Danger Zone**`
     (`TROUBLESHOOTING.md:386`), `**Agents → Agent Organizer**`
     (`CONFIGURATION.md:20`), `**Chat Settings → Agents → Tracker Agents**`
     (`agents/built-in-agents.md:123`) — **66** occurrences across 21 files.

   A further 21 `→` sit outside bold in unrelated senses (sort orders
   `Name A→Z` at `lorebooks/entries.md:14`, place hierarchies at
   `agents/hierarchical-maps.md:295`, mappings at `lorebooks/entries.md:377`);
   87 arrows in total. Match the file you are editing rather than converting
   between the two forms.
5. **An in-app English string quoted as text (not as a control) goes in German
   quotation marks:** `„Opening chat...“` (`TROUBLESHOOTING.md:330`),
   `„This parameter is sent to the model“` (L129), and the panel heading
   `## Das Panel „Cached prompt injections“`
   (`agents/approvals-and-agent-suite.md:91`).
6. **Untranslated-by-design UI text is never invented around.** If a label has
   no German UI equivalent, it stays English; do not coin one.
7. **Placeholders and literal file/env names stay in backticks and untouched:**
   `` `MARINARA_MAX_RESIDENT_CHATS` ``, `` `~/.marinara-engine/logs/` ``,
   `` `server-*.log` `` (`CONFIGURATION.md:155`, `TROUBLESHOOTING.md:324`).

### The one-time definition pattern

The pack teaches jargon inline, once, in a short appositive sentence right
after first use — this is *why* the loanwords are safe to keep:

> `Ein Token ist ein kleines Textstück, ungefähr ein paar Zeichen lang.`
> — `lorebooks/token-budgets.md:5`

> `Ein Lorebook ist eine Sammlung von Weltwissen, auf die die KI zurückgreifen kann.`
> — `home/achievements.md:53`

> `Ein Agent ist ein kleiner KI-Helfer, der automatisch neben der eigentlichen
> Chat-Antwort mitläuft.` — `agents/built-in-agents.md:7`

Each new guide re-defines the terms it uses, because guides are entered
directly from search. The wording may vary slightly per document; **the
headword must not.**

---

## 4. Core terminology

One standardized term per concept — PR #4157's stated rationale is that the
docs viewer's hit-count search only works if a concept has exactly one German
spelling (R3). "Banned alternates" below are, unless the row says otherwise,
either confirmed absent from the pack (count 0) or present only in a different,
legitimate sense — which is noted inline.

**Four rows are exceptions and say so**: `character`, `character card`,
`endpoint` and `tool` point at §8 residuals, because the pack itself is
inconsistent there. Where that happens this file states what the pack does and
sends you to the residuals table for the counts, rather than prescribing a
term the pack does not use. All counts below were re-measured against the
shipped pack on 2026-09-01 with a Unicode-aware scanner.

| English | This pack's term | Banned alternates | Evidence |
|---|---|---|---|
| prompt | **der Prompt** (m.) | `Eingabeaufforderung` (2, both reserved for the Windows *Command Prompt*, `installation/windows.md:66`, `:78`) | `agents/built-in-agents.md:11` |
| token | **das Token** (n.), pl. **Tokens** | `Zeichen`, `Worteinheit` (0) | `lorebooks/token-budgets.md:5` |
| token budget | **das Token-Budget** | `Token-Etat`, `Zeichenbudget` (0) | `agents/built-in-agents.md:200` |
| preset | **das Preset** (n.) | `Voreinstellung` (0 in pack — but it *is* the app locale's word; see §8) | `prompts/presets.md:7` |
| lorebook | **das Lorebook** (n.) | `Weltbuch`, `Wissensbuch` (both 0) | `lorebooks/overview.md:7` |
| lorebook entry | **der Lorebook-Eintrag** (10), pl. `Lorebook-Einträge` (34), dat. `-Einträgen` (4) | `Lorebookeintrag` (closed compound, 0) | `characters/personas.md:101` |
| character | **der Charakter** (1,275) | `Figur` (see §8 residual), `Kunstfigur` (0) | `characters/personas.md:7` |
| character card | **die Charakterkarte** (91) | `Figurenkarte` (1 residual, §8), `Merkmalskarte` (0) | `agents/approvals-and-agent-suite.md:18` |
| persona | **die Persona** (f.) | `Rollenprofil`, `Spielerprofil` (0) | `characters/personas.md:7` |
| chat | **der Chat** (m.) | `Sitzung`, `Unterhaltung` as headword | `chats/messages.md:5` |
| message | **die Nachricht** (f.) | `Mitteilung` (0) | `chats/messages.md:1` |
| swipe (alt. reply) | **der Swipe**, glossed once as *(alternative Antworten)* | `Wischer`, `Variante` as headword | `chats/messages.md:56`, `chats/branches.md:23` |
| branch (a chat) | **die Verzweigung** (99) | `Zweig` in this sense | `chats/branches.md`, `agents/hierarchical-maps.md:481` |
| branch (macro / code) | **der Zweig** (11) — *distinct sense, keep separate* | `Verzweigung` in this sense | `prompts/conditional-prompts.md:23` (`{{else}}`-Zweig) |
| agent | **der Agent** (n-declension: *dem/den Agenten*) | `Assistent`, `Bot` as headword | `agents/built-in-agents.md:7` |
| AI | **die KI** (546 vs 71 `AI`, and the `AI` hits are all inside English UI labels) | `AI` in German prose | `agents/agents-overview.md:17` |
| connection | **die Verbindung** (565; zero competing headwords) | `Anschluss` (1, = film continuity, `game/ltx-2-3-storyboards.md:193`) | `connections/connecting-to-a-provider.md:7` |
| provider | **der Anbieter** | `Provider`, `Dienstleister` | `connections/providers-reference.md:11` |
| launcher | **der Launcher** (52), incl. `Shell-Launcher`, `Termux-Launcher` | `Starter` in this sense (`Starter` = 31, all *conversation starters* / starter library) | `CONFIGURATION.md:88`, `TROUBLESHOOTING.md:22` |
| update (noun) | **das Update** (210), pl. `Updates` | `Aktualisierung` as headword (21, secondary/verbal use only) | `TROUBLESHOOTING.md:92` |
| apply (an update) | **einspielen** | `anwenden`, `applizieren` | `CONFIGURATION.md:238` ("das serverseitige **Einspielen** von Updates") |
| apply (an editor change) | **übernehmen** — *distinct from updates* | `einspielen` in this sense | `development/hierarchical-locations-prd-v3.md:126` (`**Apply** (Übernehmen)`) |
| release channel | **der Release-Kanal** / **Update-Kanal** | `Ausgabekanal`, `Zweig` | `CONFIGURATION.md:237`, `installation/windows.md:201` |
| channel switch | **der Kanalwechsel** (4) | `Kanalumschaltung` (0) | `CONFIGURATION.md:238`, `installation/macos-linux.md:231` |
| Discord channel | **der Discord-Kanal** | `Discord-Channel` | `integrations/discord-mirror.md:3` |
| (development) checkout | **die Entwicklungs-Installation** | `Checkout`, `Arbeitskopie` (means an *editor draft* here — would mislead) | `CONFIGURATION.md:238` |
| working copy (in an editor) | **die Arbeitskopie** | `Entwurf` as headword | `agents/hierarchical-maps.md:69`, `:117` |
| check out (git, verb) | **auschecken** / **klonen** — attested as the participle `ausgecheckt` and as `klone`/`klonen`; the bare infinitive `auschecken` happens not to occur | — | `installation/containers.md:24` ("schon **ausgecheckt** hast … **klone** es zuerst"), `UPGRADING.md:33` |
| wake lock | **der Wake-Lock** (hyphenated, capitalized; `Android-Wake-Lock`) | `Wachhaltesperre`, `Aktivsperre` (0) | `TROUBLESHOOTING.md:324`, `:330` |
| battery optimization | **die Akkuoptimierung** | `Batterieoptimierung` (0) | `TROUBLESHOOTING.md:326`, `:332` |
| background activity / run in background | **die Aktivität im Hintergrund** / **die Ausführung im Hintergrund** | `Hintergrundaktivität` (closed compound) | `TROUBLESHOOTING.md:326`, `:332` |
| frozen (process) | **eingefroren** (bold when the EN is bold) | `blockiert`, `hängt` | `TROUBLESHOOTING.md:330` |
| memory / RAM / in memory | **der Arbeitsspeicher** (18) — "im Arbeitsspeicher halten", "in den Arbeitsspeicher laden" | `Speicher` alone (ambiguous with disk), `Erinnerung` | `CONFIGURATION.md:155`, `TROUBLESHOOTING.md:182`, `development/file-storage.md:39` |
| from disk | **von der Festplatte** | `vom Datenträger` | `CONFIGURATION.md:155`, `TROUBLESHOOTING.md:260`, `UPGRADING.md:186` |
| evict (from memory) | **aus dem Arbeitsspeicher entfernen** | `verdrängen`, `räumen` (0) | `CONFIGURATION.md:155` |
| least-recently-used | **der am längsten nicht genutzte …** (phrasal — no LRU noun exists in the pack) | `LRU`, `zuletzt-verwendet` | `CONFIGURATION.md:155` |
| cache (noun) | **der Cache** (21), pl. `Caches` | `Zwischenspeicher` as headword | `TROUBLESHOOTING.md:80`, `data/clearing-data.md:50` |
| cached (adj./verb) | **zwischengespeichert** / **zwischenspeichern** | `gecacht` | `agents/approvals-and-agent-suite.md:3`, `development/frontend.md:559` |
| backup | **das Backup** (95) | `Sicherung` as headword (2, developer prose only) | `data/backup-and-restore.md:9` |
| restore | **die Wiederherstellung** / **wiederherstellen** | `Rückspielen` | `data/backup-and-restore.md:20` |
| snapshot (runtime / state) | **der Snapshot** (73) | `Abbild` | `agents/hierarchical-maps.md:234`, `development/architecture-map.md:95` |
| snapshot (saved card version) | **die Momentaufnahme** (15) — *distinct sense* | `Snapshot` in this sense | `characters/creating-and-editing-characters.md:128`, `:141` |
| extension (common noun) | **die Erweiterung** (126) | `Ergänzung`, `Add-on` as headword | `data/backup-and-restore.md:75` |
| Personal Extensions (product) | **Personal Extensions** (English, frozen, 19) | `Persönliche Erweiterungen` as the name — 1 residual, the doc link title at `extending/personal-extensions.md:206`; the lowercase gloss `(persönliche Erweiterungen)` after the frozen name is correct and appears 4× | `development/frontend.md:393` |
| NPC | **der NPC**, pl. **NPCs**, glossed once as *(Nicht-Spieler-Charaktere)* | `Nichtspielercharakter` (0), `NSC` (0) | `game/party-and-npcs.md:3`, `game/sessions-and-saves.md:70` |
| sprite | **das Sprite** (n.) | `Figurenbild` | `characters/sprites.md:7`, `chats/slash-commands.md:90` |
| theme | **das Theme** (n.), `Theme-Bibliothek` | `Erscheinungsbild` as headword | `home/professor-mari.md:27` |
| tool (custom tool / function calling) | **das Tool** (n.) — but see §8 residual 8 | `Werkzeug` as the headword *for this sense* (`Werkzeugleiste` = *toolbar*, 37, different; `Werkzeug`/`Werkzeuge` for a generic piece of software — Tailscale, Git — is fine and common) | `extending/custom-tools.md:15`, `:153` |
| webhook | **der Webhook** | `Web-Haken` | `integrations/discord-mirror.md:9` |
| environment variable | **die Umgebungsvariable** | `Umgebungs-Variable` (hyphenated) | `CONFIGURATION.md:3`, `media/music.md:68` |
| unset (env var) | **nicht gesetzt** — *keep distinct from* `leer` (empty) | `leer` for *unset* | `CONFIGURATION.md:238`, `:244` |
| off / unlimited (defaults) | **aus** / **unbegrenzt** | `deaktiviert`, `unlimitiert` | `CONFIGURATION.md:155`, `:156` |
| endpoint | **der Endpunkt** (27 across 12 files) — but see §8 residual 7 | `Endpoint` in German prose (6, five of them in one file) | `connections/providers-reference.md:66`, `development/frontend.md:456` ("## API-Endpunkte") |
| port | **der Port**, glossed as *der nummerierte Kanal* | `Anschluss` | `connections/local-self-hosted.md:37` |
| rate limit | **⚠ not standardized** — see §8. `Ratenlimit` is a false friend and the pack's only instance | `Ratenlimit` (the one occurrence is the defect) | `noodle/settings.md:200` |

### Anti-calque quick list

PR #4157 shipped the pack against an explicit anti-calque table. That table was
lost with the first-generation glossary; what survives is its output, and the
absence-checks above reconstruct the enforceable part of it. Confirmed absent
from all 125 files, and to stay absent: `Voreinstellung`, `Weltbuch`,
`Wissensbuch`, `Mitteilung`, `Kunstfigur`, `Merkmalskarte`, `Wachhaltesperre`,
`Batterieoptimierung`, `Nichtspielercharakter`, `Rollenspiel-Modus`,
`Spielmodus`, `Unterhaltungsmodus`, `Rate-Begrenzung`, `Beiwerk`,
`Aktivsperre`, `Token-Etat`, `Zeichenbudget`, `Rollenprofil`, `Spielerprofil`,
`Wischer`, `Figurenbild`, `Web-Haken`, `Kanalumschaltung`, `Dienstleister`,
`Umgebungs-Variable`, `Datenträger`, `gecacht`, `Rückspielen`, `NSC`,
`Lorebookeintrag`, `daß`, `muß` — all re-verified at 0 on 2026-09-01.

Two words that an earlier draft of this list treated as absent are **not**
absent and have been moved out of it: `Endpunkt` (27) and `Werkzeug` (97).
Both are covered by §8 residuals 7 and 8.

---

## 5. Typography & punctuation

- **Quotation marks are German `„…“`** (low-open, high-close) — 325 pairs,
  balanced. Straight `"` never appears in German prose; its 928 occurrences are
  all inside code fences, CSS, or quoted English JSON
  (`agents/custom-agents.md:182`, `appearance/card-css-theming.md:290`).
- **Dashes: en dash `–` for parenthetical and appositive breaks, spaced.**
  806 en dashes against 4 em dashes. This is the settled rule.
  Example: `Agenten kosten zusätzliche Tokens und zusätzliche Modellaufrufe –
  ein Token ist ein kleines Textstück.` (`agents/agents-overview.md:55`).
  Three of the four em dashes are residuals; the fourth is correct because it
  sits inside an English code span (§8 residual 5).
- **En dash also for numeric ranges, unspaced:** `128–16.384`, `1–20`, `1–100`
  (`agents/built-in-agents.md:200`).
- **Digits: German thousands separator is a period**, and it is applied to
  four-digit-and-up numbers in prose: `16.384`, `2.048`, `1.000`
  (`agents/built-in-agents.md:200`, `development/hierarchical-locations-prd-v3.md:356`).
  **Numbers inside backticks, code fences, env-var defaults and file paths keep
  their source form** — `` `4096` ``, `` `32768` `` — because they are literals
  the reader types.
- **Percent takes a space:** `5 %`, `200 %`, `40 %`, `80 %`
  (`characters/sprites.md:154`, `game/map-time-weather.md:39`,
  `prompts/macros.md:174`, `lorebooks/entries.md`) — DIN 5008. Be honest about
  how thin this majority is: **15 spaced occurrences across 4 files against 16
  unspaced across 2** (§8 residual 4). It is the right rule and it holds in
  every file except two, but one non-conforming file alone outweighs all the
  conforming ones by raw count, so do not cite "the pack does it" as
  self-evident — cite the four conforming files.
- **Units take a space:** `180 MB`, `350 MB` (`conversation/calls.md:69`),
  `16–24 GB` (`game/ltx-2-3-storyboards.md:40`).
- **Decimals take a comma:** `rund 5,4 GB`, `rund 7,5 GB`
  (`connections/local-model.md:72`, `:77`) — never a decimal point in German
  prose. Together with the thousands rule above this inverts the English
  source's punctuation on both sides, so numbers are a per-file check, not a
  copy-through.
- **No NBSP — and the count is zero, not "a few".** A full character scan finds
  **0 × U+00A0** across all 125 files, and 0 × U+3000, U+200B and U+200D as
  well: the only non-ASCII spacing-class characters in the pack are none at
  all. German docs here rely on normal spaces and the renderer. (An earlier
  draft of this glossary reported "5 NBSP" in
  `extending/personal-extensions.md:167–171`. Those 5 characters are **U+FE0F
  variation selectors** on the ⚠️ emoji in that table, one per row — see §8
  residual 6. Scan for the codepoint, not for "something wide-looking".)
- **Emoji are rare and localized — do not spread them.** The whole pack holds
  21: a ✅/⚠️/⛔ capability matrix in `extending/personal-extensions.md:167–171`,
  🎲 in three dice/connection guides, 🔞 twice in `characters/bot-browser.md`,
  and one ✦ in `appearance/card-css-theming.md`. Prose does not decorate
  headings or bullets with them. The ⚠️ carries a U+FE0F variation selector,
  which is why a careless character scan mistakes it for stray whitespace.
- **LF-only line endings.** Zero CRLF across all 125 files — `validate-pack.mjs`
  enforces this and the Windows checkout is the usual way to break it. This is
  the one item in R6's structural gate that is mechanically checkable here, and
  it passes.
- **Sentence terminators:** ordinary `.`; no `!` in instructional prose.
  Headings never take a terminator; question headings do take `?`
  (`CONFIGURATION.md:5` "## Wann lohnt sich eine Konfiguration?").
- **List mechanics:** bullets that are full sentences end with a period;
  bullets that are noun phrases or table-like fragments do not. Both patterns
  coexist within a file (`FAQ.md`) — match the surrounding list, do not
  normalize.
- **Bold-label list items** use `- **Label** (Glosse): Text` with a colon
  (`agents/agents-overview.md:49`) or `- **Label**: Text`
  (`agents/built-in-agents.md:115`). The spaced-en-dash form
  `- **Label** — Text` exists only in the two em-dash residuals; prefer the colon.

---

## 6. Language-specific mechanics

- **Compounds are hyphenated whenever an English loan or a proper name is a
  member.** `Prompt-Preset`, `Token-Budget`, `Chat-Einstellungen`,
  `Lorebook-Eintrag`, `Persona-Editor`, `Roleplay-Chat`, `Cached-App-Freezer`,
  `Release-Kanal`, `Wake-Lock`, `Entwicklungs-Installation`. This is Duden-style
  and it is what makes the loans declinable and searchable.
- **Native-only compounds stay closed:** `Charakterkarte`, `Arbeitsspeicher`,
  `Akkuoptimierung`, `Nachrichtenbox`, `Werkzeugleiste`, `Umgebungsvariable`,
  `Kanalwechsel`, `Fertigkeitsprobe`. Never hyphenate these.
- **Never a Deppenleerzeichen.** `Token Budget` (open compound) is wrong;
  `Token-Budget` is right. The only space-separated capitalized sequences in
  German prose are **UI labels inside `**…**`**, which are English by rule.
- **Genders and declension of the loans** are fixed by §4 and cascade:
  `der Prompt` → *dem Prompt, den Prompt, die Prompts*;
  `das Token` → *dem Token, die Tokens*;
  `das Lorebook` → *dem Lorebook, die Lorebooks*;
  `der Chat` → *dem Chat, den Chat, die Chats*;
  `die Persona` → *der Persona, die Personas*.
  Loan plurals take **-s**, not German umlaut plurals.
- **`Agent` is an n-declension noun**: *der Agent, **des/dem/den Agenten**, die
  Agenten* — `agents/agents-overview.md:9` ("Auf einer Charakterkarte gibt es
  keinen Schalter für **Agenten**"), `custom-agents.md:3` ("einen eigenen
  **Agenten** baust"). `dem Agent` / `den Agent` are errors.
- **Compounds built on frozen mode names keep the English member capitalized**:
  `Game-Chat`, not `game-Chat`; `Conversation-Chat`, not `Konversations-Chat`.
- **Verb-final subordinate clauses are welcome** — the pack does not chop
  sentences into English-shaped fragments to stay "simple." Naturalness beats
  parallelism with the English source: the German sentence may split, merge, or
  re-order clauses freely as long as every fact survives.
- **Headings are translated; anchor targets are not.** Heading text is German
  (`# Server-Konfiguration – Referenz`) while link fragments keep the **English**
  slug of the English source heading:
  `[Schreibstrategie](entries.md#authoring-strategy-choosing-the-right-entry)`
  (`lorebooks/overview.md:81`),
  `](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings)`
  (`chats/sending-and-streaming.md:56`). A "helpfully" translated fragment is a
  dead link — the viewer resolves against the English structure. The pack has
  only **9** fragment links in total, and **0** of them carry an umlaut in the
  fragment, so the rule is currently unbroken — and cheap to keep that way.
- **Section headings may keep an English feature name whole** when the section
  *is* that feature: `### External Extensions` (`CONFIGURATION.md:57`).

---

## 7. Recorded rulings (no in-pack evidence possible)

These are process and priority rulings preserved from the original cycle and
from PR #4157's write-up. They govern how the pack is *authored*; the pack can
show their consequences but cannot prove the rules themselves.

- **R1 — Naturalness over calque is the top rule.** It outranks every term row
  in §4. If a standardized term makes a sentence read like translated English,
  restructure the sentence — do not swap the term. (PR #4157: "makes natural,
  idiomatic phrasing the top rule (with an explicit anti-calque table)".)
- **R2 — German originated the anti-calque approach**, in response to the
  Spanish pack (#4100) reading too literally. Later packs inherited it. When
  this glossary and a later language's glossary disagree on method, this one is
  the ancestor, not the deviation.
- **R3 — One standardized term per concept, because the docs viewer's
  hit-count search depends on it.** The rationale, not just the practice.
- **R4 — Known pack residuals are documented, not silently fixed.** Discovered
  drift is recorded in §8 and left for a deliberate sweep, so a translation
  edit never rides along inside an unrelated change. `Anbindung` and
  `Ratenlimit` were both flagged in an earlier cycle under this rule.
- **R5 — The `Ratenlimit` false friend and the `Anbindung` variants are
  deferred to a future sweep**, not to the next content edit that happens to
  touch those files.
- **R6 — Structural verification is a gate, not a review step:** byte-identical
  code fences and link targets, heading parity with the English source, LF-only,
  no added images — plus an address-form and terminology sweep and an
  independent language-QA panel. (PR #4157, "Translation approach".)
- **R7 — A change that sets a new terminology or style precedent updates this
  glossary in the same commit.** (Branch `README.md`, "Updating a pack", step 4.)

---

## 8. QA checks & known traps

### Mechanical checks (run these on any changed `de/` file)

```sh
# 1. Formal address must not appear (should return nothing).
grep -rnE '\b(Sie|Ihnen|Ihre[mnrs]?) (können|müssen|sollten|finden|klicken|öffnen|wählen|haben|brauchen)' de/

# 1b. Courtesy-capital du-forms. NOTE: a bare \b(Du|Dein|Dir|Dich)\b grep is
#     USELESS here — 173 of its 174 hits are correct sentence-initial
#     capitals. Anchor to mid-sentence instead (expect exactly 1 hit, the
#     "(Du bist hier)" UI gloss in game/map-time-weather.md:30).
grep -rnE '[a-zäöüß,] (Du|Dein|Deine[mnrs]?|Dir|Dich)\b' de/

# 2. Imperative: Klicke is always wrong here.
grep -rn '\bKlicke\b' de/

# 3. Typography.
grep -rn '—' de/                       # em dash: 4 known (3 residual + 1 correct)
grep -rnP '\x{00A0}' de/               # NBSP: must be ZERO (not 5 — see residual 6)
grep -rnU $'\r' de/                    # CRLF: must be zero
grep -rnE '[0-9]%' de/ | grep -v '`'   # unspaced percent in prose: 16 known

# 4. Banned alternates (all must be zero).
grep -rnE 'Voreinstellung|Weltbuch|Wissensbuch|Mitteilung|Kunstfigur|Merkmalskarte|Wachhaltesperre|Aktivsperre|Batterieoptimierung|Nichtspielercharakter|Rollenspiel-Modus|Spielmodus|Unterhaltungsmodus|Rate-Begrenzung|Beiwerk|Token-Etat|Zeichenbudget|Rollenprofil|Spielerprofil|Wischer|Figurenbild|Web-Haken|Kanalumschaltung|Dienstleister|Umgebungs-Variable|Datenträger|gecacht|Rückspielen|Lorebookeintrag|daß|muß' de/

# 4b. NOT zero — known drift with a documented baseline. Investigate only a
#     count that moved; see the residuals table for the current numbers.
grep -rc 'Endpunkt' de/ | grep -v ':0'    # 27 across 12 files  (residual 7)
grep -rc 'Werkzeug' de/ | grep -v ':0'    # 97 total, 28 of them tool-sense in
                                          # integrations/home-assistant.md (residual 8)
grep -rn 'Figur' de/ | grep -v 'table-games\|built-in-agents\|prd-v3'  # residual 3
grep -rn 'Ratenlimit\|Anbindung\|vom Engine' de/          # residuals 1, 2, 9

# 5. Declension traps.
grep -rnE '\b(dem|den) Agent\b' de/    # must be Agenten
grep -rnE 'Token Budget|Prompt Preset|Chat Einstellungen' de/   # Deppenleerzeichen

# 6. Link fragments must stay English-slugged (9 links total, 0 offenders).
grep -rnoE '\]\([^)]*#[a-zäöüß-]*[äöüß][a-zäöüß-]*\)' de/
```

A note for whoever ports these checks to a script: **do not reach for a
JS-flavoured `\w` or `\b`.** In JavaScript `\w` is `[A-Za-z0-9_]`, so `\bPrüf\b`
and `\bWähle\b` misfire on the umlaut and every count in §1 comes out wrong.
Python's `re` is Unicode-aware by default and was used for every number in this
file; GNU `grep -P` needs the `(*UCP)` verb or an explicit class. The same trap
bites much harder on non-Latin packs — **it must stay documented for `ru`**,
where a JS `\w` matches nothing at all in Cyrillic.

### Tooling traps

- **The app locale `de.json` is NOT a terminology source.** It uses
  `Voreinstellungen` for presets, `Zweig` for a chat branch, and
  `Persönliche Erweiterungen` as a product name — all of which contradict this
  glossary — and it carries outright defects (`benutzergegonnene`, `Kopiiere`,
  `Wissenquellen`, "lokale **Coden**"). The docs are written against the
  **English** UI by design (§3). Consult `de.json` only to check whether a
  German UI string exists at all, never for wording.
  *(Carried forward from the original cycle. `de.json` lives in the Engine
  repo, not on this branch, so the specific defect list could not be
  re-verified during the 2026-09-01 re-derivation — treat it as a recorded
  ruling, not a measured claim.)*
- **Windows checkouts silently rewrite line endings.** `validate-pack.mjs`
  fails on CRLF; `.gitattributes` on this branch is the guard — verified
  present and reading `* text eol=lf`, with the comment "Never check out
  CRLF" — but a copy through an editor or a scratch directory can defeat it.
  Re-run the validator after any out-of-tree edit. The pack is currently clean
  at **0 CRLF**.
- **The manifest must be rebuilt in the same commit as content**
  (`build-manifest.mjs`, then `validate-pack.mjs`) or the pack fails hash
  verification at download time, and the user gets the English fallback with no
  visible explanation.
- **Renames and deletions must be mirrored from `docs/` on `staging`**, or the
  file is orphaned — `validate-pack.mjs` catches orphans, but only for files
  that exist; a *missing* translation degrades silently to the per-file English
  fallback and is easy to miss in review.

### Known pack residuals — documented, not fixed (see R4/R5)

| # | Residual | Where | Why it is left |
|---|---|---|---|
| 1 | **`Anbindung`** used as the carrier noun in the "what is a connection" definition, against the plurality choice `Verknüpfung` | `agents/memory.md:36` ("Eine Verbindung ist eine gespeicherte **Anbindung** an einen KI-Anbieter."), `noodle/overview.md:16` (plus two unrelated-sense uses: `development/chat-resource-drag-drop-plan.md:237` "Anbindung der Panels", `development/code-cleanup-audit.md:239` "Anbindung an den Host") | Flagged in an earlier cycle; 4 files untouched since. The **headword** `Verbindung` is fully standardized (565 hits, no competing headword) — only the definitional carrier noun varies: `Verknüpfung` ×3 (`chats/chat-settings.md:28`, `chats/guided-and-impersonate.md:90`, `conversation/getting-started.md:29`), `Anbindung` ×2, `Setup` ×1 (`connections/connecting-to-a-provider.md:7`), `Verbindung` self-referentially ×1 (`media/illustrator-agent.md:15`). *Corrected 2026-09-01: an earlier draft listed `Eintrag` and `Konfiguration` here; neither is attested.* Low reader impact. |
| 2 | **`Ratenlimit`** — false friend (`Rate` = *installment payment* in ordinary German) | `noodle/settings.md:200`, the pack's only rate-limit rendering | Flagged in an earlier cycle. Because there is no competing precedent anywhere in the pack, the correct term is an open decision (`Rate Limit` vs `Anfragelimit`) and is deliberately **not** resolved here. |
| 3 | **`Figur` / `Figurenkarte` / `Figurenreihenfolge` / `Figuren-ID` / `Figurengalerie`** instead of `Charakter` / `Charakterkarte` | `characters/galleries.md` lines 73, 79, 81, 83, 85, 89, 91 — **13 occurrences**, plus **3** at `chats/sending-and-streaming.md:56` (`Figur`, `Figurengalerie`, `Figurengalerien`); **16 in the drifted sense** | *Discovered 2026-09-01; recount 2026-09-01 raised it from the 8 first reported to 13 in `galleries.md`.* Genuine terminology drift in one guide against 1,275 `Charakter` / 91 `Charakterkarte`, and `Figurenkarte` is the pack's only competing spelling of `Charakterkarte`. It breaks the hit-count search for the most searched noun in the pack. **Highest-priority residual.** Correct, leave alone: `Figuren` = *chess pieces* in `conversation/table-games.md:89–91` and `agents/built-in-agents.md:288`; `Figur`/`Figuren` in `development/hierarchical-locations-prd-v3.md:159/161/419/1041/1111` contrasts with `Charaktere` in the same sentences ("sichtbare Charaktere … die führende sichtbare Figur") and reads as deliberate. |
| 4 | **Unspaced percent in prose** (`0%`, `100%`, `90%`) against the pack's `5 %` convention — **16 occurrences** | `appearance/appearance-settings.md:87, 90, 91, 97, 98` (15 occurrences on 5 lines), `agents/knowledge-sources.md:83` (1) | Cosmetic, and file-scoped to two files — but note it outnumbers the 15 conforming occurrences, so the convention is a 4-file majority rather than an overwhelming one. Percent inside code fences and CSS is correct as-is and must not be touched. |
| 5 | **Em dash in German prose** (3 instances) against the 806:3 en-dash convention | `agents/custom-agents.md:113`, `:114`, `TROUBLESHOOTING.md:260` | Cosmetic. The fourth em dash (`lorebooks/entries.md:189`) is **correct** — it is inside a byte-identical English code span and must stay. |
| 6 | ~~NBSP as table padding~~ — **withdrawn; there is no NBSP in the pack** | `extending/personal-extensions.md:167–171` | *Corrected 2026-09-01.* A full codepoint scan returns **0 × U+00A0**. The 5 characters on those lines are **U+FE0F variation selectors**, one per row, attached to the ⚠️ emoji in the capability matrix. Kept in the table so the next reviewer does not re-file the same false positive. Nothing to sweep. |
| 7 | **`Endpoint` vs `Endpunkt`** — the pack's actual split, and the reverse of what an earlier draft of this glossary prescribed | `Endpunkt` **27** across 12 files (`development/frontend.md:456` "## API-Endpunkte", `connections/providers-reference.md:66`, `CONFIGURATION.md:132`, `media/image-providers.md:96`, …). `Endpoint` **11**: 5 inside English UI labels or code (`**Embedding Endpoint URL**`, `**Local / Custom Endpoint**`, `**RunPod Endpoint ID**`) which are correct by §3.1, and **6 in bare German prose — 5 of them in `connections/local-self-hosted.md:9, 55, 59`** plus `media/comfyui.md:20` | *Discovered 2026-09-01.* `Endpunkt` is the settled German headword by a wide margin; `connections/local-self-hosted.md` is a single drifted guide that also carries the concept's inline definition ("Ein **Endpoint** ist die Webadresse, unter der ein Server auf Anfragen wartet."), which is why an earlier pass mistook the minority for the rule. Fix as a terminology change in its own commit, and rewrite that definition sentence with it. Second-priority residual after 3. |
| 8 | **`Werkzeug`/`Werkzeuge` as the headword for a custom tool**, against `das Tool` | `integrations/home-assistant.md` — **28 `Werkzeug*` against 7 `Tool`** in one guide (lines 11, 15, 80, 81, 92, 102, 104, 106, 111, 113, 115, 128, 143, 188, 190, 192, 204, 210, 220, 228, 232) | *Discovered 2026-09-01.* The canonical guide `extending/custom-tools.md` uses `Tool` **60×** and `Werkzeug` **0×**; `home-assistant.md` inverts that for the identical concept, and its line 11 makes the collision explicit: "Sie legt Smart-Home-**Werkzeuge** in Marinara an … Marinara nennt sie „custom tools“." One guide, one sweep. **Do not** mass-replace `Werkzeug` pack-wide: of the 97 bare `Werkzeug`/`Werkzeuge`/`Werkzeugen` in the pack, 27 are this guide's and the other **70** mean a generic piece of software (Tailscale at `FAQ.md:39` and `REMOTE_ACCESS.md:16`, Git at `UPGRADING.md:33`, `backgroundremover` at `TROUBLESHOOTING.md:197`) — those are correct, as are the 37 `Werkzeugleiste` = *toolbar*. |
| 9 | **`vom Engine`** — wrong gender for `die Engine` | `development/file-storage.md:35` ("werden **vom Engine** nie gelöscht") | *Discovered 2026-09-01.* One slip against 32 correctly feminine article uses (`die Engine` 13, `der Engine` 19, `von der Engine` at `development/optional-agent-packages.md:62`). Should read `von der Engine`. Trivial, but it is a grammar defect rather than a style choice, so it does not need the same deliberation as a terminology sweep — fold it into the next edit that touches `file-storage.md`. |

Residuals 1, 2, 4 and 5 are cosmetic or scoped; 6 is withdrawn and 9 is a
one-word grammar fix. **Residuals 3, 7 and 8 are the ones worth dedicated
sweeps** — each is a real terminology split that defeats the hit-count search
(§4), each is confined to one or two guides, and each should be fixed as a
terminology change with its own manifest rebuild rather than folded into
unrelated content work. Priority order: **3** (`Figur`, 16 hits, the most
searched noun in the pack), then **7** (`Endpoint`, 6 prose hits and a wrong
inline definition), then **8** (`Werkzeug`, 28 hits in one guide).

Per R5 the `Ratenlimit` and `Anbindung` scheduling ruling still stands and is
untouched by this review; residuals 3, 7 and 8 are new findings from the
2026-09-01 re-derivation and inherit R4's "document, do not silently fix"
treatment rather than any earlier scheduling decision.

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**Figurenbeschreibung**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **Temperament**; a ruleset uses **Regelsatz**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **legendäre Aktionen**; triggered reactions use **Reaktionen**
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

## Decision authoring and catchup (2026-09-24)

- Use **Decision-Modell** in prose for the selected decision backend; keep the
  English UI label **Decision model** and gloss it once as *Entscheidungsmodell*.
- Use **Aktivierungsfrage** for an agent activation question and **Aussage** for
  a factual statement. A prompt **Decision-Bedingung** evaluates that statement;
  it is not an agent's activation gate.
- Distinguish **Antwort-Cache** (Decision answer reuse) from **Prompt-Cache**
  (provider prefix reuse), and **Aussagenkontingent** from a request/spending cap.
- Keep modifier literals (`sticky:`, `cooldown:`, `every:`, `priority:`), API keys,
  code examples and link fragments exactly as in English.
- The added historical API and combat handoff text describes its source's state
  and limitations; translating it does not claim a fresh implementation test.

## Voice tab and per-character voices (2026-10-03)

- *AU copy* is **AU-Kopie** (hyphenated loan compound, §6); *the original of an
  AU copy* is **das Original einer AU-Kopie**. Keep it identical in
  `characters/creating-and-editing-characters.md` and `media/tts-setup.md`.
- The character editor's **Voice** tab gets its one-time gloss *(Stimme)* in the
  lead sentence of `## Tab „Voice“`, not in the intro and tab-order lists, where
  that file leaves every tab name unglossed. **Preview** keeps the pack's
  existing *(Vorschau)* (`characters/colors-and-stats.md:13`).
- New button glosses: **Use a voice per character** *(eigene Stimme pro
  Charakter verwenden)*; **Open Text to Speech settings**
  *(Text-to-Speech-Einstellungen öffnen)*.
- Build output is **die gebauten App-Dateien** (cf. `INSTALLATION.md:28`
  „fertig gebaute Version“); the folder is the inline-code compound
  **`dist`-Ordner**, the same pattern as `` `.zip`-Archiv `` (`FAQ.md:144`).

## Send without wrapper (2026-10-03)

- A section's *wrapper* (its tag or heading) is **die Umschließung**, the noun of
  the verb the pack already uses for wrapping (`prompts/presets.md`, „wie jeder
  Abschnitt … umschlossen wird“). Do not use `Wrapper` in this sense; that loan is
  reserved for the Android app and code wrappers (`FAQ.md`, `development/`).
- **Send without wrapper** is glossed once as *(ohne Umschließung senden)*.
  A plural reference to prompt blocks in prose is **Prompt Blocks** (loan plural
  `-s`, §6), so a search for „Prompt Block“ still finds it.
- Link text to `characters/creating-and-editing-characters.md` is the guide's H1,
  **Charaktere anlegen und bearbeiten**, never „Charaktere erstellen und
  bearbeiten“ (all 17 links aligned on 2026-10-03).

## Noodle auto-translation (2026-10-03)

- The Noodle settings section **Translation** keeps the pack's *(Übersetzung)*
  gloss (`integrations/message-translation.md`), and **Translate** keeps
  *(Übersetzen)*.
- *Translator defaults* are **Übersetzungs-Standardwerte**, hyphenated like the
  pack's `Verbindungs-Standardwerte` and `Bild-Standardwerte`. **Save translator
  defaults** is glossed once as *(Übersetzungs-Standardwerte speichern)*; reuse
  it when `integrations/message-translation.md` documents that button.
- The toggle **Translate posts automatically** stays unglossed in
  `noodle/settings.md`, like that file's other setting bullets.
- **Reset Noodle Timeline** now first appears in the new `## Translation`
  section, so its one-time gloss *(Noodle-Timeline zurücksetzen)* sits there.

## Professor Mari, Search, Re-scan scenes and onboarding (2026-10-11)

Cycle precedent for the #7382, #7396, #7372 and #7309 sync:

- Prose that says *Mari* now says **Professor Mari**, as in English. Compounds
  hyphenate the whole name (§6): **Professor-Mari-Chat**, **Professor-Mari-Schrift**
  (cf. `contrib/engine-foundations-overview.md` „Professor-Mari-Datenbankbefehlen“).
  Bold UI labels keep the app's short form byte-exact: **Ask Prof. Mari**
  *(Prof. Mari fragen)*, **Prof. Mari** (widget preset, unglossed),
  **Continue with Prof. Mari** *(mit Prof. Mari weitermachen)*,
  **Same as Prof. Mari** *(dieselbe Verbindung wie Prof. Mari)*,
  **Ask Prof. Mari more…** *(Prof. Mari mehr fragen)*.
- The Cmd/Ctrl+K omnibar is **die Suche** in prose; the bold label **Search** is
  glossed once as *(Suche)*. A *quick answer* is **eine schnelle Antwort**;
  **Quick answers in Search** is glossed *(schnelle Antworten in der Suche)* and
  its section heading is translated („## Schnelle Antworten in der Suche“), so a
  literal count of that English string is one lower than English.
  **Search and Professor Mari settings** *(Einstellungen für Suche und Professor
  Mari)*; prose: „die Einstellungen für Suche und Professor Mari“.
- Professor Mari's *change card* is **die Änderungskarte** (replaces the old
  Keep/Restore *Prüfkarte* in `home/professor-mari.md`; `FAQ.md` keeps
  *Prüfkarte* while its English still says *review card*; the dependency/registry
  *Prüfkarte* is a different card and stays). *Permissions mode* is
  **der Berechtigungsmodus**; *Manual mode* is „im Modus Manual“. A *handoff*
  is **die Übergabe**, a *context item* **das Kontextelement**, a *resource*
  (character, persona, lorebook, preset) **das Objekt**, as elsewhere in
  `home/professor-mari.md`.
- Glosses: **Aware of** *(im Blick)*, **Undo** *(rückgängig)*, **Retry**
  *(wiederholen)* kept distinct from **Try again** *(erneut versuchen)*,
  **Turn on** *(einschalten)*, **Put back** *(zurücklegen)*, **Don't apply**
  *(nicht anwenden)*. **Not saved**, **Undo until**, **Undo closed** and **In use**
  are app-rendered statuses and stay unglossed (§3.3).
- **Show "older messages not sent" note** keeps its straight ASCII quotes inside
  the bold; its one-time gloss is *(Hinweis „ältere Nachrichten nicht gesendet“
  anzeigen)*, German quotes outside the bold only.
- **Command Center** (the extension contribution target) stays English and
  unbolded, like the English. *Fails closed* is rendered by outcome, „wird
  abgelehnt“, matching `development/multiplayer.md` and `development/frontend.md`.
  The work-item name `omnibar slice 38a` stays literal („im Arbeitsschritt
  omnibar slice 38a“).
- Advanced Memory: *scene check* is **die Szenenprüfung** everywhere; the old
  *Szenenendprüfung* is retired. `chats/peek-prompt.md` keeps „Prüfung auf ein
  Szenenende“ while its English still says *scene-end check*. *Scene starts* are
  **Szenenanfänge**, a *scene-break line* is **die Szenentrennzeile**, an
  *out-of-character POV note* is „ein POV-Hinweis außerhalb der Rolle“.
  **Re-scan scenes** *(Szenen neu durchsuchen)* and **Re-scan** *(neu
  durchsuchen)*; the section heading is „### Szenen neu durchsuchen“.
- Interactive onboarding: the concept is **interaktives Onboarding** (H1 and link
  text „Interaktives Onboarding“, declined „das interaktive Onboarding“ where the
  sentence needs it); the switch **Interactive onboarding** is glossed
  *(interaktives Onboarding)*. *Card author* is **der Kartenautor**, *players*
  **Spieler** (generic, §1), the new chat wizard **der Einrichtungsassistent**.
  Label glosses: **How onboarding works** *(so funktioniert Onboarding)*,
  **Onboarding Questions** *(Onboarding-Fragen)*, **Add Question** *(Frage
  hinzufügen)*, **Variable Name** *(Variablenname)*, **Options** *(Optionen)*,
  **Value** *(Wert)*, **Help text for players** *(Hilfetext für Spieler)*,
  **Allow own answer** *(eigene Antwort erlauben)*, **Write your own** *(eigene
  Antwort schreiben)*, **Multi-Select** *(Mehrfachauswahl)*, **Available
  variables** *(verfügbare Variablen)*, **Rendered preview** *(gerenderte
  Vorschau)*, **Create your persona** *(deine Persona erstellen)*, kept distinct
  from **Create persona** *(Persona erstellen)*. **Question (shown to user)** has
  parentheses and stays unglossed (§3.3). The **None** row's subtitle is quoted:
  „bleibst du mit **None** („Stay anonymous“) anonym“.
- Gloss placement when English inserts a new first use above an already-glossed
  mention (**Settings** and **Delete** in `home/professor-mari.md`, **Use Decision
  model** in `agents/memory.md`): the one-time gloss moves to the new first use and
  the later mention drops it (§3.2), as with **Reset Noodle Timeline** (2026-10-03).
  The label stays glossed exactly once per document.

## Rulesets catch-up: items, live states, pool fights (2026-10-13)

Cycle precedent for the #7492 catch-up of `extending/writing-rulesets.md`:

- *Live state* (both the generic "live state" and a `live.states` entry) is
  **der Live-Zustand**, as in `development/game-rulesets-and-sheets-implementation.md`;
  keep it apart from *condition*, **der Zustand**. A *live read* is **ein
  Live-Lesezugriff**. A *live pool* stays **laufender Pool**, as the file already had it.
- Items: **der Gegenstand**, *item stat* **der Gegenstandswert**, an item's `slots`
  **der Trageplatz** (never `Zauberplatz`, which is a spell slot), *worn*
  **getragen/angelegt** against *carried* **mitgeführt**, *bag* **die Tasche** (as in
  `game/combat.md`), *stack* **der Stapel**, *bind/cursed* **binden/verflucht**,
  *encumbered* **belastet**, the carry stat **der Traglastwert**, *charges*
  **Ladungen**, `clip` **das Magazin**, *off hand* **die Nebenhand**, *floor*
  **Untergrenze/Mindestschaden**.
- Money and markets: *coin* **die Münze**, a currency *family* **die Familie**, a
  buyer's *purse* **der Geldbeutel**, a place's `purse` **die Kasse**, *seller* **der
  Händler**, *market day* **der Markttag**, *loot table* **die Beutetabelle**, a loot
  *pick* **die Ziehung**.
- Combat: *contest* **die vergleichende Probe** (cf. `development/game-combat-roadmap.md`),
  grab/shove/break free **Packen/Stoßen/Losreißen**; *soak* **die Schadensminderung**
  (noun) and **absorbieren** (verb); *hardness* **die Härte**; initiative styles that
  take or spend are **nehmender/ausgebender Stil**, so *a spending blow* is **ein Schlag
  im ausgebenden Stil**; *crash* **der Zusammenbruch/zusammengebrochen**; *untrained*
  **ohne Ausbildung**; a skill's `cap` **die Obergrenze**; *counter* **der Konter**;
  *parry* **die Parade**.
- Example content: ruleset labels (Guard, Burden, Bulk, Dawn bell, Rattled, Hand axe)
  stay English. Lowercase descriptive mentions are translated (Handaxt, Jagdbogen,
  Witwenring, Morgenglocke). Fight-log sentences are translated with labels kept
  English, following this file's existing practice. Item-detail and Game Master strings
  in inline code, and quoted UI strings, stay English.
- New prose in this file uses „…“. Older paragraphs of `extending/writing-rulesets.md`
  still use straight quotes; that is a documented residual, not swept here (R4).

## Game HUD sections and memory budget (2026-10-14)

Cycle precedent for the #7604 and #7595 sync (`appearance/appearance-settings.md`,
`appearance/custom-css-themes.md`, `agents/memory.md`):

- Game Mode *dialogs* (pop-up windows) are **Dialogfenster**, as elsewhere in the
  pack. Keep them apart from the *Game dialogue box*, **das Game-Dialogfeld**.
- *Combat panels* are **Kampfpanels** (closed like `Kartenpanel`, loan plural `-s`
  like `Seitenpanels`). Game *logs* are **Protokolle** (cf. `**Logs** (Protokolle)`
  in `game/dice-and-skill-checks.md`), the unbolded *Inventory* is **das Inventar**,
  Game *choices* are **Entscheidungen** (`game/sessions-and-saves.md`), and the
  *Journal* stays **das Journal**. *Game content* is **Game-Inhalte** (carrier
  pattern, §2). Class names and `data-game-section` values stay byte-identical.
- Advanced Memory: an *excerpt* stays **der Auszug**; *the memories that can be
  recalled* are „die Erinnerungen, die abgerufen werden können“. The new budget
  sentence writes `10 %` (§5); the `**70%**`, `**2,000**` and `**8,196**` already in
  that Setup list are unswept residuals (R4). The sentence after the new one says
  „dieses Budgets“ instead of „davon“, because the inserted sentence would otherwise
  make „davon“ point to the maximum context.

## Character recollections (2026-10-14)

Cycle precedent for the #7605 sync (`agents/memory.md`: the new section
„### Charaktererinnerungen“ and the Setup priority sentence):

- A *character recollection* is **die Charaktererinnerung**, pl.
  **Charaktererinnerungen**: a closed native compound like `Charakterkarte` (§6),
  used for every mention, so one search finds the feature. Bare **Erinnerung**
  stays the generic Advanced Memory memory („Erinnerungen, die abgerufen werden
  können“, „die Erinnerung eines Charakters“ in the access paragraphs). Only the
  section's first bullet says „eine kurze Erinnerung daran“, where it defines the
  term. The prompt line `Kaito's personal recollections from this scene: *…*` stays
  an English code span; *personal recollections* needs no second German term.
- The setting **Character recollections** is glossed once *(Charaktererinnerungen)*;
  the later mention (the scene's section in **Access memories for this chat**) stays
  bare. Heading and Setup link text use the same word.
- The translated heading follows the file's `<a id="fixing-memory-problems"></a>`
  pattern: `<a id="character-recollections"></a>`, a blank line, then the heading, so
  the English same-file link `(#character-recollections)` stays byte-identical and
  resolves (§6).
- The four-word copy check is described, not named: a recollection „übernimmt vier
  Wörter am Stück“ and „wird weggelassen“. No noun was coined for it.
- *In the first person and in their own voice* is „in der Ich-Form und in seinem
  eigenen Tonfall“. Not *Stimme*, which this pack spends on the TTS voice
  (`media/tts-setup.md`, the **Voice** tab).
- **Writing character recollections** (progress) and **Manually edited** (badge) are
  app-rendered statuses and stay unglossed (§3.3). The new bare button **Prepare** is
  glossed *(Vorbereiten)*; **Resume** and **Re-scan scenes** keep their earlier
  glosses in the file.
- Other renderings: *knowledge start* „der Beginn seines Wissensbereichs“ (cf.
  „Wissensbereiche“ in the same file); *the Helper's room for the scene* „der Platz,
  den der Helfer für die Szene hat“ (**der Helfer**, as in the Fix section); the
  *recollection run* „der Durchgang für Charaktererinnerungen“; *out of date*
  „veraltet“; *left out of prompts* „bleibt aus den Prompts heraus“; *never cut short*
  „wird nie gekürzt“; *the model is told to* „das Modell wird angewiesen“.

## TTS emotion indicators (2026-10-17)

Precedent from the #7763 sync (`media/tts-setup.md`):

- **Roleplay speaker extractor** is glossed *(Sprechererkennung in Roleplay)*.
- **Enable emotion indicators** is glossed *(Emotionshinweise aktivieren)*.

## Release catch-up (2026-10-19)

Precedents from the release catch-up against Engine `staging` `dcae41337`:

- An *audio connection* is **die Audioverbindung**, pl. **Audioverbindungen**: a
  closed compound, as in `ui/de.json` and most of the pack. The UI group label
  **Audio connections** is glossed once *(Audioverbindungen)*.
- *Reverse proxy* is **der Reverse-Proxy**, pl. **Reverse-Proxys** (Duden-style
  hyphen, §6), also in headings and the link text that points to them.
- *Ruleset clocks* are „Uhren aus Regelsätzen“; *game checkpoints* are
  **Game-Checkpoints** (carrier pattern, §2).
- Avatar framing glosses: **Framing** *(Bildausschnitt)*, **Portrait** *(Porträt)*,
  **Half body** *(Halbkörper)*, **Full body** *(Ganzkörper)*, **New face**
  *(neues Gesicht)*. **Arrange**, **Done** and **Reset** take the `ui/de.json`
  strings *(Anordnen)*, *(Fertig)*, *(Zurücksetzen)*.
- **Queue media generation requests** keeps its pack gloss *(Anfragen zur
  Mediengenerierung in die Warteschlange stellen)*. The `ui/de.json` string
  „Medienformatierungsanfragen in Warteschlange einreihen“ mistranslates
  *generation*; do not copy it into the docs. The UI string is left for a separate
  correction.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Connections redesign and HTML artifacts (2026-11-01)

Precedents from the #8464 and #8603 catch-up against Engine `staging` `6d96cf919`:

- An *account* (a key, sign-in or address for a provider) is **das Konto**, pl.
  **Konten**, with closed compounds **Kontoliste**, **Kontoaktionen**,
  **Kontoeinrichtung** (§6). *Connection* stays **die Verbindung** (§4), now defined
  as in English, „ein API-Key, ein Konto oder ein Endpunkt“ (`FAQ.md`,
  `chats/chat-settings.md`, `home/welcome.md`). That drops residual 1's `Setup`
  and `Verknüpfung` carriers from `connections/connecting-to-a-provider.md` and
  `chats/chat-settings.md`. The *account editor* is **der Konto-Editor**, the
  *model editor* **der Modell-Editor**; **Verbindungs-Editor**/**Verbindungseditor**
  is not retired and stays where the English still says *connection editor*.
- A *job* is **die Aufgabe**, in compounds too: **Parallel jobs** *(parallele
  Aufgaben)*, **Max Parallel Agent Jobs** *(maximal parallele Agentenaufgaben)*.
  The panel section **Jobs** is glossed *(Aufgaben)* („den Bereich **Jobs**“); its
  picker **Model for** is glossed *(Modell für)*. A *picker* is **die Auswahl**
  („die Auswahl **Model for**“, **Modellauswahl**); the *shared connection picker*
  is „### Gemeinsame Verbindungsauswahl“ (`development/optional-agent-packages.md`).
  Job groups: **Pictures & sound** *(Bild und Ton)*, **Behind the scenes** *(hinter
  den Kulissen)*.
- **Main**, the chat job, is a name and stays English: **Main-Modell** (§6),
  **Follow Main** *(Main folgen)*, **Make … my Main** *(… zu meinem Main machen)*,
  **Make it my Main model** *(zu meinem Main-Modell machen)*. Keep it apart from
  the generic lowercase *main model*, „Hauptmodell“ (`agents/custom-agents.md`,
  `connections/local-model.md`). The bold label copies its file's English
  byte-exact (`...` in `FAQ.md` and `chats/managing-chats.md`, `…` in
  `connections/connecting-to-a-provider.md`); the gloss always writes `…`.
- **Shuffle** stays English, in prose too („Mit Shuffle …“, „zu Shuffle
  hinzufügen“), neuter where a pronoun is needed („Bei **Shuffle**, das …“); the
  bold option is glossed *(Zufallsauswahl)*. It retires the connection
  *Zufallspool* in the redesigned guides. `prompts/generation-parameters.md` keeps
  „Zufallspool an Verbindungen“ while its English still says *random connection
  pool*; the `Zufallspool` in `lorebooks/entries.md` is a lorebook random pick and
  stays.
- *Starred* is „mit Stern markiert“: **Starred** *(mit Stern markiert)*, **Star**
  *(mit Stern markieren)*. Other new glosses: **Add account** *(Konto
  hinzufügen)*, **Connect** *(Verbinden)*, **Start chatting** *(Chat beginnen)*,
  **Edit account** *(Konto bearbeiten)*, **Usage and balance** *(Nutzung und
  Guthaben)*, **Model for this chat** *(Modell für diesen Chat)*, **Now**
  *(jetzt)*, **Recent** *(zuletzt genutzt)*, **If it fails** *(falls es
  fehlschlägt)*, **Image reading** *(Bilder lesen)*; in `media/image-providers.md`
  **Add connection** *(Verbindung hinzufügen)*, **Images, video & voice** *(Bilder,
  Video und Stimme)*, **Save and test** *(Speichern und testen)*. The remaining
  panel and menu glosses are literal; copy them from
  `connections/connecting-to-a-provider.md` and
  `connections/organizing-connections.md`. Statuses such as **Follows Main**,
  **Needs key**, **Off** and **This chat only** stay unglossed (§3.3).
- The field **Address** is glossed *(Adresse)*, „die Adresse“ in prose; *Base URL*
  survives as the concept's other name („Die **Address** (auch Base URL
  genannt)“). The local-server table header *Endpoint* is **Endpunkt** (§4).
  Residual 7 is untouched; its `connections/local-self-hosted.md` lines are now
  9, 53 and 57.
- An *artifact* from `/html` or **HTML Artifacts** is **das Artefakt**, the word
  the pack already uses for package artifacts; context separates the senses, as in
  English. **HTML Artifacts** is glossed *(HTML-Artefakte)*; *in-world* is „aus der
  Spielwelt“, as in the Immersive HTML entry (`agents/built-in-agents.md`).
- Translated headings carry the English slug as `<a id>` (as on 2026-10-14):
  `choosing-the-model-for-each-job` and `choosing-a-model-for-one-chat`
  (`connections/connecting-to-a-provider.md`), `artifacts-on-demand` above
  „## Artefakte auf Abruf“ (`roleplay/getting-started.md`). „## Shuffle“
  (`connections/organizing-connections.md`) keeps the feature name (§6), so
  `#shuffle` resolves without one. The removed
  `the-random-pool-and-quick-connection-switcher` anchor has no `de/` links left.
- Where English dropped a label's old first use, its one-time gloss moved to the
  new first use (rule of 2026-10-11): **Save**, **Send Test Message** and **Model**
  in `connections/subscription-clis.md`, **Model** in `chats/chat-settings.md`,
  **Thinking** in `connections/decision-models.md`. In `media/image-providers.md`
  the first **Endpoint** sits in an English parenthesis, which became spaced en
  dashes so the gloss stays at first use without nesting parentheses: „Die **Base
  URL** – in der Verbindung als **Endpoint** (Endpunkt) angezeigt – ist …“.
- `ui/de.json` has no value yet for the redesigned `connections.*` keys behind
  **Jobs**, **Model for**, **Shuffle**, **Starred**, **Follow Main**, **Add
  account**, **Start chatting**, **Usage and balance**, **Address**, the job groups
  and the picker rows (**Now**, **Recent**, **If it fails**), so those glosses are
  coined for the docs; recheck them when the UI pack ships those keys. Glosses that
  match an existing `ui/de.json` string (case aside): *(Verbinden)*,
  *(HTML-Artefakte)*, *(Modell für diesen Chat)*, *(Nachdenken)*, *(hinter den
  Kulissen)*. The Agent Organizer's „Bild & Ton“ and the Command Center's
  „Kürzlich“ are other keys; the docs keep *(Bild und Ton)* and *(zuletzt genutzt)*.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Precedents from the #8654 / #8657 / chat-profiles (`10d6d34e08`) catch-up against Engine `staging` `7450d4e70`:

- Faceted sprite names (`characters/sprites.md`): the extra name words are „weitere
  Wörter“ after the **Gesichtsausdruck**; *outfit or condition* is „Outfit oder
  Zustand“ (**der Zustand**, as on 2026-10-13). No noun was coined for *facet* or
  *faceted name*. *A `happy_pajamas` sprite* is „ein Sprite `happy_pajamas`“, *any
  happy sprite* „irgendein Sprite für happy“, like the file's „Varianten von happy“.
- Rigged models (`agents/avatars.md`, `agents/built-in-agents.md`): *rigged* is
  **geriggt** („ein geriggtes `.glb`“, „geriggte Modelle“), *rig* **das Rig** (pl.
  **Rigs**, as the MMD paragraph already had it), *rig the model with Mixamo* „gib
  dem Modell mit Mixamo ein Rig“ (cf. „Gib dem Modell ein humanoides Skelett“). *Bone* stays **der
  Knochen**, *body bones* **Körperknochen**; bones are matched „über ihre Namen
  zugeordnet“. *Blend shapes (shape keys or morph targets)* are the English loans
  **Blend Shapes (Shape Keys oder Morph Targets)**, like the file's „einen Shape Key“.
  *A-pose* is **A-Pose** (cf. „T-Pose“); *talking nods* „das Nicken beim Sprechen“;
  *waiting poses* keep **Wartehaltungen**.
- The new heading „## GLB- und FBX-Avatare: geriggte Modelle“ carries
  `<a id="glb-and-fbx-avatars-rigged-models"></a>`, and its link text is „GLB- und
  FBX-Avatare“ (as „3D-Avatare“ for `#3d-avatars-vrm-models`).
- Glosses: **GLB or FBX model** *(GLB- oder FBX-Modell)*, at its new first use in the
  setup step, after **MMD PMX model** *(MMD-PMX-Modell)*; **Import GLB or FBX** *(GLB
  oder FBX importieren)*, after **Import PMX or ZIP**. **Faces and mouth shapes**,
  **Avatar type** and **VRM model** were already glossed earlier in the file and stay
  bare in the new section. The FBX exporter options **Embed Media** and **Embed
  Textures** are another app's labels and stay unglossed, like the file's Blender
  labels (**Get Extensions**, **Preferences**).
- Profile builder (`chats/settings-profiles.md`): a *slot* stays **der Steckplatz**,
  the drop target *field* is **das Feld** („ein Feld für nur einen Eintrag“).
  *Multi-select* is described, not named („hältst du am Desktop Strg (unter macOS
  Command) gedrückt, um mehrere Einträge zu wählen“); *selection controls* are
  „Steuerelemente zur Auswahl“; *a library sidebar* is „die Seitenleiste einer
  Bibliothek“, not a compound: §6 keeps native-only compounds closed, and
  *Bibliotheksseitenleiste* does not read. **Tools** stays bare (its `ui/de.json`
  value is „Tools“, §4 `das Tool`). **Clear selection** *(Auswahl aufheben)* and **None**
  *(keine)* take the wording of other `ui/de.json` keys (`clearSelection`,
  `avatars.vrm.expressions.none`, case aside).
- `ui/de.json` has no value yet for `avatars.glbFbx.*`, `avatars.setup.kind.glbFbx`,
  `chat.settingsProfile.builder.clear` or `chat.settingsProfile.builder.none`, so
  *(GLB- oder FBX-Modell)*, *(GLB oder FBX importieren)*, *(Auswahl aufheben)* and
  *(keine)* are docs glosses; recheck them when the UI pack ships those keys.

## Embedding test, scoped regex favorites and Termux upgrades (2026-11-02, #8681)

Precedents from the #8681 catch-up against Engine `staging` `db2d6ead7`
(`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`,
`extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`):

- **Embedding provider** is glossed *(Embedding-Anbieter)* (§4 `der Anbieter`) and is
  masculine in prose („keinen eigenen **Embedding provider**“, „das Modell ihres
  **Embedding provider**“); **Same as this provider** is *(wie dieser Anbieter)*. The
  prose keeps **Verbindung** wherever English still says connection. `ui/de.json` still
  renders `ui.connections.connectioneditor.embeddingConnection` and
  `ui.connections.connectioneditor.sameAsThisConnection` from the old English
  („Embedding-Verbindung“, „Wie diese Verbindung“), so these glosses follow the current
  English label; recheck them when the UI pack catches up.
- **Built-in model** keeps its *(eingebautes Modell)* gloss (2026-11-01) in the lorebook
  picker. **Local Model (sidecar)** left `lorebooks/semantic-search.md` with English and
  stays in the guides whose English still has it (`agents/memory.md`,
  `connections/local-model.md`, `home/professor-mari.md`).
- **Semantic search (embeddings)** keeps the file's *(semantische Suche)* gloss; the heading
  is „## Das Panel Semantic search (embeddings)“, in the new label's case.
- **Advanced** *(Erweitert)* and **More** *(Mehr)* in the connection editor take the wording
  of other `ui/de.json` keys (`settings.tabs.advanced.label`, `navigation.topbar.more`),
  because `connections.editor.section.advanced` and `connections.editor.more` have no value
  yet. **Test embedding** *(Embedding testen)* is coined, after *(Verbindung testen)*:
  `connections.embeddingTest.button` has no value. Recheck all three when the UI pack ships
  those keys. The result string is quoted as app output, „1536 dimensions“, with no German
  thousands separator.
- Scoped regex: in prose the mode is „der Modus für Scoped Regex Scripts“ (the section name
  stays English, as in the heading of `extending/regex-scripts.md`; no compound is formed).
  **Use preset default** is glossed *(Preset-Standard verwenden)*, the `ui/de.json` value of
  `chat.settings.regex.usePreset`. **Scoped regex default** keeps the
  *(Standard für bereichsbezogene Regex-Skripte)* gloss of `prompts/presets.md` rather than
  the `ui/de.json` „Standard für zugeordnete Regex“, so the label has one gloss pack-wide;
  the file's *scoped scripts* stay **gebundene Skripte**. **Reset View** takes
  *(Ansicht zurücksetzen)*, as in `chats/chat-settings.md`. A per-script switch „gehört zum
  Skript selbst“. The English parenthesis holding only a „see …“ link after a glossed label
  became its own sentence („Die Schritte stehen unter …“), so no parentheses stack.
- New anchors in the `<a id>` pattern for translated headings the English now links by
  fragment: `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` above „### Die
  Chat-Einstellung Scoped Regex Scripts“ and `<a id="choosing-the-default-profile"></a>` above
  „## Das Standardprofil festlegen“ (`chats/settings-profiles.md`).
- Termux: *upgrade all packages* is „alle Termux-Pakete aktualisieren“, *upgrading only some
  packages* „nur einen Teil der Pakete zu aktualisieren“, and the package upgrade run is **die
  Aktualisierung** (not *Update*, which §4 keeps for Marinara updates); *Termux libraries* are
  **Termux-Bibliotheken**; *press Enter to keep your current one* is „drück Enter, um deine
  aktuelle zu behalten“. The heading „### Termux: CANNOT LINK EXECUTABLE "node"“ keeps the
  English error text byte-exact, straight quotes included, so its slug matches English
  without an anchor. The status **Could not verify that this Marinara Android build can
  safely read your stored data** stays unglossed (§3.3); **Install / Start Marinara** stays
  bare, like its later mention in `TROUBLESHOOTING.md`.
- Residual (R4, not swept): `installation/android-termux.md` calls the launcher **Starter**
  (7× `Starter`/`Starters` from step 4 of the manual install on; the file also has 2×
  `Launcher`), against §4's `der Launcher`.

## GPT Image 2.6 GIFs (2026-11-05, #8872)

Precedents from the #8872 sync against Engine `21da93b590` (`media/image-providers.md`,
`development/optional-agent-packages.md`):

- A *still* / *still picture* (not animated, as against a GIF) is **das Standbild**, as in
  `media/animated-expressions.md`. A GIF *frame* is **der Frame**, pl. **Frames**, as in
  `media/animated-expressions.md` and `media/scene-video.md`; compounds hyphenate (§6):
  **Frame-Größe**; *frame length* is „Dauer pro Frame“. The `Einzelbild` already in
  `agents/avatars.md` and `development/ltx-director-storyboard.md` stays. A *looping GIF* is „ein
  GIF in Endlosschleife“.
- **Image quality** is glossed *(Bildqualität)*, the `ui/de.json` value of
  `ui.connections.connectioneditor.gptImageQuality`. Its option **Max** stays bare, like the level
  options in `prompts/generation-parameters.md`; the `ui/de.json` „Max.“ is not copied.
- **Custom Parameters** *(eigene Parameter)* now first appears in „### GPT Image 2.6“, so the gloss
  moved there and the fal.ai mention is bare (rule of 2026-10-11).

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed *(eigene Anfrage-Header)*: *custom* is „eigen“ as in
  „Ein eigener Workflow“ in the same file, *request* is **die Anfrage** (the pack's word), and
  *header* is **der Header**, pl. **Header**, as in `REMOTE_ACCESS.md`. It happens to equal
  `ui/de.json`, which is not a wording source (§8). **API key** stays bare as everywhere in the
  pack.
- The heading „## Proxy mit Authentifizierung nutzen“ carries
  `<a id="use-an-authenticated-proxy"></a>`; the link text in step 2 and in the Troubleshooting
  row repeats the heading. „mit Authentifizierung“ pairs with the file's „ohne
  Authentifizierung“.
- *A proxy in front of ComfyUI* is „ein Proxy vor ComfyUI“ or „ein vorgeschalteter Proxy“. A
  *secret* in a header is **der Geheimwert**, as in `TROUBLESHOOTING.md`; *credentials* are
  **Zugangsdaten**. An auth *scheme* such as `Basic ...` is **das Schema**; a code span takes
  the hyphenated carrier noun „`Authorization: Bearer`-Header“ (§6).

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- New glosses: **Apply to** *(Anwenden auf)*, **Use default** *(Standard verwenden)* and
  **Unlink from** *(Trennen von)*, capitalised like **Disconnect** (Trennen) in the same file;
  **Reinstall** *(neu installieren)* is lowercase like the other multi-word glosses in its file.
  `ui/de.json` has no values for these keys, so they are coined; recheck them when the UI
  translations ship. „Anwenden auf“ and **Choose Folder** (Ordner wählen) happen to equal
  `ui/de.json` strings for other keys, which is not a wording source (§8).
- Left bare: the option **This chat**, like **Liked Songs**; **All chats (default)**, whose own
  parentheses would collide with a gloss; the statuses **In use:**, **From**, **Default**,
  **Needs reinstall** and **Not set up** (§3.3); and the field labels
  **Music folder on this device** and **Default music folder on this device**.
- The heading „### Einen anderen Ordner für einen Chat oder Charakter nutzen“, an infinitive
  like „## Eigene Musikdateien nutzen“, carries
  `<a id="use-a-different-folder-for-a-chat-or-character"></a>`; the `game/game-assets.md`
  link repeats it as link text.
- A branch is **die Verzweigung**, a group chat **der Gruppenchat**, the runtime **die
  Laufzeit**; exports are **Chat-Exporte**, **Einstellungsprofile**, **Agenten-Exporte**. Music
  plays „aus dem Ordner“, not „den Ordner“, and a story „bekommt“ its soundtrack rather than
  „spielt“ it (R1). The Troubleshooting lead-in opens „Über Fernzugriff …“ to cover both cases.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 sync (`chats/group-chats.md`, `media/music.md`,
`media/tts-setup.md`), against Engine `9650a8e6f0`:

- **Open character card** stays bare in its parentheses, like the table's other tooltips
  (**Remove from chat**, **Drag to reorder**, **Disable in chat**). The `ui/de.json` value
  „Charakterkarte öffnen“ of `ui.chat.chatsettingsdrawer.openCharacterCard` is not copied (§8).
  **Add Character** and **Chat Settings** keep their first-mention glosses earlier in the file
  and are bare in the new rows. A member's *full card* is „die vollständige Karte eines
  Mitglieds“; members already in the chat are „Die Mitglieder des Chats sind schon angehakt“,
  „angehakt“ being the pack's word for a checked box (not „Mitglieder, die schon im Chat sind,
  sind …“, whose doubled „sind“ reads clumsily).
- **Game Assets Music Folder** stays bare like **Game Assets music folder** in the same file and
  the field labels of 2026-11-07 (#8913); the `ui/de.json` „Musikordner der Spielressourcen“
  is not copied, and Game Assets stays English in prose. The label takes the carrier noun
  „das Feld“. A chat „spielt aus Game Assets“ (R1); *use the default* is „den Standardordner
  nutzen“, as in the file's precedence sentence.
- **On this device** keeps its existing gloss (auf diesem Gerät). *A voice server on your
  computer or private network* is „ein Sprachserver auf deinem Rechner oder in deinem privaten
  Netzwerk“: **Sprachserver** and **Rechner** as elsewhere in `media/tts-setup.md`. The feature
  is the subject: „Nutzt Text to Speech schon PocketTTS …“.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 sync (`CONFIGURATION.md`) and the #8951 developer-docs sync
(`development/optional-agent-packages.md`), against Engine `dd85f7b40d`:

- The *hosts file* is **die Hosts-Datei** and a *DNS server* **der DNS-Server** (plural
  **die DNS-Server**); *in the hosts file or DNS* is „in der Hosts-Datei oder im DNS“. Both
  are coined: the pack had neither term before. *Asks the DNS servers directly* is „fragt die
  DNS-Server direkt ab“. The *notices server* is „der Server der Hinweise“, not a compound
  „Hinweisserver“. *The hosts file and DNS servers* stay prose; only `$PREFIX/etc/resolv.conf`,
  `8.8.8.8` and `8.8.4.4` are code spans, byte-for-byte as in English.
- *Names that only your local network knows* is „Namen, die nur dein lokales Netzwerk kennt“
  („lokales Netzwerk“ as in `installation/macos-linux.md`); *short names without a domain
  other than `localhost`* is „kurze Namen ohne Domain außer `localhost`“, kept closer to the
  English than the `TRUSTED_HOSTS` row's „einteilige LAN-Namen“. *On Termux* is „In Termux“,
  the pack's existing form; *the DNS servers are the ones in* a file is „stehen die DNS-Server
  in“ (not „die aus“, which reads as a relative clause); *Google's* is „von Google“
  after the addresses. *When an outbound proxy is on* is „wenn ein [ausgehender Proxy]
  eingeschaltet ist“, link text in the nominative so it needs no declension.
- In the `MARINARA_NOTICES_URL` row, *its host* is „Der Hostname der URL“: a bare „Host“
  would read as the multiplayer host, and „Hostname“ follows the `TRUSTED_HOSTS` row. The
  trailing link repeats the row above's `Siehe [Marinara-Hinweise](#marinara-notices).`
- The developer heading „### Capability API 1.817: einem Paket mitteilen, dass ein Chat
  verzweigt wurde“ ends in the infinitive like 1.814 and 1.815 and carries
  `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>` like every
  sibling Capability API heading in the file. A *branched* chat is „verzweigt“, the *branch*
  „die Verzweigung“ and the *branch route* „die Verzweigungsroute“ (coined), per the branch
  row above; the older „Branch“ wording of the file's 1.7 section („Chat-Branches“) is not
  copied.
- *Awaits it once* is „ruft sie einmal auf und wartet auf sie“; *logged and ignored* is
  „protokolliert und verworfen“ and *either way* „so oder so“, both from the file's scene
  `release` bullet. *Soft seam* stays „weiche Schnittstelle“; *must still cope when it is
  missing* is „muss also auch ohne den Aufruf auskommen“, naming the call so „sie“ is not
  ambiguous. The section keeps the English hard line breaks, like 1.391 below it.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (Oberflächen-Editor), **Whole app** as (ganze App) and **Choose what to change…** as (Was soll geändert werden); the heading is „App-Hintergrund und Accent Color“ and the prose „Hintergrund der Grundfläche der App“, following the old **Background Color** row's „Die Grundfläche der App“. The steps use the pack's „klick auf“ and „Dropdown-Menü“.

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (Alternativen für Kartenfelder) at its first bold use in
  `creating-and-editing-characters.md`, in the file's usual bold-plus-parentheses form, and again
  in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives**
  (Chat-Einstellungen → Alternativen für Kartenfelder) pair. The first rule never names the label;
  it writes **Chat Settings** bare. **Original** stays unglossed in the paragraph, because
  „beim Original“ (`:167`) and „Originalfeld“ already carry the word in German, so a parenthetical
  would only repeat it.
- The title in step 2, **Backstory alternative 1**, is the app's own string:
  `ui/de.json` `ui.cardFields.alternativeTitle` is **{{field}} – Alternative {{index}}** with
  `chat.settings.inlineEditor.fields.backstory` = Hintergrundgeschichte, hence
  (Hintergrundgeschichte – Alternative 1), keeping the template's en dash.
- *Optional* opens step 2 as „Optional:“, the form the pack already uses for optional steps
  (`agents/custom-agents.md:184`). *Its title* is „ihren Titel“ for die Alternative. *Type a name
  such as* is „gib einen Namen wie … ein“; *names are up to 60 characters* is „Namen dürfen bis zu
  60 Zeichen lang sein“; *leave the name empty to keep the numbered title* is „Lässt du den Namen
  leer, bleibt der nummerierte Titel“, the pack's „bleibt“ for a state that persists.
- *Pick* in the new paragraph is „Wähl“, as in the section's other steps. *Right away* is „sofort“;
  *applies from the next reply* is „gilt ab der nächsten Antwort“, after `home/professor-mari.md:262`.
  *The section is hidden* is „ist der Abschnitt ausgeblendet“, reordered so the condition comes first.
- The first rule keeps „Ein Chat kann pro Feld nur eine Alternative verwenden“ and adds the
  parallel „oder wählst du in Chat Settings eine andere“ before „wandert er dorthin“.
- In the personas bullet, *name each alternative* is „jede Alternative benennen“ and *switch
  between them* is „zwischen ihnen wechseln“; the path is written **Chat Settings → Card Field
  Alternatives** (Chat-Einstellungen → Alternativen für Kartenfelder), glossing both labels of the
  bold span in one pair, as the pack does for `**Settings → General**` paths.

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md`
and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine
`dcbaa4b9b8` (merge of #8998):

- The guide's vocabulary is the one `game/rulesets.md` already ships: *ruleset* **der Regelsatz**, *sheet*
  **der Bogen**, *check* **die Probe**, *skill* **die Fertigkeit**, *difficulty* **die Schwierigkeit**, *turn*
  **der Zug**, *swipe* **der Swipe** (glossed *(alternative Antwort)*), *branch* **die Verzweigung**. The new
  page coins nothing here; it reuses those forms so a reader arrives from the Game Mode guide without a
  second name for the same thing.
- *Dice card* is **die Würfelkarte**, as in `game/dice-and-skill-checks.md`; *tracker panel* is
  **das Tracker Panel** (English label, as `roleplay/hud-and-trackers.md` has it); *pool* is
  **die Ressource** where the English "pool" means a sheet resource, not **der Pool**, which this pack
  reserves for pools of dice; the sheet row itself keeps **die Ressource** (`game/rulesets.md`).
- The new page's own labels are UI strings and keep the pack's gloss form of English bold plus one German
  parenthetical: **Ruleset** *(Regelsatz)*, **blank sheet** *(leerer Bogen)*, **Build sheet** *(Bogen
  erstellen)*, **Open sheet** *(Bogen öffnen)*, **Remove sheet** *(Bogen entfernen)*, **Add missing sheets**
  *(fehlende Bögen hinzufügen)*, **No sheet:** *(Kein Bogen)*, **Give Mira a sheet** *(Mira einen Bogen
  geben)*, **Edit ruleset sheet** *(Regelsatzbogen bearbeiten)*, **Save sheet** *(Bogen speichern)*, **Rest**
  *(Rast)*. **Add missing sheets** is written bare on repeat, like every other glossed label.
- **None** in the ruleset picker is *(keinen)*, masculine for *Regelsatz*; the UI string
  `chat.settings.ruleset.none` says **Keiner** for a bare list entry. Neither form is copied into the
  other's place.
- *Impersonate* stays English (the section name in `chats/chat-settings.md`); *Connection* is
  **die Connection** with *(Verbindung)*, as there. A *multiplayer room* is **ein Raum im Mehrspielermodus**,
  after `chats/settings-profiles.md`'s **Mehrspielermodus**.
- In the UI strings, cross-references to other labels use the pack's own translated string in „…“ and point
  with **→**, so `chat.settings.ruleset.removeMessage` says „Fehlende Bögen hinzufügen“ and
  `Chat-Einstellungen → Regelsatz`; both match what the same file renders elsewhere. Key names stay English.
- `game/rulesets.md` gains the line linking to the Roleplay guide after the Official/Community bullets, and
  with it a new `<a id="get-a-ruleset"></a>` above **Einen Regelsatz bekommen**: the new page links
  `../game/rulesets.md#get-a-ruleset`, and a translated heading produces no English slug. The anchor is the
  only structural change in that file.

## Roleplay message box opacity (2026-11-11, #9063)

Der #9063-Abgleich von `characters/colors-and-stats.md`, **Die drei Farben**, gegen Engine `ced9558565` (Merge von #9091): Der alte Satz, der Schieberegler *ersetze* die gespeicherte Transparenz, ist ersetzt. Das Verb ist **skalieren**: „Der Schieberegler skaliert die Transparenz, die in der Farbe der Nachrichtenbox deines Charakters und deiner Persona gespeichert ist“. *Alpha* bleibt **das Alpha** (`rgba(255, 255, 255, 0.25)`, `#FFFFFF40` unverändert im Code). *Fill* ist **die Füllung**, *chat widget* ist **das Chat-Widget** (Bindestrich, wie **Chat-Widget-Stil** in `appearance/custom-css-themes.md`). Der neue Absatz verwendet die vorhandene Glosse **Apply preset colors** (Preset-Farben anwenden) und führt das Label danach ohne Glosse weiter, wie das File es hält.

### 2026-11-19: Connections and Public Face

- **Voice settings** (Stimmeinstellungen), in `de/conversation/calls.md`.
- **Who speaks** (Wer spricht), in `de/conversation/calls.md`.
- **Public Face** (Öffentliches Profil), in `de/characters/creating-and-editing-characters.md`.
- **Others' Public Faces** (Öffentliche Profile der anderen), in `de/chats/group-chats.md`.
- **Send Public Faces** (Öffentliche Profile senden), in `de/chats/guided-and-impersonate.md`.

**Push notifications (2026-11-24, #9756):** *push notification* is **die Push-Benachrichtigung**; an ntfy *topic* is **das Topic** in prose, with **Topic** glossed (Thema) and **New topic** (Neues Thema); **Push notifications (ntfy)** stays bare because its own parentheses would collide with a gloss (`de/settings/settings-overview.md`).

**Jobs summary and Jobs page (2026-11-24, #9760):** the old *Jobs box* („Bereich/Kasten **Jobs**“) is retired: the summary at the top of the panel is **die Übersicht Jobs**, the full list **die Seite Jobs** (**Jobs** keeps *(Aufgaben)*); new glosses **All jobs** *(alle Aufgaben)*, **Own model** *(eigenes Modell)*, **Follow Agents** *(Agenten folgen)*, **Saved** *(gespeichert)*, **Browse all N models** *(alle N Modelle durchsuchen)*, **All** *(alle)*; **Low balance**, **No credit left** and **Sort: …** stay bare.

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** the empty **Steps** and **Prompt guidance** fields show the placeholder *Automatic (23)*, which `ui/de.json` renders *Automatisch (23)*; the new paragraph keeps the English label (§3.1) and writes **Automatic** *(automatisch)*, although the transparent-background options in the same file render **Automatisch**; the defaults-table cell is plain **Automatisch**, like the word defaults in `CONFIGURATION.md`. *Guidance* in prose is **die Guidance** (eine Guidance von 7); decimals take a comma (**5,5**) while model names keep **V4.5**. **Style fidelity (V4.5 only)** stays bare, since its own parentheses would collide with a gloss and the sentence already names **die Stiltreue** (`ui/de.json`). NovelAI's currency **Anlas** stays Latin and undeclined (5 Anlas pro Bild).

## v2.5.3 catch-up (2026-11-28)

Precedents from the catch-up against Engine `staging` `f9fdcdb48d`:

- A *network share* is **die Netzwerkfreigabe**, short **die Freigabe** once the share is named; the heading „### Kein Zugriff auf einen Netzwerk- oder externen Ordner“ carries `<a id="cannot-access-a-network-or-external-folder"></a>` (`TROUBLESHOOTING.md`), and „## Speicherung“ in `CONFIGURATION.md` now carries `<a id="storage"></a>` because that section links `CONFIGURATION.md#storage`. *The server's own computer* stays „der Server-Rechner selbst“. **Browse** is glossed *(Durchsuchen)* and **SillyTavern folder path** *(Pfad zum SillyTavern-Ordner)*; **Not found** and **Marinara can only read folders inside your home folder** stay unglossed (§3.3).
- Ruleset sheets (`appearance/custom-css-themes.md`, `extending/ruleset-sheets.md`, `roleplay/rulesets.md`): *stat* is **das Attribut** (its *score* **der Attributswert**), *pool* **die Ressource**, *track* **die Leiste**, *wound track* **die Wundleiste**, *trained skill* **die ausgebildete Fertigkeit**, *save* **der Rettungswurf**, *proficiency tier* **die Ausbildungsstufe** (as in `game/rulesets.md`), *practice* **die Übung**. A *check value* is **der Probenwert** (coined); *roll-under* is „beim Unterwürfeln“. Rank-display options whose own parentheses would collide with a gloss (**Check value (+2)**, **Dots (●●○)**, **Roman numerals (II)**, **Rank number (2)**) stay bare and are explained in prose („… für den Probenwert“); **Rank name** takes *(Rangname)*, the `ui/de.json` value of `rulesetBuilder.rankName`.
- Agent guides (`agents/agents-overview.md`): **Read how this agent works** *(lesen, wie dieser Agent funktioniert)*, **View source** *(Quelle anzeigen)*, **Show older versions** / **Show fewer versions** *(ältere/weniger Versionen anzeigen)*. **What's new** *(Was ist neu)* moved its gloss to the new first use in „### Die Anleitungen eines Agenten lesen“ (rule of 2026-10-11). *Topic guides* are „Anleitungen zu einzelnen Themen“. In the developer docs a *catalog lane* is **die Katalogspur** and the generated *sidecars* are „Begleitdateien (Sidecars)“.
- New packages (`agents/built-in-agents.md`): *love interests* stay **Love Interests**, Otome Hearth's currency **Starlight** stays Latin and undeclined, *character bibles* are **Charakterbibeln**, *stamina timers* **Ausdauer-Timer**; **Lines & Veils** and **Remind Me** stay bare like Slurp's **Autopurge**. A Saucelings *caretaker* is **der Betreuer** (generic form, §1). A *word race* is **das Wettraten** („ein tägliches Five Letters-Wettraten“); *from a character prompt* is „über die Aufforderung eines Charakters“.
- Floating Professor Mari (`home/professor-mari.md`): **Float Prof. Mari** *(Prof. Mari als schwebendes Fenster öffnen, the `omnibar.float.float` value since 2026-12-01; was „Prof. Mari schweben lassen“)*, **Dock Prof. Mari back** *(Prof. Mari wieder andocken)*, **Back to Search** *(zurück zur Suche)*; *dock* is **andocken**, *picture-in-picture* **Bild-in-Bild**, the *editor companion* „Begleiterin des Editors“. A parenthesis that already holds a shortcut became spaced en dashes so the gloss does not nest (as on 2026-11-01). *Workspace mode* is „im Modus Workspace“, like „im Modus Manual“.
- Image edits (`media/image-providers.md`): *native NovelAI* is „NovelAI (eigener Dienst)“ in the table and „beim eigenen Dienst von NovelAI“ in prose, as elsewhere in the file; *painted mask* **die gemalte Maske**, *mask tools* **Maskenwerkzeuge**, *source canvas* **die Ausgangsleinwand**. Glosses take the `ui/de.json` values: **Regenerate image** *(Bild neu generieren)*, **Edit avatar** *(Avatar bearbeiten)*, **Edit image** *(Bild bearbeiten)*, **Strength** *(Stärke)*, **Apply edit** *(Bearbeitung übernehmen)*, **Inpaint image** *(Bild mit Inpainting bearbeiten)*, **Noise** *(Rauschen)*, **Reuse original seed** *(ursprünglichen Seed wiederverwenden)*, **Use as avatar** *(als Avatar verwenden)*.
- Tracker portraits (`roleplay/hud-and-trackers.md`): **Revert to card portrait** *(zum Kartenporträt zurückkehren)*, **Rewrite portrait prompts with AI** *(Porträt-Prompts mit KI umschreiben)*; **Use expression sprites for tracker portraits** stays bare, as in that file's settings table. In `media/scene-backgrounds.md` the existing translated delete labels (**Galeriebild löschen** …) are an unswept §3.1 residual (R4).

These are translation choices, not a new native-reader review.

## Security follow-ups (2026-11-28, #9918, #9920, #9924)

Precedents from the sync of `REMOTE_ACCESS.md`, `CONFIGURATION.md`, `TROUBLESHOOTING.md`, `data/backup-and-restore.md`, `extending/custom-tools.md` and `home/professor-mari.md` against Engine `4aee33b507` (manifest source commit stays `f9fdcdb48d`):

- The new heading is „### Einen Weiterleitungs-Header hinzufügen“ under `<a id="add-a-forwarding-header"></a>`; `CONFIGURATION.md` and `TROUBLESHOOTING.md` link it with that text. *Forwarding header* stays **der Weiterleitungs-Header**, as the file already had it. „### Das Admin-Secret in der .env setzen“ gains `<a id="set-the-admin-secret-in-env"></a>`, because the new section links it. „## Option 2: IP-Allowlist“ needs no anchor: the viewer's slug of that heading is already `option-2-ip-allowlist`.
- *This computer's own name* is „der eigene Name dieses Computers“; *single-label names* stay „einteilige Namen“; *the address bar* is **die Adressleiste**. The plural *admin secrets* is „Admin-Secrets“. **These can open Marinara without a password:** stays bare (§3.3). The new Troubleshooting causes are German: „Anmeldung bei einem lokalen Namen verlangt.“ and „Zu viele falsche Admin-Secrets.“; the older **Too many wrong passwords.** stays English as shipped (R4).
- Install-only settings: the labels take their existing glosses from `settings/settings-overview.md`, `home/professor-mari.md` and the import guides; **Permissions mode** is glossed *(Berechtigungsmodus)*, the word `home/professor-mari.md` already uses in prose.
- *Dependency patches* are **Abhängigkeits-Patches**; *symbolic links* **symbolische Links**; *background jobs a command leaves running* is „Prozesse, die ein Befehl im Hintergrund weiterlaufen lässt“ (no closed `Hintergrund-` compound, §4). A *secret token* in a webhook address is „ein geheimes Token“ (das Token, §4).

These are translation choices, not a new native-reader review.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

Precedents from the sync of `prompts/macros.md` and `chats/group-chats.md` against Engine `ef8c52e6bd` (manifest source commit stays `f9fdcdb48d`):

- The new heading is „### Auf eine andere Karte per ID verweisen“ under `<a id="reference-another-card-by-its-id"></a>`; the macro table and `chats/group-chats.md` link it with that text. *To reference* a card is **verweisen auf**, as in the file's persona sentence, and *a reference* is **der Verweis**.
- A *field word* (`.appearance` and the others) is **das Feldwort**; the *card ID macro* is **das Karten-ID-Makro** (§6). A *turn* in an Individual group is **der Zug**, as in the **Others' Public Faces** bullet; *knowledge range* is **der Wissensbereich** (`agents/memory.md`). *RPG attributes* are „RPG-Attribute“ (`characters/personas.md`) and *tracker defaults* „die Standardwerte der Tracker“.
- About Me, Convo Behavior, Creator, Version and Tags stay English, like the file's other card field names.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the sync of `agents/hierarchical-maps.md`, `chats/chat-settings.md` and `development/frontend.md` against Engine `4fde7f0e34`, and of `media/tts-setup.md` against `3b0b4a2342`:

- `agents/hierarchical-maps.md` gains `<a id="which-location-text-the-model-reads"></a>` above „### Welchen Ortstext das Modell liest“ and `<a id="choose-a-destination-and-how-to-travel"></a>` above „### Ein Ziel und die Art der Reise wählen“, because the awareness-summary bullet and step 4 of the Story location steps link them. The renamed Troubleshooting entries („### Eine vorgemerkte Reise meldet Needs review“, „### Eine Reise Schritt für Schritt kommt nicht voran“, „### Ein Ort zeigt No available route from here“) and the new Chat Settings headings are not linked and carry none. `development/frontend.md` needs no `panel-system-componentspanels` anchor: the viewer's slug of „### Panel-System (`components/panels/`)“ already matches.
- The World Maps labels are package strings with no `ui/de.json` key and stay bare, like the old **Set destination** and **Plan route**: **Step by step**, **Travel now**, **Shortest route**, **Show in bar** with **As much as fits**, **Current place only**, **Current and two above** and **Full path**, and **Leave**, **Enter**, **Nearby**. **No available route from here** and **Needs review** are status strings (§3.3). **Next stop** and **Replace move** follow the German that describes them: „die nächste Station (**Next stop**)“, „ob die vorgemerkte Bewegung ersetzt werden soll (**Replace move**)“. **Talk to Party** *(mit der Party sprechen)* and **Talk to GM** *(mit dem GM sprechen)* reuse `game/getting-started.md`.
- Coined travel terms: a *stop* is **die Station**, *queued travel* **die vorgemerkte Reise** (*to queue* **vormerken**), *step-by-step travel* „eine Reise Schritt für Schritt“. The location control is now **die Leiste Story location** („in der Leiste **Story location**“), replacing „das Bedienelement“; the map stays **die Story map**, and the phone's map pin is **die Stecknadel**.
- The new field table glosses the file's prose words: **Public description** *(öffentliche Beschreibung)*, **Private model memory** *(privates Modellgedächtnis)*, **Awareness summary** *(Orientierungs-Zusammenfassung)*.
- Chat Settings: **Search settings…** *(Einstellungen durchsuchen)* is the `settings.common.search` value; **Pin Translation to Quick Access** *(Übersetzung an den Schnellzugriff anheften)*, **Edit** *(Bearbeiten)*, **Done** *(Fertig)*. Quick Access stays English and bare, also in „## Abschnitte in Quick Access ablegen“ (the other heading is „## Eine Einstellung finden“); the section pin is **die Stecknadel**. `<kbd>Umschalt</kbd>` at `chats/chat-settings.md:109` is now `<kbd>Shift</kbd>`, as in English and the pack's other Shift keys.
- Top bar (`development/frontend.md`): the *Home browser tab strip* is „die Tab-Leiste des Home-Browsers“, the *pasta logo* „das Pasta-Logo“, an *upright phone* „ein Smartphone im Hochformat“; the Home button stays „Startseite“, as the bullet already had it.
- Narrator source (`media/tts-setup.md`): **Narrator source** *(Erzählerquelle)* and **Same as character voices** *(wie die Charakterstimmen)* are coined; **This device** *(Dieses Gerät)* and **Local PocketTTS** *(Lokales PocketTTS)* are `ui/de.json` values; **Built-in model (TTS)** takes the pack's **Built-in model** gloss *(eingebautes Modell)*. The *main voice model* is „das Haupt-Sprachmodell“ (the file's **Sprachmodell** for a voice model), a *source* „die Quelle“, the *character voices' model* „das Modell der Charakterstimmen“; Auto-play stays English. **Roleplay speaker extractor** *(Sprechererkennung in Roleplay)* moved its gloss to the new first mention in the narrator section (`:106`); the emotion-indicators sentence and the **Speak** bullet run it bare, the bullet as „die Sprechererkennung“.
- Residuals left as found: `ui/de.json` says „Integriertes Modell“ for **Built-in model**; `agents/hierarchical-maps.md:234` still bolds the German **Privates Modellgedächtnis** (§3.1) beside the table's **Private model memory**. `chat.settings.find.placeholder`, `chat.settings.quickAccess.*` and `tts.narratorSource.*` have no `ui/de.json` value yet, so recheck those glosses when the UI pack ships them.

These are translation choices, not a new native-reader review.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **das Gewicht** (pl. *Gewichte*); the input is **das Gewichtsfeld**. A *share* is **der Anteil**, the shown figure **der Prozentwert**; *of every 7* is **von je 7**.
- **Weighted Shuffle** is glossed (gewichtete Zufallsauswahl), after **Shuffle** (Zufallsauswahl); the switch heading is `### Gewichtete Zufallsauswahl` and the guide heading `### Manche Modelle öfter wählen lassen`.
- **Skipped** is a status string (§3.3): bold English, no gloss.
- An API key in connection docs is **der Key**, never bare *Schlüssel*. *Waiting for review* is „auf eine Prüfung warten“; *untick* is „das Häkchen entfernen“.
- `ui/de.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/de.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (eigener Sprachserver) and **Own music server** (eigener Musikserver) are coined after the pack's **Own decision server** (eigener Decision-Server). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/de.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (Chats schweben lassen) follows **Float Settings**; **Drag and drop it** (ziehen und ablegen) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **Suchvektoren**; a *range export* is a **Bereichsexport**, after **Export a range** (Bereich exportieren).

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/de.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (Charakterfelder) and **Default custom fields** (benutzerdefinierte Standardfelder) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851 (2026-12-06, #10311)

- `development/optional-agent-packages.md` gains four English anchors above the new sections: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>` (linked from the `api.registerPromptContext` paragraph) and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>`.
- *lorebook provider* is **der Lorebook-Anbieter** (§4 `Anbieter`, matching the file's scene-provider wording); *lorebook claim* is **der Lorebook-Anspruch** (*to claim* **beanspruchen**); *editor deep-link* is **der Editor-Deeplink**; the quoted UI string „Handled by <package name>“ stays English in German quotation marks (§3.5).

These are translation choices, not a new native-reader review.

## Folders inside folders (2026-12-07, #10403, #10404)

- `ui/de.json` has no `ui.folders.newSubfolder`, `ui.folders.moveFolder`, `ui.folders.topLevel` or `ui.folders.deleteTitle` value yet. **New subfolder** (Neuer Unterordner) is coined after **New Folder** (Neuer Ordner) and the pack's **Unterordner**; **Move folder** (Ordner verschieben) after **Move to folder** (In Ordner verschieben). **Top level** (oberste Ebene) reuses the gloss of **No folder (top level)**; **Delete folder** (Ordner löschen) reuses `lorebooks/entries.md`, and the dialog in `chats/managing-chats.md`, now **Delete folder**, takes that gloss. Recheck them when the UI pack ships those keys.
- *Subfolder* is **der Unterordner**, *nest* **verschachteln** (`lorebooks/entries.md`), *level* **die Ebene**, *the folder above it* **der Ordner darüber**; *regex, tool and profile folders* are „Regex-, Tool- und Profilordner“, and *pickers* **Auswahllisten**.
- The heading „### Ordner in Ordnern“ (`characters/library-organization.md`) carries `<a id="folders-inside-folders"></a>`; six other guides link it with that text.

These are translation choices, not a new native-reader review.

## Wardrobe, card libraries and floating panels (2026-12-08, #10070, #10079, #10086)

- The **Wardrobe** is glossed *(Garderobe)*. A wardrobe item is **der Garderobeneintrag**, short **der Eintrag** once the wardrobe is named. An *outfit* stays **das Outfit**; the *default outfit* is **das Standard-Outfit**. A *transformation* is **die Verwandlung**; the chat's **Form** menu is glossed *(Gestalt)*. The API's capitalized `Form` concept stays recognizable as **Form**, plural **Forms**. A *keyword tag* is **das Schlüsselwort-Tag**, plural **Schlüsselwort-Tags**. A wardrobe item's short Description is **die Kurzbeschreibung**, kept distinct from its longer prose.
- New wardrobe glosses: **Add outfit** *(Outfit hinzufügen)*, **Add transformation** *(Verwandlung hinzufügen)*, **Prose** *(Prosa)*, **Transformation** *(Verwandlung)*, **Image tags** *(Bild-Tags)*, **Add image** *(Bild hinzufügen)*, **Change outfits and forms from the story** *(Outfits und Gestalten aus der Geschichte ändern)*, **Wardrobe instruction** *(Garderobenanweisung)*, **Current Wardrobe** *(aktuelle Garderobe)*, **Reference for image generation** *(Referenz für die Bildgenerierung)*, **Only the outfit** *(nur das Outfit)*, **Avatar while worn** *(Avatar beim Tragen)*, **Adjust crop** *(Bildausschnitt anpassen)* and **Edit in card** *(auf der Karte bearbeiten)*. **Show White Raven in Sprites** is glossed *(White Raven in Sprites anzeigen)*. **Outfit 1** and **Default (name)** remain bare; the latter's own parentheses would collide with a gloss.
- NovelAI glosses: **Reference pictures per image** *(Referenzbilder pro Bild)*, **Prefer same outfit** *(gleiches Outfit bevorzugen)*, **Character references without their art style** *(Charakterreferenzen ohne ihren Kunststil)*. NovelAI's reference kinds Character, Character & Style and Outfit stay recognizable English names in prose; the setting explanations describe their effects.
- Card-library menu actions: **Move to Characters** *(zu den Charakteren verschieben)* and **Move to Personas** *(zu den Personas verschieben)*. The new linked heading is „## Eine Karte zwischen Characters und Personas verschieben“, with `<a id="move-a-card-between-characters-and-personas"></a>`. The new wardrobe heading is „## Einen Charakter mit der Wardrobe einkleiden“, with `<a id="dress-a-character-with-the-wardrobe"></a>`.
- Floating-panel additions reuse **Browse agents** *(Agenten durchsuchen)* from `home/welcome.md` and **Float Chats** *(Chats schweben lassen)* from `home/tutorial.md`. In `connections/organizing-connections.md`, **Jobs** keeps *(Aufgaben)*, moved to its new first mention. Editor warning labels **Keep editing**, **Discard** and **Save & close** stay bare, as in `prompts/presets.md`.

Accepted in the independent AI-assisted review for this catchup. Current guide precedents take priority over older UI-coverage notes where shipped labels now exist.

## Scene Summary Prompt, Content Security Policy and clean speech text (2026-12-15, #10837, #10839, #10859, #10860)

- `ui/de.json` has no `chat.sceneSummary.*` value yet. **Scene Summary Prompt** (Prompt für die Szenenzusammenfassung), **Save as template** (als Vorlage speichern) and **Maximum words** (maximale Wortzahl) are coined; `agents/hierarchical-maps.md` still runs the Maps label **Save as template** bare. **Restore defaults** (Standardwerte wiederherstellen) takes the `presets.builtIn.restoreDefaults` value. Recheck them when the UI pack ships those keys.
- The summary **End Scene** writes is **die Szenenzusammenfassung** (`roleplay/scenes.md`), the same word as Advanced Memory Recall's scene summaries in `agents/memory.md`, because English uses *scene summary* for both.
- `development/optional-agent-packages.md`: *Content Security Policy* stays English and feminine, **die Content Security Policy**, where English spells it out; the short form stays **die CSP** (`development/multiplayer.md`). *The Engine page* is **die Engine-Webseite**. *Speech text* is **der Sprechtext**, *tag content* „Tag-Inhalte“, *scene tags* „Szenen-Tags“; *to clean* and *cleanup* are **bereinigen** and **die Bereinigung**, as for Card CSS.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/de.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet, so **Edit image appearance** (Aussehen für Bilder bearbeiten), **Image appearance** (Aussehen für Bilder), **Voice:** (Stimme), **Automatic** (automatisch) and **Use automatic voice** (automatische Stimme verwenden) are coined; recheck them when the UI pack ships those keys. **Preview** (Vorschau) and **Random NPC voices** (zufällige NPC-Stimmen) keep the `media/tts-setup.md` glosses. **The picked voice belongs to another voice model, so the automatic voice plays.** is a status string: bold English, no gloss (§3 rule 3).
- *Scene illustrations* are **Szenenbilder**, as in `game/getting-started.md`; an NPC's *look* is **das Aussehen**; a *voice model* is **das Voice-Modell** (the `media/tts-setup.md` heading), not Sprachmodell, which would read as a language model in a Game Mode guide.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **Runde**.
- Two chats *tied together* for a while are **aneinander gebunden**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Menus in the theme guide (#11166)

- `appearance/custom-css-themes.md`: *see-through* is **durchscheinend** and *solid* (not see-through) **deckend**; a phone *sheet* is **das Panel**, kept apart from the floating panels by **ein solches Panel** / **diese Panels**. *Set on `:root`* is **in `:root` setzen**, because **auf** reads as "set to". The three **Use widget … in chat** switches (were **Apply preset …**) are glossed *(Widget-Schrift / Widget-Form / Widget-Farben im Chat nutzen)*.

## The linked chat choice (#11192)

Terms in `chats/connected-chats.md`:

- Glosses: **The Conversation is** (die Conversation ist), **Out of character** (außerhalb der Rolle), **Part of the story** (Teil der Story), **Roleplay counts as time together** (Roleplay zählt als gemeinsame Zeit), **Game counts as time together** (Game zählt als gemeinsame Zeit).
- *Out of character* (OOC) is **außerhalb der Rolle** everywhere in this file, also in the gloss of the label.

These are translation choices, not a new native-reader review.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **Desktop-App**; the *npm registry* is **npm-Registry**.
- Glosses: **Provider tests** (Verbindungstests), which follows the shipped UI pack string, and **Try again** (Erneut versuchen).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (erzählt) at first use. The section in `game/combat.md` is **Narrated-Kämpfe**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (Kampferzählung).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Terms in `installation/desktop-app.md`, `installation/android-app.md` and the guides that link them:

- **Desktop-App** and **Android-App** are the packaged apps. The earlier Android APK is **die Termux-APK**, so „die Android-App“ now means only the new app. *The earlier install* is **die frühere Installation**; *to move an install into an app* is **umziehen**; *to bring data over* is **übernehmen**.
- The *tray icon* is **das Tray-Symbol**, explained once as a Symbol im Infobereich; on macOS it sits in **der Menüleiste**. *Data folder* stays **der Datenordner**. The macOS Applications folder is „Programme“, the Android Downloads folder „Downloads“.
- Desktop glosses follow the shipped `desktop.*` values in `ui/de.json`: **Do you already use Marinara Engine on this computer?** (Verwendest du Marinara Engine schon auf diesem Computer?), **Start fresh** (neu anfangen), **Bring my data** (meine Daten übernehmen), **Copy** (Kopieren), **Keep running when the window is closed** (weiterlaufen, wenn das Fenster geschlossen wird), **Open Marinara Engine** (Marinara Engine öffnen), **Quit Marinara Engine** (Marinara Engine beenden), **Open in browser** (im Browser öffnen), **Update to Marinara Engine** (auf Marinara Engine aktualisieren), **Check for updates now** (jetzt nach Updates suchen), **Check for updates automatically** (automatisch nach Updates suchen), **Hardware acceleration** (Hardwarebeschleunigung), **Move data folder…** (Datenordner verschieben…), **Install and restart** (installieren und neu starten), **Later** (später), **Open the download page** (Downloadseite öffnen), **Make the folder** (Ordner anlegen), **Move** (Verschieben), **Do you want to remove the old folder?** (Möchtest du den alten Ordner entfernen?), **Choose where it is now** (zeigen, wo er jetzt ist), **Use the default folder** (Standardordner verwenden).
- The Android app's own screens ship in English only, so these glosses are coined: **Start Marinara Engine** (Marinara Engine starten), **Click here to connect to it** (hier klicken, um dich damit zu verbinden), **Connect to your Engine** (mit deiner Engine verbinden), **Scan** (Scannen), **Connect** (Verbinden), **Engine in This App** (Engine in dieser App), **Connect to another device** (mit einem anderen Gerät verbinden), **Switch Engine** (Engine wechseln), **Change server** (Server wechseln), **Open the app's settings** (Einstellungen der App öffnen).
- Android's own labels: **Nearby devices** (Geräte in der Nähe), **Clear storage** (Speicherinhalt löschen), **Stop** (Stoppen), **Restricted** (Eingeschränkt). Windows: **Installed apps** (Installierte Apps).
- Messages stay bare bold English, with the meaning in the sentence: **Your data is in the app**, **This is taking longer than usual.**, **Profile import complete with warnings**, **Finishing your reply**, **No phone version yet** and the messages in the two new tables of `TROUBLESHOOTING.md`. **Import Profile (JSON/ZIP)** stays bare because of its own parentheses.
- New anchors above translated headings: `desktop-app-problems`, `android-app-problems` and `android-problems` in `TROUBLESHOOTING.md`; `move-an-existing-install-into-an-app` in `UPGRADING.md`; `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`; `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`; `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **die Rechtschreibprüfung**.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **der Rechtsklick** or **mit der rechten Maustaste klicken**, and an *underlined word* is **ein unterstrichenes Wort**. Glosses: **Add to dictionary** (zum Wörterbuch hinzufügen), **Cut** (Ausschneiden), **Paste** (Einfügen). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Installation mit der Termux-APK" (`installation/android-termux.md`) and "Die Termux-APK hängt bei Connecting oder Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (Daten), **Backup & Restore** (Backup und Wiederherstellung).
- "There is no replacement" is "Dafür gibt es keinen Ersatz." (`installation/android-app.md`, Professor Mari's work on program files).
- 33 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (Anfragen im Hintergrund), with the switches **Marinara notices** (Marinara-Hinweise) and **Background model list refresh** (Modelllisten im Hintergrund aktualisieren). The glosses follow the pack's headings for the same two features.
- "The phone app" is "Handy-App" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **der Quellcode-Modus** in prose, and the bold **Source mode** takes the gloss (Quellcode-Modus). *The source* is **der Quellcode**, *the built-in version* is **die eingebaute Version**, *to build* and *a build* are **bauen, das Bauen**, and *the npm registry* is **die npm-Registry**.
- **Build again** is glossed (neu bauen).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **mitkommen**, *a change fits* is **passen**, and *the old copy* is **die alte Kopie**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "Wenn das Bauen fehlschlägt", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **der Tracker-Agent**, *the short form* of a reply is **die Kurzform**, *a whole list* is **eine ganze Liste**, and a JSON *key* is **der Schlüssel**.
- **Tracker data** (Tracker-Daten), **All** (Alle) and **Custom fields** (Eigene Felder) under **Context Sources** take their glosses from the UI pack. Elsewhere the pack glosses the **Custom fields** switch of **Persona fields** as (benutzerdefinierte Felder). That is another control, and the UI pack has no value for it yet.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (Gedanken der Agenten) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **die Gedanken**, and one *call* of an agent to its model is **der Aufruf**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **headless (ohne Fenster)**, as a noun **der Headless-Betrieb**. A *headless server* in `REMOTE_ACCESS.md` stays **Headless-Server**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (Sprecher ändern) has no value in the UI pack yet. A *speaker* in a group chat is **der Sprecher**.
- `media/tts-setup.md`: **Voice script & takes** (Sprechtext und Aufnahmen) has no value in the UI pack yet. A *whisper* that is read aloud is **das Geflüster**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (Editor vergrößern), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are status strings and take no gloss.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **der Bereich**, its *effect* **die Wirkung** and its *label* **die Bezeichnung**. **More options** (Weitere Optionen), **Bad end** (Schlechtes Ende) and **Tracking note** (Tracking-Notiz) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **die Maske**, the *phrase* it shows is **die Formulierung**, and the *truth* behind it is **die Wahrheit**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Player Setup = Spieler-Einrichtung
- Server & Updates = Server und Updates
- Backup & Restore = Backup & Wiederherstellung
- Data (settings tab) = Daten
- Images & Video = Bilder und Videos
- Image/Video prompt templates = Vorlagen für Bild-Prompts / Vorlagen für Video-Prompts
- Admin secret = Admin-Geheimwert; Admin Access = Admin-Zugriff
- Background Requests = Hintergrundanfragen
- Source mode = Quellcode-Modus
- Custom Script Tools = Eigene Skript-Tools
- Jobs = Aufgaben; Accounts = Konten; Built-in = Eingebaut
- Speak as = Sprechen als; Text a character = Charakter anschreiben; Guide the reply = Antwort leiten; Unhide = Wieder zeigen; Change speaker = Sprecher ändern
- text (SMS) = Nachricht; Story phone = Story-Handy; All texts = Alle Nachrichten; Open phone = Handy öffnen
- phone (the device) = Smartphone, but Handy in the push notification window, whose existing texts say Handy
- Backfill Trackers = Tracker nachholen
- Masks = Masken; masked phrase = maskierte Stelle (on screen) / Umschreibung (the shown phrase); truth = Wahrheit
- Pending Influences = Ausstehende Einflüsse
- Follows / Leads / Together = Folgt / Gibt vor / Gemeinsam; Shared time = Gemeinsame Zeit; Redraft = Neu entwerfen
- Get reply now = Jetzt antworten lassen
- Scene Summary Prompt = Prompt für die Szenenzusammenfassung
- Voice script & takes = Sprachskript & Aufnahmen; take = Aufnahme
- Private notes = Private Notizen; Summary headers & present range = Kopfzeilen & aktueller Bereich; Read behind = Rückblickend lesen
- Wardrobe item = Garderobeneintrag; Transformation = Verwandlung (Form = Gestalt)
- Image appearance = Bild-Aussehen; GM voice = GM-Stimme
- RPG pools = RPG-Ressourcen; Tracking note = Tracking-Notiz; Sync from card = Mit Karte abgleichen
- Icon pack = Symbolpaket; recovery check = Erholungsprobe; basic save = einfacher Rettungswurf
- Marinara Native = Marinara-Format; batch ZIP = Sammel-ZIP
- Float (a window) = als schwebendes Fenster öffnen
- Reduce motion and effects = Bewegung und Effekte reduzieren; Revision history = Versionsverlauf
- Professor Mari presets = Presets für Professor Mari; Büro-Mari, Klassische Mari, Goldene Chad-Mari, After-Party-Mari, Party-Mari, Safari-Mari, Wilde Waschbär-Mari
- Introduction to AI roleplay = Einführung in KI-Roleplay
- Report a problem = Problem melden
- Multiplayer room = Mehrspielerraum; storage format = Speicherformat
- Shared voice (help texts) = Stimme für alle Charaktere, as the existing field label

Places that a native reader should look at first:

- settings.navigation.searchHint: the English example is 'bigger text', but that search keyword exists only in English, so a literal German phrase would find nothing. I used „Schriftgröße“, which matches a German setting name. This departs from the English on purpose.
- agents.thoughts.call.pass.* (flags, holding, species, worn, wounds): names of internal passes of the Beholder agent, translated without seeing them on screen
- editor.groups.cardLook / cardTalk / cardWho / cardWorld: shortened to „Äußeres“, „Sprechweise“, „Wer das ist“, „Die eigene Welt“ to avoid a gender
- editor.tabs.agentConnection (Model override) = „Eigenes Modell“: free, but short
- combat.ruleset.event.contestAgainst*: '{{against}} SG {{dc}}' depends on what the ruleset puts in {{against}}; read once in a real fight
- ui.cards.gallery.*: {{name}} can be a name or „diesen Charakter“ / „diese Persona“; the sentences are built for the accusative
- ui.chat.summarypopover.readBehind = „Rückblickend lesen“: hard to say briefly in German
- roleplay.phone.title = „Story-Handy“ and Handy/Smartphone used side by side: a native speaker may prefer one word everywhere
- chat.message.actions.names.speak = „Sprechen“ follows the existing label; „Vorlesen“ would be clearer in both places
- ui.presets.sectionstab.recentHistory: „Recent History“ left in English, because the neighbouring markers Chat History and Chat Summary show in English in the app
- ui.modals.whatsnewmodal.release254.*: names seen in the screenshots (Night Shift, The Last Departure, The Lantern Ball, Moonlit compass, Midnight masquerade, House uniform, Two blue trains) are left in English
- multiplayer.guest.build*: class names (Blade, Guard, Herald, Hexer, Marksman, Mender, Scout, Channeler) left in English like the existing game texts
- Existing German mixes terms that I could not unify: Verkörpern/Impersonate, Game Master/Spielleiter, Gruppe/Party, Zweig/Verzweigung, Key/Schlüssel, Unterhaltung/Conversation, Spiel-Assets/Spielressourcen, Themes/Designs, Revision/Version, Presets/Voreinstellungen, Sprachmodell (used for both voice models and language models, e.g. connections.defaults.found.audio_*)
- Outdated German, not changed: desktop.channel.builtInDetail and desktop.channel.noSourceMode (say „Einstellungen > Erweitert > Aktualisierungen“, the section is now „Server und Updates“), ui.panels.extensionsettings.personalExtensionManagementNeeds… (says „Admin-Zugang“, now „Admin-Zugriff“)

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Trigger Cadence = Auslösetakt
- Concurrency limit = Limit gleichzeitiger Anfragen
- Rate limit = Anfragelimit
- Context limit = Kontextlimit
- Local runtime = Lokale Laufzeit
- Thought signature = Gedankensignatur
- Context Injection = Kontexteinfügung
- Frontend Style = Oberflächenstil
- Game State (agent result) = Spielzustand
- Prompt Patch = Prompt-Patch
- Text Rewrite = Textumschreibung
- Lorebook Update = Lorebook-Update
- Pre-Generation / Parallel / Post-Processing = Vor der Generierung / Parallel / Nachbearbeitung
- Writer agents = Writer-Agenten
- Seasonal themes = Saisonale Themes
- Choice block = Auswahlblock
- Library folder = Bibliotheksordner
- Any Spotify = Ganz Spotify
- Liked Songs = Lieblingssongs
- Popular NSFW (sort option) = Beliebtes NSFW
- Low Quality = Geringe Qualität
- Image Appearance Override = Eigenes Bild-Aussehen
- Append to / Prepend to / Replace post-history = An Anweisungen nach dem Verlauf anhängen / Anweisungen nach dem Verlauf voranstellen / Anweisungen nach dem Verlauf ersetzen
- Check-in = Kontaktaufnahme
- Vary (schedule) = Variieren
- Quick reply = Schnellantwort
- Cross-Post = Weiterleiten
- Haptics = Haptik
- Influence = Einfluss
- 8-Ball Pool = 8-Ball-Billard
- Rock-Paper-Scissors = Schere, Stein, Papier
- Last Card stays Last Card
- Impersonate prompt = Prompt zum Verkörpern
- Slash command = Slash-Befehl
- Skill Check = Fertigkeitsprobe
- Direction (GM badge) = Regieanweisung
- Joins (badge) = Neu dabei
- Party card = Gruppenkarte
- Scene wrap-up = Szenenabschluss
- Boss Mechanics = Boss-Mechaniken
- A combatant (fallback name) = Jemand
- Pool (character sheet) = Vorrat
- Reputation: Allied/Devoted/Enemy/Friendly/Hostile/Neutral/Unfriendly = Verbündet/Ergeben/Verfeindet/Freundlich/Feindselig/Neutral/Unfreundlich
- Timeline (journal) = Zeitleiste
- Exploration = Erkundung; Travel & Rest = Reisen & Rasten
- Custom Music = Eigene Musik
- Strict lore = Strikte Lore; Lore + AI = Lore + KI
- Tones: Campy/Comedic/Dark/Gritty/Heroic/Serious/Whimsical = Überdreht/Humorvoll/Düster/Schonungslos/Heldenhaft/Ernst/Skurril
- Difficulty: Casual/Normal/Hard/Brutal = Entspannt/Normal/Schwer/Brutal
- Starting party = Startgruppe; Cast = Besetzung; Storyboard director = Storyboard-Regie
- World tools = Welt-Tools
- Widget types: Counter/Gauge/Inventory Grid/List/Progress Bar/Relationship Meter/Stat Block/Timer = Zähler/Rundanzeige/Inventarraster/Liste/Fortschrittsbalken/Beziehungsanzeige/Werteblock/Timer
- Lock in place = Position fixieren
- Unit classes: Archer/Fighter/Healer/Knight/Mage/Rogue = Bogenschütze/Kämpfer/Heiler/Ritter/Magier/Schurke
- Rng (range) = RW
- AND/NOT All/Any = UND/NICHT Alle/Beliebig; Fired = Ausgelöst
- Latest Stable = Neueste stabile Version; Staging/UAT stays
- Glued Side Panel = Festes Seitenpanel; None (avatars) = Keine; Small Circles = Kleine Kreise; Small Rectangles = Kleine Rechtecke
- Active & Hovered = Aktiv & unterm Zeiger; Every Row = Jede Zeile
- Classic Dialogue Box = Klassisches Dialogfeld; History Above Dialogue Box = Verlauf über dem Dialogfeld
- Bubbles = Sprechblasen; Linear = Linear
- Docked = Angedockt; Floating = Schwebend
- Compact/Standard/Expanded = Kompakt/Standard/Erweitert
- Quotes Straight/Typographic = Gerade/Typografisch
- Automation & Addons = Automatisierung & Add-ons; Media & Assets = Medien & Ressourcen
- Recovered legacy = Wiederhergestellt (alt)
- Chat History = Chatverlauf; Recent History = Jüngster Verlauf; Chat Summary = Chat-Zusammenfassung (preset markers)
- Agent Data = Agentendaten; Character Info = Charakterinfos; Dialogue Examples = Beispieldialoge; Current Scene Summary = Zusammenfassung der aktuellen Szene; Recalled Scenes = Abgerufene Szenen; ID Macro Cards = ID-Makro-Karten
- Lorebook Marker (All/Before/After) = Lorebook-Marker (Alle/Davor/Danach)
- Dropdown/Listbox/Radios/Checkboxes = Dropdown/Listenfeld/Optionsfelder/Kontrollkästchen
- Idle loop = Ruheschleife; Talking loop = Sprechschleife
- Tracker art = Tracker-Bild
- Sprite sheet = Bogen; Slice = Zuschnitt; Nudge X/Y = Versatz X/Y; Column/Row gap = Spaltenabstand/Zeilenabstand
- Tracker card colors: Surface/Display/Accent/Material/Glow/Contrast = Fläche/Anzeige/Akzent/Material/Leuchten/Kontrast
- Tracker card stage = Bühne; Ambient/Haze/Plain/Spotlight = Ambiente/Dunst/Schlicht/Spotlight
- Tracker card presets: Crisp/Soft/Vivid = Klar/Weich/Kräftig
- Stream responses = Antworten streamen

Places that a native reader should look at first:

- ui.panels.advancedsettings.channelStable = „Neueste stabile Version“ is long for a channel name. It is quoted as a name in the desktop.channel.* and settings.desktopChannel.* texts, which reads a little stiffly.
- ui.panels.advancedsettings.youReOnTheLatest and .target: the line is glued together from fragments. I changed it so it reads „Du bist auf dem neuesten Stand: Neueste stabile Version (v3.0.0)“, which drops the word 'target'.
- ui.botBrowser.botbrowserview.*PopularNsfw*, settings.search.mariPermissionsMode.description, ui.game.checkpoints.loadMessage, game.combat.ruleset.preferenceIgnored and .preferencePositions: these were not on the glossary's list, but they quoted options in English that the interface shows in German, so I corrected the names.
- ui.panels.appearancesettings.chatListActiveAndHovered = „Aktiv & unterm Zeiger“: colloquial, there is no short German word for 'hovered'.
- ui.panels.appearancesettings.avatarGluedSidePanel = „Festes Seitenpanel“: 'glued' is only roughly conveyed.
- ui.cards.cardrpgfields.poolNumber and ui.game.gamecharactersheet.poolNumber = „Vorrat“, following the existing sheet editor, while the persona side says „RPG-Ressourcen“. A native speaker may want one word.
- ui.game.gamesetupwizard.tones.*: „Überdreht“ (campy), „Schonungslos“ (gritty) and „Skurril“ (whimsical) are approximations.
- ui.game.tacticalcombatui.class.*: masculine class names, as is usual in German games. ui.game.tacticalcombatui.range = „RW“ is a tabletop abbreviation some players may not know.
- ui.game.gamesurfacecomponent.playerName and ui.game.gamesetupsummary.playerGoals / playerPersona use „Spieler“, following the binding „Spieler-Einrichtung“. It is a generic masculine that can refer to the user.
- ui.chat.conversationcommands.crossPost = „Weiterleiten“: the action redirects a message to another chat, so check that it isn't taken for ordinary forwarding.
- game.narration.badge.joins = „Neu dabei“ and game.narration.badge.direction = „Regieanweisung“: chosen for short badges without seeing them on screen.
- ui.chat.characterscheduleeditormodal.afterBusy = „Nach Beschäftigung“ and the check-in texts with „Kontaktaufnahme“ are correct but somewhat formal.
- generation.parameterError.thoughtSignature: „Gedankensignatur“ is a literal rendering of a provider term.
- connections.builtIn.named and ui.chat.homeprofessormarichat.builtInModelNamed say „Eingebautes Modell“ as the glossary requires; some older texts still say „Integriert“.
- ui.chat.homeprofessormarichat.deleteSkill / professorMariSkillsUnavailable use „Fähigkeit“ like the skills window, while mari.composerCommands.skills.label shows „Skills“.
- ui.chat.chatinput.guidedGenerationFailed says „geführte Generierung“, while the glossary has „Antwort leiten“ for 'Guide the reply'. Both forms exist in the interface.
- ui.modals.agentwriteapprovalmodal.lorebookPlaceholder keeps 'Keys:' and 'Tag:' in English because the server parses the English 'Keys:' line.
- ui.ui.trackercardcolorcontrols.stageFinishMGC = „als Bühne, Oberfläche M/L/K“: the stage name precedes it, so the line reads „Schlicht als Bühne, Oberfläche M/L/K …“.

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **die Stimm-ID** and ElevenLabs' *Default voices* are **die Standardstimmen**, with the English name once in brackets. **Add voice ID** (Stimm-ID hinzufügen) follows the app's own label.
- **My Voices** (Meine Stimmen) and **Copy voice ID** (Stimm-ID kopieren) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Built-in model = Eingebautes Modell (now also in the older texts that said Integriertes Modell, Local Model, Lokales KI-Modell or Sidecar)
- Built-in model (decisions) = Eingebautes Modell (Entscheidungen)
- Marinara's own search = Marinaras eigene Suche
- Game Master model = Game-Master-Modell
- Model override = Eigenes Modell (now also the field label in the agent editor)
- Fast mode = Schnellmodus
- Voice ID = Stimm-ID
- World map source = Quelle der Weltkarte
- World news age = vor {{count}} Tag / Tagen
- Elements fire/holy/ice/lightning/poison/shadow = Feuer/Heilig/Eis/Blitz/Gift/Schatten
- Persona tracker = Persona-Tracker
- False positive (antivirus) = Fehlalarm
- Top issue = Top-Problem
- FAQ categories Basics/Setup/Other = Grundlagen/Einrichtung/Sonstiges
- Custom tool / function (in running text) = Tool, while the tab stays Funktionen
- Wrap format None = Keine
- Embedding model = Embedding-Modell

Places that a native reader should look at first:

- ui.faq.audioCalls.voice, ui.faq.voices.autoPlay, tts.errors.timeout, ui.characters.voice.help: Einstellungen für Stimme (Text to Speech) is long and stiff, but it is the exact label on the screen.
- ui.faq.audioCalls.input and ui.faq.audioCalls.turnOn: Audio input mode, Mic recording + Local Whisper, Audio/Video Calls and Call Audio Pipeline stay English, because the Calls package has no German texts.
- navigation.sidebarHelp.presets and settings.agentImports.review.functionsSkipped_*: the tab Tools is labelled Funktionen, while the text calls the things in it Tools, as the tool editor does.
- ui.game.gamesurfacecomponent.elements.holy: Heilig is inserted into compounds, so a line can read Heilig-Schlag or Heilig-Angriff.
- ui.faq.categories.topIssue: Top-Problem is short enough for the badge, but colloquial.
- ui.chat.summarypopover.intervalMessages_one and readBehindReplies_one: these are single words beside a number field; I did not see on screen how they read next to the text before them.
- ui.faq.* says Presets, while the panel and the help text navigation.sidebarHelp.presets say Voreinstellungen. The interface already mixes both.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools tab in Presets = Tools, single one Tool (was Funktionen, Funktion)
- Agent Organizer = Agent Organizer (was Agenten herunterladen on buttons and in directions)
- Decision model = Entscheidungsmodell (was Decision-Modell in 10 texts)
- Decision provider = Entscheidungsanbieter (was Entscheidungsverbindung)
- Main, the chat job = Main, Main-Modell (was Hauptmodell or Hauptverbindung in 10 texts)
- Voice, the job = Stimme, its window Einstellungen für Stimme (was Stimme (Text to Speech))
- Dictation, the job = Diktat (was Diktat (Speech to Text))
- Shared voice = Gemeinsame Stimme (was Stimme für alle Charaktere)
- Image model = Bildmodell; Image provider = Bildanbieter (both were Bildverbindung)
- Video model = Videomodell; Selfie model = Selfie-Modell (were Videoverbindung, Selfie-Verbindung)
- Captioning model = Modell für Bildbeschreibungen (was Verbindung für Bildbeschreibungen)
- Image reading model = Modell für „Bilder lesen“, after its label (was Modell für Bildbeschreibungen)
- Embedding provider = Embedding-Anbieter (was Embedding-Verbindung)
- Default agent provider = Standard-Agentenanbieter (was Standard-Agentenverbindung)
- Image model override = Eigenes Bildmodell, like Model override = Eigenes Modell
- Already one name everywhere, left as they were: Built-in model = Eingebautes Modell, Model override = Eigenes Modell, Game Master model = Game-Master-Modell, Embedding model = Embedding-Modell

Messages with a number, and the last new texts:

- exported regex = Regex-Skript / Regex-Skripte (as in the rest of the interface; scripts are what gets exported)
- item in a Game Assets folder = Element / Elemente (the old piece said Gegenstand, which is a game item)
- failed background import = Hintergrund konnte nicht importiert werden (Hintergrundimport can be read as an import running in the background)
- game asset / asset in the upload messages = Spielressource / Ressource, like the other messages of that panel (was Game-Asset / Asset-Upload)
- Personal Extensions in the draft message = persönliche Erweiterungen, like the section title
- vision prompt (Professor Mari) = Bilderkennung (Bild-Prompt means the prompt for image generation elsewhere)
- Follow Main = Main folgen; Shuffle = Shuffle; Shuffle pool = Zufallspool (as in the present texts)
- param = Parameter (same in singular and plural)
- This cannot be undone = Das kann nicht rückgängig gemacht werden (the most common wording; two of the old pieces began with Dies)
- seconds after a number = s, with a space in {{seconds}} s

Places that a native reader should look at first:

- ui.panels.ttsconfigcard.allCharactersVoice: now Gemeinsame Stimme, because English says Shared voice and includes personas; the glossary's first round still lists Stimme für alle Charaktere
- connections.decision.nativeModels: the glossary's section for the guides uses Decision-Modell in prose, while most interface texts say Entscheidungsmodell; I made the interface one, the guides may now differ
- connections.defaults.role.decision: the job itself stays Decision in English, next to Entscheidungsmodell; a native speaker may prefer Entscheidung, but several texts quote it
- ui.connections.connectioneditor.provider: Service is now Dienst, because Anbieter is used for provider in the same window
- ui.connections.connectioneditor.deleteConnection: the same window now says Modell löschen, Anbieter testen and Anbieterdaten exportieren, exactly as English does; check that it reads clearly on screen
- ui.chat.chatresourcedropoverlay.currentConnection: written in the accusative (den aktuellen Anbieter), because it only fills the question „… durch … ersetzen?“, so that question starts with a small letter
- ui.chat.chatsettingsdrawer.memoryNagSetupMessage: Create Memories stays English because the button belongs to a downloaded package; not checked there
- ui.chat.characterscheduleeditormodal.chooseConnection: language provider is Sprachmodell-Anbieter, because Sprachanbieter could be read as a voice service
- game.combat.ruleset.event.windowAimed and windowHarmed: „Eine Reaktion ist möglich.“ avoids a gender but no longer says outright who reacts
- ui.game.gamecharactersheet.editSheet: now Karte bearbeiten as in English, while the save button beside it still says sheet in English and Bogen speichern in German
- ui.chat.quickconnectionswitcher.useRandomConnectionFromPool: the pool is Zufallspool here and Shuffle in the newer model picker, in both languages
- navigation.sidebarHelp.presets: Presets are Voreinstellungen here and Presets elsewhere; only the Tools tab was corrected
- ui.chat.homeprofessormarichat.imagesResizedForVision_*: Bilderkennung leaves out the word prompt, and verkleinert (kept from the old text) says smaller where the English only says resized.
- ui.chat.chatsettingsdrawer.extraCallsPerTurn_*: 'zusätzliche Aufrufe/Zug' shares one truncated line with the token estimate and may be cut off on phones; not seen on screen.
- ui.panels.functionssection.parameterCount_*: Parameter is longer than the English param in a very small badge.
- ui.chat.chatsettingsdrawer.schedulesUpToDate_one: stays plural like the English, although it is shown for one character. 'Der Zeitplan ist bereits aktuell.' would also be possible.
- ui.ui.spritegenerationmodal.sliceAgainHelp_other: plural Quellbögen; some speakers say Quellbogen. The rest of the interface uses Bögen.
- ui.panels.gameassetssettings.*: the interface mixes Spielressourcen, Spiel-Assets and Game-Assets. The section title still says Spiel-Assets.
- ui.panels.ttsconfigcard.pauseBetweenDialogues_other: the app inserts 1.5 with a point, while German writes 1,5. This needs a fix in the app, not in the text.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- MRPG archetypes: Blade = Klinge, Guard = Wächter, Scout = Späher, Herald = Herold, Mender = Heiler, Marksman = Schütze, Channeler = Kanalisierer, Hexer = Hexer (same word)
- MRPG stats: Stärke, Magie, Geschick, Tempo, Glück, Verteidigung, Resistenz; short forms Stä, Mag, Ges, Tem, Glü, Vert, Res
- Pure (tree without a sister tree) = {{tree}} pur / pur
- Temperaments use the same words as game.combat.ai.adjective.*: Vorsichtig, Koordiniert, Feige, Grausam, Diszipliniert, Ehrenhaft, Methodisch, Opportunistisch, Geduldig, Beschützend, Rücksichtslos, Unterstützend; Arrogant is the same word
- Overworld (game style) = Oberwelt
- Skills of Professor Mari = Fähigkeiten
- Tools tab of the smiley menu = Werkzeuge
- Prompt Block = Prompt-Block; Lorebook Assistant = Lorebook-Assistent; boolean badge of a preset variable = Ein/Aus
- ui.agents.tooleditor.date = Datum
- direction in slash command usage = Anweisung
- Shuffle = Shuffle, Shuffle pool = Zufallspool
- Memory Decision model = Entscheidungsmodell für Erinnerungen; Default agent provider = Standard-Agentenanbieter; GM model = GM-Modell
- Sound effects account = Konto für Soundeffekte; default account = Standardkonto für Musik & Soundeffekte
- Spell levels stored in items = Grad/Grade (was Stufen)
- cache write = in den Cache geschrieben; Session replay = Wiederholung von Sitzung N; import items = Elemente
- Pure in the combat sheet = pur (Nur Klinge pur); Overworld as a game style = Oberwelt; Mari's skills = Fähigkeiten everywhere; Prompt-Block with a hyphen

Places that a native reader should look at first:

- game.combat.marinara.archetype.*: the class names inside a tree come as English data from the shared package, so the tree reads Klinge while its base class still reads Blade. sheet.companionsHint also names Tracker and Huntsmaster in English.
- game.combat.marinara.archetype.* and multiplayer.guest.build*: masculine class names, although the character may be a woman.
- game.combat.marinara.sheet2.temperament.reckless: Rücksichtslos matches the existing AI adjective; Draufgängerisch or Tollkühn may be closer.
- game.combat.marinara.stat.skill: the short form Ges means Geschick here, but GES means Geschwindigkeit in ui.game.tileinspect.spd.
- game.combat.preference.narrated: left as Narrated because four other texts quote it (narratedLabel, preferenceIgnored, preferencePositions, game.ruleset.setup.combatNarrated). Erzählt would need all five to change.
- settings.units.messagesAfterField_one: in Mari's chat history picker it follows 'Die letzten', so with 1 it reads 'Die letzten 1 Nachricht'.
- game.combat.ruleset.note.actionsKept_one: stiff ('Von 1 Aktion wurden nur die ersten ...'), but as far as I can tell never shown for 1.
- ui.game.gameinventory.attackOnHitRounds: 'verursacht' without 'Schaden', like the existing text attackOnHit.
- ui.connections.connectioneditor.tokensInAndOut: 'rein' and 'raus' are kept from the old wording and are casual.

These are translation choices, not a native-reader review.

## The omnibar in the first tutorial (2026-12-30)

- The omnibar = **die Omnibar** (f., like *die Leiste*), a name that stays. Its first mention explains it: *die Suchleiste von Marinara*, or *die Suche von Marinara* on phones and tablets, where there is no bar to click.
- The new card title **The omnibar finds everything** runs bare in the guide, like the other card titles. In the app it is *Die Omnibar findet alles*.
- *Pull down from the top bar* = *von der oberen Leiste nach unten ziehen*; *an empty spot on the top bar* = *eine freie Stelle der oberen Leiste*, as in `home/professor-mari.md`.
- `onboarding.finish.computerBody` follows the wording of `onboarding.finish.phoneBody`, not the stiffer `onboarding.finish.body`.
