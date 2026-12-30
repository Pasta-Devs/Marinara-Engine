# Marinara Engine — glossaire du pack de documentation `fr`

## Provenance

This is the **second-generation** glossary for the French documentation pack. The
original working glossary written during the shipping cycle was lost to
temp-directory cleanup and is not recoverable.

It was **re-derived on 2026-09-01** from three sources, in authority order:

1. **The shipped pack itself** (`docs-i18n` branch, `fr/`, 125 Markdown files) —
   treated as ground truth. Every terminology row and typography rule below was
   re-verified by scanning the pack as shipped, and cites at least one
   `path:line` from it.
2. **The decision write-up of the pack's shipping PR**, Pasta-Devs/Marinara-Engine
   **#4191** ("Translation approach", "Validation done") — for rulings the pack
   content cannot show on its own.
3. **The 2026-09-01 mirror-cycle terminology notes** (`prd-notes-fr.md`), whose
   per-row choices were made against this same pack three hours before this
   glossary was written, plus the recorded decision ledger carried in project
   memory.

Supporting reference: `CONTRIBUTING.md § Translated documentation` on `staging`
(French per-language conventions), and the app locale file
`packages/client/src/localization/locales/fr.json`.

Rules are marked one of two ways:

- **[pack]** — verified against the shipped pack, with evidence.
- **[ruling]** — a recorded maintainer/cycle decision that the pack content
  cannot demonstrate (process, rationale, QA disposition). Kept because it was
  decided, not because it can be proven from the files.

Line numbers are those of the pack as it stands on 2026-09-01. If a file is
re-translated, re-verify before citing.

**Verification pass, 2026-09-01.** Every terminology row was re-scanned for both
its prescribed term *and* its banned alternates, by codepoint, over all 125
files. Corrections made in that pass, so the counts below are the scanned ones:
the `tag` row was split into four (the pack uses `tag`, `étiquette` and
`libellé` as standing terms, not banned ones); `curseur`/`pointeur` was split
(the pack's `curseur` is overwhelmingly a *slider*); `actualisation` was
promoted to its own **refresh** row; `figé` was split off from the Android
`gel`; several flat bans were narrowed to the sense actually meant, with their
other senses recorded so a future sweep does not "fix" correct prose; and the
counts in §2.1, §2.3, §2.6, §3.7, §4.7, §4.15, §5.2, §5.7 and Q7 were corrected
to the measured values. R4 was found to be wider than recorded, and R6 is new.

---

## 1. Register & address

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 1.1 | **Tutoiement throughout.** Second person singular, everywhere, including reference tables and developer docs. 1 148 occurrences of `tu`, 936 of `ton/ta/tes`. | [pack] | `CONFIGURATION.md:3` "un réglage que tu écris dans un fichier texte simple" |
| 1.2 | **Instructions are singular imperatives**, usually line-initial in steps and bullets: `Ouvre`, `Clique`, `Choisis`, `Active`, `Définis`, `Installe`, `Vérifie`. 211 line-initial instances. | [pack] | `FAQ.md:61` "Ouvre un chat Conversation et choisis **Schedule timezone**" |
| 1.3 | **Never `vous`, `votre`, `vos`, or `-ez` imperatives** in new or edited prose. The pack's remaining instances are known residuals, listed in §8. | [pack] | Clean baseline: `CONFIGURATION.md`, `FAQ.md`, `INSTALLATION.md`, `REMOTE_ACCESS.md` contain zero |
| 1.4 | **Warm, plain, explanatory tone.** Jargon is defined the first time it appears in a file rather than assumed (see §7.2). | [pack] | `TROUBLESHOOTING.md:12` "Le prompt, c'est le texte que Marinara envoie à l'IA" |
| 1.5 | **No inclusive-writing punctuation.** Zero midpoints (`utilisateur·rice`), zero parenthesised endings (`développeur(euse)`), zero doublets (`celles et ceux`). | [pack] | 0 matches pack-wide for `[a-z]·[a-z]` and `\w+\(e\)s?` |
| 1.6 | **Generic masculine for the reader-class noun**; where the role matters, use a periphrasis instead of a gendered doublet: `la personne qui exploite le serveur`, `la personne qui gère le serveur`. | [pack] | `CONFIGURATION.md:61`; `installation/ios-pwa.md:77` |
| 1.7 | **Named entities keep their real-world gender agreement.** Professor Mari is feminine (`seule Professor Mari peut...`, `l'assistante intégrée`). | [pack] | `FAQ.md:143`, `FAQ.md:161` |
| 1.8 | **Do not import register from `packages/client/src/localization/locales/fr.json`.** That file is vouvoiement (`Consultez le prompt utilisé...`), covers only 132 of 9 123 keys (~1.4 %), and uses curly apostrophes. The docs register is independent of it. | [ruling] (locale facts verified) | `fr.json` → `chat.help.actions.prompt`, `chat.help.targets.agents.body` |
| 1.9 | **Register applies to prose only.** Text inside code fences, JSON samples, log excerpts, and byte-exact English UI labels is never re-registered. | [pack] | `CONFIGURATION.md:44-50` (JSON sample untouched) |

---

## 2. Product, feature & mode names

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 2.1 | **`Marinara Engine` and `Marinara` are frozen**, never translated, never inflected, and take **no article**: `de Marinara Engine`, `sur Marinara Engine` — never `du Marinara Engine`. `Marinara Engine` occurs 248 times; `de Marinara` 182 times; **`du Marinara` 0 times**, which is the check that matters. | [pack] | `INSTALLATION.md:1` "# Installation de Marinara Engine"; `FAQ.md:3` |
| 2.2 | **Mode names stay English: `Conversation`, `Roleplay`, `Game Mode`.** Never `mode Jeu`, `Jeu de rôle`, `mode Conversation` as a translation. (284 `Game Mode`, 406 `Roleplay`, 418 `Conversation`.) | [pack] + PR #4191 | `FAQ.md:53-55`; `CONFIGURATION.md:205` |
| 2.3 | **Carrier patterns for mode names**, all attested — pick by sentence rhythm, do not invent a fifth: `en Game Mode` (60), `en Roleplay` (48), `en mode Conversation` (62), `le mode Roleplay` (12), `les chats Roleplay` (11). | [pack] | `FAQ.md:175` "Pour t'en servir en Game Mode"; `chats/group-chats.md:69` "Qui parle : le mode Roleplay"; `characters/sprites.md:141` |
| 2.4 | **Feature and product sub-names stay English**: `Noodle`, `Professor Mari`, `Memory Recall`, `Chat Summary`, `Knowledge Retrieval`, `Storyboard`, `Local Whisper`, `Agent Suite`, `Danger Zone`. | [pack] | `FAQ.md:119` (Noodle), `FAQ.md:127-128`, `CONFIGURATION.md:31` |
| 2.5 | **Agent package names stay English**, including inside French sentences and heading text: `Character Tracker`, `Beholder`, `Calls`, `Illustrator`. | [pack] | `agents/built-in-agents.md:111`, `:123`, `:276` |
| 2.6 | **`GM` is the term (113); `maître du jeu` is only the first-use gloss** — glossed per file, not once pack-wide (19 glosses across 17 files, per §5.5). Never `MJ` (0). | [pack] | `FAQ.md:55` "un Game Master (le maître du jeu)"; `agents/hierarchical-maps.md:516`; thereafter bare `GM` (`FAQ.md:173-177`) |
| 2.7 | **Doc-set section names in link text are translated**, because they are prose, not UI: `[Résoudre les problèmes de Marinara Engine](TROUBLESHOOTING.md)`. | [pack] | `FAQ.md:204`; `CONFIGURATION.md:335` |
| 2.8 | **File names, paths, env-var names, CLI commands, and URLs are never translated or re-cased.** | [pack] | `CONFIGURATION.md:88` (`start.bat`, `start.sh`, `start-termux.sh`); `TROUBLESHOOTING.md:433` |

---

## 3. Core terminology

Format: **English** | **pack term (gender)** | **banned alternates** | **evidence**.

### 3.1 Prompting & model vocabulary

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| prompt | **le prompt** (m.) | `amorce` (0); `invite`, `requête`, `consigne` **in this sense only** — each is a live pack word elsewhere: `invite`/`inviter` (23 uses, none of them *prompt*: `invite de commandes` = Windows command prompt at `installation/windows.md:66`, plus Noodle **Invites** and the verb "t'invite à"), `requête` = network/HTTP request (129, e.g. `CONFIGURATION.md:208`), `consigne` = guidance/instruction (24, e.g. **Stored guidance** → `consigne enregistrée` at `chats/messages.md:21`) | `CONFIGURATION.md:183` "voir le prompt exact envoyé au modèle" |
| token | **le token** (m.), plural `les tokens` | **`jeton`** for an LLM token (0). All 13 `jeton` uses are other senses and are correct: poker chips (`conversation/table-games.md:109`), CSS design tokens (`appearance/card-css-theming.md:282`), selection tokens (`CONFIGURATION.md:244`), **interpolation tokens `{{name}}`** (`development/localization.md:65`, `:73`, `:92`), **OAuth access token** (`connections/providers-reference.md:51`) | `agents/agents-overview.md:55` "Un token est un petit morceau de texte" |
| token budget | **budget de tokens** | `budget de jetons` | `agents/hierarchical-maps.md:678` |
| preset | **le preset** (m.) | `préréglage` (0), `profil` (a distinct object — see next row); `prédéfini` in this sense (its 1 use, `development/frontend.md:338` "échantillons prédéfinis" = preset colour swatches, is a different sense and is fine) | `chats/chat-settings.md:55` "le mot **preset** désigne uniquement les presets de prompt" |
| settings profile | **le profil de réglages** | `preset` | `chats/chat-settings.md:38`, `:55` |
| generation parameters | **les paramètres (de génération)** | `réglages` in this sense | `TROUBLESHOOTING.md:129` "Le modèle refuse un paramètre" |
| embedding | **l'embedding** (m.), glossed *une représentation numérique du texte* | `plongement`, `vecteur` | `CONFIGURATION.md:208`; `connections/local-model.md:13` |
| streaming | **le streaming**, glossed *l'affichage au fil de l'écriture* | `diffusion en continu` | `TROUBLESHOOTING.md:132` "en cours de streaming, c'est-à-dire d'affichage au fil de l'écriture" |
| macro | **la macro** (f.) | `raccourci` **in this sense only** — the pack's 17 `raccourci` uses are desktop shortcuts, keyboard shortcuts and slash-command shortcuts, and are all correct (`INSTALLATION.md:26`, `chats/slash-commands.md:3`) | `characters/personas.md:13`, `conversation/profiles.md:22` |
| placeholder (macro in user text) | **l'espace réservé** (m.) | `marqueur` in this sense | `chats/guided-and-impersonate.md:88` "Une macro est un espace réservé que Marinara remplace" |
| placeholder (ComfyUI/LTX workflow) | **le placeholder** (m., kept English) | `marqueur`, `balise de remplacement` — see residual R3 in §8 | `media/comfyui.md:55` "## Ajouter les placeholders de Marinara"; `game/ltx-2-3-storyboards.md:96` |
| marker (prompt section / map pin) | **le marqueur** | — | `agents/built-in-agents.md:196` "le placement du contexte rappelé sur un marqueur de preset"; `agents/hierarchical-maps.md:841` |
| tag (XML/HTML/thinking/macro delimiter) | **la balise** (f.), 32 uses | `tag` and `étiquette` **in this markup sense only** — see the three rows below, which are the other senses and are not banned | `chats/sending-and-streaming.md:98` "**Thinking Tags** (balises de réflexion)"; `prompts/presets.md:122`; `development/ios-pwa-safe-area.md:17` (meta tag) |
| tag (metadata label on a character, chat, background or lorebook entry) | **le tag** (m.), plural `les tags` — 166 uses, the pack's standard term; glossed *une étiquette* | `balise` in this sense; `mot-clé` (reserved for lorebook trigger keys and agent **Activation Keywords**, 90 uses) | `characters/library-organization.md:86` "Les tags sont des étiquettes que tu ajoutes à un personnage"; `chats/managing-chats.md:101`; `characters/bot-browser.md:53` "## Filtrer par tags" |
| label / caption / badge (visible UI text *about* a control or state) | **l'étiquette** (f.), 60 uses | — | `appearance/chat-backgrounds.md:29` "avec l'étiquette **Library**"; `game/party-and-npcs.md:77` "Les étiquettes de réputation des PNJ"; `characters/bot-browser.md:49` |
| label (the caption a button or field displays) | **le libellé** (m.), 15 uses — narrower than `étiquette`: the text a control itself shows | — | `characters/creating-and-editing-characters.md:29` "Son libellé indique l'état en cours"; `game/hud-widgets.md:74` "**Label** (libellé)" |

### 3.2 Content objects

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| lorebook | **le lorebook** (m.), glossed *un recueil de faits sur ton univers* | `livre de lore` (0), `encyclopédie` (0); `codex` in this sense — its 6 uses are all the OpenAI **Codex** CLI product name (`connections/subscription-clis.md:55-74`) and must not be "corrected" | `FAQ.md:105`; gloss at `characters/personas.md:101` |
| (lorebook) entry | **l'entrée** (f.) | `fiche` in this sense | `FAQ.md:105`, `lorebooks/entries.md` |
| World Info | **World Info** (frozen) | `Infos du monde` | `FAQ.md:105` "un ensemble d'entrées de World Info" |
| character card | **la fiche de personnage** | **`carte de personnage`** (0 occurrences) | `FAQ.md:99` "## Qu'est-ce qu'une fiche de personnage ?" |
| character | **le personnage** | `perso`, `bot` | `FAQ.md:101` |
| persona | **le persona** (m.), 59 uses | **`la persona`** for the French common noun, `le profil`. Note the pack does have 3 feminine agreements, all on the **capitalised English UI object** `Persona`, which is a different thing and is left alone: `la Persona Library` (`characters/personas.md:23`), `la Persona du joueur` (`development/optional-agent-packages.md:71`), `la Persona sélectionnée` (`extending/writing-personal-extensions.md:144`) | `FAQ.md:107`; `characters/personas.md:7` |
| chat | **le chat** (m.) | `discussion` for the chat object; `conversation` (reserved for the mode name). The pack's 2 `discussion` uses are other senses and are fine: a narrative event (`agents/hierarchical-maps.md:832`) and "au fil de la discussion" (`integrations/discord-mirror.md:3`) | `CONFIGURATION.md:148`; `FAQ.md:53` |
| message | **le message** | — | `chats/messages.md`; `FAQ.md:101` |
| greeting / first message | **la salutation**; the character's opening line is **le message d'accueil** | `accueil` alone | `characters/creating-and-editing-characters.md:75` (`First Message` → message d'accueil); `chats/sending-and-streaming.md:54` (`salutations`) |
| swipe (alternate response) | **le swipe** (m.), 105 uses, glossed *une réponse alternative* | `variante`; `balayage` for the response object — but `le balayage tactile` is correct for the **physical touch gesture**, and the pack uses both in one line: `settings/settings-overview.md:97` "**Intuitive swipe navigation** (navigation intuitive entre les swipes) : ... ou le balayage tactile" | `chats/messages.md:17` "une nouvelle réponse alternative, un swipe"; `chats/branches.md:23` |
| sprite | **le sprite** (m.), glossed *l'image du personnage sur le plateau* | `lutin` | `installation/windows.md:156`; `TROUBLESHOOTING.md:188` |
| storyboard | **le storyboard** (m.) | `scénarimage` | `FAQ.md:177`; `TROUBLESHOOTING.md:200` |
| library (of characters/agents) | **la bibliothèque** | **`librairie`** (0 occurrences — false friend) | `agents/agents-overview.md:23` "C'est ta bibliothèque" |
| spellbook | **le grimoire** | `livre de sorts` | `roleplay/combat-encounters.md:37` |

### 3.3 Agents, connections, providers

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| agent | **l'agent** (m.) | `bot` as a synonym for agent or character — its 16 uses are the `bot-browser` route/file names and poker "bot" players (`conversation/table-games.md:49`), which are fine. **`assistant` is not banned**: the pack uses it freely to gloss what an agent is ("un petit assistant IA", `agents/built-in-agents.md:7`, `agents/custom-agents.md:3`) and for setup wizards ("l'assistant **New Game Setup**"); just do not use it as *the* standing noun for an agent | `FAQ.md:115` "Un **agent** est une aide IA facultative" |
| tracker | **le tracker** (m.) | `traqueur`, `suivi` | `agents/agents-overview.md:19`, `:50` |
| pipeline phase | **la phase du pipeline** | `étape du traitement` | `agents/agents-overview.md:15` |
| connection | **la connexion** (f.) | `connecteur` | `FAQ.md:67`; `CONFIGURATION.md:118` |
| provider | **le fournisseur** | `prestataire`, `provider` | `FAQ.md:71` "Quels fournisseurs d'IA sont pris en charge ?" |
| to support (a feature/provider) | **prendre en charge** | **`supporter` / `supporté`** (0 occurrences — false friend) | `FAQ.md:73` "Marinara prend en charge de nombreux fournisseurs" |
| package (Marinara capability package) | **le package** (m.) | `paquet` in this sense — see residual R4 in §8 | `CONFIGURATION.md:22` "Cycle de vie et stockage des packages"; `FAQ.md:115` |
| package (npm / OS / pnpm) | **le paquet** | `package` in this sense | `TROUBLESHOOTING.md:18` "pnpm est le gestionnaire de paquets" |
| NPC | **le PNJ** | `NPC` in French prose (English only inside byte-exact UI labels such as **Auto-Generate NPC Avatars**) | `agents/hierarchical-maps.md:459`; `game/combat.md:102`; label at `agents/built-in-agents.md:115` |
| party (Game Mode) | **l'équipe** (f.), 75 uses | `groupe` **for the party specifically** — `groupe` itself is a general pack word (132 uses: group chats, "un petit groupe de réglages", "le groupe **Writer Agents**") and is not banned outside this sense | `game/getting-started.md:82` "**Talk to Party** (parler à l'équipe)" |

### 3.4 Install, update, runtime

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| launcher | **le lanceur** | `démarreur`, `launcher` | `CONFIGURATION.md:88` "Les lanceurs shell (`start.bat`, `start.sh`, `start-termux.sh`)" |
| update (noun, software) | **la mise à jour**, 172 uses | `update`; `actualisation` **in this sense only** — see the next row | `CONFIGURATION.md:24` |
| refresh (noun/verb — reloading content, not upgrading software) | **l'actualisation** (f.) / **actualiser**, 29 uses — a distinct concept the pack keeps separate from `mise à jour` | `mise à jour` in this sense | `noodle/overview.md:115` "Avant qu'une actualisation fonctionne"; `agents/memory.md:64` "L'icône d'actualisation"; `roleplay/hud-and-trackers.md:70` "un petit bouton d'actualisation"; **Refresh voices** → `media/tts-setup.md:64` |
| to apply an update | **appliquer une mise à jour** | `installer` in this sense | `CONFIGURATION.md:237` "Autorise le navigateur à appliquer les mises à jour ordinaires" |
| release channel | **le canal (de publication)**, 17 uses | `canal de diffusion`; `chaîne` **in this sense only** — the pack's 33 `chaîne` uses are *string* (`chaîne JSON`, `chaîne vide`, `recherche par chaîne`) or *chain* (`chaîne audio de l'appel`, `chaîne de parents`) and are all correct | `UPGRADING.md:128` "**Release Channel** (canal de publication)"; `TROUBLESHOOTING.md:351` |
| checkout (a git working tree) | **`"git checkout"` kept English**, glossed once per file as *une copie installée avec l'outil Git* | `caisse`, `extraction`, `paiement` | `UPGRADING.md:33`; also `UPGRADING.md:37` |
| working copy (editor draft) | **la copie de travail** | `brouillon de travail` | `agents/hierarchical-maps.md:107`, `:156`, `:260` |
| build (a compiled release **artifact**) | **la build** (f.), 34 uses | `version compilée`; `compilation` for the artifact — but **`la compilation` is correct for the compiling *process***, which is how all 9 of its uses read (`TROUBLESHOOTING.md:35` "pendant la compilation du paquet partagé", `:196` "compilations natives") | `TROUBLESHOOTING.md:49` "cette build a téléchargé le lanceur actualisé"; `conversation/calls.md:243` "une build \"Lite\"" |
| commit | **le commit** (m.), glossed *une modification enregistrée* | `révision`; `validation` **in this sense only** — the pack's 41 `validation` uses are agent approval (`agents/memory.md:122` "une validation d'écriture par l'agent"), input validation (`development/frontend.md:414`, Zod schemas) and maintainer sign-off, and are all correct | `UPGRADING.md:145`; `development/localization.md:94` |
| log / logs | **le log**, glossed *le journal du serveur* | `journal` as the standing term (it is the gloss word, and `journal persistant` is fine descriptively) | `CONFIGURATION.md:170` "Un log est le journal du serveur"; `CONFIGURATION.md:176` |
| service worker | **le service worker** (m., kept English), glossed *un petit script que le navigateur utilise pour charger l'application vite et hors ligne* | `agent de service` | `UPGRADING.md:178`; `TROUBLESHOOTING.md:80` |
| cache (noun) | **le cache** | `antémémoire` | `TROUBLESHOOTING.md:80`; `UPGRADING.md:147` |
| to cache | **mettre en cache** / **garder en cache** | `cacher` | `CONFIGURATION.md:322`; `UPGRADING.md:147` |
| backup (noun) | **la sauvegarde** | `backup`, `copie de secours` | `CONFIGURATION.md:158`; `FAQ.md:92` |
| to back up | **sauvegarder** | `enregistrer` in this sense | `FAQ.md:132` "## Comment sauvegarder mes données ?" |
| to save (an edit) | **enregistrer** | `sauvegarder` in this sense | `CONFIGURATION.md:33` "Avant l'enregistrement, chaque import affiche..." |
| snapshot | **l'instantané** (m.), 101 uses | `snapshot`; `capture` as the noun for this object — but the regex **capture group** (`extending/regex-scripts.md:68-71`) and the verb `capturer` (`game/sessions-and-saves.md:125` "Elle en capture un") are correct and account for all 9 uses | `development/architecture-map.md:95` "persistance par instantanés JSON"; `development/file-storage.md:39` |
| checkpoint (resume point) | **le point de contrôle** | `checkpoint` in this sense | `agents/built-in-agents.md:161` "reprendre au dernier point de contrôle" |
| checkpoint (model weights file) | **le checkpoint** (m., kept English) | `point de contrôle` in this sense | `game/ltx-2-3-storyboards.md:56`, `:58` |
| extension | **l'extension** (f.), 261 uses | `module complémentaire`, `greffon` (0 each); `plugin` for a Marinara extension — its 3 uses are build-tool plugins in developer docs (`@tailwindcss/vite`, `@fastify/websocket`) and are correct | `CONFIGURATION.md:59`; `FAQ.md:141` |
| app / application | **l'application** (f.) | **`l'appli`, `l'app`** (0 occurrences) | `CONFIGURATION.md:18` "se règle dans l'application, pas ici" |

### 3.5 Memory, power & mobile runtime

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| in memory / resident | **en mémoire** | `résident` as an adjective (the pack uses `résider` only as a verb) | `CONFIGURATION.md:155` "garde en mémoire en même temps", `:156` "charger tous les chats en mémoire"; verb-only use at `appearance/fonts.md:32` |
| server memory | **la mémoire du serveur** | `RAM du serveur` | `TROUBLESHOOTING.md:182`; `characters/bot-browser.md:116` |
| least-recently-used | **le moins récemment utilisé** | `LRU`, `le moins récemment employé` | `CONFIGURATION.md:155`; cf. `chats/managing-chats.md:97` "les moins récemment actifs" |
| to evict (from memory) | **retirer de la mémoire** | `éviction`, `expulser`, `évincer` | `CONFIGURATION.md:155` "est retiré de la mémoire (jamais du disque)" |
| wake lock | **`` `wake lock` ``** — backticked, untranslated, glossed once as *qui empêche la mise en veille* | `verrou de réveil`, `verrou d'éveil` | `TROUBLESHOOTING.md:324` |
| battery optimization | **l'optimisation de la batterie** | `économiseur de batterie`, `optimisation batterie` | `TROUBLESHOOTING.md:326`, `:332` |
| to run in the background | **s'exécuter en arrière-plan** | `tourner en tâche de fond` | `TROUBLESHOOTING.md:326` |
| background activity | **l'activité en arrière-plan** | `activité de fond` | `TROUBLESHOOTING.md:332` |
| foreground | **au premier plan** | `à l'avant-plan` | `TROUBLESHOOTING.md:332` |
| recents screen | **l'écran des applications récentes** | `menu multitâche` | `TROUBLESHOOTING.md:332` |
| frozen (Android **process** freeze) | **gelé**; the mechanism is **le gel** (4 uses) | `suspendu` (reserve `suspension` for sleep); `figé` **for the process-freeze sense only** — `figé` is a common, correct pack word in two other senses (see the two rows below) and must not be swept | `TROUBLESHOOTING.md:330` "le processus hôte est **gelé**, pas planté" |
| fixed / pinned / immutable | **figé**, ~28 of its 30 uses | — | `CONFIGURATION.md:94` "figé au démarrage du serveur"; `installation/containers.md:123` "une version figée"; `game/sessions-and-saves.md:24` "un instantané figé" |
| frozen / hung (the **UI**, not the process) | **figé** — 2 uses, distinct from the Android `gel` above | — | `TROUBLESHOOTING.md:73` "## Écran blanc, figé ou d'apparence ancienne"; `UPGRADING.md:180` "l'application semble figée" |

### 3.6 Interface vocabulary (used in French prose *about* controls)

| English | This pack | Banned | Evidence |
| --- | --- | --- | --- |
| settings | **les réglages** | `paramètres` in this sense (reserved for generation parameters) | `CONFIGURATION.md:3`; gloss `FAQ.md:61` "**Chat Settings** (réglages du chat)" |
| toggle / switch | **l'interrupteur** (m.) | `le toggle`, `la bascule` as a noun (`basculer` as a verb is fine) | `CONFIGURATION.md:253`; `TROUBLESHOOTING.md:129` |
| tab | **l'onglet** (m.) | `tabulation` | `FAQ.md:134`; `FAQ.md:119` |
| dropdown | **le menu déroulant** (91) | `liste déroulante` — 1 residual occurrence remains (R6 in §8) | `UPGRADING.md:128`; `connections/connecting-to-a-provider.md:34` |
| checkbox | **la case à cocher** | `coche` | `characters/library-organization.md:103`; `chats/export-import.md:33` |
| tooltip | **l'infobulle** (f.) | `bulle d'aide` | `TROUBLESHOOTING.md:129` |
| slider control | **le curseur** (m.) — this is what `curseur` almost always means here (~28 of its 34 uses) | `glissière` (0) | `appearance/appearance-settings.md:57` "**Chat Font Size** ... est un curseur"; `media/tts-setup.md:104` "Le curseur **Speed**"; `chats/sending-and-streaming.md:68` |
| mouse pointer (hover instructions) | **le pointeur** (m.), 5 uses — *not* banned; this is the pack's term for "hover over" | — | `integrations/message-translation.md:91` "Passe le pointeur sur un message"; `characters/choosing-your-persona.md:21`; `media/scene-backgrounds.md:57` |
| mouse cursor (the drawn cursor) / text caret | **le curseur** | — | `appearance/appearance-settings.md:50` "**Custom Mouse Pointer** (curseur de souris personnalisé)"; caret at `conversation/calls.md:58` "place seulement le curseur dans le champ de texte" |
| to upload | **téléverser** | **`uploader`** (0 prose occurrences) | `agents/built-in-agents.md:57`; `TROUBLESHOOTING.md:205` |
| to download | **télécharger** | `downloader` | `CONFIGURATION.md:24` |
| to overwrite | **écraser** | `remplacer` when data is destroyed | `characters/personas.md:139`; `chats/settings-profiles.md:68` |
| unset (default-value cell) | **non défini** | `vide` in this sense | `CONFIGURATION.md:238`; `CONFIGURATION.md:280` "Laisse `TZ` non défini ... un `TZ=` vide équivaut aussi à non défini" |
| empty (default-value cell) | **vide** | `non défini` in this sense | `CONFIGURATION.md:124`, `:125`, `:127` (18 such cells) |
| off (default-value cell) | **désactivé** | `non` , `faux` | `CONFIGURATION.md:156` |

### 3.7 False friends and calques the pack deliberately avoids

| Trap | Pack behaviour | Evidence |
| --- | --- | --- |
| `librairie` for *library* | never used (0); `bibliothèque` (132) | `agents/agents-overview.md:23` |
| `supporter` for *to support* | never used (0); `prendre en charge` (112) | `FAQ.md:73` |
| `l'appli` / `l'app` (colloquial anglicisms) | never used (0 each); `l'application` (418) | pack-wide scan |
| `checker` / `digital` as French verbs/adjectives | never used as French words (0). Both strings do appear inside **English proper names**, which is correct and must not be swept: **Continuity Checker** (`agents/built-in-agents.md:31`, `agents/agents-overview.md:75`) and **Digital Painting** (`media/style-profiles.md:39`) | as cited |
| `éventuellement` | used **only** in the correct French sense *possibly / optionally*, never as *eventually* (3 occurrences) | `game/sessions-and-saves.md:56` "que tu as éventuellement écrite" |
| `actuellement` | used **only** as *currently*, never as *actually* (10 occurrences) | `chats/export-import.md:24` "le chat actuellement ouvert" |
| `jeton` for *LLM token* | never; `jeton` is reserved for poker chips and CSS design tokens | `agents/built-in-agents.md:300`; `appearance/card-css-theming.md:282` |

---

## 4. Typography & punctuation

The governing decision is deliberate and product-first: **ASCII-only French
typography**, so that literal substring search in the in-app docs viewer and
copy-paste out of it both keep working. It is *not* strict French print
convention, and that is intentional.

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 4.1 | **Straight apostrophe `'` only.** 11 919 straight apostrophes pack-wide. Curly `’` is banned (3 residual occurrences, see R1 in §8). | [pack] | `CONFIGURATION.md:73` "tu n'as donc pas à en créer un" |
| 4.2 | **Straight double quotes `"` only. No guillemets `« »` — zero in the pack.** | [pack] | `UPGRADING.md:145` `"N commits behind"`; `TROUBLESHOOTING.md:330` `"Opening chat..."` |
| 4.3 | **No non-breaking spaces.** Zero U+00A0 and zero U+202F pack-wide. | [pack] | verified by codepoint scan over all 125 files |
| 4.4 | **Plain ASCII space before `:` `;` `!` `?`.** 2 298 ` : `, 281 ` ; `, 41 ` ?`. | [pack] | `CONFIGURATION.md:61` "...exploite le serveur ; l'interrupteur de la Danger Zone..." |
| 4.5 | **The rationale for 4.1-4.4:** guillemets and non-breaking spaces would break the docs viewer's literal substring search and make copied text unusable. Recorded in PR #4191 and `CONTRIBUTING.md:236`. | [ruling] | not derivable from the pack |
| 4.6 | **Spaced en dash `–` (U+2013) is the parenthetical/appositive dash** — 60 occurrences, and the main carrier of first-use glosses (§7.2). Pairs open and close. | [pack] | `characters/personas.md:7` "dans chaque prompt – le texte que Marinara envoie à l'IA – pour que l'IA sache à qui elle parle" |
| 4.7 | **Em dash `—` is banned in French prose.** 5 in the pack: **4 prose occurrences remain, all residual** (R2 in §8; note `data/where-data-is-stored.md:21` carries a matched *pair* on one line), plus 1 legitimate use in English content quoted inside a code span. | [pack] | legitimate quoted case: `lorebooks/entries.md:189` (English sample inside backticks) |
| 4.8 | **Thousands are grouped with a plain ASCII space**, not a comma or period: `16 384`, `1 000 000`, `478 000`. | [pack] | `agents/built-in-agents.md:200`; `conversation/table-games.md:109`; `development/code-cleanup-audit.md:46` |
| 4.9 | **Decimal separator is a comma**: `5,4 Go`, `3,2 Go`. | [pack] | `connections/local-model.md:72-73` |
| 4.10 | **Numbers inside code spans, env values, CIDR blocks, and version strings are never re-formatted.** | [pack] | `REMOTE_ACCESS.md:90` `IP_ALLOWLIST=192.168.1.0/24,203.0.113.42` |
| 4.11 | **Times use 24-hour `HH:MM`**, not `8 h 00`. All 7 clock times in the pack follow this. | [pack] | `game/map-time-weather.md:64` "à 08:00 du matin"; `conversation/schedules.md:102` `09:00-11:30`; `noodle/settings.md:90` "entre 23:00 et 07:00" |
| 4.12 | **Dates use `DD/MM/YYYY`.** Thin evidence: the pack contains **exactly one** date, so treat this as a convention to follow rather than a broadly attested pattern. | [pack] | `development/hierarchical-locations-prd-v3.md:572` "le 13/07/2026" — the only occurrence |
| 4.13 | **Accents are kept on capitals**: `À`, `É`, `È` (205 occurrences). | [pack] | `CONFIGURATION.md:124` "À définir avec `BASIC_AUTH_PASS`"; `UPGRADING.md:27` "À la fin" |
| 4.14 | **Headings are French sentence case**, with a space before `?` in question headings. 1 861 headings. | [pack] | `CONFIGURATION.md:5` "## Dans quels cas configurer Marinara ?"; `agents/hierarchical-maps.md:288` |
| 4.15 | **Never convert between `…` and `...`** — each is copied from whatever the source shows. `…` is not a French typography choice you apply; of its 16 uses, **12 are inside byte-exact UI labels** (**Checking…**, **Saving…**, **Search entries…**), **3 are elisions inside code spans or code blocks** copied from source, and **1 is a genuine French suspension point in prose**. | [pack] | labels: `UPGRADING.md:139` **Checking…**; code spans: `TROUBLESHOOTING.md:275` `messages.post-unshard-…`, `agents/built-in-agents.md:160`, `development/localization.md:54`; prose: `game/map-time-weather.md:79` "littoral, montagne… Côté météo"; contrast the ASCII form in a quoted string at `TROUBLESHOOTING.md:330` `"Opening chat..."` |
| 4.16 | **List mechanics are structural, never localised**: bullet markers, numbering, indentation, table pipes and separator rows, code-fence lines, and blank-line placement are byte-identical to the English source. Only the cell text changes. | [pack] + branch README | `CONFIGURATION.md:44-50` (JSON block); `media/image-providers.md:172-176` (table skeleton) |
| 4.17 | **Table columns are re-padded only within the rows you touch.** Do not reflow untouched rows — it produces a diff that hides the real change. | [ruling] (mirror cycle) | recorded in `prd-notes-fr.md` |
| 4.18 | **Arrows and emoji in tables/paths are copied from the source, not localised** (`→`, `↔`, `⚠️`, `⛔`). | [pack] | `CONFIGURATION.md:31`; `TROUBLESHOOTING.md:351`; `extending/personal-extensions.md:169` |

---

## 5. UI labels & glosses

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 5.1 | **The French app UI does not exist.** `fr.json` ships 132 of 9 123 keys, so a French reader sees English controls. Every in-app label therefore stays **byte-exact English** in the docs — same words, same capitalisation, same trailing `…`, same `&`. | [pack] + locale file | `packages/client/src/localization/locales/fr.json`; label use at `FAQ.md:96` **Import Profile** |
| 5.2 | **Labels are bold**, glosses are not: `**Label**` + one space + `(gloss)`. 1 351 bold-label + parenthetical pairs in the pack, of which 1 225 open with a lowercase French gloss per §5.3 (the rest are the §5.4 capitalised exception or a non-gloss aside). | [pack] | `CONFIGURATION.md:24` "**Update** (mettre à jour)" |
| 5.3 | **The gloss is lowercase French**, an infinitive phrase or noun phrase, no final period inside the parentheses. | [pack] | `FAQ.md:108` "**Add Lorebook** (ajouter un lorebook)"; `FAQ.md:107` "**Linked Characters** (personnages liés)" |
| 5.4 | **Exception: a gloss that is itself a proper UI area keeps its capital**: `**Settings** (Paramètres)`. | [pack] | `FAQ.md:119` |
| 5.5 | **Gloss once per file, on first use**; later occurrences of the same label in that file are bare. The scope is the *file*, not the pack — `**Update**` is glossed independently in `CONFIGURATION.md:24` and `FAQ.md:115`. | [pack] + PR #4191 | as cited |
| 5.6 | **Navigation paths are glossed as a whole path**, separator included: `**Settings → Advanced → Danger Zone** (Paramètres → Avancé → Zone de danger)`. | [pack] | `CONFIGURATION.md:31` |
| 5.7 | **The path separator is copied from the English source, not normalised.** Both occur — 47 spaced ` → ` and 73 spaced ` > ` separators inside or between bold spans; match whichever the source line uses. Two shapes are both attested: the whole path in one bold span (`**Agents > Agent Organizer**`) and one bold span per segment (`**Settings** > **Advanced** > **Danger Zone**`); copy the source's shape too. | [pack] | `CONFIGURATION.md:20` (`**Agents → Agent Organizer**`) vs `FAQ.md:175` (`**Agents > Agent Organizer**`); split form at `extending/personal-extensions.md:180` |
| 5.8 | **Status strings and error banners are bold English with no parenthetical gloss** — the surrounding French sentence carries the meaning. This is a different class from navigation labels. | [pack] | `TROUBLESHOOTING.md:132` **A generation is already in progress for this chat**; `:164` **Embedding unavailable**; `:330` **Server unreachable**, **Unreachable (request timed out)** |
| 5.9 | **Quoted app strings (tooltips, transient states) go in straight double quotes, un-glossed**, in-line in the French sentence. | [pack] | `TROUBLESHOOTING.md:129` `(l'infobulle indique "This parameter is sent to the model")`; `:330` `"Opening chat..."` |
| 5.10 | **Option values inside a control keep their English name and take a French explanation after a colon**, not a parenthetical gloss. | [pack] | `UPGRADING.md:130` "- **Latest Stable** : suit les versions taguées `vX.Y.Z`." |
| 5.11 | **A label with no French-side name gets no invented one.** `Support Diagnostics` is left plain English, unbolded, mirroring the English source. | [pack] | `TROUBLESHOOTING.md:330` |
| 5.12 | **Never localise a label from `fr.json`.** Even for the 132 translated keys, the docs describe the English UI the reader actually sees. | [ruling] | follows from 5.1 |

---

## 6. Language-specific mechanics

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 6.1 | **All borrowed product nouns are masculine**: `le prompt`, `le token`, `le preset`, `le lorebook`, `le persona`, `le swipe`, `le tracker`, `le sprite`, `le embedding` → `l'embedding`, `le storyboard`, `le commit`, `le package`, `le worker`, `le checkpoint`, `le pipeline`, `le log`. | [pack] | determiner scan over the pack; e.g. `FAQ.md:103` "qu'un lorebook", `chats/messages.md:17` "un swipe" |
| 6.2 | **Exception: `build` is feminine** — `une ancienne build`, `une build "Lite"`. Both user-facing uses agree feminine; one developer-doc line disagrees (`un build`, R7 in §8). Keep writing it feminine. | [pack] | `TROUBLESHOOTING.md:49`; `conversation/calls.md:243` |
| 6.3 | **`la connexion`, `la balise`, `la macro`, `la fiche`, `l'extension`, `l'entrée`, `la sauvegarde` are feminine**; `l'instantané`, `le canal`, `le lanceur`, `le marqueur`, `l'interrupteur`, `l'onglet` masculine. | [pack] | `FAQ.md:67`; `CONFIGURATION.md:59`; `development/architecture-map.md:95` |
| 6.4 | **Plurals of loanwords take French `-s`**: `les prompts`, `les tokens`, `les lorebooks`, `les presets`, `les swipes`, `les packages`, `les placeholders`. No invariant forms, no `-es`. | [pack] | `UPGRADING.md:7` "les personas, les lorebooks, les presets, les connexions" |
| 6.5 | **Elision and contraction apply normally around loanwords**: `l'agent`, `d'un lorebook`, `au prompt`, `du preset`, `aux tokens`. | [pack] | `CONFIGURATION.md:183`, `:205` |
| 6.6 | **A bold English label is grammatically opaque** — do not elide or contract into it, and do not inflect it. Put the French article before the bold span or restructure: "ouvre **Chat Settings**", "le bouton **Check for Updates**". | [pack] | `UPGRADING.md:139`; `FAQ.md:61` |
| 6.7 | **Prefer restructuring over an agreement you cannot justify.** Where an English label's gender is undecidable, the pack attaches a French carrier noun: `le champ **Clip Skip**`, `un interrupteur **Restore faces**`, `le menu déroulant **Release Channel**`, `le statut **Embedding unavailable**`. | [pack] | `media/image-providers.md:166`; `UPGRADING.md:128`; `TROUBLESHOOTING.md:164` |
| 6.8 | **Link text is translated; link targets are not.** The `.md` path and the `#anchor` fragment stay byte-identical English, even when the visible text is French — including the `→` sub-section form. | [pack] | `chats/sending-and-streaming.md:56` `[... → Réutiliser une image de galerie ...](../characters/galleries.md#reuse-a-gallery-image-in-messages-and-greetings)`; `UPGRADING.md:188` |
| 6.9 | **Compound technical terms take `de`, not a hyphen calque**: `budget de tokens`, `préfixe de prompt`, `canal de publication`, `gestionnaire de paquets`, `fiche de personnage`. | [pack] | `agents/hierarchical-maps.md:678`; `media/image-providers.md:166`; `TROUBLESHOOTING.md:18` |
| 6.10 | **`en` + bare mode name; `de` + mode name after a noun**: `en Game Mode`, `les storyboards de Game Mode`, `les emplois du temps de Conversation`. | [pack] | `FAQ.md:175`; `TROUBLESHOOTING.md:200`; `CONFIGURATION.md:280` |

---

## 7. Explanatory conventions

| # | Rule | Status | Evidence |
| --- | --- | --- | --- |
| 7.1 | **Jargon is defined on first use in each file**, in one of two shapes: a spaced-en-dash apposition, or a standalone `X, c'est ...` / `Un X est ...` sentence. | [pack] | `TROUBLESHOOTING.md:12`; `characters/personas.md:7` |
| 7.2 | **Reuse the pack's fixed gloss wordings** rather than inventing new ones — they recur near-verbatim across files and readers rely on the repetition. | [pack] | see table below |
| 7.3 | **A gloss never replaces the term.** The loanword is still used in the rest of the file. | [pack] | `noodle/settings.md:160` "un token est un petit morceau de texte" then plain `tokens` after |

Fixed gloss wordings:

| Term | Standard gloss | Evidence |
| --- | --- | --- |
| prompt | *le texte que Marinara envoie à l'IA* | `chats/group-chats.md:25`; `prompts/presets.md:9`; `roleplay/backgrounds.md:26` |
| token | *un petit morceau de texte* | `agents/agents-overview.md:55`; `noodle/settings.md:160` |
| lorebook | *un recueil de faits sur ton univers* | `characters/personas.md:101`; `roleplay/combat-encounters.md:37`; `noodle/settings.md:158` |
| preset | *un modèle de prompt enregistré* | `characters/creating-and-editing-characters.md:116` |
| sprite | *l'image du personnage sur le plateau* | `installation/windows.md:156`; `TROUBLESHOOTING.md:188` |
| embedding | *une représentation numérique du texte* | `CONFIGURATION.md:208`; `connections/local-model.md:13` |
| log | *le journal du serveur* | `CONFIGURATION.md:170` |
| commit | *une modification enregistrée* | `UPGRADING.md:145` |
| service worker | *un petit script que le navigateur utilise pour charger l'application vite et hors ligne* | `UPGRADING.md:178` |
| macro | *un espace réservé que Marinara remplace par du vrai texte* | `chats/guided-and-impersonate.md:88` |
| API key | *un code secret, un peu comme un mot de passe* | `media/scene-video.md:21` |
| persona | *les personnages que tu incarnes* | `FAQ.md:107` |
| streaming | *l'affichage au fil de l'écriture* | `TROUBLESHOOTING.md:132` |
| wake lock | *qui empêche la mise en veille* | `TROUBLESHOOTING.md:324` |

---

## 8. QA checks & known traps

### 8.1 Mechanical checks (run before committing any `fr/` change)

Scan with a codepoint-aware tool — Windows `grep` under Git Bash mis-decodes
UTF-8 accented bytes and will report false positives on `À`, `é`, `ç` when you
search for `’` or `«`. Use Python with `encoding="utf-8"`, or `rg` with an
explicit UTF-8 locale.

| # | Check | Expected on a clean pack |
| --- | --- | --- |
| Q1 | `U+00AB` / `U+00BB` (guillemets) | 0 |
| Q2 | `U+00A0` / `U+202F` (NBSP, narrow NBSP) | 0 |
| Q3 | `U+2018` / `U+201C` / `U+201D` | 0 |
| Q4 | `U+2019` (curly apostrophe) | 0 — **currently 3, see R1** |
| Q5 | `U+2014` (em dash) in prose | 0 — **currently 4, see R2** |
| Q6 | `\bvous\b`, `\bvotre\b`, `\bvos\b` (excluding `rendez-vous`) | 0 — **currently 7, in 3 files, see R5** |
| Q7 | `\b\w{3,}ez\b` minus `chez/assez/nez/rez/rendez` (vous-imperatives) | 0 — **currently 28 across 5 files, see R5**. Keep `rendez` in the exclusion list or `rendez-vous` reports as a false positive. Run this with a Unicode-aware `\w` — see T7. |
| Q8 | `librairie`, `l'appli`, `l'app`, `supporte(r)` as French words | 0 each. **Do not** flag bare `checker`/`digital`: they occur only inside the English names **Continuity Checker** and **Digital Painting** (§3.7). |
| Q9 | `jeton` used for an LLM token | 0 (poker/CSS senses only) |
| Q10 | `carte de personnage`, `préréglage`, `librairie` | 0 each |
| Q10b | `\bla persona\b` **lowercase only** | 0. Case-insensitively there are 3 hits, all the capitalised English UI object `la Persona ...` — expected, leave them (§3.2) |
| Q11 | Code fences, inline code spans, link targets, `#anchors` byte-identical to the English source | exact match |
| Q12 | Heading count and heading levels match the English file | exact match |
| Q13 | Line endings LF only; no CRLF | clean |
| Q14 | `node scripts/docs-i18n/build-manifest.mjs <pack> --source-commit <sha>` then `validate-pack.mjs <pack>` | green, no orphans, valid hashes, no added images |

### 8.2 Tooling traps

| # | Trap | Status |
| --- | --- | --- |
| T1 | Git Bash `grep` with a bracket class containing non-ASCII characters matches accented Latin letters byte-wise and produces garbage hits. Always scan by codepoint. | [ruling] (observed 2026-09-01) |
| T2 | `packages/client/src/localization/locales/fr.json` is vouvoiement with curly apostrophes and only ~1.4 % coverage. Copying strings out of it silently injects both a wrong register and a banned character. | [ruling] (locale file verified) |
| T3 | Editors that "smarten" quotes will convert `'` → `’` and `"` → `« »` on save. Disable smart punctuation for this branch. | [ruling] |
| T4 | Re-padding an existing Markdown table's untouched rows makes the real edit unreviewable. Pad only the rows you add, consistently with each other. | [ruling] (mirror cycle) |
| T5 | Commit content and the regenerated `manifest.json` **together**; a stale manifest fails hash validation at download time. | [ruling] (branch README) |
| T6 | The `docs-i18n` branch carrying `fr/` must be pushed **before** the Engine-side PR merges, or selecting Français fails with a clean 502. | [ruling] (PR #4191) |
| T7 | **Never run the Q7 vouvoiement scan through a JavaScript regex.** JS `\w` is ASCII-only, so it does not match `é`/`è`/`ç`. `/\b\w{3,}ez\b/` reports `Vérifiez` as the wrong word `rifiez` (breaking any whole-word exclusion list) and **misses `préférez` entirely** — a real residual at `chats/sending-and-streaming.md:56`. Python's `re` (Unicode `\w` by default) or `rg` handle all of these correctly. | [pack] (verified 2026-09-01 against Node and Python on the pack's own strings) |

### 8.3 Known pack residuals (documented, deliberately not fixed here)

These are real inconsistencies in the shipped pack. They are recorded so that a
future sweep can fix them as one intentional change, rather than being silently
patched — or, worse, being copied as precedent.

| # | Residual | Location | Disposition |
| --- | --- | --- | --- |
| **R1** | Curly apostrophes `’` (3), violating §4.1 | `agents/built-in-agents.md:159`, `:161` | leave for a future sweep |
| **R2** | Em dashes `—` in French prose (4), violating §4.7 | `agents/custom-agents.md:113` (1), `:114` (1); `data/where-data-is-stored.md:21` (**2** — a matched pair around "par exemple, ... lorebook") | leave for a future sweep (the instance in `lorebooks/entries.md:189` is inside an English code span and is correct) |
| **R3** | **placeholder → marqueur mismatch.** `media/image-providers.md:166` describes the byte-exact label **Upload a 1x1 placeholder when no reference image is provided** and then calls the same objects `marqueurs d'image de référence`; `:130`, `:138`, `:140`, `:183` use `marqueur` throughout — while `media/comfyui.md:55-59`, `game/ltx-2-3-storyboards.md:96-126` and `game/storyboard.md:266` call them `placeholders`, and `media/scene-video.md:38` calls them `balises de remplacement`. A reader following the cross-reference at `:140` sees three names for one thing. | `media/image-providers.md:166` (+ the files above) | **explicitly left for a future sweep** — recorded ledger ruling |
| **R4** | `package` vs `paquet` overlap for Marinara capability packages. `CONFIGURATION.md:22`/`FAQ.md:115` use `packages` (313 pack-wide), but at least **7 lines across 3 files** use `paquet` for the same objects: `TROUBLESHOOTING.md:86` (installed cards/calls with their own routes), `:88` (`data/capability-packages` migration), `:90` (catalogue downloads), `:338` (legacy packages pruned by the launcher), `:396` (a package re-exported with an empty capability list); `conversation/selfies.md:11` ("le paquet optionnel **Illustrator**"); `CONFIGURATION.md:65` ("anciens paquets tiers" = external extensions). Wider than first recorded. | as listed | leave; prefer `package` in new prose (§3.3). `paquet` stays correct for npm/OS/pnpm packages (`TROUBLESHOOTING.md:18`) |
| **R5** | **Vouvoiement residuals**, violating §1.3 — the clearest register regression in the pack: **28 vous-imperatives across 5 files**, plus **7 `vous`/`votre`/`vos` across 3 files**. Lines: `TROUBLESHOOTING.md:49`, `:243`, `:245`, `:266`, `:267`, `:273`, `:277` (17 imperatives, the worst cluster); `UPGRADING.md:186`, `:188`; `characters/galleries.md:73`, `:83`, `:85`, `:91`; `chats/sending-and-streaming.md:54`, `:56`; `agents/custom-agents.md:113`. Note `agents/custom-agents.md:113` carries both R2 and R5, i.e. that bullet block appears to predate the register pass. | as listed | leave for a future sweep; never use as precedent |
| **R6** | `liste déroulante` (1) where the pack's standing term is `menu déroulant` (91), violating §3.6 | `noodle/settings.md:65` | leave for a future sweep |
| **R7** | `build` agreed **masculine** once ("une installation et un build propres"), against the feminine agreement of §6.2 and both user-facing uses | `development/code-cleanup-audit.md:253` | leave for a future sweep; write `la build` in new prose |

---

## 9. Sources

- Shipped pack: `docs-i18n` branch, `fr/` — 125 Markdown files + `manifest.json`
  (working copy scanned: `scratchpad/wt-glossaries/fr/`).
- Pasta-Devs/Marinara-Engine PR **#4191** — "Translation approach" and
  "Validation done".
- `prd-notes-fr.md` — 2026-09-01 mirror-cycle terminology notes.
- `CONTRIBUTING.md:236` (`staging`) — French per-language conventions.
- `packages/client/src/localization/locales/fr.json` — UI coverage reality check.

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**description de personnage**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **tempérament**; a ruleset uses **ensemble de règles**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **actions légendaires**; triggered reactions use **réactions**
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

## September 2026 Decision-model and API catch-up

- Use **modèle de décision** for the concept and preserve the UI label **Decision model** with that gloss on first use.
- Use **énoncé de décision** for a statement sent to the model. An agent activation question and a statement inside its prompt are distinct: the former gates execution, the latter selects prompt text.
- Use **piste de blessures** for a ruleset wound track. Keep `levels`, `kinds`, damage kinds and ordinary numeric tracks distinct.
- Preserve the different no-answer fallbacks for agents, prompts, lorebooks and Smart response order. Preserve phase budgets, cache lifetimes, thresholds, request limits and hardware qualification without generalizing them.
- Preserve API identifiers, code examples, model names, URLs and English link fragments. Prompt examples and selectable example strings remain English, as in the source.
- API 1.16 state writes do not rewind; transient events can be lost. The translated contract retains these limitations and the historical combat proposal status; it does not claim a new validation run.

## Character Voice tab and built-file guard (2026-10-03)

Precedent from the #6999 / #7004 mirror (`characters/creating-and-editing-characters.md`, `media/tts-setup.md`, `home/professor-mari.md`):

- An AU (alternate universe) copy of a card is a **copie AU**, glossed once per file: "l'original d'une copie AU (univers alternatif)" (`characters/creating-and-editing-characters.md:117`, `media/tts-setup.md:78`). Before this, AU appeared only inside the code span `Modern AU version`.
- Marinara's built app files, the `dist` folders, are **les fichiers compilés de Marinara** (`home/professor-mari.md:51`). The adjective follows "L'application Marinara compilée" (`TROUBLESHOOTING.md:376`). It does not lift the §3.4 ban on `version compilée` for a build.
- **Preview** on the Character Editor's Voice tab is glossed **(écouter)** (`characters/creating-and-editing-characters.md:118`), the `ui/fr.json` wording for its key `settings.notifications.customSound.actions.preview`. The Text to Speech card's **Preview** (aperçu) gloss (`media/tts-setup.md:169`) uses the same key and was left unchanged. Take only the wording from `ui/fr.json`: it uses vouvoiement and curly apostrophes, so T2 applies to it too.
- The Voice section keeps the existing forms "le Text to Speech (synthèse vocale)" and **Phonetic name** (nom phonétique).

## Noodle automatic translation (2026-10-03)

Precedent from the #7023 mirror (`noodle/settings.md`, section `## Translation`):

- Translator defaults are **les réglages de traduction par défaut**; the chat button **Save translator defaults** is glossed **(enregistrer les réglages de traduction par défaut)**. `ui/fr.json` has no key for it, so the wording follows the §3.6 `réglages` row.
- **Translate posts automatically** is glossed **(traduire automatiquement les posts)**; **Translate** keeps the pack's **(traduire)** gloss (`chats/messages.md:15`, `integrations/message-translation.md:3`), and Noodle's **Translation** section keeps **(traduction)**.
- Target language stays **la langue cible** (`integrations/message-translation.md:30`). Refreshing the timeline stays **rafraîchir le fil**, the `noodle/settings.md` usage, not `actualiser`.

## Professor Mari, Search and interactive onboarding (2026-10-11)

Precedent from the #7382 / #7396 / #7372 / #7309 mirror (`home/professor-mari.md`, `settings/settings-overview.md`, `agents/memory.md`, the new `characters/interactive-onboarding.md`):

- **Search**, the `Cmd/Ctrl+K` search surface, stays an English feature name (§2.4). Like the source, prose leaves it unbolded. It takes no article (`dans Search`, `depuis Search`, `de Search`) and is glossed once per file as *la recherche de l'application*. Avoid pronouns that would give it a gender: write `Utiliser Search n'envoie aucune requête`.
- Prose "Mari" becomes **Professor Mari**, mirroring the English rename. Bold labels stay byte-exact, and their glosses keep the label's `Prof. Mari` form: **Ask Prof. Mari** (demander à Prof. Mari), **Continue with Prof. Mari** (continuer avec Prof. Mari), **Same as Prof. Mari** (la même connexion que Prof. Mari), **Ask Prof. Mari more…** (en demander plus à Prof. Mari). The chat widget preset **Prof. Mari** takes no gloss.
- The card Professor Mari shows after a change is **l'encart de modification**. It replaces the old **Keep/Restore** *encart de révision*. Glosses: **Undo** (annuler), **Turn on** (activer), **Show all** (tout afficher), **Technical details** (détails techniques), **Apply** (appliquer), **Don't apply** (ne pas appliquer), **Put back** (remettre en place), **Review** (examiner, the existing pack gloss). **Not saved**, **Undo until** and **Undo closed** are status strings (§5.8): they take no gloss, and the French sentence carries the meaning ("la date limite d'annulation, **Undo until**").
- The English now writes "permissions mode" as lowercase prose, which becomes **le mode de permissions**. The mode name **Manual** stays English (`en mode Manual`).
- A context handoff to Professor Mari is **le transfert** (`le même format de transfert`). Its chips stay **pastilles**: "pastilles **Aware of** (au courant de)".
- "fail closed" is **échouer par sécurité**, as in `development/frontend.md:394`. **Command Center** stays English, glossed *(centre de commandes)*.
- "omnibar slice 38a" follows the existing **tranche** precedent (`development/game-rulesets-and-sheets-implementation.md`): *la tranche 38a de l'omnibar*.
- Search and Professor Mari settings: **Search and Professor Mari settings** (réglages de Search et de Professor Mari), **Ask Professor Mari from Search** (demander à Professor Mari depuis Search), **Quick answers in Search** (réponses rapides dans Search), **Answer with** (répondre avec), **Wait after typing** (attendre après la saisie), **Enter sends to Professor Mari** (Enter envoie à Professor Mari), **Open** (ouvrir). In `settings/settings-overview.md`, a settings-group label already has a parenthetical list of its contents. Where one is needed, the French gloss opens that list followed by a colon: "**Quick answers** (réponses rapides : ...)", "**Around the app** (dans le reste de l'application : ...)". Setting names that the English writes inside those lists without bold stay English and unbolded.
- **Show "older messages not sent" note** keeps the straight ASCII quotes inside the bold. Its gloss is *(afficher la note "anciens messages non envoyés")*.
- Advanced Memory: "scene check" is **la vérification de scène**, and the old *vérification de fin de scène* form is gone. A re-scan is **la réanalyse**: **Re-scan scenes** (réanalyser les scènes), **Re-scan** (réanalyser). Scene starts are **les débuts de scène**, and a scene-break line is **une ligne de séparation de scène**. "Out-of-character" stays **hors personnage**. The new text uses *modèle auxiliaire* for the unbolded "Helper model".
- Interactive onboarding is **l'accueil interactif** (m.). This follows `home/tutorial.md:7`, which renders *onboarding* as *visite d'accueil* / *tutoriel d'accueil*. The guide's intro gives the English term once in parentheses, for search. Labels: **Onboarding** (accueil), **Interactive onboarding** (accueil interactif), **How onboarding works** (fonctionnement de l'accueil), **Onboarding Questions** (questions d'accueil), **Add Question** (ajouter une question), **Variable Name** (nom de variable), **Value** (valeur), **Help text for players** (texte d'aide pour les joueurs), **Allow own answer** (autoriser une réponse personnelle), **Write your own** (écrire ta propre réponse), **Multi-Select** (sélection multiple), **Available variables** (variables disponibles), **Rendered preview** (aperçu du rendu), **Persona & Characters** (persona et personnages), **Create your persona** (créer ton persona), **Create persona** (créer le persona). **Question (shown to user)** takes no gloss because it already has parentheses. **None** keeps the UI subtitle and adds the French after a comma: "**None** (Stay anonymous, rester anonyme)". The setup wizard here is *l'assistant de nouveau chat*.

## Game HUD sections and Advanced Memory setup (2026-10-14)

Precedent from the #7604 / #7595 mirror (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`):

- Game Mode logs (the **Logs** panel, combat logs) are **les journaux**, following **Logs** (journaux) in `game/dice-and-skill-checks.md` and *journal de combat* in `game/combat.md:79`. The §3.4 term **le log** stays reserved for the server log; do not sweep one into the other.
- The Session window's **Journal** tab is **l'onglet Journal** in prose, so it does not read as one of *les journaux* (table in `appearance/custom-css-themes.md`, "Habiller les messages, les champs de saisie et les contrôles du chat").
- Game dialogs (interrupt, end session, JSON repair, widget editors) are **les boîtes de dialogue**, the pack's term for modal dialogs; the narration box keeps *la boîte de dialogue Game*. Combat panels are **les panneaux de combat**, Game choices **les choix**, and the Inventory panel is **l'inventaire** in prose (the widget label **Inventory** stays English).
- Advanced Memory setup: context that is cut off is **coupé**; an excerpt stays **un extrait**; the recall pool is *les souvenirs qui peuvent être rappelés*. Percentages in `agents/memory.md` keep that file's unspaced form (`70%`, `10%`).

## Character recollections (2026-10-14)

Precedent from the #7605 mirror (`agents/memory.md`: the new section `### Souvenirs personnels des personnages` and the Setup priority sentence):

- A character recollection is **le souvenir personnel** (pl. *les souvenirs personnels*), always with *personnel*. Bare *souvenir* stays the generic Advanced Memory "memory" (*les souvenirs qui peuvent être rappelés*, **Access memories for this chat**), and the qualifier keeps the two apart. It also matches the "personal recollections" of the prompt line. Inside one bullet that has already named it, a back-reference may drop the qualifier (*un souvenir généré est réécrit*).
- The setting **Character recollections** is glossed once as *(souvenirs personnels des personnages)*. The section heading and the Setup link text use the same words.
- The translated heading follows the file's `<a id="fixing-memory-problems"></a>` pattern: `<a id="character-recollections"></a>`, a blank line, then `### Souvenirs personnels des personnages`. The English same-file link `(#character-recollections)` stays byte-identical and still resolves.
- The four-word copy check is described rather than named: a recollection *recopie quatre mots d'affilée* and *est écarté*. If a later source names it, call it **la vérification de recopie**, parallel to *la vérification de scène*.
- The prompt-line example `Kaito's personal recollections from this scene: *…*` stays an English code span.
- **Writing character recollections** (progress) and **Manually edited** (badge) are status strings: no gloss (§5.8), and the French sentence carries the meaning (*la progression s'affiche sous le nom **Writing character recollections***, *est marqué **Manually edited***). The new bare button **Prepare** is glossed *(préparer)*.
- Other renderings: "knowledge start" *le début de sa plage de connaissance*; "the Helper's room for the scene" *la place dont le modèle auxiliaire dispose pour la scène*; "recollection run" *le traitement des souvenirs personnels*; "out of date" *périmés*; "left out of prompts" *restent hors des prompts*; "never cut short" *jamais tronqué*; "the model is told to" *le modèle a pour consigne de* (guidance sense of `consigne`, §3.1).

## TTS emotion indicators (2026-10-17)

Precedent from the #7763 sync (`media/tts-setup.md`):

- **Roleplay speaker extractor** is glossed *(identification des locuteurs en Roleplay)*.
- **Enable emotion indicators** is glossed *(activer les indications d'émotion)*.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Connections redesign and HTML artifacts (2026-11-01)

Precedent from the #8464 / #8603 catch-up against Engine `staging` `6d96cf919` (16 docs; `connections/connecting-to-a-provider.md` and `connections/organizing-connections.md` rewritten, `/html` added to `chats/slash-commands.md` and `roleplay/getting-started.md`):

- An account is **le compte** (m.): "Un **compte**, c'est une clé, une identification ou une adresse pour un fournisseur d'IA" (`connections/connecting-to-a-provider.md:7`). **La connexion** (§3.3) stays wherever English still says "connection", now defined as "une clé API, un compte ou un point d'accès" (`FAQ.md:85`, `chats/chat-settings.md:133`, `home/welcome.md:55`). Where English now writes "service" instead of "provider", French writes **service** (`Choisis un service`, `le service **Claude (Subscription)**`); **le fournisseur** stays for "provider".
- A job is **la tâche** ("Choisir le modèle de chaque tâche"). The Jobs box is **l'encadré Jobs**, glossed once per file as **Jobs** (tâches) (`connections/connecting-to-a-provider.md:21`, `connections/decision-models.md:45`). Its rows are *les lignes* (*la ligne **Decision***); the gear on a row is *l'engrenage de la ligne*, and its inline settings *s'ouvrent sous la ligne* (`connections/decision-models.md:51`). Job-count labels follow: **Parallel jobs** (tâches en parallèle), **Max Parallel Agent Jobs** (nombre maximal de tâches d'agent en parallèle).
- **Main** stays English, glossed **Main** (principal) once per file (`connections/connecting-to-a-provider.md:21`, `chats/chat-settings.md:135`). In running prose it is unbolded, as in the source, masculine with a determiner (`un Main`, `mon Main`, `sans modèle Main`) and bare after a verb (`suit Main`, `utilise Main`). Labels: **Follow Main** (suivre Main), **Follows Main** (suit Main), **Make … my Main** (faire de … mon Main), **Make it my Main model** (en faire mon modèle Main).
- **Shuffle** stays English, glossed **Shuffle** (mélange) once per file (`connections/connecting-to-a-provider.md:78`, `chats/chat-settings.md:137`); `connections/organizing-connections.md:3` introduces it as "Shuffle (le mélange de modèles)". Like Search, it takes no article: **Add to Shuffle** (ajouter à Shuffle), **Remove from Shuffle** (retirer de Shuffle), `parmi ceux de Shuffle`. It retires **Random**, the *pool aléatoire* / *tirage aléatoire* wording and the Quick Connection Switcher, which English removed; do not bring them back into the connection docs. Unrelated *tirage aléatoire* uses (lorebooks, macros, **Random Pick**) and the server string **No connections are marked for the random pool** (`TROUBLESHOOTING.md:206`, still in the English source) are unaffected.
- Address and endpoint: the account field is **Address** (adresse). *L'URL de base* stays the concept and is tied to the label: "Le champ **Address** (aussi appelé URL de base)" (`connections/local-self-hosted.md:35`). **Base URL** (URL de base) stays where the source still shows it, and image connections show **Endpoint** (point d'accès) (`media/image-providers.md:9`, `:16`). Prose "endpoint" is **le point d'accès** (23 uses), now also the `connections/local-self-hosted.md` table header `| Serveur local | Point d'accès |` (was `URL de base`). The 9 older *point de terminaison* uses, including the gloss of **Treat as local/custom endpoint** (`connections/providers-reference.md:207`), were not swept this cycle; new prose uses *point d'accès*.
- Usage: the editor sections **Usage and balance** (utilisation et solde) and **Usage and limits** (utilisation et limites) say *utilisation*; the metered quantity stays *la consommation*: **Show usage** (afficher la consommation), **Show the usage meter on the card** (afficher l'indicateur de consommation sur la carte), **Add a usage-only key** (ajouter une clé réservée à la consommation) (`connections/providers-reference.md:99-101`).
- Other labels: **Add** (ajouter), **Add account** (ajouter un compte), **Connect** (connecter), **Done** (terminé), **Start chatting** (commencer à discuter), **Edit account** (modifier le compte), **Import account** (importer un compte), **Export all accounts** (exporter tous les comptes), **Search models and accounts** (rechercher des modèles et des comptes), **Model for** (modèle pour), **Model for this chat** (modèle pour ce chat), **Now** (actuel), **If it fails** (en cas d'échec), **Starred** (favoris), **Star** (étoiler), **Pictures & sound** (images et son), **Behind the scenes** (en coulisses), **Name (optional)** (nom, facultatif). Starred models are *les modèles favoris* (heading `## Modèles favoris`) or *étoilés*. A model picker is *le sélecteur*, and the package API heading is `### Sélecteur de connexion partagé` (`development/optional-agent-packages.md:27`). Add-account steps are *l'étape 1*, *2*, *3*. The account **Connect** (connecter) is a different control from the haptic panel's **Connect** (se connecter) (`integrations/haptic-feedback.md:46`).
- The Jobs-row values **Off** (désactivé) and **Follows Main** (suit Main) take a first-use gloss, following the option-value precedent in `connections/decision-models.md` (**Off** (désactivé)). Account and test states stay §5.8 status strings without a gloss: **Needs key**, **Connected**, **No key needed. Marinara uses the login on this computer.**
- An HTML artifact is **l'artefact** (m.): **HTML Artifacts** (artefacts HTML), the `ui/fr.json` wording of `roleplay.commands.html.label`. "In-world artifact" is *un artefact propre à l'univers de l'histoire* (`roleplay/getting-started.md:118`). The marker "used html command" stays an English quoted string (§5.9). This sense does not touch §3.4, where a compiled release artifact is **la build**.
- Anchors: translated headings that links target get an explicit `<a id>`, as elsewhere in the pack: `choosing-the-model-for-each-job` and `choosing-a-model-for-one-chat` (`connections/connecting-to-a-provider.md:44`, `:69`), and `artifacts-on-demand` before `## Artefacts à la demande` (`roleplay/getting-started.md:114`). `## Shuffle` stays English, so `#shuffle` resolves without one. The stale `<a id="the-random-pool-and-quick-connection-switcher">` is gone; as in English, `chats/chat-settings.md` now links `#shuffle` and `settings/settings-overview.md` links `connecting-to-a-provider.md#choosing-a-model-for-one-chat`.
- When the source deletes a label's first use, the §5.5 gloss moves to the new first use: **Connections** (Connexions) (`connections/providers-reference.md:238`), **Save** (enregistrer) and **Send Test Message** (envoyer un message de test) (`connections/subscription-clis.md:130`, `:142`). When the source adds an earlier use, the gloss moves up: **Thinking** (raisonnement) (`connections/decision-models.md:51`).
- `ui/fr.json` has no value yet for any `connections.defaults.*`, `connections.add.*`, `connections.switcher.*`, `connections.picker.*`, `connections.usage.*` or `connections.accounts.*` key, so the Connections glosses above were coined for the docs. Only **Main** (*Principal*), **Model for this chat** (*Modèle pour ce chat*), **Pictures & sound** (*Images et son*), **Connect** (*Connecter*) and **Done** (*Terminé*) match wording `ui/fr.json` already uses for other keys. **Behind the scenes** (en coulisses) differs from *Dans les coulisses*, the value of the unrelated `chat.settingsProfile.builder.group.behind`. Recheck these glosses when the UI pack ships the keys, and apply T2 to anything taken from it.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Precedent from the #8654 / #8657 / #8646 catch-up against Engine `staging` `7450d4e70` (`characters/sprites.md`, `agents/avatars.md`, `agents/built-in-agents.md`, `chats/settings-profiles.md`):

- Faceted sprite names (`characters/sprites.md:52`): the extra words are *d'autres mots après l'expression*, *le plus important en premier*; outfit is **la tenue**, condition **l'état du personnage**; the full faceted name is **le nom complet** (`happy_pajamas`), and `_01` is *un nombre final*. The fallback reads *c'est le dernier mot qui est retiré en premier*. English names no "facet", so no noun was coined.
- Rigged is **doté d'un squelette d'animation** (`agents/avatars.md:105`, `:128`; `agents/built-in-agents.md:357`); heading `## Avatars GLB et FBX : modèles avec squelette d'animation`. A rig is **le squelette** (*les squelettes de Mixamo, Unity...*), "rig the model with Mixamo" is *crée le squelette du modèle avec Mixamo*, and bones stay **les os** (*os du corps*), *reconnus d'après leur nom*. This continues the file's avoidance of the loanword (*structures d'animation* for MMD rigs, *prépare l'image pour l'animation*); do not introduce *riggé*.
- **A-pose** follows the T-pose precedent (`agents/avatars.md:150`): *en A-pose (bras écartés en oblique vers le bas)*. Facing away is *vus de dos*; made in centimetres *créés en centimètres*.
- Blend shapes stay English, **les blend shapes**, and English's parenthetical becomes *(clés de forme ou morph targets)*, reusing the file's *clé de forme (shape key)* (`agents/avatars.md:298`); the phrasing avoids any gender agreement. An open jaw is *une mâchoire ouverte*; talking nods *les hochements de tête pendant la parole*; embedded *intégré*.
- **GLB or FBX model** (modèle GLB ou FBX) and **Import GLB or FBX** (importer un fichier GLB ou FBX, after **Import PMX or ZIP**) are coined: `ui/fr.json` has no value for `avatars.setup.kind.glbFbx`, `avatars.glbFbx.title` or `avatars.glbFbx.import`. Recheck them when it does. **Faces and mouth shapes** keeps its earlier gloss in the file and stays bare in the new section.
- The FBX exporter options **Embed Media** (intégrer les médias) and **Embed Textures** (intégrer les textures) are third-party 3D-app labels, glossed like the file's Blender labels (**Get Extensions** (obtenir des extensions)). No `ui/fr.json` key will exist for them.
- Profile builder (`chats/settings-profiles.md:49-51`): a slot stays **l'emplacement**, a field **le champ** (*un champ qui n'accepte qu'un élément*), a library sidebar **une barre latérale de bibliothèque**; multi-select is *maintiens Ctrl (Command sur macOS) pour choisir plusieurs éléments*, and the phone's are *les contrôles de sélection*. **Tools** (outils) is the `ui/fr.json` value of `chat.settingsProfile.builder.slot.tool`. **Clear selection** (effacer la sélection) and **None** (aucun) borrow the wording of other keys (`ui.panels.backgroundpicker.clearSelection`, `avatars.vrm.expressions.none`) because `chat.settingsProfile.builder.clear` and `chat.settingsProfile.builder.none` have no value yet; recheck them.
- Anchor: `<a id="glb-and-fbx-avatars-rigged-models"></a>` before the new heading (`agents/avatars.md:124`), linked as *[Avatars GLB et FBX]* from the VRM section and the export checklist.

## Embedding test, scoped regex in favorite layouts and Termux upgrade (2026-11-02, #8681)

Precedent from the #8681 catch-up against Engine `staging` `db2d6ead7` (`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`, `extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`):

- Renamed connection-editor labels follow the current English UI. **Embedding provider** (fournisseur d'embeddings) replaces **Embedding Connection** (`lorebooks/semantic-search.md:21`), **Same as this provider** (comme ce fournisseur) replaces **Same as this connection** (`:33`), and **Built-in model** (modèle intégré, the `connections/connecting-to-a-provider.md:13` gloss) replaces **Local Model (sidecar)** (`:39`). **Semantic search (embeddings)** keeps the file's gloss (recherche sémantique), and the heading is now `## Le panneau Semantic search (embeddings)` (`:55`). `ui/fr.json` still has the pre-rename strings *Connexion d'embedding* and *Comme cette connexion* for `ui.connections.connectioneditor.embeddingConnection` and `.sameAsThisConnection`, so these two glosses were coined from the current label; recheck them when the UI pack catches up. When a sentence needs an article before the bold label, a carrier noun avoids choosing a gender (§6.7): *d'un réglage **Embedding provider*** (`:84`), *son menu **Embedding provider*** (`:104`).
- The connection-editor path is **Advanced** (avancé), then **More** (plus) (`lorebooks/semantic-search.md:27`). `connections.editor.section.advanced` and `connections.editor.more` have no `ui/fr.json` value yet. The wording borrows *Avancé* (`settings.tabs.advanced.label`) and *Plus* (`navigation.topbar.more`); recheck.
- **Test embedding** (tester l'embedding) is coined, because `connections.embeddingTest.button` has no value yet (`lorebooks/semantic-search.md:31`). "Embeds a short sample text" is *calcule l'embedding d'un court texte d'exemple*, after the file's *calcule l'embedding des messages récents*. The result "1536 dimensions" is a quoted English UI string (§5.9), not reformatted per §4.8.
- Scoped regex: **Use preset default** (utiliser la valeur par défaut du preset) is the `ui/fr.json` value of `chat.settings.regex.usePreset` (`chats/chat-settings.md:116`, `extending/regex-scripts.md:152`). **Scoped regex default** keeps the `prompts/presets.md:53` gloss (mode par défaut des regex à portée limitée). In prose the per-chat setting is the unbolded English name: *le mode Scoped Regex Scripts* (du chat). Do not take *Scripts regex ciblés* from `ui/fr.json`, which would split the pack's *à portée limitée*. A script's own switch is *l'interrupteur*, which *appartient au script lui-même*. "Overrides" is *prend le pas sur ce réglage*, the pack's priority wording. On its first use in `extending/regex-scripts.md`, **Reset View** takes the `game/getting-started.md` gloss (réinitialiser la vue). The favorite layout star is *l'étoile de disposition favorite* (`chats/chat-settings.md:23`). English's parenthetical "(see [...])" becomes a separate *Voir [...]* sentence, which avoids two parentheticals in a row.
- Termux: "upgrades all Termux packages" is *met à jour tous les paquets Termux* (`installation/android-termux.md:38`). This keeps the pack's *mettre à jour* for "upgrade" (`:44`) and `paquet` for OS packages (§3.3). "Upgrading only some packages" is *la mise à jour d'une partie seulement des paquets*, libraries are *les bibliothèques* (§3.7), a configuration file is *un fichier de configuration*, and "press Enter" is *appuie sur Enter* (`home/professor-mari.md:13`).
- `TROUBLESHOOTING.md`: the new heading keeps the error string, `### Termux : CANNOT LINK EXECUTABLE "node"` (`:30`). **Could not verify that this Marinara Android build can safely read your stored data** is a status string without a gloss (§5.8). **Install / Start Marinara** takes the `installation/android-termux.md:19` gloss (installer / démarrer Marinara) at its new first use (`:40`). The file's later uses stay bare.
- Anchors: the new English links target headings this pack translates. `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` now precedes `### Le réglage Scoped Regex Scripts, chat par chat` (`extending/regex-scripts.md:142`), and `<a id="choosing-the-default-profile"></a>` precedes `## Choisir le profil par défaut` (`chats/settings-profiles.md:102`). No link targets the new TROUBLESHOOTING heading by fragment, so it has no anchor.
- Found but not fixed, because the English source of that line did not change: `installation/android-termux.md:82` links `../TROUBLESHOOTING.md#android-localhost-opens-the-login-page-or-returns-401503`, but the translated heading `### Android localhost ouvre la page de connexion ou renvoie 401/503` (`TROUBLESHOOTING.md:415`) has no `<a id>`. Add one in a later sweep.

## GPT Image 2.6 and animated GIFs (2026-11-05)

Precedent from the #8872 mirror (`media/image-providers.md`, `development/optional-agent-packages.md`):

- **Image quality** is glossed *(qualité d'image)*, the `ui/fr.json` value of `ui.connections.connectioneditor.gptImageQuality`. Its option value **Max** stays bare, as in `prompts/generation-parameters.md:40`.
- A GIF frame is **une image** (*9 images de 200 ms*, *Durée d'une image*), after *première image* and *Images par seconde*; the frames table row is *Images du GIF*, so it does not read as *Images envoyées*. A still is **une image fixe**, as in **Still images** (images fixes).
- `0.66 MP` becomes *0,66 mégapixel*: comma per §4.9, unit spelled out as in `characters/galleries.md:91`, singular below 2. It also avoids `MP`, which the pack uses for magic points.
- Engine error strings stay English in straight quotes without a gloss (§5.9). "Soft seam" keeps *interface souple*.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed *(en-têtes de requête personnalisés)*, coined from pack vocabulary (*en-têtes* in `REMOTE_ACCESS.md:175`, *requête* for HTTP requests per §3.1, *personnalisé* in `media/comfyui.md:19`), not from `ui/fr.json` (§5.12). **Video defaults** (réglages vidéo par défaut) and **Test video** (tester la vidéo) keep the `media/scene-video.md` glosses; **API key** takes *(clé API)* at its first bold use (`media/comfyui.md:31`).
- The heading is `## Utiliser un proxy avec authentification` (`media/comfyui.md:27`), which echoes the Troubleshooting row's *sans authentification*. `<a id="use-an-authenticated-proxy"></a>` and a blank line sit above it; the line-18 link and the new Troubleshooting row both target it.
- A proxy auth token is **le jeton** (*vérifie un jeton*, *Le jeton est enregistré sur le compte*), like the OAuth *jeton d'accès* (§3.1); the LLM-token ban stays. Credentials are plural **les identifiants**, because the singular *identifiant* means an ID in this file (**RunPod endpoint ID**). "Has no login" is *n'a pas de système d'identification*, so it cannot be read as a Marinara *connexion*. A proxy "in front of" ComfyUI is *placé devant ComfyUI*.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- New glosses, lowercase (§5.3) and drawn from the pack rather than `fr.json` (§5.12): **Apply to** *(appliquer à)*, as in `characters/sprites.md:94`; **In use:** (en cours d'utilisation), glossed like **Map position:** (position sur la carte) in `game/map-time-weather.md:26`; **This chat** (ce chat); **All chats (default)** (tous les chats, par défaut); **From** (depuis); **Default** (par défaut); **Use default** (utiliser le dossier par défaut); **Unlink from** (dissocier de); **Default music folder on this device** (dossier de musique par défaut sur cet appareil); **Reinstall** (réinstaller), behind the carrier *Le bouton*. `ui/fr.json` has none of the new keys yet; recheck these coined glosses when the UI translations ship.
- **Music folder on this device** (dossier de musique sur cet appareil) and **Choose Folder** (choisir un dossier) keep their earlier glosses, now at step 3 of the new section. The statuses **Needs reinstall** and **Not set up** stay bare (§5.8).
- The heading is `### Utiliser un autre dossier pour un chat ou un personnage`, infinitive like `## Utiliser tes propres fichiers de musique`, with `<a id="use-a-different-folder-for-a-chat-or-character"></a>` and a blank line above it; the `game/game-assets.md` link uses it as link text.
- Terms: **chat de groupe**, **branche**, **profils de réglages**, **exports de chat** and **exports d'agent**, **environnement d'exécution** for the runtime, **paquets Python**. A chat *plays* a folder with **lire**: *le dossier que lit le chat*, *Un chat lit le mauvais dossier*, *est lu*. A story gets *sa propre bande-son*. A typed path is *un chemin de dossier saisi (à la main)*, and step 2 says *choisis où enregistrer le dossier*.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- New glosses, lowercase (§5.3): the tooltip **Open character card** takes *(**Open character card**, ouvrir la fiche de personnage)*, the comma pattern of the other tooltips in the same table (**Remove from chat**, retirer du chat), with the pack term *fiche de personnage* (§6.9); `ui/fr.json` happens to say the same. **Game Assets Music Folder** is glossed *(dossier de musique des ressources de jeu)*, after **Use Game Assets music folder** (utiliser le dossier de musique des ressources de jeu) in `media/music.md:91`, not `ui/fr.json`'s *Dossier de musique des Game Assets* (§5.12). The English capitalises it like the add-agent setup string (`ui.chat.musicdjsetupfields.gameAssetsMusicFolder`), while Chat Settings shows the field as **Game Assets music folder**, the bare label at `:93`; keep the English casing of each.
- **Add Character** (ajouter un personnage) and **On this device** (sur cet appareil) keep their earlier first-use glosses (`chats/group-chats.md:26`, `media/tts-setup.md:17`); the new uses are later mentions or unchanged.
- Terms: the Chat Settings drawer is *le panneau **Chat Settings*** when it is the subject (*Le panneau **Chat Settings** se ferme*); picker rows already in the chat are *cochés*; a group member is *un membre*. A chat *plays from* Game Assets with **lire** (*Quand un chat lit la musique de Game Assets*); *of its own* is *son propre dossier*, not the ambiguous *dossier propre*. The **This chat** option is *l'option **This chat***, which *affiche aussi le champ* (§6.7), so *Laisse le champ vide* has an antecedent. A voice server on the reader's machine or network is *un serveur vocal sur ton ordinateur ou ton réseau privé*.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`, #8954; `development/optional-agent-packages.md`, #8951), against Engine `dd85f7b40d`:

- New terms, coined because the pack had no earlier use: the **hosts file** is *le fichier hosts*, the system file's name left bare, not a code span, as in the English; **DNS servers** are *les serveurs DNS*, which Marinara *interroge directement*; "in the hosts file or DNS" is *dans le fichier hosts ou dans le DNS*. "Names that only your local network knows" is *les noms que seul ton réseau local connaît*, and "short names without a domain other than `localhost`" is *les noms courts sans domaine autres que `localhost`*. This is not the `TRUSTED_HOSTS` row's *noms LAN à étiquette unique* (`CONFIGURATION.md:85`), because the English wording differs there too.
- `$PREFIX/etc/resolv.conf` stays a code span: *les serveurs DNS sont ceux de `$PREFIX/etc/resolv.conf` : `8.8.8.8` et `8.8.4.4` de Google, sauf si tu modifies ce fichier* (`CONFIGURATION.md:220`). Termux keeps *Sur Termux* (`:252`). The outbound proxy link text is *proxy sortant*, after `### Proxy HTTP sortant` (`:408`), and the link keeps `#outbound-http-proxy`, which already has an `<a id>`. In the `MARINARA_NOTICES_URL` row (`:324`), "Its host" is *L'hôte de cette URL*, because *Son hôte* could point back to the file of the previous sentence.
- The heading is `### Capability API 1.817 : signaler à un package qu'une branche de chat a été créée` (`development/optional-agent-packages.md:1333`), with `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>` and a blank line above it, like its 1.814 to 1.816 siblings. No guide links it yet. "A chat is branched" is *une branche de chat est créée*, after *créer une branche* in `chats/branches.md`. Do not use *brancher*, which means "to plug in". The branch route is *la route des branches*, after *la route des ressources*; snapshots are *instantanés* (§3.4); "awaits it once" is *l'appelle une fois et attend son résultat*; "logged and ignored" keeps *journalisés et ignorés* (`:1213`); "soft seam" keeps *interface souple*; "must still cope when it is missing" is *doit donc aussi fonctionner sans cet appel*.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (éditeur d'interface), **Whole app** as (toute l'application) and **Choose what to change…** as (choisir quoi modifier); the heading is "Arrière-plan de l'application et Accent Color". The sentence introducing the list keeps a plain ASCII space before the colon ("dans **App Style** :").

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (alternatives des champs de la fiche) at its first bold use in `creating-and-editing-characters.md` and again in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives** (réglages du chat → alternatives des champs de la fiche) pair. The first rule never names the label; it writes **Chat Settings** bare. **Original** is glossed (original) once, in the paragraph, because it is a picker row and not a word the surrounding French carries.
- Step 2's example title, **Backstory alternative 1**, is the app's own string: `ui/fr.json` `ui.cardFields.alternativeTitle` is **Alternative {{index}} de {{field}}** and `chat.settings.inlineEditor.fields.backstory` is Passé, hence (alternative 1 du passé). *Optional* opens the step as **Facultatif :** with the pack's ASCII space before the colon (`agents/custom-agents.md:184`).
- *Up to 60 characters* is **au plus 60 caractères**, the pack's form for a cap (`extending/writing-story-scripts.md:139` **Au plus 12**); *saisis un nom* keeps the file's **Saisis un nom** from step 3 of "Create a character" (`:9`). *Leave the name empty to keep the numbered title* is **Laisse le nom vide pour garder le titre numéroté**, with **laisser … pour** as in the **Voice** bullet's *Laisse le champ vide pour utiliser…* (`:147`).
- *Pick* is **Choisis**, as in the section's other steps; *the choice applies from the next reply* is **le choix s'applique dès la prochaine réponse**. *Is masked* takes **masquée**, the pack's word for a hidden panel (`chats/chat-settings.md:17` **Elle reste masquée**), and *when nothing in the chat has alternatives* keeps **rien dans le chat n'a d'alternatives** so the negation stays in one clause.
- The **Card Field Alternatives** label is *les alternatives des champs de la fiche*: **fiche** is the pack's term for a character card (§6.9), and the section lists character and persona fields, which the same word covers.
- In the personas bullet, *name each alternative* is **nommer chaque alternative** and *switch between them* is **passer de l'une à l'autre**; the path is **Chat Settings → Card Field Alternatives** (réglages du chat → alternatives des champs de la fiche), one gloss pair for the whole bold span.

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page reuses the shipped Game Mode vocabulary rather than coining: *ruleset* **l'ensemble de règles**, *sheet* **la fiche**, *check* **le test**, *skill* **la compétence**, *difficulty* **la difficulté**, *turn* **le tour**, *swipe* **le swipe** (glossed *(une réponse alternative)*, as `chats/branches.md` has it), *branch* **la branche**. *Dice card* is **la carte de dés** (`game/dice-and-skill-checks.md`); *tracker panel* keeps **Tracker Panel**, the label `roleplay/hud-and-trackers.md` uses; *pool* is **la réserve** for a sheet resource, which is also what `game/rulesets.md` calls it.
- Its labels use the pack's gloss form (English bold, French in parentheses, plain ASCII space before the colon): **Ruleset** *(ensemble de règles)*, **blank sheet** *(fiche vierge)*, **Build sheet** *(créer la fiche)*, **Open sheet** *(ouvrir la fiche)*, **Remove sheet** *(retirer la fiche)*, **Add missing sheets** *(ajouter les fiches manquantes)*, **No sheet:** *(aucune fiche)*, **Give Mira a sheet** *(donner une fiche à Mira)*, **Edit ruleset sheet** *(modifier la fiche de l'ensemble de règles)*, **Save sheet** *(enregistrer la fiche)*, **Rest** *(repos)*. **Add missing sheets** runs bare after the first gloss.
- **None** in the picker is *(aucun)*, matching `roleplay/scenes.md`'s **None** (aucun); the UI string `chat.settings.ruleset.none` says **Aucun** for a bare list entry. **Success** and **Failure** are glossed *(réussite)* and *(échec)*.
- *Impersonate* stays English, glossed *(incarner)* at its one mention, after the UI string `settings.quickReplies.impersonate.label` (**Incarner**); *Connection* keeps **Connection** *(connexion)* as in `chats/chat-settings.md`. A *multiplayer room* is **un salon multijoueur**, the pack's form.
- UI cross-references quote the pack's own translated label in straight double quotes and point with **→**: `chat.settings.ruleset.removeMessage` says "Ajouter les fiches manquantes" and `Réglages du chat → Ensemble de règles`. Curly quotes and guillemets stay out of these strings. Key names remain English.
- `game/rulesets.md` gains the Roleplay link after the two source bullets and, with it, `<a id="get-a-ruleset"></a>` above **Obtenir un ensemble de règles**: the new page links `#get-a-ruleset`, and a translated heading yields no English slug.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, **Les trois couleurs** : la phrase disant que le curseur *remplace* la transparence enregistrée est remplacée. The verb is **mettre à l'échelle**: "Ce curseur met à l'échelle la transparence enregistrée dans la couleur de la bulle de message". *Alpha* is **l'alpha**, kept Latin inside the code spans. *Fill* is **le remplissage**, after `appearance/custom-css-themes.md`'s **Background Color** remplit; *chat widget* is **le widget du chat** (lowercase gloss form, like **Chat widget style** (style des widgets du chat)). The new paragraph reuses the pack's **Apply preset colors** (appliquer les couleurs du preset) gloss in lowercase and then runs the label bare. The post-colon space stays a plain ASCII space, per the pack's typography rule.

### 2026-11-19: Connections and Public Face

- **Voice settings** (réglages de la voix), in `fr/conversation/calls.md`.
- **Who speaks** (qui parle), in `fr/conversation/calls.md`.
- **Public Face** (image publique), in `fr/characters/creating-and-editing-characters.md`.
- **Others' Public Faces** (images publiques des autres), in `fr/chats/group-chats.md`.
- **Send Public Faces** (envoyer les images publiques), in `fr/chats/guided-and-impersonate.md`.
- 2026-11-24, ntfy push notifications in `fr/settings/settings-overview.md`: *push notification* is **la notification push** (`push` invariable), glossed **Push notifications (ntfy)** (notifications push); the ntfy *topic* is **le sujet** (**Topic** (sujet), **New topic** (nouveau sujet)); ntfy stays lowercase Latin with no article (`via ntfy`, `l'application ntfy`, `serveur ntfy`); the admin secret keeps the pack-wide **secret d'administration**.
- 2026-11-24, Jobs page (#9760): the Jobs box is gone. The panel's summary is **le récapitulatif Jobs** (not *résumé*, which is Chat Summary's word) and the page is **la page Jobs**, glossed **Jobs** (tâches) once per file; new glosses **All jobs** (toutes les tâches), **Own model** (modèle dédié), **Follow Agents** (suivre Agents), **Saved** (enregistrés), **Browse all N models** (parcourir les N modèles), **All** (tous), **Sort: Custom** (tri : personnalisé); **Low balance** and **No credit left** stay bare status strings (§5.8).

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** **Steps** (étapes) and **Prompt guidance** (guidage du prompt) are glossed like the file's **Prompt prefix** (préfixe de prompt), after `ui/fr.json`. The empty fields show the placeholder *Automatic (23)*, which `ui/fr.json` renders *Automatique (23)*; the new paragraph keeps the English label (§5) and writes **Automatic** (automatique), although the transparent-background options in the same file render **Automatique**; the defaults-table cell is plain **Automatique**. *Guidance* in prose is **le guidage**; decimals take a comma (**5,5**) while model names keep **V4.5**. **Style fidelity (V4.5 only)** runs bare because the sentence names **la fidélité au style**. NovelAI's currency **Anlas** stays Latin (5 Anlas par image).

## v2.5.3 catch-up (2026-11-28, Engine `staging` `f9fdcdb48d`)

Precedents from the 3e8a0f5687 → f9fdcdb48d sync (13 guides):

- Otome Hearth (`agents/built-in-agents.md`): love interests are **les prétendants**; Starlight stays Latin behind a carrier noun, *la monnaie Starlight* (§6.7). **Lines & Veils** is glossed *(lignes et voiles)*, the French tabletop-safety form, and **Remind Me** *(rappelle-moi)*. Saucelings: the caretaker is *le gardien*; tabs **Nook** *(coin douillet)* and **Menagerie** *(ménagerie)* are glossed, **Journal** and **Album** run bare. Conversation games: **Chat Settings → Agents → Commands** *(réglages du chat → Agents → commandes)*; "Installing it needs a restart. Removing it does not." is *Son installation demande un redémarrage, pas sa désinstallation.*
- Agent guides (`agents/agents-overview.md`): **Read how this agent works** takes the `ui/fr.json` wording *(lire le fonctionnement de cet agent)*; **View source** *(voir la source)*, **Show older versions** *(afficher les versions plus anciennes)*, **Show fewer versions** *(afficher moins de versions)* are coined. The new section is the first use of **What's new**, so its gloss moved up and the update-window step runs it bare (§5.5).
- Professor Mari floating window (`home/professor-mari.md`): **Float Prof. Mari** *(faire flotter Prof. Mari)*, **Dock Prof. Mari back** *(réancrer Prof. Mari)*, **Back to Search** *(retour à Search, the `ui/fr.json` value)*. Picture-in-picture is *le bouton image dans l'image*; docking is **ancrer**, the editor companion *la compagne de l'éditeur*. Where English writes bare "Mari" (*A floating Mari*), French keeps *Mari*. Floating panels (`settings/settings-overview.md`): **Float Settings** *(faire flotter Settings)*, like *(faire flotter Characters)*; the *phone layout* is *la mise en page mobile*, as in `agents/noodle.md` (not *disposition téléphone*); *Esc stays with the field* is *Esc s'applique au champ*. "Workspace mode" is **le mode Workspace** (*En mode Workspace*), the mode name kept English like **Manual**.
- Ruleset sheet ranks (`extending/ruleset-sheets.md`, `roleplay/rulesets.md`, `appearance/custom-css-themes.md`): check value is **la valeur de test**; a proficiency tier **le niveau (de maîtrise)**, after `extending/ruleset-catalogs.md`; a roll-under is *un jet sous la valeur*; trained saves are *sauvegardes entraînées*. A stat in the CSS table is **la caractéristique** (the `roleplay/rulesets.md` builder word), and conditions are *les états (conditions)* after `extending/ruleset-sheets.md:54`. The heading is `## Habiller les fiches de personnage`, after the file's other *Habiller …* headings; the table header is *Attributs de données*.
- Image editing (`media/image-providers.md`): glosses follow `ui/fr.json` — **Edit image** *(modifier l'image)*, **Edit avatar** *(modifier l'avatar)*, **Apply edit** *(appliquer la modification)*, **Inpaint image** *(retoucher par inpainting)*, **Noise** *(bruit)*, **Reuse original seed** *(réutiliser la graine d'origine)*, **Use as avatar** *(utiliser comme avatar)*; **Strength** is *(intensité)*, the `ui.chat.imageregeneratepanel.strength` value, behind the carrier *la valeur*. "Native NovelAI" is *NovelAI natif*; a painted mask stays *le masque peint* (`media/scene-backgrounds.md`).
- Network folders (`TROUBLESHOOTING.md`, `CONFIGURATION.md`): a network share is **le partage réseau**, the home folder **le dossier personnel** (as in `data/importing-from-sillytavern.md`). Labels stay English: **Browse** *(parcourir)*, **SillyTavern folder path** *(chemin du dossier SillyTavern)*; `data/importing-from-sillytavern.md:49` (**Chemin du dossier SillyTavern**) and `:76` (**Parcourir**) still show French bold labels and were not swept. New anchors: `<a id="cannot-access-a-network-or-external-folder"></a>` above `### Impossible d'accéder à un dossier réseau ou externe`, and `<a id="storage"></a>` above `## Stockage`, which the new Troubleshooting entry links.
- Character Tracker portraits (`roleplay/hud-and-trackers.md`): **Revert to card portrait** *(revenir au portrait de la fiche)*, **Rewrite portrait prompts with AI** *(réécrire les prompts de portrait avec l'IA)*; the new paragraph is now the first use of **Use expression sprites for tracker portraits**, so the gloss moved up from the settings table.

These are translation choices, not a new native-reader review.

## Security follow-ups (2026-11-28, #9918, #9920, #9924)

Precedents from the sync of `REMOTE_ACCESS.md`, `CONFIGURATION.md`, `TROUBLESHOOTING.md`, `data/backup-and-restore.md`, `extending/custom-tools.md` and `home/professor-mari.md` against Engine `4aee33b507` (manifest source commit stays `f9fdcdb48d`):

- The new heading is `### Ajouter un en-tête de transmission`, an infinitive like `### Définir le secret d'administration dans .env`, under `<a id="add-a-forwarding-header"></a>`; *forwarding header* stays **l'en-tête de transmission**, as the file already had it. The English now links three translated headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` were added above them.
- *This computer's own name* is **le nom propre de cet ordinateur**; *single-label names* are **les noms en un seul mot** in `REMOTE_ACCESS.md` and `TROUBLESHOOTING.md` and **à étiquette unique** in `CONFIGURATION.md`, each after its own file; *the address bar* is **la barre d'adresse**. The new Troubleshooting causes are French (**Connexion demandée sur un nom local.**, **Trop de secrets d'administration erronés.**). **These can open Marinara without a password:** and **429 Too Many Requests** stay bare (§5.8).
- Install-only settings reuse the shipped glosses; **Permissions mode** is *(mode de permissions)*, the pack's majority form.
- A *secret token* in a webhook address is **un jeton secret**: an auth token is one of `jeton`'s sanctioned senses (§3.1 token row), unlike an LLM token. *Dependency patches* are **correctifs de dépendances**; *symbolic links* **liens symboliques**; *background jobs* „les tâches qu'une commande laisse tourner en arrière-plan“.

These are translation choices, not a new native-reader review.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

Precedents from the sync of `prompts/macros.md` and `chats/group-chats.md` against Engine `ef8c52e6bd` (manifest source commit stays `f9fdcdb48d`):

- The new heading is `### Faire référence à une autre fiche par son identifiant`, an infinitive, under `<a id="reference-another-card-by-its-id"></a>`; the macro table and `chats/group-chats.md` link it with that text. The file's prose keeps **l'identifiant** for a card ID, and *a reference* is **une référence**.
- A *field word* is **un mot de champ**; the *card ID macro* is **la macro d'identifiant de fiche**. A *turn* in an Individual group is **le tour**; *knowledge range* is **la plage de connaissance** (`agents/memory.md`). *RPG attributes* are **les attributs RPG** (`characters/personas.md`) and *tracker defaults* **les valeurs par défaut des trackers**. *Character tags* are **tags de personnage** (§3.1) and the `<Bob>` wrapper takes **balises** (markup sense).
- About Me, Convo Behavior, Creator, Version and Tags stay English, like the file's other card field names.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the sync of `agents/hierarchical-maps.md`, `chats/chat-settings.md` and `development/frontend.md` against Engine `4fde7f0e34`, and of `media/tts-setup.md` against `3b0b4a2342`:

- New anchors: `<a id="which-location-text-the-model-reads"></a>` above `### Les textes de lieu que lit le modèle` and `<a id="choose-a-destination-and-how-to-travel"></a>` above `### Choisir une destination et un mode de voyage`, which the awareness-summary bullet and step 4 of the Story location steps link; `<a id="panel-system-componentspanels"></a>` above `` ### Système de panneaux (`components/panels/`) `` in `development/frontend.md`, the target of the Panels bullet's link. The renamed Troubleshooting entries (`### Le voyage en attente affiche Needs review`, `### Le voyage étape par étape n'avance pas`, `### Un lieu affiche No available route from here`) and `## Trouver un réglage` / `## Garder des sections dans Quick Access` are not linked and carry none.
- World Maps labels are package strings with no `ui/fr.json` key; the coined glosses are lowercase (§5.3): **Step by step** (étape par étape), **Travel now** (voyager maintenant), **Shortest route** (itinéraire le plus court), **Next stop** (prochaine étape) behind *la mention*, **Replace move** (remplacer le déplacement), **Show in bar** (afficher dans la barre) with **As much as fits** (autant que possible), **Current place only** (lieu actuel seulement), **Current and two above** (lieu actuel et deux niveaux au-dessus) and **Full path** (chemin complet), and **Leave** (sortir), **Nearby** (à proximité); **Enter** runs bare there, because the **Hierarchy** bullet already glosses it (entrer). **No available route from here** is a status string (§5.8). **Talk to Party** (parler à l'équipe) and **Talk to GM** (parler au GM) copy `game/getting-started.md`.
- Glosses on a new first use (§5.5): **Story location** (lieu de l'histoire) moved from the Roleplay travel section to `### Choisir une destination et un mode de voyage` (`agents/hierarchical-maps.md:244`), and **Needs review** (à vérifier) sits on its new first use (`:255`).
- Terms: a *stop* is **une étape**, *queued travel* **le voyage en attente** (*la mise en attente*), *step-by-step travel* **le voyage étape par étape**. The location control is **la barre Story location**, replacing **le contrôle**; the map stays **la Story map**, **la carte de l'histoire** in prose. The phone's map pin and the section pin are both **l'épingle**.
- The new field table glosses **Public description** (description publique) and **Private model memory** (mémoire privée pour le modèle) with the file's prose words. **Awareness summary** (résumé de connaissance) is new: the old *résumé de ce dont le modèle doit avoir conscience* said the model reads the field, which the English now denies. It wants a native check.
- Chat Settings: **Search settings…** (rechercher dans les réglages) is `settings.common.search` in lowercase; **Pin Translation to Quick Access** (épingler Translation dans l'accès rapide) keeps the section name English and takes *accès rapide* from `settings.common.quickAccess`; **Edit** (modifier), **Done** (terminé). Quick Access runs bare and masculine in prose (*Quick Access est enregistré*).
- Top bar (`development/frontend.md`): the *Home browser* is **le navigateur Home**, as in `development/optional-agent-packages.md`, and its tab strip **la barre d'onglets du navigateur Home**; the *pasta logo* is **le logo en forme de pâtes**, an *upright phone* **un téléphone tenu à la verticale**. The Home button stays **Accueil**.
- Narrator source (`media/tts-setup.md`): **Narrator source** (source du narrateur) and **Same as character voices** (comme les voix des personnages) are coined; **This device** (cet appareil) and **Local PocketTTS** (PocketTTS local) follow the `ui/fr.json` values in lowercase; **Built-in model (TTS)** takes the pack's **Built-in model** gloss (modèle intégré), without the "(TTS)" of the `ui/fr.json` value. The *main voice model* is **le modèle vocal principal**, a *source* **la source**, the *character voices' model* **le modèle des voix des personnages**; Auto-play stays English. **Roleplay speaker extractor** (identification des locuteurs en Roleplay) moved its gloss to the new first mention in the narrator section (`:106`); the emotion-indicators sentence and the **Speak** bullet run it bare, the bullet as **l'identification des locuteurs**.
- Residuals: `ui/fr.json` names the extractor *Extracteur des interlocuteurs du roleplay*, unlike the pack's gloss; `agents/hierarchical-maps.md:234` bolds the French **mémoire privée pour le modèle** beside the table's English label. `chat.settings.find.placeholder`, `chat.settings.quickAccess.*` and `tts.narratorSource.*` have no `ui/fr.json` value yet.

These are translation choices, not a new native-reader review.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **le poids**; the input is **le champ** (`les champs de poids`). A model's chance is **la probabilité qu'un modèle soit choisi**, and *the same chance* is **les mêmes chances d'être choisis** (bare *la même chance* reads as "the same luck"). A *share* is **une part**.
- **Weighted Shuffle** is glossed (mélange pondéré), after **Shuffle** (mélange); the switch heading is `### Mélange pondéré` and the guide heading `### Choisir certains modèles plus souvent`. `configuration/features.md` glosses its first prose Shuffle as *Shuffle (le mélange de modèles)*, as `organizing-connections.md:3` does.
- **Skipped** is a status string (§5.8): bold English, no gloss.
- *Waiting for review* is **en attente de vérification**; *untick* is **décocher**; *the nearest limit* is **la limite la plus proche**. The path keeps (Paramètres → Avancé → Fonctionnalités), after `ui/fr.json`; `CONFIGURATION.md` and the `features.md` intro still say *Fonctions* (pre-existing split, left for a consistency pass).
- `ui/fr.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/fr.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (ton propre serveur vocal) and **Own music server** (ton propre serveur de musique) are coined after the pack's **Own decision server** (ton propre serveur de décision). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/fr.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (faire flotter Chats) follows **Float Settings**; **Drag and drop it** (fais-le glisser et dépose-le) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **vecteurs de recherche**; a *range export* is **un export de plage**, after **Export a range** (exporter une plage); *matched by id* is **associés par identifiant**.

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/fr.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (champs de personnage) and **Default custom fields** (champs personnalisés par défaut) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851 (2026-12-06, #10311)

- `development/optional-agent-packages.md` gains four English anchors above the new sections: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>` (linked from the `api.registerPromptContext` paragraph) and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>`.
- *lorebook provider* is **le fournisseur de lorebook** (§3.3 `fournisseur`); *lorebook claim* is **la revendication de lorebook** (*to claim* **revendiquer**); *editor deep-link* is **le lien profond vers les éditeurs**; the quoted UI string "Handled by <package name>" stays English in straight double quotes (§5.9).

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

- A subfolder is **le sous-dossier**, after **Create subfolder** (créer un sous-dossier) in `game/game-assets.md`. The new section heading is `### Sous-dossiers` under `<a id="folders-inside-folders"></a>` (`characters/library-organization.md`); the other seven guides link it with the text *Sous-dossiers*. "Folders can hold folders" is *Un dossier peut contenir d'autres dossiers*; "nest" is **s'imbriquer**.
- *The folder above it* is **le dossier parent** (*passent dans le dossier parent*, *dans son dossier parent*). *Top level* is **le premier niveau**, the `extending/regex-scripts.md` / `extending/custom-tools.md` wording of **No folder (top level)** (aucun dossier, premier niveau); `chats/managing-chats.md` drops its old *niveau supérieur*, which would now read as the parent folder. `lorebooks/entries.md:241` keeps *remonte au niveau supérieur* while its English is unchanged.
- `ui/fr.json` has no `ui.folders.*` value yet, so **New subfolder** (nouveau sous-dossier), **Move folder** (déplacer le dossier) and **Top level** (premier niveau) are coined after **New Folder** (nouveau dossier) and **Move to folder** (déplacer vers un dossier). The renamed dialog **Delete folder** stays bare in `chats/managing-chats.md`, as **Delete Folder** was; elsewhere the button keeps (supprimer le dossier). Recheck when the UI pack ships those keys.

These are translation choices, not a new native-reader review.

## Wardrobe, cards and floating panels (2026-12-08)

New glosses accepted in the independent AI-assisted review for #10070, #10079 and #10086. These current guide precedents supersede older UI-coverage notes where the shipped UI now supplies the labels. Existing per-file gloss frequency and established terms still apply.

| English label | Accepted gloss | Guide evidence |
| --- | --- | --- |
| **Add image** | (ajouter une image) | `characters/creating-and-editing-characters.md:248` |
| **Add outfit** | (ajouter une tenue) | `characters/creating-and-editing-characters.md:242` |
| **Add transformation** | (ajouter une transformation) | `characters/creating-and-editing-characters.md:242` |
| **Adjust crop** | (ajuster le recadrage) | `characters/creating-and-editing-characters.md:275` |
| **Avatar while worn** | (avatar quand l'élément est porté) | `characters/creating-and-editing-characters.md:275` |
| **Change outfits and forms from the story** | (changer les tenues et les formes selon l'histoire) | `agents/built-in-agents.md:198` |
| **Character references without their art style** | (références de personnage sans leur style artistique) | `media/image-providers.md:261` |
| **Current Wardrobe** | (garde-robe actuelle) | `characters/creating-and-editing-characters.md:269` |
| **Default (name)** | (par défaut (nom)) | `characters/creating-and-editing-characters.md:253` |
| **Edit in card** | (modifier dans la fiche) | `chats/chat-settings.md:50` |
| **Form** | (forme) | `characters/creating-and-editing-characters.md:257` |
| **Move to Characters** | (déplacer vers Characters) | `characters/personas.md:55` |
| **Move to Personas** | (déplacer vers Personas) | `characters/creating-and-editing-characters.md:36` |
| **Only the outfit** | (uniquement la tenue) | `characters/creating-and-editing-characters.md:273` |
| **Prefer same outfit** | (préférer la même tenue) | `media/image-providers.md:259` |
| **Reference for image generation** | (référence pour la génération d'images) | `characters/creating-and-editing-characters.md:273` |
| **Reference pictures per image** | (images de référence par image) | `media/image-providers.md:257` |
| **Show White Raven in Sprites** | (afficher White Raven dans Sprites) | `characters/creating-and-editing-characters.md:271` |
| **Wardrobe** | (garde-robe) | `agents/built-in-agents.md:198` |
| **Wardrobe instruction** | (consigne de garde-robe) | `agents/built-in-agents.md:198` |

## Scene Summary prompt, Content Security Policy, Capability API 1.858 (2026-12-15, #10837, #10859, #10860, #10839)

- `roleplay/scenes.md`: `ui/fr.json` has no `chat.sceneSummary.*` value yet, so **Scene Summary Prompt** (prompt de résumé de scène), after **Summary Prompt** (prompt de résumé) in `agents/memory.md`, and **Maximum words** (nombre maximal de mots) are coined; recheck them when the UI pack ships those keys. The template labels reuse the pack's glosses, and a template stays **le modèle**.
- The **Yes** (oui) gloss moved from the **End Scene** row to the **Discard** row, because English dropped End Scene's confirmation; the new **End Scene** window runs bare after the table's button gloss.
- `development/optional-agent-packages.md`: *Content Security Policy* stays English with a first-use gloss, feminine after *politique* (an exception to §6.1): **la Content Security Policy (politique de sécurité du contenu)**. WebAssembly stays English, masculine: *du WebAssembly* for the code, bare for the technology (*utilise WebAssembly*).
- New anchor `<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>` above `### Capability API 1.858 : nettoyer le texte à lire comme le fait Speak`, linked from `### Audio des paquets`. *Speech text* is **le texte à lire** / **à prononcer**, the cleanup **le nettoyage**; Speak runs bare and unbolded, as in the English.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/fr.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet; the coined lowercase glosses are **Edit image appearance** (modifier l'apparence pour les images), **Image appearance** (apparence pour les images), **Voice:** (voix), **Automatic** (automatique) and **Use automatic voice** (utiliser la voix automatique). **Preview** (aperçu) and **Random NPC voices** (voix aléatoires des PNJ) keep the `media/tts-setup.md` glosses. The status line **The picked voice belongs to another voice model, so the automatic voice plays.** is bold English, no gloss (§5.8).
- *Scene illustrations* are **les illustrations de scène**, an NPC's *look* **l'apparence**, a *voice model* **le modèle vocal**, the game **la partie**. The voices heading `### Les voix des PNJ` follows the file's article style (`### Les notes du joueur`).
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **échange**, never *tour*, which the pack uses for a turn.
- Two chats *tied together* for a while are **attachés l'un à l'autre**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Menus in the theme guide (#11166)

- `appearance/custom-css-themes.md`: *see-through* is **translucide** and *solid* (not see-through) **opaque**; a phone *sheet* is **le panneau**, kept apart from the floating panels by **ce panneau** / **ces panneaux**. The three **Use widget … in chat** switches (were **Apply preset …**) are glossed *(utiliser la police / la forme / les couleurs du widget dans le chat)*.

## The linked chat choice (#11192)

Terms in `chats/connected-chats.md`:

- Glosses: **The Conversation is** (la Conversation est), **Out of character** (hors personnage), **Part of the story** (partie de l'histoire), **Roleplay counts as time together** (le Roleplay compte comme du temps passé ensemble), **Game counts as time together** (le Game compte comme du temps passé ensemble).
- *Out of character* (OOC) is **hors personnage** everywhere in this file, also in the gloss of the label.

These are translation choices, not a new native-reader review.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **application de bureau**; the *npm registry* is **registre npm**.
- Glosses: **Provider tests** (tests de connexion), which follows the shipped UI pack string, and **Try again** (réessayer).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (raconté) at first use. The section in `game/combat.md` is **Batailles Narrated**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (narration des combats).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Terms in `installation/desktop-app.md`, `installation/android-app.md` and the guides that link them:

- **application de bureau** and **application Android** are the packaged apps. The earlier Android APK is **l'APK Termux** (masculine), so *l'application Android* now means only the new app. *The earlier install* is **l'ancienne installation**; *to bring data over* is **reprendre**; *to move an install into an app* is **passer à une application**; *to run on the phone by itself* is **directement sur le téléphone**.
- The *tray icon* is **l'icône de notification**, explained once as the icon in the *zone de notification*; on macOS it sits in the *barre des menus*. *Data folder* stays **dossier de données**. An AppImage is feminine: **une AppImage**. The macOS folder is **Applications**, the Android one **Téléchargements**.
- Desktop glosses follow the shipped `desktop.*` values in `ui/fr.json`, in lowercase: **Do you already use Marinara Engine on this computer?** (utilises-tu déjà Marinara Engine sur cet ordinateur ?), **Start fresh** (repartir de zéro), **Bring my data** (reprendre mes données), **Copy** (copier), **Keep running when the window is closed** (continuer en arrière-plan quand la fenêtre est fermée), **Open Marinara Engine** (ouvrir Marinara Engine), **Quit Marinara Engine** (quitter Marinara Engine), **Open in browser** (ouvrir dans le navigateur), **Update to Marinara Engine** (mettre à jour vers Marinara Engine), **Check for updates now** (rechercher les mises à jour maintenant), **Check for updates automatically** (rechercher les mises à jour automatiquement), **Hardware acceleration** (accélération matérielle), **Move data folder…** (déplacer le dossier de données…), **Install and restart** (installer et redémarrer), **Later** (plus tard), **Open the download page** (ouvrir la page de téléchargement), **Make the folder** (créer le dossier), **Move** (déplacer), **Do you want to remove the old folder?** (veux-tu supprimer l'ancien dossier ?), **Choose where it is now** (indiquer où il est maintenant), **Use the default folder** (utiliser le dossier par défaut). **Sign in** on the Claude account is (s'identifier), as shipped.
- The Android app's own screens ship in English only, so these glosses are coined: **Start Marinara Engine** (démarrer Marinara Engine), **Click here to connect to it** (clique ici pour t'y connecter), **Connect to your Engine** (se connecter à ton Engine), **Scan** (scanner), **Connect** (se connecter), **Engine in This App** (Engine dans cette application), **Connect to another device** (se connecter à un autre appareil), **Switch Engine** (changer d'Engine), **Change server** (changer de serveur), **Open the app's settings** (ouvrir les réglages de l'application).
- Android's own labels: **Nearby devices** (appareils à proximité), **Clear storage** (vider l'espace de stockage), **Stop** (arrêter), **Restricted** (limitée). Windows: **Installed apps** (applications installées).
- Messages stay bare bold English, with the meaning in the sentence: **Your data is in the app**, **This is taking longer than usual.**, **Profile import complete with warnings**, **Finishing your reply**, **No phone version yet** and the messages in the two new tables of `TROUBLESHOOTING.md`. **Import Profile (JSON/ZIP)** stays bare because of its own parentheses.
- *Leave the app during a reply* is **Passer à une autre application pendant une réponse**, because *quitter* is the word for *quit*, which cuts the reply off.
- New anchors above translated headings: `desktop-app-problems`, `android-app-problems` and `android-problems` in `TROUBLESHOOTING.md`; `desktop-app`, `android-app` and `move-an-existing-install-into-an-app` in `UPGRADING.md`; `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`; `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`; `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **le correcteur orthographique**.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **faire un clic droit**, and an *underlined word* is **un mot souligné**. Glosses: **Add to dictionary** (ajouter au dictionnaire), **Cut** (couper), **Paste** (coller). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Installer avec l'APK Termux" (`installation/android-termux.md`) and "L'APK Termux reste bloqué sur Connecting ou Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (données), **Backup & Restore** (sauvegarde et restauration).
- "There is no replacement" is "Il n'y a pas de solution de remplacement." (`installation/android-app.md`, Professor Mari's work on program files).
- 29 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (Requêtes en arrière-plan), with the switches **Marinara notices** (avis de Marinara) and **Background model list refresh** (actualisation des listes de modèles en arrière-plan). The glosses follow the pack's headings for the same two features.
- "The phone app" is "l'application mobile" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **le mode code source** in prose, and the bold **Source mode** takes the gloss (Mode code source). *The source* is **le code source**, *the built-in version* is **la version intégrée**, *to build* and *a build* are **compiler, la compilation**, and *the npm registry* is **le registre npm**.
- **Build again** is glossed (recompiler).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **suivre**, *a change fits* is **correspondre à la nouvelle version**, and *the old copy* is **l'ancienne copie**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "Si la compilation échoue", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **l'agent tracker**, *the short form* of a reply is **la forme courte**, *a whole list* is **une liste complète**, and a JSON *key* is **la clé**.
- **Tracker data** (données des trackers), **All** (tous) and **Custom fields** (champs personnalisés) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (pensées des agents) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **les pensées**, and one *call* of an agent to its model is **l'appel**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **sans fenêtre (headless)**. A *headless server* in `REMOTE_ACCESS.md` stays **serveur sans interface**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (changer d'intervenant) has no value in the UI pack yet. A *speaker* in a group chat is **l'intervenant**.
- `media/tts-setup.md`: **Voice script & takes** (script vocal et prises) has no value in the UI pack yet. A *whisper* that is read aloud is **le murmure**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (agrandir l'éditeur), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are status strings and take no gloss.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **la plage**, its *effect* **l'effet** and its *label* **le libellé**. **More options** (plus d'options), **Bad end** (mauvais côté) and **Tracking note** (note de suivi) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **le masque**, the *phrase* it shows is **la formule**, and the *truth* behind it is **la vérité**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- text (story SMS) = texto
- Text a character = Écrire à un personnage
- Send text = Envoyer le texto
- Story phone = Téléphone de l'histoire
- All texts = Tous les textos
- Speak as = Parler en tant que
- Change speaker = Changer d'intervenant
- speaker (voice script) = locuteur
- Masks = Masques; Masked phrases = Formules masquées; Truth = Vérité
- Pending influences = Influences en attente
- Agent thoughts = Pensées des agents
- Backfill Trackers = Rattraper les trackers; Start Backfill = Lancer le rattrapage
- Voice script & takes = Script vocal et prises; New take = Nouvelle prise; emotion cues = indications d'émotion
- Source mode = Mode code source; build = compiler; built-in version = version intégrée
- Player Setup = Configuration du joueur
- Professor Mari presets = Presets de Professor Mari; Office Mari = Mari au bureau; Classic Mari = Mari classique; After-Party Mari = Mari lendemain de fête; Golden Chad Mari = Chad Mari dorée
- Shared time = Temps partagé; Follows / Leads / Together = Suit / Mène / Ensemble; Link characters = Lier des personnages; Out of date = À mettre à jour; Redraft = Refaire
- Older Summaries = Résumés plus anciens; Recent History = Historique récent; Current Wardrobe = Garde-robe actuelle
- Private notes = Notes privées; Re-summarize = Résumer à nouveau; Keep as is = Garder tel quel; Messages changed = Messages modifiés; Read behind = Retard de lecture
- Data (settings tab) = Données; Server & Updates = Serveur et mises à jour; Backup & Restore = Sauvegarde et restauration
- Image / Video prompt templates = Modèles de prompt d'image / Modèles de prompt vidéo
- Automatic Reply Notifications = Notifications de réponse automatique; Message Reply Sounds = Sons des réponses; Reply sound = Son de réponse
- Accent pulse stays Pulsation de l'accent; Reduce motion and effects = Réduire les animations et les effets
- Marinara's host device = appareil hôte de Marinara
- Swipe controls = commandes de swipe
- Reasoning (settings labels) = raisonnement
- Use widget colors/font/shape in chat = Utiliser les couleurs/la police/la forme du widget dans le chat
- Conversation Presentation = Présentation de Conversation
- Model override = Modèle de remplacement; Timing = Déclenchement; Basics = Informations de base; Card details = Détails de la fiche; Game stats = Caractéristiques de jeu
- Compatible JSON = JSON compatible; Marinara Native = Natif Marinara; Compatible PNG Card = Fiche PNG compatible
- Float X = Faire flotter X; Dock X back into the sidebar = Réancrer X dans la barre latérale
- Engine in This App = Engine dans cette application; Switch Engine = Changer d'Engine
- Background Requests = Requêtes en arrière-plan; Marinara notices = Avis de Marinara
- App icon = Icône de l'application (Betterave, Minuit, Encre de seiche)
- Report a problem = Signaler un problème; Offensive AI reply = Réponse choquante de l'IA
- Quick-time event = Événement de réflexes; Pick the lock = Crocheter la serrure; Match the runes = Associer les runes
- volunteers (AI Horde) = bénévoles
- negative tags = tags négatifs; background remover = outil de détourage par IA
- initiative crash (Exalted-style rules) = faire chuter l'initiative

Places that a native reader should look at first:

- changed files: 278 of 726 rewritten. Many of the texts I left still fit, but the older French says more than the now shorter English (settings.controls.*.help, settings.personalExtensions.*, ui.panels.appearancesettings.*).
- ui.panels.appearancesettings.chooseHowAvatarsSitNextToRoleplayMessagesNone, chooseWhetherGameModeUsesAClassicDialogueBox, showsEachChatsOwnBackgroundAsAMutedBanner, ui.panels.trackerpanelappearancedrawer.*, settings.controls.alwaysShowDockedThoughts.help: option names stay English (None, Glued Side Panel, Classic, History Above Dialogue Box, Active & Hovered, Docked, Floating, Compact, Expanded) because the buttons are written in English in SettingsPanel.tsx. Translate them once those buttons can be translated.
- ui.diagnostics.storageHealthBanner.openBackups: the English still says Backup & Export; I used the section's new name, Sauvegarde et restauration.
- Tracker Panel: older strings outside my files say both 'Tracker Panel' and 'Panneau des trackers' (e.g. settings.controls.replaceTrackerIcons.label, ui.chat.trackerpaneltogglebutton.showTrackerPanel); I used Panneau des trackers.
- connections.defaults.followsMain (already translated) says 'Suit Principal' while other texts say 'Main'; connections.defaults.featureOption.random says 'Aléatoire' where other texts say 'Shuffle'.
- navigation.sidebarHelp.* (existing strings outside my files: characters, personas, chats, lorebooks, agents, presets, trackerPanel) address the user as vous; the rest of the app says tu.
- Older strings outside my files write the settings path as 'Réglages → …', mine write 'Paramètres → …' (e.g. seasonalThemes.*.greetingDetails, ui.colors.messageBoxHelp).
- editor.tabs.agentConnection: the tab is 'Modèle de remplacement', but the existing field label ui.agents.agenteditor.connectionOverride is still 'Connexion de remplacement'.
- 'Public Face' is 'Profil public' in the interface, while the French guides mostly say 'image publique'.
- roleplay.phone.*, chat.input.forms.dm.*: 'texto' for in-story texts and 'Écrire à un personnage' for the action; check the tone.
- roleplay.commands.mask.display.hidden: 'Invisible', chosen because 'Masqué' would be confused with masks.
- agents.thoughts.call.pass.*: terse lower-case names of tracker passes, translated from the code.
- multiplayer.guest.fightLift, fightHeighten, fightDesignate, fightCarry: one-word combat buttons, guessed from the code ('Niveaux d'élévation', 'Désavantager', 'Laisser passer', 'Emmener').
- game.combat.ruleset.event.dyingValue*: a condition name is inserted mid-sentence; article and gender cannot agree with it.
- game.combat.ruleset.event.shiftCrash: the old French meant 'collided with'; I took 'crashing' as the initiative crash rule. Someone who plays that system should confirm the term.
- ui.chat.summarypopover.readBehind: 'Retard de lecture' for a very short English label.
- roleplay.linkedRoleplayChoice (ui.chat.chatsettingsdrawer.linkedRoleplayChoice.inStory): 'Dans l'histoire' completes the label 'La Conversation est'.
- editor.keywords.*: French search words with accents; whether a search without accents finds them depends on the app.
- ui.modals.whatsnewmodal.release254.*: chat, outfit and item names stay English to match the pictures and videos.
- Texts about preset markers and agent phases keep Chat History, Chat Summary, Pre-Generation, Parallel and Post-Processing in English, as the app shows them.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Pre-Generation / Parallel / Post-Processing = Pré-génération / Parallèle / Post-traitement
- Trigger Cadence = Fréquence de déclenchement
- Latest Stable = Dernière version stable (in running text: la dernière version stable)
- Chat History / Chat Summary (preset markers) = Historique du chat / Résumé du chat
- Lorebook Marker (All / Before / After) = Marqueur de lorebook (tous / avant / après)
- ID Macro Cards = Fiches par macro d'ID; Agent Data = Données d'agent; Dialogue Examples = Exemples de dialogue
- Memory Recall stays English; Advanced Memory Recall = Rappel avancé des souvenirs (its existing title); the short name Advanced Memory stays English as in the present texts
- Docked / Floating (thoughts) = Ancrées / Flottantes; Compact / Standard / Expanded = Compact / Standard / Étendu
- Glued Side Panel = Panneau latéral collé; History Above Dialogue Box = Historique au-dessus de la boîte de dialogue; Active & Hovered = Actif et survolé; Classic Dialogue Box = Boîte de dialogue classique
- Built-in model / local sidecar = Modèle intégré
- tracker agents = agents trackers; Character Tracker / Persona Stats / Custom Tracker (result types only) = Tracker de personnages / Statistiques du persona / Tracker personnalisé; the agent names stay English
- Inventory Tracker (result type only) = Tracker d'inventaire
- Context injection = Insertion de contexte; Injections = Insertions
- Prompt override = Remplacement de prompt
- concurrency limit = limite de requêtes simultanées; rate limit = limite de débit
- memory chunk = fragment de souvenir; party card = fiche d'équipe
- impersonate prompt = prompt d'incarnation; status override = statut manuel; emote = émote
- Conversation commands: Calls = Appels, Cross-post = Publication croisée, 8-ball pool = Billard américain, Haptics = Haptique, Last Card = Dernière carte, Tic-tac-toe = Morpion, Rock paper scissors = Pierre-feuille-ciseaux
- Popular NSFW = Populaires NSFW; Hot = Tendances; Fresh = Tout frais; Top rated = Mieux notés
- Lorebook logic: AND Any = ET au moins une; AND All = ET toutes; NOT All = PAS toutes; NOT Any = PAS une seule
- DC = DD; LV = NIV; QTE = Réflexes; critical success = SUCCÈS CRITIQUE; defeated = hors de combat
- strict lore = Lore strict; storyboard director = Réalisation du storyboard
- Call clips: Idle loop / Talking loop = Boucle d'attente / Boucle de parole; Angry, Crying, Laughing, Sighing = Colère, Pleurs, Rire, Soupir
- Sprite editor: Brush = Pinceau, Wand = Baguette, Clean = Nettoyer, Erase = Effacer, Blur = Flouter, Feather = adoucissement, Softness = douceur, slice = découpe / découpage, sheet = planche, full-body = en pied, Nudge = Décalage
- Tracker card colors: Accent = Accent, Surface = Surface, Display = Affichage, Material = Matière, Glow = Lueur, Contrast = Contraste; Soft / Crisp / Vivid = Doux / Net / Vif
- Tracker card stage = Décor (Ambient = Ambiance, Haze = Brume, Plain = Uni, Spotlight = Projecteur)
- tracker art = image du tracker
- Shuffle on / off (Spotify) = Lecture aléatoire activée / désactivée; Repeat = Répétition
- Checkboxes / Dropdown / Listbox / Radios = Cases à cocher / Liste déroulante / Zone de liste / Boutons radio
- voice ID, URL, or path = ID, URL ou chemin de la voix; clamped = limité(e)
- Reputation: Allied, Devoted, Enemy, Friendly, Hostile, Neutral, Unfriendly = Allié, Dévoué, Ennemi, Amical, Hostile, Neutre, Inamical

Places that a native reader should look at first:

- Older texts (163 keys): mostly vous turned into tu (help overlay, sidebar help, Pygmalion, Atlas Cloud, model picker), texts that gave the user a gender, and outdated names (Télécharger des agents = Agent Organizer, Local Model / sidecar = Modèle intégré, Réglages → = Paramètres →, Tracker Panel = Panneau des trackers, mode source = mode code source).
- ui.modals.storagemigrationnoticemodal.technicalDowngrade: rewritten although it is neither a wrong name nor a gender problem. The old French told people to run the unshard script, while the English now says to restore a full backup.
- ui.chatSettings.combatstylesection.narrationHelp, connections.embeddingDefault.none and ui.modals.modeldownloadmodal.*: outdated translations rewritten to the present English while the built-in model's name was corrected.
- connections.defaults.role.main and followsMain: changed from Principal to Main, because the glossary and every other connection text keep Main. connections.defaults.featureOption.random: changed from Aléatoire to Shuffle for the same reason.
- settings.controls.enableStreaming.* (changed file): left as they are, because the present texts still say what the reworded English says. A closer label for Stream responses would be Réponses en streaming.
- ui.panels.advancedsettings.youReOnTheLatest / target: the sentence is joined from pieces and now reads 'Tu es à jour : Dernière version stable – cible (...)'. Check it on screen.
- ui.panels.advancedsettings.latestChannelFallback: 'version publiée', chosen to fit after 'Tu es à jour :'.
- ui.game.tacticalcombatui.class.*, ui.game.gamesetupwizard.tones.*, ui.game.gamejournal.reputation*: masculine forms, although the character may be a woman.
- ui.chat.conversationcommands.lastCard, eightBallPool, crossPost: 'Dernière carte', 'Billard américain' and 'Publication croisée' are my own choices. The first may need to stay English if it is meant as the game's name.
- ui.chat.characterscheduleeditormodal.checkInStyle.*Chip: 'Loquacité rare' and its neighbours are a little stiff.
- ui.lorebooks.lorebookentryrow.logic*: 'ET au moins une', 'PAS toutes', 'PAS une seule' are feminine because they refer to clés. Check that they are clear without the help text.
- ui.trackerPanel.charactertrackercard.fieldInSentence, unnamedCharacter, questrow.questInSentence, statbar.statInSentence: written with a demonstrative ('ce champ', 'cette quête') so that 'Retirer …' and 'Portrait de …' read correctly. They fit every place used today, but would not fit a new one that needs the bare noun.
- ui.trackerPanel.sectioncontrols.addThing: 'Ajouter : {{thing}}' avoids an article that would have to agree with the inserted noun.
- ui.ui.trackercardcolorcontrols.stage and stageFinishMGC: the older French read stage as a step ('étape'). I took it as the background behind the portrait ('Décor').
- ui.game.gamesurfacecomponent.elementStrike*: the element's name is inserted as it is and cannot agree.
- ui.game.tacticalcombatui.range: 'Portée {{range}}' is longer than the English 'Rng'. Check it on a phone.
- ui.ui.gifpicker.createAFreeKeyPasteItInto, inYour, fileThenSearchAgain: rewritten together so that the joined sentence reads correctly around GIPHY_API_KEY and .env.
- mari.appearancePacks.party.description: 'entre vous, c'est déjà l'amitié du siècle' is freer than the English, to avoid giving the user a gender.
- connections.device.installRuntime and its neighbours: 'environnement d'exécution local' follows the glossary but is long for a button.

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **l'identifiant de voix** (**ID de voix** in the app's labels) and ElevenLabs' *Default voices* are **les voix par défaut**, with the English name once in brackets. **Add voice ID** (ajouter un ID de voix) follows the app's own label.
- **My Voices** (mes voix) and **Copy voice ID** (copier l'ID de la voix) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Jobs tab / job = onglet Tâches / tâche
- From Jobs · {{job}} = Depuis Tâches · {{job}}
- Voice settings = Réglages de Voix (synthèse vocale) (as the app builds it from "Réglages de {{role}}")
- Decision settings = Réglages de Décision
- embedding model = modèle d'embedding
- voice ID = ID de voix
- fast mode = mode rapide
- installer = programme d'installation
- updater = système de mise à jour
- Git checkout = "git checkout" (kept in English, in quotes)
- reverse proxy = proxy inverse
- data folder = dossier de données
- stronger model = modèle plus performant
- helper jobs = tâches d'appoint
- speech bubble = bulle
- switch (list or grid) = sélecteur
- switch (on or off) = interrupteur
- world map source = source de la carte du monde
- FAQ categories: Top issue = Fréquent, Setup = Installation, Connections = Connexions, Basics = Bases, Agents = Agents, Images = Images, Game Mode = Game Mode, Other = Autre
- Elements: fire = feu, ice = glace, lightning = foudre, poison = poison, holy = sacrée, shadow = ombre

Places that a native reader should look at first:

- ui.game.gamesurfacecomponent.elements.*: the app puts these words into two different sentences and capitalises them in one, so "Frappe Feu" and "Une attaque élémentaire glace" read a little stiffly. Only "sacrée" agrees like an adjective.
- ui.faq.connectModel.main: I say "Coche Main" as most of the interface does, but generation.fallback.category.main and ui.panels.connectiondefaultssection.main say "Principal".
- ui.faq.audioCalls.*, ui.faq.pictureModes.default: names inside the Calls and Illustrator packages (Audio input mode, Call Audio Pipeline, Comic Page...) stay English because the packages have no French texts.
- multiplayer.guest.fightLift: "À quelle hauteur les soulever" is chosen from the English alone. Someone who knows the combat rules should look at it.
- ui.faq.categories.topIssue: "Fréquent" is short because it sits in a small tag. "Problème fréquent" would be clearer but nearly twice as long as the English.
- ui.game.worldview.newsDaysAgo_one/_other: I start with a capital because it stands alone beside "Aujourd'hui", while the older ui.game.worldview.newsAgo_* start in lower case.
- ui.faq.voices.autoPlay, tts.errors.timeout, ui.characters.voice.help: "Réglages de Voix (synthèse vocale)" is exact but long and heavy in a sentence.
- ui.lorebooks.expandeddrawer.secondaryKeysHelp: "Sélective" agrees with "entrée". One other place (ui.chat.mariediteasyviewer.modeSelective) shows "Sélectif".

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools (Presets tab, buttons, messages) = Outils / outil (was Fonctions / fonction)
- Provider = Fournisseur, account = Compte, model = Modèle wherever the English now says so (was Connexion); connexion stays where the English still says connection
- Built-in model = Modèle intégré (one leftover was modèle sur l'appareil)
- Decision model = modèle de décision (already uniform); Decision provider = fournisseur de décision (was connexion de décision)
- Game Master model = Modèle du Game Master (was Modèle GM / équipe and modèle GM)
- Embedding model = modèle d'embedding (already uniform); Embedding provider = Fournisseur d'embedding (was Connexion d'embedding)
- Model override = Modèle de remplacement (already uniform)
- Agent Organizer = Agent Organizer (already uniform, same as its window)
- Image reading model = modèle de lecture d'images (was modèle de description d'images in ui.gallery.describe.*)
- Captioning model = Modèle de description d'images; Captioning provider = Fournisseur de description d'images (was Connexion de description d'images)
- Voice (job) = Voix, Voice settings = Réglages de Voix (was Voix (synthèse vocale)); Dictation = Dictée (was Dictée (reconnaissance vocale))
- Main = Main (two labels still said Principal)
- Hidden chat context = contexte caché du chat, as in the tool editor (was contexte de chat masqué in the import messages)
- Shared voice = Voix commune (was Voix pour tous les personnages)
- Provider tests = Tests du fournisseur (was Tests de connexion, also quoted in connections.claudeCode.signIn.editorHint)
- Prompt Model = Modèle rédacteur de prompts, Scoped Regex Scripts = Scripts regex ciblés, Backfill Summary = Rattraper le résumé: texts now quote the existing French labels (were in English)

Messages with a number, and the last new texts:

- exported regex = script regex / scripts regex (as in the rest of the interface)
- day scheduled = jour planifié / jours planifiés, like ui.characters.convoprofilefields.daysPlanned (was au programme)
- failed to copy / delete / move files, failed imports and uploads = Impossible de copier / supprimer / déplacer / importer / téléverser, like the other panels (was Échec de ...)
- memory chunk = fragment de souvenir; provider block = bloc du fournisseur; agent job = tâche d'agent (kept)
- game asset = ressource de jeu; background = fond; tool = outil; param = paramètre (kept)
- Follow Main = Suivre Main; Shuffle = Shuffle; Shuffle pool = sélection Shuffle (as in the help of Shuffle pondéré; was groupe aléatoire)
- places supported by the lorebooks = des lieux qui s'appuient sur les lorebooks (was appuyés par)
- Runtime settings in the FAQ = Réglages de l'environnement d'exécution, the label of the page that also has the Réessayer button
- seconds after a number = s, with a space in {{seconds}} s

Places that a native reader should look at first:

- ui.chat.chatsettingsdrawer.memoryNagSetupMessage: "Create Memories" stays English because I found no French label for that button in the app's texts.
- ui.game.gamesetupshare.connectionUnavailable: left as "choisis une connexion", because the inserted name is still "La connexion du GM enregistrée", while the setup window now asks for a model.
- ui.chat.chatsettingsdrawer.galleryVideoAndImageAnimateUseThisConnectionWith: "Gallery Video" and "Image Animate" have no label of their own in French, so I described them. Check it beside the real buttons.
- ui.modals.modeldownloadmodal.runtimeSettings says "Réglages du runtime" while connections.device.runtimeSettings and the FAQ say "Réglages de l'environnement d'exécution". Each text matches its own screen, so I left both, but one word would be better.
- ui.panels.ttsconfigcard.characterVoices ("Voix des personnages et des personas") and ui.panels.ttsconfigcard.speakerExtractorConnection ("Fournisseur de l'extracteur des interlocuteurs") are long. Check them on a phone.
- game.combat.ruleset.event.dyingSuccess and dyingFailure: "jet contre la mort" follows the English "roll against death". Players of 5e may expect "jet de sauvegarde contre la mort".
- game.ruleset.startingGear.intro: "kit d'historique" for "background kit" uses the usual 5e word. Someone who plays in French should confirm it.
- settings.controls.*.help and ui.panels.appearancesettings.*: I rewrote the texts where the older French promised more than the shorter English. A few longer ones that are still true were left, such as ui.panels.themessettings.createOrImportCustomCssThemesThemesSyncAcross.
- ui.chatSettings.functioncallingsection.* and two texts in ui.agents.agenteditor.* still say "fonctions", because their English still says functions.
- All _one forms also cover 0 and 1.5 in French, so the app shows '0 fichier copié' and 'Pause entre les dialogues : 1.5 seconde'. That is correct French, but the app inserts 1.5 with a point instead of 1,5.
- Exact millions (1 000 000, 2 000 000) are the category 'many' in French. No _many form was asked for, so ui.tokens.estimate and agentInstructionTokens would probably fall back to English there. Spanish and Brazilian Portuguese may be affected in the same way. I did not test this in the app.
- ui.chat.homeprofessormarichat.imagesResizedForVision_*: 'prompt de vision' is kept from the old text and is a calque. It is clear to people who know vision models, but maybe not to everyone.
- ui.panels.imagestyleprofileseditor.fragmentsCleaned_*: 'fragments en double ou mal placés nettoyés' is correct but heavy.
- ui.characters.spritestab.exported*AsFolder_*: 'dans un dossier' (kept) means into a folder; 'sous forme de dossier' would be closer to 'as a folder'.
- ui.chat.chatsettingsdrawer.extraCallsPerTurn_*: 'appels supplémentaires/tour' shares one truncated line with the token estimate and may be cut off on phones; not seen on screen.
- ui.panels.functionssection.parameterCount_*: paramètres is longer than the English params in a very small badge.
- ui.faq.gpuFallback.notStarting: the page says 'environnement d'exécution' while the button inside says 'Réinstaller le runtime'. I quote both labels exactly, but the interface uses two words for one thing.
- ui.chatSettings.connectionsection.whichAiProviderAndModelToUseForThis: other texts still call the pool groupe aléatoire or réserve aléatoire (quickconnectionswitcher, characterscheduleeditormodal), so it now has three names in the interface.
- ui.ui.spritegenerationmodal.sliceAgainHelp_*: gouttières for the gaps between the cells of a sheet is a layout term, kept from the old text.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- MRPG archetypes: Blade = Lame, Guard = Garde, Scout = Éclaireur, Herald = Héraut, Mender = Soigneur, Marksman = Tireur, Channeler = Canaliseur, Hexer = Envoûteur
- MRPG stats and temperaments were already French and stay as they are
- Shuffle = Shuffle, Shuffle pool = sélection Shuffle (replaces groupe aléatoire and réserve aléatoire)
- Decision model = modèle de décision; Memory Decision model = Modèle de décision pour la mémoire
- Default agent provider = Fournisseur par défaut des agents, as in the voice settings
- Sound effects account = Compte pour les effets sonores; default account = Compte Musique et effets sonores par défaut
- The saved GM model = Le modèle du GM enregistré
- N selected (shared selection bar) = Sélection : N, because the bar counts masculine and feminine things
- Counts such as 'a of b things' are written a/b choses or 'choses : a sur b', so the noun agrees with the number that picks the form
- Session N replay = Relecture de la session N; cache write = écrit(s) en cache
- succeeded / failed in the import result = réussite(s) / échec(s)
- Discord Mirror = Miroir Discord; Lorebook Assistant = Assistant de lorebook; GIFs = GIF (as everywhere else)
- (optional) in the two impersonate commands = (facultatif)
- Pure in the combat sheet = arbre pur (Arbre pur : Lame), because the names of the trees are masculine and feminine; Shuffle pool = sélection Shuffle

Places that a native reader should look at first:

- game.combat.marinara.archetype.*: the class names inside a tree come as English data from the shared package, so the tree reads Lame while its base class still reads Blade. sheet.companionsHint also names Tracker and Huntsmaster in English.
- game.combat.marinara.archetype.hexer: Envoûteur is my choice; Ensorceleur is the usual French word for the D&D Sorcerer.
- game.combat.marinara.archetype.marksman: Tireur is short; the AI role game.combat.ai.role.marksman says Tireur d'élite.
- game.combat.marinara.archetype.* and multiplayer.guest.build*: masculine class names, although the character may be a woman.
- ui.game.gamesetupwizard.classic and game.combat.preference.narrated: Turn-Based and Narrated stay English beside the French Tactique, because combatstylesection.classicCinematicMenuBattles, preferenceIgnored, preferencePositions, narratedLabel and combatNarrated quote them. 'Au tour par tour' and 'Raconté' would need all of them to change.
- game.style.overworld.title: left as Overworld, like game.worldKit.setup.overworldLocked, while the map itself is called 'Carte du monde' (game.overworld.region).
- chat.activeContext.activeCount: the same text counts lorebook entries (feminine) and summaries (masculine). I used the masculine actif/actifs.
- ui.chat.peekpromptmodal.plannerUsage: written as 'Tokens : X en entrée / Y en sortie', because only the output number picks the form.
- game.combat.ruleset.event.owingDead and owingSafe: reworded to 'et lui coûte la vie' / 'sans lui coûter la vie', because the old text said 'il' for any combatant.
- ui.game.gameinventory.useCharges_other: 'dépense 1 de ses 3 charges' appears in a short list of item facts; check that it reads well there.
- game.combat.ruleset.note.actionsKept: assumes more than one action is kept; with exactly 1 it would read 'Seules les 1 premières actions'.
- settings.notifications.paidAgentWarning.help: still says 'connexion d'agents par défaut' because its English says connection; the setting itself is now Fournisseur par défaut des agents.

These are translation choices, not a native-reader review.

## The omnibar in the first tutorial (2026-12-30)

- The omnibar = **l'omnibar** (f., like *la barre*), a name that stays. Its first mention explains it: *la barre de recherche de Marinara*, or *la recherche de Marinara* on phones and tablets, where there is no bar to click.
- The new card title **The omnibar finds everything** runs bare in the guide, like the other card titles. In the app it is *L'omnibar trouve tout*.
- *Pull down from the top bar* = *tirer vers le bas depuis la barre supérieure*; *drag down from an empty spot on the bar* = *faire glisser vers le bas depuis un endroit vide de la barre*, as in `home/professor-mari.md`.
