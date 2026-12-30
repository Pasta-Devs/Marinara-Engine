# Hindi (`hi`) — documentation-pack glossary

## Provenance

This is the **second-generation** `hi` glossary, **re-derived 2026-09-01** after the original
working glossaries were lost to temp-directory cleanup. It was rebuilt from three sources, in
authority order:

1. **The shipped pack** at `docs-i18n:hi/` (125 files) — **ground truth**. Every terminology row
   and prescriptive rule below was re-verified against the pack as shipped, with a cited evidence
   file and line.
2. **The pack's shipping PR decision write-up** — Pasta-Devs/Marinara-Engine **PR #4471**
   ("Hindi conventions" section), the record of what the original cycle decided and why.
3. **The 2026-09-01 mirror-cycle notes** (`prd-notes-hi.md`) — evidence-backed choices made during
   the same-day delta mirror, each carrying its own in-pack citation.

**How to read the rules.** Every prescriptive statement is either

- **verified** — followed by a `file:line` citation into `hi/`, or a measured pack-wide count,
  meaning the pack demonstrably does this today; or
- marked **`[recorded ruling]`** — a maintainer or cycle decision the pack cannot show, because it
  is a process rule, a tooling trap, or a negative finding. These are preserved as rulings, not
  invented.

Where the pack **contradicts** a rule in a small number of places, the rule stands and the
exceptions are logged in §7 *Known pack residuals* — documented, not silently normalized.

**Why the mechanical rules are hard rules.** The in-app docs search is a literal, case-insensitive
substring scan with no normalization, stemming, or folding —
`packages/server/src/routes/docs.routes.ts:557-596` (`const needle = query.toLowerCase()`,
`line.toLowerCase().indexOf(needle)`). For Devanagari that means फ़ाइल and फाइल are simply
different strings, a stray ZWNJ is an unmatchable byte, and a Devanagari numeral never answers a
search for `7860`. Spelling discipline here is a search-correctness requirement, not a style
preference.

Line numbers refer to the pack as shipped at `docs-i18n` commit `43eef09e2`. Re-verify after any
pack edit.

---

## 1. Register & address

| Rule | Detail | Evidence |
|---|---|---|
| **आप only** | Second-person address is always **आप**. `तुम` and `तू` are banned for reader address. | आप ×1,600 pack-wide; `तुम` **0×**; the 12 `तू` strings are all substrings of बातूनी / तूफ़ान (`conversation/schedules.md:14`, `game/map-time-weather.md:79`), **0** pronoun uses |
| **करें-style imperatives** | Instructions use the आप-imperative: `करें`, `खोलें`, `चुनें`, `सेट करें`, `चलाएँ`, `देखें`. The `कीजिए/कीजिये` register is banned outright. | `करें` ×2,042, `खोलें` ×469, `चलाएँ`, `देखें`; `कीजिए` **0×**, `कीजिये` **0×**; `CONFIGURATION.md:31`, `installation/containers.md:24` |
| **करो/तुम survive only inside quoted in-fiction speech** | The two `करो` forms in the pack are example utterances a *user types to a character*, not reader address. Do not generalize. | `game/getting-started.md:141` (`"…हल्का मत करो"`), `home/professor-mari.md:164` |
| **Modern technical Hindi, Google/Microsoft register** | Everyday vocabulary with Devanagari loanwords. **शुद्ध / Sanskritized purisms are banned.** | `संगणक` **0×**. Measured splits: इस्तेमाल 794 vs उपयोग 2 / प्रयोग 1; अगर 307 vs यदि **0**; हर 1,593 vs प्रत्येक **0**; ज़रूरी 215 vs आवश्यक **0**; मदद 109 vs सहायता **0**; कोशिश 59 vs प्रयास **0**; जवाब 413 vs उत्तर 2; सिर्फ़ 789 vs केवल 24 |
| **No reader gendering** | Never make a verb or participle agree with the reader's gender. The polite plural आप takes `-ते हैं` and is neutral by construction; where a participle must agree it agrees with the **object**, not the reader. | `आप चाहते हैं` ×2 and **0** feminine reader forms (`आप चाहती`, `आप कर सकती`, `आप देखेंगी` all **0×**); `आपने सेट किया` / `आपने टाइप की` agree with the object |
| **Devanagari loanwords, not calques** | Loan the technical noun (`फ़ाइल`, `सर्वर`, `प्रॉम्प्ट`, `लोरबुक`, `कनेक्शन`) rather than coining a Hindi equivalent. | `CONFIGURATION.md:3`; see §3 |
| **`यानी` is the plain-language gloss connector** | Jargon gets a one-time inline definition introduced by `यानी` (or a parenthetical), then runs bare. | ×303 pack-wide; `CONFIGURATION.md:3` (`एनवायरनमेंट वेरिएबल यानी वह सेटिंग जो…`), `game/hud-widgets.md:3` (`HUD यानी heads-up display…`), `chats/slash-commands.md:3`, `prompts/macros.md:3` |
| **The app locale `hi.json` is NOT the register authority** | `packages/client/src/localization/locales/hi.json` uses a markedly more Sanskritized register than the docs pack and must never be copied from. | `hi.json` ships `उपयोग`, `यदि`, `त्रुटि`, `नियंत्रण`, `सामग्री`, `सूचना`, `दृश्य`, `सहेजा गया`, and translates the mode names (`बातचीत`, `रोलप्ले`, `गेम`). The pack ships `इस्तेमाल` (×794), `अगर` (×307), `एरर` (×77, `त्रुटि` **0×**), `कंट्रोल` (×234 vs `नियंत्रण` ×8), `नोटिफ़िकेशन` (×22 vs `सूचना` ×4), `सेव` (×676 vs `सहेज` ×1), and keeps the mode names in Latin |

---

## 2. Product, feature & mode names

**The frozen-name rule.** Product, mode, agent and feature names **stay in Latin script**. A
Devanagari transliteration of a frozen name splits the literal-substring search index and is a
defect, not a synonym (PR #4471).

Measured: `Roleplay` 462 vs `रोलप्ले` 19 (all generic-sense, see below) · `Conversation` 465 vs
`कन्वर्सेशन` 2 — one inside a label gloss (`appearance/chat-backgrounds.md:15`,
`**Conversation Theme** (कन्वर्सेशन थीम)`), one inside a code-identifier gloss
(`development/code-cleanup-audit.md:237`) · `Game Mode` 266 vs `गेम मोड` 1, inside a label gloss
(`game/ltx-2-3-storyboards.md:3`) · `Noodle` 202, `नूडल` **0×** · `Professor Mari` 88,
`प्रोफ़ेसर` **0×**.

**The spaced-postposition rule.** Because the name cannot inflect, the Hindi postposition follows
it as a **separate word**, never hyphenated and never attached:

| Do | Never |
|---|---|
| `Marinara Engine में` | `Marinara-में`, `Marinaraमें` |
| `Android पर`, `Termux पर`, `Docker पर` | `Androidपर` |
| `Support Diagnostics की कॉपी` | any inflected/attached form |
| `Marinara तक पहुँच` | — |

Verified: **1,034** spaced `frozen name + postposition` constructions across **98** distinct
name+postposition pairs — `Marinara को` ×72, `Marinara के` ×70, `Game Mode में` ×60, `Marinara में`
×54, `Marinara Engine की` ×52 … The locative subset alone is 51 (`Marinara तक` ×11, `Android पर`
×9, `Linux पर` ×5, `Windows पर` ×4, `Docker पर` ×4, `Noodle पर` ×4 …). Against that: **0**
hyphen-attached postpositions and **0** occurrences of a Devanagari character immediately followed
by a Latin letter, pack-wide. The rule is not a handful of special cases — it is how the pack
inflects every frozen name, a thousand times over.

**Exception — the danda attaches directly.** A sentence ending on a Latin token takes `।` with
**no** intervening space (131 instances, e.g. `…Marinara Engine।`). This is the one place Latin and
Devanagari touch.

**The activity/mode sense split.** The *frozen mode name* is Latin; the *generic activity* is
Devanagari:

- `- **Conversation**: बिना रोलप्ले वाली सीधी AI चैट` — `home/welcome.md:36`
- `डाइस वाले व्यवस्थित रोलप्लेइंग गेम के लिए…` — `roleplay/getting-started.md:15`
- `बातचीत` (×22) likewise means *talking*, never the `Conversation` mode.

**What stays English (never translated, never transliterated):**

| Class | Members (as they appear) |
|---|---|
| Product & shell | `Marinara`, `Marinara Engine`, `Noodle`, `Professor Mari`, `Termux`, `Docker`, `Android`, `Windows`, `Linux`, `Node`, `Tailscale`, `SillyTavern`, `ComfyUI`, `Spotify`, `Home Assistant`, `Discord` |
| Chat modes | `Conversation`, `Roleplay`, `Game Mode` (and bare `Game`) |
| Agents & packages | `World Maps`, `Storyboard`, `Illustrator`, `Music DJ`, `Character Tracker`, `Local Model`, `Agent Suite`, `Memory Recall` |
| Acronyms | `API`, `JSON`, `CSS`, `HUD`, `GM`, `NPC`, `DM`, `OOC`, `GIF`, `PWA`, `CSRF`, `APK`, `RAM`, `LTX` |
| UI controls & panels | every bold label — see §5 |

**Acronyms are expanded once, in a parenthesis or with `यानी`, then run bare:**

- `NPC (नॉन-प्लेयर कैरेक्टर)` — `game/party-and-npcs.md:3` (`NPC` on 37 lines; `एनपीसी` **0×**)
- `HUD यानी heads-up display, गेम स्क्रीन के … छोटे जानकारी-पैनल` — `game/hud-widgets.md:3`
- `APK यानी Android ऐप की इंस्टॉल फ़ाइल` — `installation/android-termux.md:15`
- `रेजेक्स "regular expression" का छोटा रूप है` — `extending/regex-scripts.md:7`

**Articles:** Hindi has none. Do not import English `the`/`a` as `वह`/`एक` unless genuinely
contrastive; the pack writes `कैरेक्टर कार्ड वह फ़ाइल है जो AI कैरेक्टर को परिभाषित करती है`
(`characters/creating-and-editing-characters.md:7`) — the demonstrative is doing definitional work
there, not standing in for an article.

---

## 3. Core terminology

Banned alternates are **defect classes**: a reviewer finding one should treat it as a regression,
not a synonym choice. Two renderings of one concept split the substring-search result set.

**Bans are sense-scoped, and a bare grep will over-report.** A word banned as a rendering of *this
row's* concept is often the pack's correct word for a *different* concept, and the pack uses it
freely there. Before filing a regression, read the sense. Measured, and all legitimate:

| Word | Banned as | But is the pack's word for | Count |
|---|---|---|---|
| संकेत | prompt | cue / hint / indicator (`[whispering]` voice cues, typing indicator, drop hint) | 20 |
| संवाद | chat | dialogue (`**Dialogue Examples**`, `**Color Dialogues**`, spoken lines) | 13 |
| बॉट | agent | bot (table-game bot, `Discord बॉट`, "the bot that replies") | 8 |
| व्यक्तित्व | persona | personality (the `**Personality**` card field) | 5 |
| स्टार्टर | launcher | starter set (`साथ आने वाला स्टार्टर सेट`, `game/game-assets.md:17`) | 5 |
| विस्तार | extension | expansion (`AI मैप ड्राफ़्ट और विस्तार`), and `विस्तार से` = in detail | 9 |
| प्लगइन | extension | a third-party plugin outside Marinara (Vite, Fastify, Termux plugin apps) | 4 |
| झलक | snapshot | preview / show-through | 5 |
| पड़ाव | checkpoint | milestone, waypoint | 3 |
| वर्णन · कथन | narration | the verb *to describe*; `कहानी-कथन` = storytelling | 4 · 1 |
| दृश्य | scene | *visual* as an adjective (`खास दृश्य फ़रमाइशों`) | 2 |

Two more are pure substring artifacts and never appear as words at all: `कोष` (×11, always
`कोष्ठक` = bracket) and `संबंध` (×15, almost always `संबंधित`/`असंबंधित` = related — exactly **1**
bare use, `appearance/appearance-settings.md:30`). Tokenize before you count.

| English term | This pack's term | Banned alternates | Evidence |
|---|---|---|---|
| prompt | **प्रॉम्प्ट** | संकेत, निर्देश-पाठ, सूचक | `prompts/presets.md:3`; `CONFIGURATION.md:33` |
| token | **टोकन** | शब्दखंड, इकाई | `lorebooks/token-budgets.md:1`, `:5` |
| token budget | **टोकन बजट** | टोकन सीमा (bare), टोकन कोटा | `lorebooks/token-budgets.md:1`; `agents/built-in-agents.md:200` |
| preset | **प्रीसेट** | पूर्व-निर्धारित सेटिंग, पूर्वनिर्धारण | `prompts/presets.md:3` |
| lorebook | **लोरबुक** (fem.) | विश्वकोश, ज्ञानकोश, लोर-पुस्तक | `lorebooks/overview.md:3`; `FAQ.md` |
| lorebook entry | **एंट्री** (fem.) | प्रविष्टि, लेख | `lorebooks/entries.md`; `lorebooks/token-budgets.md:1` |
| character | **कैरेक्टर** | पात्र, किरदार | कैरेक्टर ×1,315; किरदार **0×**; पात्र ×2 (residual, §7) — `characters/creating-and-editing-characters.md:7` |
| character card | **कैरेक्टर कार्ड** | पात्र-कार्ड, चरित्र कार्ड | `characters/creating-and-editing-characters.md:7`; `lorebooks/linking-to-characters.md:9` |
| persona | **पर्सोना** | उपयोगकर्ता प्रोफ़ाइल, व्यक्तित्व | `characters/personas.md:1` |
| chat | **चैट** (fem.) | वार्तालाप, संवाद, बातचीत (that word means *talking*) | चैट ×1,934; वार्तालाप **0×** — `chats/managing-chats.md:3` |
| message | **संदेश** | **मैसेज** as the bare count noun (banned) | संदेश ×816 vs मैसेज ×23. The 23 break down as मैसेजिंग ×15 · `डायरेक्ट मैसेज`/`डायरेक्ट-मैसेज` ×5 · `सैंडबॉक्स मैसेज`/`रनटाइम मैसेज` ×2 (`extending/writing-personal-extensions.md:227`, `:252`) · **1 bare verbal use**, `किसी दोस्त को मैसेज करते हैं` (`conversation/getting-started.md:9`) — `chats/messages.md:1`; `conversation/schedules.md:7` |
| messaging (the app genre) | **मैसेजिंग** | संदेशन | `conversation/getting-started.md:3`; `roleplay/scenes.md:7` |
| branch (chat) | **ब्रांच** (fem.) | शाखा — but **फ़ोर्क is the verb**, not a banned word | ब्रांच ×169. `फ़ोर्क` ×11 is the pack's word for the *fork action* and for a git fork (`चैट … पर फ़ोर्क हुआ`, `chats/branches.md:13`; `सीन की ब्रांच फ़ोर्क होती हैं`, `roleplay/scenes.md:78`; `अपने फ़ोर्क की एक अलग ब्रांच`, `development/localization.md:89`). Never use it as the branch *noun*. शाखा ×1, a residual (§7-F) — `chats/branches.md:3` |
| agent | **एजेंट** | सहायक, बॉट, असिस्टेंट | एजेंट ×733. `असिस्टेंट` ×36 is **not** reserved for Professor Mari: its dominant pack sense is the **assistant message role** (`हर 8 यूज़र और असिस्टेंट संदेशों पर`, `agents/built-in-agents.md:45`; `असिस्टेंट के जवाब`, `असिस्टेंट स्वाइप`), plus generic `AI असिस्टेंट` (`appearance/card-css-theming.md:524`) and Professor Mari's own epithet `बिल्ट-इन असिस्टेंट` (`home/professor-mari.md:1`). What is banned is असिस्टेंट as a rendering of *agent* — `agents/agents-overview.md:1` |
| capability (an agent declares) | **क्षमता** | योग्यता, सामर्थ्य | `CONFIGURATION.md:33` |
| permission — **OS / browser prompt** | **अनुमति** | परमिशन, इजाज़त | `installation/android-termux.md:21` (`**Run commands in Termux environment** अनुमति दें`), `TROUBLESHOOTING.md:290`, `:291`, `:332`, `conversation/calls.md:235` (microphone) |
| permission — **Marinara-level capability grant** | **परमिशन** | अनुमति, इजाज़त | परमिशन ×33 — `CONFIGURATION.md:33`; `agents/built-in-agents.md:202` (`` `agent-runtime`, `chat-read` … परमिशन ``); `extending/personal-extensions.md:130`; `development/personal-extensions.md:23`. Two shipped lines use अनुमति for this sense instead — a residual, §7-F |
| permission — **an OS/filesystem permission *error*** | **परमिशन एरर** | अनुमति एरर | `TROUBLESHOOTING.md:369` (Docker/Podman volume); `installation/containers.md:234`; `home/professor-mari.md:175` |
| "is allowed to" (predicate, allowlists/CORS) | **इजाज़त** (verbal, never a countable noun) | — | `CONFIGURATION.md:127`, `:138`, `:281`; `REMOTE_ACCESS.md:217` |
| connection | **कनेक्शन** | संबंध, जुड़ाव | `connections/connecting-to-a-provider.md:3` |
| provider | **प्रोवाइडर** | सेवा-प्रदाता, आपूर्तिकर्ता | `connections/providers-reference.md:3` |
| API key | **API कुंजी** | API की, चाबी | कुंजी ×202 — `connections/connecting-to-a-provider.md:3`; `CONFIGURATION.md:154` |
| launcher | **लॉन्चर** | प्रक्षेपक, स्टार्टर, आरंभक | लॉन्चर ×92 — `TROUBLESHOOTING.md:22`, `:314`, `:324`; `CONFIGURATION.md:274` |
| apply an update | **अपडेट लागू करना** | अपडेट चढ़ाना, अपडेट इंस्टॉल करना (for the in-app *Apply* action) | `CONFIGURATION.md:221`, `:237`, `:238` |
| release channel | **रिलीज़ चैनल** | विमोचन चैनल, रिलीज़ शाखा | `CONFIGURATION.md:237`; `installation/macos-linux.md:231`; `installation/windows.md:201` |
| channel (Discord) | **चैनल** | माध्यम | `integrations/discord-mirror.md:7` |
| checkout (working tree) | **चेकआउट** | कार्य-प्रति, निकासी | `installation/containers.md:24`; `TROUBLESHOOTING.md:39`; `CONFIGURATION.md:238` |
| repository | **रिपॉज़िटरी** | भंडार, कोष | `CONFIGURATION.md:35`, `:37`; `installation/containers.md:24` |
| wake lock | **`wake lock`** — left in English, **unbolded, unbackticked** | वेक लॉक, जागृति-लॉक, निद्रा-रोक | `TROUBLESHOOTING.md:324` (`लॉन्चर Android wake lock माँगता है`), `:330`; वेक लॉक **0×** |
| `termux-wake-lock` / `termux-wake-unlock` / `termux-tools` | byte-exact in backticks | any transliteration | `TROUBLESHOOTING.md:326` |
| battery optimization | **बैटरी ऑप्टिमाइज़ेशन** | बैटरी अनुकूलन, ऊर्जा बचत | `TROUBLESHOOTING.md:326` (`बैटरी ऑप्टिमाइज़ेशन हटाएँ`), `:332` (`…से छूट दें`) |
| background activity / run in background | **बैकग्राउंड में चलना** — the OS allowance is `बैकग्राउंड में चलने की अनुमति` | पृष्ठभूमि, बैकग्राउंड परमिशन | `TROUBLESHOOTING.md:326`, `:332`; `TROUBLESHOOTING.md:80` |
| foreground | **फ़ोरग्राउंड** — chosen for symmetry with the pack's `बैकग्राउंड` | अग्रभूमि | `TROUBLESHOOTING.md:328` (heading), `:332` |
| freeze (cached-app freezer) | **फ़्रीज़** (bold for emphasis, not as a label) | जमना, हिमीकरण | `TROUBLESHOOTING.md:330`; फ़्रीज़ ×26 |
| memory (RAM sense) | **मेमोरी** (fem.) | स्मृति, रैम-स्मृति, याददाश्त | मेमोरी ×120, स्मृति **0×** — `CONFIGURATION.md:155`; `TROUBLESHOOTING.md:314`; `connections/local-model.md:34` (`मेमोरी (RAM)`) |
| in memory / resident | **मेमोरी में रखना** / **मेमोरी से हटाना** | निवासी, रेज़िडेंट, स्थायी-स्मृति | `CONFIGURATION.md:155` (`कितनी चैट मेमोरी में रख सकता है` … `मेमोरी से हटा दी जाती है … (डिस्क से यह कभी नहीं हटती)`), `:156` |
| memory (a saved recall item) | **याद** / pl. **यादें** | मेमोरी (that is RAM), स्मरण | `agents/built-in-agents.md:153`; `agents/memory.md` |
| Memory Recall (the feature) | **Memory Recall** (Latin) + gloss `(मेमोरी रिकॉल)` on first mention | मेमोरी वापसी | `TROUBLESHOOTING.md:159` |
| least-recently-used | *no coined term* — phrase it as a relative clause | LRU, न्यूनतम-प्रयुक्त | `CONFIGURATION.md:155` (`वह चैट … जो सबसे लंबे समय से इस्तेमाल नहीं हुई`) — see the mirror-cycle note below |
| cache (n. / v.) | **कैश** | संचय, अस्थायी भंडार | कैश ×44 — `TROUBLESHOOTING.md:75`, `:80`; `CONFIGURATION.md:322` |
| backup | **बैकअप** | प्रतिलिपि, सुरक्षा प्रति | बैकअप ×87 — `data/backup-and-restore.md:9`; `CONFIGURATION.md:16` |
| snapshot | **स्नैपशॉट** | झलक, क्षण-चित्र | स्नैपशॉट ×101 — `agents/hierarchical-maps.md:31`; `development/personal-extensions.md:22` |
| checkpoint | **चेकपॉइंट** | जाँच-बिंदु, पड़ाव | `agents/built-in-agents.md:153`; `game/sessions-and-saves.md:84` |
| extension (Marinara add-on) | **एक्सटेंशन** | विस्तार, संवर्धन, प्लगइन | एक्सटेंशन ×122 — `extending/personal-extensions.md:3`; `CONFIGURATION.md:59` |
| store / storage | **स्टोरेज**, verb **सेव करना** | सहेजना, भंडारण | सेव ×676 vs सहेज ×1 (residual, §7) — `data/where-data-is-stored.md:21` |
| data | **डेटा** | आँकड़े (5 residual uses), सामग्री | डेटा ×288 — `CONFIGURATION.md:152` |
| environment variable | **एनवायरनमेंट वेरिएबल** | पर्यावरण चर, परिवेश-चर | `CONFIGURATION.md:3` |
| default (the value) | **डिफ़ॉल्ट** | तयशुदा, पूर्वनिर्धारित — **for the *default* sense only** | डिफ़ॉल्ट ×614 — `CONFIGURATION.md:150` (table header `डिफ़ॉल्ट`). `तयशुदा` ×23 never means *default* in the pack: it is its word for **deterministic** (21 of 23 in `development/hierarchical-locations-prd-v3.md` — `तयशुदा क्रम`, `तयशुदा कटौती`, `ग्राफ़ वैलिडेशन तयशुदा है`), plus *fixed/specified* at `game/getting-started.md:73`, `noodle/settings.md:29`. Keep it for *deterministic*; never write it in a default column |
| timeout | **टाइमआउट** | समय-सीमा (that is a limit, not a timeout) | `CONFIGURATION.md:15`, `:201` |
| allowlist | **अलाउलिस्ट** | श्वेत-सूची, अनुमति-सूची, वाइटलिस्ट | अलाउलिस्ट ×44 — `CONFIGURATION.md:12`, `:110` |
| log (server) | **लॉग**, v. **लॉगिंग** | अभिलेख, पंजी | `TROUBLESHOOTING.md:324`; `CONFIGURATION.md:106`, `:170` |
| process | **प्रोसेस** | प्रक्रिया (reserved for *a procedure*) | प्रोसेस ×44, प्रक्रिया ×13 — `TROUBLESHOOTING.md:324`, `:330`; `development/personal-extensions.md:117` |
| manufacturer (OEM) | **निर्माता** | कंपनी, विनिर्माता | `TROUBLESHOOTING.md:324`, `:326` |
| behavior | **व्यवहार** preferred; `बर्ताव` **not yet settled** | आचरण | व्यवहार ×63 vs बर्ताव ×17 — `CONFIGURATION.md:25`, `:156`. The pack has **not** closed this split: बर्ताव carries the same sense in shipped user-facing guides (`कैरेक्टर … कैसा बर्ताव करे`, `conversation/profiles.md:40`; `एंट्री … कैसा बर्ताव करे`, `lorebooks/entries.md:114`; the heading `रनटाइम और रीस्टार्ट का बर्ताव`, `development/optional-agent-packages.md:139`), and `prompts/generation-parameters.md:152` uses **both in one sentence**. Write व्यवहार in new text; do not mass-rewrite existing बर्ताव as a drive-by — see §7-F |
| macro | **मैक्रो** | बृहद्-आदेश, संक्षेपक | `prompts/macros.md:3` |
| regex / regex script | **रेजेक्स** (with `रेगुलर एक्सप्रेशन` as the one-time expansion) | नियमित अभिव्यक्ति | रेजेक्स ×36 — `extending/regex-scripts.md:7` |
| slash command | **स्लैश कमांड** | तिरछी-रेखा कमांड | `chats/slash-commands.md:3` |
| widget | **विजेट** | घटक, उपकरण | `game/hud-widgets.md:3` |
| tracker | **ट्रैकर** | अनुरेखक, निगरानीकर्ता | `roleplay/hud-and-trackers.md:3` |
| scene | **सीन** | दृश्य | सीन ×346 — `roleplay/scenes.md:1` |
| narration | **नैरेशन** (masc., see §6) | वर्णन, कथन | `game/getting-started.md:56`; `game/storyboard.md:14` |
| embedding | **एम्बेडिंग** | अंतःस्थापन, सन्निवेशन | `lorebooks/semantic-search.md:3` |
| semantic search | **सिमैंटिक सर्च** | अर्थ-आधारित खोज | `lorebooks/semantic-search.md:3` |
| NPC | **NPC** (Latin, undeclined), expanded once as `(नॉन-प्लेयर कैरेक्टर)` | एनपीसी, गैर-खिलाड़ी पात्र | `game/party-and-npcs.md:3`; एनपीसी **0×** |
| party (Game Mode) | **पार्टी** | दल, टोली | `game/party-and-npcs.md:3` |
| dice roll / skill check | **डाइस** / **स्किल चेक** | पासा, कौशल-परीक्षण | `game/dice-and-skill-checks.md:3` |
| gallery | **गैलरी** (fem.) | चित्रशाला | `characters/galleries.md:3` |
| sprite | **स्प्राइट** | आकृति | `characters/sprites.md:1` |
| export / import | **एक्सपोर्ट** / **इंपोर्ट** | निर्यात / आयात | `chats/export-import.md:3` |
| exactly / byte-identical | **हूबहू** | यथावत् | हूबहू ×38 lines — `development/frontend.md:395`; `agents/knowledge-sources.md:14`; `CONFIGURATION.md:144` |
| literal (text taken as-is, not interpreted) | **अक्षरशः** — a *different* word from हूबहू, not a banned alternate | — | अक्षरशः ×9: `अक्षरशः टेक्स्ट` (`prompts/macros.md:7`, `extending/regex-scripts.md:73`), `**Exact Text Model Request**` = `वही अक्षरशः रिक्वेस्ट` (`chats/peek-prompt.md:13`), `अक्षरशः वैल्यू` (`prompts/conditional-prompts.md:128`). `chats/connected-chats.md:57` uses both correctly in one breath: `इन्हें अक्षरशः टेक्स्ट की तरह लिखें … ताकि वह हूबहू दिखे।` हूबहू = *byte-identical to a source*; अक्षरशः = *read literally* |
| user | **यूज़र** (in `यूज़र पर्सोना`, `यूज़र डेटा`) | उपयोगकर्ता | यूज़र ×86, उपयोगकर्ता **0×** — `characters/personas.md:1`; `CONFIGURATION.md:152` |
| app | **ऐप** | एप्लिकेशन, अनुप्रयोग | ऐप ×466, एप्लिकेशन **0×** — `TROUBLESHOOTING.md:75` |

### Default-column vocabulary (`CONFIGURATION.md` tables)

The default column renders word-defaults in Hindi and keeps literal values in backticks. The
`empty` / `unset` distinction is deliberate and must not be collapsed:

| EN default | Pack rendering | Count | Evidence |
|---|---|---|---|
| *empty* (an empty **string** value) | **खाली** | 18 rows | `CONFIGURATION.md:124`, `:125`, `:127`, `:135-138`, `:154`, `:235`, `:244`, `:275`, `:292`, `:296`, `:297`, `:310`, `:317`, `:324`, `:325` |
| *unset* (a set/not-set **flag**) | **सेट नहीं** | exactly 1 row | `CONFIGURATION.md:238` (`UPDATES_APPLY_DISABLED`); the inline form is `(या सेट न होना)` at `:155` |
| *off* | **बंद** | | `CONFIGURATION.md:156` |
| *unlimited* | **`0` (असीमित)** | | `CONFIGURATION.md:155` |
| *automatic* | **अपने-आप** (hyphenated **in the default column only**) | 2 rows | `CONFIGURATION.md:132`, `:133` |
| *built-in defaults* | **बिल्ट-इन डिफ़ॉल्ट** | | `CONFIGURATION.md:131` |

### Terms carried from the 2026-09-01 mirror cycle

Reproduced with the citations they shipped with (`prd-notes-hi.md`):

- **`resident` / `in memory`** — reuse the pack's established **मेमोरी** for the RAM sense; there is
  **no separate "resident" coinage** and none should be invented. `मेमोरी में रखना` carries it.
  (`CONFIGURATION.md:155`; `TROUBLESHOOTING.md:314`; `connections/local-model.md:34`.)
- **`least-recently-used`** — **`[recorded ruling]`** the pack has **no LRU precedent**. The nearest
  candidate, `media/tts-setup.md:142` (`कैश अपनी सबसे पुरानी क्लिप खुद ही हटाता रहता है`), encodes
  *oldest-created*, not *last-used*, and was rejected as unusable. Phrase it as an unambiguous
  relative clause — `वह चैट … जो सबसे लंबे समय से इस्तेमाल नहीं हुई` (`CONFIGURATION.md:155`). A
  later cycle may pin a canonical term; until then do not coin one.
- **`unset` ≠ `empty`** — do not collapse. `खाली` is the empty-string default (18 rows), `सेट नहीं`
  the flag default (1 row). Verified again this cycle; counts above.
- **wake-lock vocabulary** — the Termux section's existing wording was reused verbatim in register
  rather than re-coined: `wake lock` stays English and unbolded, `बैटरी ऑप्टिमाइज़ेशन` and
  `बैकग्राउंड में चलने` are reused from `TROUBLESHOOTING.md:326`. `Termux:API` / `termux-api` were
  dropped with the retired sentence.

---

## 4. Typography & punctuation

| Rule | Detail | Evidence |
|---|---|---|
| **Danda `।` (U+0964) ends every Hindi sentence** | Including **mid-line** sentences. A line-end-anchored check will not see most of them. | 15,316 dandas total; **7,606** of them sit mid-line *counting prose lines only* (table rows excluded — those are counted in the table-cell row below; include them and it is 8,235). **0** instances of a Devanagari character followed by an ASCII full stop outside code fences |
| **No space before the danda** | `…है।`, and after a Latin token `…Marinara Engine।` | 0 space-before-danda; 131 Latin+danda joins |
| **No double danda `॥`** | | **0×** |
| **Fragments take no terminator** | Metadata lines, inline dash-separated enumerations, and label fragments end bare. | Counting blocks that end on a bare Devanagari **letter** (the danda is itself in the Devanagari block — exclude U+0964 or every sentence scores as a fragment): **2** non-bullet prose blocks (`development/hierarchical-locations-prd-v3.md:3`, `:5` — both metadata lines) and **104** bullets; **87** after joining hard-wrapped continuations. Every one inspected is a genuine fragment. Also `:97`; `chats/settings-profiles.md:20` |
| **Bullets: sentence → danda, fragment → bare** | | 2,371 bullets end `।`; 104 end on a bare Devanagari letter (fragments) — `CONFIGURATION.md:11-16` |
| **Table cells: fragment is the norm** | Cells are predominantly noun phrases and take **no** danda; a cell containing a full sentence does. | Of Devanagari-bearing cells, 1,170 end on a bare Devanagari letter vs 457 danda-terminated (1,354 end without a danda once cells closing on `**`, backticks, Latin or digits are included) — `CONFIGURATION.md:124` (bare-ish) vs `:155` (sentences) |
| **Headings never take a danda** | Including FAQ question headings, which keep their `?`. | **0** headings contain `।`; FAQ `##` headings 23/24 end in `?` (the 24th is `मिलती-जुलती गाइड`, `FAQ.md:202`) |
| **Straight ASCII quotes only** | `"…"`. No curly `“ ” ‘ ’`, no guillemets. | curly **0×**, `«»` **0×**; 1,496 straight double quotes — `TROUBLESHOOTING.md:330` (`"Opening chat..."`) |
| **International digits `0-9` only** | Devanagari digits `०-९` never appear: `०७८६०` would not answer a search for `7860`. | Devanagari digits **0×** pack-wide |
| **Western 3-digit grouping** | `8,192`, `16,384`, `1,000,000`, `478,000`. **No** Indian `1,00,000` grouping, no `लाख`/`करोड़`. | 0 Indian-style groupings; `लाख` **0×**, `करोड़` **0×**; `agents/built-in-agents.md:200`, `development/file-storage.md` |
| **Percent** | Numeral + `%` with no space for values; `प्रतिशत` only when the sentence reads as prose. | 65 `N%` vs 13 `प्रतिशत` |
| **NFC, zero ZWJ/ZWNJ** | Decomposed nukta forms and invisible joiners are unmatchable bytes for the substring search. | all 125 files NFC-normalized; U+200C/U+200D **0×**; **0** precomposed nukta codepoints (U+0958-095F) — the pack uses base + U+093C consistently |
| **No non-breaking spaces** | | U+00A0 **0×**, U+202F **0×** |
| **Em dash is rare and spaced** | Prefer a danda-terminated clause. Where an em dash is used it is spaced. | 7 em dashes total, 1 en dash — `TROUBLESHOOTING.md:326`; the 2 unspaced ones at `data/where-data-is-stored.md:21` are a residual (§7) |
| **Menu-path separator is `→` (U+2192)** | Prescribed form — but the pack does **not** yet follow it. `→` accounts for only **46** of the 107 menu paths; the other **61** use ASCII separators and are a live residual (§7-G), not a licence. Write `→` in new text. | `→`: `CONFIGURATION.md:31`, `agents/custom-agents.md:205` · ASCII residuals: `TROUBLESHOOTING.md:102`, `game/storyboard.md:62`, `UPGRADING.md:162` |
| **Ellipsis inside verbatim UI strings is byte-exact** | Reproduce what the client renders; do not normalize. | `TROUBLESHOOTING.md:330` (`"Opening chat..."`, three ASCII periods) |
| **Code fences, paths, URLs and link targets stay byte-identical to `en/`** | | 125/125 files: **0** code-fence mismatches against `docs/` |

---

## 5. UI labels & glosses

**The byte-exact rule.** The `hi` app locale (`packages/client/src/localization/locales/hi.json`)
covers **131 of 9,122** English UI keys — **1.4%**. Practically the whole interface renders **in
English** for a Hindi reader, and the docs pack ships independently of the reader's UI-language
setting. A translated control name in the docs would therefore match nothing on screen.

So: **UI control names stay in English, bold, byte-exact as rendered.**

Verified: of **6,356** bold Latin labels in the pack (6,222 counting only Title-case-initial spans),
**6,299 appear verbatim in the English counterpart file**. The **57 exceptions span 41 (file, label)
pairs**, and they are two different problems:

- **12 pairs / 15 occurrences** are English-source drift — EN renamed or dropped the control since
  the mirror. Not translation defects; enumerated at §7-E.
- **The remaining 29 pairs / 42 occurrences are hi-side over-bolding**: the pack bolds a control the
  English source mentions unbolded or not at all (`**Send**` ×5 in `chats/guided-and-impersonate.md`,
  `**Danger Zone**` ×3 and `**Extensions**` ×3 in `development/personal-extensions.md`,
  `**Gallery**` ×3 in `game/ltx-2-3-storyboards.md`, `**Presets**`, `**Share**`, `**Goals**`,
  `**Impersonate**`, `**Sparkles**` …). That invents a label, which is exactly what the byte-exact
  rule forbids. Logged at §7-H.

### Pattern A — navigational / feature controls: bold EN + one-time parenthetical gloss

The gloss is **Devanagari in parentheses**, given **once per document** on first mention; every
later mention in that document runs bare.

```
इस गाइड में Marinara Engine के प्रॉम्प्ट प्रीसेट के बारे में बताया गया है। … **Preset Editor** (प्रीसेट एडिटर) में इसे कैसे बनाते हैं …
```
— `prompts/presets.md:3`

Verified gloss-once behaviour: of the **45** files using the bold `**Chat Settings**`, **44 gloss it
at least once** and run bare thereafter. Two miss the *first-mention* placement (§7-D): `FAQ.md`
never glosses the bold label at all — its only gloss is on an unbolded mention at `FAQ.md:61` — and
`prompts/presets.md` glosses at its second bold mention (`:141`), not its first (`:138`). Pack-wide,
**562 of 6,356** bold labels carry a Devanagari parenthetical gloss (≈9%) — glosses are for the
*first* navigational mention, not every mention.

| Label | Gloss | Where |
|---|---|---|
| `**Settings**` | (सेटिंग्स) | `extending/personal-extensions.md:3` — 53 glossed instances |
| `**Chat Settings**` | (चैट सेटिंग्स) | 43 glossed instances |
| `**Agents**` | (एजेंट) | `development/optional-agent-packages.md:167` |
| `**Connections**` | (कनेक्शन) | 24 glossed instances |
| `**Lorebooks**` | (लोरबुक) | `lorebooks/overview.md:3` |
| `**Preset Editor**` | (प्रीसेट एडिटर) | `prompts/presets.md:3` |
| `**Persona Editor**` | (पर्सोना एडिटर) | `conversation/profiles.md:12`; `media/animated-expressions.md:32` |
| `**Character Editor**` | (कैरेक्टर एडिटर) | `appearance/card-css-theming.md:21`; `characters/galleries.md:7` |
| `**Memory Recall**` | (मेमोरी रिकॉल) | `TROUBLESHOOTING.md:159` |
| `**Personal Extensions**` | (पर्सनल एक्सटेंशन) | `extending/personal-extensions.md:3` |
| `**Download Backup**` | (बैकअप डाउनलोड) | `data/backup-and-restore.md:9` |
| `**Game Mode**` | (गेम मोड) | `game/ltx-2-3-storyboards.md:3` |
| `**Conversation Theme**` | (कन्वर्सेशन थीम) | `appearance/chat-backgrounds.md:15` |

Gloss style: noun phrase for nouns, आप-imperative for verbs (`**Agent Organizer** (एजेंट ऑर्गनाइज़र)`), no terminal punctuation inside the parentheses.

### Arrow paths are glossed **whole**

A menu path's gloss covers **every segment**, mirroring the `→` chain:

```
**Settings → Advanced → Danger Zone** (सेटिंग्स → एडवांस्ड → डेंजर ज़ोन)
```
— `CONFIGURATION.md:31`; likewise `**Agents → Agent Organizer** (एजेंट → एजेंट ऑर्गनाइज़र)`
(`CONFIGURATION.md:20`).

A gloss covering only the first segment is a defect — two shipped instances are logged at §7-C.
The gloss must also mirror the separator the label uses; `appearance/appearance-settings.md:3`
(`**Settings -> Appearance** (सेटिंग्स -> अपीयरेंस)`) and `development/localization.md:9` carry an
ASCII separator into the Devanagari gloss, which §7-G covers.

### Pattern B — status and error strings: bold EN, **no gloss**

Strings the app *emits* carry no parenthetical gloss; the surrounding Hindi sentence explains them.

- `**Server unreachable**`, `**Unreachable (request timed out)**` — `TROUBLESHOOTING.md:330`
- `**Save blocked: missing CSRF header**`, `**Save blocked: cross-site…**` — `TROUBLESHOOTING.md:114`
- `**Waiting for vector**` — `TROUBLESHOOTING.md:163`
- Emphasis bold on a Hindi word is *not* a label: `**फ़्रीज़**` at `TROUBLESHOOTING.md:330`.

### Pattern C — long verbatim strings: straight double quotes, unbolded, unglossed

- `"Opening chat..."` — `TROUBLESHOOTING.md:330`. `hi` is **not** one of the two locales (ko,
  zh-Hans) that translate this string.
- `"Timeline refreshes may include recent messages from this chat…"` — `noodle/settings.md:195`
- `"currently dnd (At the office)"` — `noodle/settings.md:195`

### Unbolded feature names with no pack precedent

Stay Latin, with a spaced postposition: `Support Diagnostics की कॉपी` — `TROUBLESHOOTING.md:330`.
Do not invent a bold label the English source does not bold.

### Table cells may leave a path unglossed

Inside a `CONFIGURATION.md` variable table the arrow path runs bare —
`दूसरा गेट Settings → Advanced → Danger Zone में खुद चालू करना पड़ता है` (`CONFIGURATION.md:243`) —
while the same path is glossed in prose at `:31`. Cell width, not inconsistency: keep it.

### Never copy a gloss from `hi.json`

**`[recorded ruling]`** The app locale is a different register (§1) and translates mode names. A
gloss must be written in the pack's own register, never pasted from `hi.json`.

---

## 6. Language-specific mechanics

### Nukta policy

**Keep the nukta on ज़ and फ़ only.** Of the Perso-Arabic nukta letters, only these two are written:
`ज़` ×3,013 and `फ़` ×5,909, against `क़` **0×**, `ग़` **0×**, and `ख़` ×2 (both residuals, §7-A).

So: `फ़ाइल` (never `फाइल`), `ज़रूरी` (never `जरूरी`), `सिर्फ़`, `ज़्यादा`, `काफ़ी`, `फ़ोल्डर` —
but `खास` (never `ख़ास`), `सख्त` (never `सख़्त`), `तारीखों` (never `तारीख़ों`).

**`ड़` and `ढ़` are not covered by this rule** — they are obligatory native Devanagari letters, not
optional Perso-Arabic nuktas: `ड़` ×2,057, `ढ़` ×455 (`बड़ा`, `जोड़ने`, `पढ़ें`, `बढ़ानी`).

**Encoding:** nukta is always the combining U+093C after the base letter. Precomposed U+0958-095F
codepoints appear **0×** and must never be introduced — NFC does not unify them, so they would be
invisible to search.

### Grammatical gender of loanwords

Derived from the pack by adjective and verb agreement (`नया/नई`, `पूरा/पूरी`, `होता है/होती है`).
Getting this wrong produces reader-visible agreement errors, so treat the list as normative.

| Feminine | Masculine |
|---|---|
| चैट, फ़ाइल, एंट्री, ब्रांच, लोरबुक, इमेज, स्क्रिप्ट, लिस्ट, गाइड, कुंजी, मेमोरी, कॉपी, वैल्यू, विंडो, थीम, फ़ील्ड, एरर, सेटिंग, गैलरी, हिस्ट्री, रिपॉज़िटरी, इंस्टॉलेशन, डिवाइस, मैक्रो | प्रॉम्प्ट, टोकन, प्रीसेट, कार्ड, संदेश, एजेंट, कनेक्शन, सर्वर, फ़ोल्डर, बैकअप, कैश, स्नैपशॉट, पर्सोना, **नैरेशन**, सीन, मॉडल, अपडेट, वर्ज़न, चेकपॉइंट, पैकेज, टेम्पलेट, प्रोवाइडर, विजेट, लॉग, टैब, पैनल, बटन, ऐप, प्रोसेस, लॉन्चर |

Measured signal: 92 feminine vs 5 masculine attributive adjectives on `चैट`, 25 vs 1 on `फ़ाइल`,
20 vs 1 on `एंट्री` and on `ब्रांच`, 26 vs 3 on `इमेज`; 19 vs 4 masculine on `संदेश`, 12 vs 0 on
`मॉडल`, 18 vs 0 on `वर्ज़न`, 46 masculine verb agreements vs 0 feminine on `बटन`.

Sample evidence: `नई चैट` (`chats/managing-chats.md:19`) / `चैट … हटा दी जाती है`
(`CONFIGURATION.md:155`) · `नई एंट्री` (`agents/approvals-and-agent-suite.md:7`), `एंट्री … जुड़ती
है` (`characters/creating-and-editing-characters.md:151`) · `पूरे बैकअप की ZIP फ़ाइलों`
(`FAQ.md:136`) · `नैरेशन के ऊपर` (`game/combat.md:7`), `GM के नैरेशन से`
(`agents/built-in-agents.md:262`), `नैरेशन को` (`development/optional-agent-packages.md:96`) —
masculine throughout, with **no** feminine counter-instance across all **41** uses (40 lines). The
unified-masculine `नैरेशन` ruling from the lost glossary is confirmed by the pack.

**Unattested — do not assume.** `एक्सटेंशन`, `ट्रैकर` and `स्टोरेज` appear only in oblique or
postpositional positions and carry **zero** agreeing modifiers pack-wide, so the pack cannot settle
their gender; `विजेट` and `मैक्रो` are attested only weakly. Whoever first writes an agreeing form
for one of these sets the precedent — say so in the PR and add the row here.

Method note: `N का` / `N की` is **not** a gender signal for `N` — the postposition agrees with the
*following* noun. Only attributive adjectives (`नया/नई`) and predicate agreement (`होता है/होती है`)
are usable.

### Spacing and compounds

- **Postpositions are separate words** after both Latin names (§2) and Devanagari nouns:
  `Marinara Engine में`, `चैट की सेटिंग्स`.
- **Hindi echo/paired compounds hyphenate:** `मिलती-जुलती` ×126, `समस्या-समाधान` ×24,
  `एक-दूसरे` ×12, `साफ़-सुथरा` ×4, `गिने-चुने` (`CONFIGURATION.md:7`).
- **Loaned English compounds hyphenate:** `बिल्ट-इन` ×88, `थर्ड-पार्टी` ×8, `फ़र्स्ट-पार्टी` ×5,
  `नॉन-प्लेयर` (`game/party-and-npcs.md:3`), `फ़ाइल-स्टोरेज` (`CONFIGURATION.md:153`).
- **`अपने आप` is unhyphenated in prose** (×274). The hyphenated `अपने-आप` is correct **only** as the
  `CONFIGURATION.md` default-column value (`:132`, `:133`) — but that is just **2** of its **21**
  shipped uses. The other **19 are prose** and are a residual (§7-F): `REMOTE_ACCESS.md:127`, `:134`,
  `:136`; `TROUBLESHOOTING.md:294`, `:300`, `:310`; `FAQ.md:37`, `:47`; `installation/android-termux.md:9`,
  `:24`; `CONFIGURATION.md:276`, `:277`; and others.

### Recurring boilerplate headings — one rendering each

| EN | Hindi | Count |
|---|---|---|
| Related guides | **मिलती-जुलती गाइड** | 116 (+1 residual `संबंधित गाइड`, §7-D) |
| Troubleshooting | **समस्या-समाधान** | 21 |
| Before you start | **शुरू करने से पहले** | 11 exact, +1 extended (`## शुरू करने से पहले: एम्बेडिंग सोर्स चुनें`, `lorebooks/semantic-search.md:17`) |
| Quick start | **तुरंत शुरुआत** | 3 |

Across all files whose heading count matches `en/`, **exactly one** English heading has more than
one Hindi rendering — see §7-D. Keep it that way.

### In-fiction and demonstration content is not translated

Example lorebook keys, entry content, and literal-matching demonstrations stay English by design;
translating them destroys the demonstration (`lorebooks/entries.md`). Example *user utterances* may
use in-fiction informal address (§1).

---

## 7. QA checks & known traps

### Tooling traps — read before writing any check

1. **A line-end-anchored danda check is a false pass.** Most Hindi sentences in
   this pack end **mid-line** (7,606 mid-line dandas in prose lines, 8,235 counting table rows). A
   regex anchored with `$` will report a clean pack while missing nearly every sentence. Check
   *sentences*, not lines.
2. **Hard-wrapped source lines make the dual mistake.** Many pack files wrap paragraphs at ~80
   columns (`agents/hierarchical-maps.md`, `FAQ.md`), so "line does not end in `।`" yields **354
   false positives**. Join wrapped continuations before testing the terminator — that drops to
   **87**, all legitimate fragments (mostly enumerated bullet lists in
   `development/hierarchical-locations-prd-v3.md` and `agents/hierarchical-maps.md`).
   **Exclude U+0964 from your "Devanagari" character class when testing terminators** — the danda
   lives inside U+0900–U+097F, so a naive `[ऀ-ॿ]$` test scores every correctly terminated
   sentence as a bare fragment. Use `[ऀ-ॣ०-ॿ]$`.
3. **`[recorded ruling]` `\w` and MSYS `grep` are unsafe for Devanagari.** JavaScript `/\w/u` does not match Devanagari,
   and MSYS `grep -P` / `sed` are byte-oriented, so `-o` output and character classes mis-slice
   multibyte text. Run every Devanagari check through **ripgrep or a Python script reading UTF-8**.
4. **`grep` substring counts over-report nukta pairs.** `सिर्फ` and `सिर्फ़` both "match" 789 times
   because the former is a prefix of the latter. Tokenize before counting; the nukta detector below
   does this correctly.

### Mechanical checks (each catches a real `hi` regression class)

| # | Check | Expected |
|---|---|---|
| 1 | **Nukta-stripped-key detector** — tokenize all Devanagari runs, group by the token with U+093C removed, flag any key with more than one surface form | 4 keys today, of which 2 are legitimate minimal pairs (`मोड`/`मोड़`, `पेड`/`पेड़`) and 2 are defects (§7-A) |
| 2 | Perso-Arabic nuktas other than ज़/फ़ (`क़ ख़ ग़ य़` and precomposed U+0958-095F) | 0 (currently 2 `ख़` — §7-A) |
| 3 | Devanagari digits `०-९` | 0 |
| 4 | ZWJ / ZWNJ (U+200C, U+200D) | 0 |
| 5 | Non-NFC files | 0 |
| 6 | Curly quotes `“ ” ‘ ’`, guillemets | 0 |
| 7 | Non-breaking space U+00A0 / U+202F | 0 |
| 8 | Devanagari character followed by an ASCII `.` (outside code fences) | 0 |
| 9 | Whitespace before `।`; any `॥` | 0 |
| 10 | Danda inside a heading | 0 |
| 11 | FAQ `##` headings not ending in `?` | 1 (`मिलती-जुलती गाइड` — correct) |
| 12 | `तुम` / `तू` / `कीजिए` / `कीजिये` as reader address | 0 |
| 13 | Purism markers: `संगणक`, `यदि`, `प्रत्येक`, `आवश्यक`, `सहायता`, `प्रयास`, `उपयोगकर्ता`, `एप्लिकेशन`, `त्रुटि` | 0 |
| 14 | Devanagari transliterations of frozen names: `नूडल`, `प्रोफ़ेसर`, `मैरिनारा`, `टरमक्स`, `एनपीसी` | 0 |
| 15 | A Devanagari character immediately adjacent to a Latin letter (no space) | 0 |
| 16 | Hyphen-attached postposition after a Latin token (`[A-Za-z]-में` …) | 0 |
| 17 | Bold Latin label not appearing verbatim in the `en/` counterpart file | 0 (currently **57 occurrences / 41 (file, label) pairs** — 12 pairs are EN drift §7-E, 29 are hi-side over-bolding §7-H) |
| 18 | Arrow-path gloss whose segment count ≠ the label's segment count | 0 (currently 2 — §7-C) |
| 19 | An EN heading with more than one Hindi rendering across the pack | 0 (currently 1 — §7-D) |
| 20 | `- [text](target.md)` bullet whose text ≠ the target's H1, where `en/` *does* match | 0 (currently 18 of 452 checked — §7-D) |
| 21 | Bare lowercase English words in unmarked prose (fences, backticks, bold labels, link targets and quoted strings excluded; ≥3 letters) | flag for review; currently 1,143 — §7-B. Definition-sensitive: loosen any exclusion and it climbs fast, so pin the script, not the number |
| 22 | Structural parity vs `en/`: file count, heading count, code fences, link targets | 125/125 files, every one with an EN counterpart; 0 fence mismatches (2 heading + 5 link deltas are EN drift — §7-E) |
| 23 | ASCII menu-path separator: `->` or `>` inside a bold label, or joining two adjacent bold labels | 0 (currently 61 — §7-G) |
| 24 | `अपने-आप` outside the `CONFIGURATION.md` default column | 0 (currently 19 — §7-F) |

Checks 22 and the manifest hashes are the pack-level gates run via
`node scripts/docs-i18n/build-manifest.mjs hi` + `validate-pack.mjs hi` and `pnpm regression:docs`.

### Process rulings preserved from the original cycle

These are pipeline requirements, not text properties, so the pack cannot evidence them:

- **`[recorded ruling]` The nukta-stripped-key detector is a required pipeline step**, not an
  optional lint: PR #4471 states it audited *every Devanagari token pack-wide*. Check 1 above is
  that detector; re-run it on any pack edit, because a single nukta slip silently halves a search
  result set and nothing else in the pipeline notices.
- **`[recorded ruling]` Term-split closure is a whole-pack sweep, not a per-file fix.** The original
  cycle ran a 620-edit consistency sweep that drove transliteration splits to zero across 24 pairs
  and link-text↔H1 mismatches from 267 to 0 (PR #4471). A mirror that fixes one file's spelling
  without re-running the sweep re-opens the split.
- **`[recorded ruling]` The `अनुमति` / `परमिशन` sense split came out of cross-panel reconciliation.**
  Four independent native-reader QA panels read all 124 files end-to-end; the reconciliation pass
  resolved the OS-prompt vs Marinara-capability collision as a recorded ruling (PR #4471). The split
  itself is verified in §3; its provenance is why it is not negotiable in review.

### Known pack residuals

Documented, **not** silently fixed. Each is a real deviation from a rule above; fix them in a
deliberate, reviewable change rather than as a drive-by.

**A. Nukta violations (3 instances, rule §6).**

| Location | Shipped | Should be | Caught by |
|---|---|---|---|
| `integrations/haptic-feedback.md:80` | `सख़्त` | `सख्त` (13 correct uses elsewhere) | checks 1 **and** 2 |
| `agents/hierarchical-maps.md:629` | `काफी` | `काफ़ी` (17 correct uses elsewhere) | check 1 |
| `agents/memory.md:54` | `तारीख़ों` | `तारीखों` | check 2 only — `तारीखों` never co-occurs, so the split-key detector cannot see it |

The first and third add a banned `ख़`; the second drops a required `फ़`. Note that the two checks
are **not** redundant: check 1 finds inconsistency, check 2 finds a banned letter used consistently.

**B. Under-translated / code-mixed regions (rule §1, §3).**

**1,143** bare lowercase English words survive in unmarked prose (check 21's definition), heavily
concentrated:

| File | Count | Note |
|---|---|---|
| `agents/hierarchical-maps.md` | 250 | Worst at `:611-660` (map export/import lore). `Exact entry ID तभी authoritative है जब वह destination lorebook की हो` (`:629`) is Hinglish, not the pack register. Also carries `केवल` ×4 and the `काफी` nukta defect. |
| `noodle/settings.md` | 122 | The NoodleR publishing section `:84-98` keeps `post`, `publish`, `creators`, `toggle`, `default`, `counter`, `reserve` untranslated. |
| `development/file-storage.md` | 90 | Developer-facing; lower priority. |
| `characters/galleries.md` | 67 | **User-facing** — higher priority than its rank suggests. |
| `TROUBLESHOOTING.md` | 66 | **User-facing** — same. |
| `development/frontend.md` | 41 | Developer-facing. |
| `agents/custom-agents.md` | 36 | `:113-114` — `render कर सकता है`, `activation keywords का इंतज़ार`, `error toast`. |

A related register drift: `तथा` ×139 and `केवल` ×24 cluster in `development/` and
`agents/hierarchical-maps.md`; `उत्तर` ×2 and `पात्रों` ×2 in `agents/built-in-agents.md:153`, `:155`
are the only Sanskritized-register lines in a user-facing guide.

**C. Truncated arrow-path glosses (2 instances, rule §5).**

- `agents/custom-agents.md:205` — `**Settings → Advanced → Danger Zone** (सेटिंग्स)`
- `agents/built-in-agents.md:3` — `**Agents → Agent Organizer** (एजेंट → एजेंट ऑर्गनाइज़र)`

Both should gloss the whole path, as `CONFIGURATION.md:31` and `:20` do.

**D. Link-text and heading splits (rule §5, §6).**

- `extending/writing-personal-extensions.md:254` renders *Related guides* as `संबंधित गाइड` against
  116 uses of `मिलती-जुलती गाइड`. (`chats/sending-and-streaming.md:16`, `:127` use `संबंधित गाइड`
  as ordinary prose — those are fine.)
- 18 of 452 "Related guides" bullets have link text that drifts from the target's H1 while the
  English source matches exactly. 15 of them are `AI प्रोवाइडर से कनेक्ट करना` pointing at
  `connections/connecting-to-a-provider.md`, whose H1 is `किसी AI प्रोवाइडर से कनेक्ट करना` — one
  missing `किसी`. The other 3 point at `extending/writing-personal-extensions.md`,
  `extending/personal-extensions.md` and `development/personal-extensions.md`. This degrades search
  ranking; PR #4471 drove this class to zero once and it has drifted back.
- `**Chat Settings**` first-mention gloss: `FAQ.md` never glosses the bold label (only the unbolded
  mention at `:61`), and `prompts/presets.md` glosses at `:141` rather than at its first bold
  mention `:138`. 44 of the 45 files gloss it somewhere.

**E. English-source drift, **not** translation defects (as of 2026-09-01 `staging`).**

This is the 12-pair / 15-occurrence slice of check 17; the other 29 pairs are §7-H.

The pack is behind current `docs/` in a few places; the mirror cycle owns these:

- `FAQ.md` and `prompts/macros.md` each lack one section EN has gained
  (EN's *Lorebook size macro* in `macros.md`, one new FAQ question).
- `media/tts-setup.md` lacks one EN link (`pocket-tts`).
- 12 distinct (file, label) pairs — 15 occurrences — have no verbatim EN counterpart because EN has
  since renamed or dropped the control: `LTX Director Video` (×6 across
  `game/ltx-2-3-storyboards.md`, `development/ltx-director-storyboard.md`, `game/storyboard.md`;
  current EN spells it `LTX Simple Image` and friends), `Subscribers` / `PPV` / `Subscriber access`
  / `Subscriptions include PPV` (`noodle/settings.md`; EN's section is now
  *Subscriptions and post access*), plus `Discard draft`, `Restore portable map lore`,
  `Import a new copy` (`agents/hierarchical-maps.md`), `Game Mode`
  (`appearance/card-css-theming.md`), `Character Tracker` (`characters/personas.md`).

Verify against `docs/` before "fixing" any of these — the correct fix is a mirror, not a retranslation.

**F. Minor style residuals.**

- `अपने-आप` hyphenated in **19** prose places where `अपने आप` is the norm (274). Only 2 of its 21
  uses (`CONFIGURATION.md:132`, `:133`) are the licensed default-column form. Check 24.
- 2 unspaced em dashes at `data/where-data-is-stored.md:21`; the pack's other 5 are spaced.
- `सहेज` ×1 against `सेव` ×676; `आँकड़े` ×5 against `डेटा` ×288; `पात्र` ×2 against `कैरेक्टर` ×1,315;
  `याददाश्त` ×2 (`noodle/settings.md:145`, `:147`) against `मेमोरी` ×120.
- `शाखा` ×1 at `agents/hierarchical-maps.md:652` — an *archived map-tree branch*, not a chat branch,
  but it is still the banned alternate and `ब्रांच` (×169) would read correctly there.
- **`अनुमति` used for a Marinara-level capability grant** in 2 places, against the §3 sense split:
  `development/optional-agent-packages.md:74` (`` `prompt-context` अनुमति वाले पैकेज ``, where
  `agents/built-in-agents.md:267` writes the same permission as `परमिशन`) and
  `extending/personal-extensions.md:11` (`अलग से अनुमति माँगने वाले External Extensions फ़्लो`, where
  the same file writes `परमिशन` at `:118`, `:130`, `:155`).
- **`बर्ताव` ×17 against `व्यवहार` ×63** for *behavior*, with no sense boundary — `prompts/generation-parameters.md:152`
  uses both in one sentence. Not forced this cycle; resolve in a whole-pack sweep, not per file.
- `content` is split between `कंटेंट` (23, mostly `development/`) and `सामग्री` (56) with no clean
  sense boundary. **`[recorded ruling]`** no forced ruling this cycle — flagged for the next
  consistency sweep rather than normalized blind.

**G. Menu-path separator: the pack is majority-ASCII (rule §4).**

The prescribed `→` is the **minority** form. Measured across 107 menu paths:

| Form | Count | Where |
|---|---|---|
| `→` inside a bold label (`**Settings → Advanced → Danger Zone**`) | 45 | `CONFIGURATION.md:20`, `:31`; `agents/custom-agents.md:205` |
| `→` joining two bold labels | 1 | |
| **`>` joining two bold labels** (`**Settings** > **Advanced** > **Admin Access**`) | **28** | `TROUBLESHOOTING.md:102`, `:139`, `:281`, `:425`; `settings/settings-overview.md:42`, `:57`, `:106`, `:138`; `extending/writing-personal-extensions.md:12`, `:14`, `:100`, `:250`; `noodle/settings.md:21`, `:43`, `:84`, `:141`, `:152`; `REMOTE_ACCESS.md:200`; `data/backup-and-restore.md:75`; `home/professor-mari.md:27`; `extending/personal-extensions.md:3`, `:180`, `:182` |
| **`>` inside a bold label** (`**Chat Settings > Agents > Storyboards**`) | **23** | `game/storyboard.md:13`, `:25`, `:62`, `:106`, `:169`, `:280`, `:310`, `:318`; `game/getting-started.md:23`, `:63`; `FAQ.md:175`, `:183`; `TROUBLESHOOTING.md:225`; `development/localization.md:9`, `:124`; `media/scene-video.md:135`; `connections/local-model.md:165`; `game/ltx-2-3-storyboards.md:27` |
| **`->` inside a bold label** | **10** | `UPGRADING.md:162`; `appearance/appearance-settings.md:3`; `appearance/custom-css-themes.md:64`, `:108`; `connections/local-model.md:191`; `data/importing-from-sillytavern.md:68`, `:91`; `development/noodle-internals.md:12`, `:14`, `:38` |

Two consequences a reviewer must not miss. First, `appearance/appearance-settings.md:3` carries the
ASCII form **into the Devanagari gloss** — `**Settings -> Appearance** (सेटिंग्स -> अपीयरेंस)` —
and `development/localization.md:9` does the same with `>`. Second, three separator forms for one
menu path split the literal substring index three ways, which is precisely the failure the §4 rules
exist to prevent. Fix as one sweep (§7 process ruling), not file by file.

ASCII `->` also appears in flow diagrams at `development/chat-resource-drag-drop-plan.md:349-361`,
`development/hierarchical-locations-prd-v3.md:144-147`, `game/ltx-2-3-storyboards.md:11-14` and
`game/storyboard.md:193-196`. Those are pipeline arrows, **not** menu paths — leave them.

**H. Over-bolded labels the English source does not bold (rule §5).**

29 (file, label) pairs / 42 occurrences, distinct from the EN drift at §7-E. The pack bolds a
control that the EN counterpart mentions unbolded or not at all — inventing a label, which the
byte-exact rule forbids. Heaviest: `**Send**` ×5 (`chats/guided-and-impersonate.md`),
`**Danger Zone**` ×3 and `**Extensions**` ×3 (`development/personal-extensions.md`), `**Gallery**`
×3 (`game/ltx-2-3-storyboards.md`), `**Chat Settings**` ×4 (`development/hierarchical-locations-prd-v3.md`)
and ×1 (`CONFIGURATION.md`). Singles include `**Presets**`, `**Share**`, `**Goals**`, `**GM**`,
`**Connection**`, `**Impersonate**`, `**New Draft**`, `**Sparkles**`, `**current story location**`,
`**Game Assets**`, `**Conversation Commands**`, `**Character Editor**`, `**Persona Editor**`,
`**Lorebooks**`, `**Agents**`, `**Settings**`, `**Connections**`, `**Character**`.

Check the EN file before unbolding: some of these are cases where EN *should* bold the control and
the fix belongs upstream in `docs/`, not in the translation.

---

## Change log

| Date | Change |
|---|---|
| 2026-09-01 | **Verification pass against the shipped pack.** Every terminology row re-greped for its prescribed term *and* its banned alternates, and every mechanical claim re-measured. Corrections: the `→` menu-path rule was stated as already-held when the pack is in fact 61-to-46 ASCII (new §7-G, check 23); check 17 was reported as 12 exceptions when it is 57 across 41 pairs (new §7-H); `असिस्टेंट` is the *assistant message role*, not a Professor Mari reservation; `बर्ताव`/`व्यवहार`, `तयशुदा` (= deterministic) and `हूबहू`/`अक्षरशः` were flat bans the pack contradicts, now sense-scoped or logged as unresolved splits; `अपने-आप` is 19-in-prose, not default-column-only; the spaced-postposition count was 54 against a measured 1,034. Added a sense-scoped-ban table so a grep stops producing false regressions, the U+0964-inside-the-Devanagari-block terminator trap, and re-measured counts for `मैसेज`, the boilerplate headings, `नैरेशन`, the fragment/cell definitions and §7-B. Confirmed exactly as shipped: all §1 register splits, the nukta measurements and 4-key split detector, §7-A, §7-C, §7-D's 18 link drifts, §7-E's 12/15, the default-column table, and every typography scan (digits, quotes, ZWJ/ZWNJ, NFC, NBSP, grouping, fences). |
| 2026-09-01 | Second-generation glossary re-derived from the shipped pack, PR #4471, and the 2026-09-01 mirror-cycle notes, after the originals were lost to temp-directory cleanup. Added the measured residual inventory (A–F), the re-derived loanword gender list confirming the unified-masculine `नैरेशन` ruling, the ज़/फ़-only nukta measurement (with `ड़`/`ढ़` explicitly excluded from the rule), the `hi.json` 1.4%-coverage finding behind the byte-exact UI rule, the `अनुमति`/`परमिशन`/`इजाज़त` three-way sense split, and the mid-line-danda and hard-wrap tooling traps. |

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**कैरेक्टर का विवरण**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **स्वभाव**; a ruleset uses **रूलसेट**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **लेजेंडरी एक्शन**; triggered reactions use **रिएक्शन**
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

Use **सहयोगी** for an ally, **नैरेशन** for narration and **प्रोवाइडर** for
provider. Keep one spelling of each; literal code and English UI labels remain
unchanged.

## Decision-model catchup (2026-09-24)

- Decision model: **निर्णय मॉडल**; decision statement: **निर्णय कथन**; activation question: **सक्रियण सवाल**; threshold: **सीमा**. Keep visible UI labels such as **Decision model**, **Activation questions**, and **Decision sidecar** in English with a native gloss at first mention.
- Keep example statements, choice values, macro syntax, code fences, URLs and link fragments byte-identical to English. Translate prose and link text. Preserve the different no-answer defaults for prompt conditions, lorebook activation and agent activation.
- Wound track: **घाव ट्रैक**; ruleset: **नियमसेट**. Capability identifiers and catalog keys stay unchanged.
- **Narration Passthrough** replaces the old **LTX Director Video** formatter label. PocketTTS defaults to the official server; the existing wrapper is still supported.

These are documented catchup choices, not a claim of independent native-reader review.

## Character Editor Voice tab (2026-10-03)

- **Preview** that plays a voice sample is glossed **(सुनें)**. This is the button's shipped string in `ui/hi.json` (`settings.notifications.customSound.actions.preview`), so readers using the Hindi UI can match it on screen. It is plain in-register Hindi, so the register concern behind "Never copy a gloss from `hi.json`" (§5) does not apply. Visual previews keep (प्रीव्यू) (`characters/colors-and-stats.md:13`).
- **Use a voice per character** (हर कैरेक्टर के लिए अलग आवाज़ इस्तेमाल करें) and **Open Text to Speech settings** (टेक्स्ट टू स्पीच सेटिंग्स खोलें) use आप-imperative glosses. The path **Connections → Text to Speech** is glossed whole, as (कनेक्शन → टेक्स्ट टू स्पीच).
- A character's TTS voice is **आवाज़**, not वॉइस. A card with a matching name is **मेल खाते नाम वाला कार्ड**; the card an AU copy came from is its **मूल कार्ड**.

These are translation choices, not a new native-reader review.

## Prompt Block wrapper switch (2026-10-03)

- **Send without wrapper** is glossed **(रैपर के बिना भेजें)**, an आप-imperative per §5 Pattern A. `ui/hi.json` has no string for it. The wrapper around a section is **रैपर**; wrapping stays **लपेटना**/**लिपटना** and **रैप फ़ॉर्मैट**, as in `prompts/presets.md`. The control is a **स्विच**, as EN calls it.

These are translation choices, not a new native-reader review.

## Noodle automatic translation (2026-10-03)

- The **Translation** heading in `noodle/settings.md` is glossed **(अनुवाद)**, as in `integrations/message-translation.md:11`. `chats/chat-settings.md:80` glosses the same label (ट्रांसलेशन); align it in a later sweep.
- "translator defaults" is **अनुवाद के डिफ़ॉल्ट**. Noun **डिफ़ॉल्ट** is masculine (`agents/agents-overview.md:15`, `एक सही डिफ़ॉल्ट पहले से रहता है`), so `सेव किए हुए डिफ़ॉल्ट`.
- **Translate posts automatically** and **Save translator defaults** stay unglossed, like the other bullet labels and buttons in `noodle/settings.md`; the sentence around each explains it. `ui/hi.json` has no string for either. EN's "switch" is **स्विच** and "toggle" is **टॉगल**. Post comments are **कमेंट**, as at `noodle/settings.md:33`.

These are translation choices, not a new native-reader review.

## Professor Mari and Search, Re-scan scenes, interactive onboarding (2026-10-11)

Precedents from the #7382, #7396, #7372 and #7309 sync:

- **Prof. Mari rename.** Prose "Mari" becomes **Professor Mari** wherever EN renamed it, including `Professor Mari चैट`. Bold labels stay as rendered: **Ask Prof. Mari**, **Prof. Mari** (the chat widget style), **Continue with Prof. Mari**, **Same as Prof. Mari**. The sprite path and "Mari स्प्राइट" in `development/code-cleanup-audit.md` keep EN's bare "Mari".
- **Search** (the app-wide `Cmd/Ctrl+K` search) stays Latin as a feature name with a spaced postposition (`Search में`, `Search का गियर`), glossed once per guide as **(ऐप का सर्च बॉक्स)**. Generic searching stays **सर्च**.
- A **quick answer** is **तुरंत जवाब**, after the pack's *Quick start* = **तुरंत शुरुआत**. The heading `## Quick answers in Search` stays English because it names the UI setting, like `## Chat widget style`.
- A **change card** is **बदलाव कार्ड**. A held change is **रोका गया बदलाव**. Lowercase "permissions mode" is a common noun, **परमिशन मोड** (the Marinara-grant sense of परमिशन). A **handoff** is **हैंडऑफ़**, explained once as `कॉन्टेक्स्ट के साथ बात Professor Mari को सौंपना`. A follow-up is **फ़ॉलो-अप**. A pending approval or change is **इंतज़ार कर रही मंज़ूरी** / **इंतज़ार कर रहा बदलाव**; avoid bare बाकी there, which can read as "the other ones".
- New glosses: **Turn on** (चालू करें), **Undo** (वापस लें), **Aware of** (जानकारी में), **Ask Professor Mari from Search** (Search से Professor Mari से पूछें), **Enter sends to Professor Mari** (Enter से Professor Mari को भेजें), **Wait after typing** (टाइप करने के बाद इंतज़ार), **Answer with** (इससे जवाब दें), **Apply** (लागू करें) / **Don't apply** (लागू न करें), **Delete** (डिलीट करें) / **Put back** (वापस रखें), **Retry** (दोबारा कोशिश करें), **Try again** (फिर कोशिश करें), **Quick answers in Search** (Search में तुरंत जवाब), **Copy** (कॉपी करें), **Answer again** (फिर से जवाब दें), **Continue with Prof. Mari** (Prof. Mari के साथ आगे बढ़ें), **Choose a model** (मॉडल चुनें), **Details** (ब्योरा), **Show all** (सब दिखाएँ), **Technical details** (तकनीकी ब्योरा), **Review** (रिव्यू करें), **Show "older messages not sent" note** ("पुराने संदेश नहीं भेजे गए" नोट दिखाएँ). Status strings run unglossed (Pattern B): **Not saved**, **Undo until**, **Undo closed**, **In use**, **Quick answer · Read-only**. In `settings/settings-overview.md` the bullet and table labels stay unglossed, as in the rest of that file. Setting names EN writes unbolded (Ask Professor Mari from Search, Enter sends to Professor Mari, Mini Professor Mari visits) stay Latin and unbolded there.
- New menu paths use `→` with a whole-path gloss even where EN writes `>`, as the 2026-10-09 sync did: `**Settings** → **General** → **Search and Professor Mari settings** → **Open** (सेटिंग्स → जनरल → Search और Professor Mari सेटिंग्स → खोलें)`.
- **Re-scan scenes** (सीन दोबारा स्कैन करें) and **Re-scan** (दोबारा स्कैन करें); the action noun is **री-स्कैन**. "Scene check" is **सीन जाँच**; the old `सीन समाप्ति जाँच` is gone. "Scene starts" is **सीन की शुरुआत**. A scene-break line is **सीन-ब्रेक लाइन**; an out-of-character note is `कहानी से बाहर वाला (OOC) ... नोट`. "Helper model" written unbolded is **सहायक मॉडल**, matching its gloss.
- **Onboarding** is **ऑनबोर्डिंग** (precedent `home/tutorial.md:7`) and is **feminine** (`ऑनबोर्डिंग कार्ड के साथ सेव होती है`). This is the first agreeing form, so it sets the gender. The guide H1 and link text are **इंटरैक्टिव ऑनबोर्डिंग**. A player is **खिलाड़ी**, in the plural where possible so the reader is not gendered. A card author is **कार्ड का लेखक**. Case-sensitivity is phrased `छोटे-बड़े अक्षर का फ़र्क पड़ता है`, as in `prompts/macros.md`. Persona field labels in parentheses (**Description**, **Personality**, **Backstory**, **Appearance**, **Scenario**) run unglossed, as in `characters/personas.md`. **Question (shown to user)** already contains parentheses and takes no gloss. **None** (Stay anonymous) keeps EN's UI hint and adds `यानी अनाम रहें`.
- New glosses in `characters/`: **Onboarding** (ऑनबोर्डिंग), **Interactive onboarding** (इंटरैक्टिव ऑनबोर्डिंग), **How onboarding works** (ऑनबोर्डिंग कैसे काम करती है), **Onboarding Questions** (ऑनबोर्डिंग के सवाल), **Add Question** (सवाल जोड़ें), **Variable Name** (वेरिएबल का नाम), **Options** (विकल्प), **Value** (वैल्यू), **Help text for players** (खिलाड़ियों के लिए मदद-टेक्स्ट), **Allow own answer** (अपना जवाब लिखने दें), **Write your own** (खुद लिखें), **Multi-Select** (एक से ज़्यादा चुनना, from `prompts/preset-variables.md`), **Available variables** (उपलब्ध वेरिएबल), **Rendered preview** (रेंडर किया हुआ प्रीव्यू), **Create your persona** (अपना पर्सोना बनाएँ), **Create persona** (पर्सोना बनाएँ), **Your Persona** (आपका पर्सोना), **Next** (आगे), **Back** (पीछे). Wizard step names such as **Persona & Characters** stay unglossed, as in `chats/group-chats.md`.
- In the personal-extension guides, **Command Center** stays Latin with a one-time gloss (कमांड सेंटर). A contribution is **कंट्रिब्यूशन**, the majority spelling (`development/personal-extensions.md`); the older **कॉन्ट्रिब्यूशन** ×4 in `extending/personal-extensions.md`, `extending/writing-personal-extensions.md` and `development/optional-agent-packages.md` is a split left for a sweep. A revision is **रिविज़न**. "Fails closed" is phrased `फ़ेल हो जाता है और कुछ नहीं चलता`.

These are translation choices, not a new native-reader review.

## DeepSeek provider (2026-10-11)

- The **Medium** reasoning level is glossed **(मध्यम)**, alongside the Z.AI glosses **Low** (कम), **High** (ज़्यादा), **Maximum** (अधिकतम). In `connections/providers-reference.md` the DeepSeek section runs **Reasoning Effort**, **Low**, **High** and **Maximum** bare, because the Z.AI section above already glosses them (gloss once per document, §5). Reused glosses: **Off** (बंद), **Verbosity** (वर्बोसिटी), **Temperature** (टेम्परेचर); **Top K** and **Top P** stay unglossed, as in `prompts/generation-parameters.md`.
- The penalty parameters are **पेनल्टी वाली सेटिंग्स**. A provider that has "retired" a parameter has **उसका सपोर्ट खत्म कर दिया है**.
- A model's thoughts are **सोच**, as in the **View thoughts** (सोच देखें) gloss; "the usual thought display" is **सोच दिखाने का आम तरीका**. A request at a given effort level is **<स्तर> स्तर की रिक्वेस्ट** (`मध्यम स्तर की रिक्वेस्ट`), not a bare `मध्यम रिक्वेस्ट`.

These are translation choices, not a new native-reader review.

## Game HUD sections and Advanced Memory setup (2026-10-14)

Precedents from the #7604 and #7595 sync (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`):

- A UI dialog is **डायलॉग विंडो** wherever quoted dialogue (**डायलॉग**) is nearby, as in both appearance guides. Bare डायलॉग for a named dialog (`**Forget Memory** डायलॉग`) stays as it is.
- The Game panels EN capitalizes without bold, **the Inventory** and **the Journal**, stay Latin and unbolded (`Inventory`, `Journal`), like `Journal` in `game/party-and-npcs.md`. Generic inventory stays **इन्वेंटरी**.
- Combat panels are **लड़ाई के पैनल**, after `game/combat.md`'s लड़ाई. Game logs are **लॉग**, as in the **Logs** (लॉग) gloss. Game choices are **विकल्प**.
- Advanced Memory: older context is **काट दिया जाता है**; memories that can be recalled are **यादें जिन्हें रिकॉल किया जा सकता है**; an excerpt is **अंश**, defined as the recalled scene's **हूबहू संदेश**. "Maximum allowed context" in prose is **अधिकतम कॉन्टेक्स्ट**, matching the label's gloss.

These are translation choices, not a new native-reader review.

## Character recollections (2026-10-14)

Precedents from the #7605 sync (`agents/memory.md`):

- A character recollection is **निजी याद**, plural **निजी यादें** (feminine: `निजी याद … दोबारा लिखी जाती है`). The **Character recollections** switch is glossed **(कैरेक्टर की निजी यादें)**, and the setup sentence's link text uses the same words. EN's "personal recollections" is also **निजी यादें**. Bare याद/यादें stays the word for any recalled memory (§3), so निजी marks a character's own memory. Avoid स्मृति, संस्मरण and a loaned रिकलेक्शन.
- The heading `### Character recollections` stays English because it is also the switch's name, like `## Quick answers in Search`. Its GitHub anchor stays `#character-recollections`, so it needs no `<a id>`.
- The four-word copy check is **नकल की जाँच**. "Copies four words in a row" is `लगातार चार शब्द हूबहू उतारती है`.
- A character's knowledge start is **जानकारी सीमा की शुरुआत**, after the file's **जानकारी सीमा** for a knowledge range. "First person, in their own voice" is `अपनी आवाज़ में "मैं" के रूप में`, with no grammar term (उत्तम पुरुष) and no loan.
- An out-of-date recollection **पुरानी हो जाती है**. "The Helper's room for the scene" is `सीन के लिए सहायक मॉडल के पास मौजूद जगह`. "Generated" is spelled **जेनरेट** (the pack majority: 227 against 41 for जनरेट).
- New gloss **Prepare** (तैयार करें), after **Prepare existing history** (मौजूदा इतिहास तैयार करें). **Writing character recollections** (a progress stage) and **Manually edited** (a badge) are app status strings, so they stay unglossed (Pattern B).

These are translation choices, not a new native-reader review.

## TTS emotion indicators (2026-10-17)

Precedents from the #7763 sync (`media/tts-setup.md`):

- **Roleplay speaker extractor** (Roleplay में बोलने वाले की पहचान)
- **Enable emotion indicators** (भाव के संकेत चालू करें)

These are translation choices, not a new native-reader review.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Mari question card, queued messages, to-do list and Automate active characters (2026-10-31)

- A **question card** under Mari's reply is **सवाल कार्ड**. A message waiting for her is **इंतज़ार कर रहा संदेश**; a held message is **रोका गया संदेश**. Her to-do list is **टू-डू लिस्ट** (लिस्ट, per §6).
- Glosses from the shipped `ui/hi.json` strings: **Send now** (अभी भेजें), **Queue for later** (बाद के लिए कतार में डालें), **Sends when she finishes** (उनके खत्म करने पर भेजा जाएगा), **Plan from before your last message** (आपके आखिरी संदेश से पहले की योजना), **Automate active characters** (सक्रिय कैरेक्टर अपने आप तय करें). **Held** is glossed (रोका गया), the first clause of the shipped `mari.queue.held` tooltip. **2 of 5** is glossed (5 में से 2), the shipped count format.
- **Still working**, **Stop**, **Submit** and **X** run unglossed. In `chats/group-chats.md` the pin, the accent colour and the tracker's name aliases are **पिन**, **Accent Color** and **उपनाम**.

## Connections redesign and HTML artifacts (2026-11-01)

Precedents from the #8464 and #8603 catch-up against Engine `staging` `6d96cf919`:

- An account is **अकाउंट**, masculine (`नया अकाउंट`, `पहला अकाउंट`, `connections/connecting-to-a-provider.md:30`; `बंद किया हुआ अकाउंट`, `:87`). A connection stays **कनेक्शन** and is now defined as `किसी AI सेवा के लिए एक API कुंजी, अकाउंट या एंडपॉइंट` (`FAQ.md:83`, `chats/chat-settings.md:133`). An endpoint is **एंडपॉइंट**, also in the `connections/local-self-hosted.md` table header. Where EN now says "service" instead of "provider", write **सेवा** (`हर कनेक्शन के लिए एक सेवा चुनी जाती है`, `FAQ.md:91`); keep **प्रोवाइडर** where EN still says provider (§3). A step of the **Add account** window is `स्टेप N में` (`connections/local-self-hosted.md:23`).
- A job is **काम**, masculine (`उस काम को करने वाला मॉडल`, `connections/connecting-to-a-provider.md:55`). The box is **Jobs** (काम) and the heading is `## हर काम के लिए मॉडल चुनना`. **Parallel jobs** is glossed (एक साथ चलने वाले काम) and **Max Parallel Agent Jobs** (एक साथ चलने वाले एजेंट काम की अधिकतम संख्या).
- **Main** and **Shuffle** are role names. Gloss each once, as **Main** (मुख्य) and **Shuffle** (शफ़ल), then keep them in Latin script, also in unbolded prose (`बिना Main मॉडल के`, `Shuffle से चैट`) and inside other glosses: **Make … my Main** (… को मेरा Main बनाएँ), **Make it my Main model** (इसे मेरा Main मॉडल बनाएँ), **Follow Main** (Main को फ़ॉलो करें), **Add to Shuffle** (Shuffle में जोड़ें), **Remove from Shuffle** (Shuffle से हटाएँ). The ellipsis follows EN in each file: `...` in `FAQ.md` and `chats/managing-chats.md`, `…` in `connections/connecting-to-a-provider.md`. An unrelated lowercase "main model" stays मुख्य मॉडल (`connections/local-model.md:160`).
- Retired with EN: `रैंडम पूल` and **Quick Connection Switcher** (क्विक कनेक्शन स्विचर) no longer appear in the pack, and `<a id="the-random-pool-and-quick-connection-switcher">` is removed. EN's "your pool" is **पूल** (`आपके पूल में से`, `chats/chat-settings.md:137`). The heading `## Shuffle` stays English so `#shuffle` resolves without an `<a id>`, like `### Character recollections`. The translated headings `## हर काम के लिए मॉडल चुनना`, `## एक चैट के लिए मॉडल चुनना` and `## माँगने पर आर्टिफ़ैक्ट` carry `<a id>` anchors for `choosing-the-model-for-each-job`, `choosing-a-model-for-one-chat` and `artifacts-on-demand`.
- The **Model for** label is the template `Model for {{job}}`, so its gloss is (… के लिए मॉडल). **Model for this chat** is glossed (इस चैट का मॉडल). A picker stays **पिकर**; EN's "Shared connection picker" heading is `### साझा कनेक्शन पिकर` (`development/optional-agent-packages.md:27`). Starred models are **स्टार किए गए मॉडल**, also as the heading.
- **Behind the scenes** (पर्दे के पीछे) and **Pictures & sound** (तस्वीरें और आवाज़) take Hindi strings `ui/hi.json` already ships under other keys (`chat.settingsProfile.builder.group.behind`, `ui.agents.organizer.sections.media.title`), as **Preview** (सुनें) did (2026-10-03). **Main** (मुख्य), **Model for this chat** (इस चैट का मॉडल), **Add** (जोड़ें), **Connect** (कनेक्ट करें) and **Done** (हो गया) also match shipped strings.
- Coined glosses: `ui/hi.json` has no Hindi value yet for these labels (198 of the 1,007 `connections.*` keys at `6d96cf919` are translated). Recheck them, and the **Jobs**, **Shuffle**, **Model for** and Main-related glosses above, when the UI pack ships the keys: **Starred** (स्टार किए गए), **Star** (स्टार करें), **If it fails** (फ़ेल होने पर), **Address** (पता), **Add account** (अकाउंट जोड़ें), **Start chatting** (चैट शुरू करें), **Edit account** (अकाउंट एडिट करें), **Test account** (अकाउंट टेस्ट करें), **Replace key** (कुंजी बदलें), **Move to account…** (अकाउंट में ले जाएँ…), **Open all accounts** (सारे अकाउंट खोलें), **Fold all accounts** (सारे अकाउंट समेटें), **Export all accounts** (सारे अकाउंट एक्सपोर्ट करें), **Search models and accounts** (मॉडल और अकाउंट खोजें), **Search providers** (प्रोवाइडर खोजें), **Add model** (मॉडल जोड़ें), **Edit model** (मॉडल एडिट करें), **Select models** (मॉडल चुनें), **Add image model** (इमेज मॉडल जोड़ें), **Make default for…** (… के लिए डिफ़ॉल्ट बनाएँ), **Group by folder** (फ़ोल्डर के हिसाब से ग्रुप करें), **Show only Off or Needs key** (सिर्फ़ Off या Needs key वाले दिखाएँ), **Change picture** (तस्वीर बदलें), **Image reading** (इमेज पढ़ना), **Omnibar** (ओम्नीबार), **Requests per minute** (हर मिनट की रिक्वेस्ट), **Where do I find my key?** (मेरी कुंजी कहाँ मिलेगी?), **Continue anyway** (फिर भी आगे बढ़ें), **Usage and balance** (उपयोग और बैलेंस), **Show usage** (उपयोग दिखाएँ), **Add a usage-only key** (सिर्फ़ उपयोग वाली कुंजी जोड़ें), **Show the usage meter on the card** (कार्ड पर उपयोग का मीटर दिखाएँ), **Show cost badges** (कीमत के बैज दिखाएँ), **Images, video & voice** (इमेज, वीडियो और आवाज़), **On your computer** (आपके कंप्यूटर पर), **Popular** (लोकप्रिय), **Subscriptions** (सब्सक्रिप्शन), **Save and test** (सेव करें और टेस्ट करें).
- Where `ui/hi.json` still has a pre-redesign string for the same EN label, the gloss follows the current label: **Delete account** (अकाउंट डिलीट करें), not `कनेक्शन डिलीट करें`; **Import account** (अकाउंट इंपोर्ट करें), not `कनेक्शन इंपोर्ट करें`; **Built-in model** (बिल्ट-इन मॉडल), not `लोकल मॉडल`.
- Metered usage is **उपयोग** (`उपयोग पढ़ने की परमिशन`, `उपयोग का मीटर`, `connections/providers-reference.md:100`, `:101`), continuing **Usage only** (केवल उपयोग). This is a sense-scoped exception: "to use" stays इस्तेमाल करना (§1). The older `(केवल उपयोग)` and the new `(सिर्फ़ उपयोग वाली कुंजी जोड़ें)` split केवल/सिर्फ़; align on सिर्फ़ in a later sweep.
- An artifact is **आर्टिफ़ैक्ट**, the pack's existing spelling (18 uses before this cycle). **HTML Artifacts** is glossed (HTML आर्टिफ़ैक्ट), not with `HTML कलाकृतियाँ` from `ui/hi.json` (`roleplay.commands.html.label`): कलाकृति means a work of art and would split the term. "In-world" is `कहानी की दुनिया का` (`chats/slash-commands.md:85`, `roleplay/getting-started.md:120`), and EN's "Artifacts on demand" heading is `## माँगने पर आर्टिफ़ैक्ट`.
- When EN puts its own parenthetical after a label, translate it instead of adding a second gloss: `**Address** (जिसे Base URL भी कहते हैं)` (`connections/local-self-hosted.md:35`, after **Address** (पता) at `:24`) and `**Base URL** (कनेक्शन पर यह **Endpoint** के नाम से दिखता है)` (`media/image-providers.md:9`). When the gloss and EN's parenthetical fall on the same mention, merge them: `**Management token** (प्रबंधन टोकन, अनुशंसित)` (`connections/providers-reference.md:105`); the gloss moved there because EN dropped the earlier mention. **Thinking** (तर्क करना) likewise moved to its new first mention (`connections/decision-models.md:52`).
- Status strings run unglossed (Pattern B): **Needs key**, **Off**, **Follows Main**, **Choose a model**, **Needs an image model**, **Connected**. **Choose a model** is a Jobs-row status here, so it stays bare even though the button of the same name is glossed (मॉडल चुनें) (2026-10-11). Put the verb after a quoted status, in Hindi order: `स्टेप में **No key needed. Marinara uses the login on this computer.** लिखा होता है।` (`connections/subscription-clis.md:47`).

These are translation choices, not a new native-reader review.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Precedents from the #8654 / #8657 catch-up and the profile-builder rewrite (#8646) against Engine `staging` `7450d4e70`:

- Extra words in a sprite name are **शब्द** added after the expression, most important first (`characters/sprites.md`). "Outfit or condition" is **आउटफ़िट या हालत**, a full sprite name is **पूरा नाम**, and a trailing `_01` is **आखिर में लगा नंबर** that marks **एक और रूप**. English never says "facet", so no term is coined for it.
- Rigged is **रिग किया हुआ** (verb **रिग करना**, noun **रिग**), after the file's existing रिग in `agents/avatars.md`. The heading is `## GLB और FBX अवतार: रिग किए हुए मॉडल` under `<a id="glb-and-fbx-avatars-rigged-models">`, and link text is **GLB और FBX अवतार**. A bone is **हड्डी**, feminine (`हड्डियाँ होनी चाहिए`), glossed (बोन) at its first mention in the new section as the file already does for VRM bones. Hips, spine and arms are कूल्हे, रीढ़ and बाँहें.
- A blend shape is **ब्लेंड शेप**; shape keys and morph targets are **शेप कुंजी** (the file's Blender word) and **मॉर्फ़ टारगेट**. An A-pose is **A-पोज़**, after the file's T-पोज़. A 3D app is **3D ऐप**, centimetres are **सेंटीमीटर** and an open jaw is **खुला जबड़ा**.
- Coined glosses, recheck when `ui/hi.json` ships `avatars.setup.kind.glbFbx` and `avatars.glbFbx.import`: **GLB or FBX model** (GLB या FBX मॉडल) and **Import GLB or FBX** (GLB या FBX इंपोर्ट करें), after **VRM model** (VRM मॉडल) and **Import PMX or ZIP** (PMX या ZIP इंपोर्ट करें). **Faces and mouth shapes** keeps (चेहरे और मुँह के आकार) and runs bare in the new section.
- **Embed Media** and **Embed Textures** are FBX exporter options in a third-party app and stay unglossed, like the file's Blender labels. Embedded is **एम्बेड**.
- Profile builder (`chats/settings-profiles.md`): **Tools** (टूल) matches `chat.settingsProfile.builder.slot.tool`. **Clear selection** (चुनाव साफ़ करें) and **None** (कोई नहीं) copy the shipped strings of other keys with the same English (`ui.chat.summarypopover.clearSelection`, `avatars.vrm.expressions.none`). The builder's own `chat.settingsProfile.builder.clear` and `.none` have no Hindi value yet, so recheck them. Checkboxes are **चेकबॉक्स**, a library sidebar is **लाइब्रेरी साइडबार**, and desktop is **डेस्कटॉप**. "Hold Ctrl (Command on macOS)" is `Ctrl (macOS पर Command) दबाकर रखें`, and picking several items is `कई चीज़ें चुनना`. A field is **फ़ील्ड**, feminine per §6 (`मेल खाती फ़ील्ड`, `एक ही चीज़ वाली फ़ील्ड`), although the pack still split वाली/वाले फ़ील्ड 15/13 before this change.

These are translation choices, not a new native-reader review.

## Embedding test, scoped regex in favorite layouts and Termux upgrade (2026-11-02, #8681)

Precedents from the #8681 catch-up against Engine `staging` `db2d6ead7` (`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`, `extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`):

- Renamed connection-editor labels follow the current English UI. **Embedding provider** replaces **Embedding Connection** and, like it, runs unglossed in `lorebooks/semantic-search.md` (`:21`, `:33`, `:84`, `:104`). **Same as this provider** (यही प्रोवाइडर) replaces **Same as this connection** (यही कनेक्शन) (`:33`). **Built-in model** (बिल्ट-इन मॉडल, as in the 2026-11-01 section) replaces **Local Model (sidecar)** (`:39`) and runs bare after that. **Semantic search (embeddings)** replaces **Semantic Search (Embeddings)**, also in the heading `## Semantic search (embeddings) पैनल` (`:55`). `ui/hi.json` still ships the pre-rename *यही कनेक्शन* for `ui.connections.connectioneditor.sameAsThisConnection`, so the gloss follows the current label, as **Delete account** did on 2026-11-01. It is coined; recheck it when the UI pack catches up.
- The connection-editor path is **Advanced** (एडवांस्ड) खोलें, फिर **More** (ज़्यादा) (`lorebooks/semantic-search.md:27`). `connections.editor.section.advanced` and `connections.editor.more` have no Hindi value yet. The glosses take the strings `ui/hi.json` ships for the same English under `settings.tabs.advanced.label` and `navigation.topbar.more`; recheck.
- **Test embedding** (एम्बेडिंग टेस्ट करें) is coined after **Test account** (अकाउंट टेस्ट करें), because `connections.embeddingTest.button` has no value yet (`lorebooks/semantic-search.md:31`). "Embeds a short sample text" is `एक छोटे सैंपल टेक्स्ट की एम्बेडिंग ... बनाता है`, after the file's `संदेशों की एम्बेडिंग ... बनाता है`. The result "1536 dimensions" stays a quoted English string (Pattern C). The returned error is feminine per §6: `प्रोवाइडर से लौटी एरर`.
- Scoped regex: **Use preset default** (प्रीसेट डिफ़ॉल्ट इस्तेमाल करें) is the shipped `ui/hi.json` string for `chat.settings.regex.usePreset` (`chats/chat-settings.md:116`, `extending/regex-scripts.md:152`). **Scoped regex default** keeps (सीमित रेजेक्स का डिफ़ॉल्ट) from `prompts/presets.md:53`, which matches `presets.regex.defaultMode`. In prose the per-chat setting stays Latin and unbolded: `Scoped Regex Scripts मोड`. **मोड** is masculine (`मोड ... नियंत्रित करता है`). A script's own switch is **स्विच** (`यह स्विच स्क्रिप्ट का अपना है`). The favorite layout star is `पसंदीदा लेआउट का स्टार`, and **Reset View** takes (व्यू रीसेट करें) on its first use in `extending/regex-scripts.md`.
- Termux: EN now separates `pkg upgrade` from `pkg update`, so "upgrade" is **अपग्रेड** (`Termux के सारे पैकेज अपग्रेड करती है`, `installation/android-termux.md:38`). This matches the file's existing `अपग्रेड कर देता है` for Node.js. Libraries are **लाइब्रेरी** (`पुरानी Termux लाइब्रेरी`), a configuration file is **कॉन्फ़िगरेशन फ़ाइल**, "does not support" is `सपोर्ट नहीं करता`, and "press Enter" is `Enter दबाएँ` (`home/professor-mari.md:13`). A manual install is `हाथ से किए गए इंस्टॉल`, after the heading `## Termux में हाथ से इंस्टॉल करना`.
- `TROUBLESHOOTING.md`: the new heading is byte-identical to EN, `### Termux: CANNOT LINK EXECUTABLE "node"` (`:30`). It matches the file's `### Termux: ...` pattern, and its slug matches EN's. **Could not verify that this Marinara Android build can safely read your stored data** is a status string and runs unglossed (Pattern B). The verb comes after it in Hindi order: `... **Could not verify ...** दिखाकर रुक सकता है`. **Install / Start Marinara** stays bare, as everywhere else in the file.
- Anchors: the new EN links target headings this pack translates. `<a id="the-per-chat-scoped-regex-scripts-setting"></a>` now precedes `### हर चैट की Scoped Regex Scripts सेटिंग` (`extending/regex-scripts.md:142`), and `<a id="choosing-the-default-profile"></a>` precedes `## डिफ़ॉल्ट प्रोफ़ाइल चुनना` (`chats/settings-profiles.md:102`).
- Found but not fixed, because the EN source of that line did not change: `installation/android-termux.md:82` links `../TROUBLESHOOTING.md#android-localhost-opens-the-login-page-or-returns-401503`, but the translated heading `### Android localhost लॉगिन पेज खोलता है या 401/503 लौटाता है` (`TROUBLESHOOTING.md:415`) has no `<a id>`. Add one in a later sweep.

These are translation choices, not a new native-reader review.

## GPT Image 2.6 and animated GIFs (2026-11-05)

Precedents from the #8872 sync (`media/image-providers.md`, `development/optional-agent-packages.md`):

- **Image quality** (इमेज की गुणवत्ता) and its option **Max** (अधिकतम) take the shipped `ui/hi.json` strings (`ui.connections.connectioneditor.gptImageQuality`, `.imageQualityMax`), so Hindi-UI readers can match the screen, as **Preview** (सुनें) did. Prose "quality" stays **क्वालिटी**.
- A still picture is **स्टिल तस्वीर**, after the pack's स्टिल इमेज / स्टिल कीफ़्रेम. A looping GIF is **लूप होने वाला GIF** (`characters/sprites.md`). Engine error strings stay English in straight quotes (Pattern C).
- **Custom Parameters** (कस्टम पैरामीटर) is now glossed in the new GPT Image 2.6 section, its first mention in `media/image-providers.md`; the fal.ai and SpicyAPI mentions run bare.

These are translation choices, not a new native-reader review.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Custom Request Headers** is glossed (कस्टम रिक्वेस्ट हेडर) at its first mention, step 3 of the new section, and runs bare in the Warning and the Troubleshooting row. Every word is pack register (कस्टम, रिक्वेस्ट, हेडर). It happens to match `ui/hi.json`, but it rests on pack usage, not on the locale (§5). **Video defaults** (वीडियो डिफ़ॉल्ट) and **Test video** (वीडियो टेस्ट करें) reuse `media/scene-video.md`. **API key** (API कुंजी) is glossed at its first bold use in the file.
- The heading is `## पहचान-जाँच वाली प्रॉक्सी इस्तेमाल करें`, under `<a id="use-an-authenticated-proxy"></a>`; both links use it as link text. "Authenticated" follows the same file's `बिना पहचान-जाँच वाले ComfyUI सर्वर` (Troubleshooting LAN row). `लॉगिन प्रॉक्सी` is avoided because `REMOTE_ACCESS.md` uses it for forward-auth proxies.
- A proxy is **प्रॉक्सी**, feminine as elsewhere in the pack (`प्रॉक्सी … माँगती है`, `प्रॉक्सी ने रिक्वेस्ट ठुकरा दी`). "A proxy in front of ComfyUI" is `ComfyUI के आगे लगी प्रॉक्सी`, the counterpart of `REMOTE_ACCESS.md`'s `प्रॉक्सी के पीछे`. A rejected request is **ठुकराना** (`media/image-providers.md`), and "a 401 means" follows `conversation/calls.md` (`401 का मतलब …`). "Sent as-is" is `जैसी है वैसी ही भेजी जाती है`. "Non-secret headers" is `ऐसे अतिरिक्त हेडर जिनमें कोई सीक्रेट नहीं है`. Secrets are **सीक्रेट**, credentials **क्रेडेंशियल** (masculine, as in `अपना निजी localhost क्रेडेंशियल`, `installation/android-termux.md:28`, so `प्रॉक्सी ने क्रेडेंशियल ठुकरा दिए`), an auth scheme **स्कीम** and model listing **मॉडल लिस्ट**.

These are translation choices, not a new native-reader review.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- New glosses (§5 Pattern A): **Chat Settings** (चैट सेटिंग्स); **Apply to** (कहाँ लागू करें) at its first mention in both `media/music.md` and `game/game-assets.md`; **Export Profile** (प्रोफ़ाइल एक्सपोर्ट), as in the `integrations/` guides; **Reinstall** (दोबारा इंस्टॉल करें). `ui/hi.json` has no values for the new keys, so **Apply to** and **Reinstall** are coined; recheck them when the keys ship. **Apply to** also differs from the shipped sprite-layout string `इस पर लागू करें`.
- Left bare, in line with the pack's sparse glossing: the options **This chat** and **All chats (default)**; the buttons **Use default** and **Unlink from**; the folder controls **Choose Folder**, **Music folder on this device** and **Default music folder on this device**; and the statuses **In use:**, **From**, **Default**, **Needs reinstall** and **Not set up** (Pattern B).
- The heading is `### चैट या कैरेक्टर के लिए अलग फ़ोल्डर इस्तेमाल करना`, the `-ना` form of `## अपनी म्यूज़िक फ़ाइलें इस्तेमाल करना`, under `<a id="use-a-different-folder-for-a-chat-or-character"></a>`; the `game/game-assets.md` link uses it as link text.
- Terms: **चैट** (feminine, `ग्रुप चैट कभी … इस्तेमाल नहीं करती`), **कैरेक्टर**, **ब्रांच**, **ग्रुप चैट**, **डिफ़ॉल्ट**, **पथ**, **साउंडट्रैक**, **रनटाइम**, **सेटिंग्स प्रोफ़ाइल**, **चैट एक्सपोर्ट** and **एजेंट एक्सपोर्ट**. A chat plays a folder with **बजाना** (`कोई चैट गलत फ़ोल्डर बजाती है`); playing from a folder is **फ़ोल्डर से म्यूज़िक चलाना**. **Unlink from** is `… वाला बटन`, as `AgentAddSetupFields.tsx` confirms.

These are translation choices, not a new native-reader review.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- Left bare, in line with the pack's sparse glossing and the same files' other tooltips and folder fields: **Add Character**, as in the rows above it; **Open character card** (`ui/hi.json`: `कैरेक्टर कार्ड खोलें`), placed in parentheses after the noun like **Remove from chat** (`सदस्य के नाम (**Open character card**) पर क्लिक करें`); and the per-chat field **Game Assets Music Folder** (`ui/hi.json`: `Game Assets म्यूज़िक फ़ोल्डर`), in the English guide's casing, which is the add-to-chat label; Chat Settings shows the same field under the editor key **Game Assets music folder**, which has the same `ui/hi.json` value. No gloss is coined. **On this device** keeps its existing gloss (इसी डिवाइस पर).
- **Chat Settings** is masculine, as elsewhere in the pack (`**Chat Settings** … खुलता है`), so `**Chat Settings** बंद हो जाता है`. Checked members are `सदस्यों पर टिक लगा होता है`, after `टिक लगाएँ` (`lorebooks/import-export.md`, `game/game-assets.md`). A member's full card is `पूरा कार्ड`.
- "**This chat** also shows" is `**This chat** चुनने पर … भी दिखता है`, because the field appears only when **This chat** is the **Apply to** choice (`ChatSettingsDrawer.tsx`, `AgentAddSetupFields.tsx`). A subfolder is **सबफ़ोल्डर**, as in the file's **On** bullet; it plays in the chat with intransitive **बजना** (`ताकि वह सिर्फ़ इसी चैट में बजे`).
- A private network is **प्राइवेट नेटवर्क**, as in `REMOTE_ACCESS.md`; a voice server is **वॉइस सर्वर**, as in the file's PocketTTS bullet. The prose subject is **TTS**, the file's running term for text to speech.

These are translation choices, not a new native-reader review.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`) and the #8951 section in `development/optional-agent-packages.md`, against Engine `dd85f7b40d`:

- Coined prose terms (not UI labels, so not §5 Pattern A; no `ui/hi.json` string): the **hosts file** is `hosts फ़ाइल`, the word kept Latin and unquoted as in English (`TROUBLESHOOTING.md` writes the path as `/etc/hosts`); a **DNS server** is `DNS सर्वर`, and "asks the DNS servers directly" is `सीधे DNS सर्वर से पूछता है`. The table row's "its host" is `इसका होस्ट`, as in the `MARINARA_SHARED_GPU_HOSTS` row (`लिस्ट वाले होस्ट पर`).
- Short names without a domain are `एक-शब्द वाले नाम जिनमें डोमेन नहीं होता`, after the `TRUSTED_HOSTS` row's `एक-शब्द वाले LAN नाम`; the local network is **लोकल नेटवर्क**. The Termux sentence keeps `$PREFIX/etc/resolv.conf`, `8.8.8.8` and `8.8.4.4` byte-exact; "unless you edit that file" is `जब तक आप वह फ़ाइल एडिट न करें`.
- The inline link to `#outbound-http-proxy` reads `बाहर जाने वाली रिक्वेस्ट के लिए प्रॉक्सी`, the section heading without `HTTP`; the proxy is **प्रॉक्सी**, as in the ComfyUI authenticated proxy entry (no new phrase shows its gender). The new table sentence ends with `देखें [Marinara नोटिस](#marinara-notices)।`, as the `MARINARA_NOTICES_ENABLED` row does.
- The heading is `### Capability API 1.817: पैकेज को बताना कि चैट की ब्रांच बनाई गई`, under `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>`, like the file's 1.814 to 1.816 sections (Latin `Capability API`, `-ना` heading). A branched chat is `चैट की ब्रांच बनाना`, the pack's `ब्रांच बनाना`; ब्रांच is feminine (`ब्रांच लौटाई जाती है`). "Awaits it" is `कॉल करता है और इसके पूरा होने का इंतज़ार करता है`, after the file's `ensureMarinaraHost()` sentence; "logged and ignored" is `लॉग करके अनदेखी कर दी जाती हैं`; "soft seam" is **सॉफ़्ट इंटरफ़ेस**, as in the file's 1.12, 1.13 and 1.816 sections; the service is **सर्विस**, as in the 1.391 section it mirrors; snapshots are **स्नैपशॉट** and metadata **मेटाडेटा**.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (यूआई एडिटर), **Whole app** as (पूरा ऐप) and **Choose what to change…** as (बदलने के लिए चुनें); "बैकग्राउंड" keeps the pack's existing transliteration and the heading is "ऐप का बैकग्राउंड और Accent Color".

These are translation choices, not a new native-reader review.

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives** is glossed (कार्ड फ़ील्ड के विकल्प) at its first bold use in `creating-and-editing-characters.md`, in §5 Pattern A form, and again in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives** (चैट सेटिंग्स → कार्ड फ़ील्ड के विकल्प) pair. The first rule never names the label; it writes **Chat Settings** bare. **Original** takes (मूल) once, in the paragraph.
- Step 2's example title, **Backstory alternative 1**, is the app's own string: `ui/hi.json` `ui.cardFields.alternativeTitle` is **{{field}} का विकल्प {{index}}** with `chat.settings.inlineEditor.fields.backstory` = पिछली कहानी, so the gloss is (पिछली कहानी का विकल्प 1) and keeps the label Hindi rather than repeating the English.
- *Optional* opens the step as **चाहें तो**, the pack's usual optional step (`characters/sprites.md:105`, `characters/bot-browser.md:96`), not the **वैकल्पिक:** of the agent guides, because this file speaks to the reader as "आप … चाहें तो" throughout. *Click its title* is **उसके टाइटल पर क्लिक करें**; **टाइटल** is the pack's word for a UI title. *Names are up to 60 characters* is **नाम 60 अक्षरों तक के हो सकते हैं**, plural like the English; *leave the name empty to keep the numbered title* is **नाम खाली छोड़ने पर नंबर वाला टाइटल बना रहता है**, with **बना रहता है** for a state that persists.
- *Pick* is **चुनें**, as in the section's other steps. *Applies from the next reply* is **अगले जवाब से लागू होता है**, after the file's **जवाब**. *The section is hidden* is **यह सेक्शन नहीं दिखता**, the pack's **नहीं दिखता** for an absent panel, not a coined word for "hidden".
- The first rule keeps **एक चैट में किसी फ़ील्ड का सिर्फ़ एक विकल्प इस्तेमाल हो सकता है** and adds the parallel **या Chat Settings में कोई दूसरा विकल्प चुनने पर**; **Chat Settings** runs bare after its gloss in the paragraph.
- In the personas bullet, *name each alternative* is **हर विकल्प को नाम दे सकते हैं** and *switch between them* is **उनके बीच स्विच कर सकते हैं**; the path is **Chat Settings → Card Field Alternatives** (चैट सेटिंग्स → कार्ड फ़ील्ड के विकल्प), one gloss pair for the bold span. **Chat Settings** stays masculine, as the pack records (`**Chat Settings** … खुलता है`).

These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page keeps the Game Mode vocabulary: *ruleset* **नियमसेट**, *sheet* **शीट**, *check* **चेक**, *skill* **स्किल**, *difficulty* **कठिनाई**, *turn* **टर्न**, *swipe* **स्वाइप**, *branch* **ब्रांच**. *Dice card* is **डाइस कार्ड** (`game/dice-and-skill-checks.md`); *tracker panel* stays Latin **Tracker Panel**, as `roleplay/hud-and-trackers.md` writes it; a sheet *resource* stays **संसाधन**, the word `game/rulesets.md` uses for "resources".
- Its labels use the file's gloss form (English bold, Hindi in parentheses): **Ruleset** (नियमसेट), **Build sheet** (शीट बनाएँ), **Open sheet** (शीट खोलें), **Remove sheet** (शीट हटाएँ), **Add missing sheets** (छूटी शीटें जोड़ें), **No sheet:** (कोई शीट नहीं), **Give Mira a sheet** (Mira को शीट दें), **Edit ruleset sheet** (नियमसेट शीट एडिट करें), **Save sheet** (शीट सेव करें), **Rest** (आराम), **Success** (सफल), **Failure** (असफल). **None** in the picker is (कोई नहीं), and the UI string `chat.settings.ruleset.none` also says **कोई नहीं**.
- **Residual, not swept:** `characters/colors-and-stats.md` still writes **रूलसेट** (20 occurrences on 11 lines, including the `### रूलसेट शीट` heading and the **Ruleset sheets** (रूलसेट शीट) label), while this page and the game and extending guides say **नियमसेट** — 1,120 नियमसेट against 88 रूलसेट pack-wide, and the shipped `ui/hi.json` already reads नियमसेट for `chat.settings.ruleset.label`. The new page links that file's `#ruleset-sheets` anchor and leaves its wording untouched. The link text **नियमसेट शीट** pointing at the रूलसेट heading is not introduced here: `game/rulesets.md:49` and `:190` already wrote exactly that before this change, so the new page follows the pack's existing form rather than creating a new mismatch. A later `[docs-i18n]` pass can unify the two spellings in `characters/colors-and-stats.md`.
- UI cross-references quote the pack's own translated label in straight double quotes and point with **→**: `chat.settings.ruleset.noMembers` says "छूटी शीटें जोड़ें" and `removeMessage` says `चैट सेटिंग्स → नियमसेट`. Key names stay English.
- `game/rulesets.md` gains the Roleplay sentence after the Official/Community bullets and, with it, `<a id="get-a-ruleset"></a>` above **नियमसेट पाएँ**: the new page links `#get-a-ruleset`, and a translated heading yields no English slug. The anchor sits with a blank line on both sides, as the file's other anchors do.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, **तीन रंग**, against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The construction is multiplication, **स्लाइडर की वैल्यू से गुणा** ("यह स्लाइडर … पारदर्शिता को स्लाइडर की वैल्यू से गुणा करता है"), the same **गुणा** the development guides use for multipliers. *Alpha* stays Devanagari **अल्फा**; the pack does not gloss it and neither does this paragraph. *Fill* is **भराव**, the noun `extending/ruleset-sheets.md` uses; the verb is the plain **भरता है**. *Chat widget* is **चैट विजेट**. The new paragraph reuses the pack's **Apply preset colors** (प्रीसेट के रंग लागू करें) gloss and runs the label bare afterwards.

**ntfy push notifications (2026-11-24, #9756, `settings/settings-overview.md`):** push notification is **पुश नोटिफ़िकेशन**; an ntfy topic is **टॉपिक**, masculine (`टॉपिक लीक हो गया हो`), and subscribing is **सब्सक्राइब करना**; **नोटिफ़िकेशन** agrees masculine (`नोटिफ़िकेशन बताता है`, as in `game/combat.md`), against the lone feminine `दिखती` in `TROUBLESHOOTING.md`; `ntfy` stays lowercase Latin after a carrier noun (`ntfy ऐप`, `ntfy सर्वर`); the new labels run unglossed, as the rest of that file does (2026-10-11 ruling).

**Connections Jobs page (2026-11-24, #9760):** the former **Jobs** box is now the **Jobs** सारांश at the top of the panel and the **Jobs** पेज (masculine, `**Jobs** पेज पर`); a job is clicked as `**Voice** पर क्लिक करें` and its gear is `**Voice** के बगल वाला गियर`, without पंक्ति; coined glosses, recheck when `ui/hi.json` ships `connections.jobs.*` and `connections.switcher.browseAllCount_other`: **All jobs** (सारे काम), **Own model** (अपना मॉडल), **Follow Agents** (Agents को फ़ॉलो करें), **Browse all N models** (सारे N मॉडल ब्राउज़ करें), **Sort: Custom** (सॉर्ट: कस्टम) and the other `Sort:` items; **Pick** (चुनें), **Set up** (सेट अप करें), **Off** (बंद), **Recent** (हाल के) and **All** (सभी) match shipped strings; **Low balance** and **No credit left** run bare (Pattern B); currency is **मुद्रा** and a model family **मॉडल परिवार** (`media/scene-video.md`).

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** the empty **Steps** and **Prompt guidance** fields show the placeholder *Automatic (23)*, which `ui/hi.json` renders *अपने आप (23)*; the new paragraph keeps the English label (§5) and writes **Automatic** (अपने आप); the prose value is the unhyphenated **अपने आप वाली वैल्यू**, and the defaults-table cell is **अपने-आप**, as in the `CONFIGURATION.md` default column. The field labels run unglossed like the file's other field labels; prose uses **स्टेप** and **गाइडेंस** (`ui/hi.json` प्रॉम्प्ट गाइडेंस), and 5.5 keeps the international point. **Style fidelity (V4.5 only)** runs bare because the sentence names **स्टाइल की वफ़ादारी** (`ui/hi.json`). NovelAI's currency **Anlas** stays Latin (हर तस्वीर के 5 Anlas।).

**v2.5.3 catch-up (2026-11-28, Engine `f9fdcdb48d`):** a network share is **नेटवर्क शेयर** (the bare **शेयर** after first mention) and a path stays **पथ**, as in `data/importing-from-sillytavern.md`; the new `TROUBLESHOOTING.md` section carries `<a id="cannot-access-a-network-or-external-folder"></a>`, and `CONFIGURATION.md` gains `<a id="storage"></a>` above **स्टोरेज** because that section now links `#storage`. The otome genre is **ओटोमे गेम**, glossed once as **यानी रोमांस पर आधारित गेम**; love interests are **लव इंटरेस्ट**; the Saucelings pet is **वर्चुअल पालतू**, and the caretaking clause uses subjunctive verbs (`खिलाए`, `खेले`, `दुलारे`) so the chosen character is not gendered. *Saving throw* stays **सेविंग थ्रो** in user guides, while `extending/ruleset-sheets.md` keeps its own **सेव**; *check value* is **चेक की संख्या** (`extending/ruleset-sheets.md`). Professor Mari *floats* (**फ़्लोट करना**) and *docks* (**डॉक होना**); the app behind her centred window is **धुंधला**, the pack's word for dimmed controls. The agent guide window is **डॉक्यूमेंटेशन विंडो**. These are translation choices, not a new native-reader review.

**Security follow-ups (2026-11-28, #9918, #9920, #9924; Engine `4aee33b507`, manifest source commit stays `f9fdcdb48d`):** the new `REMOTE_ACCESS.md` heading is `### फ़ॉरवर्डिंग हेडर जोड़ना`, the `-ना` form of `### .env में एडमिन सीक्रेट सेट करना`, under `<a id="add-a-forwarding-header"></a>`; **फ़ॉरवर्डिंग हेडर** is the file's existing word. The English now links three translated headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` were added above them. *This computer's own name* is **इस कंप्यूटर का अपना नाम**; *single-label names* follow each file (**एक शब्द वाले** in `REMOTE_ACCESS.md` and `TROUBLESHOOTING.md`, **एक-शब्द वाले** in `CONFIGURATION.md`); *the address bar* is **एड्रेस बार**. The new Troubleshooting causes are Hindi (**लोकल नाम पर साइन इन माँगा जाता है।**, **बहुत सारे गलत एडमिन सीक्रेट।**); **These can open Marinara without a password:** and **429 Too Many Requests** run unglossed (Pattern B). **Permissions mode** is glossed (परमिशन मोड), the pack's word; **Send push notifications**, **ntfy server** and **Topic** stay bare, as in `settings/settings-overview.md`. New terms: **डिपेंडेंसी पैच**, **सिम्बॉलिक लिंक**, and background jobs as `बैकग्राउंड में ... प्रोसेस`. A masked field shows **बिंदु**. These are translation choices, not a new native-reader review.

**Card ID macro selectors and Individual turns (2026-11-28, #9931; Engine `ef8c52e6bd`, manifest source commit stays `f9fdcdb48d`):** the new `prompts/macros.md` heading is `### ID से किसी दूसरे कार्ड का ज़िक्र करना`, the `-ना` form, under `<a id="reference-another-card-by-its-id"></a>`; the macro table and `chats/group-chats.md` link it with that text. *To reference* stays the file's **ज़िक्र करना**, and *a reference* is **ज़िक्र**. A *field word* is **फ़ील्ड वाला शब्द**; the *card ID macro* is **कार्ड ID मैक्रो**. A *turn* in an Individual group is **बारी** (feminine, so `जो वह ज़िक्र पढ़ती हैं`), as in the **Others' Public Faces** bullet; *knowledge range* is **जानकारी सीमा** (`agents/memory.md`). *RPG attributes* are **RPG एट्रिब्यूट** and *tracker defaults* **ट्रैकर की डिफ़ॉल्ट वैल्यू**. About Me, Convo Behavior, Creator, Version and Tags stay Latin, like the file's other card field names. These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

Precedents from the #9971, #9958 and #9957 mirror (`agents/hierarchical-maps.md`, `chats/chat-settings.md`, `development/frontend.md`; docs-i18n #9981), against Engine `4fde7f0e34`, and the #9973 and #9975 mirror (`media/tts-setup.md`), against Engine `3b0b4a2342`:

- `agents/hierarchical-maps.md` gains `### मॉडल लोकेशन का कौन-सा टेक्स्ट पढ़ता है` under `<a id="which-location-text-the-model-reads"></a>` and `### डेस्टिनेशन और यात्रा का तरीका चुनें` under `<a id="choose-a-destination-and-how-to-travel"></a>`, because the file links both fragments. The renamed troubleshooting headings (`### कतार वाली यात्रा Needs review बता रही है`, `### कदम-दर-कदम यात्रा आगे नहीं बढ़ रही`, `### किसी जगह पर No available route from here दिख रहा है`) and `chats/chat-settings.md`'s `## कोई सेटिंग ढूँढना` and `## सेक्शन को Quick Access में रखना` (the `-ना` form) take no anchor; nothing links them. `development/frontend.md` gains the missing `<a id="panel-system-componentspanels"></a>` above **पैनल सिस्टम**, so the existing `[पैनल सिस्टम](#panel-system-componentspanels)` link resolves.
- Left bare, in line with the pack's sparse glossing and the file's bare **Story map**, **Explore inside** and **Set current story location**: the World Maps package labels (no `ui/hi.json` key) **Step by step**, **Travel now**, **Shortest route**, **Next stop**, **Replace move**, **Leave**, **Enter**, **Nearby**, **Show in bar** and its four options; **No available route from here** and **Needs review** (Pattern B); and **Search settings…**, **Pin Translation to Quick Access** and **Quick Access**, which have no `ui/hi.json` value yet.
- Glossed (§5 Pattern A): the field table's **Public description** (सार्वजनिक ब्योरा), **Private model memory** (प्राइवेट मॉडल मेमोरी) and **Awareness summary** (जानकारी वाला सारांश, also the prose term); the **Private model memory** gloss moved up from the old paragraph to the table, its new first mention; **Talk to Party** (पार्टी से बात करें) and **Talk to GM** (GM से बात करें), as in `game/getting-started.md`; **Edit** (एडिट करें) and **Done** (हो गया), the `ui/hi.json` strings for the same English.
- *Stop* is **पड़ाव**, *step-by-step travel* **कदम-दर-कदम यात्रा**, *queued travel* **कतार वाली यात्रा** (*any queued travel* `कतार में लगी कोई भी यात्रा`, *to queue* `कतार में लगाना`), *one step away* **एक कदम दूर**. The location bar is the **Story location** पट्टी, replacing **कंट्रोल**, after the **ऊपर की पट्टी** of `development/frontend.md`; the phone's map pin and the section pin are **पिन**.
- `development/frontend.md` (#9957): *upright phone* is **सीधे (पोर्ट्रेट) पकड़े गए फ़ोन**, the *Home browser tab strip* **होम ब्राउज़र की टैब वाली पट्टी**, the *pasta logo* **पास्ता लोगो**; *every device* is **हर डिवाइस**. The menu stays **ज़्यादा**.
- `media/tts-setup.md`: **Narrator source**, **Same as character voices**, **This device**, **Local PocketTTS**, **Built-in model (TTS)**, **Default voice** and **Voice settings** run bare, like the section's **Narrator voice** and **Use separate narrator voice**; `tts.narratorSource.*` has no `ui/hi.json` value. *Source* is **सोर्स**, *main voice model* **मुख्य वॉइस मॉडल**, *auto-play* **ऑटो-प्ले**.
- **Roleplay speaker extractor** (Roleplay में बोलने वाले की पहचान), the `ui/hi.json` string, moved its one gloss from the emotion-indicators paragraph to the new first mention in the **Narrator voice** section; the two later mentions run bare.

These are translation choices, not a new native-reader review.

## Floating panels (2026-12-01, #10041)

- Coined on the Prof. Mari pattern (the pack keeps फ़्लोट rather than `ui/hi.json`'s तैरती विंडो): **Float Settings** (Settings को फ़्लोट करें), likewise for Characters, Personas, Lorebooks and Presets; **Dock Settings back into the sidebar** (Settings को वापस साइडबार में डॉक करें). *Reduced motion* is मोशन कम करने की सेटिंग, as in `appearance/appearance-settings.md`.

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **वज़न** (masculine: *वज़न बने रहते हैं*), after `prompts/macros.md`; *total weight* is **कुल वज़न**. The input is **बॉक्स** (*वज़न के बॉक्स*). A model's *chance* is **मौका** (*बराबर मौका*); `prompts/macros.md` says **संभावना** for the same mechanism, which a later sweep may unify. A *share* is **हिस्सा**, the figure **प्रतिशत**.
- **Weighted Shuffle** is glossed (वज़न वाला Shuffle): Shuffle stays Latin inside glosses (role-name rule). The switch heading is `### वज़न वाला Shuffle`; the guide heading is `### कुछ मॉडल को ज़्यादा बार चुनवाना`.
- **Skipped** is a status string (Pattern B): bold English, no gloss (*उसके लिए … **Skipped** दिखता है*).
- *Waiting for review* is **रिव्यू का इंतज़ार**; *needs a key* is **अकाउंट को कुंजी चाहिए** (`chats/chat-settings.md`); *untick* is **टिक हटा दें**; *hover* is **पॉइंटर ले जाएँ**; *the nearest limit* is **सबसे पास वाली सीमा**.
- `ui/hi.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/hi.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server** (अपना स्पीच सर्वर) and **Own music server** (अपना संगीत सर्वर) are coined after the pack's **Own decision server** (अपना निर्णय सर्वर). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/hi.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats** (Chats को फ़्लोट करें) follows **Float Settings**; **Drag and drop it** (इसे खींचकर छोड़ें) is coined. The tutorial card title **Floating Windows** runs bare, like the pack's other card titles. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are **सर्च वेक्टर**; a *range export* is **रेंज एक्सपोर्ट**, after **Export a range** (एक रेंज एक्सपोर्ट करें); *this install* is **इसी इंस्टॉल**, as in `chats/settings-profiles.md`.

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/hi.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields** (कैरेक्टर फ़ील्ड) and **Default custom fields** (डिफ़ॉल्ट कस्टम फ़ील्ड) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851: host pickers, lorebook management, lorebook providers, help icon (2026-12-06, #10311)

- `development/optional-agent-packages.md` gains four new Capability API sections, each preceded by its English anchor: `<a id="capability-api-1851-help-icon"></a>` (`### Capability API 1.851: मदद आइकन`), `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>` (`### Capability API 1.850: रनटाइम लोरबुक प्लेसमेंट और ग्रुपिंग`), `<a id="capability-api-1849-lorebook-management-for-packages"></a>` (`### Capability API 1.849: पैकेजों के लिए लोरबुक मैनेजमेंट`) and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>` (`### Capability API 1.848: होस्ट पिकर, फ़्लोटिंग विंडो और एडिटर डीप-लिंक`).
- Prose terms: *lorebook claim* is **लोरबुक क्लेम** (*to claim* क्लेम करना); *lorebook provider* is **लोरबुक प्रोवाइडर**; *contributor* is **कॉन्ट्रिब्यूटर**; *dry run* is **ड्राई रन**; *saved lorebook sets* reuses **सेव किए गए लोरबुक सेट** (`lorebooks/overview.md`); *minimize bubble* reuses **बबल में छोटा करने** (`appearance/custom-css-themes.md`). "Handled by <package name>" stays verbatim English in straight ASCII quotes (Pattern C).

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

- A subfolder is **सबफ़ोल्डर**, the pack's majority spelling (`characters/sprites.md`, `game/game-assets.md`, `media/music.md`), not सब-फ़ोल्डर. "Folders inside folders" is **फ़ोल्डर के अंदर फ़ोल्डर**, also the heading `### फ़ोल्डर के अंदर फ़ोल्डर` under `<a id="folders-inside-folders"></a>` in `characters/library-organization.md`. The six linking guides say `फ़ोल्डर के अंदर भी फ़ोल्डर रखे जा सकते हैं। देखें [फ़ोल्डर के अंदर फ़ोल्डर](…)।`. Nesting is `एक-दूसरे के अंदर रखना`, not a loaned नेस्ट, which the pack keeps for technical नेस्टेड.
- A level is **स्तर** (`छह स्तर तक`). The top level keeps each file's wording (**सबसे ऊपर का स्तर**, **सबसे ऊपर वाला स्तर** in `chats/managing-chats.md`). The parent folder ("the folder above it") is **एक स्तर ऊपर वाला फ़ोल्डर**, so it is not read as the folder listed above.
- Coined glosses, recheck when `ui/hi.json` ships `ui.folders.*`: **New subfolder** (नया सबफ़ोल्डर); **Move folder** (फ़ोल्डर ले जाएँ), after **Move to folder** (फ़ोल्डर में ले जाएँ); **Top level** (सबसे ऊपर का स्तर), after the pack's prose and **कोई फ़ोल्डर नहीं (सबसे ऊपर का स्तर)** in `extending/regex-scripts.md`, not `ui/hi.json`'s सबसे ऊपरी स्तर. **Delete folder**, the renamed **Delete Folder** dialog, runs bare, as in `appearance/chat-backgrounds.md`, `game/game-assets.md` and `lorebooks/entries.md`.
- A paused folder's subfolders follow each file's word: `रुके हुए फ़ोल्डर के अंदर का फ़ोल्डर भी रुका रहता है` in `extending/regex-scripts.md`, `पॉज़ किए गए फ़ोल्डर के अंदर का फ़ोल्डर भी पॉज़ रहता है` in `extending/custom-tools.md`. Settings-profile folders are **सेटिंग्स प्रोफ़ाइल के फ़ोल्डर**.

These are translation choices, not a new native-reader review.

## Wardrobe, card libraries and floating panels (2026-12-08)

These are documentation choices from an AI-assisted independent review, not a native-human review. Keep English UI labels bold and exact; give a gloss once per document at its first mention, then run bare. Product, mode and panel names remain Latin.

| Label | Accepted gloss | Public guide evidence under `hi/` |
| --- | --- | --- |
| Add outfit | पोशाक जोड़ें | `characters/creating-and-editing-characters.md`, Wardrobe steps |
| Add transformation | रूपांतरण जोड़ें | Same section |
| Outfit / Transformation / Form | पोशाक / रूपांतरण / रूप | Same section |
| Keyword tags | कीवर्ड टैग | Same section |
| Current Wardrobe | मौजूदा Wardrobe | Same section; `prompts/presets.md` |
| Avatar while worn | पहने होने पर अवतार | `characters/creating-and-editing-characters.md`, picture-as-avatar paragraph |
| Reference for image generation | इमेज जेनरेशन के लिए रेफ़रेंस | Same guide, reference-pictures paragraph (first mention) |
| Only the outfit | सिर्फ़ पोशाक | Same guide; `media/image-providers.md` |
| Edit in card | कार्ड में एडिट करें | `chats/chat-settings.md`, Wardrobe bullet |
| Change outfits and forms from the story | कहानी के हिसाब से पोशाक और रूप बदलें | Character guide; `agents/built-in-agents.md` |
| Wardrobe instruction | Wardrobe निर्देश | `agents/built-in-agents.md`, Character Tracker settings |
| Reference pictures per image | हर इमेज में रेफ़रेंस तस्वीरें | `media/image-providers.md`, reference-image support |
| Character references without their art style | आर्ट स्टाइल के बिना कैरेक्टर रेफ़रेंस | Same section |
| Move to Characters | Characters में ले जाएँ | `characters/personas.md`, editor menu |
| Move to Personas | Personas में ले जाएँ | `characters/creating-and-editing-characters.md`, editor menu; `characters/personas.md`, move section |

Current shipped UI evidence (2026-12-08): `ui/hi.json` supplies the compatible outfit/transformation/Form, Add outfit/Add transformation, Only the outfit, Edit in card, story-switch, Wardrobe instruction, reference-budget and style-free-reference values above (`ui.cards.wardrobe.*`, `ui.chatSettings.wardrobe.*`, `ui.agents.agenteditor.changeOutfitsFromStory`, `.wardrobeInstruction`, `ui.connections.imagegenerationdefaultspanel.novelaiReferenceBudget`, `.novelaiCharacterReferenceWithoutStyle`). Its Wardrobe titles remain Latin. Its keyword hints use कीवर्ड, supporting the composed heading कीवर्ड टैग. No matching shipped value was found for Current Wardrobe, the Keyword tags heading, Move to Characters/Personas, Avatar while worn or Reference for image generation; their glosses are documentation coinages based on established pack vocabulary. Earlier UI-coverage statistics and missing-key notes elsewhere in this glossary describe their historical snapshots, not the current UI.

Reuse **गद्य**, with **गद्य टेक्स्ट** where needed to distinguish full prose from a short Description, and **छोटा ब्योरा** for that short description. Keep Description bare as in the existing card-field documentation; do not replace established wording with the UI's विवरण. Wardrobe remains Latin throughout. **Float Chats** (Chats को फ़्लोट करें), **Drag and drop it** (इसे खींचकर छोड़ें), Jobs (काम), Undo (वापस लें), फ़्लोट/डॉक and ट्रांज़ैक्शन reuse existing pack precedents; no replacement terms are introduced.

## Scene Summary Prompt, Content Security Policy and speech-text cleanup (2026-12-15, #10837, #10838, #10839, #10859, #10860)

- `ui/hi.json` has no `chat.sceneSummary.*` value yet, so `roleplay/scenes.md` coins **Scene Summary Prompt** (सीन सारांश प्रॉम्प्ट), after the pack's **सीन सारांश** and `chat.advancedMemory.kind.scene`; **Save as template** (टेम्पलेट के रूप में सेव करें), after **Save as mesh avatar** (मेश अवतार के रूप में सेव करें) in `agents/avatars.md`; and **Maximum words** (अधिकतम शब्द), after **Maximum** (अधिकतम). Recheck them when the UI pack ships those keys. **Delete template** (टेम्पलेट डिलीट करें), **Built-in default** (बिल्ट-इन डिफ़ॉल्ट) and **Restore defaults** (डिफ़ॉल्ट बहाल करें) copy the shipped strings of other keys with the same English; **Only read dialogues** (सिर्फ़ डायलॉग पढ़ें) is its own `ui/hi.json` string.
- `development/optional-agent-packages.md`: **Content Security Policy** stays Latin and unglossed, and is feminine like the pack's **पॉलिसी** (`जो उन्हें … चलाने देती है, लेकिन … अस्वीकार करती है`); **WebAssembly** stays Latin, as in `TROUBLESHOOTING.md`. *Speech text* is **स्पीच टेक्स्ट**, *to clean* **साफ़ करना** and the *cleanup* **सफ़ाई** (`agents/agents-overview.md`'s **टेक्स्ट की सफ़ाई**); *scene tags* are **सीन टैग**.
- Readings: *because older Engines refuse it* names WebAssembly (**पुराने Engine WebAssembly को अस्वीकार करते हैं**). In `extending/ruleset-mechanics.md` the appositive *an entry with `mechanics`* is what the named use must be, joined with **यानी** (`` यानी `mechanics` वाली कोई एंट्री ``).

These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/hi.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet. Glossed on first mention (Pattern A, coined): **Edit image appearance** (इमेज की दिखावट बदलें), **Image appearance** (इमेज की दिखावट), **Voice:** (आवाज़), **Automatic** (अपने आप, as the pack's *Automatic (23)* note) and **Use automatic voice** (अपने आप वाली आवाज़ इस्तेमाल करें). **Random NPC voices** (रैंडम NPC आवाज़ें) and **Preview** (सुनें) follow the shipped strings and `media/tts-setup.md`. The status line is Pattern B, bare; the **Voice** job runs bare after the **Voice:** gloss.
- The portrait stays the file's **तस्वीर**; *scene illustrations* are **सीन की इमेज** (`game/getting-started.md`); an NPC's *look* is **दिखावट**, as in **Attach Card Appearance** (कार्ड की दिखावट जोड़ें); *description* is **ब्योरा**; a *voice model* is **वॉइस मॉडल**.
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **राउंड**.
- Two chats *tied together* for a while are **एक-दूसरे से बँधी**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Styling menus and the renamed switches (#11166)

Terms in `appearance/custom-css-themes.md` and `appearance/appearance-settings.md`:

- A *wash* of color is **हल्की पारदर्शी परत**; *solid* in the sense of opaque is **अपारदर्शी**, because **ठोस** reads as a plain color; a *busy* background is **रंगों से भरा**, never व्यस्त.
- The *answer buttons* of an incoming call are both buttons: **आने वाली कॉल उठाने और ठुकराने वाले बटन**.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **डेस्कटॉप ऐप**; the *npm registry* is **npm रजिस्ट्री**.
- Glosses: **Provider tests** (कनेक्शन टेस्ट), which follows the shipped UI pack string, and **Try again** (फिर से कोशिश करें).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (कहानी में सुनाई जाने वाली लड़ाई) at first use. The section in `game/combat.md` is **Narrated लड़ाइयाँ**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (लड़ाई का नैरेशन).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

New guides `installation/desktop-app.md` and `installation/android-app.md`, and the passages that link them in `INSTALLATION.md`, `UPGRADING.md`, `FAQ.md`, `TROUBLESHOOTING.md`, `CONFIGURATION.md`, `data/where-data-is-stored.md` and the other installation guides.

| English | Pack term | Note |
| --- | --- | --- |
| desktop app / Android app / Termux APK | **डेस्कटॉप ऐप** / **Android ऐप** / **Termux APK** | Three separate programs, never swapped. In `installation/android-termux.md` and the Termux part of `TROUBLESHOOTING.md`, a bare ऐप is the Termux APK, and the file says so once. |
| earlier install / earlier ways | **पुराना इंस्टॉल** / **पुराने तरीके** | The install you already have is **मौजूदा इंस्टॉल**. |
| tray icon / notification area / system tray / menu bar | **ट्रे आइकन** / **नोटिफ़िकेशन एरिया** / **सिस्टम ट्रे** / **मेन्यू बार** | **Dock**, **Start Menu** and the Applications folder stay Latin. |
| let other devices connect | **दूसरे डिवाइस को जुड़ने देना** | Heading and link text in every guide. The app *answers only its own computer* is **सिर्फ़ अपने कंप्यूटर को जवाब देता है**. |
| comes over / comes over switched off | **आता है** / **बंद होकर आता है** | The move from Termux to the Android app. |
| private storage (Android) | **निजी स्टोरेज** | |
| speech to text (local model) / built-in voices / avatar mood reader | **स्पीच-टू-टेक्स्ट** / **बिल्ट-इन आवाज़ें** / **अवतार का मूड पढ़ने वाला मॉडल** | |
| by itself (runs on the phone) | **अपने दम पर** | *By itself* in the sense of automatically stays **अपने आप**. |

- Desktop labels and messages (`desktop.*` in `ui/hi.json`) are glossed with the shipped string, whole questions and error titles included, because the app shows them in the chosen language: **Start fresh** (नए सिरे से शुरू करें), **Bring my data** (मेरा डेटा लाएँ), **Your data is in the app** (आपका डेटा ऐप में आ गया है), **Keep running when the window is closed** (विंडो बंद होने पर भी चलता रहे), **Quit Marinara Engine** (Marinara Engine बंद करें), **Check for updates now** (अभी अपडेट जाँचें), **Check for updates automatically** (अपडेट अपने आप जाँचें), **Hardware acceleration** (हार्डवेयर एक्सेलरेशन), **Move data folder…** (डेटा फ़ोल्डर ले जाएँ…), **Make the folder** (फ़ोल्डर बनाएँ), **Install and restart** (इंस्टॉल करके रीस्टार्ट करें), **Later** (बाद में), **Open the download page** (डाउनलोड पेज खोलें), **Choose where it is now** (अभी वह कहाँ है, यह चुनें), **Use the default folder** (डिफ़ॉल्ट फ़ोल्डर इस्तेमाल करें).
- **Try again** is (फिर कोशिश करें) in these guides, after `desktop.dataFolder.tryAgain`. `connections/subscription-clis.md` keeps (फिर से कोशिश करें).
- The Android app's start screen is English only, so its glosses are coined: **Start Marinara Engine** (Marinara Engine शुरू करें), **Click here to connect to it** (उससे कनेक्ट करने के लिए यहाँ क्लिक करें), **Connect to your Engine** (अपने Engine से कनेक्ट करें), **Scan** (स्कैन करें), **Open the app's settings** (ऐप की सेटिंग्स खोलें), **Change server** (सर्वर बदलें), **Finishing your reply** (आपका जवाब पूरा हो रहा है). Its error sentences stay bare (Pattern B).
- Coined because `ui/hi.json` has no value yet, or an older one: **Engine in This App** (इस ऐप में Engine), **Connect to another device** (दूसरे डिवाइस से कनेक्ट करें), **Switch Engine** (Engine बदलें), **App Version** (ऐप का वर्ज़न), **No phone version yet** (फ़ोन वाला वर्ज़न अभी नहीं है), **Server & Updates** (सर्वर और अपडेट), **Settings → Data → Backup & Restore** (सेटिंग्स → डेटा → बैकअप और रिस्टोर). Recheck them when the UI pack ships those keys.
- Android and Windows settings: **Nearby devices** (आस-पास के डिवाइस), **Restricted** (प्रतिबंधित), **Clear storage** (स्टोरेज मिटाएँ), **Stop** (रोकें), **Installed apps** (इंस्टॉल किए गए ऐप्स).
- New English anchors sit above every translated heading that a guide links to by fragment, among them `<a id="manual-setup-without-the-launcher"></a>` in `installation/windows.md` and `installation/macos-linux.md`, `<a id="find-the-data-folder"></a>` in `data/where-data-is-stored.md` and `<a id="when-marinara-downloads-claude-code"></a>` in `connections/subscription-clis.md`.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **वर्तनी जाँच** (feminine), from वर्तनी, the pack's word for *spelling*.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **राइट-क्लिक**, and an *underlined word* is **अंडरलाइन किया गया शब्द**. Glosses: **Add to dictionary** (शब्दकोश में जोड़ें), **Cut** (कट करें), **Paste** (पेस्ट करें). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Termux APK से इंस्टॉल करना" (`installation/android-termux.md`) and "Termux APK Connecting या Waiting for Server पर अटक जाता है" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data** (डेटा), **Backup & Restore** (बैकअप और रिस्टोर).
- "There is no replacement" was already "इसका कोई विकल्प नहीं है।" (`installation/android-app.md`, Professor Mari's work on program files).
- 30 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests** (बैकग्राउंड रिक्वेस्ट), with the switches **Marinara notices** (Marinara नोटिस) and **Background model list refresh** (बैकग्राउंड में मॉडल लिस्ट रिफ़्रेश). The glosses follow the pack's headings for the same two features.
- "The phone app" is "फ़ोन का ऐप" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **सोर्स मोड** in prose, and the bold **Source mode** takes the gloss (सोर्स मोड). *The source* is **सोर्स कोड**, *the built-in version* is **बिल्ट-इन वर्ज़न**, *to build* and *a build* are **बिल्ड करना, बिल्ड**, and *the npm registry* is **npm रजिस्ट्री**.
- **Build again** is glossed (फिर से बिल्ड करें).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **साथ आना**, *a change fits* is **फ़िट होना**, and *the old copy* is **पुरानी कॉपी**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "अगर बिल्ड फ़ेल हो जाए", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **ट्रैकर एजेंट**, *the short form* of a reply is **छोटा रूप**, *a whole list* is **पूरी लिस्ट**, and a JSON *key* is **कुंजी**.
- **Tracker data** (ट्रैकर डेटा), **All** (सभी) and **Custom fields** (कस्टम फ़ील्ड) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts** (एजेंट की सोच) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **सोच**, and one *call* of an agent to its model is **कॉल**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **हेडलेस (बिना विंडो के)**. A *headless server* in `REMOTE_ACCESS.md` stays **हेडलेस सर्वर**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker** (बोलने वाला बदलें) has no value in the UI pack yet. A *speaker* in a group chat is **बोलने वाला**.
- `media/tts-setup.md`: **Voice script & takes** (आवाज़ की स्क्रिप्ट और टेक) has no value in the UI pack yet. A *whisper* that is read aloud is **फुसफुसाहट**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor** (एडिटर फैलाएँ), from the UI pack.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are status strings and take no gloss.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **रेंज**, its *effect* **असर** and its *label* **लेबल**. **More options** (और विकल्प), **Bad end** (खराब सिरा) and **Tracking note** (ट्रैकिंग नोट) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **मास्क**, the *phrase* it shows is **वाक्यांश**, and the *truth* behind it is **सच**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- influence (linked chat) = असर
- text on the story phone = मैसेज; chat message = संदेश
- Story phone = कहानी का फ़ोन
- Shared time = साझा समय; Follows / Leads / Together = पीछे चलें / आगे चलें / साथ चलें; Redraft = फिर से ड्राफ़्ट करें; Out of date = पुराना हो गया
- Masks = मास्क; masked phrase = मास्क वाला वाक्यांश; truth = सच
- Terms of use = इस्तेमाल की शर्तें; Privacy policy = प्राइवेसी पॉलिसी
- invitation = न्योता; guest = मेहमान; fingerprint = फ़िंगरप्रिंट
- floating window = तैरती विंडो; Dock = डॉक करें; top bar = ऊपर की पट्टी
- Source mode = सोर्स मोड; source = सोर्स कोड; build = बिल्ड
- Revision history = रिविज़न हिस्ट्री
- Wardrobe outfit = पोशाक; tracker outfit = पहनावा; transformation = रूपांतरण; Restore point = रीस्टोर पॉइंट
- RPG pools = RPG पूल; stat bar = स्टैट बार; ranges = रेंज
- voice script and takes = आवाज़ की स्क्रिप्ट और टेक; emotion cues = भाव के संकेत
- private notes = निजी नोट्स; Re-summarize = फिर से सारांश बनाएँ; Read behind = इतना पीछे रहें; Semantic retrieval = सिमैंटिक रिट्रीवल; Older Summaries = पुराने सारांश
- guidance = दिशा-निर्देश in settings; मार्गदर्शन in the replay details window, as its present texts have it
- Advanced Memory = उन्नत मेमोरी
- Backfill Trackers = ट्रैकर बैकफ़िल करें; Quick Access = क्विक एक्सेस; More = ज़्यादा; Unhide = फिर दिखाएँ
- Player Setup = खिलाड़ी सेटअप
- Data = डेटा; Server & Updates = सर्वर और अपडेट; Backup & Restore = बैकअप और रीस्टोर; Debug & Support = डीबग और सपोर्ट; Images & Video = इमेज और वीडियो
- Prompt Overrides = प्रॉम्प्ट ओवरराइड; Image/Video prompt templates = इमेज/वीडियो प्रॉम्प्ट टेम्पलेट; Model Request Parameters = मॉडल रिक्वेस्ट पैरामीटर
- Speech-to-text = स्पीच टू टेक्स्ट; Weather effects = मौसम इफ़ेक्ट; Reduce motion and effects = एनिमेशन और इफ़ेक्ट कम करें; reasoning = रीज़निंग
- Automatic Reply Notifications = अपने-आप आए जवाबों के नोटिफ़िकेशन; Message Reply Sounds = जवाब आने की आवाज़ें; Reply sound = जवाब आने की आवाज़; Conversation Presentation = Conversation प्रस्तुति
- Professor Mari presets = Professor Mari प्रीसेट; Classic / Office / Party / After-Party / Golden Chad / Feral Raccoon / Safari Mari = क्लासिक Mari / ऑफ़िस वाली Mari / पार्टी वाली Mari / पार्टी के बाद वाली Mari / गोल्डन चैड Mari / जंगली रैकून Mari / सफ़ारी Mari
- Marinara's host device = Marinara चलाने वाला डिवाइस
- shared speech or voice = सभी कैरेक्टर की साझा आवाज़
- characters as a count of letters = अक्षर, so it is not read as AI characters
- Compatible JSON / PNG = कम्पैटिबल JSON / PNG; Marinara Native stays Latin
- Options that are hard-coded English in the app stay Latin inside help texts: Docked, Floating, Compact, Expanded, None, Glued Side Panel, Active & Hovered, Classic, History Above Dialogue Box, Auto

Places that a native reader should look at first:

- settings.accessStatus.devices.title, .devices.loadFailed, .devices.signOutOthersConfirm, .login.changed, .login.changeHint, .pairing.hint, .peer.allowlist, .peer.privateNetwork, .peer.tailscale, .fix.allowlist: the older Hindi uses डिवाइस as feminine. My texts in the same window use the masculine, as most of the app does. These keys were not in my files.
- mari.needsYou.then.held, .file, .install, .delete: the present Hindi names the buttons in English (Apply, Undo, Don't apply), but the buttons are Hindi.
- ui.characters.onboarding.tutorialResultBefore says only 'Roleplay चैट सेट करते समय'. I put 'या Conversation' into tutorialResultAfter; the first half should be reworded.
- ui.panels.advancedsettings.copySupportDiagnostics is half English ('Support Diagnostics कॉपी करें'). settings.search.copySupportDiagnostics.label was made to match it.
- connections.tts.category says 'टेक्स्ट से आवाज़'; everywhere else it is 'टेक्स्ट टू स्पीच'. tts.errors.timeout and ui.characters.voice.* still name it in Latin.
- settings.application.docsLanguage.* writes 'English'; settings.application.language.* writes 'अंग्रेज़ी'.
- ui.chat.slash.usage.impersonate_draft and .impersonate_post: the present Hindi is still English.
- connections.audioGeneration.connection, .defaultChoice, roleplay.commands.sound.defaultConnection, .requirements: the present Hindi speaks of a connection or ElevenLabs where the English now says account or compatible connection.
- ui.panels.ttsconfigcard.allCharactersVoice: English 'Shared voice', Hindi 'सभी कैरेक्टर की आवाज़'. My help texts follow the Hindi label.
- game.worldKit.setup.cultures, .cultureName, .addCulture keep समुदाय (community), although the English now says Culture.
- chat.help.* and some older onboarding texts use older words (पात्र, शाखा, प्रविष्टि) or name Home, Settings and Documentation in Latin though the labels are Hindi.
- multiplayer.password counts letters as 'कैरेक्टर'; multiplayer.passwordSpaces follows it. Other places now say अक्षर.
- schedule.links.kind.*: पीछे चलें / आगे चलें / साथ चलें are short button words; check that the direction is clear.
- roleplay.linkedChat.*: influence = असर; check that it reads naturally in 'बाकी असर'.
- ui.chat.summarypopover.readBehind: 'इतना पीछे रहें' is a free rendering of 'Read behind'.
- ui.personas.personastatstab.direction: 'Bad end' = 'बुरा सिरा'.
- agents.thoughts.call.lane: 'Pass' = चरण; chat.input.menu.sections.reference = जानकारी.
- multiplayer.guest.fightHeighten, .fightDesignate, .bagBind, .bagUnbind: game-rule words with no set Hindi term.
- chat.presence.storyTime.roundsOrHeard_*, chat.input.forms.remind.hoursShort, .minutesShort: full Hindi words instead of short forms; check that they fit on phones.
- ui.modals.whatsnewmodal.release254.*, mari.appearancePacks.*.description, ui.chat.homeprofessormarichat.welcomeIntro ('skill issue') and home.professorMari.*: jokes; a native speaker should check the tone.
- onboarding.introduction.cards.*: button names are inserted inside sentences; worth one look on the screen.
- ui.presets.sectionstab.recentHistory: stays Latin like the present Chat History and Chat Summary markers.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Trigger Cadence = ट्रिगर की रफ़्तार
- Pre-Generation = जेनरेशन से पहले
- Parallel = साथ-साथ
- Post-Processing = पोस्ट-प्रोसेसिंग
- Latest Stable = सबसे नया स्टेबल
- Send parameter = पैरामीटर भेजें
- State badge = अवस्था
- Direction badge = निर्देश
- Secret plot = छिपी कहानी
- Plot arc = कहानी-धारा
- Selective logic = सेकंडरी कीवर्ड का लॉजिक
- AND Any / AND All / NOT Any / NOT All = AND कोई भी / AND सभी / NOT कोई भी / NOT सभी
- Last Card = लास्ट कार्ड
- Reputation scale (Hostile to Devoted) = दुश्मन, शत्रुतापूर्ण, रूखा, तटस्थ, दोस्ताना, सहयोगी, समर्पित
- Rogue = चोर
- Force interrupt = ज़बरदस्ती बीच में रोकें
- Tones Campy / Comedic / Gritty / Whimsical = अतिनाटकीय / हास्य भरा / कठोर यथार्थ / चुलबुला
- Glued Side Panel = चिपका साइड पैनल
- Small Circles / Small Rectangles = छोटे गोले / छोटे आयत
- Active & Hovered = सक्रिय और होवर वाली
- Every Row = हर पंक्ति
- Classic Dialogue Box = क्लासिक डायलॉग बॉक्स
- History Above Dialogue Box = डायलॉग बॉक्स के ऊपर हिस्ट्री
- Docked / Floating = डॉक किए हुए / तैरते हुए
- Compact / Standard / Expanded = छोटा / स्टैंडर्ड / चौड़ा
- Straight / Typographic (quotes) = सीधे / घुमावदार
- Linear = सीधी पंक्तियाँ
- Past / present / future tense = भूतकाल / वर्तमान काल / भविष्य काल
- Chat History = चैट हिस्ट्री
- Recent History = हाल की हिस्ट्री
- Memory Recall = मेमोरी रिकॉल
- Recalled Scenes = रिकॉल किए गए सीन
- Lorebook Marker (All / Before / After) = लोरबुक मार्कर (सभी / पहले / बाद में)
- Dialogue Examples = डायलॉग के उदाहरण
- Agent Data = एजेंट डेटा
- Personal Extension = पर्सनल एक्सटेंशन
- Full page access = पूरे पेज की पहुँच
- Tracker art = ट्रैकर की तस्वीर
- Idle / talking loop = शांत बैठने / बोलने का लूप
- Slices = कटाई
- Nudge X / Y = X / Y खिसकाएँ
- Wand / Feather / Softness / Erase / Blur = वैंड / फ़ेदर / नरमी / मिटाएँ / ब्लर
- Surface / Material / Glow / Haze / Ambient / Plain = सतह / मटीरियल / चमक / धुंध / माहौल / सादा
- Crisp / Soft / Vivid = साफ़ / हल्का / चटख
- Emoji group Flags = झंडे
- Stream responses = जवाब स्ट्रीम करें
- Checkboxes / Dropdown / Listbox / Radios = चेकबॉक्स / ड्रॉपडाउन / लिस्ट बॉक्स / रेडियो बटन
- Built-in model = बिल्ट-इन मॉडल
- Decision model = डिसीजन मॉडल
- About Me = मेरे बारे में
- Tools (panel section, formerly Functions) = टूल
- Alternate Greetings = वैकल्पिक ग्रीटिंग
- Agent Organizer = Agent Organizer (kept in Latin script)

Places that a native reader should look at first:

- chat.notifications.someone: "किसी" is the inflected form, chosen because it is inserted as {{name}} before "ने"; it would be wrong if the app ever shows it alone or in another sentence
- ui.chat.conversationview.*: characters get the respectful plural, which avoids a gender for them; a native speaker should confirm that it does not sound too formal
- ui.game tone options Campy / Gritty / Whimsical (अतिनाटकीय / कठोर यथार्थ / चुलबुला): Hindi has no set genre words for these
- Rogue = चोर: clear, but narrower than the RPG class; players may expect रोग in transliteration, which reads as "disease"
- Reputation step Unfriendly = रूखा: check that it sits clearly between शत्रुतापूर्ण and तटस्थ
- Last Card = लास्ट कार्ड: transliterated as a game name, not translated
- State badge = अवस्था and Direction badge = निर्देश: very short labels, check them on the screen
- desktop.channel stable option "सबसे नया स्टेबल": स्टेबल is used as a noun here
- ui.characters.dialoguetab.addAlternateGreeting (older text, left): says "वैकल्पिक अभिवादन जोड़ें", while the list above it and the new texts say "वैकल्पिक ग्रीटिंग"; editor.avatar.cardChoice.field.alternate_greetings says "वैकल्पिक शुरुआती संदेश"
- Sprite gender: new texts treat स्प्राइट as masculine, older texts of the sprite tab as feminine
- Command gender: कमांड is feminine in the new texts and in most older ones, but some older texts still use the masculine
- Older texts say कनेक्शन in places where the English now says provider or account; the meaning still fits, so they were left
- Tracker size Expanded = चौड़ा: check on the screen that the size really grows in width
- Older texts keep Carryover, Ambient profiles, World Maps and Creator (Noodle) in Latin script; left as they were
- Map is मैप in most texts and नक्शा in a few older labels; left as they were
- The pack uses both स्टेप and चरण for step, and both मान and वैल्यू for value; left as they were
- Chat Settings still calls its section फ़ंक्शन because the English there still says "Functions", while the preset panel's section is now टूल

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **आवाज़ की ID** and ElevenLabs' *Default voices* are **डिफ़ॉल्ट आवाज़ें**, with the English name once in brackets. **Add voice ID** (आवाज़ की ID जोड़ें) follows the app's own label.
- **My Voices** (मेरी आवाज़ें) and **Copy voice ID** (आवाज़ की ID कॉपी करें) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Game Mode = Game मोड (as in the six standalone labels of the interface; 32 older texts, the FAQ and two labels now follow it)
- Model override = मॉडल ओवरराइड
- Image model override = इमेज मॉडल ओवरराइड
- Voice settings = आवाज़ (टेक्स्ट टू स्पीच) सेटिंग्स (built from the job name Voice)
- Decision settings = डिसीजन सेटिंग्स
- Embedding model = एम्बेडिंग मॉडल
- voice ID = आवाज़ की ID
- stronger model = ज़्यादा मज़बूत मॉडल
- Fast mode = Fast मोड
- None (wrap format) = कोई नहीं
- fire / ice / lightning / poison / holy / shadow = आग / बर्फ़ / बिजली / ज़हर / पवित्र / छाया
- Top issue = सबसे आम समस्या
- Basics (FAQ category) = बुनियादी बातें
- commit = कमिट
- up to date = अप टू डेट
- quarantine = क्वारंटीन
- antivirus exclusions = एंटीवायरस की छूट वाली सूची
- speech bubble = स्पीच बबल
- World map source = दुनिया के मैप का स्रोत
- finish M/G/C = फ़िनिश (मटीरियल/चमक/कॉन्ट्रास्ट)

Places that a native reader should look at first:

- connections.select.fromDefaults, connections.star.reason.role, ui.faq.agentModel.answer and other texts naming the Jobs tab: the tab is called काम, which is also the everyday word for work or task. I put it in quotes outside longer arrow paths; check that it reads as a tab name.
- ui.faq.audioCalls.voice, ui.faq.voices.autoPlay, tts.errors.timeout: the button name आवाज़ (टेक्स्ट टू स्पीच) सेटिंग्स is long and comes from the present name of the Voice job.
- ui.ui.trackercardcolorcontrols.colorsSummary: M/G/C is spelled out in Hindi, so the line is longer; check it on a phone.
- ui.game.gamesurfacecomponent.elements.holy: पवित्र is an adjective beside nouns such as आग and बर्फ़; check it where the element is shown in a sentence.
- chat.settings.ruleset.help: the Roleplay chat settings call a ruleset नियमसेट, the rest of the app mostly रूलसेट. I kept each section's own word.
- ui.personas.personaspritestab.uploadVnStyleSpritesForYourPersonaTheseAre: only the mode name was changed; the text still treats स्प्राइट as feminine, the new texts treat it as masculine.
- ui.connections.connectioneditor.letGameModeGenerateMusicWithThisConnection and ...SoundEffectsWithThisConnection: the Hindi says this connection, the English now says this provider; left because the meaning fits.
- ui.faq.audioCalls.*, ui.faq.pictureModes.default: Audio input mode, Mic recording + Local Whisper, Audio/Video Calls, Call Audio Pipeline and the names of Illustrator's prompts stay English, because the interface shows them in English.
- ui.faq.dataFolder.guide: the guide title Where Marinara Stores Your Data stays English, like the guide titles in the older FAQ texts.
- ui.agents.contextinjectionpanel.injectionsHelp: transcript slice is rendered freely as बातचीत का मूल हिस्सा.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Provider = प्रोवाइडर (was कनेक्शन wherever English no longer says connection)
- Account = अकाउंट (was कनेक्शन in the Decision, audio, import and model picker texts)
- Image / Video / Selfie / Captioning / Generation / Audio / Scene effects model = इमेज / वीडियो / सेल्फ़ी / कैप्शनिंग / जेनरेशन / ऑडियो / सीन इफ़ेक्ट मॉडल (was the same words with कनेक्शन)
- Built-in model = बिल्ट-इन मॉडल (was also डिवाइस पर मॉडल and बिल्ट-इन लोकल मॉडल)
- Game Master = Game Master (was also गेम मास्टर)
- AI GM = AI GM and the AI badges = AI (was एआई गेम मास्टर, एआई)
- Voice (job) = आवाज़ and Voice settings = आवाज़ सेटिंग्स (was आवाज़ (टेक्स्ट टू स्पीच) and आवाज़ (टेक्स्ट टू स्पीच) सेटिंग्स)
- Dictation (job) = डिक्टेशन (was डिक्टेशन (स्पीच टू टेक्स्ट))
- Embedding provider = एम्बेडिंग प्रोवाइडर, Summary provider = सारांश प्रोवाइडर, Decision provider = डिसीजन प्रोवाइडर (was the same words with कनेक्शन)
- Provider test(s) = प्रोवाइडर टेस्ट (was कनेक्शन टेस्ट)
- Service (field in the model editor) = सर्विस (was प्रोवाइडर)
- Shared voice = साझा आवाज़ (was सभी कैरेक्टर की आवाज़)
- Already one name everywhere, nothing changed: Tools = टूल in ui.panels.functionssection.*, Decision model = डिसीजन मॉडल, Model override = मॉडल ओवरराइड, Embedding model = एम्बेडिंग मॉडल, Agent Organizer = Agent Organizer

Messages with a number, and the last new texts:

- short unit for seconds (settings.units.secondsAfterField, game.timer.seconds) = सेकंड, as in settings.units.secondsShort
- keyword match (a count) = मिलान, the same for one and more
- chars in the notes counter = अक्षर, following the 3.0.0 glossary; the old piece said कैरेक्टर, which also means an AI character
- unchanged line / lines = बिना बदली लाइन / बिना बदली लाइनें
- memory chunk / chunks = याद का हिस्सा / यादों के हिस्से, as in ui.chat.memoryRecall.chunkCount
- agent job(s) in the slider value = एजेंट का एक काम / एजेंट के N काम; the old text said एजेंट काम
- calls per turn = कॉल/बारी
- stored vector = स्टोर किया गया वेक्टर (more: स्टोर किए गए वेक्टर)
- proposed a change = बदलाव प्रस्तावित किया (more: किए), as in ui.modals.agentwriteapprovalmodal.agentProposedChange
- tool = टूल; param = पैरामीटर
- source sheets (plural) = स्रोत शीटें
- Follow Main = Main को फ़ॉलो करें; Shuffle and the Shuffle pool = Shuffle, Shuffle पूल
- ComfyUI workflow field = "ComfyUI वर्कफ़्लो" फ़ील्ड, without the word in brackets, because the label now shows 'required' or 'optional' there
- Choose a date = तारीख चुनें

Places that a native reader should look at first:

- ui.ui.spritegenerationmodal.providerType: the English is only a leftover sentence piece and I found no use of the key in the client code, so it was left with कनेक्शन.
- connections.editor.section.advanced: ज़्यादा is the app's word for More; check that it reads as a section title in the model editor.
- ui.panels.ttsconfigcard.allCharactersVoice: साझा आवाज़ is short like the English; check that it is clear who shares the voice.
- home.professorMari.newChat: the Chats panel is called चैट, so the line reads मौजूदा चैट "चैट" में सेव है; the quotes help, but it still repeats the word.
- game.combat.ruleset.preferenceIgnored and game.combat.ruleset.preferencePositions: Narrated stays in Latin script like its own label, next to टर्न-बेस्ड and टैक्टिकल.
- ui.chatSettings.functioncallingsection.*: Chat Settings still says फ़ंक्शन because its English still says Functions, while the Presets tab says टूल.
- Greeting has two words: ग्रीटिंग in the character editor's list and Chat Settings, अभिवादन in editor.tabs.greetings, ui.chat.swipepicker.* and ui.chat.greetingpicker.*. I changed only ui.characters.dialoguetab.closeGreeting; the rest needs one decision.
- chat.settings.makeVersion.*: version is spelled वर्शन there and वर्ज़न in most other texts; left as it was.
- chat.help.actions.*: older wording (संपादित करें, जनरेट, उत्तर) beside एडिट, जेनरेट and जवाब elsewhere; the meaning is right, so it was left.
- chat.settings.ruleset.*: a ruleset is नियमसेट there and रूलसेट in the rest of the app; left, as the glossary records it.
- All _one forms: Hindi uses this form for 0 too, so 0 gets the singular (0 फ़ाइल कॉपी हुई, 0 पिछला सेशन). As far as I saw, most of these texts only appear from 1 upwards.
- Many families read the same in _one and _other (एंट्री, चैट, लोरबुक, कैरेक्टर, इमेज, क्लिप, डिवाइस, सेक्शन, टोकन), because this translation does not inflect these loanwords in the plural. That is intended. Only फ़ाइल, लाइन and शीट take a plural ending.
- ui.characters.spritestab.exportedSpritesAsFolder, exportedExpressionSpritesAsFolder, exportedFullBodySpritesAsFolder: older texts of this tab treat स्प्राइट as feminine, the glossary wants masculine in new texts. I used 'को ... एक्सपोर्ट किया गया', where the verb shows no gender; पूरे शरीर वाले is still masculine. Check that it does not sound stiff for a short message.
- ui.chat.chatsettingsdrawer.schedulesUpToDate_one: says 'the schedule is' in the singular, because it is shown for exactly one character; the English has the plural 'Schedules are'.
- ui.connections.connectioneditor.parallelAgentJobs_*: the label above still says एजेंट काम, the value now says एजेंट के N काम. Check them together on the screen.
- ui.agents.customagentrepositoriesmodal.contentChangesToReview_*: kept the older wording 'कंटेंट बदलाव' without a verb; a native speaker may prefer 'कंटेंट में N बदलाव'.
- ui.gameAssets.gameassetsbrowserview.movedFiles_* and filesFailedToMove_*: 'जगह बदली गई' is kept from the older texts, while the window title says 'ले जाएँ'.
- ui.game.gamesetupwizard.mapExtendsSelectedLorebooks_*: canon = मूल कहानी, kept from the older text; it is a free rendering.
- ui.chat.chatsettingsdrawer.extraCallsPerTurn_*: 'अतिरिक्त कॉल/बारी' is short but a little technical; check that it fits on phones beside the token count.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- MRPG archetypes, also in multiplayer.guest.build*: Blade = तलवारबाज़, Guard = प्रहरी, Scout = स्काउट, Marksman = निशानेबाज़ (as in game.combat.ai.role), Channeler = तत्वसाधक, Hexer = टोनेबाज़, Mender = वैद्य, Herald = अग्रदूत
- MRPG values, with the same word for the long and the short form: Strength = शक्ति, Magic = जादू, Skill = हुनर, Speed = रफ़्तार, Luck = किस्मत, Defense = बचाव, Resistance = प्रतिरोध
- Strength is शक्ति and not ताकत, because ताकत is already the Might of a weapon on the same sheet. Skill is हुनर, because स्किल is the word for the abilities on the Skills tab.
- Stamina = स्टैमिना (ST stays), Pure = प्योर
- Temperaments follow game.combat.ai.adjective.* (घमंडी, सतर्क, डरपोक, क्रूर, अनुशासित, मौकापरस्त, धैर्यवान, रक्षक, लापरवाह, मददगार), except Coordinated = तालमेल-पसंद, Honourable = उसूल-पसंद, Methodical = व्यवस्थित, which stay correct before से
- Date in the World State = तारीख
- Shuffle pool = Shuffle पूल, Shuffle = Shuffle (रैंडम पूल is gone from the changed texts)
- Decision model = डिसीजन मॉडल, Default agent provider = डिफ़ॉल्ट एजेंट प्रोवाइडर, Sound effects account = साउंड इफ़ेक्ट अकाउंट, GM model = GM मॉडल
- Omnibar (region in the UI Editor) = ओम्नीबार since 2026-12-30 (before: Search विंडो, the name that the Search settings use)
- Overworld (game style) = ओवरवर्ल्ड, POV = नज़रिया, boolean chip on a preset variable = चालू/बंद, Lorebook Assistant = लोरबुक असिस्टेंट, folder icon Game = गेम
- command = कमांड, feminine (1 कमांड इस्तेमाल की, 2 कमांड इस्तेमाल कीं)
- turn = बारी / बारियाँ, square = खाना / खाने / खानों, target = निशाना / निशाने / निशानों, discovery = खोज / खोजें
- 'X of Y' texts use wording without an agreeing verb where the form follows Y but the verb would follow X, so '5 में से 1' stays correct (बदलाव होगा, इस्तेमाल में, परास्त, डिलीट / फ़ेल, चुने गए: Y में से X)
- Pure in the combat sheet = प्योर, Stamina = स्टैमिना and Overworld (a game style) = ओवरवर्ल्ड in every text

Places that a native reader should look at first:

- game.combat.ai.adjective.coordinated, .honourable, .methodical: these say तालमेल वाला, उसूलों वाला, सधा हुआ, but the MRPG sheet now says तालमेल-पसंद, उसूल-पसंद, व्यवस्थित. The older words would be wrong grammar in 'from {{temperament}}' ('उसूलों वाला से').
- game.combat.marinara.archetype.*: the class names themselves (Blade, Duelist, Sentinel and so on) come from the shared code in English, so a tree can read तलवारबाज़ with its base class 'Blade' beside it. In ClassicCardSection the line that hides an identical name will now always show the English one.
- game.combat.marinara.archetype.hexer, .mender, .channeler, .herald: टोनेबाज़, वैद्य, तत्वसाधक and अग्रदूत are my choices, since Hindi has no fixed game words here. Check that टोनेबाज़ is not too colloquial and that वैद्य does not sound too much like an Ayurvedic doctor.
- game.combat.marinara.stat.*: full Hindi words instead of three letters, because Hindi has no natural short forms. They looked short enough when I read the grid code, but I have not seen them on a screen. Check प्रतिरोध and रफ़्तार on a phone.
- ui.game.gamecharactersheet.str: the Legacy sheet says ताकत for STR, the MRPG sheet now says शक्ति.
- The Hindi guides (for example hi/game/combat.md) still write Stamina, Strength, Defense, Magic and Resistance in Latin, as the app did until now. They need a follow-up.
- game.style.overworld.title: ओवरवर्ल्ड follows its own description, but game.worldKit.setup.overworldLocked still writes 'Overworld गेम' and game.overworld.region says बाहरी दुनिया.
- game.combat.preference.narrated: left as Narrated, because the glossary and four other texts name it so, although टर्न-बेस्ड and टैक्टिकल beside it are in Hindi script.
- ui.selection.selectedCount_*: always masculine (1 चुना गया, 5 चुने गए), also when images or chats are selected, because the text does not know what is selected.
- game.combat.ruleset.screen.endFoes_*: परास्त is a little more formal than the old हारे. I chose it because it does not change with the number.
- ui.game.gameinventory.stored_*: reworded to 'इसमें रखा है: … · 5 में से 3 लेवल', because 'हैं' was wrong for a single entry.
- chat.replyCheckup.why.replyBudgetCut_*: now feminine (पहले … टोकन थी … घटाई गई), because it speaks of जवाब की सीमा. It assumes that the label with सीमा stands above it.
- ui.chat.greetingpicker.shown_*, ui.chat.swipepicker.count_*: kept अभिवादन from the old texts. The character editor says ग्रीटिंग, and the glossary already lists this as undecided.
- All _one forms are also used for 0 in Hindi, so 0 gets the singular (0 अक्षर मिला, 0 चुना गया). This is normal Hindi, but a native speaker may want to look at counters that can show 0.

These are translation choices, not a native-reader review.

## Whole texts and card wands (2026-12-30)

- The **Undo** in the message after a card wand is glossed (पहले जैसा करें), the `ui/hi.json` string of its key `ui.cards.move.undo`. The other **Undo** buttons stay (वापस लें). `characters/personas.md` still glosses the same key as (वापस लें) in the paragraph about moving cards.
- *Whole* (an item or a summary that is not cut) is **पूरा** (`हर सारांश पूरा जोड़ा जाता है`). *Labeled lines* are **लेबल वाली लाइनें**, and *bullet points* **बुलेट पॉइंट**.
- *Too many sources* is **सोर्स बहुत ज़्यादा हैं**, not **बहुत बड़ा है**, because only the number of sources is limited now.

## The omnibar by name (2026-12-30)

- The app's search has a name of its own now: **ओम्नीबार**, masculine, in the interface texts and the guides (`onboarding.omnibar.*`, `home.browser.omnibar*`, `home/tutorial.md`, `home/welcome.md`). The first mention explains it: `यानी Marinara का सर्च बार`. The region of the UI Editor (`settings.appearance.uiStyles.regions.omnibar`) uses it too, instead of Search विंडो.
