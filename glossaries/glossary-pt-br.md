# Marinara Engine — glossário do pacote de documentação `pt-br`

**Português do Brasil · docs-i18n language pack `pt-br` · label `Português (Brasil)`**

## Provenance

This is the **second-generation glossary** for the `pt-br` documentation pack. It was
**re-derived on 2026-09-01**, after the original working glossaries were lost to
temp-directory cleanup, from three sources in authority order:

1. **The shipped pack as ground truth** — `pt-br/` on the `docs-i18n` branch, 125 guides
   (125 `.md` files) plus `manifest.json`, 126 files in all, mirroring `docs/` on `staging`
   1:1 (same 125 paths, no orphans either way). Every prescriptive
   rule below was re-checked against those bytes with `grep`; each terminology row cites a
   pack file that shows the term in use.
2. **The pack's shipping PR decision write-up** — `Pasta-Devs/Marinara-Engine` PR **#4229**
   ("Brazilian Portuguese documentation pack", language #5 after `es`/`de`/`fr`), plus the
   per-language conventions it landed in `CONTRIBUTING.md` line 237.
3. **The 2026-09-01 mirror-cycle terminology notes** (`prd-notes-pt-br.md`), whose rows are
   themselves in the pack now and are cited as pack evidence below.

Where a rule comes from a **recorded maintainer or cycle ruling** that the pack cannot
mechanically show — process decisions, QA procedure, the history behind a reversed rule —
it is tagged **[RULING]** and carries no evidence citation. Everything else is verified
against the pack as shipped. Where the ledger and the pack disagree, the **pack wins** and
the disagreement is written down rather than quietly harmonised (see §7.3 and §7.4).

Evidence paths are relative to the pack root (`pt-br/`). Line numbers are from the shipped
bytes; treat them as pointers, re-grep the string if a file has moved on.

**Counting convention.** Unless a row says otherwise, a count is *case-insensitive, whole
word, singular + plural*, where "whole word" means the match is not flanked by
`[A-Za-zÀ-ÿ]` — an ASCII-only `\b` silently drops accented words (§7.2). Counts were
re-measured on 2026-09-01 with a Python scan over all 125 `.md` files; where this
re-measure disagreed with the ledger, the re-measure is what is written down.

---

## 1. Register & address

| Rule | Verified how |
|---|---|
| **Address the reader as `você`.** Never `tu`, never `vós`, never `o senhor / a senhora`. | 1 309 hits for `você`; **0** for `tu`, `teu`, `tua`, `vós`, `o senhor`. |
| **Imperatives take the 3rd-person (você) form**: `Clique`, `Abra`, `Veja`, `Use`, `Escolha`, `Defina`. The `tu` imperative (`Clica`, `Abre`, `Vê`) is banned. | `Clique` 392 · `Abra` 324 · `Veja` 237 · `Use` 331 · `Escolha` 161 · `Defina` 46; `Clica` 0, `Vê` 0. `installation/android-termux.md:90` shows the canonical shape. |
| **Informal but not chatty.** No slang, no exclamation marks in instructions, no `nós` cheerleading (`vamos configurar…`). `vamos` survives only inside quoted example text — in-fiction dialogue or an example the reader is told to type. | `vamos` **5** hits, every one quoted: `agents/hierarchical-maps.md:444,445,806` ("Vamos para a Kitchen"), `lorebooks/entries.md:97` (`> **John:** Vamos visitar o castelo do Vlad.`), `conversation/getting-started.md:117` ("vamos jogar uno", an example the reader types). `iremos` 0. |
| **Possessives stay light.** Prefer the bare noun over `o seu`/`a sua` where Portuguese does not need it; `seu`/`sua` is reserved for genuine reader-ownership ("os seus dados"). | Singular `seu` 166 · `sua` 191; plural `seus` 100 · `suas` 47. `data/where-data-is-stored.md:1` "Onde Marinara salva os seus dados" vs `CONFIGURATION.md:3` "A maioria dos usuários nunca precisa desta página." |
| **Gender-neutrality: default generic masculine, no typographic workarounds.** Write `o usuário`, `os usuários`. Banned: `usuário(a)`, `usuári@`, `usuárixs`, `todes`, `ele/ela` slashes. | `o usuário` 22; `usuária` 0, `usuário(a)` 0, `@s` 0, `xs` 0, `ele/ela` 0, `dele/dela` 0. |
| **Avoid gendering the reader at all** where possible — the docs address actions, not people, so the question rarely arises. | Whole-pack: no reader-directed past participle agreeing in gender. |
| **Brazilian vocabulary only, European Portuguese banned.** `arquivo` (828) not `ficheiro`; `salvar` (525 across all `salv-` forms, 84 of them the bare infinitive) not `guardar`-as-save; `tela` (212) not `ecrã`; `usuário` (141) not `utilizador`; `celular` (109) not `telemóvel`; `gerenciar` (`gerenci-` 84) not `gerir`; `clique em` not `carregue em`. | `ficheiro` 0 · `ecrã` 0 · `utilizador` 0 · `telemóvel` 0 · `aceder` 0 · `gerir` 0 · `carregar em` 0 · `rato` 0. `CONFIGURATION.md:3`, `chats/managing-chats.md:1` ("Como gerenciar a lista de chats"). |
| **`guardar` is allowed only in its Brazilian sense "to store / to hold"**, never as the Save command. Save is always `salvar`. | `guardar` (infinitive) 7 hits, all store-sense. `agents/memory.md:71` "Marinara guarda blocos de memória"; `CONFIGURATION.md:71` "O arquivo `.env` guarda dados". Save sense uses `salvar`: `characters/personas.md:133` "Toda vez que você salva uma mudança". |
| **Current *Acordo Ortográfico* spelling.** No trema, no pre-reform accents. | `ü` 0 · `freqüe` 0 · `conseqüe` 0 · `idéia` 0 · `pára` 0 · `vôo` 0 · `pólo` 0. |
| **False-friend guardrails.** `library` → `biblioteca` (never `livraria` = bookshop); `actually` → `na verdade` (never `atualmente`, which correctly means *currently*); `eventually` → `com o tempo` / `mais tarde` (never `eventualmente`, which means *occasionally*). | `biblioteca` 130, `livraria` **0**; `eventualmente` **0**; `atualmente` 1, in its correct *currently* sense (`extending/writing-personal-extensions.md:203` "atualmente `1`"). `lorebooks/overview.md:25` "a biblioteca onde você navega". These three pairs are all that survived of the original anti-calque table (§7.5); rebuild the rest from sweeps. |
| **Tone: explain the jargon inline the first time.** The pack consistently defines a loanword in the same sentence it introduces it. | `lorebooks/overview.md:9` "insere o texto daquela entrada no prompt. O prompt é o conjunto de instruções ocultas e de histórico…"; `agents/knowledge-sources.md:7` "Um token é um pedacinho de texto que a IA lê". |

---

## 2. Product, feature & mode names

### 2.1 The product name and its article — **MAINTAINER RULING**

**[RULING] The maintainer-ruled standard is `do Marinara` / `no Marinara` — with the
article.** This *reversed* the original glossary's no-article rule; the reversal itself is a
recorded ruling with no in-pack artifact, but the shipped outcome is verifiable and
one-sided:

| Form | Hits | Verdict |
|---|---|---|
| `do Marinara` | 258 | **standard** |
| `no Marinara` | 62 | **standard** |
| `de Marinara` (uncontracted) | 2 | residual, both in the same fixed formula (see below) |
| `em Marinara` | 0 | — |
| `do Marinara Engine` / `no Marinara Engine` | 92 / 28 | **standard** |
| `de Marinara Engine` | **0** | — |

Precise statement of the rule as the pack actually applies it:

1. **`de` and `em` always contract**: `do Marinara`, `no Marinara`, `do Marinara Engine`,
   `no Marinara Engine`. Evidence: `agents/agents-overview.md:3`, `appearance/appearance-settings.md:3,50`, `lorebooks/overview.md:3` ("o que é um lorebook
   **no** Marinara Engine"), `development/file-storage.md:3` ("a arquitetura de persistência
   local **do** Marinara Engine").
2. **Subject position stays bare**: `Marinara verifica…`, `Marinara aceita apenas…`,
   `Marinara escolhe sozinho…`. Sentence-initial bare `Marinara` **266** vs sentence-initial
   `O Marinara` **10** (42 hits of a standalone `o/O Marinara` in any position).
   Evidence: `CONFIGURATION.md:20,55`, `characters/personas.md:7`.
3. **Other prepositions stay bare**: `com Marinara` 17 vs `com o Marinara` 1;
   `sobre Marinara` 1 vs `sobre o Marinara` 0. Evidence: `FAQ.md:3` "sobre Marinara Engine".
4. **The one fixed uncontracted formula is the first-mention alias**, which is idiomatic and
   must be left alone: `agents/memory.md:7` "Marinara Engine (chamado **de Marinara** daqui
   em diante)"; `installation/macos-linux.md:3` "(chamado só **de Marinara** daqui em
   diante)". This is `chamar de X`, not a missing article.

So the QA check is **not** "insert an article everywhere" — it is "`de/em` + Marinara must
never appear uncontracted outside the `chamado de` formula".

### 2.2 Names that stay English

| Kept in English | Evidence |
|---|---|
| **Mode names** — `Conversation Mode` (142), `Roleplay` (411), `Game Mode` (258). Never `modo Conversa`, `Modo Jogo`, or `Interpretação de papéis` *as the mode's name*. | H1s: `conversation/getting-started.md:1` "Conversation Mode: primeiros passos"; `game/combat.md:1` "Game Mode: combate". `modo Conversa` 0, `Modo Jogo` 0. Also PR #4229 and `CONTRIBUTING.md:237`. Two documented nuances below. |
| **Nuance — `Modo Conversation` (4 hits)** mirrors English's *generic lowercase* "Conversation mode", which is a descriptor, not the frozen product name. Leave it; do not "fix" it to `Conversation Mode`. | `development/architecture-map.md:117`, `development/frontend.md:247,618` (EN: "### Conversation mode"), `game/storyboard.md:319` (EN: "Conversation is not supported"). |
| **Nuance — `interpretação de papéis` (2 hits)** is allowed as a one-time parenthetical *gloss* of `Roleplay`, never as a replacement name. | `chats/group-chats.md:9` "**Roleplay** (interpretação de papéis)"; `game/party-and-npcs.md:5` "um RPG (jogo de interpretação de papéis)". |
| **`World Maps`** — the user-facing feature name, matching the English H1 exactly. | `agents/hierarchical-maps.md:1` "# World Maps: instalação, criação e viagem" (EN: "# World Maps: Setup, Authoring, and Travel"); `World Maps` 34 hits. |
| **`Hierarchical Maps`** — retained only where English retains it, i.e. the developer PRD. | `development/hierarchical-locations-prd-v3.md:1` "# Hierarchical Maps e contexto espacial V3" (EN: "# Hierarchical Maps and Spatial Context V3"). |
| **`Haptic Feedback`** — the *feature and agent name* stays English; never `retorno háptico`. **But `feedback tátil` is the pack's descriptive common noun for the thing itself** and is correct where English uses lowercase "haptic feedback". | `Haptic Feedback` 13, `retorno háptico` **0**, `feedback tátil` **7** — all in `integrations/haptic-feedback.md:5,7,11,15,30,102` and its intro line 3, e.g. `:5` "## O que é feedback tátil". Name form: `integrations/haptic-feedback.md:1` "# Configuração do Haptic Feedback"; `agents/built-in-agents.md:244` "### Haptic Feedback". |
| **Named agents, packages and surfaces** — `Professor Mari` (93), `Noodle` (205), `Agent Suite` (9), `Danger Zone` (23), `Music DJ`, `Beholder`, `Card Evolution Auditor`, `Storyboard`, `Support Diagnostics`, `Illustrator`. | `agents/approvals-and-agent-suite.md:3,40`; `TROUBLESHOOTING.md:330`; `home/professor-mari.md`. |
| **Third-party names** — `Termux`, `Android`, `Docker`, `Podman`, `Node`, `F-Droid`, `SillyTavern`, `Spotify`, `Giphy`, `Home Assistant`, `Intiface`. | `installation/android-termux.md:11`; `installation/containers.md`. |

**[RULING]** The English resolution for `Hierarchical Maps` and `Haptic Feedback` was decided
*per UI evidence*. That evidence still holds and is checkable: `pt-BR.json` is a **partial
locale** (136 lines against `en.json`'s 9 127) and contains **no** key for either feature, so
a Brazilian user sees those controls in English. Path:
`packages/client/src/localization/locales/pt-BR.json`.

### 2.3 Carrier nouns and gender of the frozen names

Frozen English names take a Portuguese carrier noun or article that fixes their gender:

- `o painel **Lorebooks**`, `o painel **Personas**` — `lorebooks/overview.md:23`,
  `characters/personas.md:9`.
- `a janela **Review Character Card Updates**` — `agents/approvals-and-agent-suite.md:40`.
- `o botão **Apply Update**`, `o botão **Save**` — `installation/windows.md:204`,
  `characters/creating-and-editing-characters.md:29`.
- `a opção **Enable Agents**`, `a seção **Updates**`, `a aba **Advanced**` —
  `agents/agents-overview.md:42`, `installation/macos-linux.md:229`.
- `o agente **Combat**`, `o agente **Card Evolution Auditor**` —
  `roleplay/combat-encounters.md:9`, `agents/approvals-and-agent-suite.md:40`.
- **`Professor Mari` is feminine, with no exceptions in the shipped bytes.**
  Feminine-marked forms total **41 across 17 files**: bare `a Professor Mari` 19,
  `da Professor Mari` 18, `à Professor Mari` 2, `pela Professor Mari` 2. Masculine forms —
  `o` / `do` / `ao` / `pelo Professor Mari` — are **0**. `Professor Mari` unmarked (no
  article) is 93 hits overall. Evidence: `CONFIGURATION.md:63,320,321,322`,
  `home/professor-mari.md:3,5,15`, `extending/personal-extensions.md:3`,
  `conversation/profiles.md:30,32,36`.

---

## 3. Core terminology

Table columns: English term · this pack's term · banned alternates · one pack file that
shows it.

**How to read the "Banned alternates" column.** A word listed as banned is banned *for this
meaning only*. Many of these strings do occur in the pack in an unrelated sense, and a naive
grep will light them up — the "legitimate other sense" notes are there so a sweep does not
file a false regression. Where the pack genuinely contradicts its own rule, the row says so
and points at §7.3.

| English | `pt-br` term | Banned alternates | Evidence |
|---|---|---|---|
| prompt | **o prompt** (m., loanword, plural `os prompts`) | `a prompt`, `solicitação`, `comando de entrada`. Legit other sense: `solicitação` (9) = an HTTP request or a credential prompt — `CONFIGURATION.md:140`, `installation/containers.md:83` | `lorebooks/overview.md:9`; `prompt(s)` 914; `o/os prompt(s)` 152 vs feminine article **0** |
| token | **o token** (m., `os tokens`) | `a token`, `ficha`, `símbolo`. Legit other sense: `ficha(s)` (26) = poker chips and Game Mode character sheets, never a token — `conversation/table-games.md:109,112` | `agents/knowledge-sources.md:7` "Um token é um pedacinho de texto que a IA lê"; `chats/messages.md:95`; `token(s)` 171 |
| preset | **o preset** (m., `os presets`) | `predefinição` (**0**), `pré-ajuste` (**0**), `perfil` for a preset | `prompts/presets.md:88`; `preset(s)` 301; `o/os preset(s)` 53 vs feminine **0** |
| lorebook | **o lorebook** (m., `os lorebooks`) — alias **World Info** (13) given once, both names kept English | `livro de lore` (**0**), `a lorebook`, `enciclopédia` (**0**) | `lorebooks/overview.md:3,7`; `lorebook(s)` 706; `o/os lorebook(s)` 103 vs feminine **0** |
| character card | **o card de personagem** (m., loan `card`), plural `cards de personagem` | `cartão de personagem` (§7.3, residual 2). **Not banned:** `ficha de personagem` — that is the Game Mode party character sheet, a different object (`game/party-and-npcs.md:15,21`, `game/getting-started.md:115`) | `agents/agents-overview.md:9`; `agents/approvals-and-agent-suite.md:18`; `card(s)` 551, `card de personagem` 59 |
| card (UI panel/tile) | **o cartão**. One exception: the Connections panel's own cards keep the loan, "o card **Text to Speech**", "o card **Local Model**" (see "Character Voice tab (2026-10-03)") | `card` for any other UI panel | `connections/local-self-hosted.md:79` "o cartão **Connection Tests**"; `extending/regex-scripts.md:134,136,138`; `media/scene-video.md:127,129`; `cartão/cartões` 14, of which 12 are UI cards and 2 are residual 2 |
| chat | **o chat** (m., `os chats`) | `a chat`, `conversa` when it means the record, `bate-papo` (**0**) | `chats/managing-chats.md:1`; `chat(s)` 2 435; `o/os chat(s)` 321 vs feminine **0** |
| conversation (the human sense) | **a conversa** — the ongoing exchange between reader and character, and group talk. Never the stored chat record | using `conversa` for the chat object | `chats/group-chats.md:1` "Chats em grupo e conversas em grupo"; `chats/connected-chats.md:15` "uma conversa paralela"; `agents/built-in-agents.md:153` "examina a conversa em lotes"; `conversa(s)` 75, of which ~49 carry a determiner |
| message | **a mensagem** (f.) | `msg` (**0**), `recado` (**0**) | `chats/messages.md:1` "Ações de mensagem: editar, excluir, swipe e regenerar"; `mensagem/mensagens` 850 |
| swipe | **o swipe** (m., verb `dar swipe` / noun kept) | `deslizar` as the noun (1 residual, §7.3), `variação` for a swipe. Legit other sense: `variação` (2) = a Named prompt option — `agents/custom-agents.md:147,149` | `chats/messages.md:1`; `TROUBLESHOOTING.md:260`; `swipe(s)` 111 |
| turn | **o turno** | `rodada` **in the prompt/chat sense**. Legit other sense: `rodada` (18) = a combat round, a poker round, a tool-call round — `game/combat.md:22,26,30`, `CONFIGURATION.md:215` | `agents/knowledge-sources.md:7` "as entradas a cada turno desperdiça tokens"; `turno(s)` 198 |
| agent | **o agente** (m.) — but the panel/product name stays `**Agents**` | `assistente` for an Agent, `bot` for an Agent. Legit other senses: `assistente` (91) = the assistant chat role, a setup wizard, or Professor Mari; `bot` (13) = `Bot Browser`, `/api/bot-browser/`, a table-game bot | `agents/agents-overview.md:1` "Agentes: ajudantes de IA para os seus chats"; `agente(s)` 727 |
| connection | **a conexão** (f.) | `ligação`, `conta`, `integração` for an AI connection. Legit other senses: `ligação` (35) = a map link or a connected-chat link; `integração` (50) = a package's integration type | `connections/connecting-to-a-provider.md`; `agents/custom-agents.md:162`; `conexão/conexões` 592 |
| provider (AI) | **o provedor** | `fornecedor` (**0**), `provedora` (**0**) | `connections/providers-reference.md:15`; `provedor(es)` 373 |
| launcher | **o inicializador** | `lançador` (3 residual, §7.3), `launcher` untranslated in prose | `CONFIGURATION.md:71,88,142`; `TROUBLESHOOTING.md:324`; `inicializador(es)` 73. `launcher` has exactly 3 hits and all three are the script path `scripts/protect-launcher-data.mjs` (`TROUBLESHOOTING.md:270,277`, `development/file-storage.md:31`) |
| launch script | **o script de inicialização** | `script de lançamento` (**0**) | `FAQ.md:9`; `installation/macos-linux.md:3` |
| update (noun) / apply an update | **a atualização** / **aplicar a atualização** — the button stays `**Apply Update**` | `upgrade` (**0**), `atualizar` as a noun | `installation/android-termux.md:90`; `installation/windows.md:204`; `UPGRADING.md:1` "Atualizando Marinara Engine"; `atualização/atualizações` 210 |
| release channel | **o canal (de versão)** | `faixa`, `trilha`, `canal de lançamento` for the release channel. Legit other senses: `faixa` (95) = a CIDR range, a valid value range, a HUD/safe-area strip; `trilha` (47) = `trilha de navegação` (breadcrumb), `trilha musical`, `trilha do catálogo` | `CONFIGURATION.md:237,238`; `installation/windows.md:201`; `installation/macos-linux.md:231`; `UPGRADING.md:128,135`; `canal/canais` 26 |
| channel (Discord) | **o canal do Discord** | `sala`, `servidor` | `chats/connected-chats.md:83`; `integrations/discord-mirror.md:3` (8 of the 26 `canal` hits) |
| channel (network port sense) | **o canal numerado** | reusing `canal` bare where `porta` is meant | `connections/local-self-hosted.md:37` "A porta é o canal numerado que o servidor…" |
| breadcrumb (Maps) | **a trilha de navegação** | `migalhas`, `breadcrumb` | `agents/hierarchical-maps.md:23,41,377,487,605` |
| catalog track | **a trilha do catálogo** | `canal do catálogo` | `CONFIGURATION.md:20` |
| editor working copy (Maps/PRD) | **a cópia de trabalho** — a *local, unsaved* editor buffer, not a Git tree | using it for a Git checkout | `agents/hierarchical-maps.md:162,186,198,265,702`; `development/hierarchical-locations-prd-v3.md:126,880,987`; 12 hits, none of them Git |
| checkout (Git working tree) | **`checkout` stays English in prose**; the install itself is **a instalação via Git**, and the dev tree is **a cópia de desenvolvimento** | translating `git checkout` in a command; `clone` as a Portuguese noun for the tree | `TROUBLESHOOTING.md:39` "Se o próprio checkout não conseguir atualizar"; `UPGRADING.md:33,37`; `installation/containers.md:24` "um checkout do Marinara Engine". `instalação via Git` 5 (`CONFIGURATION.md:237`, `UPGRADING.md:145,169,196`); `cópia de desenvolvimento` 1 (`CONFIGURATION.md:238`). `clone` (19) is legitimate as `git clone` and as the UI button **Clone** (`lorebooks/entries.md:401`, `media/style-profiles.md:55,58`) |
| wake lock | **o wake lock** — untranslated, **unbolded**, lowercase | `bloqueio de ativação` (**0**), `trava de vigília` (**0**), bolding it as if it were a UI label | Exactly 2 hits: `TROUBLESHOOTING.md:324` "solicita um wake lock do Android" and `:330` |
| battery optimization | **a otimização de bateria** | `otimização da bateria` (**0**), `economia de bateria` (**0**) | `TROUBLESHOOTING.md:326,332`; 2 hits |
| background activity / run in background | **a atividade em segundo plano** / **rodar em segundo plano** | `plano de fundo` for process background, `background` in prose. Legit other senses: `plano de fundo` (144) = a wallpaper or scene background; `background` (89) = English UI/CSS/env names such as **Background Change**, `--background`, `SPRITE_BACKGROUND_REMOVAL_ENGINE` | `TROUBLESHOOTING.md:326,332`; `em segundo plano` 23 |
| foreground | **primeiro plano** (`trazido para primeiro plano`, `manter em primeiro plano`) | `frente`, `foreground` in prose. Legit other sense: `foreground` (3) = the CSS tokens `--foreground`, `--primary-foreground`, `--muted-foreground` in `appearance/custom-css-themes.md:75,77,81` | `TROUBLESHOOTING.md:328` (H3) and `:332`; `primeiro plano` 3 |
| frozen (process) | **congelado** / **o congelamento** | `travado` for the OS-frozen process state. Legit other senses: `travado` (11) = a *locked* setting or panel (`CONFIGURATION.md:94,217`, `game/hud-widgets.md:54`) or a *stuck* page/command (`UPGRADING.md:180`, `home/professor-mari.md:55`) | `TROUBLESHOOTING.md:330` "o processo do host está **congelado**"; `congelado` 21, `congelamento` 3 |
| crash | **a falha** / **cair por falha** | `crashar` (**0**), `quebrar` for a crash. Legit other sense: `quebrar` (6) = to break in general — `home/welcome.md:49` "Se algo quebrar", `development/ios-pwa-safe-area.md:57` | `TROUBLESHOOTING.md:330` "e não caiu por falha"; `development/file-storage.md:35` "recuperação após falha"; `falha(s)` 85 |
| phone vendor / OEM | **o fabricante do celular** | `fornecedor`, `OEM` (**0**) | `TROUBLESHOOTING.md:324,326,332`; `fabricante` 3 |
| memory / in memory | **a memória** / **em memória**, **na memória** | `na memória RAM`, `residente` (**0**) | `CONFIGURATION.md:155` "mantém em memória"; `development/file-storage.md:31`; `characters/bot-browser.md:116` "guardados apenas na memória do servidor"; `memória(s)` 87, `em/na memória` 17 |
| phone memory (OOM) | **a memória do celular** | `RAM do aparelho` | `CONFIGURATION.md:155`; `TROUBLESHOOTING.md:314` "o Android ficou sem memória" |
| least-recently-used | **o … usado menos recentemente** | `menos usado recentemente`, `LRU` bare | `CONFIGURATION.md:155` (the one hit); built on `chats/managing-chats.md:96,97` "atividade mais recente" / "atividade mais antiga" |
| evict / drop from memory | **descartar** — `descartado da memória`, `desativa o descarte` | `expulsar` (**0**), `remover da memória` (implies disk deletion) | `CONFIGURATION.md:155`; root shared with `development/file-storage.md:35`, `lorebooks/import-export.md:45`; `descart-` forms 46 |
| cache | **o cache** (m.) — `guardar em cache`, `em cache`, `acertos de cache` | `memória temporária` (**0**), `a cache` | `CONFIGURATION.md:322`; `agents/approvals-and-agent-suite.md:3,95`; `chats/messages.md:95`; 47 hits |
| backup | **o backup** (m., `os backups`) — verb `fazer backup` | `cópia de segurança` (**0**), `salvaguarda` (**0**) | `data/backup-and-restore.md:1` "Fazer backup e restaurar Marinara"; 143 hits |
| snapshot (version history / state) | **o instantâneo** | `snapshot` in user-facing prose, `foto`, `captura` | `characters/creating-and-editing-characters.md:128,141,143`; `characters/personas.md:133`; `chats/branches.md:24`; 12 hits |
| snapshot (English, byte-exact) | left as `snapshot` **only** inside developer-internals docs, English UI labels, and quoted UI strings | translating a quoted string; using `snapshot` in a user-facing guide | 45 hits, fully accounted for: 43 under `development/` (36 of them in `hierarchical-locations-prd-v3.md`), the label **Stats Snapshot** at `game/sessions-and-saves.md:72`, and the quoted string `"Restored the previous app data snapshot."` at `home/professor-mari.md:86` |
| extension | **a extensão** (f.) — the product surface stays `**Personal Extensions**` / `**External Extensions**` | `plugin`, `add-on` (**0**) for Marinara extensions. Legit other sense: `plugin` (5) = a Tailwind/Fastify/PostCSS plugin or a Termux plugin app | `CONFIGURATION.md:57,59`; `extensão/extensões` 102; `extending/personal-extensions.md:3` |
| NPC | **o NPC** (m., `os NPCs`) — the term itself is never translated | `PNJ` (**0**), or replacing `NPC` with `personagem não jogável`. **First-mention gloss is allowed** and the pack uses it: `NPC (personagem não jogável)` | `game/party-and-npcs.md:1,3,65,99`; `NPC(s)` 49. The gloss appears in 7 files — `agents/built-in-agents.md:111`, `game/dice-and-skill-checks.md:68`, `game/getting-started.md:11`, `game/party-and-npcs.md:3`, `game/sessions-and-saves.md:70`, `integrations/discord-mirror.md:47`, `media/tts-setup.md:89` |
| persona | **a persona** (f.) | `o persona` (**0**), `perfil` for the persona object. Legit other sense: `perfil/perfis` (274) = the separate Profiles features — Conversation Mode profiles, settings profiles, style profiles, Noodle profiles | `characters/personas.md:3,7,9`; `characters/choosing-your-persona.md:3`; `a/as persona(s)` 97 |
| app / application | **o aplicativo** — enforced everywhere in Portuguese prose | **`app`** as a Portuguese noun | `aplicativo` 443. `app` has **73** hits and every one is non-prose: a path or identifier (`/app/data`, `App.tsx`, `app.ts`, `--sidebar`-style code), an English UI label (**Refresh App**, **App Style**, **App Behavior**, **Install App**), the phrase `Progressive Web App`/PWA, a quoted English string, the CSS class `mari-app`, or the fixed technical term `app shell` (§7.3, residual 6) |
| user | **o usuário** | `utilizador` (**0**) | `CONFIGURATION.md:3,152`; 141 hits |
| file / folder | **o arquivo** / **a pasta** | `ficheiro` (**0**), `diretório` in user-facing prose (6 residual, §7.3) | `CONFIGURATION.md:71`; `data/where-data-is-stored.md:11`; `arquivo(s)` 828, `pasta(s)` 426 |
| save (verb) | **salvar** | `guardar` as save, `gravar` (1, and it means "to write to disk") | `characters/personas.md:133`; `salv-` forms 525 (infinitive `salvar` 84) |
| delete | **excluir** | `deletar` (**0**); `apagar` for user data (6 residual, §7.3) | `data/clearing-data.md:3` "aprende a excluir os seus dados"; `excluir` 118, all `exclu-` forms 212 |
| screen | **a tela** | `ecrã` (**0**) | `agents/custom-agents.md:33`; `tela(s)` 212 |
| library (of characters/lorebooks) | **a biblioteca** | `livraria` (**0**) | `lorebooks/overview.md:23,25`; `characters/library-organization.md`; 130 hits |
| toggle | **o botão liga/desliga** | `alternador` (**0**); `interruptor` and `botão de alternância` (4 residual, §7.3). Legit other senses: `toggle` (9) and `switch` (15) only ever appear as code identifiers or English UI labels (**Switch branch**, **Boolean toggle**) | `agents/memory.md:71`; `extending/regex-scripts.md:134`; 139 hits |
| dropdown | **o menu suspenso** | `lista suspensa` (**0**), `dropdown` in prose. Legit other sense: `dropdown` (1) is the English UI option label **Dropdown** at `prompts/preset-variables.md:33` | `connections/connecting-to-a-provider.md:34`; `media/scene-video.md:127`; 96 hits |
| slider | **o controle deslizante** | `cursor deslizante` (**0**), `slider` in prose. Legit other sense: `slider` (2) appears only inside code blocks (`kind: "slider"`) | `appearance/appearance-settings.md:87,90,95`; 26 hits |
| tab | **a aba** | `separador` for a tab, `guia` (reserved for *guide*). Legit other sense: `separador` (3) = a separator character — `chats/messages.md:74`, `prompts/preset-variables.md:19` | `installation/macos-linux.md:229`; `extending/regex-scripts.md:136`; `aba(s)` 311 |
| guide (document) | **o guia** | `manual` as a noun for a guide. Legit other sense: `manual`/`manualmente` (130) = manual/by hand — `CONFIGURATION.md:37`, `FAQ.md:47` | `agents/agents-overview.md:3`; `guia(s)` 409 |
| checkbox | **a caixa de seleção** | `checkbox` (**0**) | `characters/bot-browser.md:72,77,81`; `data/clearing-data.md:44`; 22 hits |
| sidebar vs side panel | **a barra lateral** is the app rail with the tab icons; **o painel lateral** is the panel that opens inside it (Chat Settings, Agents, Personas). Both are correct — they are different objects | `sidebar` in prose. Legit other sense: `sidebar` (3) = the CSS tokens `--sidebar`, `--sidebar-border` and one ASCII layout diagram | `barra lateral` 30 — `lorebooks/overview.md:25`, `characters/creating-and-editing-characters.md:13`, `agents/hierarchical-maps.md:120`. `painel lateral` 34 — `agents/agents-overview.md:23,37`, `chats/group-chats.md:43,45` |
| slash command | **o comando de barra** | `comando slash` (**0**), `barra de comandos` (**0**) | `chats/slash-commands.md:1` "Referência de comandos de barra"; 27 hits |
| streaming | **o streaming** (m.) | `transmissão` for the token stream. Legit other sense: `transmissão` (1) = a broadcast, at `roleplay/getting-started.md:96` | `chats/sending-and-streaming.md:1` "Enviar mensagens e streaming"; `streaming` 36 |
| embedding (the object) | **o embedding** (m., `os embeddings`) | `incorporação` (**0**) as the noun | `agents/memory.md:71`; `lorebooks/semantic-search.md:11`; `embedding(s)` 118 |
| vectorizing (the action) | **a vetorização** / `vetorizado`, `vetorizada` — the *process* of producing embeddings, matching the **Vectorize** button | using `vetorização` for the embedding object | `lorebooks/semantic-search.md:75,88,96,104`; `connections/local-model.md:151`; `vetorização` 9 + `vetorizad-` 6 = 15 hits |
| tracker | **o tracker** (m.) | `rastreador` (**0**) | `roleplay/hud-and-trackers.md`; `chats/branches.md:24`; `tracker(s)` 158 |
| sprite | **o sprite** (m.) | `boneco` (**0**), `imagem de personagem` (**0**) | `characters/sprites.md:1` "Sprites de personagem (expressões e corpo inteiro)"; `sprite(s)` 268 |
| achievement | **a conquista** — the panel and button stay `**Achievements**` | `realização` (**0**), `troféu` for the achievement. Legit other sense: `troféu` (1) = the literal trophy icon at `home/achievements.md:15` | `home/achievements.md:13,15,25`; `conquista(s)` 29 |
| API key | **a chave de API** | `chave da API` (**0**), `API key` in Portuguese prose. Legit other sense: `API Key` (26) is the English UI field label and quoted English text | `conversation/emoji-stickers-gifs.md:79`; `connections/providers-reference.md:11`; `chave(s) de API` 105 |
| model | **o modelo** | `motor` for an AI model. Legit other sense: `motor` (12) = an *engine* — the sprite background-removal engine, the regex engine, the ONNX runtime, the game engine | `connections/providers-reference.md:15`; `modelo(s)` 683 |
| prompt override | **a substituição de prompt** — the UI section stays `**Prompt Overrides**` | `sobrescrita` **as the name of this feature** (**0**), `override` as a Portuguese noun. Legit other senses: `override` (39) is always an English UI name (**Scenario Override**, **Connection Override**, **Prompt Overrides**) or `docker-compose.override.yml`; `sobrescrit-` (7) is the ordinary verb "to overwrite" — `chats/chat-settings.md:51`, `home/professor-mari.md:90` | `prompts/prompt-overrides.md:3`; `development/noodle-internals.md:7,22`; 4 hits |
| unset (config default) | **não definido** — distinct from `vazio` (empty) and `desligado` (off) in the same table | using `vazio` for unset | 5 hits: `CONFIGURATION.md:155`, `:238` (`UPDATES_APPLY_DISABLED` default), `:280` "um `TZ=` vazio também conta como não definido"; `TROUBLESHOOTING.md:365`; `installation/android-termux.md:15` |
| timeout | **o tempo limite** / **tempo … esgotado** | `timeout` in prose. Legit other sense: `timeout` (27) appears only inside env-var names such as `CHAT_GENERATION_TIMEOUT_MS` | `CONFIGURATION.md:15,201`; `TROUBLESHOOTING.md:330` "tempo da requisição esgotado"; `tempo(s) limite` 31 |
| allowlist | **a lista de IPs permitidos** | `whitelist` (**0**), `lista branca` (**0**) | `REMOTE_ACCESS.md:1,3,85,87`; `FAQ.md:14,37`; `CONFIGURATION.md:12,110`; 28 hits |
| shard / sharded storage | **o fragmento** / **fragmentos identificados pela chave de propriedade**; the verb is **fragmentar** | `shard` as a Portuguese noun. Legit other sense: `shard` (4) appears only in code identifiers — the `unshard` command and `SHARD_KEY_COLUMNS` | `development/file-storage.md:31,35,64`; `data/where-data-is-stored.md:21`; `fragmento(s)` 9 |

---

## 4. Typography & punctuation

All figures below are whole-pack counts over the shipped bytes.

| Rule | Verified how |
|---|---|
| **Straight ASCII double quotes only** (`"…"`). Curly quotes `“ ” ‘ ’` and guillemets `« »` are banned — Portuguese typographic quotes are *not* used in this pack. | `“ ” ‘ ’` **0 occurrences**; `« »` **0**. `TROUBLESHOOTING.md:330` `"Opening chat..."`; `home/achievements.md:61`. Matches `CONTRIBUTING.md:237` ("straight quotes"). |
| **En dash `–` is the parenthetical dash**, spaced. Em dash `—` is not the house dash. | `–` 54 hits in 11 files (`lorebooks/entries.md:174,179,185`; `game/game-assets.md:95`; `agents/hierarchical-maps.md:613`); `—` only 7, in 4 files, all residual (§7.3, residual 1). `CONTRIBUTING.md:237` says "en dashes". |
| **Menu paths use `→`**, normally inside a single bold span, then one Portuguese gloss with the same arrows. 45 of the 82 arrows sit inside a bold span; the other 37 are in glosses, backticked location paths, or the four unbolded table cells noted below. | `→` 82 hits in 21 files. `agents/built-in-agents.md:3` `**Agents → Agent Organizer** (agentes → Organizador de agentes)`; `CONFIGURATION.md:31` `**Settings → Advanced → Danger Zone** (Configurações → Avançado → Zona de perigo)`. Non-menu uses that are correct: backticked Maps hierarchies (`agents/hierarchical-maps.md:389,513,705` — `` `Tower → Floor 7 → Alchemy Lab` ``) and "then" between two bold labels (`lorebooks/entries.md:377`). Unbolded menu paths inside table cells — `CONFIGURATION.md:243,316`, 4 arrows — are residual (§7.3, residual 9). |
| **No NBSP, no narrow NBSP, no soft hyphen, no ideographic space, no zero-width joiner.** Portuguese needs no pre-punctuation space. | U+00A0 **0**, U+202F **0**, U+2011 **0**, U+00AD **0**, U+3000 **0**, U+200B **0**, U+200D **0**. Also U+2212 (minus), U+2012, U+2015, U+2032: all **0**. |
| **Ellipsis: never author one.** `…` (U+2026, 15 hits in 8 files) and `...` (ASCII, 102 hits) appear **only** where they are copied byte-exact out of an English UI string, an English code/XML placeholder, or a path pattern that English also shows with an ellipsis. Do not normalise either direction. | `…`: UI labels at `UPGRADING.md:27,135,139,182`, `lorebooks/entries.md:13,31`, `characters/creating-and-editing-characters.md:29`, `connections/connecting-to-a-provider.md:34`, `data/backup-and-restore.md:30`; non-label but still English-mirrored at `TROUBLESHOOTING.md:275` (`` `messages.post-unshard-…` ``), `agents/built-in-agents.md:160` (`<memory_nags>…</memory_nags>`), `development/localization.md:51` (a Polish sample string). ASCII form at `TROUBLESHOOTING.md:330` `"Opening chat..."`, `characters/bot-browser.md:34,57,136` (**Search characters...**, **Importing...**). See §5.1 for why. |
| **Decimal comma, thousands period** — Brazilian convention, in prose and tables. | `connections/local-model.md:72,73,77` "cerca de 5,4 GB", "cerca de 3,6 GB"; `game/combat.md:43` "multiplica o total por 1,5"; `agents/built-in-agents.md:200` "16.384"; `conversation/table-games.md:109` "1.000". |
| **Never reformat numbers inside code, paths, versions, or IPs.** `192.168.1.42`, `0.0-1.0`, `7860`, `versionCode` stay byte-identical to English. | `FAQ.md:30` `http://192.168.1.42:7860`; `agents/built-in-agents.md:250` `0.0-1.0`. |
| **Percent sign is closed up**: `75%`, `250%`. | 65 closed-up hits; `appearance/appearance-settings.md:87,90` ("de 0% a 100%", "de 75% a 250%"). A digit followed by space-then-`%` occurs **0** times. |
| **Headings are sentence case in Portuguese**, with English proper names keeping their own capitalisation. | `chats/managing-chats.md:1` "Como gerenciar a lista de chats"; `game/combat.md:1` "Game Mode: combate"; `characters/sprites.md:1` "Sprites de personagem (expressões e corpo inteiro)". |
| **Bold is allowed inside headings** when the heading names a UI surface. | `lorebooks/overview.md:23` `## O painel **Lorebooks**`. |
| **List mechanics**: full-sentence bullets end with a period; label bullets use `- **Label**: gloss` or `- **Label** — gloss` and still end with a period. Numbered procedure steps end with a period. | `CONFIGURATION.md:22-29`; `agents/custom-agents.md:113,114`; `FAQ.md:13-30`. |
| **Colon before a code fence or a menu path**, not a comma. | `FAQ.md:15`; `installation/windows.md:204`. |
| **Files are LF, UTF-8, no BOM, with a trailing newline.** | Re-verified over all 126 files: 0 CRLF files, 0 BOM, 0 files missing a trailing newline. Enforced by the branch's `.gitattributes`; the Engine's own root file pins `* text=auto eol=lf` (added for #5598), and the pack needs the same because `manifest.json` hashes working-tree bytes. |

---

## 5. UI labels & glosses

### 5.1 Byte-exact rule

**Any string the reader will see on screen is reproduced byte-for-byte from English.** That
includes capitalisation, the ellipsis character, trailing periods, and the `/` in
`Install / Start Marinara`. Never translate it, never "fix" it, never localise its
punctuation.

- `**Install / Start Marinara**` — the slash and its spaces are part of the string. 7 hits:
  `INSTALLATION.md:27`, `TROUBLESHOOTING.md:289,300,310`, `UPGRADING.md:103`,
  `installation/android-termux.md:19,22`.
- `characters/creating-and-editing-characters.md:29` `**Uploading…**`, `**Embedding…**`,
  `**Saving…**` — U+2026, because `en.json` uses U+2026 for those keys.
- `TROUBLESHOOTING.md:330` `"Opening chat..."` — ASCII dots, because
  `en.json` key `ui.chat.chatarea.openingChat` is literally `"Opening chat..."`.
  Source of truth: `packages/client/src/localization/locales/en.json`.
- `lorebooks/entries.md:13` `**Search entries…**` ↔ `en.json` `chat.settings.inlineLorebook.search`.
- `data/backup-and-restore.md:30` `**Creating backup…**` ↔ `en.json`
  `ui.panels.advancedsettings.creatingBackup`.

### 5.2 The two presentation patterns

**Pattern A — bold label + one parenthetical Portuguese gloss** (the dominant one; **974**
bold spans are immediately followed by a parenthetical, against **6 752** bold spans in
total — i.e. the gloss is a *first-mention* device, not a per-occurrence one. Note that not
every bold span is an English label: some bold Portuguese, so 6 752 is an upper bound on
"bold English labels", and 974 an upper bound on glosses, since a few parentheticals are
not glosses):

```
Abra **Agents → Agent Organizer** (Organizador de agentes) para instalar ou desinstalar.
```
`CONFIGURATION.md:20`. More: `installation/android-termux.md:90` `**Settings**
(Configurações)`, `**Check for Updates**` (procurar atualizações), `**Apply Update**`
(aplicar a atualização); `FAQ.md:9` `**Access blocked**` (acesso bloqueado);
`TROUBLESHOOTING.md:330` `**Server unreachable**` (servidor inacessível) and
`**Unreachable (request timed out)**` (inacessível: tempo da requisição esgotado).

Gloss mechanics:
- The gloss is **lowercase** unless it is itself a proper name or a menu label that the
  Portuguese UI would capitalise (`(Configurações)`, `(Configurações → Avançado → Zona de
  perigo)`).
- **Gloss once per file, at first mention.** In `installation/android-termux.md`,
  `**Settings**` occurs exactly once, at line 90, and carries its gloss there. In files
  where a label recurs, only the first mention is glossed — `UPGRADING.md:13` glosses
  `**Settings** (Configurações)` and later lines use it bare.
- When a gloss would itself need parentheses, use a **colon** inside the gloss rather than
  nesting: `**Unreachable (request timed out)** (inacessível: tempo da requisição esgotado)`
  — `TROUBLESHOOTING.md:330`.
- **Do not stack three parentheticals in one sentence.** Where a third label appears, leave
  it unglossed as a proper name — `Support Diagnostics` in `TROUBLESHOOTING.md:330`, which
  also mirrors English in not bolding it.

**Pattern B — quoted status/help string, byte-exact, no gloss.** Full sentences the app
prints are quoted in straight double quotes and left in English with no Portuguese
rendering:

```
Aparece a mensagem "Restored the previous app data snapshot."
```
`home/professor-mari.md:86`. More: `TROUBLESHOOTING.md:129`
`"This parameter is sent to the model"`; `home/achievements.md:61`; `UPGRADING.md:133,164`;
`media/scene-backgrounds.md:81` `"Every image request needs a prompt."`;
`media/scene-video.md:127`. **`pt-br` is not one of the locales that translate these.**
Re-measured: **678** double-quoted spans in prose (fenced and inline code excluded), of
which **15** are Portuguese — and every one of those 15 is an allowed exception, not a
translated UI message: a quoted cross-reference to another section's Portuguese title
(`appearance/card-css-theming.md` "O que você não pode estilizar";
`conversation/calls.md` "Ative as chamadas em um chat") or example dialogue and example
prompts the reader types (`game/combat.md` "Eu chuto areia na lente rachada do Ruin
Guard."; `home/professor-mari.md` "o que você lembra?"; `lorebooks/entries.md` "não saia do
personagem"; `agents/hierarchical-maps.md` "Vamos para a Kitchen"). A Portuguese quoted
string that is neither of those is a regression.

### 5.3 Emphasis on state words

An English state word that the UI itself shows keeps the English bold; a Portuguese state
word takes bold only where English bolds it: `agents/approvals-and-agent-suite.md:55` marks
the edit as `**stale**` (desatualizada); `TROUBLESHOOTING.md:330` writes `**congelado**`,
keeping English's bold on `frozen` while translating the word.

---

## 6. Language-specific mechanics

| Mechanic | Rule | Evidence |
|---|---|---|
| **Preposition + article contraction** | Mandatory throughout: `de`+`o` → `do`, `em`+`o` → `no`, `a`+`o` → `ao`, `por`+`o` → `pelo`, `de`+`a` → `da`. This is what makes the product-name rule in §2.1 a *contraction* rule, not an *article* rule. | `CONFIGURATION.md:20` "do catálogo"; `agents/agents-overview.md:3` "no Marinara" |
| **Gender assignment for English loanwords** | Tech loans are **masculine by default**: `o prompt`, `o token`, `o preset`, `o lorebook`, `o chat`, `o card`, `o backup`, `o cache`, `o swipe`, `o tracker`, `o sprite`, `o embedding`, `o streaming`, `o NPC`, `o wake lock`. The exceptions are loans with an obvious Portuguese feminine anchor: **`a persona`**, **`a API`**, **`a URL`**. | Masculine-article hits: prompt 152 · lorebook 103 · preset 53 · chat 321 · card 94 · token 18, each with **0** genuine feminine counterparts. `a persona(s)` 97 vs `o persona(s)` **0**; `characters/personas.md:3` "uma persona" |
| **Plural of loanwords** | Add `-s` and leave the stem alone: `prompts`, `tokens`, `presets`, `lorebooks`, `chats`, `cards`, `backups`, `sprites`, `NPCs`, `swipes`. Never `NPC's`, never an invariable plural. | `game/party-and-npcs.md:1` "equipe e NPCs"; `characters/galleries.md:91` |
| **Adjective agreement with the carrier noun**, not with the English name | `a janela **Review Character Card Updates**` → feminine agreement; `o painel **Lorebooks**` → masculine. | `agents/approvals-and-agent-suite.md:40`; `lorebooks/overview.md:23` |
| **Verb "to support"** | Use `ter suporte a`, not the calque `suportar`. | `connections/subscription-clis.md:51` "só têm suporte a chat de texto", `:129` "só tem suporte a chat de texto"; `suporte a` 15. **One residual**: `connections/local-self-hosted.md:59` "não suporta chamadas de ferramenta" (§7.3, residual 10) — that is the only `suportar` form in the pack |
| **Hyphenation of prefixes** | Follow the Acordo: `pré-visualização`, `pós-processamento`, but `automaticamente`, `autoridade` closed. | `pré-visualização` 7 (`CONFIGURATION.md:55` ×2, `:242`; `agents/hierarchical-maps.md:349,666,881`; `characters/colors-and-stats.md:13`); `pós-processamento` 6 (`agents/built-in-agents.md:147,198`; `development/frontend.md:567`; `media/illustrator-agent.md:7`; `development/architecture-map.md:90,290`) |
| **`por que` / `porque` / `por quê`** | Standard Brazilian orthography; interrogative headings use `Por que…`. | `FAQ.md` question headings |
| **Do not translate code, paths, env-var names, URLs, link targets, or fragments** | `DATA_DIR`, `/app/data`, `start-termux.sh`, `ipconfig`, `.env`, `#anchors` all stay byte-identical. This is enforced by the branch rules and by `validate-pack.mjs`. | `CONFIGURATION.md:76,152`; `FAQ.md:15,30`; `docs-i18n/README.md` step 1 |
| **Table cells keep the pack's compact pipe formatting** | No English-style column padding; write `| a | b |` and let it be ragged. | `CONFIGURATION.md:152-160`; `connections/local-model.md:72` |

---

## 7. QA checks & known traps

### 7.1 Mechanical checks (run these before shipping an edit)

Run from the pack root (`pt-br/`) unless stated. Every expected count below is the state of
the pack as shipped.

1. **European Portuguese sweep** — must be **0** hits:
   `grep -rEn "ficheiro|ecrã|utilizador|telemóvel|\bgerir\b|\baceder\b|carregar em|\brato\b" .`
   (`rato` needs eyeballing: it is a substring of `barato`/`retrato`.)
2. **`app` sweep** — every hit must be a path or identifier, a code block, an English UI
   label (**Refresh App**, **App Style**, **App Behavior**, **Install App**), the phrase
   `Progressive Web App`, a quoted English string, the CSS class `mari-app`, or the fixed
   term `app shell`: `grep -rEn "\bapp\b" .` — **73 hits today, all accounted for**. A hit
   that is none of those (an `app` used as a Portuguese noun) is the regression.
3. **Product-name contraction** — must be **0** outside the `chamado de` formula:
   `grep -rEn "\b(de|em) Marinara" .` (2 hits today, both `chamado (só) de Marinara`:
   `agents/memory.md:7`, `installation/macos-linux.md:3`).
4. **Address form** — must be **0**: `grep -rEn "\b(tu|vós|teu|tua)\b|o senhor|\bClica\b" .`
5. **Curly quotes / guillemets** — must be **0**: `grep -rn "[“”‘’«»]" .`
6. **Em dash** — 7 known residuals in 4 files (§7.3); any new one is a regression:
   `grep -rn "—" .`
7. **Invisible characters** — must be **0** for U+00A0, U+202F, U+2011, U+00AD, U+3000,
   U+200B, U+200D: `grep -rnP "\x{00A0}"` (or a Python scan; plain `grep -E` with a
   `\uXXXX` escape does *not* work in this shell — see §7.2).
8. **Loanword gender** — must be **0 *real* hits**:
   `grep -rEn "\bas? (prompts?|tokens?|presets?|lorebooks?|chats?|cards?|backups?)\b" .`
   This grep returns **9 hits today and every one is a false positive** — the `a` is the
   preposition (`vinculados a chats`, `suporte a chat de texto`, `dedicada a embeddings`,
   `chat a chat`) or is inside a quoted English string (`"Every image request needs a
   prompt."`). Eyeball each hit; the check passes only when none is a genuine article.
   The reliable positive control: masculine-article counts in §6.
9. **Line endings / BOM / trailing newline** — 0 CRLF files, 0 BOM, 0 missing final newline.
10. **UI-string byte-exactness** — for every quoted or bolded English label, diff it against
    `packages/client/src/localization/locales/en.json`. Watch the ellipsis: `en.json` mixes
    `…` (e.g. `ui.panels.advancedsettings.creatingBackup`) and `...` (e.g.
    `ui.chat.chatarea.openingChat`). Normalising either way is a regression.
11. **Link text ↔ target H1** — recompute the mirroring table (see §7.4) and compare with the
    baseline using the *same* classifier: 902 whole-file links, 745 exact, 14 case-only,
    143 differing beyond case. Do not compare a fresh split against a differently-classified
    ledger number (§7.4).
12. **Pack validator** — from an Engine checkout at the matching `staging` commit:
    `node scripts/docs-i18n/validate-pack.mjs <path>/pt-br` then
    `node scripts/docs-i18n/build-manifest.mjs <path>/pt-br --source-commit <engine-sha>`.
    Validator re-run on 2026-09-01: **passed — "Pack validation passed: 125 translated
    docs, 125 English docs."**

### 7.2 Tooling traps

- **`grep -E` in this Git-Bash shell does not expand `$'\uXXXX'` escapes**, and a bracket
  expression like `[“”]` matches *bytes*, producing spectacular false counts
  (52 039 "curly quotes" in a pack that has none). Use the `Grep` tool with the literal
  character pasted in, or a small Python scan with `encoding='utf-8'`.
- **Python on this machine prints to a cp1252 console.** Any script that prints `→` or `…`
  dies with `UnicodeEncodeError`. Wrap stdout:
  `sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')`.
- **Word boundaries break on accented characters** in this locale: `grep -Eo "\bvocê\b"`
  returns 0 in a file with 1 309 occurrences, because ASCII `\b` sees the boundary *inside*
  `você`. Drop the trailing `\b` after an accented letter, or use the explicit class this
  glossary counts with: `(?<![A-Za-zÀ-ÿ])…(?![A-Za-zÀ-ÿ])`. Same failure mode hits `conexão`,
  `atualização`, `extensão`, `instantâneo`, `pré-visualização`. This is the Latin-script
  version of a trap that is total in non-Latin scripts — a JS-style `\w`/`\b` matches no
  Cyrillic, CJK or Devanagari character at all, so a `\w`-based sweep silently reports zero
  on those packs. Never trust a zero from a `\b`/`\w` pattern on non-ASCII text.
- **`\bde Marinara\b` also matches `onde Marinara`.** Anchor on a leading space or `(^|\s)`.
- **A "banned term" grep almost always over-fires.** Most banned alternates in §3 exist in
  the pack in an unrelated sense (`faixa` = CIDR range, `motor` = engine, `perfil` =
  Profiles feature, `manual` = manually, `rodada` = combat round, `ficha` = poker chip).
  Read the §3 "legit other sense" notes before filing a regression from a raw count.
- **Never let Git check the pack out as CRLF.** The branch `.gitattributes` must pin LF
  (the Engine root uses `* text=auto eol=lf`, added for #5598) precisely because
  `manifest.json` hashes working-tree bytes and `raw.githubusercontent.com` serves LF. A
  CRLF checkout invalidates all 125 hashes at once.
- **`validate-pack.mjs` is narrower than it looks.** Read against the script itself: it
  checks orphan files with no English counterpart, a leading `# ` H1 on every file,
  relative link *targets* existing in the English source, images the English source does
  not have, and `manifest.json` presence, completeness and hash freshness. It does **not**
  check terminology, link *text*, UI-string byte-exactness, fragment validity, or content
  drift — the pack passes today while carrying the drift in residual 8.

### 7.3 Known pack residuals — documented, not silently fixed

These exist in the shipped bytes. Leave them alone unless a maintainer asks for a cleanup
pass; they are listed so a future sweep does not "discover" them as new regressions.

1. **7 em dashes** in 4 files, where the house dash is the en dash:
   `agents/custom-agents.md:113,114` (label bullets), `TROUBLESHOOTING.md:260,326`,
   `data/where-data-is-stored.md:21` (**two** on that one line, a paired parenthetical),
   `lorebooks/entries.md:189` (inside quoted English example content, so arguably correct).
2. **`cartão` used for the character card** in `characters/galleries.md:81,91` ("no cartão",
   "as exportações de cartão PNG"), against the pack's dominant `card de personagem` (59).
   The other 12 `cartão`/`cartões` hits are the correct UI-card sense.
3. **`interruptor` for a toggle** in `agents/agents-overview.md:42,43` and
   `prompts/preset-variables.md:17`, against the dominant `botão liga/desliga` (139 hits);
   plus one **`botão de alternância`** in `chats/connected-chats.md:75`.
4. **`Personal Extensions` translated in one file, kept English in its sibling**:
   `extending/personal-extensions.md:1` H1 is "Extensões pessoais" (EN H1: "Personal
   Extensions") while `extending/writing-personal-extensions.md:1` is "Como escrever
   Personal Extensions" (EN: "Writing Personal Extensions"). The two cross-links between
   them therefore cannot both mirror their targets.
5. ~~One `o Professor Mari`.~~ **Withdrawn on 2026-09-01: this residual does not exist.**
   A full sweep finds **0** masculine-marked forms (`o` / `do` / `ao` / `pelo Professor
   Mari`) against 41 feminine-marked ones. See §2.3. The slot is kept numbered so the
   cross-references in older notes still resolve.
6. **`app shell` kept as a technical term** in `development/ios-pwa-safe-area.md:29,35,54,
   67,68,69,96,97`. This is the only prose survival of `app` and it is deliberate — the term
   names a specific DOM container (`mari-app`), not "the application".
7. **`manifest.json` carries no `sourceCommit`.** `build-manifest.mjs` accepts
   `--source-commit` and writes the field only when given; the shipped `pt-br/manifest.json`
   has just `language` and `files`. There is consequently **no recorded English baseline**
   for this pack. Supply `--source-commit` on the next rebuild.
8. **Content drift against `docs/` at `staging` HEAD** (2026-09-01): 8 files where the
   English side has since gained links or table rows —
   `CONFIGURATION.md` (+3 table rows, +1 link), `FAQ.md` (+1 heading),
   `agents/built-in-agents.md` (+1 link), `characters/creating-and-editing-characters.md`
   (+1 link), `development/frontend.md` (+2 table rows),
   `extending/personal-extensions.md` (+1 row, +1 link), `media/tts-setup.md` (+1 link),
   `prompts/macros.md` (+1 heading). `validate-pack.mjs` passes anyway (see §7.2). Because
   of residual 7 this cannot be attributed to a specific English revision. Re-measured
   2026-09-01 against `docs/` and unchanged: the same 8 files, the same deltas, and the
   file sets are otherwise identical in both directions (0 orphans, 0 missing).
9. **Four unbolded menu-path arrows in table cells**: `CONFIGURATION.md:243`
   ("consentir em Settings → Advanced → Danger Zone") and `:316`
   ("(Settings → General → Documentation Language)"). The house pattern puts a menu path
   inside one bold span; these two cells mirror English's unbolded prose instead.
10. **One `suportar` calque**: `connections/local-self-hosted.md:59` "não suporta chamadas
    de ferramenta", against the house `ter suporte a` (§6). It is the only `suportar` form
    in the pack.
11. **`lançador` for launcher, 3 hits, all in developer docs**:
    `development/code-cleanup-audit.md:242`, `development/optional-agent-packages.md:140`
    (×2), against the user-facing `inicializador` (73).
12. **`checkout` left untranslated in Portuguese prose, 3 hits**: `TROUBLESHOOTING.md:39`,
    `UPGRADING.md:37`, `installation/containers.md:24`. This is now written up as the rule
    in §3 rather than as a defect, because the pack is consistent about it and there is no
    competing Portuguese rendering — but it *was* recorded as banned, so it is listed here.
13. **`diretório` in user-facing prose, 6 hits**, all `diretório de dados` in
    `TROUBLESHOOTING.md:241,243,245`, against the house `pasta` (426).
14. **`apagar` used for user data, 6 hits**, including `data/clearing-data.md:3,42,54`
    ("apagar tudo de uma vez", "apagar parte dos dados"), against the house `excluir` (118).
    The ledger recorded `apagar` as banned for user data; the pack does not honour that.
15. **One `deslizar` as a noun**: `settings/settings-overview.md:97` "o deslizar do dedo",
    inside the gloss of **Intuitive swipe navigation**, against the house `swipe` (111).

### 7.4 Link-text ↔ H1 mirroring — the ledger claim, corrected

**[RULING]** The recorded cycle ruling reads: *"Link-text↔H1 mirroring is mechanically
enforced (0 paraphrases)."* PR #4229 states it more narrowly: *"link text unified to each
target's actual H1 for the most-linked guides."*

**The pack does not support the absolute form.** Measured over all 902 whole-file relative
links (fragment links and external URLs excluded), re-run on 2026-09-01 against both trees:

| | `pt-br` | `docs/` (English baseline) |
|---|---|---|
| whole-file links | 902 | 902 |
| link text == target H1 | **745** (82.6 %) | 703 (77.9 %) |
| case-only difference | 14 | 11 |
| differs beyond case | **143** | 188 |
| — of those, short form of the H1 | 115 | 105 |
| — of those, **reworded** | **28** | 83 |

So the audit was real and substantial — the pack roughly *tripled* the exact-mirroring
margin over English and cut reworded link text to about a third of English's — but
"0 paraphrases" is not true of the shipped bytes. **Record the ruling, enforce the
measurable version**: no *new* reworded link text, and the set below is the accepted one.

**The short-form/reworded split is classifier-sensitive; the first three rows are not.**
The ledger recorded 118/25 for `pt-br` and 112/76 for English; this re-measure gets 115/28
and 105/83 from the same 902/745/14/11/703 skeleton. The difference is entirely where you
draw "short form": the classifier used here counts a link as *short form* only when the H1
starts with the link text, or the link text equals the H1's text before its first `:` or
its first `(`. Anything else — a suffix match, a case-differing prefix — lands in
*reworded*. **Re-run with this same rule before comparing**, or the delta is an artifact.

The 28 reworded links under that classifier, by source → target:

- `CONFIGURATION.md` → `media/scene-video.md` ×2 — "Vídeo de cena" vs "Geração de vídeo de cena"
- `settings/settings-overview.md` → `media/scene-video.md` ×1 — same pair
- `settings/settings-overview.md` → `media/music.md` — "Música" vs "Music DJ: Spotify, YouTube e músicas locais"
- `TROUBLESHOOTING.md`, `extending/personal-extensions.md`,
  `extending/writing-personal-extensions.md`, `integrations/home-assistant.md` ×2
  → `CONFIGURATION.md` (5 links) — "Configuração do servidor" vs "Referência de configuração do servidor"
- `INSTALLATION.md` → `installation/windows.md` ×2 — "Instalação no Windows" vs "Guia de instalação no Windows"
- `INSTALLATION.md` and `FAQ.md` → `installation/android-termux.md` ×2 — vs "Guia de instalação no Android (Termux)"
- `chats/branches.md` → `chats/managing-chats.md` ×2 — "Gerenciar a lista de chats" vs "Como gerenciar a lista de chats"
- `chats/guided-and-impersonate.md` → `prompts/presets.md` ×2 — "Presets" vs "Editor de presets e gerenciador de prompts"
- `extending/personal-extensions.md` → `extending/writing-personal-extensions.md` ×2 and
  `extending/writing-personal-extensions.md` → `extending/personal-extensions.md` ×2 — the
  four cross-links of residual 4, which cannot all mirror because the sibling H1s disagree
- `extending/writing-personal-extensions.md` → `development/personal-extensions.md` — "Arquitetura de Personal Extensions" vs "Arquitetura das Personal Extensions"
- `media/animated-expressions.md` → `characters/sprites.md` ×2 — "Sprites de Personagem" vs "Sprites de personagem (expressões e corpo inteiro)" (case-differing prefix)
- `agents/built-in-agents.md` → `noodle/overview.md` — "…a linha do tempo social do aplicativo" vs "…dentro do aplicativo"
- `agents/built-in-agents.md` → `game/storyboard.md` — "Agente Storyboard: Roleplay e Game Mode" vs "Guia do agente Storyboard"
- `lorebooks/overview.md` → `lorebooks/entries.md` — "guia de entradas" vs the full H1
- `noodle/settings.md` → `conversation/schedules.md` — "agendas de personagem" vs "Agendas de personagem e mensagens autônomas"

### 7.5 Recorded rulings kept without pack evidence

Carried forward from the original cycle; the pack cannot show them, so they are recorded,
not verified:

- **The article standard was a maintainer ruling that reversed an earlier decision.** The
  original glossary prescribed *no* article with the product name; the maintainer overruled
  it to `do/no Marinara`. The pack shows only the outcome (§2.1, one-sided and verified),
  never the reversal — there is no in-pack artifact of the earlier rule or its overturning.
- **"Link-text↔H1 mirroring mechanically enforced, 0 paraphrases"** — recorded as stated,
  and **disproved** by the pack: 28 reworded link texts survive. §7.4 carries the
  measurable replacement rule and the accepted set.
- **Process ruling (PR #4229): every file passed structural verification, dialect,
  address-form and terminology sweeps, plus an independent language-QA panel.** No artifact
  of those sweeps ships with the pack.
- **Process ruling (PR #4229): runtime verification against a throwaway data dir** with a
  materialized pack — viewer fully Portuguese, Settings coverage counts, switch flows. Not
  reproducible from pack bytes.
- **Process ruling: the original glossary carried an explicit anti-calque table.** Its
  individual entries are lost; only the three false-friend pairs recorded in the ledger
  (`livraria`/`biblioteca`, `atualmente`, `eventualmente`) survived, and those *are*
  verified in §1. Treat the anti-calque table as reconstructable only from future sweeps.
- **Repo process ruling: `[docs-i18n]` follow-ups are batched, not filed per PR.** A change
  to `docs/` that renames or deletes a file must still be mirrored here or the translation is
  silently orphaned (`CLAUDE.md`, `CONTRIBUTING.md § Translated documentation`).

---

## 8. Quick reference card

```
você + 3rd-person imperative      Clique · Abra · Veja · Use · Escolha · Defina
Brazilian only                    arquivo salvar tela usuário celular gerenciar
                                  NEVER ficheiro guardar(=save) ecrã utilizador gerir
product name                      do/no Marinara · bare Marinara as subject
                                  the only "de Marinara" is "chamado de Marinara"
app                               aplicativo (never "app" as a Portuguese noun;
                                  all 73 "app" hits are paths, UI labels, PWA, app shell)
modes                             Conversation Mode · Roleplay · Game Mode (English)
                                  but "Modo Conversation" where EN says "Conversation mode"
frozen names                      World Maps · Haptic Feedback · Professor Mari (f., 0 masc.)
                                  Noodle · Agent Suite · Danger Zone · Support Diagnostics
                                  BUT the common noun is "feedback tátil"
loan genders                      o prompt/token/preset/lorebook/chat/card/backup/
                                  cache/swipe/tracker/sprite/NPC/wake lock
                                  a persona · a API · a URL
NPC                               never PNJ; first-mention gloss
                                  "NPC (personagem não jogável)" IS used
sidebar vs panel                  barra lateral = the rail · painel lateral = the panel
                                  in it — both correct, different objects
embedding vs vetorização          o embedding = the object · a vetorização = the action
quotes                            "straight" only — no “ ” ‘ ’ « »
dashes                            – (en dash), spaced · never — (7 residuals)
menu paths                        **A → B → C** (gloss → em → português)
numbers                           5,4 GB · 16.384 · 75%
UI strings                        byte-exact English; ellipsis exactly as en.json has it
gloss                             **English Label** (gloss em minúsculas) — once per file
files                             LF · UTF-8 · no BOM · trailing newline · 125 .md + manifest
```

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**descrição de personagem**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **temperamento**; a ruleset uses **conjunto de regras**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **ações lendárias**; triggered reactions use **reações**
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

- Use **modelo de decisão** for the concept and preserve the UI label **Decision model** with that gloss on first use.
- Use **declaração de decisão** for a statement sent to the model. An agent activation question and a statement inside its prompt are distinct: the former gates execution, the latter selects prompt text.
- Use **trilha de ferimentos** for a ruleset wound track. Keep `levels`, `kinds`, damage kinds and ordinary numeric tracks distinct.
- Preserve the different no-answer fallbacks for agents, prompts, lorebooks and Smart response order. Preserve phase budgets, cache lifetimes, thresholds, request limits and hardware qualification without generalizing them.
- Preserve API identifiers, code examples, model names, URLs and English link fragments. Prompt examples and selectable example strings remain English, as in the source.
- API 1.16 state writes do not rewind; transient events can be lost. The translated contract retains these limitations and the historical combat proposal status; it does not claim a new validation run.

## Character Voice tab (2026-10-03)

- **Preview** on the Character Editor's **Voice** tab is glossed **(ouvir)**. That button renders `settings.notifications.customSound.actions.preview`, which `ui/pt-BR.json` translates as "Ouvir" (lowercased per §5.2), so the gloss matches what a reader with the Portuguese UI sees. The live color preview in `characters/colors-and-stats.md` stays **(pré-visualização)**. Both labels render that same UI string, so the Portuguese UI shows "Ouvir" on both; the guides gloss each by sense (a sound sample versus a visual preview), so do not harmonise the two glosses.
- The text-to-speech same-name fallback (a card that has no voice of its own uses the one set for a card with a matching name) is **um card com nome correspondente**, and "the original of an AU copy" is **o original de uma cópia AU**.
- The Connections panel's **Text to Speech** card stays **o card Text to Speech**, as in `media/tts-setup.md:7,15` and the other Connections cards (`connections/local-model.md`, `FAQ.md:193`). The §3 card (UI panel/tile) row records this as its one exception.

## Send without wrapper (2026-10-03)

- The **Prompt Block** toggle **Send without wrapper** in `prompts/presets.md` is glossed **(enviar sem envelopamento)**, lowercased per §5.2. Neither `ui/pt-BR.json` nor the app ships a Portuguese string for it, so the gloss follows the file's own wrap vocabulary: *wrap* is **envelopar**, a *wrapper* is **envelopamento** (as in `**NONE**: nenhum envelopamento é acrescentado`), a *tag* is **marcação** and a *heading* is **título**. Do not introduce `invólucro` or `envoltório` for the wrapper.
- The toggle is **o botão liga/desliga** (§3), and the lowercase generic "prompt blocks" is **blocos de prompt**; the bold label **Prompt Block** stays English, as elsewhere in the file.

## Noodle auto-translation (2026-10-03)

- In `noodle/settings.md`, the toggle **Translate posts automatically** is glossed **(traduzir posts automaticamente)**, using the file's own **post**; the per-post button **Translate** is glossed **(traduzir)**, as in `chats/messages.md`. The section heading `## Translation` and the **Translation** section label stay English and unglossed, like the file's other section names and `integrations/message-translation.md`.
- The chat-translation button **Save translator defaults** is glossed **(salvar padrões do tradutor)**, lowercased per §5.2, and the saved settings are **os padrões do tradutor**. Neither `ui/pt-BR.json` nor the app ships a Portuguese string for it.

## Professor Mari and Search, Re-scan scenes, interactive onboarding (2026-10-11)

Sync of #7382, #7396, #7372 and #7309 against `staging` `10b82e5bd47e`.

- **Professor Mari naming.** Prose that English renamed from "Mari" to "Professor Mari" follows it (`a Professor Mari`, `da Professor Mari`, still feminine, §2.3). Bold UI labels stay byte-exact: **Ask Prof. Mari** keeps the gloss **(falar com a Professor Mari)**, and **Prof. Mari**, **Continue with Prof. Mari**, **Same as Prof. Mari** and **Ask Prof. Mari more…** (U+2026) are never expanded. Developer text that English leaves as "Mari" (the `Mari_point_down_left.png` sprite, `sprite da Mari`) stays as it is.
- **Search** (the `Cmd/Ctrl+K` search) is glossed **(busca)** once per file, and prose uses **a busca** (lowercase, feminine). Labels that contain the word keep it English: the heading and toggle **Quick answers in Search** (respostas rápidas na busca), **Ask Professor Mari from Search** (falar com a Professor Mari pela busca, carrier `a opção`), **Search and Professor Mari settings**, rendered in prose as **as configurações da busca e da Professor Mari**. In the settings-overview group list, unbolded setting names that English leaves in English (Ask Professor Mari from Search, Enter sends to Professor Mari, Mini Professor Mari visits) stay English so a literal search for them still matches.
- **The change card** under her answer is **o card de mudança** (this file already says `card de revisão` and `card de aprovação`, so `home/professor-mari.md` keeps the loan `card` rather than §3's `cartão`). Its labels are glossed **Undo** (desfazer), **Not saved** (não salva), **Undo until** (desfazer até), **Undo closed** (não dá mais para desfazer), **Apply** (aplicar), **Don't apply** (não aplicar), **Put back** (pôr de volta), **Show all** (mostrar tudo), **Technical details** (detalhes técnicos), **Open** (abrir), **Review** (revisar) and **Turn on** (ativar). **Retry** is **(tentar novamente)** and **Try again** is **(tentar de novo)**: they are different labels, so keep their glosses apart.
- **Terms:** lowercase "permissions mode" is **o modo de permissões** (the old frozen `Permissions Mode` survives only in `development/optional-agent-packages.md`). A handoff is **o encaminhamento**, the context budget is **o orçamento de contexto**, reply chips are **sugestões de resposta** (as in "## Sugestões guiadas"), and the **Aware of** chips are glossed **(ciente de)**.
- **Command Center** (Personal Extensions `kind: "command"`) stays English and unbolded, as in English, glossed **(central de comandos)** once per file. "Fail closed" reuses the existing **falhar de forma fechada**.
- **Message Tools:** **Show "older messages not sent" note** keeps straight ASCII quotes inside the bold and is glossed **(mostrar o aviso de mensagens antigas não enviadas)** in the section intro, not in the table row.
- **Advanced Memory:** **Re-scan scenes** (reanalisar as cenas) and **Re-scan** (reanalisar), heading `### Reanalisar as cenas`, with the re-scan itself as **a reanálise**. "Scene check" is **a verificação de cena**; the old `verificação de fim de cena` form is gone from `agents/memory.md`. "Scene starts" in the diagnostics list is **inícios de cena**. An out-of-character POV note is **uma nota de POV fora do personagem**.
- **Interactive onboarding** (`characters/interactive-onboarding.md`, H1 `# Onboarding interativo`): the feature is **o onboarding interativo** (a masculine loan, like `o preset`), and the tab **Onboarding** takes no gloss because the Portuguese term is the same word. Glosses: **Interactive onboarding** (onboarding interativo), **How onboarding works** (como o onboarding funciona), **Onboarding Questions** (perguntas de onboarding), **Add Question** (adicionar pergunta), **Help text for players** (texto de ajuda para os jogadores), **Allow own answer** (permitir resposta própria), **Write your own** (escrever a sua), **Available variables** (variáveis disponíveis), **Rendered preview** (prévia renderizada), **Create your persona** (criar a sua persona), **Create persona** (criar persona) and **Your Persona** (a sua persona). Gloss reused from `prompts/preset-variables.md`: **Variable Name** (nome da variável), **Question (shown to user)** (a pergunta mostrada ao usuário) and **Multi-Select** (seleção múltipla). Reused from other files: **Persona & Characters** (persona e personagens), **Next** (avançar), **Back** (voltar) and **None** (nenhuma). The player is **o jogador** (generic masculine, §1). The new chat wizard is **o assistente de configuração de novo chat**.

## Game HUD sections and Advanced Memory setup (2026-10-14)

Sync of #7604 and #7595 against `staging` `a8481ca6de96`.

- **Game sections** in `appearance/appearance-settings.md` and `appearance/custom-css-themes.md`: Game logs (Session Logs, Combat Logs) are **os registros**, as in the **Logs** (registros) gloss of `game/dice-and-skill-checks.md:45`. The Inventory is **o inventário**, combat panels are **os painéis de combate**, and Game choices are **as escolhas**, as in `game/sessions-and-saves.md:86`. The Journal in unbolded prose stays **o Journal**, as in `game/party-and-npcs.md`.
- **Game dialogs** (the interrupt, end-session, JSON-repair and widget-editor windows) are **as janelas de diálogo**. These guides already use **a caixa de diálogo de Game** for the dialogue box where the narration shows, so do not render the dialogs as `caixas de diálogo` there.
- **Advanced Memory setup** (`agents/memory.md`): older context that is "cut off" is **cortado**, matching **o corte** at `agents/memory.md:170`. An excerpt stays **o trecho**. The constants sentence now reads `no máximo **70%** desse valor como meta`, because the inserted budget sentence would otherwise make the bare `**70%**` read as a share of the maximum context.

## Character recollections (2026-10-14)

Sync of #7605 (`agents/memory.md`) against `staging` `a8481ca6de96`.

- **Character recollections** (the Advanced Memory setting, and the area of the same name in **Access memories for this chat**) is glossed **(recordações dos personagens)**. One recollection is **a recordação** (f.). The heading `### Recordações dos personagens` sits under `<a id="character-recollections"></a>`, so the English `#character-recollections` link in the Setup priority sentence keeps working. `recordação` keeps the feature apart from **a lembrança** (Memory Recall's recalled items, same file) and **a memória** (Advanced Memory in general). Unrelated senses: `agents/built-in-agents.md:226` "durante a recordação" is the act of recalling, and `roleplay/scenes.md:75` "lembrança do personagem" is a Conversation scene's character memory.
- "Personal recollections" appears only in the prompt-line example `Kaito's personal recollections from this scene: *…*`, which is code and stays English.
- The four-word copy check (English describes it but never names it) reads "copia quatro palavras seguidas de algo que o personagem dela não poderia saber"; the copied run is **a sequência de palavras**, not `frase` (a sentence) or `trecho` (the excerpt). If a later text names the check, use **a verificação de cópia**.
- A character's knowledge start is **o início do intervalo de conhecimento dele**, built on the file's **intervalo de conhecimento**. "In their own voice" is **com a voz dele**, "in the first person" **em primeira pessoa**, "what stayed with them most" **o que mais o marcou**. Leaving a recollection out of prompts is **ficar fora dos prompts** / **sair dos prompts**.
- Labels: **Writing character recollections** (escrevendo as recordações dos personagens), **Manually edited** (editada manualmente, agreeing with `recordação`), **Prepare** (preparar), a different label from **Prepare existing history**. **Resume** and **Re-scan scenes** already appear earlier in the file and stay bare.
- "Export, import and branches include them": branches are **ramificações**, as in `chats/branches.md`.

## TTS emotion indicators (2026-10-17)

Precedent from the #7763 sync (`media/tts-setup.md`):

- **Roleplay speaker extractor** is glossed **(identificação de falantes em Roleplay)**.
- **Enable emotion indicators** is glossed **(ativar indicadores de emoção)**.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Connections redesign and HTML artifacts (2026-11-01)

Sync of #8464 and #8603 against `staging` `6d96cf919532`.

- **Account** is **a conta** (f.): a key, login or address of an AI provider that groups the saved models (`connections/connecting-to-a-provider.md:7`, heading `## Contas e modelos`). The §3 *connection* row still holds: a connection stays **a conexão**, and `conta` remains banned as a rendering of *connection*. The reader's own account at a service (`a sua conta naquele serviço`, `chats/chat-settings.md:133`) is the same word in its ordinary sense.
- **Jobs** is glossed **(tarefas)**: the box is `a caixa **Jobs**` and one job is **a tarefa** (f.), as in **Max Parallel Agent Jobs** (máximo de tarefas de agente em paralelo). **Main** is glossed **(principal)** and stays English in prose as a masculine (`o Main`, `o seu modelo **Main**`). **Shuffle** is glossed **(sortear)** and the feature is `o Shuffle` in prose: **Add to Shuffle** (adicionar ao Shuffle), **Remove from Shuffle** (remover do Shuffle).
- **Retired with the old Connections panel:** the random pool (`o conjunto aleatório`, option **Random**) is now **Shuffle**. The **Quick Connection Switcher** and the anchor `#the-random-pool-and-quick-connection-switcher` are gone, and inbound links follow English to `connecting-to-a-provider.md#choosing-a-model-for-one-chat` (`settings/settings-overview.md:133`). The `conjunto aleatório` left at `conversation/emoji-stickers-gifs.md:126` is the emoji/sticker **Random** option, an unrelated sense. The field English renamed from **Base URL** is **Address** (endereço); where English still says Base URL, the file keeps its form (`**Base URL** (endereço base)` in `media/image-providers.md`, `## Base URLs dos servidores locais mais comuns`). **Endpoint** stays English and unglossed, as a label ("aparece como **Endpoint**") and as the `connections/local-self-hosted.md:37` table header.
- **Artifact** (#8603) is **o artefato** (m.), heading `## Artefatos sob demanda`. **HTML Artifacts** is glossed **(artefatos HTML)** and **Documents** **(documentos)**, matching `roleplay.commands.html.label` and `roleplay.commands.document.label` in `ui/pt-BR.json`. The `/html` placeholders, `[html: prompt="..."]` and the quoted marker "used html command" stay English. Older `artefato` hits (package, release and catalog artifacts in `development/`, `extending/` and `agents/built-in-agents.md:3`; the model-repository artifact at `connections/decision-models.md:164`) are a different sense.
- **Other terms:** **Starred** is glossed **(com estrela)**, built on the pack's `marcado com estrela`; starred models are **os modelos com estrela** (`## Modelos com estrela`), **Star** is **(dar estrela)** and unstarring is **tirar a estrela**. A picker is **o seletor** (`o seletor **Model for**`); **Shared connection picker** is `### Seletor de conexão compartilhado` in `development/optional-agent-packages.md`. The Decision row's gear is **a engrenagem**. The §3 Connections-panel card exception covers the new **Built-in model** card (`O card **Built-in model**`, `connections/organizing-connections.md:13`) and the account card in the usage-meter gloss. The **Images** tile under **Defaults** is `o bloco **Images**` (`media/image-providers.md:22`). This one-off departs from §3's `o cartão` for UI tiles; §3 still applies elsewhere.
- **Label glosses:** **Add** (adicionar), **Add account** (adicionar conta), **Connect** (conectar), **Done** (concluir), **Start chatting** (começar a conversar), **Follow Main** (seguir o principal), **Model for** (modelo para), **Model for this chat** (modelo para este chat), **Behind the scenes** (nos bastidores), **Pictures & sound** (imagens e som), **Built-in model** (modelo embutido), **On your computer** (no seu computador), **More actions** (mais ações), **If it fails** (se falhar), **Replace key** (substituir a chave), **Edit account** (editar conta), **Import account** (importar conta), **Export all accounts** (exportar todas as contas), **Usage and balance** (uso e saldo) and **Show the usage meter on the card** (mostrar o medidor de uso no card). Other one-off panel labels (**Browse** (navegar), **Turn off** (desligar), **Test account** (testar conta) and similar) are glossed in place; reuse those glosses.
- **Ellipsis per file:** **Make ... my Main** keeps the bytes English uses in each file: ASCII `...` in `FAQ.md` and `chats/managing-chats.md`, U+2026 in `connections/connecting-to-a-provider.md`; **Make default for…** and **Move to account…** keep U+2026. Their glosses spell the label out without an ellipsis (§4): **(definir como o meu modelo principal)**, **(tornar padrão para)**, **(mover para a conta)**. **Make it my Main model** is **(tornar este o meu modelo principal)**.
- **Status strings stay bold English, unglossed:** **Follows Main**, **Off**, **Choose a model**, **Needs key**, **Needs an image model**, **Connected**, **This chat only**, **follows Main** and **No key needed. Marinara uses the login on this computer.** `**Off** (desativado)` stays where Off is a setting value (`connections/decision-models.md:86`).
- **Anchors:** `## Shuffle` keeps the English name, so `#shuffle` (from `chats/chat-settings.md:137`) resolves without an `<a id>`. Translated link-target headings carry the English anchor: `choosing-the-model-for-each-job` (`## Como escolher o modelo de cada tarefa`), `choosing-a-model-for-one-chat` (`## Como escolher um modelo para um chat`) and `artifacts-on-demand` (`## Artefatos sob demanda`, `roleplay/getting-started.md`).
- **Gloss placement:** in `connections/organizing-connections.md`, the first **Main** sits in the parenthetical badge list `(**Main**, **Agents**, **Images**)`, so **(principal)** goes on the next mention (line 65) rather than nesting parentheses; this is an accepted exception to §5.2's first-mention rule. When English deletes the sentence that carried a file's gloss, the gloss moves to the surviving first mention: **Connections** (Conexões) at `connections/providers-reference.md:238`, **Save** (salvar) and **Send Test Message** (enviar mensagem de teste) at `connections/subscription-clis.md:130,142`.
- **Coined glosses, recheck when the UI pack ships them:** `ui/pt-BR.json` has no Portuguese value yet for the redesign's keys (`connections.add.*`, `connections.accounts.*`, `connections.defaults.*`, `connections.switcher.*`, `connections.usage.*` and the rest), so the glosses above were coined. Where the UI pack already translates the same English string under another key, they follow it (`Nos bastidores`, `Imagens e som`, `Mais ações`, `Concluir`, `Conectar`, `Principal`). Two already diverge: **Model for this chat** (`commandCenter.controls.chatModel` ships `Modelo deste chat`) and **Import account** (`ui.panels.connectionspanel.importConnection` still ships the pre-rename `Importar conexão`). When the `connections.*` values ship, align the glosses to them, lowercased per §5.2.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Sync of #8654 (`characters/sprites.md`), #8657 (`agents/avatars.md`, `agents/built-in-agents.md`) and the profile-builder rewrite `10d6d34e08` (#8646, `chats/settings-profiles.md`) against `staging` `7450d4e709ea`.

- **Faceted sprite names:** English never says "facet", so neither does the pack (no `faceta`). The extra words are **mais palavras depois da expressão**, **da mais importante para a menos importante**; outfit or condition is **a roupa ou a condição**; a sprite's full name is **o nome completo**; the dropped last word **é descartada** (§3 `descartar`). File-name examples stay code.
- **Rigged models:** a rigged model is **um modelo com esqueleto**, glossed once as `com esqueleto (rig)`; a rig is **o esqueleto** and "rig the model with Mixamo" is **crie o esqueleto do modelo no Mixamo**, built on the file's `esqueleto humanoide (armature)`. A bone is **o osso**, matched **pelo nome**. Heading `## Avatares GLB e FBX: modelos com esqueleto` sits under `<a id="glb-and-fbx-avatars-rigged-models"></a>`; link text **Avatares GLB e FBX**.
- **Blend shapes** are **as blend shapes** (f., like the file's `uma shape key`), with `shape keys` and `morph targets` left English. A-pose is **a pose em A**, like `pose em T`; hips are **os quadris**, upper and lower arms **braços e antebraços**, facing away **virados de costas**.
- **Labels:** **GLB or FBX model** (modelo GLB ou FBX) and **Import GLB or FBX** (importar GLB ou FBX), patterned on **Import PMX or ZIP** (importar PMX ou ZIP). Coined: `avatars.setup.kind.glbFbx`, `avatars.glbFbx.title` and `avatars.glbFbx.import` have no `ui/pt-BR.json` value yet; recheck. The FBX exporter options **Embed Media** and **Embed Textures** stay bare, like the same file's Blender labels (**Get Extensions**, **File → Export → VRM (.vrm)**).
- **Profile builder:** **Tools** (ferramentas) is `chat.settingsProfile.builder.slot.tool`. **Clear selection** (limpar a seleção) and **None** (nenhum) take the wording of the sibling `clearSelection` and `none` keys, because `chat.settingsProfile.builder.clear` and `.none` have no value yet; recheck. **None** is masculine here (it clears `o campo`); the avatars **None** (nenhuma) stays feminine, agreeing with `expressão`.
- **Builder terms:** the slot stays **o espaço**; where English calls the same slot a field, write **o campo** (`o campo correspondente`, `um campo de item único`). A library sidebar is **uma barra lateral de biblioteca** (§3, as `chats/chat-settings.md:45`). Multi-select is **escolher vários itens** while holding Ctrl (Command no macOS) **no computador**; the phone's selection controls are **os controles de seleção**; checkboxes stay **as caixas de seleção** (§3).

## Scoped regex in favorite layouts, embedding test and Termux upgrade (2026-11-02, #8681)

Sync of #8681 against `staging` `db2d6ead716d`.

- **Renamed connection-editor labels** follow English byte-exactly. **Embedding provider** (provedor de embeddings) replaces **Embedding Connection** (conexão de embeddings) and is masculine (`um **Embedding provider** próprio`, `o do seu **Embedding provider**`). **Same as this provider** is (o mesmo deste provedor). **Semantic search (embeddings)** keeps the gloss (busca semântica por embeddings), with the heading `## O painel Semantic search (embeddings)`. **Built-in model** (modelo embutido), the 2026-11-01 gloss, replaces **Local Model (sidecar)** (modelo local).
- **Advanced** (avançado) and **More** (mais) reuse the pack's glosses. Step 3 of `lorebooks/semantic-search.md` is split into two sentences, so no sentence carries three glosses (§5.2). **Test embedding** is (testar embedding), after **Test account** (testar conta); its result "1536 dimensions" stays English in straight quotes (Pattern B).
- **Scoped Regex Scripts mode** in prose is **o modo de Scoped Regex Scripts**, unbolded as in English. **Use preset default** (usar o padrão do preset) is `ui/pt-BR.json` `chat.settings.regex.usePreset`, lowercased, with the carrier `a opção`. **Scoped regex default** reuses (padrão de regex com escopo) from `prompts/presets.md:53`, which matches `presets.regex.defaultMode`. The preset's default is **o padrão do preset de prompt**. The per-script switch is **o botão liga/desliga** (§3) "do próprio script".
- **Anchors:** English now links two translated headings by fragment, so `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` sits above `### A configuração Scoped Regex Scripts, por chat` and `<a id="choosing-the-default-profile"></a>` above `## Como escolher o perfil padrão`. The link texts are "perfil de configurações padrão" and "Escolher um layout para novos chats", the target heading.
- **Termux:** `pkg upgrade` is **atualizar todos os pacotes do Termux**. "Does not support upgrading only some packages" is **não tem suporte à atualização de apenas alguns pacotes** (§6, not `suportar`). A configuration file is **um arquivo de configuração**; the key press is **pressione Enter**, as elsewhere in the pack. The new heading `### Termux: CANNOT LINK EXECUTABLE "node"` has no prose to translate and stays byte-identical to English. The Android message **Could not verify that this Marinara Android build can safely read your stored data** stays bold and unglossed, like the file's other full-sentence bold messages (**The file is not a readable ZIP archive**, `TROUBLESHOOTING.md:396`). "By themselves" is **por conta própria**, which avoids a gendered `sozinhos`.
- **Coined glosses, recheck:** `connections.embeddingTest.button`, `connections.editor.more` and `connections.editor.section.advanced` have no `ui/pt-BR.json` value yet. `ui.connections.connectioneditor.embeddingConnection` ("Conexão de embedding") and `.sameAsThisConnection` ("A mesma desta conexão") still translate the pre-rename English, so (provedor de embeddings) and (o mesmo deste provedor) were coined. When those values are retranslated, align the glosses to them, lowercased per §5.2.

## GPT Image 2.6 and animated GIFs (2026-11-05, #8872)

Sync of #8872 (`media/image-providers.md`, `development/optional-agent-packages.md`) against `staging` `21da93b590`.

- **Image quality** is glossed **(qualidade da imagem)**, which is `ui.connections.connectioneditor.gptImageQuality` in `ui/pt-BR.json`, lowercased per §5.2. Its option **Max** stays bare, like the **Reasoning Effort** levels in `prompts/generation-parameters.md:40`.
- A still (picture) is **a imagem estática**, the pack's dominant form (`game/storyboard.md`, `development/ltx-director-storyboard.md:80`). The single `imagem parada` at `media/animated-expressions.md:3` is not the model. A GIF frame is **o quadro**, and a looping GIF is **um GIF em loop**, as in `media/animated-expressions.md`. A soft seam stays **uma integração opcional** (`development/optional-agent-packages.md:992,1004`).

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed **(cabeçalhos de requisição personalizados)**, built from pack vocabulary: **cabeçalhos** (`REMOTE_ACCESS.md:175`), **requisição** for an HTTP request and **personalizado** (`media/comfyui.md:19`). It matches `settings.connection.customHeaders.label` in `ui/pt-BR.json` ("Cabeçalhos de requisição personalizados"), lowercased per §5.2. **API key** takes **(chave de API)** at its first bold use, in the new section's step 1; **Video defaults** (padrões de vídeo) and **Test video** (testar vídeo) reuse `media/scene-video.md`.
- The heading is `## Use um proxy com autenticação`, an imperative like `## Use imagens de referência`, echoing the Troubleshooting row's `sem autenticação`. `<a id="use-an-authenticated-proxy"></a>` and a blank line sit above it; the step-2 link and the new Troubleshooting row use the heading as link text.
- A network proxy stays **o proxy** (m.), as in `REMOTE_ACCESS.md`; "in front of ComfyUI" is **na frente do ComfyUI**. The proxy's token is **o token**, like `tokens de acesso` in `TROUBLESHOOTING.md`. Credentials are **as credenciais**, secrets **os segredos**, an auth scheme (`Basic ...`) **um esquema**, and "sent as-is" **enviado como está**. "Account exports leave the key out" is "A exportação das contas não inclui a chave", after `connections/organizing-connections.md:103`. "ComfyUI answers 401 or 403" is "O ComfyUI retorna 401 ou 403", after the `TROUBLESHOOTING.md` headings that say `retorna 403`.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- **Apply to** is glossed **(aplicar a)**, the `ui/pt-BR.json` value of `spriteLayoutApplyTo`, lowercased per §5.2. Coined, because `ui/pt-BR.json` has no values for the new keys yet (recheck when they ship): **This chat** (este chat); **All chats (default)** (todos os chats, padrão), with a comma inside the gloss as in `(instruções de imagem, enviadas ao seu LLM)`; **In use:** (em uso), after **Map position:** (posição no mapa); **Default** (padrão); **Use default** (usar padrão); **Unlink from** (desvincular de); **Default music folder on this device** (pasta de música padrão neste dispositivo); **Reinstall** (reinstalar).
- **Choose Folder** (escolher pasta) and **Music folder on this device** (pasta de música neste dispositivo) reuse `game/game-assets.md`, not the locale's "Pasta de músicas neste dispositivo". **From** stays bare so no sentence carries three parentheticals; **Needs reinstall** and **Not set up** stay bare like **Needs key** and **Off** in `connections/connecting-to-a-provider.md:110-111`.
- The heading is `### Use uma pasta diferente para um chat ou personagem`, an imperative like `## Use os seus próprios arquivos de música`, with `<a id="use-a-different-folder-for-a-chat-or-character"></a>` and a blank line above it; the `game/game-assets.md` link uses it as link text. The new table uses the pack's majority `| --- | --- |`, although the file's older table has `|---|`.
- Terms: **ramificação**, **chat em grupo**, **trilha sonora**, **perfis de configurações**, **ambiente de execução** for the runtime. A chat **toca a pasta** (`Um chat toca a pasta errada`), and playing from one is **tocar a partir de uma pasta**. The bare "admin secret" in the remote-access paragraph became **segredo de administrador**, the pack's term, and the Troubleshooting lead-in opens **Com acesso remoto,** so it covers both failures.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- **Add Character** keeps its first-row gloss (adicionar personagem) in `chats/group-chats.md` and runs bare in the reworked **Mudar vários de uma vez** row. **Open character card** runs bare inside the locator parenthetical, like **Remove from chat** and **Drag to reorder** in the same table, although `ui/pt-BR.json` has `ui.chat.chatsettingsdrawer.openCharacterCard` ("Abrir o card de personagem"). The new row is **Abrir o card completo de um membro**; "already in the chat are checked" is **aparecem marcados** (`game/rulesets.md:11`); "**Chat Settings** closes" is **Chat Settings fecha**, article-less like `Chat Settings abre automaticamente` (`chats/chat-settings.md:11`), and the card **se abre**, like the old row's `O mesmo seletor se abre`.
- **Game Assets Music Folder** is glossed **(pasta de música do Game Assets)**. Coined: `ui/pt-BR.json` has `ui.chat.musicdjsetupfields.gameAssetsMusicFolder` ("Pasta de músicas de Recursos do jogo"), but `media/music.md` writes **Game Assets** in English throughout and the pack writes **pasta de música** (see the #8913/#8931 section). `game/game-assets.md:184` glosses **Use Game Assets music folder** as (usar a pasta de música dos recursos do jogo), because that file glosses **Game Assets** itself as (recursos do jogo); `media/music.md` never uses that term, so the new gloss keeps the English name. The sibling **Game Assets music folder** in `## Use os seus próprios arquivos de música` stays bare. "While a chat plays from Game Assets" is **Enquanto um chat toca a partir do Game Assets**; "**This chat** also shows" is **a opção This chat também mostra o campo**, with **opção** as in `game/game-assets.md:182`; "Leave it empty to use the default" is **Deixe o campo vazio para usar a pasta padrão**.
- **On this device** keeps its existing gloss (neste dispositivo) in `media/tts-setup.md`. "Another voice server on your computer or private network" is **outro servidor de voz no seu computador ou na sua rede privada**, after **servidor de voz** (`TROUBLESHOOTING.md:324`) and **rede privada** (`REMOTE_ACCESS.md:161`). The step's subject is **o Text to Speech**, as in the guide's first line.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`) and the #8951 section of `development/optional-agent-packages.md`, against Engine `dd85f7b40d`:

- **Hosts file** is **o arquivo hosts**, with `hosts` as plain text because English writes "the hosts file" without a code span; `TROUBLESHOOTING.md:38` keeps `/etc/hosts` as code where English does. A DNS server is **o servidor DNS** (plural **os servidores DNS**), and "asks the DNS servers directly" is **consulta diretamente os servidores DNS**. "Its host must be in the hosts file or DNS" is **O host dessa URL precisa estar no arquivo hosts ou no DNS** (`CONFIGURATION.md:324`). Coined: the pack had no hosts-file or DNS prose before.
- "Short names without a domain other than `localhost`" is **os nomes curtos sem domínio que não sejam `localhost`**, so the exception cannot be read as a second kind of domain; the sentence opens **Não funcionam nomes que só a sua rede local conhece** to keep subject and verb together. `CONFIGURATION.md:85` and `REMOTE_ACCESS.md:332` say **rótulo único** for single-label names in the `TRUSTED_HOSTS` context; this paragraph follows English's plainer "short names". "The DNS servers are the ones in `$PREFIX/etc/resolv.conf`" is **os servidores DNS são os que estão em `$PREFIX/etc/resolv.conf`**, and "Google's `8.8.8.8` and `8.8.4.4`" is **os do Google, `8.8.8.8` e `8.8.4.4`**. An outbound proxy that is on **está ativo**, after the proxy table's `1` **ativa o proxy**.
- The heading is `### Capability API 1.817: avisar um pacote de que um chat foi ramificado`, an infinitive like its 1.814–1.816 siblings, with `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>` and a blank line above it, as the neighbouring 1.814, 1.815, 1.816 and 1.391 headings have. No guide links to it yet. Like the rest of the file, the section unwraps English's hard-wrapped lines into one line per paragraph.
- A chat that was branched is **um chat ramificado** / **um chat é ramificado** (`chats/messages.md:36`), the branch **a ramificação** and the branch route **a rota de ramificação**. "Awaits it" is **aguarda esse método**, like `aguarda ensureMarinaraHost()` (`development/optional-agent-packages.md:83`); "logged and ignored" is **registrados e ignorados**, after line 216. Snapshots stay **snapshots** in this developer file (the §3 `snapshot (English, byte-exact)` row; `snapshots espaciais` at lines 54 and 296). A soft seam stays **uma integração opcional**, and "must still cope when it is missing" is **ainda precisa lidar com a ausência dessa chamada**.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (editor de interface), **Whole app** as (aplicativo inteiro) and **Choose what to change…** as (escolher o que mudar); the heading is "Plano de fundo do aplicativo e Accent Color". The steps use "Clique em" and "menu suspenso".

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (alternativas dos campos do card) at its first bold use in `creating-and-editing-characters.md` and again in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives** (configurações do chat → alternativas dos campos do card) pair. The first rule never names the label; it writes **Chat Settings** bare. **Card** stays the pack's English loanword (§3) and does not become *cartão*, which the pack reserves for other things.
- **Original** runs unglossed in the paragraph: the same file already writes **o original** and **o campo original** (`characters/creating-and-editing-characters.md:147`, `:187`), so a parenthetical would only repeat the surrounding Portuguese.
- Step 2's example title, **Backstory alternative 1**, expands the app's string: `ui/pt-BR.json` `ui.cardFields.alternativeTitle` is **Alternativa {{index}} de {{field}}** with `chat.settings.inlineEditor.fields.backstory` = História do personagem, hence (Alternativa 1 de História do personagem). *Optional* opens the step as **Opcional:** (`agents/custom-agents.md:184`). *Up to 60 characters* is **até 60 caracteres**; *leave the name empty to keep the numbered title* is **Deixe o nome vazio para manter o título numerado**, with **manter** for a value that is kept.
- *Its title* is **o título dela**, feminine for **a alternativa**. *Pick* in the new paragraph is **Escolha**, as in the section's steps. *Applies from the next reply* is **vale a partir da próxima resposta**, after `home/professor-mari.md:262` **A mudança vale a partir da próxima resposta dela**. *The section is hidden* is **A seção fica escondida**, after `TROUBLESHOOTING.md:493` **A seção fica escondida até que…**.
- The first rule keeps **Um chat só pode usar uma alternativa por campo** and adds **ou escolher outra em Chat Settings**; **Chat Settings** runs bare after its gloss, as elsewhere in the file.
- In the personas bullet, *name each alternative* is **dar um nome a cada alternativa** and *switch between them* is **trocar entre elas**; the path is **Chat Settings → Card Field Alternatives** (configurações do chat → alternativas dos campos do card), one gloss pair for the bold span.

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page keeps the Game Mode vocabulary instead of coining: *ruleset* **o conjunto de regras**, *sheet* **a ficha**, *check* **o teste**, *skill* **a perícia** (never *habilidade*, which this pack keeps for a class feature), *difficulty* **a dificuldade**, *turn* **o turno**, *swipe* **o swipe** (with *(resposta alternativa)*), *branch* **a ramificação**. *Dice card* is **o cartão de dados** (`game/dice-and-skill-checks.md`); *tracker panel* stays **Tracker Panel**, the label in `roleplay/hud-and-trackers.md`; *pool* is **a reserva** for a sheet resource, as `game/rulesets.md` has it.
- Its labels take the pack's gloss form (English bold, Portuguese in parentheses): **Ruleset** *(Conjunto de regras)*, **blank sheet** *(ficha em branco)*, **Build sheet** *(Montar ficha)*, **Open sheet** *(Abrir ficha)*, **Remove sheet** *(Remover ficha)*, **Add missing sheets** *(Adicionar as fichas que faltam)*, **No sheet:** *(Sem ficha)*, **Give Mira a sheet** *(Dar uma ficha a Mira)*, **Edit ruleset sheet** *(editar a ficha do conjunto)*, **Save sheet** *(salvar ficha)*, **Rest** *(Descanso)*. **Add missing sheets** runs bare after the first gloss.
- **None** in the picker is *(Nenhum)*, matching `roleplay/scenes.md`'s **None** (nenhum); the UI string `chat.settings.ruleset.none` also says **Nenhum**. **Success** and **Failure** are glossed *(Sucesso)* and *(Falha)*.
- *Impersonate* stays English, glossed *(Personificar)* here, after the UI string `settings.quickReplies.impersonate.label`; *Connection* keeps **Connection** *(Conexão)* as in `chats/chat-settings.md`. A *multiplayer room* is **uma sala multijogador**, the pack's form.
- UI cross-references quote the pack's own translated label in straight double quotes and point with **→**: `chat.settings.ruleset.removeMessage` says "Adicionar as fichas que faltam" and `Configurações do chat → Conjunto de regras`. Key names stay English.
- `game/rulesets.md` gains the Roleplay link after the two source bullets and, with it, `<a id="get-a-ruleset"></a>` above **Obter um conjunto de regras**, because the new page links `#get-a-ruleset` and translated headings produce no English slug.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, "As três cores", against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The verb is **multiplicar** ("O controle deslizante multiplica a transparência salva na cor da caixa de mensagem"). *Alpha* is **alfa**, as in the rest of the pack's color prose. *Fill* is **preenchimento**, after **Background Color** preenche… in `appearance/custom-css-themes.md`; *chat widget* is **widget do chat**. The new paragraph reuses **Apply preset colors** (aplicar cores do preset) with the pack's space-before-parenthesis gloss form and runs the label bare afterwards.

- 2026-11-24, Connections quick wins (#9760): the **Jobs** box (`a caixa`/`o quadro **Jobs**`) is gone; write `o resumo **Jobs**` (top of the panel) or `a página **Jobs**` (the full list), keeping (tarefas), and a job's gear is `a engrenagem ao lado de **Voice**`. Coined glosses (no `ui/pt-BR.json` value yet, recheck): **All jobs** (todas as tarefas), **Own model** (modelo próprio), **Follow Agents** (seguir os agentes), **Saved** (salvos), **Browse all N models** (ver todos os N modelos, after `connections.switcher.browseAll`), **Low balance** (saldo baixo), **No credit left** (sem crédito); the drifted sections of `connections/local-self-hosted.md` and `prompts/generation-parameters.md`, which still bold Portuguese labels, take `a página **Jobs** (tarefas)` on the changed span too.

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** the empty **Steps** and **Prompt guidance** fields show the placeholder *Automatic (23)*, which `ui/pt-BR.json` renders *Automático (23)*; the new paragraph keeps the English label (§5) and writes **Automatic** (automático), although the transparent-background options in the same file render **Automático**; the defaults-table cell is plain **Automático**. *Prompt guidance* in prose is **orientação do prompt** (`ui/pt-BR.json`); decimals take a comma (**5,5**) while model names keep **V4.5**; *before this setting existed* is **antes de essa configuração existir**, with no contraction before the infinitive's subject. **Style fidelity (V4.5 only)** runs bare because the sentence names **fidelidade ao estilo**. NovelAI's currency **Anlas** stays Latin (5 Anlas por imagem).

## v2.5.3 catch-up to staging `f9fdcdb48d` (2026-11-28)

- **Network folders:** a network share is **o compartilhamento de rede** and another drive is **outra unidade**; the home folder stays **a pasta pessoal** (`data/importing-from-sillytavern.md`). The new heading `### Não é possível acessar uma pasta de rede ou externa` in `TROUBLESHOOTING.md` sits under `<a id="cannot-access-a-network-or-external-folder"></a>`, and `## Armazenamento` in `CONFIGURATION.md` gained `<a id="storage"></a>`, because English now links both by fragment. **Not found** and **Marinara can only read folders inside your home folder** stay bold English and unglossed, like the other status and full-sentence messages.
- **Agent guides** (`agents/agents-overview.md`): **Read how this agent works** (ler como este agente funciona) is `ui.agents.agentcatalogview.readHowThisAgentWorks`. Coined, no `ui/pt-BR.json` value yet: **View source** (ver a fonte), **Show older versions** (mostrar versões mais antigas), **Show fewer versions** (mostrar menos versões). The **What's new** (novidades) gloss moved to the new first mention.
- **Floating Professor Mari** (`home/professor-mari.md`): **Float Prof. Mari** (abrir Prof. Mari em uma janela flutuante) and **Dock Prof. Mari back** (acoplar Prof. Mari de volta) reuse the `omnibar.float.*` values (2026-12-01; were coined as "deixar a Professor Mari flutuando" / "encaixar a Professor Mari de volta"). In prose *dock* stays **encaixar**; only the quoted label gloss says *acoplar*. *Tear off* is **destacar** ("Destacou sem querer?"), never *soltar*, which means *let go* here. A phone layout is **o layout de celular**, as in `agents/noodle.md`. **Back to Search** (voltar para a busca) is `commandCenter.backToFind`. "Workspace mode" is **o modo Workspace**, unbolded as in English.
- **Rank display:** coined: **Show ranks on the sheet as** (mostrar as graduações na ficha como), **Check value (+2)** (valor de teste), **Rank name** (nome da graduação). A check value is **o valor de teste** and a proficiency tier **o nível**. Dots are **bolinhas** in the user guides (`roleplay/rulesets.md`, `appearance/custom-css-themes.md`) and **pontos** in `extending/ruleset-sheets.md`, following each file.
- **Image edits** (`media/image-providers.md`) follow `ui/pt-BR.json`: **Edit avatar** (editar avatar), **Edit image** (editar imagem), **Strength** (intensidade), **Apply edit** (aplicar edição), **Inpaint image** (aplicar inpainting à imagem), **Noise** (ruído), **Reuse original seed** (reutilizar seed original), **Use as avatar** (usar como avatar). Native NovelAI is **NovelAI nativa**.
- **New packages** (`agents/built-in-agents.md`): Otome Hearth's **Lines & Veils** (linhas e véus) and **Remind Me** (lembre-me); character bibles are **bíblias dos personagens**, stamina timers **temporizadores de stamina**, and Starlight stays English. Saucelings is **um bichinho virtual** with a character as **cuidador**; its sections (**Nook**, **Journal**, **Album**, **Menagerie**, **Settings**) run bare. Five Letters's word race is **a corrida diária de Five Letters**.

These are translation choices, not a new native-reader review.

## v2.5.3 security guides (2026-11-28, #9918, #9920, #9924)

- `REMOTE_ACCESS.md` gains `### Acrescentar um cabeçalho de encaminhamento` under `<a id="add-a-forwarding-header"></a>`. English now links three older headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` sit above them. *Single-label name* is **nome de rótulo único** and *this computer's own name* **o próprio nome deste computador**.
- **These can open Marinara without a password:** (estes podem abrir o Marinara sem senha) lowercases `settings.accessStatus.peersIntro`; **Permissions mode** (modo de permissões) is `ui.chat.homeprofessormarichat.permissionsMode`. The lead-in **Segredos de administrador errados demais.** is translated, like **Senhas erradas demais.**
- Professor Mari's limits: **patches de dependências**, **tarefas em segundo plano**, **links simbólicos**.

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

- `prompts/macros.md` gains `### Cite outro card pelo ID` under `<a id="reference-another-card-by-its-id"></a>`, because the macro table and `chats/group-chats.md` link that fragment.
- The heading is imperative, like the English one and `### Acione uma resposta à mão`. *Reference* is **citar / a citação**, as in the file's existing paragraphs. A *field word* is **a palavra de campo**, and the *card added* column is **Card adicionado** with **Nenhum**.
- **ID Macro Cards** stays unglossed behind **o marcador**, as in `prompts/presets.md`. **Author's Notes** (notas do autor) is feminine (`as **Author's Notes**`), and the unbolded singular in `chats/group-chats.md` is **a Author's Note (nota do autor)**. **Post-History Instructions** keeps the masculine article of `characters/creating-and-editing-characters.md` (`o Post-History Instructions`).
- *Tracker defaults* is **os valores padrão dos trackers** and *RPG attributes* **atributos de RPG**. Group modes: **um grupo Merged**, **um grupo Individual**, **o modo Individual de Roleplay**. A *member* is **o membro**, a *turn* **o turno**, and *knowledge range* **o intervalo de conhecimento**.

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the sync of `agents/hierarchical-maps.md`, `chats/chat-settings.md` and `development/frontend.md` against Engine `4fde7f0e34`, and of `media/tts-setup.md` against `3b0b4a2342`:

- `agents/hierarchical-maps.md` gains `<a id="which-location-text-the-model-reads"></a>` above `### Qual texto do local o modelo lê` and `<a id="choose-a-destination-and-how-to-travel"></a>` above `### Escolher um destino e como viajar`, because the awareness-summary bullet and step 4 of the Story location steps link them. `development/frontend.md` gains `<a id="panel-system-componentspanels"></a>` above `` ### Sistema de painéis (`components/panels/`) ``, which the Panels bullet links. The renamed Troubleshooting entries (`### A viagem na fila mostra Needs review`, `### A viagem passo a passo não avança`, `### Um lugar mostra No available route from here`) and `## Encontrar uma configuração` / `## Manter seções no Quick Access` are not linked and carry none.
- World Maps labels are package strings with no `ui/pt-BR.json` key, so these glosses are coined: **Step by step** (passo a passo), **Travel now** (viajar agora), **Shortest route** (rota mais curta), **Next stop** (próxima parada), feminine (`a **Next stop**`), **Replace move** (substituir o movimento), **Show in bar** (mostrar na barra). **Leave**, **Enter**, **Nearby** and the four bar options (**As much as fits**, **Current place only**, **Current and two above**, **Full path**) run bare (§5.2, no three glosses in one sentence); **No available route from here** and **Needs review** stay bare status strings. **Talk to Party** and **Talk to GM** stay bare, as in `game/getting-started.md`.
- Terms: a *stop* is **a parada**, *queued travel* **a viagem na fila** (*colocar na fila*), *step-by-step travel* **a viagem passo a passo**. The location control is **a barra Story location**, replacing **o controle**; the map stays **o Story map**, **o mapa da história** in prose. The phone's map pin and the section pin are both **o alfinete**.
- The new field table glosses the file's prose words: **Public description** (descrição pública), **Private model memory** (memória privada do modelo), **Awareness summary** (resumo de percepção). The **Private model memory** gloss moved from the paragraph below to the table, now its first mention.
- Chat Settings: **Search settings…** (buscar nas configurações) is `settings.common.search` in lowercase; **Pin Translation to Quick Access** (fixar tradução no acesso rápido); **Edit** (editar), **Done** (concluir). Quick Access is masculine in prose (**o Quick Access**).
- Top bar (`development/frontend.md`): the *Home browser tab strip* is **a faixa de abas do navegador de Início**, the *pasta logo* **o logo de macarrão** (*pasta* means folder in Portuguese), an *upright phone* **um celular na vertical**.
- Narrator source (`media/tts-setup.md`): **Narrator source** (fonte do narrador) and **Same as character voices** (igual às vozes dos personagens) are coined; **This device** (este dispositivo) and **Local PocketTTS** (PocketTTS local) are `ui/pt-BR.json` values; **Built-in model (TTS)** takes the pack's 2026-11-01 **Built-in model** gloss (modelo embutido). The *main voice model* is **o modelo de voz principal**, a *source* **a fonte**, the *character voices' model* **o modelo das vozes dos personagens**; Auto-play stays English (**o Auto-play**). **Roleplay speaker extractor** (identificação de falantes em Roleplay) moved its gloss to the new first mention in the narrator section (`:106`); the emotion-indicators sentence and the **Speak** bullet run it bare, the bullet as **a identificação de falantes**.
- Residuals: `ui/pt-BR.json` says "Modelo integrado" for **Built-in model** (`connections.add.device.builtIn`) but "Modelo embutido (TTS)" for the TTS source. `development/frontend.md` says **navegador de Início**, while `agents/noodle.md` says **navegador Home** and `development/optional-agent-packages.md` **navegador de Home**. `chat.settings.find.placeholder`, `chat.settings.quickAccess.*` and `tts.narratorSource.*` have no `ui/pt-BR.json` value yet; recheck these glosses when the UI pack ships them.

These are translation choices, not a new native-reader review.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **o peso**; the input is **a caixa** (`as caixas de peso`). A model's *chance* is **a chance**, its *share* **a parcela**; Shuffle *picks* is **sortear**.
- **Weighted Shuffle** is glossed (Shuffle com pesos), keeping **o Shuffle** as the prose name; the switch heading is `### Shuffle com pesos` and the guide heading `### Como sortear alguns modelos com mais frequência`.
- **Settings → Advanced → Features** is glossed (Configurações → Avançado → Recursos), matching `CONFIGURATION.md` and this file's own H1 (`Chaves de recursos`), not the unrelated `Funcionalidades`.
- **Skipped** is a status string: bold English, no gloss.
- *Waiting for review* is **aguardando revisão**; *untick* is **desmarcar**; *the nearest limit* is **o limite mais próximo**.
- `ui/pt-BR.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/pt-BR.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (servidor de fala próprio) and **Own music server** (servidor de música próprio) are coined after the pack's **Own decision server** (servidor de decisão próprio). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/pt-BR.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (deixar os Chats flutuando) follows **Float Settings**; **Drag and drop it** (arraste e solte) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **vetores de busca**; a *range export* is **uma exportação de intervalo**, after **Export a range** (exportar um intervalo).

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/pt-BR.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (campos de personagem) and **Default custom fields** (campos personalizados padrão) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability APIs 1.848–1.851 (2026-12-06, #10311)

- `development/optional-agent-packages.md`: lorebook *claim* / *claimant* is **reivindicação** / **reivindicante** (*to claim* **reivindicar**); *bottom sheet* is **painel inferior**; *minimize bubble* is **minimizar em bolha**; *pop-out* is **destacar em janela separada**; quoted UI strings `"Add all"` and `"Handled by <package name>"` stay byte-exact English.
- New headings carry English anchors: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>` and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>`.

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

- New anchor: `<a id="folders-inside-folders"></a>` above `### Pastas dentro de pastas` in `characters/library-organization.md`. `characters/personas.md`, `chats/managing-chats.md`, `connections/organizing-connections.md`, `extending/regex-scripts.md`, `extending/custom-tools.md`, `lorebooks/overview.md` and `prompts/presets.md` link it as `[Pastas dentro de pastas]`.
- A *subfolder* is **a subpasta** (`game/game-assets.md`), *to nest* **aninhar(-se)** (`lorebooks/entries.md`), the *top level* **o nível superior**. The one `nível principal` (`chats/managing-chats.md`) went with the rewritten Delete row, so the pack now says **nível superior** throughout. *The folder above it*, where a deleted folder's contents go, is **a pasta onde ela estava**, or **essa outra pasta** where the sentence has already named it.
- `ui/pt-BR.json` has no `ui.folders.newSubfolder` or `ui.folders.moveFolder` value yet, so **New subfolder** (nova subpasta), after **New Folder** (nova pasta) and **Create subfolder** (criar subpasta), and **Move folder** (mover pasta), after **Move to folder** (mover para a pasta), are coined; recheck them when the UI pack ships those keys. **Top level** (nível superior) reuses **No folder (top level)** (sem pasta, nível superior) and `ui.lorebooks.lorebookfolderrow.topLevel`. **Delete folder** (`ui.folders.deleteTitle`) replaces **Delete Folder** in `chats/managing-chats.md` and takes the pack's existing (excluir pasta) gloss (`lorebooks/entries.md`, `game/game-assets.md`) in place of the row's old (excluir a pasta).
- The example folder name **Fantasy** becomes **Fantasia**: it is a name the reader types, not a UI string.

These are translation choices, not a new native-reader review.

## Wardrobe, floating panels, timing and card libraries (2026-12-08)

Precedents from the five-issue catchup (#10070, #10079, #10086, #10191, #10284), translated against English `3ed8ddba255886c315db38d3a1ddf02fbd3a5b54`:

- Keep Brazilian `você` imperatives and **o guarda-roupa**, **a roupa**, **a transformação**, **a roupa padrão** and **tags de palavra-chave**. **Outfit** (roupa) also reuses `roleplay/hud-and-trackers.md`. **Timing** remains (momento de acionar); `estado` in the regeneration paragraph refers to its recorded state (`lorebooks/entries.md:123`), not a replacement label gloss.
- `characters/creating-and-editing-characters.md` uses **Wardrobe** (guarda-roupa), **Add outfit** (adicionar roupa), **Add transformation** (adicionar transformação), **Prose** (prosa), **Outfit** (roupa), **Transformation** (transformação), **Image tags** (tags de imagem), **Form** (forma) and **Only the outfit** (só a roupa). These follow the current shipped `ui/pt-BR.json` Wardrobe and Appearance keys. Keep **Negative tags** (tags a evitar), **Reference images** (imagens de referência), **Send Avatar References** (enviar avatares como referência) and **Reference pictures go to** (destino das imagens de referência) from existing pack usage.
- Dynamic labels follow shipped templates: **Outfit 1** (roupa 1), **Default (name)** (padrão: nome), **Outfit · White Raven** (roupa · White Raven) and **Show White Raven in Sprites** (mostrar White Raven em Sprites). The colon avoids nested parentheses in Default's gloss. **Edit in card** (editar no card), in `chats/chat-settings.md`, follows `ui.chatSettings.wardrobe.editInCard`.
- New glosses in `characters/creating-and-editing-characters.md:276-280`: **Avatar while worn** (avatar enquanto estiver em uso) and **Reference for image generation** (referência para geração de imagens). Their source keys `ui.cards.wardrobe.imageAsAvatar` and `.imageAsReference` have no current shipped Portuguese value. The condition concerns the item being worn; avatar and reference choices are separate.
- `media/image-providers.md:255-259` uses **Reference pictures per image** (imagens de referência por imagem) and **Character references without their art style** (referências de personagem sem o estilo de arte delas), matching `ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudget` and `.novelaiCharacterReferenceWithoutStyle`. **Prefer same outfit** (preferir a mesma roupa) is a new gloss for the English reference behavior, with no exact English locale key; reuse roupa rather than inventing another clothing term.
- **Change outfits and forms from the story** (mudar roupas e formas conforme a história) and **Wardrobe instruction** (instrução do guarda-roupa), in the character guide and `agents/built-in-agents.md`, follow `ui.agents.agenteditor.changeOutfitsFromStory` and `.wardrobeInstruction`. **Move to Characters** (mover para Personagens) and **Move to Personas** (mover para Personas), in `characters/personas.md` and the character guide, follow `ui.cards.move.toCharacters` and `.toPersonas`.
- Floating panels retain **Float Chats** (deixar os Chats flutuando), **Browse agents** (navegar pelos agentes), **Keep editing** (continuar editando), **Discard** (descartar) and **Save & close** (salvar e fechar). Current Wardrobe stays bare, like the existing prompt marker names (`prompts/presets.md:132`); the scoped marker count is four. The downloaded-agent header book button is described as an icon, without a new bold label.
- Older Portuguese-bold Appearance labels remain accepted historical drift outside these additions. Historical glossary claims about UI coverage describe their dated snapshots: Wardrobe, move, tracker and NovelAI labels listed here now have shipped Portuguese values, while the two per-picture keys above still do not. This does not imply that every formerly missing UI key has shipped.

These are translation choices checked by AI-assisted independent review, not a native-human review.

## Scene Summary Prompt, Content Security Policy, Capability API 1.858 (2026-12-15, #10837, #10839, #10859, #10860)

- `roleplay/scenes.md` (#10859): `ui/pt-BR.json` has no `chat.sceneSummary.*` value yet, so **Scene Summary Prompt** (prompt do resumo da cena), built on the pack's **o resumo da cena** (`agents/memory.md`, `chat.advancedMemory.kind.scene`), and **Maximum words** (máximo de palavras) are coined; recheck them when the UI pack ships those keys. The window's other labels reuse existing glosses, with a template as **o modelo**.
- English dropped the **End and save summary?** confirmation for the **End Scene** window (`a janela **End Scene**`, like **Scene Prompt Setup**), so the **Yes** (sim) gloss moved to the **Discard** row.
- `development/optional-agent-packages.md` (#10860): *Content Security Policy* is **a política de segurança de conteúdo (Content Security Policy)**, unbolded as in English, with the English name in parentheses at first mention. It is feminine, like the pack's `CSP` (`development/multiplayer.md:25`, `development/personal-extensions.md:55`).
- Capability API 1.858 (#10839): *speech text* is **o texto de fala** and its *cleanup* **a limpeza**.

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/pt-BR.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet, so **Edit image appearance** (editar a aparência nas imagens), **Image appearance** (aparência nas imagens), **Voice:** (voz), **Automatic** (automática) and **Use automatic voice** (usar a voz automática) are coined; recheck them when the UI pack ships those keys. **Preview** (ouvir) and **Random NPC voices** (vozes aleatórias para NPCs) keep the `media/tts-setup.md` glosses. The status line is bold English, no gloss.
- *Scene illustrations* are **ilustrações de cena**, an NPC's *look* **a aparência**, a *voice model* **o modelo de voz**; *yourself* is **por conta própria**, to keep the reader ungendered.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **rodada**.
- Two chats *tied together* for a while are **presos um ao outro**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Menus in the theme guide (#11166)

- `appearance/custom-css-themes.md`: *see-through* is **translúcido** and *solid* (not see-through) **opaco**, never **sólido**, which in this guide is a color that isn't a gradient. The three **Use widget … in chat** switches (were **Apply preset …**) are glossed *(usar a fonte / a forma / as cores do widget no chat)*.

## The linked chat choice (#11192)

Terms in `chats/connected-chats.md`:

- Glosses: **The Conversation is** (a Conversation é), **Out of character** (fora do personagem), **Part of the story** (parte da história), **Roleplay counts as time together** (o Roleplay conta como tempo juntos), **Game counts as time together** (o Game conta como tempo juntos).
- *Out of character* (OOC) is **fora do personagem** everywhere in this file, also in the gloss of the label.

These are translation choices, not a new native-reader review.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **aplicativo para computador**; the *npm registry* is **registro do npm**.
- Glosses: **Provider tests** (Testes de conexão), which follows the shipped UI pack string, and **Try again** (Tentar novamente).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (narrado) at first use. The section in `game/combat.md` is **Batalhas Narrated**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (narração da batalha).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Precedents from the new `installation/desktop-app.md` and `installation/android-app.md` and the nine guides that changed with them:

- The two packaged apps are **o aplicativo para computador** and **o aplicativo Android**. The *Termux APK* (`marinara-engine-android.apk`) is **o APK para Termux**, never "o APK do Termux": it is Marinara's own app and not Termux's package. *The Android app* now names `marinara-engine-android-app.apk` only.
- *A Marinara* (a running copy) is **um Marinara**, masculine with an article; without an article the pack's existing use stays (Marinara as the subject, **do Marinara**, **no Marinara**). `data/where-data-is-stored.md` keeps its own **o Marinara**.
- *Earlier install* and *old folder* are **instalação antiga** and **pasta antiga**, the `desktop.*` words in `ui/pt-BR.json`; an *existing install* is **instalação existente**. *To move an install into an app* is **passar para um aplicativo**, *to move the data folder* **mover a pasta de dados**.
- *Tray icon* is **ícone da bandeja** (`o menu do ícone da bandeja`), *notification area* **área de notificação**, *menu bar* **barra de menus**, *sandbox* **o sandbox**, *mood reader* **leitor de humor**.
- *What comes over* is **o que é transferido**; something *comes over switched off* is **chega desligado**.
- Every label of the desktop app takes its `desktop.*` value in `ui/pt-BR.json` as its gloss, in lowercase like the pack's other glosses unless it is a full sentence or question: **Start fresh** (começar do zero), **Bring my data** (trazer meus dados), **Keep running when the window is closed** (continuar em execução quando a janela for fechada), **Quit Marinara Engine** (sair do Marinara Engine), **Hardware acceleration** (aceleração de hardware), **Move data folder…** (mover a pasta de dados…), **Make the folder** (criar a pasta), **Install and restart** (instalar e reiniciar), **Later** (mais tarde), **Open the download page** (abrir a página de download), **Choose where it is now** (indicar onde ela está agora), **Use the default folder** (usar a pasta padrão), and so on. The app shows these labels in Portuguese when its language is Portuguese, so a new gloss must copy the shipped string.
- **Try again** is (tentar de novo) for the desktop app and the Android app, after `desktop.dataFolder.tryAgain`; `connections/subscription-clis.md` keeps its (Tentar novamente).
- **Settings → Data → Backup & Restore** is (Configurações → Dados → Backup e restauração).
- The Android app's start screen is English only, so these are coined: **Start Marinara Engine** (iniciar o Marinara Engine), **Click here to connect to it** (clique aqui para se conectar a ele), **Connect to your Engine** (conecte-se ao seu Engine), **Scan** (escanear), **Change server** (trocar de servidor), **Open the app's settings** (abrir as configurações do aplicativo), **Finishing your reply** (terminando a sua resposta). Also coined, because `ui/pt-BR.json` has no value yet: **Engine in This App** (Engine neste aplicativo), **Connect to another device** (conectar a outro dispositivo), **Switch Engine** (trocar de Engine), **App Version** (Versão do aplicativo), **No phone version yet** (ainda sem versão para celular). Recheck them when the UI pack ships those keys.
- Labels of Android and Windows take the word the system itself shows in Portuguese: **Nearby devices** (dispositivos por perto), **Restricted** (restrito), **Clear storage** (limpar armazenamento), **Installed apps** (aplicativos instalados). **Android System WebView** stays bare.
- New anchors, because English links to the headings by fragment: `find-your-data-and-settings`, `move-the-data-folder`, `let-other-devices-connect`, `update-the-app` and `bring-your-data-from-an-earlier-install` in `installation/desktop-app.md`; `before-you-start`, `install-the-app`, `connect-to-marinara-on-another-device`, `leave-the-app-during-a-reply` and `move-your-data-over-from-termux` in `installation/android-app.md`; `desktop-app-problems`, `android-app-problems` and `android-problems` in `TROUBLESHOOTING.md`; `desktop-app`, `android-app` and `move-an-existing-install-into-an-app` in `UPGRADING.md`; `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`; `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`; `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **o corretor ortográfico**.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **clicar com o botão direito**, and an *underlined word* is **uma palavra sublinhada**. Glosses: **Add to dictionary** (adicionar ao dicionário), **Cut** (recortar), **Paste** (colar). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Instalação pelo APK para Termux" (`installation/android-termux.md`) and "O APK para Termux trava em Connecting ou Waiting for Server" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (dados), **Backup & Restore** (backup e restauração).
- "There is no replacement" is "Não há substituto." (`installation/android-app.md`, Professor Mari's work on program files).
- 30 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (Requisições em segundo plano), with the switches **Marinara notices** (avisos do Marinara) and **Background model list refresh** (atualização das listas de modelos em segundo plano). The glosses follow the pack's headings for the same two features.
- "The phone app" is "o aplicativo do celular" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **o modo de código-fonte** in prose, and the bold **Source mode** takes the gloss (Modo de código-fonte). *The source* is **o código-fonte**, *the built-in version* is **a versão embutida**, *to build* and *a build* are **compilar, a compilação**, and *the npm registry* is **o registro npm**.
- **Build again** is glossed (compilar de novo).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **ir junto**, *a change fits* is **se encaixar**, and *the old copy* is **a cópia antiga**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "Se uma compilação falhar", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **o agente de tracker**, *the short form* of a reply is **a forma curta**, *a whole list* is **uma lista inteira**, and a JSON *key* is **a chave**.
- **Tracker data** (dados dos trackers), **All** (todos) and **Custom fields** (campos personalizados) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (pensamentos dos agentes) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **os pensamentos**, and one *call* of an agent to its model is **a chamada**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **sem janela (headless)**. A *headless server* in `REMOTE_ACCESS.md` stays **servidor sem navegador**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (mudar quem fala) has no value in the UI pack yet. A *speaker* in a group chat is **o falante**.
- `media/tts-setup.md`: **Voice script & takes** (roteiro de voz e gravações) has no value in the UI pack yet. A *whisper* that is read aloud is **o sussurro**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (expandir o editor), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are status strings and take no gloss.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **a faixa**, its *effect* **o efeito** and its *label* **o rótulo**. **More options** (mais opções), **Bad end** (lado ruim) and **Tracking note** (nota de acompanhamento) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **a máscara**, the *phrase* it shows is **a expressão**, and the *truth* behind it is **a verdade**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Change speaker = Mudar quem fala
- Agent thoughts = Pensamentos do agente
- Pass (lane) = Etapa
- Masks = Máscaras; masked phrase = expressão mascarada
- Unhide = Reexibir
- Speak as = Falar como
- Text a character = Escrever a um personagem; texts = mensagens
- Direction, guidance = Orientação
- Attach and more = Anexar e mais
- Tall/Wide = Vertical/Horizontal
- Branch from here = Ramificar a partir daqui
- Regenerate = Gerar novamente
- Scene Summary = Resumo da cena; template = modelo
- Quick Access = Acesso rápido
- Weather effects = Efeitos de clima
- Backfill Trackers = Preencher trackers
- Schedules = Agendas; Schedule AI = IA da agenda
- Jobs = Tarefas; Built-in (tab) = Embutidos
- Lite build = versão Lite
- What this phone sends = O que este celular envia
- Source mode = Modo código-fonte; build = compilar
- Engine in This App = Engine neste aplicativo; Switch Engine = Trocar de Engine
- App Version = Versão do aplicativo
- Basics = Básico; Card details = Detalhes do card; Game stats = Status de jogo
- Greetings & dialogue = Saudações e diálogo; Prompts & scripts = Prompts e scripts; Personality & story = Personalidade e história
- Model override (tab) = Substituição de modelo
- Lorebook writer = Escritor de lorebook
- Timing = Momento de acionar
- Player Setup = Configuração do jogador
- icon pack = pacote de ícones; Loot = Saque
- Party minigames = Minijogos do grupo; Quick-time event = Evento de reação rápida
- Bind/Unbind = Vincular/Desvincular; Draw (weapon) = Sacar; square = casa
- Shared scene = Cena compartilhada; hosting = hospedar; host = anfitrião
- host device = dispositivo que hospeda o Marinara / dispositivo anfitrião
- Terms of use = Termos de uso; report = relato
- influence = influência; Story phone = Celular da história
- Shared time = Tempo em comum; Follows/Leads/Together = Segue/Lidera/Juntos
- Redraft = Refazer; Out of date = Desatualizada
- Beetroot/Midnight/Squid Ink = Beterraba/Meia-noite/Tinta de lula
- Background Requests = Requisições em segundo plano; Marinara notices = Avisos do Marinara
- Custom Script Tools = Ferramentas de script personalizadas
- Automatic Reply Notifications = Notificações de respostas automáticas; Generation completions = Conclusões de geração; Message Reply Sounds = Sons de resposta de mensagem
- settings topics = Tópicos; Revision history = Histórico de revisões
- Pulse accent colors = Pulsar cores de destaque; Tint menus = Tingir os menus com a cor de destaque
- Reduce motion and effects = Reduzir movimento e efeitos
- negative tags = tags negativas; Wardrobe item = item do guarda-roupa
- RPG pools = Recursos de RPG; Status bars = Barras de status; Outfit = Roupa
- Voice script & takes = Roteiro de voz e gravações; take = gravação; emotion cues = indicações de emoção
- Re-summarize = Resumir de novo; Keep as is = Manter como está; Read behind = Atraso de leitura; private notes = notas privadas
- Send Public Face = Enviar Face pública; Get reply now = Obter resposta agora
- Guided re-roll = Novo sorteio guiado
- Floating Windows = Janelas flutuantes; Float X = Abrir X em uma janela flutuante; Dock = Acoplar
- Backup & Restore = Backup e restauração; Data (tab) = Dados; Server & Updates = Servidor e atualizações; Debug & Support = Depuração e suporte
- Model Request Parameters = Parâmetros de requisição do modelo
- Image/Video prompt templates = Modelos de prompt de imagem/vídeo
- Conversation Presentation = Apresentação do Conversation
- Professor Mari presets = Presets da Professor Mari
- Classic/Office/Party/After-Party/Golden Chad/Feral Raccoon/Safari Mari = Mari clássica/de escritório/de festa/de ressaca/Chad dourada/guaxinim selvagem/safári
- GM voice = Voz do GM; Image appearance = Aparência nas imagens
- Marinara Native = Nativo do Marinara; Compatible JSON = JSON compatível; PNG Card = Card PNG; batch ZIP = ZIP com vários arquivos
- Top level = Nível superior; New subfolder = Nova subpasta
- Older Summaries = Resumos mais antigos; Recent History = Histórico recente; Max messages = Máximo de mensagens; Current Wardrobe = Guarda-roupa atual
- Bad end = Lado ruim; High/Low is bad = Alto/Baixo é ruim; Ranges = Faixas; Tracking note = Nota de acompanhamento
- All (AND)/Any (OR) = Todas (E)/Qualquer (OU); Tag match mode = Como combinar as tags
- Sync from card = Sincronizar com o card; Upload from this device = Enviar deste dispositivo; Add to Pictures = Adicionar às imagens

Places that a native reader should look at first:

- ui.chat.summarypopover.readBehind: 'Atraso de leitura' is a literal coinage
- schedule.links.kind.leads 'Lidera': short label for a schedule that others adapt to
- agents.thoughts.call.pass.*: single-word lane names without context; 'flags' = 'sinais' is a guess
- multiplayer.guest.fightDesignate ('Deixar passar'), fightHeighten ('Intensificar contra'), bagBind ('Vincular'): rules terms, chosen from the code around them
- game.combat.ruleset.event.dyingValue*: 'sob {{dying}}' depends on the word the ruleset puts in; a native speaker who plays should read them
- game.combat.ruleset.event.shiftCrash: the present translation ('por destruir {{source}}') was left, but 'crash' is a rules term here (initiative driven down) and it is probably wrong
- chat.input.forms.remind.time 'Daqui a': works as a lead-in to the number fields, less so as a lone label
- editor.talkativeness.chatty/quiet 'Fala muito'/'Fala pouco': slider ends, longer than the English
- mari.appearancePacks.* (golden 'Mari Chad dourada', raccoon, party): jokes, worth a native ear
- Character Sheet: the image reference sheet and the RPG sheet are both 'Ficha de personagem', as in the present interface; they may be confused
- RPG pools: 'Recursos de RPG' follows the Portuguese guides, but the persona editor's present heading for the same thing is 'Reservas' (ui.personas.personastatstab.pools)
- ui.modals.whatsnewmodal.release254.*: names of items, chats and scenes stay in English because the pictures show them; 'Classic' combat written as 'Por turnos', the button's name
- game.combat.preference.narrated kept as 'Narrated', like the neighbouring present texts
- multiplayer.persona.disclosureGame: 'Classic' kept in English
- Docked, Compact, Expanded, Glued Side Panel and similar option names stay in English in help texts, because the app shows those options in English; the same for the Chat History and Chat Summary markers of the preset editor
- onboarding.agents.phoneBody uses the button's present Portuguese name 'Baixar agentes'; the English button is now 'Agent Organizer'. The same eight keys as in Spanish are stale
- desktop.channel.noSourceMode and desktop.channel.builtInDetail still point to 'Atualizações'; the section is now 'Servidor e atualizações'
- Older texts that are out of date: ui.connections.connectioneditor.embeddingConnection (English 'Embedding provider'), ui.agents.agenteditor.connectionOverride (English 'Model override', shown as 'Substituição de conexão' while the tab is 'Substituição de modelo'), ui.chat.slash.usage.guided
- home.professorMari.widgetDescriptionTouch says 'perdido', which gives the user a gender
- The present interface mixes 'integrado' and 'embutido' for 'built-in'; I used 'Embutidos' for the Connections tab, because most of that area and its guides do

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Trigger Cadence = Frequência de acionamento
- Latest Stable = Última versão estável
- build = Compilação
- concurrency limit = limite de requisições simultâneas
- Docked / Floating = Acoplado / Flutuante
- Compact / Standard / Expanded = Compacto / Padrão / Ampliado
- Glued Side Panel = Painel lateral colado
- None (avatars) = Nenhum
- Small Circles / Rectangles = Círculos / Retângulos pequenos
- Classic Dialogue Box = Caixa de diálogo clássica
- History Above Dialogue Box = Histórico acima da caixa de diálogo
- Active & Hovered / Every Row = Ativo e sob o cursor / Todas as linhas
- Bubbles / Linear = Balões / Linear
- Straight / Typographic = Retas / Tipográficas
- Chat History / Chat Summary (markers) = Histórico do chat / Resumo do chat
- Dialogue Examples = Exemplos de diálogo
- Agent Data / Character Info = Dados dos agentes / Informações do personagem
- Lorebook Marker (All/After/Before) = Marcador de lorebook (tudo/depois/antes)
- Memory Recall (marker) = Recuperação de memórias
- Custom Music = Música personalizada
- Popular NSFW = NSFW populares
- Result types: Character Tracker / Custom Tracker / Persona Stats / Game State = Tracker de personagens / Tracker personalizado / Status da persona / Estado do jogo (Inventory Tracker in the same list now Tracker de inventário)
- Frontend Style / Prompt Patch / Text Rewrite / Context Injection = Estilo da interface / Alteração no prompt / Reescrita de texto / Inserção de contexto
- Image Appearance Override = Aparência alternativa nas imagens
- choice block = Bloco de escolhas
- party card = card de grupo
- Last Card = Last Card (kept, as in the guides); 8-Ball Pool = Sinuca bola 8
- Cross-Post = Publicação cruzada; Haptics = Hápticos
- talkativeness styles = Equilibrada / Discreta / Rara / Sociável / Muito frequente
- Emotes = Expressões
- memory chunk = bloco de memória
- Writer / Misc = Escrita / Diversos
- reputations = Devoto / Aliado / Amigável / Neutro / Pouco amigável / Hostil / Inimigo
- Heads / Tails = Cara / Coroa
- Strict lore / Lore + AI = Lore estrito / Lore + IA
- Standalone narrator = Narrador independente
- Place target = Quantidade de lugares
- tones = Camp / Cômico / Sombrio / Cru / Heroico / Sério / Lúdico
- classes = Arqueiro / Guerreiro / Curandeiro / Cavaleiro / Mago / Ladino
- Rng = Alc.
- Gauge / Counter / Timer / Relationship Meter = Medidor / Contador / Temporizador / Medidor de relacionamento
- AND Any / AND All / NOT All / NOT Any = E qualquer uma / E todas / E NÃO todas / E nenhuma
- Checkboxes / Dropdown / Listbox / Radios = Caixas de seleção / Menu suspenso / Caixa de lista / Botões de opção
- Card paint: Accent / Display / Surface / Glow = Destaque / Títulos / Superfície / Brilho; stage options = Ambiente / Névoa / Liso / Holofote
- Idle loop / Talking loop = Loop de espera / Loop de fala
- voice preview = prévia da voz
- Embedding provider = Provedor de embeddings
- Agent Organizer = Agent Organizer (kept in English)

Places that a native reader should look at first:

- ui.panels.appearancesettings.avatarGluedSidePanel: 'Painel lateral colado' is literal
- ui.panels.appearancesettings.thoughtBubblesDocked / Floating: singular masculine to agree with 'Modo de exibição'
- ui.ui.trackercardcolorcontrols.display: 'Títulos' for the color of names and headings is a free choice
- ui.ui.trackercardcolorcontrols.stage*: 'Palco' is kept from the present text; 'Fundo' may be clearer
- ui.game.gamesetupwizard.tones.campy ('Camp') and .whimsical ('Lúdico')
- ui.game.gamesetupwizard.buildFromLoreStrict: 'Lore estrito' treats lore as masculine and is a little stiff
- ui.chat.characterscheduleeditormodal.afterBusy: 'Depois da correria' is free (the moment after work or study)
- ui.chat.characterscheduleeditormodal.checkInStyle.*: 'Loquacidade rara / discreta' follows the existing word loquacidade but is formal
- ui.chat.conversationview.busyRepliesLater_*: 'tem outras coisas para fazer' avoids giving the character a gender
- ui.chat.conversationcommands.eightBallPool: 'Sinuca bola 8'; the guides write 'sinuca 8-Ball Pool'
- ui.chat.conversationmessage.incomingCall: 'Chamada recebida' follows the existing text but can also mean an answered call
- game.narration.badge.*: 'Entra no grupo' and 'Direção' are short labels without context
- ui.lorebooks.lorebookentryrow.logic*: should be read together with the key fields
- game.combat.ruleset.event.shiftCrash: rules term ('derrubar a iniciativa'), a player should confirm it
- ui.game.gamejournal.reputation* and ui.game.tacticalcombatui.class.*: masculine words for characters of any gender
- Older texts still mix 'app' and 'aplicativo' (desktop.channel.*, settings.search.*); only the rewritten ones now say 'aplicativo'

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **o ID de voz** and ElevenLabs' *Default voices* are **as vozes padrão**, with the English name once in brackets. **Add voice ID** (adicionar ID de voz) follows the app's own label.
- **My Voices** (minhas vozes) and **Copy voice ID** (copiar ID da voz) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Voice settings = Configurações de Voz (conversão de texto em voz), built by the app from the job name
- Decision settings = Configurações de Decisão
- Tools tab in Presets = aba Funções (the label the interface still shows)
- Built-in model = Modelo embutido; Built-in model (decisions) = Modelo embutido (decisões)
- Embedding model = Modelo de embedding
- World map source = Origem do mapa do mundo
- Setup (FAQ category) = Instalação; Basics = Básico; Top issue = Mais comum
- switch (of a setting) = botão, with ligar/desligar
- speech bubble (icon) = balão de fala
- private window = janela anônima
- regex script = script de regex
- elements = fogo, sagrado, gelo, raio, veneno, sombra
- None (wrap format) = Nenhum
- Turn on fast mode? = Ativar o modo rápido?

Places that a native reader should look at first:

- ui.game.gamesurfacecomponent.elements.*: the words go into 'Golpe de {{element}}'. 'Golpe de sagrado' is awkward, the others read well
- ui.faq.categories.topIssue 'Mais comum' and ui.faq.categories.setup 'Instalação': free choices, please check them as short badges
- ui.faq.audioCalls.voice, ui.faq.voices.autoPlay, tts.errors.timeout, ui.characters.voice.help: the job name 'Voz (conversão de texto em voz)' makes these sentences long and repetitive, but it is what the button shows
- ui.faq.audioCalls.*, ui.faq.gameSetup.repair, ui.faq.pictureModes.default, ui.faq.proxy.claude: names from agent packages or the server stay in English (Audio/Video Calls, Call Audio Pipeline, Audio input mode, Whisper names, Repair Game Setup JSON, the picture prompt names, Claude (Subscription)). Check them on screen
- generation.parameterError.* and navigation.sidebarHelp.characters/personas: the switch is only called 'botão'. For the list/grid switch this may be less clear than 'botão liga/desliga' or 'alternar'
- ui.connections.imagegenerationdefaultspanel.uploadA1x1PlaceholderWhenNoReferenceImageIs: 'imagem provisória minúscula' is a free choice for 'tiny placeholder'
- multiplayer.guest.fightLift 'Até que altura erguer': the person lifted is left out, the label has no context
- navigation.sidebarHelp.presets and settings.agentImports.review.functionsSkipped_*: say 'aba Funções' because ui.panels.functionssection.functions is still 'Funções', although English now says 'Tools'

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools (tab in Presets) = Ferramentas (was Funções)
- Built-in model = Modelo embutido (was Local Model, modelo local, modelo integrado, sidecar local, modelo no dispositivo)
- Built-in decision model = modelo de decisão embutido (was processo auxiliar de decisão, modelo de decisão integrado)
- Decision model = Modelo de decisão (unchanged)
- Model override = Substituição de modelo (unchanged); Image model override = Substituição de modelo de imagem (was Substituição da conexão de geração de imagens)
- Game Master model = Modelo de Game Master (was Modelo do GM / Grupo, modelo do Game Master)
- Game Master = Game Master (was mestre do jogo in the combat texts and the job list)
- Embedding model = Modelo de embedding (was also modelo de embeddings)
- Agent Organizer = Agent Organizer (unchanged)
- Main = Principal (was Main in the model switcher: Seguir o Main, modelo Main)
- Voice (job) = Voz (was Voz (conversão de texto em voz)); its button is now quoted as Configurações de Voz
- Dictation = Ditado (was Ditado (conversão de fala em texto))
- Provider = provedor, account = conta (was conexão in both)
- Provider tests = Testes do provedor (was Testes de conexão)
- Dock = Acoplar (was also Encaixar)
- Turn-Based and Tactical = Por turnos and Tático in help texts (were English, although the buttons are translated)
- Same as narrator, Same as Prof. Mari = O mesmo do narrador, O mesmo da Prof. Mari (was A mesma, which referred to conexão)

Messages with a number, and the last new texts:

- Finished actions: '{{count}} agente exportado' / '{{count}} agentes exportados' (also excluído, copiado, movido, removido, importado, enviado, salvo), as in the whole sentences already in the app; this replaces 'Exportação concluída: …'
- Failed actions: 'Não foi possível excluir {{count}} …' in both forms; this replaces 'Falha ao excluir …'
- regex is feminine: 'regex exportada' / 'regexes exportadas', like 'Nenhuma regex' in the app
- excluded folders = 'pastas não incluídas', because 'excluídas' also means deleted; it pairs with 'Todas as pastas incluídas'
- stored embedding vector = 'vetor de embedding armazenado'
- days scheduled = 'dias com agenda'
- extra calls/turn = 'chamadas extras/turno'
- agents triggered = 'agentes acionados'
- provider block = 'bloco do provedor'
- tool = 'ferramenta'; param = 'parâmetro'
- fragments cleaned = 'Limpeza concluída: {{count}} fragmento(s) …', with a proper form for each number
- gutters = 'espaços entre as células', matching the sliders 'Espaço entre colunas' and 'Espaço entre linhas'; original source sheet = 'folha original'
- Choose a date = 'Escolher uma data' (infinitive, because it names a button and its small window)
- seconds unit = 's', with a space after the number: '{{seconds}} s'
- Follow Main / Shuffle in the chat model help = 'Seguir o Principal' / 'Shuffle'; Shuffle pool = 'grupo Shuffle'

Places that a native reader should look at first:

- game.combat.preference.narrated is still 'Narrated' beside 'Por turnos' and 'Tático', so the help texts quote it in English
- game.ruleset.startingGear.intro: 'kit de antecedente' for 'background kit' is a rules term, a player should confirm it
- game.ruleset.sheet.edit 'Editar ficha de regras': a short form for the narrow button, the title of the window is longer
- Modelo de embedding (singular, as the glossary decides) stands beside the job 'Embeddings' and 'Provedor de embeddings'. Please read them together on the Connections page
- ui.noodle.noodlehome.captioningConnection 'Modelo de legendas' follows its heading in Noodle, while the same feature is 'descrição de imagens' in Chat Settings and 'Legendagem' in the job list. I did not unify them
- ui.lorebooks.expandeddrawer.whichRoleThisEntrySContentIsAttributedTo: quotes the option's label 'Em uma profundidade', which reads a little heavy in the sentence
- chat.advancedMemory.defaultAgentConnection against ui.panels.ttsconfigcard.defaultAgentConnectionNamed: English calls the same setting 'connection' in one place and 'provider' in the other, so the Portuguese differs too
- ui.game.gamesurfacecomponent.inventoryRefusedBecause.other: 'the Engine' is 'o motor' here and in a few other texts, elsewhere 'o Engine'. Left alone
- All short counters: 0 uses the '_one' form, so the app shows '0 item', '0 parâmetro', '0 segundo', '0 seção'. That follows the plural rules of the system, but many Brazilians would say '0 itens'. Most visible in ui.game.gameinventory.itemCount and ui.panels.functionssection.parameterCount.
- ui.gameAssets.gameassetsbrowserview.excludedFolders_*: 'não incluídas' differs from the labels 'Excluída' and 'Excluída deste jogo' in the same window. Those older labels may be mistaken for 'deleted'.
- ui.connections.connectioneditor.parallelAgentJobs_one: 'Um trabalho de agente por vez' would be wrong for 0, but the field starts at 1.
- ui.game.gamesetupwizard.mapExtendsSelectedLorebooks_one and mapFollowsOnlySelectedLorebooks_one: 'Usa 1 lorebook selecionado como cânone' has no article, so that it stays true for 0; a little stiff.
- ui.panels.imagestyleprofileseditor.fragmentsCleaned_*: written as 'Limpeza concluída: …' because '1 fragmento … limpo' sounds odd.
- ui.chat.chatsettingsdrawer.daysScheduled_*: 'dias com agenda' is a free choice; 'dias agendados' was the alternative.
- ui.chatSettings.connectionsection.whichAiProviderAndModelToUseForThis: says 'grupo Shuffle' like chat.settings.connectionModel.shuffleDetail, while older texts still say 'conjunto aleatório' for the same pool (ui.chat.quickconnectionswitcher.*, ui.chatSettings.connectionsection.eachGenerationWillRandomlyPickFromConnectionsMarkedFor).
- ui.panels.ttsconfigcard.pauseBetweenDialogues_one: 1.5 gives '1.5 segundo', which is correct in the singular, but the number shows a point instead of the Brazilian comma. The slider only has whole seconds, so it should not appear.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- Shuffle pool = grupo Shuffle (was conjunto aleatório); the button is Shuffle
- Archetypes: Blade = Espadachim, Channeler = Canalizador, Guard = Guarda, Herald = Arauto, Hexer = Bruxo, Marksman = Atirador, Mender = Curandeiro, Scout = Batedor (also in multiplayer.guest.build*)
- Stamina = Estamina; Narrated = Narrado
- Game Mode as a heading: Modo Game beside Modo Roleplay and Modo Conversation; the chooser in the game setup (game.style.label) = Modo de jogo
- Decision model = modelo de decisão; Default agent provider = Provedor padrão dos agentes; Music & Sound Effects account = conta de música e efeitos sonoros
- Date (World State) = Data; Discord Mirror = Espelho do Discord; POV = Ponto de vista
- excluded (entries of a lorebook) = não incluída/s, because excluída also means deleted
- failed (counter) = com falha; succeeded = concluído/s
- save = teste de resistência; square = casa; round = rodada; turn = turno; keyframe = quadro-chave

Places that a native reader should look at first:

- All counters: 0 uses the '_one' form ('0 mensagem', '0 item'), as the plural rules ask. Many Brazilians would say '0 mensagens'.
- game.combat.marinara.sheet.resource.stamina and .stamina: 'Estamina' fits the short form ST; 'Vigor' or 'Fôlego' would be more native.
- game.combat.marinara.archetype.*: masculine nouns for characters of any gender. Class names from the server stay English, so 'Árvore Espadachim' can stand beside a class called 'Blade'. 'Bruxo' for Hexer is a free choice.
- game.combat.preference.narrated: the glossary section of 2026-12-25 keeps Narrated in English. I translated it because its neighbours are 'Por turnos' and 'Tático'; the guides still quote Narrated.
- ui.lorebooks.vectorizesection.excludedCount_*: 'não incluídas' stands near 'Este lorebook exclui todas as entradas', which I left.
- shortcuts.groups.game, onboarding.game.title: 'Modo Game', while about 49 longer texts still say 'Game Mode'. The app mixes both.
- ui.agents.tooleditor.string and .array stay English beside 'número', 'booleano' and 'objeto', as Brazilian developers write them.
- ui.selection.selectedCount_*, ui.selection.selectedOfTotal: one masculine 'selecionado/s' for every kind of item.
- game.combat.ruleset.event.owingDead_*, owingSafe_* and game.ruleset.rules.situational_* ('alterar a reserva em 1 a 3 dados'): rules texts a player should read.
- ui.chat.peekpromptmodal.reportedTokens*: 'informado/s' for 'reported' (by the provider) is a little formal.

These are translation choices, not a native-reader review.
