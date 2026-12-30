# Marinara Engine — Spanish (`es`) documentation-pack glossary

## Provenance

This is the **second-generation** `es` glossary, **re-derived 2026-09-01**. The original
working glossaries from the pack-authoring cycle were lost to temp-directory cleanup, so
nothing here is inherited text — every rule below was re-established from source.

Sources, in authority order:

1. **The shipped pack** (`docs-i18n` branch, `es/`, 125 `.md` guides plus `manifest.json` =
   126 files) — **ground truth**. Every terminology row and prescriptive rule below cites a pack
   file (and, where useful, a line) that demonstrates it. **Counts in this document are
   occurrence counts over the 125 guides**, produced with accent-aware, case-insensitive-where-
   noted matching (see § 7, "Counting traps").
2. **The pack's shipping PR decision write-up** — PR
   [#4100](https://github.com/Pasta-Devs/Marinara-Engine/pull/4100) ("Documentation Language
   setting + first full translation: Spanish, 123 guides"). Its terminology paragraph is the
   origin of the one-term-per-concept and loanword rulings.
3. **The 2026-09-01 mirror-cycle notes** (`prd-notes-es.md`) — per-row, evidence-cited choices
   made three hours before this glossary, covering the `#5604` / `#5720` / `#5718` deltas.
4. **The app locale file** `packages/client/src/localization/locales/es.json` — consulted only
   for UI-gloss reality checks (see § 5 and § 7; it is **not** an authority over the pack).

**Descriptive, not aspirational.** The recorded maintainer ruling for `es` is that the pack
**skews literal by history**, and that naturalness/anti-calque critiques were **deliberately
deferred**. This glossary therefore documents the pack **as shipped**. If `es` is ever
re-opened for a naturalness pass, the recorded ruling is that **the `de` glossary's anti-calque
approach is the template** — but that is a future-work note, not a rule that governs edits
today. *(Recorded maintainer ruling; not verifiable from pack content.)*

---

## 1. Register & address

| Rule | Evidence |
| --- | --- |
| **Informal `tú` throughout.** Second-person singular, `tú` verb forms, `tu/tus` possessives. Never `usted`/`ustedes` for addressing the reader. `usted` has **zero** occurrences in the pack. | `es/agents/agents-overview.md:51` "abre un visor donde **puedes** leer"; `es/agents/approvals-and-agent-suite.md:18` "Siempre piden **tu** aprobación" |
| **Never `vosotros`.** Zero occurrences of `podéis` / `vuestro`. Plural address, when unavoidable, goes through impersonal or `tú`-singular rephrasing. | pack-wide grep: 0 hits |
| **Imperative for instructions**, `tú` form: `Haz clic`, `Abre`, `Escribe`, `Elige`, `Establece`, `Consulta`, `Revisa`. | `es/agents/approvals-and-agent-suite.md:65` "**Haz clic** en **Agent Suite**." |
| **Neutral / pan-American lexicon**, not peninsular. `computadora` (106) — **never** `ordenador` (0) or `computador` (0); `archivo` (406) — never `fichero` (0); `video` (290) — never `vídeo` (0); `celular` (0) is not used, the phone is `teléfono` (85) with `móvil` (15) as adjective. | `es/INSTALLATION.md:43` "significa tu propia **computadora**"; `es/chats/messages.md:5` "en una **computadora**, o cuando tocas el mensaje en un **teléfono**" |
| **`app`** is the default word for the application — the bare token `app` occurs 441× (`apps` 12×), of which `la app` is 325×, against `aplicación` 35× / `aplicaciones` 2×. `aplicación` survives mostly in platform prose and in `la aplicación de actualizaciones` (= *applying* updates, 2×). | `es/TROUBLESHOOTING.md:80` "guarda **la app** web en caché"; `es/CONFIGURATION.md:238` "la **aplicación** de actualizaciones" |
| **Gender-neutral where natural**, achieved by rephrasing — `quienes crean personajes`, `quien colabora`, plural `personas`, agentless constructions. The pack leans on `se`-impersonal and second-person `tú` far more than on these relative-clause forms (each occurs once), so treat them as licensed rather than expected. | `es/appearance/card-css-theming.md:3` "muestra a **quienes crean** personajes y personas"; `es/development/localization.md:62` "Traduce un valor de la comunidad solo cuando **quien colabora** pueda aportar…" |
| **Banned inclusive orthography**: `@`, `x`, or `-e` endings (`usuari@s`, `usuarixs`, `todes`). Zero occurrences; the pack solves gender by rewriting, not by glyph. | pack-wide grep: 0 hits |
| **`la IA`** is the actor in prose (261 `la IA`, 197 `de IA`). Bare `AI` appears only inside byte-exact English UI labels (`**Create with AI**`, `**AI Edit**`). | `es/lorebooks/overview.md:7` "de la que **la IA** puede tomar datos"; `es/agents/hierarchical-maps.md:91` "**Create with AI**" |
| **Click vs. tap**: `haz clic` (255) is the default; `pulsa` (30) is for **keys** and hardware-ish presses; `toca` (26, plus `doble toque` 5 and enclitic `tócala`) is the touch verb. Don't swap them. `doble clic` (10) and `doble toque` (5) are the paired mouse/touch forms. | `es/characters/library-organization.md:62` "haz **doble clic** en ella, **tócala dos veces**, o selecciónala y **pulsa** la tecla F2" |

---

## 2. Product, feature & mode names

| Rule | Evidence |
| --- | --- |
| **Product names never translate**: `Marinara`, `Marinara Engine`, `Termux`, `Android`, `Node`, `Docker`, `GitHub`, `Discord`. The token `Marinara` occurs 1247× in all, of which 239 are the formal `Marinara Engine` and ~1008 the short form; keep whichever the English source used. | `es/development/localization.md:56` "Deja sin cambios los **nombres de producto** como Marinara Engine"; `es/CONFIGURATION.md:71` |
| **UI-surfaced feature and panel names stay English**, styled as the English source styled them: `Local Model` (69), `Agent Organizer` (34), `Character Editor` (18), `World Info` (18), `Global Gallery` (11), `Apply Update` (11), `Release Channel` (3), `Agents Manager` (1), `Support Diagnostics` (1), `Professor Mari` (93), `Noodle` (167), `Card Browser` (24). | `es/lorebooks/overview.md:7` "También se le llama **World Info**"; `es/TROUBLESHOOTING.md:330` "la copia de **Support Diagnostics**" |
| **A frozen English name takes a Spanish gloss the first time it is a *clickable label*** — see § 5. A frozen name used as a *proper noun of a subsystem* (e.g. `Support Diagnostics`, `Agents Manager`) is left bare and unglossed when the English source leaves it unbolded. | `es/TROUBLESHOOTING.md:330` — `Support Diagnostics` bare and unglossed in the same sentence where two bold labels **are** glossed |
| **Mode names stay English behind a Spanish carrier noun**: `modo Conversation` (30), `modo Roleplay` (10), `modo Game` (7). `Game Mode` is itself a frozen two-word name and stays whole (235 occurrences) — do **not** rewrite it to `modo Game` when the English source said "Game Mode". | `es/appearance/card-css-theming.md:211` "En el **modo Conversation**"; `es/game/getting-started.md:1` "# **Game Mode**: primeros pasos" |
| `modo de juego` (7) means *a game mode* generically, **not** the product's Game Mode. Keep the distinction. | `es/game/` prose vs. `es/game/getting-started.md:1` |
| **Carrier-noun + English-name is the general pattern** for typed things: `el panel **Personas**`, `el botón **Apply Update**`, `el asistente New Game Setup`, `la pestaña **Advanced**`. Gender/article come from the Spanish carrier noun, never from the English name. | `es/characters/personas.md:19` "El **panel** **Personas** es tu biblioteca"; `es/UPGRADING.md:151` "El **botón** **Apply Update**" |
| **Agent names stay English**: `Narrative Director`, `Character Tracker`, `Beholder`, `Illustrator`. Introduce them with the Spanish carrier `agente`. | `es/roleplay/narrative-director.md:7` "El **Narrative Director** es uno de estos **agentes**." |
| **Headings translate**, sentence case, Spanish question marks where the English heading is a question. `Overview` → `Descripción general de <noun>`, and the **H1 headings are consistent about it** — all three that use the pattern say `Descripción general de …`. The competing forms (`Resumen de`, `Visión general de`, `Vista general de`, `Introducción a`) appear only in **link text**; do not import them into a heading. See § 7 residual 8. | `es/lorebooks/overview.md:1` "# Descripción general de los lorebooks"; `es/settings/settings-overview.md:1`; `es/chats/chat-settings.md:1`; `es/CONFIGURATION.md:5` "## ¿Cuándo configurarías Marinara?" |
| **Titles may be recast as `Nombre: descripción`** where English used a bare noun phrase. | `es/agents/agents-overview.md:1` "# Agentes: ayudantes de IA para tus chats"; `es/noodle/overview.md:1` "# Noodle: la línea de tiempo social dentro de la app" |

---

## 3. Core terminology

Column 2 is **the pack's term — use it**. Column 3 lists renderings that must **not** be
introduced (either because the pack never uses them, or because the pack reserves them for a
different concept). Evidence is one pack file that demonstrates the row.

| English term | This pack's term | Banned alternates | Evidence |
| --- | --- | --- | --- |
| prompt | **prompt**, masculine — `el prompt` (105), `un prompt` (46), `los prompts` (53); 727 in all. First use in a guide takes the gloss `prompt (las instrucciones enviadas a la IA)`. | `la prompt` / `una prompt` (0 — the pack is uniformly masculine); `indicación` *(reserved — see the last row)*; `aviso` *(reserved: 64 uses for a browser/password prompt, an on-screen notice or a toast — `es/CONFIGURATION.md:124` "un **aviso** de contraseña")*; `mensaje del sistema`; `instrucción` as a standalone equivalent | `es/characters/personas.md:7` "en cada **prompt** (las instrucciones enviadas a la IA)"; `es/lorebooks/overview.md:9` (definition-sentence variant) |
| token | **token**, masculine — `un token`, `los tokens`, `de tokens`, `recuentos de tokens`, `presupuesto de tokens` (129 in all). First use glossed `un token (un fragmento de texto)`. | `ficha` *(reserved — 13 uses, all UI chips/tiles: poker chips `es/conversation/table-games.md:112,114,122`, attachment chips `es/chats/sending-and-streaming.md:32`, emoji/sticker tiles `es/conversation/emoji-stickers-gifs.md:42,50,51,68`, recent-chat tiles `es/home/welcome.md:14`)*; `unidad léxica`; `símbolo` | `es/prompts/generation-parameters.md:31`; `es/lorebooks/token-budgets.md:1` "Presupuestos de **tokens**" |
| preset | **preset**, masculine — `un preset` (37), `el preset`, `los presets` (231 in all). First use glossed `preset (ajuste guardado)`. | `preajuste`; `ajuste predefinido`; `plantilla` *(reserved — 103 uses for a genuine **template**: map templates, `Prompt Template`, storyboard templates; `es/agents/hierarchical-maps.md:31` "**plantillas** de mapa")* | `es/data/importing-from-sillytavern.md:17` "Un **preset** (ajuste guardado) es un paquete guardado de ajustes de generación." |
| lorebook | **lorebook**, masculine — `un lorebook` (89), `los lorebooks` (605 in all). First use glossed `lorebook (libro de trasfondo)` — the gloss phrase `libro de trasfondo` occurs 19× across 19 files (once per file that introduces the term). Also announce the synonym `World Info`. | `libro de conocimiento`; `libro de lore`; `códice`; using `libro de trasfondo` as the standalone term | `es/lorebooks/overview.md:3,7`; `es/data/importing-from-sillytavern.md:17` |
| character card | **tarjeta de personaje** (61 sg. / 27 pl.). The English `character card` appears only when the source is quoting the term itself. | `ficha de personaje`; `carta de personaje`; `perfil de personaje` as the term | `es/FAQ.md:101` "Una **character card** (tarjeta de personaje) es el perfil guardado…" |
| chat | **chat**, masculine — `un chat` (329), `el chat` (209), `los chats` (100); the token `chat` occurs 1734× and `chats` 422×. Verb: `chatear` (10). | `conversación` as the term for a chat — but note it is **not** unused: 77 occurrences carry the ordinary sense "a conversation" (`es/chats/managing-chats.md:45` "no cambia la **conversación**") and the `Conversation` mode gloss. Reserve it for those; never make it the noun for a saved chat. Also banned: `charla` (1, `es/conversation/schedules.md`) | `es/chats/chat-settings.md:28`; `es/CONFIGURATION.md:155` "cuántos **chats** mantiene el servidor en memoria" |
| message | **mensaje**, masculine — `el mensaje`, `los mensajes`, `un mensaje`. `barra de herramientas del mensaje`, `historial de mensajes`, `rama de mensajes`. | `entrada` for a chat message *(reserved for lorebook entries and log entries)*; `post` | `es/chats/messages.md:5`; `es/chats/branches.md:23` |
| agent | **agente**, masculine — `el agente` (105), `los agentes` (73), `un agente` (62); 655 in all. Agent *names* stay English. | `asistente` as the term for an Engine agent — reserved, and heavily used (91): the assistant **chat role** (`mensajes del usuario y del **asistente**`), **setup wizards** (`el **asistente** New Game Setup`, `es/characters/choosing-your-persona.md:48`), Professor Mari (`es/FAQ.md:161`) and a generic outside `asistente de IA` (`es/appearance/card-css-theming.md:524`). `ayudante de IA` (32) is the pack's explanatory gloss for *agent*, not a second term. Also banned: `bot` | `es/roleplay/narrative-director.md:7`; `es/agents/agents-overview.md:1` |
| connection | **conexión**, feminine — `una conexión` (163), `la conexión` (120), `las conexiones` (16); `conexión`/`conexiones` 569 in all. Panel label stays `**Connections** (Conexiones)`. | `enlace` as the term for a saved connection — reserved and common (124): a **hyperlink** (`es/INSTALLATION.md:27` "usa el **enlace** Descargar APK") and the network **gateway** `puerta de enlace` (`es/REMOTE_ACCESS.md:17`). It appears once in the *definition* of a connection (`un enlace guardado a un proveedor`) and must not be promoted from there. Also banned: `perfil de conexión` | `es/chats/chat-settings.md:28` "Una **conexión** es un enlace guardado a un proveedor de IA" |
| provider | **proveedor** (286) / `proveedores` (56). English `provider` (78) survives only inside frozen labels, code, and URLs. | `suministrador`; `servicio` as the term | `es/chats/chat-settings.md:28` "qué **proveedor** de IA y qué modelo responden" |
| launcher | **lanzador**, masculine — `el lanzador`, `los lanzadores`, `los lanzadores de shell`, `el lanzador de Termux` (91 in all). | `iniciador`; `arrancador`; leaving `launcher` in English (3 residual hits, all naming a script/binary) | `es/CONFIGURATION.md:71,88`; `es/TROUBLESHOOTING.md:324` |
| update (noun/verb) | **actualización** (151) / **actualizar** (37). "Apply an update" → `aplicar la actualización`; the noun phrase for server-side apply is `la aplicación de actualizaciones` (2). The button itself stays `**Apply Update** (Aplicar actualización)`. | `parche` for a release update *(reserved: 7 uses in dev docs for a **patch** to state — "los **parches** del agente World State")*; `upgrade` (0); `actualizamiento` (0) | `es/UPGRADING.md:120,151`; `es/CONFIGURATION.md:238` |
| channel (release/update) | **canal**, masculine (24 in all). The bare `canal` carries most of the load; the expanded phrase is rare and appears in **two forms** — `canal de versiones` 1× and `canal de versión` 1× — so match the neighbouring file rather than standardising. A channel switch is `un cambio de canal` (2). The label `**Release Channel**` is itself glossed **two different ways** — `(Canal de versiones)` and `(Canal de lanzamiento)`; see § 7 residual 10. | `rama` for a release channel *(reserved for message/git branches)*; `vía` *(reserved: 33 uses meaning "via/route")*; `flujo` *(reserved: 166 uses for a ComfyUI **workflow**, `flujo de trabajo`)* | label: `es/installation/windows.md:201`; `canal de versiones`: `es/installation/macos-linux.md:231`; `canal de versión`: `es/CONFIGURATION.md:237`; `cambio de canal`: `es/CONFIGURATION.md:238` |
| channel (Discord) | **canal de Discord** — same noun, different qualifier. Never merge the two senses in one sentence without the qualifier. | `servidor de Discord` for a channel | `es/integrations/discord-mirror.md:3,7` |
| checkout (git working tree) | **checkout**, masculine loanword (9) — `un checkout de desarrollo`, `un git checkout`. Kept English because it names the Git artifact. | `pago` *(reserved: 14 uses meaning payment)*; `pedido`; `descarga`; `copia de trabajo` **in the git sense** | `es/CONFIGURATION.md:238` "nunca pueda reescribir un **checkout** de desarrollo"; `es/UPGRADING.md:33,37`; `es/TROUBLESHOOTING.md:39` |
| working copy (editor buffer) | **copia de trabajo** (12) — the *editor's* unsaved buffer, an unrelated concept from git checkout. | `checkout`; `borrador` *(reserved: 99 uses for an AI or extension **draft**, `un borrador de IA`)* | `es/agents/hierarchical-maps.md:69,98,117,146` |
| wake lock | **wake lock**, masculine loanword — `solicita un wake lock de Android`, `Un wake lock por sí solo`. | `bloqueo de activación`; `bloqueo de suspensión`; `wakelock` (one word) | `es/TROUBLESHOOTING.md:324,330` |
| battery optimization | **optimización de batería** (no article on `batería`). "Remove/exempt from it" → `quítale la optimización de batería` / `exime a Termux de la optimización de batería`. | `optimización de la batería`; `ahorro de batería`; `optimización energética` | `es/TROUBLESHOOTING.md:326,332` |
| background (activity / running) | **en segundo plano** — `funcionar en segundo plano`, `la actividad en segundo plano`, `mensajes autónomos en segundo plano`, `un script en segundo plano`. | `en el fondo`; `de trasfondo` *(`trasfondo` is reserved for lore/backstory)*; `background` | `es/TROUBLESHOOTING.md:326,332,363`; `es/TROUBLESHOOTING.md:80` |
| memory / in memory | **memoria** / **en memoria** — bare, articleless `en memoria` (8) is the *residency* sense: `mantiene el servidor en memoria`, `cargar cada chat en memoria`, `las filas en memoria`, `store de tablas en memoria`. Take the article only when the memory is **possessed or specified**: `en la memoria del servidor`, `la memoria de la página`, `la memoria de la GPU`, `la memoria del teléfono` (6 such). | `en la memoria` for the bare residency sense; `residente`; `memoria RAM` in prose | articleless: `es/CONFIGURATION.md:155,156`; `es/development/file-storage.md:39,43`; `es/development/architecture-map.md:95`. Possessed: `es/characters/bot-browser.md:116`; `es/media/comfyui.md:13` |
| eviction / evict | **descarte** / **descartar(se)** — `se descarta de la memoria (nunca del disco)`, `desactiva el descarte`. | `desalojo`; `expulsión`; `desahucio`; `evicción` | `es/CONFIGURATION.md:155` |
| least-recently-used | **el chat usado menos recientemente** (there is no `LRU` precedent in `es`; this follows the pack's `actividad menos reciente` pattern). | `LRU`; `menos usado recientemente`; `el más antiguo` | `es/CONFIGURATION.md:155`; pattern source `es/chats/managing-chats.md` |
| cache | **caché**, feminine (41; `en caché` 24) — `la caché del navegador`, `una copia en caché`, `guarda la app web en caché`, `apps en caché`. Masculine `el caché` has **0** occurrences. | `memoria caché` in running prose (0); `cache` unaccented *(1 residual, inside the HTTP literal `no-cache` at `es/development/optional-agent-packages.md:28` — code, not prose)*; masculine `el caché` | `es/TROUBLESHOOTING.md:75,80,330`; `es/UPGRADING.md:192`; `es/media/tts-setup.md:142` |
| backup | **copia de seguridad** (48 sg. / 17 pl.). Verb phrase: `haz una copia de seguridad`. `respaldo` (22) exists but as the *fallback / backing* sense (`el respaldo en tiempo de ejecución`, `nodos con respaldo de trasfondo`), **not** as a backup file. | `respaldo` for a backup archive; `backup` in Spanish prose — the English word does survive 26× but **only** inside frozen labels (`**Creating backup…**`, `**Download Backup**`, `**Existing backups**`), directory/file names (`backups/`, `marinara-automatic-backup.zip`), routes (`/api/backup`) and link targets; `salvaguarda` | `es/data/backup-and-restore.md:9,20,36`; frozen-label case `es/data/backup-and-restore.md:121`; contrast `es/development/localization.md:5` "la de **respaldo** en tiempo de ejecución" |
| snapshot | **instantánea**, feminine (43) — `instantáneas de viaje`, `la instantánea espacial`, `las instantáneas de las tablas`. | `captura` *(reserved: 10 uses meaning a screenshot / regex capture group)*; `foto`; `punto de restauración`; English `snapshot` in prose — see § 7 residual 2 | `es/agents/hierarchical-maps.md:18,234`; `es/development/file-storage.md:39` |
| extension | **extensión** / **extensiones** (147) — `extensiones personales`, `extensiones externas`. | `complemento` for an Engine extension *(reserved — see next row)*; `plugin` (3, all naming third-party code in dev docs); `añadido` | `es/extending/personal-extensions.md:3,11,15` |
| add-on | **complemento** (5) — the pack's word for a bolt-on that is **not** an Engine extension: the Termux platform add-on, an optional animation add-on, a generic drop-in add-on in dev docs. Not restricted to Android/Termux. | `extensión` for these | `es/TROUBLESHOOTING.md:326` "no hace falta ningún **complemento**"; `es/game/storyboard.md:15` "**complemento** de animación opcional"; `es/development/chat-resource-drag-drop-plan.md:452` |
| NPC | **NPC**, invariable acronym, masculine — `los NPC` (10), `un NPC`; 44 in all. First use glossed `NPC (personaje no jugador)` / `(personajes no jugadores)` (10). **In Spanish prose the acronym never takes `-s`** — `los NPCs` has 0 occurrences. `NPCs` does appear 6×: 4 inside frozen English labels (the **NPCs** tab, `**Use default voices for random NPCs**`) which are correct, and 2 in translated **link text**, which are residuals (§ 7, residual 9). | `PNJ` (0); `NPCs` in running Spanish prose; translating the acronym away | `es/agents/built-in-agents.md:115`; `es/agents/hierarchical-maps.md:263`; `es/game/party-and-npcs.md:79` |
| persona | **persona**, feminine — `tu persona`, `una persona`, `las personas`, `la persona activa`, `el panel **Personas**`. Disambiguate on first use with a definition sentence, because the word collides with the everyday `persona`. | `perfil de usuario` as the term; `personaje del usuario`; `avatar` as the term *(reserved: 161 uses for the actual profile **picture**)* | `es/characters/personas.md:3,7`; `es/conversation/profiles.md:5` "Una **persona** es el perfil que te representa (el `{{user}}`)" |
| swipe | **swipe**, masculine (110) — `un swipe`, `los swipes`; verb `hacer swipe` (1 — rare, prefer the noun). First use glossed `swipe (respuesta alternativa)` / `swipes (respuestas alternativas)` (12). | `deslizamiento`; `variante` as the term; `pasada` *(reserved: 20 uses meaning a **pass** over data)* | `es/chats/messages.md:1,3`; `es/chats/branches.md:23`; `es/agents/hierarchical-maps.md:234` |
| macro | **macro** (126) — first use glossed `Un macro es un marcador de posición…`. **Gender is inconsistent in the shipped pack.** Counting case-insensitively, feminine leads 48–15: `las macros` 22, `una macro` 13, `la macro` 11, `esta macro` 2, against `los macros` 8, `el macro` 4, `un macro` 3. Feminine owns `es/prompts/macros.md`; masculine owns `es/characters/personas.md` and `es/conversation/profiles.md`. See § 7 residual 1; for **new** text follow the local file's existing gender rather than introducing a third pattern. | inventing a translated term (`macroinstrucción`) | feminine `es/prompts/macros.md`; masculine `es/characters/personas.md:11,13`; `es/conversation/profiles.md:22` |
| placeholder | **marcador de posición** | `placeholder`; `comodín` | `es/characters/personas.md:13`; `es/chats/connected-chats.md:83` |
| branch (chat / git) | **rama** (85 sg. / 40 pl.) — `rama de mensajes`, `crear una rama`, `la rama **`staging`**`. Bare `branch`/`branches` (9 + 11 = 20) only inside code, command text and frozen labels such as `**Chat Branches**`. | `bifurcación` for a branch *(the pack spends `bifurcación` (5) on a GitHub **fork** and on a branch-point in `es/development/optional-agent-packages.md:60`)*; `hilo` | `es/chats/branches.md:23`; `es/development/localization.md:74` "una rama enfocada de tu **bifurcación**" |
| streaming | **streaming**, masculine loanword (32) — `la respuesta aparece en pantalla con streaming`, `mientras una respuesta está en streaming`. | `transmisión` (0 occurrences); `en directo` (0); `flujo` *(reserved: 166 uses for a ComfyUI **workflow**)* | `es/chats/sending-and-streaming.md:1,3,14` |
| API key | **API key**, feminine (93 sg. / 10 pl.) — `una API key`, `tus API keys guardadas`; first use glossed `API key (clave de API)` (26; `claves de API` 2). | `clave API` (1 occurrence at `es/media/tts-setup.md:64` — a residual, don't propagate); `llave de API`; `token de API` as the term for an Engine API key *(1 legitimate use at `es/media/image-providers.md:96`, where it names **RunPod's own** "API token")* | `es/chats/chat-settings.md:28`; `es/agents/memory.md:46`; `es/characters/bot-browser.md:9` |
| log | **registro** (74 sg. / 39 pl.) — `el registro persistente`, `el registro de la sesión`, `los registros del juego`. English `log` (12) only inside filenames, extensions and API identifiers (`server-*.log`, `.log`, `marinara.log.info`) — never in prose. | `bitácora` (0); `log` in prose | `es/TROUBLESHOOTING.md:324`; `es/extending/writing-personal-extensions.md:116` |
| hash | **hash**, masculine loanword (47 sg. / 2 pl.) — `compara el hash que se muestra`, `los hashes`. | `resumen` as the term *(reserved: 137 uses meaning a **summary**)*; `huella` as the term *(the pack does use the verb `toma la huella del código`, 10)* | `es/extending/personal-extensions.md:15`; `es/agents/agents-overview.md:27` |
| data folder | **carpeta de datos** (28) — `la carpeta de Marinara`. `directorio de datos` (3) survives only where the English said "directory" of a configured path. | `directorio` as the default word for a user-facing folder | `es/TROUBLESHOOTING.md:39`; `es/data/where-data-is-stored.md` |
| host process | **el proceso host** — `host` stays a loanword for the process and for compounds (`nombre de host`, `zona horaria del host`). `anfitrión` (20) is the adjective for the **machine or server** that runs Marinara: `la computadora anfitriona`, `el dispositivo anfitrión`, `el servidor anfitrión`, `el operador del anfitrión`. | `proceso anfitrión` for the OS process (0); `proceso principal` (1, and it means something else) | `es/TROUBLESHOOTING.md:330` "el **proceso host** está congelado"; `es/installation/ios-pwa.md:23` "la dirección del **servidor anfitrión**"; `es/FAQ.md:13` "la **computadora anfitriona**" |
| frozen / freeze | **congelado** (20) / **congelación** / **congelar**; Android's cached-app freezer is `el congelador de apps en caché`. | `bloqueado` for a frozen process — reserved and busy (51): blocked network traffic (`es/REMOTE_ACCESS.md`), blocked saves (`Guardado bloqueado`), disabled controls. `suspendido` as the term *(the pack uses the verb `suspende` for the action: "**suspende** todo el proceso de Termux")*; `helado` | `es/TROUBLESHOOTING.md:330,332` |
| crashed | **caído** / **se cae** | `colapsado`; `crasheado` | `es/TROUBLESHOOTING.md:330` "está **congelado**, no **caído**"; `es/TROUBLESHOOTING.md:369` "El contenedor Lite **se cae**" |
| unreachable | **inalcanzable** | `inaccesible`; `no disponible` | `es/TROUBLESHOOTING.md:330` "(Servidor **inalcanzable**)" |
| unset (table default) | **sin configurar** (7) — in the *Default* column of an env-var table. | `no establecido` (1 residual); `sin definir` (2 residual); `vacío` as the unset-default *(reserved: 143 uses, and it is the pack's own default-column word for English "empty" — `es/CONFIGURATION.md:124` `BASIC_AUTH_USER` \| `vacío`)*; `ninguno` *(reserved: 109 uses glossing the **None** option)* | `es/CONFIGURATION.md:238`; `es/REMOTE_ACCESS.md` |
| off (table default) | **desactivado** (206) | `apagado` *(23 — reserved for a device/feature being powered off, not for a table default)*; `no`; `false` | `es/CONFIGURATION.md:156` |
| unlimited (table default) | **ilimitado** (5) | `sin límite` (2 residual); `infinito` (1 residual) | `es/CONFIGURATION.md:155`; `es/lorebooks/token-budgets.md` |
| default (adj./adv.) | **predeterminado/a** (612 across all four inflections) / **de forma predeterminada** (180). | `por defecto` — **0 occurrences in the pack**; do not introduce it | `es/chats/guided-and-impersonate.md:36` "desactivado **de forma predeterminada**" |
| wins over / takes precedence | **tiene prioridad sobre** (2) is the prescribed form, **but the pack is not consistent**: the banned-looking `gana sobre` actually occurs 3× and `anula` 8×. Prefer `tiene prioridad sobre` in new text; do not retro-fit the existing three. See § 7 residual 7. | `prevalece sobre` (0) | `es/CONFIGURATION.md:71,238`; counter-examples `es/characters/choosing-your-persona.md:32`; `es/prompts/generation-parameters.md:136`; `es/agents/knowledge-sources.md:71` |
| lore / backstory | **trasfondo** (127) — also the head of the lorebook gloss `libro de trasfondo`. | `lore` in Spanish prose; `historia de fondo` (1); `mitología`. English `lore` does survive 16×, but **only** inside frozen labels (`**Selected lore**`, `**Linked lore**`), code identifiers (`lore_strict`, `{{lore}}`) and quoted English strings | `es/lorebooks/overview.md:3`; `es/development/hierarchical-locations-prd-v3.md:126` "Los nodos con respaldo de **trasfondo**"; frozen-label case `es/agents/hierarchical-maps.md:189` |
| directive/prompt-adjacent "hint" | **indicación** (17) — **reserved**; the pack spends it on a *signal / hint / cue / on-screen prompt* (motion hints, voice cues, schedule guidance, installer prompts, UI strings, a typeless event), never on an LLM prompt. | using `indicación` for `prompt` | The distinction is drawn explicitly at `es/development/localization.md:7`: "cambia los controles y las **indicaciones** de Marinara, no los **prompts** del modelo". Also `es/game/storyboard.md:60,180` "**indicaciones** de movimiento"; `es/development/optional-agent-packages.md:88` "la **indicación** sin tipo `spatial_context_refresh`"; `es/roleplay/narrative-director.md:7` |

---

## 4. Typography & punctuation

| Rule | Evidence |
| --- | --- |
| **Straight double quotes `"…"` are the pack standard** (1458 occurrences), used for quoted English UI strings, quoted output messages, and scare quotes. | `es/TROUBLESHOOTING.md:129` `"This parameter is sent to the model"`; `es/TROUBLESHOOTING.md:330` `"Opening chat..."` |
| **Curly quotes `“…”` are a residual** (8 pairs in **3** files). They cluster on *in-world example sentences* and *quoted concept phrases* in narrative dev docs. Do **not** introduce new ones; do **not** mass-convert the existing ones either (that would reflow untouched lines). Single curly quotes `‘ ’` have 0 occurrences. | `es/agents/hierarchical-maps.md:260` (2 pairs), `:261`, `:477`; `es/development/code-cleanup-audit.md:114,202,233`; `es/development/hierarchical-locations-prd-v3.md:375` |
| **Angle quotes `«…»` are never used** (0 occurrences). Do not "correct" the pack toward peninsular typographic style. | pack-wide grep: 0 hits |
| **Em dash `—` (67)** for parenthetical asides, set **unspaced-or-spaced as the English source had it**; the pack most often mirrors the English spacing. **En dash `–` (4)** only for numeric and time ranges. | `es/agents/hierarchical-maps.md:261` "al que se pueda volver —o su descubrimiento— puede agregarlo"; `es/agents/built-in-agents.md:200` "(128**–**16.384)"; `es/noodle/settings.md:217` "23:00**–**07:00" |
| **A colon frequently replaces the English em dash** when the aside is an explanation. This is the pack's habit and is fine to continue. | `es/TROUBLESHOOTING.md:330` "abres Termux**:** el proceso host está **congelado**" |
| **No invisible or exotic spacing characters anywhere**: U+00A0 NBSP **0**, U+202F narrow NBSP **0**, U+3000 ideographic space **0**, U+200B ZWSP **0**, U+200D ZWJ **0**, U+00AD soft hyphen **0**, tabs **0**. Spanish needs none of them, and any one would change file bytes and break the manifest hash silently. | pack-wide scan: 0 hits each |
| **The non-ASCII inventory is small and deliberate**: the six Spanish accented letters plus `ñ`/`ü`, `¿` `¡`, `—` `–` `…`, `→` (96) and `↓ ↑ ↔ ↘ ↙ ↺` in flow prose, box-drawing `─ │ ├ └` (66) in tree diagrams, `×` (4) in dimensions, `·` (1) as a table separator, `½` (1), a Greek `α` (1) in a LaTeX example, and a handful of emoji. A `ź` at `es/development/localization.md:44` is intentional — it is a **Polish** example string in the localization guide, not a defect. Anything outside this inventory in a diff is a mojibake or paste accident. | `es/media/comfyui.md:45` "`832×480`"; `es/development/localization.md:44` `"Napisz odpowiedź…"` |
| **Spanish opening marks are mandatory**: `¿` (52) on every interrogative, `¡` (3) on exclamations. Headings that are questions carry both marks. | `es/CONFIGURATION.md` "## **¿**Cuándo configurarías Marinara**?**" |
| **Numbers use es conventions in prose**: `.` as thousands separator (`16.384`, `8.000`, `4.000`), `,` as decimal separator (`1,5`). | `es/agents/built-in-agents.md:200` "(128–16.384)"; `es/game/combat.md:43` "multiplica el total por **1,5**" |
| **Numbers inside code, literals, versions, IPs, ports and paths are byte-exact and never reformatted**: `192.168.1.0/24`, `127.0.0.1`, `7860`, `2.4.5`, `` `0` ``, `` `1` ``, `` `2` ``, `` `8` ``. | `es/CONFIGURATION.md:115,116,155,156`; `es/INSTALLATION.md:43` |
| **Sentence terminators**: single `.`; no space before `.`, `,`, `:`, `;`, `?`, `!`. Spanish takes no French-style spacing. | pack-wide |
| **List mechanics**: bullets are `- `; ordered lists are `1.`/`2.`/`3.`; bullet text is a full sentence with a terminal period; a leading bold lead-in keeps the English source's bold span. | `es/CONFIGURATION.md:24-27`; `es/agents/hierarchical-maps.md:91,97,98` |
| **Markdown skeleton is untouchable**: fences, indentation, link targets, `#fragments`, backticked literals, table pipes and the source's column padding all stay byte-identical. Only prose, headings and **link text** translate. | branch `README.md` § "Updating a pack"; `es/FAQ.md:14` `[Acceso remoto](REMOTE_ACCESS.md)` — text translated, target untouched |
| **Link text is translated *by policy* but only unevenly *in practice*.** Of 910 internal `.md` links, **54 keep a fully English link text** across 15 files, and the same target is routinely linked under several different Spanish names. Translate link text in new work, and **match whatever the neighbouring links in that file already say** rather than standardising the pack. Do not sweep-fix the existing ones — see § 7 residual 8. | English residue: `es/chats/export-import.md:80-82` `[Importing from SillyTavern]` / `[Backup and Restore]` / `[Settings Overview]`. Divergence: `connecting-to-a-provider.md` is linked as `[Conectarse a un proveedor de IA]` (28), `[Conectar con un proveedor de IA]` (9), `[Conectar a un proveedor de IA]` (3), `[Connecting to an AI Provider]` (3), and two more |
| **No trailing whitespace and LF-only endings** — the shipped pack has 0 trailing-space lines and 0 CRLF files. | pack-wide grep |

---

## 5. UI labels & glosses

**The base rule: a UI label the app renders in English is reproduced byte-exact in English, and
the Spanish meaning goes in a parenthetical gloss after it.** The `es` app locale is only
partially translated (`es.json` ships **131 keys**), which is exactly why the pack keeps English
labels — the reader will see English on screen.

| Rule | Evidence |
| --- | --- |
| **Primary gloss pattern**: `**English Label** (Gloss en español)` — bold on the English only, gloss in plain text inside parentheses, sentence case, no terminal period inside the parens. | `es/agents/agents-overview.md:25` "**Agent Organizer** (Organizador de agentes)"; `es/agents/approvals-and-agent-suite.md:71` "**Save** (Guardar)" |
| **The gloss is per-file, not once per pack.** `**Settings** (Configuración)` appears 53× across the pack — in exactly 53 distinct files, once each — because each guide re-glosses on its own first use. Inside a single file, the other 77 bare `**Settings**` spans are later repeats that drop the gloss. | `es/CONFIGURATION.md:59` — the file's single glossed `**Settings**`, against bare repeats at `:31,229,243,286,316`; `es/chats/chat-settings.md` and `es/agents/built-in-agents.md` have 0, because they gloss other labels instead |
| **Colon-carrying bold lead-ins put the gloss inside the bold**: `**Updates (Actualizaciones):**` — because the English source bolded the trailing colon too. | `es/CONFIGURATION.md:24-27` |
| **Menu paths gloss as a whole path**, with the separator preserved on both sides. The pack uses **three** separators, inherited from whatever the English source used — **`→`** (96, the most common inside bold labels), **`>`** (107 bold spans contain one) and ASCII **`->`** (52). Copy the source's separator; never normalise one into another, and keep the same one on both sides of the gloss. | `→`: `es/CONFIGURATION.md:20` "**Agents → Agent Organizer** (Agentes → Organizador de agentes)". `>`: `es/development/localization.md:7` "**Settings > General > App Behavior > Language** (Configuración > General > Comportamiento de la app > Idioma)". `->`: `es/appearance/appearance-settings.md:3` "**Settings -> Appearance** (Configuración -> Apariencia)" |
| **Labels that need no gloss** are left bare: transparent cognates, proper subsystem names, and labels the surrounding sentence already explains. Do not force a gloss where the pack left one off. | `es/agents/hierarchical-maps.md:91` "**Create with AI**" (unglossed); `es/TROUBLESHOOTING.md:129` "**Advanced Parameters**" (unglossed, in the same sentence where **Chat Settings** *is* glossed) |
| **Quoted *strings* (not labels) use straight double quotes and no bold**, glossed only if the sentence needs it. | `es/TROUBLESHOOTING.md:129` `"This parameter is sent to the model"`; `es/TROUBLESHOOTING.md:330` `"Opening chat..."` |
| **When a gloss itself contains parentheses in the English label, use a colon instead of nesting parens.** | `es/TROUBLESHOOTING.md:330` "**Unreachable (request timed out)** (Inalcanzable**:** se agotó el tiempo de espera de la solicitud)" (nested-gloss precedent also exists at `es/agents/memory.md:39`) |
| **A gloss never replaces the label.** Never write only the Spanish for a control the reader must click. | `es/UPGRADING.md:156` "Si haces clic en **Apply Update**…" — bare English on repeat use |
| **Byte-exactness of the label is absolute**: capitalization, ellipsis style (`...` vs `…`), spacing, and internal punctuation are copied from the app string, not normalized. `"Opening chat..."` keeps three ASCII dots; `**Checking…**` and `**Creating backup…**` keep the single-glyph U+2026 ellipsis. All 16 U+2026 in the pack sit inside English UI labels or quoted strings — never in Spanish prose. | `es/TROUBLESHOOTING.md:330` (`...`); `es/UPGRADING.md:139` (`**Checking…**`), `es/UPGRADING.md:27` (`**Creating backup…**`); `es/characters/creating-and-editing-characters.md:29` (`**Uploading…**`, `**Embedding…**`, `**Saving…**`) |
| **Environment-variable names, commands, packages and file globs are never translated and never glossed inline**: `MARINARA_MAX_RESIDENT_CHATS`, `MARINARA_EAGER_STORAGE`, `UPDATES_APPLY_DISABLED`, `UPDATES_APPLY_ENABLED`, `termux-wake-lock`, `termux-wake-unlock`, `termux-tools`, `termux-api`, `Termux:API`, `server-*.log`, `DATA_DIR`. | `es/CONFIGURATION.md:155,156,238`; `es/TROUBLESHOOTING.md:324,326` |

---

## 6. Language-specific mechanics

| Rule | Evidence |
| --- | --- |
| **Gender comes from the Spanish carrier noun, never from the English loanword.** `el prompt`, `un token`, `un preset`, `un lorebook`, `un swipe`, `un hash`, `un wake lock`, `un checkout`, `el chat` are all masculine; `una API key`, `una conexión`, `la caché`, `una instantánea`, `una extensión`, `una persona` are feminine. | `es/chats/chat-settings.md:28`; `es/TROUBLESHOOTING.md:75,324` |
| **Loanwords pluralize with `-s` and stay unaccented**: `prompts`, `tokens`, `presets`, `lorebooks`, `swipes`, `hashes`, `NPC` (invariable acronym — **no** `NPCs`). | `es/lorebooks/overview.md`; `es/chats/branches.md:23`; `es/agents/built-in-agents.md:111` |
| **Article + English proper name**: contract normally (`del panel`, `al chat`), but never contract *into* the English name itself. Write `el botón **Apply Update**`, not `el **Apply Update**`. | `es/UPGRADING.md:151`; `es/characters/personas.md:19` |
| **Enclitic pronouns attach to imperatives and infinitives** and carry the accent when required: `tócala dos veces`, `quítale la optimización`, `arrástralo fuera`, `Ábrelo`, `inícialo de nuevo`. | `es/characters/library-organization.md:62,64`; `es/TROUBLESHOOTING.md:39,326` |
| **`se`-impersonal is the pack's default for system behavior** — `se ejecuta` (136), `se muestra` (76), `se envía` (47), `se guarda` (28), `se aplica` (25), `se cargan` (6), `se descarta` (2). Prefer it over an invented agent. | `es/CONFIGURATION.md:155` "los chats **se cargan** cuando se abren"; `es/agents/hierarchical-maps.md:234` "El movimiento **se guarda** con el turno"; `es/extending/custom-tools.md:63` "**se descarta** al guardar" |
| **Compound English feature names do not get hyphenated or hispanicized**: `Game Mode`, `World Info`, `Global Gallery`, `Card Browser`, `Local Model`. | `es/game/getting-started.md:1`; `es/characters/bot-browser.md:9` |
| **Adjective agreement follows the Spanish noun even when the noun is a loanword**: `el prompt ensamblado` (3), `los lorebooks vinculados` (11), `los presets integrados`, `apps en caché`. The loanword takes the gender assigned in § 3 and the adjective agrees with *that*, not with the English word. | `es/development/frontend.md:158` "el **prompt ensamblado**"; `es/lorebooks/linking-to-characters.md` "**lorebooks vinculados**"; `es/data/importing-from-sillytavern.md:63` "los **presets integrados**"; `es/TROUBLESHOOTING.md:330` "**apps en caché**" |
| **`de` + English name** is the standard genitive: `el lanzador **de** Termux`, `el editor **de** mapas`, `la notificación **de** Termux`, `el congelador **de** apps en caché`. No Saxon-genitive calques. | `es/CONFIGURATION.md:276`; `es/agents/hierarchical-maps.md:148`; `es/TROUBLESHOOTING.md:330,332` |
| **Capitalization is Spanish, not English**: only the first word of a heading/sentence and proper nouns. Never title-case a translated heading to match the English source's title case. | `es/CONFIGURATION.md` "## Referencia completa de variables de entorno" |

---

## 7. QA checks & known traps

### Mechanical checks (run before committing a pack edit)

1. **`git diff` scoped to `es/` must show only the intended hunks.** No reflowed lines, no
   whitespace-only lines, no reformatted tables. *(Cycle ruling — `i18n-brief.md`; and the shape
   the 2026-09-01 delta actually shipped in, per `prd-notes-es.md`.)*
2. **Rebuild and re-validate the manifest**, or the pack fails integrity on the client, which
   verifies every file by `sha256` **and** `bytes`:
   `node scripts/docs-i18n/build-manifest.mjs <path>/es --source-commit <engine-sha>` then
   `node scripts/docs-i18n/validate-pack.mjs <path>/es`. *(Evidence: `es/manifest.json` carries
   per-file `sha256` + `bytes`; procedure from the branch `README.md`.)*
3. **Invisible-character sweep**: `grep -P "\xc2\xa0"` must return 0 (NBSP), trailing-space
   `grep -n " $"` must return 0, and no file may gain CRLF. All three are 0 in the shipped pack;
   any of them silently changes the hash. **On Windows, a PowerShell redirect or
   `Set-Content` without `-Encoding utf8` will rewrite the file as ANSI/UTF-8-BOM and corrupt
   every accented character** — edit with UTF-8-aware tooling only.
4. **Frozen-literal diff**: every `MARINARA_*` / `UPDATES_*` name, `termux-*` command or package,
   `Termux:API`, `server-*.log`, backticked numeric literal, version string (`2.4.5`), IP, port
   and path must be identical to the English source. `diff <(grep -o '`[^`]*`' docs/X.md) <(grep
   -o '`[^`]*`' es/X.md)` is the cheap version of this check.
5. **Link-target diff**: translated link *text*, byte-identical link *targets* including
   `#fragments`. A translated fragment is a silently dead link.
6. **Table-shape check**: same number of `|` per row as the English source, and column padding
   matched to the neighboring rows in the *pack* file (the pack's padding is its own, not the
   English file's).
7. **Terminology sweep** over the § 3 banned column. These are genuinely **0** in the shipped
   pack and must stay 0: `por defecto`, `ordenador`, `computador`, `fichero`, `vídeo` (accented),
   `celular`, `transmisión`, `PNJ`, `preajuste`, `ajuste predefinido`, `bitácora`, `desalojo`,
   `evicción`, `salvaguarda`, `macroinstrucción`, `suministrador`, `iniciador`, `arrancador`,
   `memoria caché`, `el caché`, `la prompt`, `perfil de usuario`, `deslizamiento`, `«`, `usted`,
   `vosotros`. Do **not** assert 0 for terms this glossary marks *reserved* (`indicación`,
   `aviso`, `ficha`, `plantilla`, `enlace`, `asistente`, `conversación`, `borrador`, `flujo`,
   `avatar`, `resumen`, `captura`, `vacío`, `ninguno`, `bloqueado`) — they are legitimately
   present in another sense, and a zero-expectation there produces false alarms.
8. **Gloss-pattern check**: every newly introduced bold English label either has a
   `(gloss)` on its first appearance in that file, or matches an unglossed precedent in the
   same file.

### Counting traps (they bit the re-derivation of this glossary)

- **Word boundaries must be accent-aware.** A JS/PCRE `\b` or `\w` treats `á é í ó ú ñ ü` as
  non-word characters, so `\bvideo\b` matches *inside* `vídeo`, and `\btoca\b` matches inside
  `tócala`. Count with an explicit Unicode letter class (Python `[^\W\d_]` with `re.UNICODE`,
  or `grep -P` with `\p{L}`). The same trap is recorded for `ru`, where `\w` misses Cyrillic
  entirely — do not copy an ASCII-`\w` recipe between packs.
- **Count case-insensitively when the term can start a sentence or a heading.** The masculine
  `macro` forms were undercounted 15→7 by a case-sensitive grep, because `Un macro…` and
  `### El macro {{user}}` were skipped.
- **Separate singular from plural before quoting a number.** `archivo` 406 and `archivos` 266
  are different facts; a combined 672 supports neither claim.
- **On Windows, use a UTF-8-aware reader.** `Get-Content`/`Select-String` under the ANSI
  codepage silently mis-decodes every accented character and returns wrong counts.

### Known traps

- **`persona` collides with the ordinary Spanish word.** In a sentence about people, `una
  persona` reads as "a person". Every guide that introduces the feature defines it explicitly
  first (`Una persona es tu propia tarjeta de personaje…`). Never introduce the feature term
  without that definition. Evidence: `es/characters/personas.md:3,7`;
  `es/conversation/profiles.md:5`.
- **`indicación` is a false friend for `prompt`.** The pack already spends `indicación` on
  *hint / cue / signal / on-screen prompt*. One sentence contrasts the two senses directly and
  settles it: `es/development/localization.md:7` — "cambia los controles y las **indicaciones**
  de Marinara, no los **prompts** del modelo". `es/game/storyboard.md` carries both senses in
  the same file (`:60,180` motion hints vs. `:200` illustration prompts).
- **`ficha` is spent on UI chips and tiles**, so it cannot be recycled for `token` — poker chips
  (`es/conversation/table-games.md:112,114,122`), attachment chips
  (`es/chats/sending-and-streaming.md:32`), emoji and sticker tiles
  (`es/conversation/emoji-stickers-gifs.md:42,50,51,68`) and recent-chat tiles
  (`es/home/welcome.md:14`).
- **`asistente` is not free either.** It carries the assistant *chat role*
  ("mensajes del usuario y del **asistente**"), *setup wizards* ("el **asistente** New Game
  Setup") and Professor Mari. An Engine agent is always `agente`; `ayudante de IA` is the gloss,
  not a synonym. Evidence: `es/agents/built-in-agents.md:17`;
  `es/characters/choosing-your-persona.md:48`; `es/FAQ.md:161`.
- **`enlace` means hyperlink, and `puerta de enlace` means gateway.** It appears exactly once in
  the *definition* of a connection and must not be promoted into the term. Evidence:
  `es/INSTALLATION.md:27`; `es/REMOTE_ACCESS.md:17`; `es/chats/chat-settings.md:28`.
- **`respaldo` means *fallback*, not *backup*, in this pack.** Evidence:
  `es/development/localization.md` "el respaldo en tiempo de ejecución" vs.
  `es/data/backup-and-restore.md:9` "copia de seguridad".
- **`rama` vs `bifurcación`**: `rama` = message branch / git branch; `bifurcación` = GitHub
  fork. Swapping them makes contributor docs wrong. Evidence: `es/chats/branches.md:23`;
  `es/development/localization.md`.
- **Do not back-port `es.json` wording into the pack.** The app locale translates mode names
  (`Ayuda de Conversación`, `Ayuda de Juego`) while the pack deliberately keeps
  `modo Conversation` / `Game Mode`. With only 131 translated keys, most labels still render in
  English, which is precisely what the pack's English-label-plus-gloss convention assumes.
  *(Cycle ruling; cross-source evidence: `packages/client/src/localization/locales/es.json` vs.
  `es/appearance/card-css-theming.md:211` and `es/game/getting-started.md:1`.)*
- **Do not "fix" unrelated pre-existing pack issues while mirroring a delta.** That work is
  tracked separately; touching it inflates the diff and breaks check 1.
  *(Cycle ruling — `i18n-brief.md`.)*
- **Naturalness critiques are out of scope for `es`.** The pack is literal by history and the
  maintainer deferred the naturalness pass. Report calques; do not unilaterally de-calque.
  *(Recorded maintainer ruling.)*

### Known pack residuals (documented, not silently fixed)

1. **`macro` gender is mixed** — counting case-insensitively, feminine dominates 48–15
   (`las macros` 22, `una macro` 13, `la macro` 11, `esta macro` 2) but masculine survives
   (`los macros` 8, `el macro` 4, `un macro` 3), including a heading
   (`### El macro {{user}}`) two lines above `Un macro es un marcador de posición`. The split is
   roughly per-file: `es/prompts/macros.md` is feminine throughout, while
   `es/characters/personas.md` and `es/conversation/profiles.md` are masculine throughout.
   Evidence: `es/characters/personas.md:11,13`; `es/conversation/profiles.md:22`;
   `es/prompts/macros.md`.
2. **`snapshot` is untranslated in one dev doc** — `es/development/architecture-map.md:95`
   "persistencia de **snapshots** JSON" against `es/development/file-storage.md:39` "las
   **instantáneas** de las tablas" (`instantánea` 43 pack-wide). This is the only genuine
   instance. Of the 59 `snapshot` hits in total, 57 are in
   `es/development/hierarchical-locations-prd-v3.md` and are identifier-adjacent, and one
   (`es/home/professor-mari.md:86`) is inside a quoted English app message
   ("Restored the previous app data snapshot.") — neither is the same defect.
3. **`clave API` appears once** (`es/media/tts-setup.md:64`) against `clave de API` 26 times.
4. **Eight curly-quote pairs** survive in **three** files against 1458 straight quotes. Evidence:
   `es/agents/hierarchical-maps.md:260` (two pairs), `:261`, `:477`;
   `es/development/code-cleanup-audit.md:114,202,233`;
   `es/development/hierarchical-locations-prd-v3.md:375`.
5. **Mirror-cycle note vs. shipped text — `checkout`.** `prd-notes-es.md` records the intent to
   use `copia de trabajo` for *checkout*, citing `es/agents/hierarchical-maps.md`. The line that
   actually shipped reads "nunca pueda reescribir un **checkout** de desarrollo"
   (`es/CONFIGURATION.md:238`). **The pack is ground truth**: `checkout` (git) and `copia de
   trabajo` (editor buffer) are two distinct terms, as recorded in § 3. The note's citation was
   to the *editor-buffer* sense.
6. **`Game Mode` is not glossed anywhere**, unlike `modo Conversation` (glossed once as
   "Conversation (conversación)"). This is consistent with treating `Game Mode` as a frozen
   product name, but the asymmetry is deliberate to record. Evidence:
   `es/game/getting-started.md:1`; `es/integrations/discord-mirror.md:3`.
7. **`gana sobre` outnumbers the prescribed `tiene prioridad sobre` 3–2.** The § 3 row keeps
   `tiene prioridad sobre` as the form for new text, but the pack is genuinely split and the
   three counter-examples are not defects to sweep. Evidence: prescribed at
   `es/CONFIGURATION.md:71,238`; counter-examples at
   `es/characters/choosing-your-persona.md:32`, `es/prompts/generation-parameters.md:136`,
   `es/agents/knowledge-sources.md:71`. `anula` (8) is a third, milder variant.
8. **Link text is unevenly translated.** 54 of 910 internal `.md` link texts are still fully
   English (15 files), and several targets are linked under many different Spanish names:
   `getting-started.md` has 15 distinct link texts, `overview.md` 10, `REMOTE_ACCESS.md` 7,
   `agents-overview.md` 7, `connecting-to-a-provider.md` 6. Both halves are pre-existing debt,
   out of scope for a delta. Evidence: `es/chats/export-import.md:80-82`;
   `es/conversation/getting-started.md:29,49,152`; `es/integrations/home-assistant.md:12`.
9. **`NPCs` with a Spanish plural `-s` reaches translated link text twice** —
   `[Game Mode: Grupo y NPCs](party-and-npcs.md)` at `es/game/combat.md:102` and
   `es/game/dice-and-skill-checks.md:107` — against `los NPC` (10) and `NPCs` 0 in running
   prose. The other four `NPCs` are frozen English labels and are correct.
10. **The `Release Channel` label is glossed two different ways.**
    `es/UPGRADING.md:128` gives "(Canal de lanzamiento)"; `es/installation/windows.md:201` gives
    "(Canal de versiones)". Only two occurrences carry a gloss, so neither is dominant. Match the
    file you are editing; this is the clearest live counter-example to the
    one-term-per-concept ruling in the appendix.
11. **Capitalised heading-case leaks into two link texts** — `[Game Mode: Primeros pasos]`
    (8×, e.g. `es/TROUBLESHOOTING.md:212`) against `[Game Mode: primeros pasos]` (11×, e.g.
    `es/agents/hierarchical-maps.md:541`), for the same target and the same Spanish words. The
    lowercase form matches the § 6 capitalization rule and the actual heading at
    `es/game/getting-started.md:1`.

---

## Appendix — recorded rulings carried without in-pack evidence

These are process/QA rulings from the original cycle, PR #4100, or the 2026-09-01 mirror cycle.
They govern how the pack is edited, not what words it contains, so the pack itself cannot
demonstrate them:

- Informal `tú`, gender-neutral-where-natural, and established-loanwords-kept were the original
  cycle's stated register policy (each is *also* independently pack-verified above).
- **One standardized Spanish term per concept**, adopted so the docs viewer's literal-substring
  search and hit counts stay consistent across the pack (PR #4100). **This is the stated intent,
  not an achieved property of the shipped pack** — § 7 records the live exceptions (`macro`
  gender, the `Release Channel` gloss, `canal de versiones`/`canal de versión`,
  `tiene prioridad sobre`/`gana sobre`, and the link-text divergence). Honour the ruling in new
  text; do not use it to justify sweeping the existing pack.
- **Community loanwords are kept on purpose** — *prompt, preset, lorebook, swipe* named
  explicitly in PR #4100.
- **The pack skews literal by history; naturalness critiques were deliberately deferred by the
  maintainer.** This glossary describes the pack as shipped.
- **If `es` is ever revisited, the `de` glossary's anti-calque approach is the template.**
- **Translation QA procedure** used for the original pack: per-file structural verification,
  terminology-consistency sweeps, and an independent language-QA panel over 20 representative
  guides (PR #4100).
- **Delta discipline**: mirror the English anchor placement exactly, match the pack file's own
  table padding, never reflow untouched lines, and never fix unrelated pre-existing pack issues
  in a delta PR (`i18n-brief.md`, 2026-09-01 cycle).

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**descripción de personaje**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **temperamento**; a ruleset uses **conjunto de reglas**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **acciones legendarias**; triggered reactions use **reacciones**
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

- Use **modelo de decisión** for the concept and preserve the UI label **Decision model** with that gloss on first use.
- Use **declaración de decisión** for a statement sent to the model. An agent activation question and a statement inside its prompt are distinct: the former gates execution, the latter selects prompt text.
- Use **contador de heridas** for a ruleset wound track. Keep `levels`, `kinds`, damage kinds and ordinary numeric tracks distinct.
- Preserve the different no-answer fallbacks for agents, prompts, lorebooks and Smart response order. Preserve phase budgets, cache lifetimes, thresholds, request limits and hardware qualification without generalizing them.
- Preserve API identifiers, code examples, model names, URLs and English link fragments. Prompt examples and selectable example strings remain English, as in the source.
- API 1.16 state writes do not rewind; transient events can be lost. The translated contract retains these limitations and the historical combat proposal status; it does not claim a new validation run.

## Character Voice tab (2026-10-03)

- **Preview** on the Character Editor's **Voice** tab is glossed **(Probar)**. That button renders `settings.notifications.customSound.actions.preview`, which `ui/es.json` translates as "Probar", so the gloss matches what a reader with the Spanish UI sees. The live color preview in `characters/colors-and-stats.md` stays **(Vista previa)**. Both labels render that same UI string, so the Spanish UI shows "Probar" on both; the guides gloss each by sense (a sound sample versus a visual preview), so do not harmonise the two glosses.
- The text-to-speech same-name fallback (a card that has no voice of its own uses the one set for a card with a matching name) is **una tarjeta con un nombre coincidente**, and "the original of an AU copy" is **el original de una copia AU**. Matching is looser than an identical name, so avoid **el mismo nombre**.

## Send without wrapper (2026-10-03)

- The **Prompt Block** switch **Send without wrapper** in `prompts/presets.md` is glossed **(Enviar sin envoltura)**. Neither `ui/es.json` nor the app ships a Spanish string for it, so the gloss follows the file's own wrap vocabulary: *wrap* is **envolver**, a *wrapper* is **envoltura** (as in `**NONE**: no se agrega ninguna envoltura`), a *tag* is **etiqueta** and a *heading* is **encabezado**. Do not introduce `envoltorio` or `contenedor` for the wrapper.
- The switch itself is **el interruptor**, and the lowercase generic "prompt blocks" is **bloques de prompt**, matching the file's `**Prompt Block** (Bloque de prompt)` gloss.

## Noodle auto-translation (2026-10-03)

- In `noodle/settings.md`, the toggle **Translate posts automatically** is glossed **(Traducir publicaciones automáticamente)**, using the file's own **publicación** for a post; the per-post button **Translate** is glossed **(Traducir)**, as in `chats/messages.md`. The section heading `## Translation` stays English like its sibling section headings, with **(Traducción)** glossed in its first sentence as in `integrations/message-translation.md`.
- The chat-translation button **Save translator defaults** is glossed **(Guardar valores predeterminados del traductor)**, and the saved settings are **los valores predeterminados del traductor** (§ 3: *default* is **predeterminado**, never `por defecto`). Neither `ui/es.json` nor the app ships a Spanish string for it.

## Professor Mari, Search and interactive onboarding (2026-10-11)

Precedents from the #7382 / #7396 / #7372 / #7309 sync:

- **Professor Mari naming.** Prose that said "Mari" now says **Professor Mari**, mirroring English. Bold UI labels keep the app's short form byte-exact: **Ask Prof. Mari**, **Prof. Mari** (the chat widget style), **Continue with Prof. Mari**, **Same as Prof. Mari**. Glosses spell the name out: **Ask Prof. Mari** (Pregúntale a Professor Mari), **Continue with Prof. Mari** (Continuar con Professor Mari), **Ask Prof. Mari more…** (Preguntar más a Professor Mari).
- **Search** (the `Cmd/Ctrl+K` search bar) stays the English feature name in prose (`en Search`, `el engranaje de Search`) and is glossed once as **Search** (Búsqueda). A *quick answer* is **respuesta breve**, never `respuesta rápida`: that phrase is reserved for *quick replies* (`El menú Quick replies (respuestas rápidas)`, `chats/guided-and-impersonate.md:119`) and the quick-reply suggestion chips (`chips de respuesta rápida`, `home/professor-mari.md`, `FAQ.md`), so reusing it would merge two features in the literal docs search. The heading `## Quick answers in Search` is **Respuestas breves en Search**, the toggle is **Quick answers in Search** (Respuestas breves en Search), the group is **Quick answers** (Respuestas breves) and the card is **Quick answer · Read-only** (Respuesta breve · Solo lectura). The settings page is **Search and Professor Mari settings** (Ajustes de Search y Professor Mari); in prose, **los ajustes de Search y Professor Mari**.
- In `settings/settings-overview.md`, the group contents are a parenthetical list, so the setting names English writes without bold (Ask Professor Mari from Search, Enter sends to Professor Mari, Mini Professor Mari visits) stay byte-exact English and unglossed there; descriptive items (permissions mode, reply chips…) translate. A bold group name whose parentheses already hold that list takes its gloss inside them before a colon, as in § 5's nested-gloss rule: **Search** (Búsqueda: …), **Quick answers** (Respuestas breves: …), **Around the app** (En toda la app: …). **Professor Mari** stays bare, and **Appearance** keeps the source's own `(su aspecto: …)`.
- Professor Mari's change receipt is **tarjeta de cambios** (it replaces the old Keep/Restore **tarjeta de revisión**); a held change is **un cambio retenido**; a handoff is **traspaso** (existing precedent, `TROUBLESHOOTING.md`); *permissions mode* is **modo de permisos**, and *Manual mode* is **modo Manual**.
- Glosses: **Aware of** (Al tanto de), **Undo** (Deshacer), **Undo until** (Deshacer hasta), **Undo closed** (Ya no se puede deshacer), **Not saved** (No guardado), **Turn on** (Activar), **Put back** (Devolver a su lugar), **Don't apply** (No aplicar), **Show all** (Mostrar todo), **Technical details** (Detalles técnicos), **Answer again** (Responder de nuevo), **Wait after typing** (Esperar después de escribir), **Answer with** (Responder con), **Choose a model** (Elegir un modelo), **Enter sends to Professor Mari** (Enter envía a Professor Mari), **Ask Professor Mari from Search** (Preguntar a Professor Mari desde Search), **Show "older messages not sent" note** (Mostrar la nota "mensajes antiguos no enviados"), with straight ASCII quotes inside both label and gloss. Keep **Retry** (Reintentar) and **Try again** (Intentar de nuevo) distinct.
- **Command Center** stays English and bare, like `el menú Extensions` (`una entrada del Command Center`). *Fail closed* is **fallar de forma cerrada** (existing precedent, `development/frontend.md`).
- Memory: *scene check* is **comprobación de escena** (the old `comprobación de fin de escena` form is dropped); **Re-scan scenes** (Volver a escanear escenas), **Re-scan** (Volver a escanear), and the noun *re-scan* is **el nuevo escaneo**. *Scene starts* are **inicios de escena**; a *scene-break line* is **una línea de separación de escena**; *out-of-character* stays **fuera de personaje**.
- **Onboarding** is a masculine loanword (**el onboarding**). The feature is **onboarding interactivo**, glossed once as (incorporación interactiva); link text for `interactive-onboarding.md` is **[Onboarding interactivo]**. The tab **Onboarding** takes no gloss. **Interactive onboarding** (Onboarding interactivo), **Onboarding Questions** (Preguntas de onboarding), **How onboarding works** (Cómo funciona el onboarding), **Add Question** (Añadir pregunta), **Help text for players** (Texto de ayuda para jugadores), **Allow own answer** (Permitir respuesta propia), **Write your own** (Escribir tu propia respuesta), **Create your persona** (Crear tu persona), **Create persona** (Crear persona), **Available variables** (Variables disponibles), **Rendered preview** (Vista previa procesada). **Variable Name**, **Question (shown to user)**, **Options** and **Value** stay unglossed, and **Multi-Select** is (selección múltiple), as in `prompts/preset-variables.md`. The **None** caption is quoted as a plain string: `**None** (Ninguna), la opción que dice "Stay anonymous"`.
- The card's *author* is **quien crea la tarjeta**. The *person-with-plus icon* is **un icono de una silueta con un signo más**, never `de una persona`, which collides with the feature term (§ 7).

## Game HUD sections and memory budget (2026-10-14)

Precedents from the #7604 / #7595 sync (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`):

- Game Mode *dialogs* (pop-up windows) are **cuadros de diálogo**, as for app dialogs elsewhere (`characters/personas.md`). The Game *dialogue box* keeps its qualifier, **el cuadro de diálogo de Game**, so the two stay distinguishable.
- *Combat panels* are **paneles de combate**; Game *logs* are **registros** (§ 3); the unbolded *Inventory* is **el inventario**, lowercase (§ 6), matching the `**Inventory** (Inventario)` gloss; Game *choices* are **elecciones** (`game/sessions-and-saves.md`); the *Journal* stays **el Journal**. Class names and `data-game-section` values stay byte-identical.
- Advanced Memory: an *excerpt* in the Setup list is **fragmento**, the word the **Moving context** bullet already uses (the priority sentence's `extractos de mensajes` is an older variant, not swept). *The memories that can be recalled* are **las memorias que se pueden recuperar**. The constants sentence now ends `el **70%** de este valor`, because the inserted budget sentence would otherwise make the bare `el **70%**` read as a share of the maximum context.

## Character recollections (2026-10-14)

Precedents from the #7605 sync (`agents/memory.md`: the new section `### Recuerdos personales de los personajes` and the Setup priority sentence):

- A character recollection is **recuerdo personal** (pl. **recuerdos personales**), always with *personal*. Bare **recuerdo** is already spent in this file on recalled memories in general (`elige los recuerdos en dos pasadas`, `compartir el acceso a su recuerdo`), so the qualifier keeps the two apart in the literal search. It also renders *personal recollections* outside code; the prompt line `Kaito's personal recollections from this scene: *…*` stays an English code span. Only the intro sentence says `su propio recuerdo de una escena`, before the term is defined.
- The setting **Character recollections** is glossed once as **(Recuerdos personales de los personajes)**; the heading and the Setup link text `[recuerdos personales de los personajes](#character-recollections)` use the same words. The later mention (the scene's section in **Access memories for this chat**) stays bare.
- The translated heading follows the file's `<a id="fixing-memory-problems"></a>` pattern: `<a id="character-recollections"></a>`, a blank line, then the heading, so the English same-file link stays byte-identical and resolves.
- The four-word copy check is described, not named: a recollection `copia cuatro palabras seguidas` and `se omite`. Not `se descarta`, which § 3 reserves for eviction. No noun was coined for it.
- *In the first person and in their own voice* is **en primera persona y con su propia voz** (narrative voice; the sentence context keeps it apart from the TTS **Voice** tab).
- Glosses: **Prepare** (Preparar), **Writing character recollections** (Escribiendo recuerdos personales de los personajes), **Manually edited** (Editado manualmente), following the file's habit of glossing status strings such as **Fixed N scenes** (Se repararon N escenas). **Resume** and **Re-scan scenes** keep their earlier treatment in the file.
- Other renderings: *knowledge start* **el inicio de su intervalo de conocimiento** (cf. `intervalos de conocimiento` in the same file); *the Helper's room for the scene* **el espacio que tiene el auxiliar para la escena** (**el auxiliar**, as in the Fix section); the *recollection run* **el proceso de escribir recuerdos personales** (not `pasada`, which the file spends on a recall pass); *out of date* **desactualizados**; *left out of prompts* **fuera de los prompts**; *never cut short* **nunca se recorta**; *the setting* **el ajuste**. An *excerpt* in the new section is **fragmento**, per the 2026-10-14 entry above; the priority sentence keeps its older `extractos de mensajes`.

## TTS emotion indicators (2026-10-17)

Precedent from the #7763 sync (`media/tts-setup.md`):

- **Roleplay speaker extractor** is glossed **(Identificación de hablantes en Roleplay)**.
- **Enable emotion indicators** is glossed **(Activar indicadores de emoción)**.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Connections redesign and HTML artifacts (2026-11-01)

Precedents from the #8464 / #8603 catch-up against Engine `staging` `6d96cf919`:

- An *account* is **cuenta**: a key, a sign-in or an address at a provider, with its saved models listed under it. The definition sentences bold the Spanish word (`Una **cuenta** es una clave, un inicio de sesión o una dirección de un proveedor de IA`, `Un **modelo** es un modelo de IA que guardaste desde una cuenta`), as `Un **lorebook** (libro de trasfondo)` does. A *connection* stays **conexión** (§ 3) wherever English still says connection, and its definition now follows English: `una API key (clave de API), una cuenta o un endpoint` (`chats/chat-settings.md`, `home/welcome.md`; `FAQ.md` without the gloss). The older `un enlace guardado a un proveedor` survives only in files English did not touch, so the `chats/chat-settings.md` citation for it in § 3 and § 7 is stale; `enlace` stays reserved.
- A *gateway* (a proxy, LinkAPI, Bifrost, LiteLLM) is **pasarela** (`Una cuenta de pasarela`, `un servidor o una pasarela conocidos`), kept apart from the network gateway **puerta de enlace** (§ 3).
- A *job* is **tarea**. **Jobs** (Tareas) is `el cuadro **Jobs**`, and **Model for** (Modelo para) takes the job after it in prose (`abrir **Model for** (Modelo para) esa tarea`). **Parallel jobs** is (Tareas en paralelo) and **Max Parallel Agent Jobs** is (Máximo de tareas de agentes en paralelo). `ui/es.json` already renders `ui.connections.connectioneditor.maxParallelAgentJobs` as "Máximo de trabajos de agentes en paralelo"; the pack keeps **tarea** so one word covers *job*. Recheck that gloss against the UI pack.
- **Main** stays English in prose as the name of the chat-reply job and of the model that holds it (`tu modelo **Main**`, `establece **Main** en el cuadro **Jobs**`), glossed **Main** (Principal) like the existing `ui/es.json` string. Glosses of the longer labels are byte-exact, capitalisation included: **Follow Main** (Seguir al principal), **follows Main** (sigue al principal), **Make … my Main** (Convertir … en mi Principal), **Make it my Main model** (Convertirlo en mi modelo principal). Status strings (**Follows Main**, **Off**, **Needs key**, **Connected**, **No key needed. Marinara uses the login on this computer.**) stay bold English with no gloss.
- **Shuffle** replaces the random pool and stays English in prose as a feature name (`a Shuffle`, `de Shuffle`, `tu Shuffle`; **Add to Shuffle** (Añadir a Shuffle), **Remove from Shuffle** (Quitar de Shuffle)); the label is glossed **Shuffle** (Aleatorio), the existing `ui/es.json` word. The heading `## Shuffle` in `connections/organizing-connections.md` stays English so `#shuffle` (linked from `chats/chat-settings.md`) resolves without an anchor. `el grupo aleatorio`, the Quick Connection Switcher and the `#the-random-pool-and-quick-connection-switcher` anchors left the connection guides with English; a bare *pool* is still **grupo** (`de tu grupo`), and the random-pool line in `TROUBLESHOOTING.md` stays while English keeps it.
- New explicit anchors follow the `<a id>` pattern: `<a id="choosing-the-model-for-each-job"></a>` and `<a id="choosing-a-model-for-one-chat"></a>` in `connections/connecting-to-a-provider.md`, and `<a id="artifacts-on-demand"></a>` before `## Artefactos bajo demanda` in `roleplay/getting-started.md`.
- The connection field once glossed **Base URL** (URL base) is now **Address** (Dirección), and an *address* in prose is **dirección**. `**Address** (también llamado Base URL)` in `connections/local-self-hosted.md` translates English's own parenthetical; the gloss sits on the field's first use in the steps. **Endpoint** stays bare English where English keeps it (that file's table header, and `media/image-providers.md`: `**Base URL** (que aparece como **Endpoint** en la conexión)`); a generic *endpoint* in prose stays the masculine loanword (`un endpoint`).
- An in-world *artifact* is **artefacto** (`crea un artefacto dentro del mundo`), the same word the pack already uses for a package or release artifact; context keeps the two senses apart. The marker "used html command" stays a quoted English string, and `/html <what you want>` stays code.
- Glosses that reuse an existing `ui/es.json` string: **HTML Artifacts** (Artefactos HTML), **Behind the scenes** (Entre bastidores), **Pictures & sound** (Imágenes y sonido), **Connect** (Conectar), **Done** (Listo), **Fallback** (Respaldo), **Documents** (Documentos).
- Glosses coined because these `connections.*` keys have no `ui/es.json` value yet; recheck them when the UI pack ships the keys: **Add account** (Añadir cuenta), **Start chatting** (Empezar a chatear), **Built-in model** (Modelo integrado), **Starred** (Con estrella) and **Star** (Marcar con estrella), with `los modelos con estrella` in prose, **Model for this chat** (Modelo para este chat), **This chat only** (Solo este chat), **If it fails** (Si falla), **Edit account** (Editar cuenta), **Replace key** (Reemplazar clave), **Delete account** (Borrar cuenta), **Search models and accounts** (Buscar modelos y cuentas), **Export all accounts** (Exportar todas las cuentas), **Move to account…** (Mover a la cuenta…). **Import account** (Importar cuenta) follows the current English, although `ui/es.json` still renders that key (`ui.panels.connectionspanel.importConnection`) as "Importar conexión".
- Carrier nouns: a *box* is **cuadro** (`el cuadro **Jobs**`), and a *picker* or *switcher* is **selector** (`el selector **Model for**`, `los selectores de conexión`, `### Selector de conexión compartido`).
- Gloss capitalisation follows the file: lowercase in `connections/decision-models.md` (**Jobs** (tareas), **Behind the scenes** (entre bastidores), **Model for** (modelo para)) and in the NanoGPT usage steps of `connections/providers-reference.md` (**Usage and balance** (uso y saldo), **Shuffle** (aleatorio)); sentence case elsewhere.
- A gloss copies its label's ellipsis byte for byte: `**Make ... my Main** (Convertir ... en mi Principal)` in `FAQ.md` and `chats/managing-chats.md`, `**Make … my Main** (Convertir … en mi Principal)` in `connections/connecting-to-a-provider.md`, plus (Buscar modelos o pegar un ID…), (Hacer predeterminado para…) and (Mover a la cuenta…). U+2026 therefore now also appears inside four Spanish glosses; the § 5 note that it sits only in English labels and quoted strings predates this cycle.
- When English puts a list of glossed labels inside its own parentheses, they become em dashes so the glosses do not nest: `insignias como la tarea que hace —**Main** (Principal), **Agents** (Agentes), **Images** (Imágenes)—,`. When English wraps a single label in parentheses, the gloss follows a comma inside them: `(**Edit account**, Editar cuenta)`.
- When English deletes the sentence that carried a label's first glossed use, the gloss moves to the label's next use in that file, even on an unchanged English line: **Save** (Guardar) and **Send Test Message** (Enviar mensaje de prueba) in `connections/subscription-clis.md`, **Connections** (Conexiones) in `connections/providers-reference.md`. In `connections/decision-models.md`, **Thinking** (razonamiento) moved up to its new first use.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Precedents from the #8654 / #8657 / #8646 catch-up against Engine `staging` `7450d4e70`:

- Faceted sprite names (`characters/sprites.md`): the extra words are *más palabras después de la expresión*, *de la más importante a la menos importante*; *outfit* is **atuendo** (the pack's existing word) and *condition* **estado**; the full faceted name is **nombre completo** (`happy_pajamas`), and `_01` is *un número final*. The fallback reads `primero se quita la última palabra`. English names no "facet", so no noun was coined.
- *Rigged* is **con rigging**, extending the loanword already in the file (`Codex hace el rigging de la imagen`); *to rig* is **hacer el rigging de**. Its first use in `agents/avatars.md` carries the gloss `con rigging (con un esqueleto para animarlo)`, in the pack's plain `term (gloss)` shape; the heading is `## Avatares GLB y FBX: modelos con rigging`, and `agents/built-in-agents.md` says `modelos GLB y FBX con rigging cuyos huesos se asignan por su nombre`. A *rig* as an object is **esqueleto** (`Los esqueletos de Mixamo…`), *bones* are **huesos**, and matching by name is **asignar … por su nombre**, the file's verb for auto-matched faces.
- *A-pose* is **pose en A**, after the file's `pose en T`. *Facing away* is **de espaldas**; *made in centimetres* **que se hicieron en centímetros**.
- *Blend shapes* stay an English loanword, feminine like the file's `una shape key (clave de forma)`: `las blend shapes del modelo (shape keys o morph targets)`, and `sin blend shapes` without an article. *Talking nods* are **gestos de asentir al hablar**; *an open jaw* **una mandíbula abierta**; *embedded* **incrustado**.
- Glosses coined because `ui/es.json` has no value for `avatars.setup.kind.glbFbx`, `avatars.glbFbx.title` or `avatars.glbFbx.import`; recheck them when the UI pack ships the keys: **GLB or FBX model** (Modelo GLB o FBX), **Import GLB or FBX** (Importar GLB o FBX), after **Import PMX or ZIP** (Importar PMX o ZIP). **Faces and mouth shapes** keeps its earlier gloss in the file and stays bare in the new section.
- The FBX exporter options **Embed Media** and **Embed Textures** stay bare, like the file's other third-party 3D-app labels (**Get Extensions**, **Preferences**, **File → Export → VRM (.vrm)**); the sentence explains them.
- Profile builder (`chats/settings-profiles.md`): a *slot* stays **espacio**, a *field* **campo** (`un campo de un solo elemento`), a *library sidebar* **barra lateral de biblioteca**, and that bullet's *editor* is **el creador**, the file's word for the builder. Multi-select is `mantén pulsada la tecla Ctrl (Command en macOS) para elegir varios elementos` (§ 1: `pulsa` is for keys); the phone's *selection controls* are **controles de selección**. **Tools** (Herramientas) is the `ui/es.json` value of `chat.settingsProfile.builder.slot.tool`. **Clear selection** (Borrar la selección) and **None** (Ninguno) reuse the wording of other keys (`ui.panels.backgroundpicker.clearSelection`, `commandCenter.values.none`) because `chat.settingsProfile.builder.clear` and `chat.settingsProfile.builder.none` have no value yet; recheck them.
- New anchor: `<a id="glb-and-fbx-avatars-rigged-models"></a>` before `## Avatares GLB y FBX: modelos con rigging`, linked as `[Avatares GLB y FBX]` from the VRM section and the export checklist.

## Embedding test, scoped regex favorites and Termux upgrades (2026-11-02, #8681)

Precedents from the #8681 catch-up against Engine `staging` `db2d6ead7` (`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`, `extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`):

- **Embedding provider** is glossed (Proveedor de embeddings) and is masculine in prose (`ni un **Embedding provider** propios`, `si define uno, el de su **Embedding provider**`); **Same as this provider** is (Igual que este proveedor). The prose keeps **conexión** wherever English still says connection. Like **Import account** on 2026-11-01, these follow the current English: `ui/es.json` still renders `ui.connections.connectioneditor.embeddingConnection` and `ui.connections.connectioneditor.sameAsThisConnection` from the old English ("Conexión de embeddings", "Igual que esta conexión"). Recheck them when the UI pack catches up.
- **Built-in model** keeps (Modelo integrado) in the lorebook picker. **Local Model (sidecar)** left `lorebooks/semantic-search.md` with English and stays where English still has it (`agents/memory.md`, `connections/local-model.md`, `home/professor-mari.md`).
- **Semantic search (embeddings)** is glossed (Búsqueda semántica: embeddings), the `ui/es.json` value "Búsqueda semántica (embeddings)" with § 5's colon instead of the file's old nested parentheses. The heading is `## El panel Semantic search (embeddings)`.
- **Advanced** (Avanzado) and **More** (Más) in the connection editor reuse other `ui/es.json` keys (`settings.tabs.advanced.label`, `navigation.topbar.more`) because `connections.editor.section.advanced` and `connections.editor.more` have no value yet. **Test embedding** (Probar embedding) is coined, after (Probar conexión): `connections.embeddingTest.button` has no value. Recheck all three when the UI pack ships those keys. The result string follows the file's quoted-string habit: "1536 dimensions" (1536 dimensiones).
- Scoped regex: in prose the mode is **el modo de Scoped Regex Scripts** (the section name stays English, as in the heading of `extending/regex-scripts.md`). **Use preset default** (Usar el valor predeterminado del preset) and **Scoped regex default** (Valor predeterminado de los regex limitados) are the `ui/es.json` values, the latter as already glossed in `prompts/presets.md`. **Reset View** (Restablecer vista) is the `ui/es.json` value; `chats/chat-settings.md` keeps its descriptive (la flecha circular). *Overrides it for this chat* is **lo anula para este chat**; a per-script switch **es propio del script**. The English parenthesis holding only a "see …" link after a glossed label became a separate `Consulta [...]` sentence, so no parentheses stack.
- New anchors: `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` before `### El ajuste por chat Scoped Regex Scripts` and `<a id="choosing-the-default-profile"></a>` before `## Elegir el perfil predeterminado` (`chats/settings-profiles.md`), because English now links both by fragment.
- Termux: *upgrade all packages* is **actualizar todos los paquetes** (§ 3's **actualizar**; *upgrade* gets no separate word); *Termux libraries* are **bibliotecas de Termux**; *press Enter to keep your current one* is **pulsa Enter para conservar el actual** (§ 1: `pulsa` for keys). The heading `### Termux: CANNOT LINK EXECUTABLE "node"` keeps the English error text byte-exact, so its slug matches English without an anchor. The status **Could not verify that this Marinara Android build can safely read your stored data** stays bold English with no gloss, like the file's other error strings; **Install / Start Marinara** stays bare, like its later mention in `TROUBLESHOOTING.md`; the APK is **el APK**, the file's gender.

## GPT Image 2.6 and animated GIFs (2026-11-05, #8872)

Precedents from the #8872 sync (`media/image-providers.md`, `development/optional-agent-packages.md`):

- **Image quality** is glossed (Calidad de imagen) and its option **Max** (Máxima), the `ui/es.json` values of `ui.connections.connectioneditor.gptImageQuality` and `imageQualityMax`; the feminine agrees with *calidad*. `prompts/generation-parameters.md` leaves its long reasoning-level list bare; a single option value takes the gloss, as **Max** (Máximo) does in `game/hud-widgets.md`.
- A *still* or *still picture* is **imagen fija** (the `game/storyboard.md` word), a GIF *frame* is **fotograma**, a *looping GIF* is **un GIF en bucle**, plural **GIFs**. Quoted Engine errors stay English, as in `media/scene-video.md`.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed (Encabezados de solicitud personalizados), the `ui/es.json` value of `settings.connection.customHeaders.label`. It also fits the pack's own words: *headers* are **encabezados** (`REMOTE_ACCESS.md`), a *request* is **solicitud** and *custom* is **personalizado**. **API key** takes its usual (clave de API) at its first bold use, and **Video defaults** (Valores predeterminados de video) and **Test video** (Probar video) follow `media/scene-video.md`.
- The heading is `## Usar un proxy con autenticación`, infinitive like `## Usar imágenes de referencia`, with `<a id="use-an-authenticated-proxy"></a>` and a blank line above it. Both same-file links use that heading as link text.
- A network *proxy* stays **proxy** (as in `proxy inverso`), not **pasarela**, which the 2026-11-01 entry reserves for gateway accounts. *A proxy in front of ComfyUI* is **un proxy delante de ComfyUI**. An auth *scheme* (`Basic ...`) is **esquema**, and *sent as-is* is **se envía tal cual**. *Credentials* are **credenciales**, the token is **el token** (masculine, § 3), and *non-secret headers* are **encabezados adicionales que no sean secretos**.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- **Apply to** (Aplicar a) and **Choose Folder** (Elegir carpeta) are the `ui/es.json` values of `spriteLayoutApplyTo` and `chooseFolder`. **Music folder on this device** keeps (Carpeta de música en este dispositivo), now at step 3 of the new section because the Off bullet's label changed.
- Coined, because `ui/es.json` has no values for the new keys yet (recheck when they ship): **Default music folder on this device** (Carpeta de música predeterminada en este dispositivo); **This chat** (Este chat), after **This chat only** (Solo este chat) in `connections/connecting-to-a-provider.md`; **All chats (default)** (Todos los chats: predeterminado), with § 5's colon instead of nested parentheses; **Use default** (Usar la predeterminada), feminine for *carpeta*; **Unlink from** (Desvincular de); and **Reinstall** (reinstalar), lowercase like (tareas) and (decisión) in `connections/decision-models.md`.
- Left bare: the statuses **In use:**, **From**, **Default**, **Needs reinstall** and **Not set up**, and later repeats of **This chat**.
- The heading is `### Usar una carpeta distinta para un chat o personaje`, infinitive like `## Usar tus propios archivos de música`, with `<a id="use-a-different-folder-for-a-chat-or-character"></a>` and a blank line above it; the `game/game-assets.md` link uses it as link text.
- A branch is **rama**, a group chat **chat grupal**, the runtime **entorno de ejecución**, settings profiles **perfiles de ajustes**, and *add* stays **agregar**. A chat **reproduce música de** a folder (`Un chat reproduce música de la carpeta equivocada`), and each story **suena con su propia banda sonora**. A typed path is **una ruta de carpeta escrita a mano**. **Unlink from** (Desvincular de) **seguido del nombre del personaje** keeps the verb singular.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 sync (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- **Open character card** (Abrir la tarjeta de personaje) is the `ui/es.json` value of `ui.chat.chatsettingsdrawer.openCharacterCard`, written after a comma inside the parentheses like the table's other tooltips (**Remove from chat**, Quitar del chat). **Add Character** and **Chat Settings** keep their first-mention glosses earlier in the file and are bare in the new rows. A member's *full card* is **la tarjeta completa de un miembro**; members already in the chat **aparecen marcados**; *add or remove* is **agregar o quitar**.
- **Game Assets Music Folder** is left bare, like **Game Assets music folder** in the Custom Music Library bullet of the same file; the `ui/es.json` value "Carpeta de música de Recursos del juego" is not used because the pack keeps Game Assets in English. The label takes the carrier noun **el campo**. A chat **reproduce música de Game Assets**; *use the default* is **usar la predeterminada**, feminine for *carpeta* as in **Use default** (Usar la predeterminada).
- **On this device** keeps (En este dispositivo). *A voice server on your computer or private network* is **un servidor de voz en tu computadora o en tu red privada** (the file's **servidor de voz** and **computadora**), with **u otro** because *o* becomes *u* before an *o* sound. The feature is the subject: **Si Text to Speech ya usa PocketTTS…**.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 sync (`CONFIGURATION.md`) and the #8951 developer-docs sync (`development/optional-agent-packages.md`), against Engine `dd85f7b40d`:

- The *hosts file* is **el archivo hosts** (the file name stays as plain text, not a code span, like the English) and a *DNS server* is **servidor DNS**, plural **los servidores DNS**; *in the hosts file or DNS* is **en el archivo hosts o en el DNS**. Both are coined: the pack had neither term before. *Asks the DNS servers directly* is **consulta directamente a los servidores DNS**. The *notices server* is **el servidor de avisos**, after **el archivo de avisos** in the table. `$PREFIX/etc/resolv.conf`, `8.8.8.8` and `8.8.4.4` stay byte-exact code spans; *the ones in* a file is **los de**, and *Google's* follows the addresses as **de Google**; *unless you edit* is **salvo que edites**.
- *Names that only your local network knows* is **los nombres que solo conoce tu red local** (**red local** as in `installation/macos-linux.md`); *short names without a domain other than `localhost`* is **los nombres cortos sin dominio distintos de `localhost`**, closer to the English than the `TRUSTED_HOSTS` row's **nombres de LAN de una sola etiqueta**. *On Termux* is **En Termux**, the pack's form. *When an outbound proxy is on* is **cuando hay un [proxy saliente] activado**, the link text lowercased from the heading `### Proxy HTTP saliente`.
- In the `MARINARA_NOTICES_URL` row, *its host* is **El nombre de host de la URL** (the file's **nombre de host**), so it is not read as the multiplayer **anfitrión**; the trailing link repeats the row above's `Consulta [Avisos de Marinara](#marinara-notices).`
- The developer heading is `### Capability API 1.817: avisar a un paquete de que se creó una rama de un chat`, infinitive like 1.814 and 1.815, with `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>` and a blank line above it, like every sibling Capability API heading in the file. *A chat is branched* is **se crea una rama de un chat** (**rama**, never **bifurcación**, per the branch row); the *branch route* is **la ruta que crea la rama** (coined).
- *Awaits it once* is **lo llama una vez y espera a que termine**; *logged and ignored* is **se registran y se ignoran** and *either way* **de todos modos**, both from the file's scene `release` bullet. *Soft seam* stays **interfaz flexible**, and *older Engines* **los Engines anteriores**, as in 1.816. *Must still cope when it is missing* is **debe seguir funcionando cuando falta la llamada**, naming the call. *Add a method* keeps the file's **añadir** (as in 1.391), not the user guides' **agregar**. The section keeps the English hard line breaks, like 1.391 below it.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (editor de interfaz), **Whole app** as (toda la app) and **Choose what to change…** as (Elegir qué cambiar), capitalized like the other button glosses; the heading is "Fondo de la app y Accent Color". The steps use the pack's "Haz clic en" and "menú desplegable".

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (Alternativas de campos de la tarjeta) at its first bold use in `creating-and-editing-characters.md` and again in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives** (Ajustes del chat → Alternativas de campos de la tarjeta) pair. The first rule never names the label; it writes **Chat Settings** bare. **Original** stays unglossed in the paragraph: the file already writes **el campo original** (`:171`, `:187`) and **original** bare at `:147`, so a parenthetical would only repeat the surrounding Spanish.
- The title in step 2, **Backstory alternative 1**, follows the app's `ui.cardFields.alternativeTitle` (**Alternativa {{index}} de {{field}}**) with `chat.settings.inlineEditor.fields.backstory` = Trasfondo, so the gloss reads (Alternativa 1 de Trasfondo) instead of leaving the example untranslated.
- *Optional* opens step 2 as **Opcional:** (`agents/custom-agents.md:184`). *Up to 60 characters* is **hasta 60 caracteres**, used in place of the usual "máximo"; *leave the name empty to keep the numbered title* is **Deja el nombre vacío para conservar el título numerado**, with **conservar** as in `settings/settings-overview.md:138`.
- *Pick* in the new paragraph is **Elige**, as in the section's steps; **la elección** is the noun. *Applies from the next reply* is **se aplica desde la siguiente respuesta**. **Persona del chat** stays unglossed: the file glosses **Persona** at its first use. *Is hidden* is **está oculta**, the form `TROUBLESHOOTING.md:493` uses for a section that stays hidden (**La sección permanece oculta**).
- The first rule keeps **Un chat solo puede usar una alternativa por campo** and adds **o elegir otra en Chat Settings**, with Chat Settings bare as in the rest of the file.
- In the personas bullet, *name each alternative* is **poner nombre a cada alternativa**, extending the pack's **poner(le) nombre a …** at `connections/local-self-hosted.md:14` (**ponerle nombre a la cuenta**); *switch between them* is **cambiar entre ellas**; the path is **Chat Settings → Card Field Alternatives** (Ajustes del chat → Alternativas de campos de la tarjeta), one gloss pair covering both labels of the bold span.

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page reuses the shipped Game Mode vocabulary instead of coining: *ruleset* **el conjunto de reglas**, *sheet* **la ficha**, *check* **la prueba**, *skill* **la habilidad**, *difficulty* **la dificultad**, *turn* **el turno**, *swipe* **el swipe** (with *(respuesta alternativa)*), *branch* **la rama**. *Dice card* is **la tarjeta de dados**, as in `game/dice-and-skill-checks.md`; *tracker panel* stays **Tracker Panel**, the label `roleplay/hud-and-trackers.md` uses; *pool* is **la reserva** where the English means a sheet resource, the same split `game/rulesets.md` makes.
- Its labels take the pack's gloss form (English bold, Spanish in parentheses): **Ruleset** *(Conjunto de reglas)*, **blank sheet** *(ficha en blanco)*, **Build sheet** *(Crear ficha)*, **Open sheet** *(Abrir ficha)*, **Remove sheet** *(Quitar ficha)*, **Add missing sheets** *(Añadir las fichas que faltan)*, **No sheet:** *(Sin ficha)*, **Give Mira a sheet** *(Dar una ficha a Mira)*, **Edit ruleset sheet** *(Editar ficha del conjunto de reglas)*, **Save sheet** *(Guardar ficha)*, **Rest** *(Descanso)*. **Add missing sheets** runs bare after its first gloss, like the pack's other labels.
- **None** in the picker is *(Ninguno)*, after `roleplay/scenes.md`'s **None** (Ninguno); the UI string `chat.settings.ruleset.none` says **Ninguno** too. **Success** and **Failure** are glossed *(Éxito)* and *(Fallo)*, matching `game/dice-and-skill-checks.md`'s banner glosses.
- *Impersonate* stays English, glossed *(Suplantar)* at its first mention here (the UI string `settings.quickReplies.impersonate.label` says **Suplantar**); *Connection* keeps **Connection** *(Conexión)* as in `chats/chat-settings.md`. A *multiplayer room* is **una sala multijugador**, the pack's form.
- UI cross-references quote the pack's own translated label in straight ASCII double quotes (the pack bans curly quotes in prose) and use **→**: `chat.settings.ruleset.removeMessage` says "Añadir las fichas que faltan" and `Ajustes del chat → Conjunto de reglas`. Key names remain English.
- `game/rulesets.md` gains the Roleplay link after the two source bullets and, with it, `<a id="get-a-ruleset"></a>` above **Obtener un conjunto de reglas**, because the new page links `#get-a-ruleset` and translated headings produce no English slug.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, "Los tres colores", against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The verb is **escalar**: "El control deslizante escala la transparencia guardada en el color del cuadro del mensaje". *Alpha* is **el alfa**, kept Latin in the code spans. *Fill* is **el relleno**, after `appearance/custom-css-themes.md`'s **Background Color** rellena; *chat widget* is **el widget del chat**. The new paragraph reuses the file's existing **Apply preset colors** (Aplicar colores del preset) gloss, capitalised after the bold label as this file does, and runs the label bare afterwards.

### 2026-11-19: Connections and Public Face

- **Voice settings** (Ajustes de voz), in `es/conversation/calls.md`.
- **Who speaks** (Quién habla), in `es/conversation/calls.md`.
- **Public Face** (Imagen pública), in `es/characters/creating-and-editing-characters.md`.
- **Others' Public Faces** (Imágenes públicas de los demás), in `es/chats/group-chats.md`.
- **Send Public Faces** (Enviar imágenes públicas), in `es/chats/guided-and-impersonate.md`.
- 2026-11-24, ntfy push notifications in `es/settings/settings-overview.md`: *push notification* is **notificación push**; the ntfy *topic* is **el tema** (**Topic** (Tema)), even though **tema** also means a theme elsewhere; `ntfy` stays lowercase and undeclined after a carrier noun (`la app de ntfy`, `servidor de ntfy`).
- 2026-11-24, Connections quick wins (#9760): the **Jobs** box is gone, so `el cuadro **Jobs**` becomes `el resumen **Jobs**` (top of the panel) or `la página **Jobs**` (the full list), keeping the (Tareas) gloss; a job's gear is `el engranaje junto a **Voice**`. Coined glosses (no `ui/es.json` value yet): **All jobs** (Todas las tareas), **Own model** (Modelo propio), **Follow Agents** (Seguir a los agentes), **Saved** (Guardados), **Browse all N models** (Explorar los N modelos), **Sort: Custom** (Orden: personalizado); **All** (Todos) is the `ui/es.json` value. **Low balance** and **No credit left** stay bare like the other status strings; a gloss on a new first use moves up from the later mention. **Starred** keeps (Con estrella), not the UI pack's "Favoritos".

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** the empty **Steps** and **Prompt guidance** fields show the placeholder *Automatic (23)*, which `ui/es.json` renders *Automático (23)*; the new paragraph keeps the English label (§ 5) and writes **Automatic** (Automático), the file's own gloss for the transparent-background option; the defaults-table cell is plain **Automático**. *Prompt guidance* in prose is **la guía del prompt** (`ui/es.json`); decimals take a comma (**5,5**) while model names keep **V4.5**. **Style fidelity (V4.5 only)** runs bare because the sentence names **la fidelidad de estilo**. NovelAI's currency **Anlas** stays Latin (5 Anlas por imagen).

## v2.5.3 catch-up (2026-11-28, Engine `f9fdcdb48d`)

Precedents from the catch-up of the English changes since `3e8a0f5687`:

- A *network share* is **recurso compartido de red** (later **el recurso compartido**), a new term; *another drive* is **otra unidad**, and the *in-app folder browser* is **el explorador de carpetas de la app**. **Browse** is (Explorar) and **SillyTavern folder path** is (Ruta de la carpeta de SillyTavern), both `ui/es.json` values; **Not found** and **Marinara can only read folders inside your home folder** stay bare English like the file's other error strings. New anchors: `<a id="cannot-access-a-network-or-external-folder"></a>` in `TROUBLESHOOTING.md` and `<a id="storage"></a>` before `## Almacenamiento` in `CONFIGURATION.md`, which English now links by fragment.
- Ruleset sheet display: a *check value* is **valor de prueba** (*check* stays **prueba**), a *proficiency tier* is **nivel de competencia**, shortened to **nivel**, and a *roll-under* is **una tirada por debajo**. In `roleplay/rulesets.md` the rank-display options are glossed with § 5's colon, **Dots (●●○)** (Círculos: ●●○), keeping that file's **círculos**; `extending/ruleset-sheets.md` keeps its own **puntos**. In `appearance/custom-css-themes.md` the example list rows translate their example names (**Salud**, **Equipo**), as `extending/ruleset-sheets.md` already does.
- Agent guides: **Read how this agent works** (Leer cómo funciona este agente) is the `ui/es.json` value; **View source** (Ver el original), **Show older versions** (Mostrar versiones anteriores) and **Show fewer versions** (Mostrar menos versiones) are coined (no `ui/es.json` value yet). **What's new** (Novedades) moved its gloss up to its new first use in `agents/agents-overview.md`. A *topic guide* is **guía por tema**.
- Professor Mari's floating window: *to float* is **hacer flotar**, *to dock* **acoplar**, *picture-in-picture* **imagen en imagen**, the *editor companion* **acompañante del editor**. **Float Prof. Mari** (Hacer flotar a Prof. Mari) and **Dock Prof. Mari back** (Volver a acoplar a Prof. Mari) are the `omnibar.float.*` values (2026-12-01; were coined with "Professor Mari"); **Back to Search** (Volver a la búsqueda) is the `ui/es.json` value. The permissions mode *Workspace* stays English behind the carrier noun, **el modo Workspace**, like **modo Manual**.
- Image edits: **Strength** (Intensidad), **Apply edit** (Aplicar edición), **Inpaint image** (Aplicar inpainting a la imagen), **Noise** (Ruido), **Reuse original seed** (Reutilizar semilla original), **Edit image** (Editar imagen), **Edit avatar** (Editar avatar) and **Use as avatar** (Usar como avatar) are all `ui/es.json` values. A *painted mask* is **máscara pintada**, the *source canvas* **lienzo de origen**.
- Portraits: **Revert to card portrait** (Volver al retrato de la tarjeta) and **Rewrite portrait prompts with AI** (Reescribir los prompts de retrato con IA) are coined; **Use expression sprites for tracker portraits** (Usar sprites de expresión en los retratos de los trackers) is the `ui/es.json` value.
- New packages: *love interests* are **intereses amorosos**, *side stories* **historias secundarias**, *stamina timers* **temporizadores de energía**, *the house* in Blackjack **la banca**. Package currencies (Starlight) and in-package tab names (**Nook**, **Journal**, **Album**, **Menagerie**, **Lines & Veils**) stay English and unglossed; **Remind Me** is glossed (Recuérdamelo). *Requires Engine 2.5.1+ (below 4.0.0)* is **necesita Engine 2.5.1+ (por debajo de 4.0.0)**.
- Developer docs: a *catalog lane* is **el catálogo de cada canal** (§ 3 **canal**); *sidecars* generated beside the index are **archivos auxiliares**; *commit X* is **haz commit de X**.

These are translation choices, not a new native-reader review.

## Security follow-ups (2026-11-28, #9918, #9920, #9924)

Precedents from the sync of `REMOTE_ACCESS.md`, `CONFIGURATION.md`, `TROUBLESHOOTING.md`, `data/backup-and-restore.md`, `extending/custom-tools.md` and `home/professor-mari.md` against Engine `4aee33b507` (manifest source commit stays `f9fdcdb48d`):

- The new heading is `### Añadir un encabezado de reenvío`, infinitive like `### Configurar el secreto de admin en .env`, under `<a id="add-a-forwarding-header"></a>`; *forwarding header* stays **encabezado de reenvío**, as the file already had it. The English now links three translated headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` were added above them.
- *This computer's own name* is **el propio nombre de esta computadora**; *single-label names* stay **nombres de una sola etiqueta**; *the address bar* is **la barra de direcciones**. The new Troubleshooting causes are Spanish (**Marinara pide iniciar sesión con un nombre local.**, **Demasiados secretos de admin incorrectos.**); **429 Too Many Requests** keeps the file's gloss (429 Demasiadas solicitudes). **These can open Marinara without a password:** stays bare, like the file's other status strings without a gloss.
- Install-only settings reuse the shipped glosses; **Permissions mode** is (Modo de permisos), after the pack's **modo de permisos**.
- *Dependency patches* are **parches de dependencias**; *symbolic links* **enlaces simbólicos**; *background jobs* **procesos en segundo plano**; a *secret token* in a webhook address is **un token secreto**.

These are translation choices, not a new native-reader review.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

Precedents from the sync of `prompts/macros.md` and `chats/group-chats.md` against Engine `ef8c52e6bd` (manifest source commit stays `f9fdcdb48d`):

- The new heading is `### Hacer referencia a otra tarjeta por su ID`, an infinitive, under `<a id="reference-another-card-by-its-id"></a>`; the macro table and `chats/group-chats.md` link it with that text. The verb stays the file's **referirte a**, and *a reference* is **una referencia**.
- A *field word* is **una palabra de campo**; the *card ID macro* is **la macro con el ID de la tarjeta** (feminine, as in `prompts/macros.md`). A *turn* in an Individual group is **el turno**; *knowledge range* is **el intervalo de conocimiento** (`agents/memory.md`). *RPG attributes* are **atributos RPG** (`characters/personas.md`) and *tracker defaults* **los valores predeterminados de los trackers**.
- About Me, Convo Behavior, Creator, Version and Tags stay English, like the file's other card field names.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the sync of `agents/hierarchical-maps.md`, `chats/chat-settings.md` and `development/frontend.md` against Engine `4fde7f0e34`, and of `media/tts-setup.md` against `3b0b4a2342`:

- New anchors: `<a id="which-location-text-the-model-reads"></a>` above `### Qué texto de la ubicación lee el modelo` and `<a id="choose-a-destination-and-how-to-travel"></a>` above `### Elegir un destino y cómo viajar`, which the awareness-summary bullet and step 4 of the Story location steps link; `<a id="panel-system-componentspanels"></a>` above `` ### Sistema de paneles (`components/panels/`) `` in `development/frontend.md`, the target of the Panels bullet's link. The renamed Troubleshooting entries (`### El viaje en cola dice Needs review`, `### El viaje paso a paso no avanza`, `### Un lugar muestra No available route from here`) and `## Encontrar un ajuste` / `## Mantener secciones en Quick Access` are not linked and carry none.
- World Maps labels are package strings with no `ui/es.json` key, so these glosses are coined: **Step by step** (Paso a paso), **Travel now** (Viajar ahora), **Shortest route** (Ruta más corta), **Next stop** (Siguiente parada), feminine (`la **Next stop**`), **Replace move** (Reemplazar movimiento), **Show in bar** (Mostrar en la barra) with **As much as fits** (Todo lo que quepa), **Current place only** (Solo el lugar actual), **Current and two above** (El actual y dos por encima) and **Full path** (Ruta completa), and **Leave** (Salir), **Enter** (Entrar), **Nearby** (Cerca). **No available route from here** stays bare like the other status strings. **Talk to Party** (Hablar con el grupo) and **Talk to GM** (Hablar con el GM) copy `game/getting-started.md`.
- **Needs review** (necesita revisión) lost its old sentence, so its gloss moved to the new first use (`agents/hierarchical-maps.md:255`).
- Terms: a *stop* is **una parada**, *queued travel* **el viaje en cola** (*to queue* **poner en cola**), *step-by-step travel* **el viaje paso a paso**. The location control is **la barra Story location**, replacing **el control**; the map stays **el Story map**, **el mapa de la historia** in prose, and the phone's map pin is **el pin**.
- The new field table glosses the file's prose words: **Public description** (Descripción pública), **Private model memory** (Memoria privada del modelo), **Awareness summary** (Resumen orientativo); the paragraph below the table runs **Private model memory** bare.
- Chat Settings: **Search settings…** (Buscar en la configuración…) is `settings.common.search` with the label's ellipsis; **Pin Translation to Quick Access** (Fijar Traducción en Acceso rápido) takes **Traducción** from `ui.chatSettings.translationsection.translation` and **Acceso rápido** from `settings.common.quickAccess`; **Edit** (Editar), **Done** (Listo). Quick Access runs bare in prose, and the section pin is **la chincheta**, as in `chats/group-chats.md`.
- Top bar (`development/frontend.md`): the *Home browser tab strip* is **la tira de pestañas del navegador de Inicio**, the *pasta logo* **el logo de pasta**, an *upright phone* **un teléfono en vertical**.
- Narrator source (`media/tts-setup.md`): **Narrator source** (Fuente del narrador) and **Same as character voices** (Igual que las voces de los personajes) are coined; **This device** (Este dispositivo) and **Local PocketTTS** (PocketTTS local) are `ui/es.json` values; **Built-in model (TTS)** takes the pack's **Built-in model** gloss (Modelo integrado), without the "(TTS)" of the `ui/es.json` value. The *main voice model* is **el modelo de voz principal**, a *source* **la fuente**, the *character voices' model* **el modelo de las voces de los personajes**; Auto-play stays English. **Roleplay speaker extractor** (Identificación de hablantes en Roleplay) moved its gloss to the new first mention in the narrator section (`:106`); the emotion-indicators sentence and the **Speak** bullet run it bare, the bullet as **la identificación de hablantes**.
- Residuals: the **Search settings…** gloss borrows the app's Settings search wording; "Buscar ajustes…" may fit better once `chat.settings.find.placeholder` has a value. `chat.settings.quickAccess.*` and `tts.narratorSource.*` have no `ui/es.json` value yet either. `development/frontend.md` says **navegador de Inicio**, while `agents/noodle.md` and `development/optional-agent-packages.md` say **navegador de Home**.

These are translation choices, not a new native-reader review.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **el peso**; the input is **el campo** (`los campos de peso`). A model's *chance* is **la probabilidad**, its *share* **la proporción**.
- **Weighted Shuffle** is glossed (Aleatorio ponderado), after **Shuffle** (Aleatorio); lowercase (aleatorio ponderado) in the `features.md` table, like its neighbours. The switch heading is `### Aleatorio ponderado`; the guide heading is `### Elegir algunos modelos más a menudo`.
- **Skipped** is a status string: bold English, no gloss, like **Off** and **Needs key**.
- *Waiting for review* is **pendiente de revisión**; *untick* is **desmarcar**; *on average* is **en promedio** (neutral, not `de media`); an out-of-range value *moves to the nearest limit*, **se ajusta al límite más cercano**.
- `ui/es.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/es.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (Servidor de voz propio) and **Own music server** (Servidor de música propio) are coined after the pack's **Own decision server** (Servidor de decisiones propio). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/es.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (Hacer flotar los chats) follows **Float Settings**; **Drag and drop it** (Arrástralo y suéltalo) and the card title **Floating Windows** (Ventanas flotantes) are coined. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **vectores de búsqueda**; a *range export* is **una exportación de un intervalo**, after **Export a range** (Exportar un intervalo).

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/es.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (Campos de personaje) and **Default custom fields** (Campos personalizados predeterminados) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability APIs 1.848–1.851 (2026-12-06, #10311)

- `development/optional-agent-packages.md`: lorebook *claim* / *claimant* is **reclamación** / **reclamante** (*to claim* **reclamar**); *bottom sheet* is **panel inferior**; *minimize bubble* is **minimizar en burbuja**; *pop-out* is **abrir en ventana separada**; quoted UI strings `"Add all"` and `"Handled by <package name>"` stay byte-exact English.
- New headings carry English anchors: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>` and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>`.

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

- New anchor: `<a id="folders-inside-folders"></a>` above `### Carpetas dentro de carpetas` in `characters/library-organization.md`. `characters/personas.md`, `chats/managing-chats.md`, `connections/organizing-connections.md`, `extending/regex-scripts.md`, `extending/custom-tools.md`, `lorebooks/overview.md` and `prompts/presets.md` link it as `[Carpetas dentro de carpetas]`.
- A *subfolder* is **subcarpeta** (`game/game-assets.md`), *to nest* **anidar(se)** (`lorebooks/entries.md`), the *top level* **el nivel superior**. *The folder above it*, where a deleted folder's contents go, is **la carpeta que la contenía**, or **esa otra carpeta** where the sentence has already named it.
- `ui/es.json` has no `ui.folders.newSubfolder` or `ui.folders.moveFolder` value yet, so **New subfolder** (Nueva subcarpeta), after **New Folder** (Nueva carpeta) and **Create subfolder** (Crear subcarpeta), and **Move folder** (Mover carpeta), after **Move to folder** (Mover a una carpeta), are coined; recheck them when the UI pack ships those keys. **Top level** (Nivel superior) reuses **No folder (top level)** (Sin carpeta, nivel superior) and `ui.lorebooks.lorebookfolderrow.topLevel`. **Delete folder** (`ui.folders.deleteTitle`) replaces **Delete Folder** in `chats/managing-chats.md` and keeps (Eliminar carpeta), as in `lorebooks/entries.md`.
- The example folder name **Fantasy** becomes **Fantasía**: it is a name the reader types, not a UI string.

These are translation choices, not a new native-reader review.

## Wardrobe, cards and floating panels (2026-12-08)

New glosses accepted in the independent AI-assisted review for #10070, #10079 and #10086. These current guide precedents supersede older UI-coverage notes where the shipped UI now supplies the labels. Existing per-file gloss frequency and established terms still apply.

| English label | Accepted gloss | Guide evidence |
| --- | --- | --- |
| **Add image** | (Añadir imagen) | `characters/creating-and-editing-characters.md:248` |
| **Add outfit** | (Añadir atuendo) | `characters/creating-and-editing-characters.md:242` |
| **Add transformation** | (Añadir transformación) | `characters/creating-and-editing-characters.md:242` |
| **Adjust crop** | (Ajustar recorte) | `characters/creating-and-editing-characters.md:275` |
| **Avatar while worn** | (Avatar mientras se lleva puesto) | `characters/creating-and-editing-characters.md:275` |
| **Change outfits and forms from the story** | (Cambiar los atuendos y las formas según la historia) | `agents/built-in-agents.md:198` |
| **Character references without their art style** | (Referencias de personaje sin su estilo artístico) | `media/image-providers.md:259` |
| **Chat Settings › Wardrobe** | (Ajustes del chat › Vestuario) | `characters/creating-and-editing-characters.md:244` |
| **Current Wardrobe** | (Vestuario actual) | `characters/creating-and-editing-characters.md:269` |
| **Default (name)** | (Predeterminado: nombre) | `characters/creating-and-editing-characters.md:253` |
| **Edit in card** | (Editar en la tarjeta) | `chats/chat-settings.md:51` |
| **Form** | (Forma) | `characters/creating-and-editing-characters.md:257` |
| **Images › Sprites** | (Imágenes › Sprites) | `characters/creating-and-editing-characters.md:271` |
| **Move to Characters** | (Mover a Personajes) | `characters/personas.md:55` |
| **Move to Personas** | (Mover a Personas) | `characters/creating-and-editing-characters.md:36` |
| **Only the outfit** | (Solo el atuendo) | `characters/creating-and-editing-characters.md:273` |
| **Outfit 1** | (Atuendo 1) | `characters/creating-and-editing-characters.md:243` |
| **Outfit · White Raven** | (Atuendo · White Raven) | `characters/creating-and-editing-characters.md:271` |
| **Prefer same outfit** | (Preferir el mismo atuendo) | `media/image-providers.md:257` |
| **Reference for image generation** | (Referencia para la generación de imágenes) | `characters/creating-and-editing-characters.md:273` |
| **Reference pictures per image** | (Imágenes de referencia por imagen) | `media/image-providers.md:255` |
| **Show White Raven in Sprites** | (Mostrar White Raven en Sprites) | `characters/creating-and-editing-characters.md:271` |
| **Transformation** | (Transformación) | `characters/creating-and-editing-characters.md:245` |
| **Wardrobe** | (Vestuario) | `agents/built-in-agents.md:198` |
| **Wardrobe instruction** | (Instrucción de vestuario) | `agents/built-in-agents.md:198` |

## Scene Summary Prompt, speech cleanup and Content Security Policy (2026-12-15, #10837, #10839, #10859, #10860)

- `ui/es.json` has no `chat.sceneSummary.*` value yet, so **Scene Summary Prompt** (Prompt de resumen de escena), **Save as template** (Guardar como plantilla) and **Maximum words** (Máximo de palabras) are coined in `roleplay/scenes.md`; recheck them when the UI pack ships those keys. **Built-in default** (Predeterminado integrado), **Delete template** (Eliminar la plantilla) and **Restore defaults** (Restaurar valores predeterminados) reuse the existing `ui/es.json` values.
- *Content Security Policy* stays English in prose, unbolded, with the first-use gloss (política de seguridad de contenido), like `API key (clave de API)`.
- *Speech text* is **el texto de voz**: `### Capability API 1.858: limpiar el texto de voz como lo hace Speak`, under `<a id="capability-api-1858-clean-speech-text-the-way-speak-does"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/es.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet, so **Edit image appearance** (Editar el aspecto para imágenes), **Image appearance** (Aspecto para imágenes), **Voice:** (Voz), **Automatic** (Automática) and **Use automatic voice** (Usar la voz automática) are coined; recheck them when the UI pack ships those keys. **Preview** keeps the file-level (Vista previa) of `media/tts-setup.md`, not `ui/es.json`'s "Probar"; **Random NPC voices** (Voces aleatorias para NPC) is the shipped value. The status line **The picked voice belongs to another voice model, so the automatic voice plays.** takes a parenthetical translation, like the pack's other app sentences.
- *Scene illustrations* are **ilustraciones de escena**, an NPC's *look* **el aspecto**, a *voice model* **modelo de voz**; *in this game only* is **solo en esta partida**.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **ronda**.
- Two chats *tied together* for a while are **atados entre sí**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Menus in the theme guide (#11166)

- `appearance/custom-css-themes.md`: *see-through* is **translúcido** and *solid* (not see-through) **opaco**, never **sólido**, which in this guide is a color that isn't a gradient. The three **Use widget … in chat** switches (were **Apply preset …**) are glossed *(usar la fuente / la forma / los colores del widget en el chat)*, and **Pulse accent colors** keeps the shipped *(pulso del acento)*: the verb **pulsar** means pressing a button.

## The linked chat choice (#11192)

Terms in `chats/connected-chats.md`:

- Glosses: **The Conversation is** (La Conversation es), **Out of character** (Fuera de personaje), **Part of the story** (Parte de la historia), **Roleplay counts as time together** (El Roleplay cuenta como tiempo juntos), **Game counts as time together** (El Game cuenta como tiempo juntos).
- *Out of character* (OOC) is **fuera de personaje** everywhere in this file, also in the gloss of the label.

These are translation choices, not a new native-reader review.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **app de escritorio**; the *npm registry* is **registro de npm**.
- Glosses: **Provider tests** (Pruebas de conexión), which follows the shipped UI pack string, and **Try again** (Intentar de nuevo).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (Narrada) at first use. The section in `game/combat.md` is **Batallas Narrated**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (Narración de batalla).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Precedents from the new `installation/desktop-app.md` and `installation/android-app.md` and the nine guides that changed with them:

- The two packaged apps are **la app de escritorio** and **la app de Android**. The *Termux APK* (`marinara-engine-android.apk`) is **el APK para Termux**, never "el APK de Termux": it is Marinara's own app and not Termux's package. *The Android app* now names `marinara-engine-android-app.apk` only.
- *A Marinara* (a running copy) is **un Marinara**, masculine with an article, as in `REMOTE_ACCESS.md`; without an article the pack's existing agreement stays.
- *Earlier install* and *old folder* are **instalación anterior** and **carpeta anterior**, the `desktop.*` words in `ui/es.json`; an *existing install* is **instalación existente**. *To move an install into an app* is **pasar a una app**, *to move the data folder* **mover la carpeta de datos**, *the move* **el traslado**.
- *Tray icon* is **icono de la bandeja** (`el menú del icono de la bandeja`), *notification area* **área de notificación**, *menu bar* **barra de menús**, *sandbox* **el sandbox**, *mood reader* **lector de estado de ánimo** (`agents/avatars.md`).
- *What comes over* is **qué se transfiere**; something *comes over switched off* is **llega desactivado**.
- Every label of the desktop app takes its `desktop.*` value in `ui/es.json` as its gloss: **Start fresh** (Empezar de cero), **Bring my data** (Traer mis datos), **Keep running when the window is closed** (Seguir en ejecución al cerrar la ventana), **Quit Marinara Engine** (Salir de Marinara Engine), **Hardware acceleration** (Aceleración por hardware), **Move data folder…** (Mover la carpeta de datos…), **Make the folder** (Crear la carpeta), **Install and restart** (Instalar y reiniciar), **Later** (Más tarde), **Open the download page** (Abrir la página de descargas), **Choose where it is now** (Indicar dónde está ahora), **Use the default folder** (Usar la carpeta predeterminada), and so on. The app shows these labels in Spanish when its language is Spanish, so a new gloss must copy the shipped string.
- **Release Channel** takes (Canal de versiones), the `ui/es.json` value, in the new guide; `UPGRADING.md` keeps its (Canal de lanzamiento) (§ 7, residual 10). **Server & Updates** is (Servidor y actualizaciones) and **Restart Server** (Reiniciar el servidor). **Settings → Data → Backup & Restore** is (Configuración → Datos → Copia de seguridad y restauración), after `settings/settings-overview.md`.
- The Android app's start screen is English only, so these are coined: **Start Marinara Engine** (Iniciar Marinara Engine), **Click here to connect to it** (Haz clic aquí para conectarte a él), **Connect to your Engine** (Conéctate a tu Engine), **Scan** (Escanear), **Change server** (Cambiar de servidor), **Open the app's settings** (Abrir los ajustes de la app), **Finishing your reply** (Terminando tu respuesta). Also coined, because `ui/es.json` has no value yet: **Engine in This App** (Engine en esta app), **Connect to another device** (Conectar a otro dispositivo), **Switch Engine** (Cambiar de Engine), **App Version** (Versión de la app), **No phone version yet** (Todavía sin versión para teléfonos). Recheck them when the UI pack ships those keys.
- Labels of Android and Windows take the word the system itself shows in Spanish: **Nearby devices** (Dispositivos cercanos), **Restricted** (Restringido), **Clear storage** (Borrar almacenamiento), **Installed apps** (Aplicaciones instaladas). **Android System WebView** stays bare.
- New anchors, because English links to the headings by fragment: `find-your-data-and-settings`, `move-the-data-folder`, `let-other-devices-connect`, `update-the-app` and `bring-your-data-from-an-earlier-install` in `installation/desktop-app.md`; `before-you-start`, `install-the-app`, `connect-to-marinara-on-another-device`, `leave-the-app-during-a-reply` and `move-your-data-over-from-termux` in `installation/android-app.md`; `desktop-app-problems`, `android-app-problems` and `android-problems` in `TROUBLESHOOTING.md`; `desktop-app`, `android-app` and `move-an-existing-install-into-an-app` in `UPGRADING.md`; `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`; `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`; `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **el corrector ortográfico**. The gloss of **Title / comment** is (Título / comentario), as in `ui/es.json`, in every guide.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **hacer clic derecho**, and an *underlined word* is **una palabra subrayada**. Glosses: **Add to dictionary** (Añadir al diccionario), **Cut** (Cortar), **Paste** (Pegar). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Instalar con el APK para Termux" (`installation/android-termux.md`) and "El APK para Termux se queda en Connecting o Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (Datos), **Backup & Restore** (Copia de seguridad y restauración).
- "There is no replacement" is "No hay alternativa." (`installation/android-app.md`, Professor Mari's work on program files).
- 33 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (Solicitudes en segundo plano), with the switches **Marinara notices** (Avisos de Marinara) and **Background model list refresh** (Actualización de las listas de modelos en segundo plano). The glosses follow the pack's headings for the same two features.
- "The phone app" is "la app del teléfono" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **el modo de código fuente** in prose, and the bold **Source mode** takes the gloss (Modo de código fuente). *The source* is **el código fuente**, *the built-in version* is **la versión integrada**, *to build* and *a build* are **compilar, la compilación**, and *the npm registry* is **el registro de npm**.
- **Build again** is glossed (Compilar de nuevo).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **pasar a la versión nueva**, *a change fits* is **encajar**, and *the old copy* is **la copia antigua**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "Si falla una compilación", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **el agente tracker**, *the short form* of a reply is **la forma corta**, *a whole list* is **una lista completa**, and a JSON *key* is **la clave**.
- **Tracker data** (Datos de los trackers), **All** (Todos) and **Custom fields** (Campos personalizados) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (Pensamientos de los agentes) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **los pensamientos**, and one *call* of an agent to its model is **la llamada**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **sin ventana (headless)**. A *headless server* in `REMOTE_ACCESS.md` stays **servidor sin pantalla**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (Cambiar hablante) has no value in the UI pack yet. A *speaker* in a group chat is **el hablante**.
- `media/tts-setup.md`: **Voice script & takes** (Guion de voz y tomas) has no value in the UI pack yet. A *whisper* that is read aloud is **el susurro**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (Ampliar editor), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are glossed like **Finishing in background...** in the same guide.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **el rango**, its *effect* **el efecto** and its *label* **la etiqueta**. **More options** (Más opciones), **Bad end** (Extremo malo) and **Tracking note** (Nota de seguimiento) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **la máscara**, the *phrase* it shows is **la frase**, and the *truth* behind it is **la verdad**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Change speaker = Cambiar hablante
- Agent thoughts = Pensamientos del agente
- Masks = Máscaras
- Backfill Trackers = Completar trackers
- Unhide = Volver a mostrar
- Speak as = Hablar como
- Text a character = Escribir a un personaje
- Story phone = Teléfono de la historia
- influence = influencia
- Source mode = Modo de código fuente
- Engine in This App = Engine en esta app
- Switch Engine = Cambiar de Engine
- App Version = Versión de la app
- Weather effects = Efectos de clima
- Quick Access = Acceso rápido
- Schedules = Horarios
- Lite build = versión Lite
- What this phone sends = Lo que envía este teléfono
- Character sheet (RPG) = Ficha de personaje; image reference sheet = Hoja de personaje
- Basics = Información básica
- Card details = Detalles de la tarjeta
- Model override (tab) = Modelo alternativo
- Lorebook writer = Escritor de lorebooks
- Player Setup = Configuración del jugador
- icon pack = paquete de iconos
- Party minigames = Minijuegos del grupo
- Quick-time event = Evento de reacción rápida
- Bind/Unbind = Vincular/Desvincular
- Draw (weapon) = Empuñar
- Shared scene = Escena compartida
- hosting = alojar
- Terms of use = Condiciones de uso
- report = informe
- Shared time = Tiempo compartido
- Follows/Leads/Together = Sigue/Guía/Juntos
- Redraft = Rehacer
- Out of date = Desactualizado
- Beetroot/Midnight/Squid Ink = Remolacha/Medianoche/Tinta de calamar
- Background Requests = Solicitudes en segundo plano
- Marinara notices = Avisos de Marinara
- Custom Script Tools = Herramientas de script personalizadas
- Automatic Reply Notifications = Notificaciones de respuestas automáticas
- Message Reply Sounds = Sonidos de respuesta de mensajes
- Revision history = Historial de revisiones
- settings topics = Apartados
- host device = dispositivo anfitrión
- negative tags = etiquetas negativas
- Wardrobe item = elemento del vestuario
- Voice script & takes = Guion de voz y tomas
- emotion cues = indicaciones de emoción
- Re-summarize = Volver a resumir
- Keep as is = Dejar tal cual
- Read behind = Retraso de lectura
- guidance = dirección
- Send Public Face = Enviar Faceta pública
- Floating Windows = Ventanas flotantes; Float = Hacer flotar
- RPG pools = Reservas de RPG
- Get reply now = Obtener respuesta ahora
- Backup & Restore = Copia de seguridad y restauración
- Data (tab) = Datos
- Server & Updates = Servidor y actualizaciones
- Debug & Support = Depuración y soporte
- Attach and more = Adjuntar y más
- Model Request Parameters = Parámetros de solicitud del modelo
- Reduce motion and effects = Reducir movimiento y efectos
- Conversation Presentation = Presentación de Conversation
- Image/Video prompt templates = Plantillas de prompts de imagen/video
- Professor Mari presets = Presets de Professor Mari
- Classic/Office/Party/After-Party/Golden Chad/Feral Raccoon/Safari Mari = Mari clásica/de oficina/de fiesta/post-fiesta/Chad dorada/mapache salvaje/de safari
- GM voice = Voz del GM
- Image appearance = Aspecto para imágenes
- Marinara Native = Nativo de Marinara
- batch ZIP = ZIP con varios archivos
- Older Summaries = Resúmenes antiguos
- Recent History = Historial reciente
- Max messages = Máximo de mensajes
- Bad end = Extremo malo
- Tracking note = Nota de seguimiento
- Tag match mode = Cómo combinar las etiquetas
- selfie = el selfie (masculine, as most of the present texts)

Places that a native reader should look at first:

- ui.chat.summarypopover.readBehind: 'Retraso de lectura' is a literal coinage; a native speaker may find something plainer
- schedule.links.kind.leads: 'Guía' for a schedule that others adapt to; short label, could read as the noun
- agents.thoughts.call.pass.*: single-word lane names without context; 'flags' = 'señales' is a guess
- multiplayer.guest.fightSpare ('Excluir'), fightDesignate ('Permitir el paso'), fightHeighten ('Intensificar contra'): rules terms, chosen from the code around them
- game.combat.ruleset.event.shiftCrash: the present translation ('por chocar contra') was left, but 'crash' is a rules term here (initiative driven down) and it is probably wrong
- mari.appearancePacks.golden.label 'Mari Chad dorada' and the raccoon and party Mari lines: jokes, worth a native ear
- ui.modals.whatsnewmodal.release254.*: names of items, chats and scenes (Night Shift, The Last Departure, Moonlit compass, Midnight masquerade, House uniform, Two blue trains) stay in English because the pictures show them
- ui.modals.whatsnewmodal.release254.paragraphs.combat: 'Classic' written as 'Turn-Based', because that is the button's name in the Spanish setup wizard
- game.combat.preference.narrated kept as 'Narrated', like the neighbouring present texts
- Docked, Compact, Expanded, Glued Side Panel and similar option names stay in English in help texts, because the app shows those options in English; the same for the Chat History and Chat Summary markers of the preset editor
- onboarding.agents.phoneBody uses the button's present Spanish name 'Descargar agentes'; the English button is now 'Agent Organizer'. Still old: omnibar.aside.downloadAgents, ui.agents.agentcatalogview.downloadAgents, onboarding.agents.body, ui.agents.agentupdateprompter.someUpdatesCouldNotBeApplied, ui.agents.agentupdateprompter.updateAllNowOrDismiss, ui.chat.conversationgamespicker.noConversationGamesAreInstalledOpenAgentsDownloadAgents, ui.chat.roleplaysetupwizard.noAgentsDownloadedYetHeadToAgentsTabAnd, ui.panels.agentspanel.noAgentsInstalledYetClickDownloadAgentsToAdd
- Older texts that are out of date: ui.connections.connectioneditor.embeddingConnection (English 'Embedding provider'), ui.agents.agenteditor.connectionOverride (English 'Model override', shown as 'Conexión alternativa' while the tab is 'Modelo alternativo'), ui.chat.slash.usage.guided (still 'respond for', English 'respond as')
- home.professorMari.widgetDescription and widgetDescriptionTouch say 'perdido', which gives the user a gender

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Trigger Cadence = Frecuencia de activación
- Latest Stable = Última versión estable
- build = Compilación
- Docked / Floating = Acoplado / Flotante
- Compact / Standard / Expanded = Compacto / Estándar / Ampliado
- Glued Side Panel = Panel lateral pegado
- None (avatars) = Ninguno
- Small Circles / Rectangles = Círculos / Rectángulos pequeños
- Classic Dialogue Box = Cuadro de diálogo clásico
- History Above Dialogue Box = Historial sobre el cuadro de diálogo
- Active & Hovered / Every Row = Activo y bajo el cursor / Todas las filas
- Bubbles / Linear = Burbujas / Lineal
- Straight / Typographic = Rectas / Tipográficas
- Chat History / Chat Summary (markers) = Historial del chat / Resumen del chat
- Dialogue Examples = Ejemplos de diálogo
- Agent Data / Character Info = Datos de agentes / Información del personaje
- Lorebook Marker (All/After/Before) = Marcador de lorebook (todo/después/antes)
- Custom Music = Música personalizada
- Popular NSFW = NSFW popular
- Result types: Character Tracker / Custom Tracker / Persona Stats / Game State = Tracker de personajes / Tracker personalizado / Estadísticas de la persona / Estado de la partida (Inventory Tracker in the same list now Tracker de inventario)
- Frontend Style / Prompt Patch / Text Rewrite / Context Injection = Estilo de la interfaz / Parche del prompt / Reescritura de texto / Inyección de contexto
- Image Appearance Override = Aspecto alternativo para imágenes
- choice block = Bloque de opciones
- Last Card = Last Card (kept, as in the guides); 8-Ball Pool = Billar bola 8
- Cross-Post = Publicación cruzada; Haptics = Hápticos
- talkativeness styles = Equilibrada / Discreta / Poco frecuente / Sociable / Muy frecuente
- Emotes = Expresiones
- memory chunk = fragmento de memoria
- Writer / Misc = Escritura / Varios
- reputations = Devoto / Aliado / Amistoso / Neutral / Poco amistoso / Hostil / Enemigo
- Heads / Tails = Cara / Cruz
- Strict lore / Lore + AI = Trasfondo estricto / Trasfondo + IA
- Standalone narrator = Narrador independiente
- Relationship Meter = Medidor de relación
- classes = Arquero / Guerrero / Sanador / Caballero / Mago / Pícaro
- Rng = Alc.
- AND Any / AND All / NOT All / NOT Any = Y cualquiera / Y todas / Y NO todas / Y ninguna
- Checkboxes / Dropdown / Listbox / Radios = Casillas / Desplegable / Cuadro de lista / Botones de opción
- Card paint: Accent / Display / Surface / Glow / Stage = Acento / Rótulos / Superficie / Brillo / Fondo
- Idle loop / Talking loop = Bucle en reposo / Bucle hablando
- voice preview = muestra
- Embedding provider = Proveedor de embeddings
- Agent Organizer = Agent Organizer (kept in English)

Places that a native reader should look at first:

- agents.cadence.*: 'Frecuencia de activación' for Trigger Cadence, may be read as how often keywords fire
- chat.actions.* backfill: 'procesamiento de pendientes' is a paraphrase
- game.narration.badge.*: 'Se une' (Joins) and 'Dirección' (cinematic direction) are short labels without context
- ui.ui.trackercardcolorcontrols.display: 'Rótulos' for the color of names and headings is a free choice
- ui.dice.coin.*: 'Cara/Cruz' is regional (Mexico says águila/sol, others cara/sello)
- ui.chat.conversationview.busyRepliesLater_*: reworded to 'tiene cosas que hacer' so the character gets no gender
- ui.game.gamesetupwizard.tones.campy: 'Camp' may be unknown to some readers
- ui.lorebooks.lorebookentryrow.logic*: 'Y ninguna' / 'Y NO todas' should be read together with the key fields
- ui.chat.conversationcommands.lastCard and eightBallPool: 'Last Card' stays English like the game's own window, but 8-Ball Pool is translated
- ui.game.gamejournal.reputation* and ui.game.tacticalcombatui.class.*: masculine words for characters of any gender
- game.combat.ruleset.event.shiftCrash: rules term ('hacer colapsar la iniciativa'), a player should confirm it
- ui.chat.characterscheduleeditormodal.delayWhileYouReBusy / delayWhileYouReAway: 'Retraso si tu estado es Ocupado / Ausente' avoids a gender but is indirect
- navigation.sidebarHelp.chats, .presets, .trackerPanel and chat.help.mode.*: rewritten so that mode names, tabs and Panel de trackers match the interface; please read once

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **el ID de voz** and ElevenLabs' *Default voices* are **las voces predeterminadas**, with the English name once in brackets. **Add voice ID** (Añadir ID de voz) follows the app's own label.
- **My Voices** (Mis voces) and **Copy voice ID** (Copiar ID de voz) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Voice settings = Ajustes de Voz (texto a voz), built by the app from the job name
- Decision settings = Ajustes de Decisión
- Tools tab in Presets = pestaña Funciones (the label the interface still shows)
- Built-in model = Modelo integrado; Built-in model (decisions) = Modelo integrado (decisiones)
- Embedding model = Modelo de embeddings
- World map source = Origen del mapa del mundo
- Setup (FAQ category) = Instalación; Basics = Lo básico; Top issue = Lo más común
- regex script = script regex
- ruleset file = archivo de conjunto de reglas
- elements = fuego, sagrado, hielo, rayo, veneno, sombra
- None (wrap format) = Ninguno
- Turn on fast mode? = ¿Activar el modo rápido?

Places that a native reader should look at first:

- ui.game.gamesurfacecomponent.elements.*: the words go into 'Golpe de {{element}}'. 'Golpe de sagrado' is awkward, the others read well
- ui.faq.categories.topIssue 'Lo más común' and ui.faq.categories.setup 'Instalación': free choices, please check them as short badges
- ui.faq.audioCalls.voice, ui.faq.voices.autoPlay, tts.errors.timeout, ui.characters.voice.help: the job name 'Voz (texto a voz)' makes 'Ajustes de Voz (texto a voz)' long and repetitive, but it is what the button shows
- ui.faq.audioCalls.*, ui.faq.gameSetup.repair, ui.faq.pictureModes.default, ui.faq.proxy.claude: Audio/Video Calls, Call Audio Pipeline, Audio input mode, Whisper names, Repair Game Setup JSON, the picture prompt names and Claude (Subscription) stay in English because they come from agent packages or the server. Check them on screen
- ui.faq.antivirus.restore: 'volver a ejecutarlo' takes the installer as the thing to run again; the English does not say what
- ui.faq.manualUpdate.git: 'supported path' written as 'uno de los métodos compatibles'
- multiplayer.guest.fightLift 'A qué altura elevar': the person lifted is left out, the label has no context
- navigation.sidebarHelp.presets and settings.agentImports.review.functionsSkipped_*: say 'pestaña Funciones' because ui.panels.functionssection.functions is still 'Funciones', although English now says 'Tools'

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools (tab in Presets) = Herramientas (was Funciones)
- Built-in model = Modelo integrado (was Local Model, modelo local, sidecar local, modelo en el dispositivo)
- Built-in decision model = modelo de decisión integrado (was proceso auxiliar de decisiones)
- Decision model = Modelo de decisión (unchanged)
- Model override = Modelo alternativo; Image model override = Modelo de imágenes alternativo (was Conexión alternativa de generación de imágenes)
- Game Master model = Modelo de Game Master (was Modelo de GM / grupo, modelo del Game Master)
- Game Master = Game Master (was director de juego in the combat texts)
- Embedding model = Modelo de embeddings (unchanged)
- Agent Organizer = Agent Organizer (unchanged)
- Voice (job) = Voz (was Voz (texto a voz)); its button is now quoted as Ajustes de Voz
- Dictation = Dictado (was Dictado (voz a texto))
- Provider = proveedor, account = cuenta (was conexión in both)
- Provider tests = Pruebas del proveedor (was Pruebas de conexión)
- Image model = Modelo de imágenes (was Conexión de imagen)
- Tactical = Táctico in help texts (was Tactical, although the button says Táctico)
- Same as narrator = El mismo que el narrador (now agrees with modelo or proveedor)

Messages with a number, and the last new texts:

- Finished actions: 'Se exportó {{count}} …' / 'Se exportaron {{count}} …' (also eliminó, copió, movió, quitó, importó, subió, guardó), as in the whole sentences already in the app
- Failed actions: 'No se pudo eliminar {{count}} …' / 'No se pudieron eliminar {{count}} …'
- regex = 'regex' / 'regexes', like the export and import buttons
- stored embedding vector = 'vector de embedding guardado'; stored vector = 'vector guardado'
- days scheduled = 'días con horario'
- extra calls/turn = 'llamadas adicionales/turno'
- agents triggered = 'agentes activados'
- one agent job at a time = 'Un trabajo de agente a la vez' (was 'cada vez'; most of the app says 'a la vez')
- provider block = 'bloque del proveedor'
- tool = 'herramienta'; param = 'parámetro' (not shortened, as before)
- gutters = 'espacios entre las celdas', matching the sliders 'Espacio entre columnas' and 'Espacio entre filas'; original source sheet = 'hoja original'
- Choose a date = 'Elegir una fecha' (infinitive, because it names a button and its small window)
- seconds unit = 's', with a space after the number: '{{seconds}} s'
- Follow Main / Shuffle in the chat model help = 'Seguir Principal' / 'Aleatorio'; Shuffle pool = 'grupo Aleatorio'

Places that a native reader should look at first:

- chat.advancedMemory.defaultAgentConnection against ui.panels.ttsconfigcard.defaultAgentConnectionNamed: English calls the same setting 'connection' in one place and 'provider' in the other, so the Spanish differs too
- ui.game.gamesetupwizard.classic and game.combat.preference.narrated: 'Turn-Based' and 'Narrated' are still English next to 'Táctico'. Left as they are, a translator should decide for all three
- game.ruleset.sheet.edit 'Editar ficha de reglas': a short form for the narrow button, the title of the window is longer
- connections.embeddingDefault.none: 'Marinara's own search' stands as a list entry among model names, please read it on screen
- settings.appearance.uiStyles.regions.sidebar 'Chats' and regions.rightPanel: they now name what is in the panel, not its side, as in English
- ui.game.gamesurfacecomponent.inventoryRefusedBecause.other: 'the Engine' is 'el motor' here and in several rules texts, elsewhere it stays Engine. Left alone
- ui.game.gamesetupwizard.mapExtendsSelectedLorebooks_one and mapFollowsOnlySelectedLorebooks_one: 'el lorebook seleccionado (1)'. The number is only there because the check wants {{count}}; without it the sentence would read better.
- ui.chatSettings.connectionsection.whichAiProviderAndModelToUseForThis: the chat's button says 'Aleatorio', but other present texts keep 'Shuffle' (connections.defaults.featureOption.random, 'Añadir a Shuffle', 'Shuffle ponderado', chat.settings.connectionModel.shuffleDetail). The app uses two names for one thing.
- ui.panels.personaspanel.deleteSelectedPersonasQuestion_* and deletedPersonas_*: '¿Eliminar 1 persona?' sounds like deleting a human being. It follows from the app's word 'persona'.
- ui.chat.roleplayhudactionsmenu.agentsTriggered_*: 'activados' can also be read as 'switched on'. Kept from the old text.
- ui.characters.spritestab.exported…AsFolder_*: 'como carpeta' is kept from the old text; 'en una carpeta' may sound more natural.
- ui.panels.functionssection.parameterCount_*: 'parámetros' is long for a very small label, please check it on a phone.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- Shuffle pool = tu Shuffle; the button and role are Shuffle (were Aleatorio)
- Archetypes: Blade = Espadachín, Channeler = Canalizador, Guard = Guardia, Herald = Heraldo, Hexer = Brujo, Marksman = Tirador, Mender = Sanador, Scout = Explorador (also in multiplayer.guest.build*)
- Stamina = Estamina; Elite = Élite; Pure (tree) = Árbol {{tree}} puro / puro
- Narrated = Narrado; Turn-Based = Por turnos
- Smart (response order) = Inteligente
- Decision model = modelo de decisión; Default agent provider = Proveedor predeterminado de agentes
- Music & Sound Effects account = cuenta de música y efectos de sonido
- Date (World State) = Fecha; State Editor = Editor de estado; Lorebook Assistant = Asistente de lorebooks; Discord Mirror = Espejo de Discord; POV = Punto de vista
- legendary points = puntos legendarios; temporary points = puntos temporales; save = salvación; square = casilla; round = ronda; turn = turno

Places that a native reader should look at first:

- game.combat.marinara.sheet.resource.stamina, .stamina, .staminaCost: 'Estamina' keeps the short form ST; 'Aguante' or 'Energía' may sound more native.
- game.combat.marinara.archetype.*: masculine nouns for characters of any gender. Class names from the server (Blade, Duelist and so on) stay English, so 'Árbol Espadachín' can stand beside a class called 'Blade'. 'Brujo' for Hexer is a free choice.
- connections.switcher.role.random and connections.switcher.shuffle: 'Aleatorio' became 'Shuffle' because most texts use that name, while the glossary glosses it as Aleatorio.
- game.combat.preference.narrated: 'Narrado' (sistema); the guides on docs-i18n still quote Narrated, Smart, Stamina and Turn-Based in English with a gloss.
- ui.selection.selectedCount_*, ui.selection.selectedOfTotal: one masculine 'seleccionado/s' for every kind of item, also for feminine ones such as images or entries.
- ui.chat.peekpromptmodal.reportedTokens*: 'informado/s' for 'reported' (by the provider) is a little formal.
- game.ruleset.rules.situational_*: 'cambiar la reserva entre {{min}} y {{max}} dados' for 'by {{min}} to {{max}} dice'; a player should confirm it.
- game.combat.ruleset.event.owingDead_* and owingSafe_*: 'tiene que pagar su deuda, 2 salvaciones (…)' is a rules event; a player should read it.
- game.combat.ruleset.note.actionsKept_one: a kept count for a single action cannot normally occur; the form only has to be grammatical.

These are translation choices, not a native-reader review.

## The omnibar in the first tutorial (2026-12-30)

- The omnibar = **la omnibar** (f., like *la barra*), a name that stays. Its first mention explains it: *la barra de búsqueda de Marinara*, or *la búsqueda de Marinara* on phones and tablets, where there is no bar to click.
- The new card title **The omnibar finds everything** is glossed (La omnibar lo encuentra todo), the same words as in the app.
- *Pull down from the top bar* = *deslizar hacia abajo desde la barra superior* in the guides and *tirar hacia abajo* in the app's texts, as before; *an empty spot on the bar* = *un lugar vacío de la barra*, as in `home/professor-mari.md`.
