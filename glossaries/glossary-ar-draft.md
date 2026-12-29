# Arabic (ar) — conventions draft

**Status: DRAFT — no Arabic pack exists.** The ar cycle is held pending an
explicit maintainer go-ahead. This file preserves the Arabic conventions worked
out during the RTL viewer scoping (2026-08-02) and hardened by the RTL viewer
PR (#4489, shipped), so the eventual translation cycle doesn't start from zero.
Unlike the other glossaries, nothing here can cite pack evidence yet; every
rule is a recorded scoping ruling, to be confirmed or amended when the pack is
actually built.

## Language & register

- **Undiacritized Modern Standard Arabic.** No dialect, no tashkeel outside
  genuinely ambiguous single words.
- Orthography is part of searchability, not just correctness:
  - **Hamza carriers are never folded** — أ / إ / آ are not ا.
  - **ة is not ه**; **ي is not ى.** These two are NOT reliably
    machine-checkable — native-reader QA is a standing stage from file 1, not
    a final pass.
  - **NFC mandate**, plus a grep for the presentation-forms ranges
    (U+FB50–U+FDFF, U+FE70–U+FEFF), which must never appear.
- Split-spelling audits (hamza variants, ة/ه, ي/ى) play the role the
  ideographic-search runtime probes played for the CJK packs: search the
  rendered pack for both spellings of sampled terms; the wrong spelling must
  return zero results.

## Typography & mechanics

- **Zero tolerance for invisible characters**: no LRM/RLM, no tatweel (ـ), no
  ZWJ/ZWNJ. Direction is handled by the viewer (per-doc `dir` keyed off
  `doc.language`), never by embedded control characters.
- **ASCII digits only.** A Devanagari-style exception does not exist here for
  a hard technical reason: `١.` at the start of a list item silently degrades
  to a paragraph — the markdown renderer's ordered-list regex matches `\d`
  (ASCII) only.
- **Quotes: «…»** for Arabic prose quoting; English UI strings inside them
  stay byte-exact.
- **Backtick mandate for direction-fragile inline literals**: `50%`, dates,
  `8-bit`, and similar digit/Latin fragments visually reverse when set in RTL
  prose — put them in inline code, which the viewer forces LTR. Also
  `MARI_DATA_DIR`-style identifiers: outside code, the ASCII-`\w`
  italic-lookaround in the renderer can eat the underscores.
- **Arrow paths stay ALL-English with →** (Settings → General → …), with the
  Arabic gloss outside the path, covering the whole path — never a mixed
  half-translated path.

## Viewer facts the pack can rely on (shipped in #4489)

- The pack ships WITH its selector row: the ar entry in `DOCS_LANGUAGE_LABELS`
  carries `direction: "rtl"`, plus the `DIR_LABELS_BY_DOCS_LANG` ar map and
  SettingsPanel aliases, landing in the same PR as the pack so the selector
  never offers a missing pack. A regression asserts the direction contract.
- Per-doc direction is keyed off `doc.language`, so English-fallback docs in a
  partial pack render LTR correctly.
- Inline code and fences are forced LTR; `:---`/`---:` table alignment maps to
  start/end; the docs-reader isolation class scopes RTL fixes away from chat.
- Known open question from scoping §5 (maintainer): whether modal chrome keeps
  mirroring under an ar UI locale (recommended) or pins LTR — re-raise at
  cycle start.

## Process notes for the eventual cycle

- Native-reader QA from the first file, not the last (the ة/ه and ي/ى classes
  make late QA unaffordable).
- Glossary preview rows AR-1..AR-11 lived in the original scoping report
  (§4), which was lost with the first-generation glossaries; the rules above
  are the surviving substance. Term-table work (prompt, token, lorebook,
  agent, …) starts fresh at cycle time and must follow the same
  evidence-and-banned-alternates format as the shipped glossaries.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Backfill Trackers = استكمال المتتبعات
- Scene Summary = ملخص المشهد
- Masks = الأقنعة
- masked phrase = عبارة مقنعة
- Quick Access = الوصول السريع
- Out of character = خارج الشخصية
- Text a character = مراسلة شخصية
- Speak as = التحدث بلسان شخصية
- Guide the reply = توجيه الرد
- Random event = حدث عشوائي
- Source mode = وضع المصدر
- Weather effects = تأثيرات الطقس
- More = المزيد
- Reduce motion and effects = تقليل الحركة والمؤثرات
- Player Setup = إعداد اللاعب
- Icon packs = حزم الأيقونات
- influence (linked chat) = تأثير
- Pending Influences = التأثيرات المعلقة
- Story phone = هاتف القصة
- Shared time = الوقت المشترك
- Follows / Leads / Together = تتبع / تقود / معا
- Redraft = إعادة الصياغة
- Out of date = قديم
- Voice script & takes = النص الصوتي والتسجيلات
- take = تسجيل
- Re-summarize = إعادة التلخيص
- Private notes = الملاحظات الخاصة
- Get reply now = الحصول على رد الآن
- Float {{panel}} = فتح {{panel}} في نافذة عائمة
- Background Requests = طلبات الخلفية
- Marinara notices = تنبيهات Marinara
- Engine (this app) = المحرك
- Report a problem = الإبلاغ عن مشكلة
- Image appearance = المظهر في الصور
- GM voice = صوت مدير اللعبة
- Older Summaries = الملخصات الأقدم
- Recent History = السجل الحديث
- Others' Public Faces = الصور العلنية للآخرين
- Negative tags = الوسوم السلبية
- Professor Mari presets = إعدادات Professor Mari المسبقة
- Office Mari = Mari المكتبية
- Classic Mari = Mari الكلاسيكية
- Golden Chad Mari = Mari الذهبية الجبارة
- After-Party Mari = Mari بعد الحفلة
- Party Mari = Mari في الحفلة
- Feral Raccoon Mari = Mari الراكون المتوحش
- Safari Mari = Mari السفاري
- Backup & Restore = النسخ الاحتياطي والاستعادة
- Server & Updates = الخادم والتحديثات
- Custom Script Tools = أدوات النصوص البرمجية المخصصة
- Guided re-roll = إعادة رمي بتوجيه
- dice (few) = أحجار نرد
- Settings paths (A → B) = «أ» ← «ب»

Places that a native reader should look at first:

- ui.agents.agenteditor.connectionOverride: out of date. English now says "Model override", the Arabic still says connection override (تجاوز الاتصال).
- omnibar.aside.downloadAgents, ui.agents.agentcatalogview.downloadAgents: out of date. English now says "Agent Organizer", the Arabic still says "Download agents" (تنزيل الوكلاء).
- omnibar.categories.connection, ui.chat.homeprofessormarichat.connection, ui.connections.connectioneditor.embeddingConnection, ui.chat.chatsettingsdrawer.selfieConnection: English moved to provider/model, the Arabic still says connection (اتصال).
- ui.panels.functionssection.*: English says "tools", the present Arabic still says functions (الدوال), while the new texts use أدوات.
- Existing _other forms with a plural noun after the number (for example the models_other text in the connections list, "{{count}} نماذج", and similar ones for accounts, agents and sources): they read wrong for 100 and above. They were not in my list, so I left them.
- Existing pack, general: it mixes texts with and without vowel marks, صورة ذاتية and سيلفي for selfie, الإدخالات and المدخلات for entries, and الشخصية and السمات الشخصية for Personality. I followed the more common form near each text.
- Texts naming the agent "World State": the name stays in Latin letters because the agents list shows it that way, while the label in the game display is حالة العالم. A native speaker may prefer one name.
- Help texts for avatar style, chat list background, game dialogue display, thought bubbles and tracker panel size: they name options in English inside «…», because the app shows those options in English only (see englishProblems). They need new wording once the options are localized.
- ui.modals.whatsnewmodal.release254.*: outfit, item and chat names (Midnight masquerade, House uniform, Moonlit compass, Night Shift, The Last Departure, The Lantern Ball) stay in English because the screenshots show them so.
- Professor Mari preset names and jokes (Golden Chad, Feral Raccoon, After-Party): humour carried over freely, a native speaker should check the tone.
- ui.cards.appearanceImageTags.negativeTagsPlaceholder: kept as English tags, since image models expect English.
- kindPlural.*_two: worded "من الوكلاء" and so on, which is right only inside the sentence "created {{count}} {{things}}". If the word is ever shown elsewhere, it needs a plain dual.
- Dual forms without a number (for example starred_two, اثنان): correct Arabic, but shorter than the neighbouring counts, so worth a look in place.
- multiplayer.host.tailscaleCommand: left in English, it is a command.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Latest Stable (channel) = أحدث إصدار مستقر (Staging and UAT stay in English)
- None (avatar style) = بلا
- Glued Side Panel = لوحة جانبية ملتصقة
- Small Circles / Small Rectangles = دوائر صغيرة / مستطيلات صغيرة
- Classic Dialogue Box = مربع حوار كلاسيكي
- History Above Dialogue Box = السجل فوق مربع الحوار
- Active & Hovered = النشطة وتحت المؤشر
- Every Row = كل الصفوف
- Bubbles / Linear = فقاعات / خطي
- Straight / Typographic (quotes) = مستقيمة / طباعية
- Docked / Floating = مثبتة / عائمة
- Compact / Standard / Expanded = مضغوط / قياسي / موسع
- Popular NSFW = محتوى NSFW الشائع
- AND Any / AND All / NOT All / NOT Any = مع أي منها / مع الكل / ليس الكل / ولا أي منها
- Fired (sort) = مرات الإطلاق
- vectorized = محول إلى متجهات
- Lorebook Marker = علامة كتب المعرفة
- Listbox / Radios = مربع قائمة / أزرار اختيار
- tracker art = صورة التتبع
- wand = العصا
- feather = تنعيم الحواف
- slice = تقسيم
- nudge = إزاحة
- material = الخامة
- surface = السطح
- Stage: Ambient / Blurred / Simple / Spotlight = محيطي / ضبابي / بسيط / ضوء مسلط
- idle loop / talking loop = مقطع الخمول المتكرر / مقطع التحدث المتكرر
- prompt override = تجاوز الموجه
- Model override = تجاوز النموذج
- Automation & Addons = الأتمتة والملحقات
- Trigger Cadence = وتيرة التشغيل
- concurrency limit = حد الطلبات المتزامنة
- Plot arcs = مسارات الحبكة
- Strict lore = كتب المعرفة فقط
- QTE = استجابة سريعة
- talkativeness = ثرثرة
- check-in = تواصل
- HTML artifact = قطعة أثرية بتنسيق HTML
- Player Setup = إعداد اللاعب
- Tool (was Function) = أداة
- Stream responses = البث المتدفق للردود

Places that a native reader should look at first:

- omnibar.categories.connection, ui.chat.homeprofessormarichat.connection, ui.connections.connectioneditor.embeddingConnection, ui.chat.chatsettingsdrawer.selfieConnection: the glossary lists them as out of date, but I left them as اتصال. About 130 older texts use اتصال where the English now says provider, model or account, so they need one pass together.
- Names that the older pack words in two ways, which I did not unify: World State / حالة العالم; Music DJ / منسق الموسيقى; HUD widgets عناصر واجهة المعلومات / عناصر عرض المعلومات; JSON / جيسون; entry إدخال / مدخل; NPC غير لاعبة / غير القابلة للعب / ثانوية; tracker panel لوحة المتتبعات / لوحة التتبع.
- ui.cards.cardrpgfields.poolNumber (المخزون) and ui.game.gamecharactersheet.poolNumber (المورد): the RPG pool has two names, each following its own neighbours. One word should be chosen.
- settings.agentImports.results.character_tracker_update.label: translated as متتبع الشخصيات, while ui.chat.chatsettingsdrawer.autoActiveCharacters.tracker and the six mentions I left out keep Character Tracker in English.
- ui.panels.regexsection.regexes: the section is named التعبيرات النمطية, but regex scripts are called نصوص Regex elsewhere. In navigation.sidebarHelp.presets I now quote the section's own name.
- ui.ui.trackercardcolorcontrols.stage: the older translation المرحلة means a phase, not a stage backdrop. It was not in my lists, so I left it.
- ui.chat.slash.usage.guided, ui.chat.slash.usage.video, ui.connections.connectioneditor.youDonTWantThisSettingOn: older translations that no longer match the present English. They were not in my lists, so I left them.
- settings.search.mariPermissionsMode.description, generationParameters.reasoningEffort.codexHelp, connections.audioGeneration.speechSettingsHelp: older texts that still quote option names or a path in English. Not in my lists.
- ui.modals.whatsnewmodal.release251.paragraphs.avatars2dSetup and other old release notes still name the button as تنزيل الوكلاء (Download Agents). Not changed.
- ui.chat.conversationview.awayRepliesSoon, busyRepliesLater, typing_*, and the combat log and party texts: masculine forms are used for characters whose gender is unknown.
- ui.game.gamesetupwizard.tones.*, genres.* and difficulties.*: words such as campy, gritty, brutal and whimsical are judgement calls.
- ui.botBrowser.sort.fresh, ui.chat.conversationcommands.lastCard, crossPost and ticTacToe, the coin sides صورة / كتابة, the combat log phrasing and the reputation words: a native player should read these in place.
- ui.lorebooks.lorebookentryrow.logic*: very short labels for the selective logic. Check that the four options are clear side by side.
- ui.panels.advancedsettings.latestChannelFallback: رسمي was chosen to fit the sentence the app assembles around it.
- ui.ui.gifpicker.fileThenSearchAgain: drops the word 'file', because the sentence is assembled around .env.
- mari.table.*_two: من الوكلاء and similar read correctly only after a number.
- ui.ui.generationparameterseditor.sendParameter and generation.parameterError.*: the errors tell the user to turn on sending a parameter, but the switch shows no such visible label.
- Plural keys whose English has no {{count}}, such as agents.failure.many_zero: the zero form exists for completeness and probably never appears.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- commit (Git) = إيداع
- ComfyUI workflow (one) = مسار عمل
- proxy = خادم وكيل, reverse proxy = خادم وكيل عكسي (reverse proxy)
- updater = أداة التحديث
- batch files = ملفات الدفعات (batch)
- Top issue (FAQ category) = مشكلة شائعة
- Voice settings = إعدادات الصوت (تحويل النص إلى كلام)
- Decision settings = إعدادات القرار
- voice ID = معرف الصوت
- Embedding provider = مزود التضمين
- Embedding model = نموذج التضمين
- Provider = المزود
- Selfie model = نموذج الصور الذاتية
- Built-in model (decisions) = النموذج المدمج (القرارات)
- Stage (tracker card) = الخلفية
- Tools tab in Presets = تبويب «الأدوات» في «الإعدادات المسبقة»
- elements: fire نار, holy نور مقدس, ice جليد, lightning برق, poison سم, shadow ظل
- None (wrap format) = بلا
- GitHub/Git checkout = نسخة Git (checkout)

Places that a native reader should look at first:

- ui.game.gamesurfacecomponent.elements.holy: نور مقدس (holy light) is used because the word goes after a noun in the combat sentences; مقدس alone would read as an adjective. A player should check it in place.
- ui.faq.proxy.* and older settings.accessStatus.* texts: وكيل means both agent and proxy in this pack. The FAQ says خادم وكيل to keep them apart, the older texts say only وكيل.
- settings.agentImports.review.functionsSkipped_two, reportProblem.intro_two, ui.cards.wardrobe.transfer.capWarning_two, ui.characters.schedulemanager.generationSummary_two, ui.panels.regexsection.importedWithSkipped_two: the number stands in parentheses after the dual form, because the checker wants the placeholder kept.
- ui.panels.videogenerationsettings.durationRange_*: written as من ... إلى ... ثانية instead of a dash, so that the numbers do not swap places in right-to-left text.
- ui.ui.trackercardcolorcontrols.colorsSummary: the English initials M/G/C are spelled out as الخامة, التوهج, التباين, so the line is longer than the English. Check it on a phone.
- ui.chat.slash.selfie.withTooMany_*: worded neutrally with the number at the end, so all six forms are the same.
- multiplayer.guest.fightLift: ارتفاع الرفع is a short label for 'How high to lift them'. A tabletop player should check it.
- ui.faq.gameBackground.answer: Game Assets is موارد اللعبة in the game toolbar, but other older texts say أصول.
- Selfie is صورة ذاتية here, while some older texts say سيلفي.
- ui.lorebooks.expandeddrawer.secondaryKeysHelp uses مدخل for entry like its neighbours in the drawer, while the lorebook editor says إدخال.

These are translation choices, not a native-reader review.
