# Korean (`ko`) documentation-pack glossary

## Provenance

This is the **second-generation** Korean glossary. The original working glossary written during the
`ko` translation cycle was lost to temp-directory cleanup, so this file was **re-derived on
2026-09-01** from, in authority order:

1. **The shipped `ko` pack itself** (125 files on the `docs-i18n` branch) — the ground truth. Every
   prescriptive rule below either cites a pack file that demonstrates it, or is explicitly labelled
   a **[recorded ruling]**.
2. **The pack's shipping PR decision write-up** — [Pasta-Devs/Marinara-Engine#4374](https://github.com/Pasta-Devs/Marinara-Engine/pull/4374),
   plus its companion UI-string PR [#4376](https://github.com/Pasta-Devs/Marinara-Engine/pull/4376)
   (`ko.json` fixes that the docs review surfaced).
3. **The 2026-09-01 mirror-cycle terminology notes** (`prd-notes-ko.md`) — evidence-backed choices
   made while mirroring drifted guides into the pack the same day.
4. **`packages/client/src/localization/locales/ko.json`** — the app's shipped Korean UI translation,
   which is the authority for every UI-label gloss.

Rules are stated as they hold **in the pack as shipped**, not as they were originally aspired to.
Where the pack deviates from a rule, the deviation is listed in
[§7.3 Known pack residuals](#73-known-pack-residuals) rather than silently smoothed over.

Citations are `path:line` relative to the pack root (`docs-i18n:ko/`). Counts were taken by
mechanical census over all 125 `.md` files on 2026-09-01.

**Verification pass (2026-09-01).** Every terminology row, every typography claim and every
`path:line` citation in this file was re-checked against the pack. The register census (§1), the
Latin-name particle table (§2), the Unicode/typography table (§4) and the `ko.json` gloss samples
(§5) reproduced exactly. Corrections were applied where the pack disagreed — chiefly six terms that
were listed as banned but are live in a different sense (now §6.4), the navigation-path counts in §5
rule 9, and the gloss total. Four residuals found during this pass were added as **R5**–**R8**; of
these **R8 is a content gap** (two English sections with no Korean counterpart) rather than a
consistency wrinkle, and is the one worth fixing first. Two §7.1 checks that claimed "all pass" did
not — checks 15 and 16 — and now state their real results.

Claims that cannot be checked against the shipped pack — process rulings, historical counts from the
original cycle, and engine behaviour — are marked **[recorded ruling]** and were left as received.
Where a recorded ruling is contradicted by the shipped pack, the pack wins and the ruling is
annotated (see §6.5 on the "163 mismatches" figure).

---

## 1. Register & address

| Rule | Evidence |
|---|---|
| **합니다체** throughout. Declaratives end `-습니다` / `-ㅂ니다` / `-입니다`. Census: 3,684 `습니다`, 3,042 `합니다`, 2,064 `입니다`. | `CONFIGURATION.md:3`, `FAQ.md:7` |
| **Imperatives are `~하세요`**, never `~하십시오`, `~해 주세요`, `~바랍니다`, or bare `~해라`. Census: 3,073 sentence-final `세요.`; **0** occurrences of `십시오`, `해 주세요`, `바랍니다`, `해라`. | `INSTALLATION.md:49`, `FAQ.md:13` |
| **해요체 and 한다체 are banned.** Census: 0 sentence-final `-어요/-아요`, 0 sentence-final `-ㄴ다.` in prose. | pack-wide census |
| **당신 is banned.** Korean drops the subject; 당신 reads confrontational in documentation. Census: **0** occurrences pack-wide. Second person is expressed by omission, or by 내/나 from the reader's viewpoint ("내 컴퓨터", "자신의 호스트 IP"). | `FAQ.md:9`, `INSTALLATION.md:43` |
| **저희 / 우리 are effectively banned** for the product's voice — the product is named, not personified as "we". Census: 0 `저희`; 2 `우리` (generic, non-product). Prose says **Marinara**/**Marinara Engine** does X. | `CONFIGURATION.md:24` ("Marinara는 … 매번 묻습니다") |
| **Gender-neutral by construction.** Korean docs carry no grammatical gender; the pack never assigns a gender to the reader, to characters generically, or to Professor Mari. Refer to the reader by role ("사용자", "서버 운영자") or by omission. | `CONFIGURATION.md:61` ("환경 변수는 서버 운영자의 허가이고…") |
| **Guide-opening formula:** a user-facing guide opens `이 가이드에서는 …를 설명합니다.` / `…를 안내합니다.` **108 of 125** files use it. The 17 exceptions are the 11 `development/` PRDs and audits (engineering memos) plus `agents/hierarchical-maps.md`, `chats/settings-profiles.md`, `extending/personal-extensions.md`, `extending/writing-personal-extensions.md`, `game/storyboard.md`, `media/comfyui.md` — reference pages that open with a definition instead. | `lorebooks/overview.md:3`, `prompts/presets.md:3`, `agents/agents-overview.md:3` |
| **Headings are noun phrases**, usually `-기` verbal nouns (411 of 1,861 headings end in `기`). FAQ-style headings are the one exception: **24** headings end in `?` — 19 in `-나요?`, 5 in `-인가요?` / `-한가요?`. Never imperative headings. | `INSTALLATION.md:5` (`## 플랫폼 고르기`), `FAQ.md:5` (`## …어떻게 하나요?`), `FAQ.md:49` (`…무엇인가요?`) |
| **Exclamation marks are rare** (34 pack-wide, mostly inside quoted UI strings or code). Prose is declarative. | pack-wide census |

---

## 2. Product, feature & mode names

**Core rule — product and feature names stay in Latin script.** They are never transcribed into
Hangul. This is the rule that PR #4376 enforced back into `ko.json` (미니 마리의 깜짝 방문 →
`Mini Mari의 깜짝 방문`).

| Category | Treatment | Evidence |
|---|---|---|
| Product name | `Marinara Engine` / `Marinara` — Latin, never 마리나라. | `CONFIGURATION.md:7`, `FAQ.md:7` |
| Chat modes | `Conversation`, `Roleplay`, `Game Mode` — Latin, **glossed on first use in a file** in the bold-label form of §5: `**Conversation**(대화)`, `**Roleplay**(롤플레이)`, `**Game Mode**(게임 모드)`; bare Latin thereafter. | `FAQ.md:53-55`, `integrations/discord-mirror.md:3` |
| In-app surfaces | `Preset Editor`, `Character Editor`, `Card Browser`, `Memory Recall`, `World Maps`, `Peek Prompt`, `Professor Mari`, `Noodle`, `Impersonate` — Latin. Glossed once if the app ships a Korean string for them. | `prompts/presets.md:1`, `agents/memory.md:3`, `chats/peek-prompt.md:1` |
| Platform/vendor names | `Termux`, `Docker`, `Podman`, `Android`, `Node.js`, `GitHub`, `Discord`, `Tailscale`, `ComfyUI` — Latin. | `INSTALLATION.md:20,35`, `installation/containers.md:10` |
| Acronyms | `HUD`, `NPC`, `GM`, `PWA`, `APK`, `TTS`, `LTS` — Latin. Glossed on first use where a reader needs it: `NPC(플레이어가 아닌 캐릭터)`, `PWA(Progressive Web App, 앱처럼 설치할 수 있는 웹사이트)`, `LTS는 Long Term Support(장기 지원)의 줄임말`. | `game/dice-and-skill-checks.md:68`, `FAQ.md:43`, `UPGRADING.md:46` |
| Concept nouns that are *not* names | Translated: 에이전트, 로어북, 프리셋, 페르소나, 캐릭터 카드, 연결, 채팅. A **name** is capitalised in the English source and identifies a specific surface; a **concept** is lowercase and gets Korean. | `agents/agents-overview.md:3` (panel `**Agents**(에이전트)` vs. concept 에이전트) |
| Code literals | Byte-identical, never translated, never glossed: `start.sh`, `.env`, `DATA_DIR`, `termux-wake-lock`, `{{user}}`, `agents.json`. | `FAQ.md:9`, `TROUBLESHOOTING.md:326` |

### Carrier nouns

A Latin name may take a Korean **carrier noun** when the English relies on capitalisation alone to
signal the category: `**Lorebooks**(로어북) 패널`, `**Agents** 패널`, `Marinara 폴더`,
`Discord 채널`, `릴리스 채널`. The carrier is chosen so the sentence still parses when the reader
is on the English UI. Evidence: `lorebooks/overview.md:3`, `agents/custom-agents.md:42`,
`TROUBLESHOOTING.md:39`, `integrations/discord-mirror.md:3`.

### Particles after Latin names — the batchim rule

**A particle after a Latin name agrees with the batchim of the name's *Korean reading*, not with its
English spelling.** The pack is 100% consistent on this; a census of every name+particle site found
**zero** counterexamples for the names below.

| Name | Korean reading | Batchim | Particles used in the pack | Evidence |
|---|---|---|---|---|
| Marinara Engine | 마리나라 엔진 | ㄴ | 은 / 이 / 을 / 으로 / 과 (17 / 37 / 24 / 4 / 1) | `CONFIGURATION.md:7` |
| Marinara | 마리나라 | none | 는 / 가 / 를 (209 / 259 / 115) | `CONFIGURATION.md:24` |
| HUD | 에이치유디 | none | **와** (11), 는 (5), 가 (1) — never 과/은/이 | `agents/agents-overview.md:73` |
| Noodle | 누들 | ㄹ | **이** (20), **은** (10) — never 가/는 | `FAQ.md:117` |
| Termux | 터먹스 | none | **를** (15), 가 (7), 는 (5) — never 을/이/은 | `FAQ.md:45` |
| Conversation | 컨버세이션 | ㄴ | 은 (15), 을 (13), 이 (7) | `chats/connected-chats.md:55` |
| Roleplay | 롤플레이 | none | 와 (36), 는 (13) | `roleplay/scenes.md:82` |
| Game Mode | 게임 모드 | none | 는 (23), 가 (7) | `FAQ.md:55` |
| World Maps | 월드 맵스 | none | 는 / 를 / 가 | `agents/hierarchical-maps.md:785` |
| Node.js | 노드제이에스 | none | 와 (6), 가 (5) | `INSTALLATION.md:28,35` |
| Docker | 도커 | none | 와 (4), 는 (2), 를 (1) | `installation/containers.md:10` |

Practical consequence: `Windows와`, `Android와`, `Docker와` (vowel-final readings) but `Noodle은`,
`Marinara Engine은`, `Conversation은` (consonant-final readings).

### What stays English with no Korean at all

Command output, error strings the user must match on screen, file names, env-var names, JSON keys,
and shell commands. Quoted UI text the app does **not** translate stays English inside ASCII double
quotes: `"This parameter is sent to the model"` (`TROUBLESHOOTING.md:129`).

---

## 3. Core terminology

Evidence column gives one pack file that shows the term in use. "Banned alternates" are forms that
must **not** appear as a rendering of that English term; every one listed below was verified at
**0 occurrences** pack-wide in that sense on 2026-09-01.

Two cautions when you re-run this census:

- **A banned form may be a live word in a different sense.** 접속, 갱신, 반영, 시간 제한, 안내 문구,
  복구 and 대화 are all *in use* in the pack with meanings of their own — they are not banned
  outright, only as substitutes for the term in that row. They are listed in
  [§6.4 Deliberate semantic splits](#64-deliberate-semantic-splits), not here.
- **Substring matching produces false hits.** Korean has no word delimiter. A plain `grep` for 램
  returns 52 matches, all inside 프로그램 / 다이어그램 (standalone 램: **0**); 넘기기 returns 2, both
  the verb 넘기다 "to exceed" (`lorebooks/entries.md:207`, `media/comfyui.md:53`), not "swipe"; 다운
  returns 108, all 다운로드 / 다운그레이드 / 드롭다운 / 쇼다운, never "crashed". Anchor the pattern or
  check every hit by hand.

| English | Pack term | Banned alternates | Evidence |
|---|---|---|---|
| prompt | 프롬프트 | 프롬트, 프람프트 | `agents/memory.md:9` |
| prompt preset | 프롬프트 프리셋 | 프리세트, 프리셋트 | `prompts/presets.md:3` |
| preset (noun) | 프리셋 | 사전 설정 | `prompts/presets.md:5` |
| token | 토큰 | 토큰수(closed), 토우큰 | `lorebooks/token-budgets.md:3` |
| token budget | 토큰 예산 | 토큰예산 (closed form banned) | `lorebooks/token-budgets.md:1` |
| lorebook | 로어북 | 로어 북, 설정집, 세계관집 | `lorebooks/overview.md:3` |
| character card | 캐릭터 카드 | 캐릭터카드 (closed form banned) | `characters/creating-and-editing-characters.md:5` |
| chat (the app object — a chat thread) | 채팅 (1,992 uses) | 챗 — **not** 대화, which is a live word in three other senses (§6.4) | `chats/managing-chats.md:1` |
| message | 메시지 | **메세지** | `chats/messages.md:1` |
| swipe | 스와이프 | 스와입, 넘기기 | `chats/messages.md:1` |
| regenerate | 재생성 | 재생산 | `chats/messages.md:1` |
| generate again (distinct concept) | 다시 생성 | — | `game/map-time-weather.md:47`, `settings/settings-overview.md:98` |
| agent | 에이전트 | 대리자, 에이젼트 | `agents/agents-overview.md:3` |
| connection (provider link) | 연결 | 커넥션 — **not** 접속, which is live in the network sense (§6.4) | `connections/connecting-to-a-provider.md:3` |
| AI provider | AI 제공자 | 공급자, 프로바이더 | `connections/connecting-to-a-provider.md:3` |
| persona | 페르소나 | 퍼소나, 인격 | `characters/personas.md:3` |
| NPC | NPC (Latin), first-use gloss `NPC(플레이어가 아닌 캐릭터)` | 엔피씨 | `game/dice-and-skill-checks.md:68` |
| tracker | 트래커 | 트랙커, 추적기(bare) | `roleplay/hud-and-trackers.md:25` |
| launcher | 런처 (91 uses) | **실행 스크립트** (0 uses; see note) | `UPGRADING.md:37,42`, `CONFIGURATION.md:278` |
| start script (the files) | 시작 스크립트 | — (used only for the literal `start.sh`/`start.bat`/`start-termux.sh` trio) | `FAQ.md:9` |
| update (software/package) | 업데이트 / 업데이트하다 | 업뎃 — **not** 갱신, which is live for record updates (§6.4) | `UPGRADING.md:118` |
| apply (an update, a setting) | 적용 / 적용하다 | — **not** 반영, which is live for "takes effect" (§6.4) | `UPGRADING.md:118`, `CONFIGURATION.md:237` |
| release | 릴리스 | **릴리즈** (0 pack-wide; also normalized in `ko.json` by PR #4376) | `connections/local-model.md:60` |
| release channel | 릴리스 채널 | 업데이트 채널, 배포 채널 | `installation/windows.md:201`, `CONFIGURATION.md:237` |
| channel (Discord) | 채널 | 채널방 | `integrations/discord-mirror.md:3` |
| checkout (git working tree) | 체크아웃 | 체크 아웃 — **not** 작업 사본, which is the editor's *working copy* of a map/definition and unrelated to git (12 uses, `agents/hierarchical-maps.md:96`) | `TROUBLESHOOTING.md:39`, `CONFIGURATION.md:238` |
| wake lock | **wake lock** (untranslated English noun) | 웨이크 락, 절전 잠금 | `TROUBLESHOOTING.md:324` |
| battery optimization | 배터리 최적화 (idiom: `배터리 최적화 대상에서 제외`) | 배터리 절약, 배터리 세이버 | `TROUBLESHOOTING.md:326,332` |
| background activity | 백그라운드 활동 | 백그라운드 동작 | `TROUBLESHOOTING.md:332` |
| run in background | 백그라운드 실행 | 후면 실행 | `TROUBLESHOOTING.md:326` |
| foreground | 포그라운드 | 전면 | `TROUBLESHOOTING.md:332` |
| add-on (Termux extras) | 부가 기능 | 애드온(reserved: `Settings → Addons` gloss) | `TROUBLESHOOTING.md:326` |
| Addons (the settings section) | 애드온 | — | `extending/personal-extensions.md:3` |
| memory (RAM) | 메모리 — idioms `메모리에 유지`, `메모리로 올라오다`, `메모리에서 내리다` | 램 (0 standalone; grep hits are 프로그램/다이어그램), 기억장치 | `CONFIGURATION.md:155,156` |
| in-memory | 인메모리 | 인 메모리, 메모리 내 | `development/architecture-map.md:95` |
| load into memory | 메모리로 읽어 들이다 | 메모리에 로드 | `development/file-storage.md:39` |
| Memory Recall (the feature) | `Memory Recall`(기억 회상) — **기억**, kept distinct from 메모리 (RAM) | 메모리 회상 | `agents/memory.md:3` |
| least-recently-used | `가장 오래전에 사용한 것` (no loanword; follows the pack's 오래 idiom) | LRU, 최소 사용 | `CONFIGURATION.md:155`; cf. `chats/managing-chats.md:97` "활동한 지 오래된 채팅" |
| cache | 캐시 | **캐쉬** | `CONFIGURATION.md:322` |
| backup | 백업 | 백엎, 예비 저장 | `data/backup-and-restore.md:1` |
| restore (from a backup/profile) | 복원 | 복구 — live, but for *recovery/repair* (§6.4) | `data/backup-and-restore.md:1,79` |
| snapshot | 스냅샷 | **스냅숏** (the 국립국어원 form — deliberately not used; `ko.json` uses 스냅샷) | `chats/branches.md:26`, `development/architecture-map.md:95` |
| crash | 크래시 / 크래시 복구 | 추락, 다운 | `development/architecture-map.md:95`, `TROUBLESHOOTING.md:330` |
| conflict | 충돌 | 컨플릭트 | `development/file-storage.md:35` |
| frozen (process) | 동결 / 동결된 | 얼어붙은, 프리즈 | `TROUBLESHOOTING.md:330` |
| extension (the feature) | 확장 / 확장 기능 | 익스텐션 | `extending/personal-extensions.md:1` |
| Personal Extensions | `Personal Extensions`(개인 확장) | 개인용 확장 | `extending/personal-extensions.md:3` |
| External Extensions | `External Extensions`(외부 확장) | 외부 확장 프로그램 | `CONFIGURATION.md:57` |
| custom (in prose) | 사용자 지정 (210 uses) | 커스텀 in prose; 맞춤 | `CONFIGURATION.md:31` |
| Custom X (as a UI label gloss) | 커스텀 — **only** when `ko.json` ships 커스텀 for that label | — | `agents/agents-overview.md:29`, `game/hud-widgets.md:11` |
| content | 콘텐츠 | **컨텐츠** | `CONFIGURATION.md:65` |
| data | 데이터 | **데이타** | `data/where-data-is-stored.md:1` |
| directory | 디렉터리 | 디렉토리 | `TROUBLESHOOTING.md:245` |
| context | 컨텍스트 | 콘텍스트 | `agents/approvals-and-agent-suite.md:79` |
| embedding | 임베딩 | 임배딩 | `lorebooks/semantic-search.md:11` |
| asset | 에셋 | 애셋, 자산 | `game/game-assets.md:1` |
| schedule | 스케줄 | **스케쥴** | `conversation/schedules.md:1` |
| webhook | 웹훅 | 웹 훅 | `chats/connected-chats.md:83` |
| checksum | 체크섬 | 체크썸 | `connections/local-model.md:60` |
| profile | 프로필 | 프로파일 | `chats/settings-profiles.md:1` |
| secret (admin/local secret) | 시크릿 | 비밀 키, 암호 | `CONFIGURATION.md:229` |
| access control | 접근 제어 | 액세스 제어 | `FAQ.md:9` |
| timeout (the named setting / env var) | 타임아웃 | — **not** 시간 제한, which is live for an unnamed execution limit (§6.4) | `CONFIGURATION.md:199,201` |
| timed out (the event) | 시간 초과 | 타임아웃됨 | `media/comfyui.md:53`, `TROUBLESHOOTING.md:330` |
| placeholder (field hint) | 플레이스홀더 | — **not** 안내 문구, which is live when prose *describes* the on-screen hint (§6.4) | `characters/personas.md:27`, `chats/connected-chats.md:83` |
| placeholder (substituted token / stand-in) | 자리 표시자 for `{{macro}}`-style tokens | 플레이스홀더 in the `{{macro}}` sense — but see residual **R5**, the ComfyUI/LTX `%token%` docs use 플레이스홀더 | `characters/personas.md:13`, `agents/knowledge-sources.md:63` |
| refresh (noun) | 새로고침 | 새로 고침 (see §7.3) | `FAQ.md:119` |
| refresh (verb) | 새로 고치다 (spaced) | 새로고침하다 in prose | `CONFIGURATION.md:65` |
| preview | 미리보기 | 미리 보기 (0 pack-wide) | `agents/hierarchical-maps.md:297` |
| default (value) | 기본값 (406 uses) | 디폴트 (0 pack-wide) | `CONFIGURATION.md:131`, `media/comfyui.md:167` |
| off (as a default) | 꺼짐 | 끄기, false | `CONFIGURATION.md:156`, `agents/memory.md:118` |
| unset (as a default) | 설정하지 않음 / `…설정하지 않으면` | 미설정, 빈 값 | `CONFIGURATION.md:238,280`, `CONFIGURATION.md:155` |
| unlimited | `0`(제한 없음) — 4 uses | 무제한 — **2 residual uses**, see **R6** | `CONFIGURATION.md:155` |
| selfie | 셀카 | 셀피 | `conversation/selfies.md:1` |
| dice / skill check | 주사위 / 스킬 판정 | 스킬 체크 | `game/dice-and-skill-checks.md:5,68` |

**Note on 런처 vs 실행 스크립트 [recorded ruling]:** the reconciliation pass unified on **런처**;
`실행 스크립트` has 0 occurrences pack-wide. The *outcome* is verified above; the reconciliation
rationale itself is a recorded maintainer ruling (PR #4374, "런처 unification with recorded
rationale"). `시작 스크립트` survives only where the docs literally name the three shipped script
files (`FAQ.md:9`).

---

## 4. Typography & punctuation

All of the following were verified by a full-pack Unicode scan on 2026-09-01 (125 files).

| Rule | Census result |
|---|---|
| **All Latin letters and digits are half-width ASCII.** No full-width forms (`Ａ`, `１`, `（`). | **0** characters in `U+FF01–U+FF5E` |
| **No ideographic space `U+3000`, no NBSP `U+00A0`/`U+202F`/`U+2007`.** Word separation is the plain ASCII space. | **0** |
| **Straight ASCII quotes only** — `"` and `'`. Curly quotes `“ ” ‘ ’` are banned. 1,500 `"` and 53 `'` pack-wide, all straight. | **0** curly |
| **Text is NFC-normalized.** No decomposed Hangul jamo (`U+1100–U+11FF`, `U+3130–U+318F`). | **0** jamo; **0** files fail NFC |
| **Sentence terminator is the ASCII full stop `.`** — no `。`. Every declarative and every imperative ends `습니다.` / `세요.` | pack-wide |
| **Em/en dashes are not a prose device.** 3 occurrences total: 2 as a list-item separator in `agents/custom-agents.md:113-114`, 1 inside a byte-preserved English code span (`lorebooks/entries.md:189`). Prose uses a full stop or a comma instead. | 3 (see §7.3) |
| **Ellipsis:** prose does not use one. The 16 `…` (U+2026) and 101 `...` sites are all **quoted UI strings or code**, reproduced byte-for-byte from the app. The app itself is inconsistent (`en.json` has `Saving…` with U+2026 but `Opening chat...` with three ASCII dots), and the pack mirrors each string exactly. | 16 `…`, 101 `...` |
| **Interpunct `·` (U+00B7)** is used only as a compact separator inside tables and dense enumerations — 4 occurrences on 3 lines. | `INSTALLATION.md:14`, `development/file-storage.md:31` (×2), `agents/hierarchical-maps.md:785` |
| **Numbers are bare ASCII digits** with an ASCII comma as the thousands separator when the English source has one. 23 such numbers pack-wide (`16,384`, `478,000`, `1,000,000`). | `agents/built-in-agents.md:200`, `development/code-cleanup-audit.md:46`, `conversation/table-games.md:109` |
| **Counters attach with no space:** `3개`, `3가지`, `5분`, `15초`. Never `3 개`. Census: 190 `N개`, 96 `N가지`, 32 `N분`, 50 `N초`; **0** spaced. | `FAQ.md:51`, `CONFIGURATION.md:205` |
| **Parenthetical glosses take no space before `(`.** 2,476 Korean glosses, **0** with a leading space. | §5 |
| **Parenthesised amplifications also take no space:** `300000`(5분), `0`(제한 없음), `1800000`(30분). | `CONFIGURATION.md:155,205`, `media/comfyui.md:168` |
| **List mechanics:** `-` for bullets, `1.` for ordered steps. A definition bullet is `- **Label**(gloss): body` or `- **Label** — body`; ordered steps are full sentences ending in `~하세요.` | `INSTALLATION.md:19-20`, `FAQ.md:13-25` |
| **Code fences keep their English info string byte-identical** and their contents are never translated. 12 info strings in use: `bash` (80), `text` (32), `bat` (18), `env` (17), `json` (12), `ts` (10), `css` (9), `html` (6), `yaml` (5), `js` (5), `typescript` (1), `tsx` (1). | `INSTALLATION.md:41`, `CONFIGURATION.md:41` |
| **Tables keep the English source's column count and alignment row**; pipes are written unpadded, matching the existing files' style. | `INSTALLATION.md:9-14` |

---

## 5. UI labels & glosses

**The gloss contract.** A reader may be on the Korean UI or on the English UI. The pack serves both:
the **bold English label** is what the English-UI reader sees, and the **parenthetical Korean gloss**
is what the Korean-UI reader sees.

```
4. **Download Backup**(백업 다운로드)을 클릭하세요.
```
— `UPGRADING.md:24`. Census: **2,486** `**Latin label**(…)` constructions outside code fences, of
which **2,476** have a Korean gloss. The other 10 are English or numeric parentheticals on the same
pattern — `**Default**(17px)`, `**RP**(Roleplay)`, `**Messages per batch**(20)` — which follow the
no-space rule but are not glosses (`appearance/appearance-settings.md:56`, `chats/export-import.md:31`,
`agents/built-in-agents.md:159`).

### Rules

1. **The gloss is byte-exact `ko.json`.** It is copied from the app's shipped Korean string, not
   re-translated. Verified samples: `Save`→저장, `Install`→설치, `Keep`→유지, `Restore`→복원,
   `Admin Access`→관리자 접근, `Download Backup`→백업 다운로드, `Refresh App`→앱 새로고침,
   `Release Channel`→릴리스 채널, `Chat Layout`→채팅 레이아웃, `Add Variable`→변수 추가,
   `Group`→그룹, `Custom Agents`→커스텀 에이전트, `Custom HUD Widgets`→커스텀 HUD 위젯.
   Evidence: `REMOTE_ACCESS.md:190`, `agents/agents-overview.md:25,29`, `FAQ.md:165`,
   `CONFIGURATION.md:229`, `installation/windows.md:201`, `game/hud-widgets.md:11`,
   cross-checked against `packages/client/src/localization/locales/ko.json`.
2. **Gloss fidelity beats prose consistency.** Prose says 사용자 지정 for "custom" (210 uses), but a
   gloss of a label whose `ko.json` string says 커스텀 reproduces 커스텀 — all 7 커스텀 sites in the
   pack are glosses. Evidence: `agents/agents-overview.md:29`, `roleplay/hud-and-trackers.md:25`;
   `ko.json` `Custom Agents`→커스텀 에이전트, `Custom HUD Widgets`→커스텀 HUD 위젯.
3. **Byte-exact means byte-exact, ellipsis included.** `"채팅 여는 중..."` keeps `ko.json`'s three
   ASCII dots; `Uploading…`/`Saving…` keep the app's U+2026. Evidence: `TROUBLESHOOTING.md:330`,
   `characters/creating-and-editing-characters.md:29`.
4. **No space before the paren; no space inside it.** `**Install**(설치)`, never `**Install** (설치)`.
   Verified: **0** spaced glosses in 2,476. A `\*\*[A-Za-z][^*]*\*\* \(` sweep returns 2 hits, both
   **false positives** — `**Mode** (**Merged (Narrator)** / **Individual**)` and
   `**Response Order** (Sequential / Smart / Manual)` at `chats/group-chats.md:111,113`. Those are
   English option enumerations in a table, not glosses. Do not "fix" them.
5. **Gloss once per file, then bare.** After the first glossed mention, later mentions in the same
   file use the bold English alone. Evidence: `agents/custom-agents.md:42` glosses
   `**Custom Agents**(커스텀 에이전트)` on first mention, then uses bare `**Custom Agents**` later in
   that same line and again at `:111` and `:187`.
6. **A label the app does not translate gets no gloss** and stays plain English. Where the English UI
   itself renders the string unbolded, the pack leaves it unbolded too:
   `Support Diagnostics(지원 진단 정보)` is written without bold because the source is unbolded.
   Evidence: `TROUBLESHOOTING.md:330`; cf. `CONFIGURATION.md:242` (`Agents Manager에서`).
7. **Untranslated English UI text quoted in prose sits in straight ASCII double quotes**, unglossed:
   `"This parameter is sent to the model"`. Evidence: `TROUBLESHOOTING.md:129`.
8. **Multi-part gloss uses a comma, not nested parens.** `**Unreachable (request timed out)**(연결할 수 없음, 요청 시간 초과)`.
   Evidence: `TROUBLESHOOTING.md:330`.
9. **Navigation paths.** Two separators are in force — `→` and ` > ` — and **each appears in both
   structural positions**, so neither separator implies a structure. Match whichever the English
   source uses, and keep the source's bolding.

   | Separator | Total | Inside one bold run | Between separate bold labels | Remainder |
   |---|---|---|---|---|
   | `→` | 118 | 63 | 27 | 28 — arrows inside a gloss paren (`(에이전트 → 에이전트 다운로드)`) and 2nd-and-later arrows in a multi-segment run |
   | ` > ` | 94 | 31 | 50 | 13 — **9 CSS child selectors**, not paths; 4 are 2nd-and-later separators in a multi-segment run |

   Examples: `**Agents → Agent Organizer**(에이전트 → 에이전트 오거나이저)` (`agents/built-in-agents.md:3`,
   one bold run); `**Settings**(설정) → **General**(일반) → **Documentation Language**`
   (`UPGRADING.md:13`, separate labels); `**Agents > Agent Organizer**` (`FAQ.md:175`, one bold run);
   `**Settings**(설정) > **Addons**(애드온)` (`extending/personal-extensions.md:3`, separate labels);
   `**Settings > General > App Behavior > Language**(설정 > 일반 > 앱 동작 > 언어)`
   (`development/localization.md:9`, a four-segment run). The 9 non-path ` > ` hits are
   `.mari-message-avatar > div` selectors in `appearance/card-css-theming.md` — exclude code fences
   and inline code before counting.

**[Recorded ruling] — the `ko.json` feedback loop.** `ko.json` is the authority for glosses, but when
the docs review finds a *bug* in `ko.json`, the fix goes **upstream first and is then mirrored into
the pack** — the pack never inherits a known-bad string. This produced PR #4376 (stale-item labels,
`Mini Mari` de-transcription, 사용자 지정 소스, 재생성 unification, 상세도, and the 릴리즈→릴리스
normalization). The pack's glosses are aligned with the **corrected** strings, which is why #4374 and
#4376 had to land together. The process itself is not observable in the pack.

---

## 6. Language-specific mechanics

### 6.1 Particles after a glossed label — **RULE §A-2**

> **A particle following a `**Label**(gloss)` construction agrees with the batchim of the Korean
> reading of the *English label*, not with the parenthetical gloss.**

This is the pack's single most counter-intuitive rule and the one most likely to be "corrected" by a
well-meaning reviewer. The reader speaks the label, not the gloss.

Minimal pairs — the two halves are exact mirror images of each other:

| Site | Written | Label reading | Gloss | Why |
|---|---|---|---|---|
| `REMOTE_ACCESS.md:190` | `**Save**(저장)를` | 세이브 — no batchim → **를** | 저장 *has* batchim, would take 을 | label wins |
| `agents/agents-overview.md:25` | `**Install**(설치)을` | 인스톨 — ㄹ batchim → **을** | 설치 has *no* batchim, would take 를 | label wins |
| `FAQ.md:165` | `**Keep**(유지)과` | 킵 — ㅂ batchim → **과** | 유지 would take 와 | label wins |
| `CONFIGURATION.md:229` | `**Admin Access**(관리자 접근)로` | 액세스 — no batchim → **로** | 접근 would take 으로 | label wins |
| `agents/knowledge-sources.md:42` | `**Add Agent**(에이전트 추가)를` | 에이전트 — no batchim → **를** | 추가 also takes 를 | agree |
| `appearance/appearance-settings.md:74` | `**Chat Layout**(채팅 레이아웃)은` | 레이아웃 — ㅅ batchim → **은** | 레이아웃 also 은 | agree |
| `lorebooks/entries.md:128` | `**Group**(그룹)과` | 그룹 — ㅂ batchim → **과** | 그룹 also 과 | agree |

Census: the pack has **813** `**Label**(gloss)<particle>` sites (mechanically reproducible — this
figure re-verified on 2026-09-01). On the ~334 of those where the two candidate readings *diverge*,
the English label governs at **318** and the gloss governs at **3** (all `-ble` labels — see §7.3);
the remainder are cases where both readings agree or the reading is ambiguous.

> **Reproducing the divergence split.** Only the 813 total falls out of a regex. Splitting it into
> "diverges / agrees" requires transliterating each English label to Hangul and reading its final
> batchim, so the 334 / 318 / 3 breakdown depends on the transliteration table you use and is **not**
> reproducible by `grep` alone. The three gloss-governed exceptions are individually verified and
> cited in §7.3; treat the aggregate as a considered estimate, not a mechanical count.

**Watch out for the copula.** `**Achievement unlocked**(업적 잠금 해제됨)이고` and
`**RPG Attributes**(RPG 속성)이고` are the copula `이다`, not the subject particle 이/가. The copula
attaches after any noun regardless of batchim and is **not** governed by §A-2. Evidence:
`home/achievements.md:74`, `characters/colors-and-stats.md:58`.

**[Recorded ruling]** The original cycle audited **882** name+particle sites and fixed **63** wrong
particles, then normalized the particle-after-gloss convention across **803** sites (PR #4374). Those
counts are historical and not observable in the shipped pack; only the resulting consistency is.

**Note on the 2026-09-01 mirror-cycle wording.** `prd-notes-ko.md` records "Particles follow the
Korean gloss (…없음)을), per pack precedent." The *output* at that site is correct
(`**Server unreachable**(서버에 연결할 수 없음)을`, `TROUBLESHOOTING.md:330`) because 언리처블 ends in
블 (ㄹ batchim) and 없음 ends in ㅁ — both readings demand 을. The note's **stated rationale is
imprecise**; §A-2 as written above is the operative rule. Future cycles should quote §A-2, not the
note.

### 6.2 Compound spacing

**One spacing per compound** — the in-app docs search is literal substring matching, so a split and a
closed form fragment the index. **[Recorded ruling: the matcher's literal-substring behaviour is an
engine fact from PR #4374, not observable in the pack.]**

| Compound | Form | Census |
|---|---|---|
| refresh (noun) | **새로고침**, closed | 78 closed / 3 spaced (see §7.3) |
| refresh (verb) | **새로 고치다**, spaced | 16 |
| preview | **미리보기**, closed | 55 closed / **0** spaced |
| character card | **캐릭터 카드**, spaced | 96 / 0 closed |
| token budget | **토큰 예산**, spaced | 29 / 0 closed |
| lorebook | **로어북**, closed | 587 / 0 spaced |

The general pattern: a fully lexicalized noun closes (새로고침, 미리보기, 로어북, 웹훅, 퀵타임 in
engineering docs); a noun phrase built from two live nouns stays spaced (캐릭터 카드, 토큰 예산,
릴리스 채널); a **verb** form derived from a closed noun re-opens (`새로고침` → `새로 고치세요`,
`CONFIGURATION.md:65`).

### 6.3 One transcription per term

Every loanword has exactly one spelling, enforced pack-wide. Verified at **0 occurrences** for every
banned form: 메세지, 컨텐츠, 데이타, 릴리즈, 캐쉬, 스케쥴, 스냅숏, 프리세트, 디렉토리, 애셋, 임배딩,
콘텍스트, 프로파일, 트랙커, 스와입.

### 6.4 Deliberate semantic splits

These look like inconsistencies to a bulk-consistency script and are **not**:

| Pair | Split | Evidence |
|---|---|---|
| 플레이스홀더 / 자리 표시자 | a field's on-screen hint vs. a substituted `{{macro}}` token or stand-in content (but see **R5**) | `characters/personas.md:27` vs `characters/personas.md:13` |
| 플레이스홀더 / 안내 문구 | the **placeholder** as a named UI concept vs. prose **describing** the on-screen hint ("the hint reads …"). 14 uses | `characters/personas.md:27` vs `game/dice-and-skill-checks.md:49`, `characters/sprites.md:33` |
| 재생성 / 다시 생성 | "regenerate" (the app action) vs. "generate again/another" — the two ko.json labels `Generate another map` and `Reroll past the newest swipe` deliberately keep 다시 생성 | `chats/messages.md:1` vs `game/map-time-weather.md:47`, `settings/settings-overview.md:98` |
| 메모리 / 기억 | RAM vs. the Memory Recall feature | `CONFIGURATION.md:155` vs `agents/memory.md:3` |
| 크래시 / 충돌 | process crash vs. data or name conflict | `TROUBLESHOOTING.md:330` vs `development/file-storage.md:35` |
| 채팅 / 대화 | the **chat object** (a thread you open, 1,992 uses) vs. 대화 in its three live senses: the `**Conversation**(대화)` mode gloss (43), talking/dialogue in general (67), and `대화 상자` = *dialog box* (6). 대화 is banned only as a rendering of "chat" | `chats/managing-chats.md:1` vs `FAQ.md:53`, `agents/agents-overview.md:7`, `TROUBLESHOOTING.md:294` |
| 사용자 지정 / 커스텀 | prose vs. a `ko.json` label gloss | `CONFIGURATION.md:31` vs `agents/agents-overview.md:29` |
| 부가 기능 / 애드온 | Termux extras vs. the `Settings → Addons` section | `TROUBLESHOOTING.md:326` vs `extending/personal-extensions.md:3` |
| 연결 / 접속 | the **Connection** feature (a saved provider link) vs. *reaching* a host over the network. 접속 has 67 uses and is correct in that sense; `FAQ.md:65` puts both in one sentence: "**연결**은 Marinara가 AI 서비스 한 곳에 **접속**하는 방법을 저장해 둔 것입니다" | `connections/connecting-to-a-provider.md:3` vs `FAQ.md:27,65` |
| 업데이트 / 갱신 | a software or package **update** vs. **updating a stored record** (a lorebook entry, a tracker, a canonical definition). 53 uses, concentrated in `agents/` | `UPGRADING.md:118` vs `agents/custom-agents.md:88`, `agents/built-in-agents.md:214` |
| 적용 / 반영 | *applying* a change (a user action) vs. a change **taking effect / being reflected** somewhere (a result). 64 uses; `CONFIGURATION.md:90` heads a section `## 재시작과 즉시 반영` | `CONFIGURATION.md:237` vs `CONFIGURATION.md:90`, `appearance/custom-css-themes.md:9` |
| 타임아웃 / 시간 초과 / 시간 제한 | the named **setting** vs. the **event** vs. an unnamed server-imposed **execution limit** (custom-tool calls, regex safety). 5 uses | `CONFIGURATION.md:201` vs `media/comfyui.md:53` vs `extending/custom-tools.md:104,168` |
| 복원 / 복구 | user-facing **restore** from a backup or profile vs. **recovery/repair** in general — crash recovery, workspace repair, malformed-JSON repair, broken-reference recovery. 17 uses, broader than crash recovery alone | `data/backup-and-restore.md:79` vs `development/architecture-map.md:95`, `TROUBLESHOOTING.md:67`, `agents/hierarchical-maps.md:699` |

### 6.5 Sentence construction

- **Subject-dropping is the default.** Do not reintroduce a subject to mirror English "you".
- **`~할 수 있습니다`** is the standard capability construction (318 uses).
- **번역투 is out.** Prefer `Marinara는 …합니다` over a passive calque of "X is done by Marinara".
  The QA panels rewrote translationese in the final pass **[recorded ruling — the rewrites are in the
  pack, the review pass is not]**.
- **Link text matches the target's H1, or shortens it.** Measured over the pack's 910 relative `.md`
  links: 768 are exact H1 matches, 129 are a **shortening** of the H1 (`[장면 동영상]` →
  `# 장면 동영상 생성`; `[문제 해결]` → `# Marinara Engine 문제 해결`), and 7 are anchor links that
  correctly name the target *section* instead. Shortening is normal and correct — the rule is that
  link text never **contradicts** the H1. 6 links do diverge; they are residual **R7**. The original
  cycle's claim of "163 mismatches driven to 0" is a **[recorded ruling]** about a different, stricter
  metric and does not describe the shipped pack — do not treat exact-match as the invariant.

---

## 7. QA checks & known traps

### 7.1 Mechanical checks

Run these over `ko/**/*.md` before shipping any change to the pack. Each maps to a rule above.

| # | Check | Expected |
|---|---|---|
| 1 | Full-width Latin/digits `[！-～]`, ideographic space `　` | 0 |
| 2 | NBSP family `[   ]` | 0 |
| 3 | Curly quotes `[‘’“”]` | 0 |
| 4 | Decomposed jamo `[ᄀ-ᇿ㄰-㆏]` | 0 |
| 5 | `NFC(text) == text` for every file | all pass |
| 6 | Banned transcriptions: 메세지, 컨텐츠, 데이타, 릴리즈, 캐쉬, 스케쥴, 스냅숏, 디렉토리, 프리세트, 애셋, 임배딩, 콘텍스트, 프로파일, 트랙커, 스와입 | 0 each |
| 7 | `당신`, `십시오`, `해 주세요`, `바랍니다` | 0 each |
| 8 | Sentence-final `-어요/-아요` and `-ㄴ다.` | 0 each |
| 9 | `미리 보기` (spaced) | 0 |
| 10 | `새로 고침` (spaced noun) | 3 known — see §7.3; any new one is a regression |
| 11 | Gloss with a leading space: `\*\*[A-Za-z][^*]*\*\* \(` | 2 known **false positives** (`chats/group-chats.md:111,113`, English option lists — see §5 rule 4); 0 real |
| 12 | §A-2 particle audit: for every `**Label**(gloss)<particle>`, the particle must match the batchim of the *label's* Korean reading | 3 known exceptions — see §7.3 |
| 13 | Latin-name particle audit: `HUD와/는/가`, `Noodle은/이`, `Termux를/가/는`, `Marinara Engine은/이/을` | no counterexamples |
| 14 | Code fences: info strings and fence bodies byte-identical to the English source | all pass |
| 15 | Heading count and heading order match the English source (`docs/`) | **123 of 125 files match**; `FAQ.md` and `prompts/macros.md` are each one section short — see **R8** |
| 16a | Every relative `.md` link resolves inside the pack | **0 broken** of 910 |
| 16b | Link text equals the target file's H1 **or a shortening of it** | 768 exact + 129 shortened + 7 anchor links naming a section = 904; **6 unexplained**, see **R7** |
| 17 | Every `**Label**(gloss)` gloss appears as a value in `ko.json` | see §7.2 note on ko.json drift; exclude the 10 non-Korean parentheticals listed in §5 |
| 17b | Terms that are banned *in one sense only* (접속, 갱신, 반영, 시간 제한, 안내 문구, 복구) — read every hit, do not bulk-replace | see §6.4 |
| 18 | `node scripts/docs-i18n/validate-pack.mjs` and `manifest.json` sha256/bytes re-hash | pass / 0 mismatches |
| 19 | `pnpm regression:docs` still lists `ko`; `pnpm check` passes | pass |

Checks 18–19 are **[recorded rulings]** from the PR's validation section — they are pipeline steps,
not properties of the text.

### 7.2 Known traps

- **`ko.json` drift is the top gloss regression.** Glosses are byte-exact copies, so any `ko.json`
  value change silently invalidates every doc that quotes it. `ko.json` has already grown from 6,905
  keys (at #4374) to **8,681** as of 2026-09-01. Re-run check 17 whenever `ko.json` moves, and fix
  upstream rather than inheriting a bad string.
- **The `-ble` blind spot.** `Enable`, `Disable`, `Variable` read 이네이블 / 디세이블 / 베리어블 —
  all ending in 블 with a ㄹ batchim, so §A-2 wants 을/은/과. The pack has three sites that instead
  followed the gloss (§7.3). The pack *does* get bare `**Disable**은` right at
  `extending/writing-personal-extensions.md:236`, so the two forms sit in the pack side by side.
  Do not "harmonize" them without a maintainer call.
- **Never reason about batchim from English spelling.** `Game Mode는` (모드, no batchim) and
  `HUD와` (에이치유디, no batchim) both end in a written consonant. Always transliterate first.
- **The copula trap.** `(gloss)이고` / `(gloss)이다` / `(gloss)입니다` are the copula and are exempt
  from §A-2. A naive particle script will flag them; suppress that class.
- **Windows tooling — Hangul and the console codepage.** A Python audit script that prints Hangul
  dies with `UnicodeEncodeError: 'charmap' codec` under the default Windows console codepage. Set
  `PYTHONIOENCODING=utf-8` (or write results to a UTF-8 file) before any census over this pack.
  **[Recorded cycle ruling — observed while re-deriving this glossary on 2026-09-01.]**
- **`\w` does not match Hangul in JS-flavoured regex.** In JavaScript, `\w` is exactly
  `[A-Za-z0-9_]`, so a particle-audit or gloss-audit pattern written as `\*\*\w+\*\*\(\w+\)` matches
  **nothing** on the Korean side and silently reports a clean run. Use an explicit `[가-힣]` class,
  or `\p{Script=Hangul}` with the `u` flag. Python's `re` module *does* treat Hangul as `\w` on `str`
  patterns, so a check that passes in Python and "passes" in Node is the signature of this bug —
  confirm any zero-result sweep against a pattern you know should match.
- **Substring false positives in a Hangul census.** See the caution at the head of §3 for the
  known cases (램, 넘기기, 다운). One more bites the typography checks: `\d 개` returns 1 hit, from
  "v2.3.0 **개**발 주기" — not a spaced counter. Always print the surrounding line before you believe
  a count.
- **Exclude code fences and inline code before counting punctuation.** 9 of the 94 ` > ` occurrences
  are CSS child selectors in `appearance/card-css-theming.md`, not navigation paths (§5 rule 9).
- **PowerShell 5.1 quoting.** Embedded quotes break native-command `-m`-style arguments; write the
  message to a file and pass `-F`. **[Recorded ruling, project-wide.]**
- **The in-app docs search is literal substring matching**, which is *why* one-spelling/one-spacing is
  a hard rule rather than a style preference, and why NFD input silently breaks search.
  **[Recorded ruling from PR #4374; not observable in the pack.]**
- **Do not reflow untouched lines.** Mirror-cycle edits keep the surrounding line wrapping and the
  files' unpadded table pipes intact, so diffs stay reviewable.
  **[Recorded ruling — `prd-notes-ko.md`, 2026-09-01.]**

### 7.3 Known pack residuals

Documented, not silently fixed. Each is a real deviation from a rule above that exists in the pack as
shipped.

| # | Residual | Sites | Rule it deviates from |
|---|---|---|---|
| R1 | `새로 고침` as a spaced **noun** | `agents/built-in-agents.md:190` ("타임라인 새로 고침"), `development/optional-agent-packages.md:95` ("새로 고침 알림"), `extending/writing-personal-extensions.md:236` ("페이지 새로 고침") | §6.2 — the noun should be closed (`새로고침`, 78 sites) |
| R2 | §A-2 followed the **gloss** instead of the label, all three on `-ble` labels | `extending/personal-extensions.md:202` (`**Disable**(비활성화)를`), `game/party-and-npcs.md:46` (`**Enable**(활성화)를`), `prompts/preset-variables.md:29` (`**Add Variable**(변수 추가)를`) | §6.1 — label reading ends in 블 (ㄹ), so 을 is expected |
| R3 | `퀵타임` (closed, 3 sites in `development/`) vs `퀵 타임` (spaced, 2 sites in `game/`) | `development/architecture-map.md:129,154,289` vs `game/combat.md:82`, `game/getting-started.md:114` | §6.2 — one spacing per compound |
| R4 | Em dash used as a prose/list separator | `agents/custom-agents.md:113,114` | §4 — em/en dashes are not a prose device (the third dash, `lorebooks/entries.md:189`, is inside a byte-preserved English code span and is **correct**) |
| R5 | 플레이스홀더 used for a **substituted token**, the sense §6.4 assigns to 자리 표시자 | `game/ltx-2-3-storyboards.md:94,96,98,119,126`, `development/ltx-director-storyboard.md:63,75` | §6.4 — these are ComfyUI/LTX workflow `%token%` slots, i.e. substituted tokens. 자리 표시자 (10 uses) covers only `{{macro}}` tokens; the `%…%` workflow docs consistently say 플레이스홀더. Arguably a *third* sense rather than an error — needs a maintainer call before either is changed |
| R6 | 무제한 instead of `0`(제한 없음) | `lorebooks/token-budgets.md:20,36` ("**0**으로 두면 무제한입니다") | §3 — the 4 `제한 없음` sites are the majority form; both render "unlimited" |
| R7 | Link text that neither matches nor shortens the target's H1 (6 of 910) | `INSTALLATION.md:14` (`Android 설치 가이드` → H1 `Android (Termux) 설치 가이드`, drops "(Termux)"); `extending/personal-extensions.md:11,206` and `extending/writing-personal-extensions.md:3,256` (**the two `extending/` files cross-link each other under names neither H1 uses** — H1s are `개인 확장` and `Personal Extensions 작성`, links say the reverse); `extending/writing-personal-extensions.md:257` (`서버 구성` → H1 `서버 설정 참고 문서`) | §6.5 — the 4-link `extending/` pair is the substantive one; §3 lists `Personal Extensions`(개인 확장), so both names are legitimate but the pairing is inverted |
| R8 | **Two English sections have no Korean counterpart** — content drift, not terminology | `ko/FAQ.md` lacks `## Does each Conversation chat have its own schedule?` (`docs/FAQ.md:63-71`); `ko/prompts/macros.md` lacks `## Lorebook size macro` (`docs/prompts/macros.md:132-138`), so `{{lorebooksize::ID}}` is documented **nowhere in the ko pack** (0 occurrences across all 125 files) | §7.1 check 15 — heading parity with the English source |

None of R1–R7 is search-breaking for a Korean reader typing a whole word, but R1, R3, R5 and R6 do
split the index for those exact strings. Fix them in a dedicated consistency pass, not as drive-by
edits inside an unrelated mirror commit — and settle R5 with a maintainer before touching it, since
the ComfyUI/LTX usage may be a deliberate third sense rather than drift.

**R8 is the only residual that costs a reader information rather than consistency**, and it is the
one to fix first: a Korean reader has no documentation for `{{lorebooksize::ID}}` at all, and no
answer to the per-chat schedule question. Both are ordinary "English source moved on" drift and
should be mirrored in the next cycle. R7's `extending/` pair is worth settling in the same pass,
since both file names are legitimate per §3 and only the pairing is inverted.

## Native NovelAI character descriptions (2026-09-09)

In `media/illustrator-agent.md`, translate a native NovelAI character caption as
**캐릭터별 설명**: the description sent as a per-character image prompt,
not a subtitle or text drawn on the image. Keep this sense distinct from captions
on comic pages. The accompanying `media/image-providers.md` wording uses the same
native character-prompt meaning.

## Combat handoffs and provider follow-ups (2026-09-18)

Cycle precedent for the new `development/game-combat-ai-design.md`,
`development/game-combat-rulesets-implementation.md`, and
`development/game-combat-difficulty-weather.md` translations:

- Temperament uses **성향**; a ruleset uses **규칙 집합**. Keep capability,
  combat role, temperament and controller distinct (AI design, section 3).
- Legendary actions use **전설 행동**; triggered reactions use **반응**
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

## Decision and ruleset catchup (2026-09-24)

| English concept | Translation |
| --- | --- |
| decision statement | Decision 문 |
| activation question | 활성화 질문 |
| wound track | 부상 트랙 |

Keep **Decision model**, **Jev**, backend names, and executable statement examples unchanged. Translate their surrounding explanations. Activation questions decide whether an agent runs; statements inside its prompt select the instructions for an agent that is already running. These are translation choices, not a new native-reader review.

## Character Voice tab (2026-10-03)

Glosses for the Character Editor's **Voice** tab (`characters/creating-and-editing-characters.md`, `media/tts-setup.md`). `ko.json` has no `editor.tabs.voice` or `ui.characters.voice.*` keys yet, so these follow its nearest shipped strings.

| English | Translation |
| --- | --- |
| **Voice** (tab and field) | **Voice**(음성), as `ko.json` renders the TTS card's Voice label |
| **Use a voice per character** | **Use a voice per character**(캐릭터별 음성 사용) |
| **Open Text to Speech settings** | **Open Text to Speech settings**(TTS 설정 열기), on the `ko.json` "X 설정 열기" pattern |
| **Connections → Text to Speech** | **Connections → Text to Speech**(연결 → TTS) |
| the original of an AU copy | AU 사본의 원본 |

`ko.json` now renders the Text to Speech card title as `TTS`, so new label glosses use (TTS), while prose keeps 음성 합성 for the concept (`Text to Speech(음성 합성)` on first prose mention). The older card gloss `**Text to Speech**(음성 합성)` at `media/tts-setup.md:7` predates that string. Align it in a consistency pass, not in a mirror commit. These are translation choices, not a new native-reader review.

## Send without wrapper (2026-10-03)

`prompts/presets.md` glosses the **Prompt Block** switch as **Send without wrapper**(래퍼 없이 전송). `ko.json` has no `ui.presets.sectionstab.sendWithoutWrapper` value yet, so the gloss follows its nearest shipped strings: 래퍼 (`ui.ui.thinkingtagsinput.oneWrapperPerLine`) and the "X 없이 전송" pattern (`ui.chat.chatsettingsdrawer.messagesSentWithoutPersona`). Per §A-2 the particle follows the label (래퍼, no batchim → 를). Prose keeps 래핑 형식 and 감싸다 as before. Re-check the gloss once `ko.json` ships the key. This is a translation choice, not a new native-reader review.

## Noodle post translation (2026-10-03)

`noodle/settings.md` glosses the Noodle **Translation** switch as **Translate posts automatically**(게시물 자동 번역). `ko.json` has no key for it yet, so the gloss follows the shipped "X 자동 번역" pattern of `ui.chatSettings.translationsection.autoTranslateResponses` (응답 자동 번역). **Save translator defaults**(번역기 기본값 저장) is byte-exact `chat.translation.defaults.save`; **Translate** and **Translation** keep (번역). Google Translate stays Latin and takes 를 (트랜슬레이트, no batchim). Re-check the switch gloss once `ko.json` ships the key. This is a translation choice, not a new native-reader review.

## Professor Mari, Search, onboarding and Re-scan (2026-10-11)

Cycle precedent for #7382, #7396, #7372 and #7309 (`home/professor-mari.md`, `settings/settings-overview.md`, `chats/sending-and-streaming.md`, `agents/memory.md`, the new `characters/interactive-onboarding.md` and the three guides that link it). None of the new `omnibar.*`, `commandCenter.*`, `ui.chat.marichangereceipt.*` or `ui.characters.onboarding.*` keys has a `ko.json` value yet, so these glosses follow the nearest shipped strings. Re-check them once `ko.json` ships the keys.

| English | Translation |
| --- | --- |
| **Ask Prof. Mari** | **Ask Prof. Mari**(Professor Mari에게 묻기), the old **Ask Professor Mari** gloss kept so search still finds it. Particle 를/는 (마리). |
| **Prof. Mari** (chat widget style) | No gloss; particle 는 (마리) |
| Search (the search surface) | Latin `Search`, glossed once per file as `Search(검색)`; particles 는/가/를 (서치, no batchim). Lowercase "a search" stays 검색 |
| **Search and Professor Mari settings** | **Search and Professor Mari settings**(검색 및 Professor Mari 설정); prose name 검색 및 Professor Mari 설정 |
| quick answer | 빠른 답변. **Quick answers in Search**(검색의 빠른 답변), also the section heading; **Quick answers**(빠른 답변); **Quick answer · Read-only**(빠른 답변 · 읽기 전용) |
| **Answer with** / **Wait after typing** / **Answer again** | (답변 모델) / (입력 후 대기 시간) / (다시 답변) |
| **Ask Prof. Mari more…** / **Copy** / **Details** | (Professor Mari에게 더 묻기…), keeping the label's U+2026 / (복사) / (세부 정보) |
| **Continue with Prof. Mari** / **Same as Prof. Mari** | (Professor Mari와 계속하기) / (Professor Mari와 동일), on the `ko.json` "서술자와 동일" pattern |
| **Ask Professor Mari from Search** / **Enter sends to Professor Mari** | (검색에서 Professor Mari에게 묻기) / (Enter로 Professor Mari에게 전송) |
| Setting names the English lists unbolded (`settings/settings-overview.md`, the **Professor Mari** and **Around the app** groups) | English kept, unbolded, with the gloss (§5 rule 6): `Ask Professor Mari from Search(검색에서 Professor Mari에게 묻기)`, `Enter sends to Professor Mari(Enter로 Professor Mari에게 전송)`, `Mini Professor Mari visits(Mini Mari의 깜짝 방문)`, the last byte-exact `ko.json` `settings.controls.miniMari.label`. Descriptions in the same lists (permissions mode, reply chips) are plain Korean |
| **Around the app** / **In use** / **Choose a model** | (앱 곳곳에서) / (사용 중) / (모델 선택) |
| **Aware of** | **Aware of**(알고 있는 내용). `en.json` now names that panel "Context"; the docs keep **Aware of** |
| change card | 변경 카드 |
| **Undo** / **Not saved** / **Undo until** / **Undo closed** | (되돌리기) / (저장되지 않음) / (되돌리기 기한) / (되돌리기 종료) |
| **Apply** / **Don't apply** / **Put back** | (적용) / (적용 안 함), as `ko.json` renders "Don't Apply" / (되돌려 놓기), kept apart from **Undo**(되돌리기) |
| **Show all** / **Technical details** / **Turn on** | (모두 보기) / (기술 세부 정보) / (켜기) |
| **Retry** / **Try again** | both (다시 시도), as `ko.json` `home.recentChats.retry` and most `tryAgain` keys render them |
| permissions mode (lowercase, in prose) | 권한 모드. The English dropped the capitalised "Permissions Mode", so prose no longer keeps it Latin |
| handoff / entry point / resource (a character, persona, lorebook or preset) | 전달 / 진입점 / 항목 |
| Command Center | Latin, no gloss; a `command` contribution is 명령 |
| interactive onboarding | **대화형 온보딩**, following `ko.json`'s 대화형 for "interactive" (`대화형 선택지`). H1 `# 대화형 온보딩`, link text `[대화형 온보딩]`. This 대화형 is not the `**Conversation**(대화)` mode |
| **Onboarding** / **Interactive onboarding** / **How onboarding works** / **Onboarding Questions** | (온보딩) / (대화형 온보딩) / (온보딩 작동 방식) / (온보딩 질문) |
| **Add Question** / **Help text for players** / **Allow own answer** / **Write your own** | (질문 추가; particle 을, 퀘스천) / (플레이어용 도움말) / (직접 답변 허용) / (직접 작성) |
| **Create your persona** / **Create persona** | (내 페르소나 만들기) / (페르소나 만들기, byte-exact `ko.json` `ui.modals.createpersonamodal.createPersona`) |
| **Your Persona** | No gloss. `ko.json` renders it 당신의 페르소나, and 당신 is banned (§1); this follows `characters/choosing-your-persona.md` |
| **None** (Stay anonymous) | **None**(없음, 익명 유지), the comma form of §5 rule 8 |
| **Show "older messages not sent" note** | **Show "older messages not sent" note**("전송되지 않은 이전 메시지" 안내 표시); the label keeps its straight ASCII quotes, and so does the gloss |
| scene check | 장면 검사 (`agents/memory.md`, `connections/decision-models.md`). 장면 종료 확인 survives only in `chats/peek-prompt.md:91`, where English still says "scene-end check" |
| scene starts (selected in diagnostics) | 장면 시작 지점 |
| **Re-scan scenes** / **Re-scan** | (장면 다시 검사) / (다시 검사); particles 를 (신스) / 을 (리스캔) |

**Gloss placement when a label is already glossed later in the file.** A new, earlier mention of a label that the file already glosses further down stays bare, so each label still has exactly one gloss per file (§5 rule 5). This applies to **Settings** and **Delete** in `home/professor-mari.md` (**General** has no later gloss there, so its first mention takes (일반)), to **Use Decision model** in the new Re-scanning section of `agents/memory.md`, and to the new Message Tools table row in `settings/settings-overview.md`, whose label is glossed in the intro sentence just above. These are translation choices, not a new native-reader review.

## Game sections and Advanced Memory setup (2026-10-14)

Cycle precedent for #7604 and #7595 (`appearance/appearance-settings.md`, `appearance/custom-css-themes.md`, `agents/memory.md`).

| English | Translation |
| --- | --- |
| dialogs (Game windows such as End session or Repair JSON) | **팝업 창**, kept apart from 대화 상자, which these files already use for the Game dialogue box |
| logs / combat panels / choices (Game sections) | 로그, as the **Logs**(로그) button / 전투 패널 / 선택지 |
| the Inventory (in prose) | 인벤토리, unglossed, as in the pack's other prose |
| Game content in a window, such as the Journal | Journal(일지)처럼 창 안에 표시되는 Game 콘텐츠 |

These are translation choices, not a new native-reader review.

## Character recollections (2026-10-14)

Cycle precedent for #7605 (`agents/memory.md`: the new Character recollections section and the Setup priority sentence that links to it). `ko.json` has no `chat.advancedMemory.characterRecollections`, `recollections.*` or `stage.recollecting` value yet, so these glosses follow the nearest shipped strings. Re-check them once `ko.json` ships the keys.

| English | Translation |
| --- | --- |
| recollection / character recollections | **회고** / **캐릭터 회고**. Never 회상, which this file already uses for *recall* (`Memory Recall`(기억 회상), 회상된 장면, 선택적 회상), so "Recollections appear only with recalled scenes" stays 회고는 회상된 장면에만 표시됩니다. The only other 회고 in the pack is the combat recap in `development/game-rulesets-and-sheets-implementation.md`, an engineering memo |
| **Character recollections** (the switch, and the Inspector section) | **Character recollections**(캐릭터 회고), glossed once; particle 를 (리콜렉션스, no batchim). Heading `### 캐릭터 회고` with the pack's `<a id="character-recollections"></a>` anchor; link text `[캐릭터 회고]` |
| personal recollections | Only inside the inline-code prompt line `` `Kaito's personal recollections from this scene: *…*` ``, which stays English |
| **Writing character recollections** (progress stage) | (캐릭터 회고 작성 중), on the `ko.json` `chat.advancedMemory.stage.*` "X 중" pattern (장면 요약 중); particle 로 |
| **Manually edited** | (수동 편집됨), byte-exact `ko.json` `chat.advancedMemory.manual` |
| **Prepare** (short for the memory preparation action) | (준비), on the `ko.json` 기존 기록 준비 / 장면 준비 strings; particle 나 (프리페어) |
| the four-word copy check | Prose, not a label: 네 단어를 연달아 그대로 옮긴 회고는 제외합니다 |
| knowledge start | 지식 범위가 시작되기 전, following the file's 지식 범위 for "knowledge range" |

These are translation choices, not a new native-reader review.


## Agent Organizer

Use the English UI label **Agent Organizer** for the renamed official agent store.

## Mari question card, queued messages, to-do list and Automate active characters (2026-10-31)

Glosses are the shipped `ui/ko.json` strings: **Send now**(지금 보내기), **Queue for later**(나중에 보내도록 대기열에 추가), **Sends when she finishes**(작업이 끝나면 전송됩니다), **Submit**(제출), **Plan from before your last message**(마지막 메시지 이전의 계획), **Automate active characters**(활성 캐릭터 자동화). **Held**(보류 중) is the head of the `mari.queue.held` tooltip. **2 of 5** is glossed (5개 중 2개) after the shipped count format. **Still working** and **X** run unglossed. **Send**(보내기) and **Off**(끔) follow these new app strings; older pack mentions of **Send**(전송) and **Off**(꺼짐) name other controls and stay. **Roleplay Commands**(Roleplay 명령) and **Narrator**(내레이터) reuse the existing pack glosses.

| English | Translation |
| --- | --- |
| question card (Professor Mari) | 질문 카드 |
| waiting message / queue | 대기 중인 메시지 / 대기열 |
| her to-do list | 할 일 목록, heading `Professor Mari의 할 일 목록` after the shipped label |
| pins (Automate active characters) | 고정 / 고정 아이콘 (run-in lead **고정.**) |
| name aliases (Character Tracker) | 별칭 (coined; `ko.json` has no alias string) |
| link text for the setting | 활성 캐릭터 자동화 |

§A-2 applies to the new labels: **Held**(보류 중)가, **Submit**(제출)을, **Send now**(지금 보내기)는, **Decision model**로. The particle follows the label's reading (헬드), not the gloss. In prose the concept stays `Decision 모델`. A label's gloss sits at its first mention in the file, so a new earlier mention takes the gloss from the later one (**Decision model**, **Available variables**). These are translation choices, not a new native-reader review.

## Connections redesign and HTML artifacts (2026-11-01)

Cycle precedent for #8464 (the Connections panel redesign) and #8603 (`/html` and Artifacts on demand), caught up against Engine `staging` `6d96cf919`. Most new `connections.*` keys have no `ko.json` value yet, so the coined glosses below follow the nearest shipped strings. Re-check them once `ko.json` ships the keys.

- **Shipped glosses**, byte-exact `ko.json`. Several come from an older or sibling key with the same English, because the matching `connections.*` key is still empty: **Add**(추가), **Connect**(연결), **Done**(완료), **Main**(메인), **API key**(API 키), **More actions**(추가 작업), **More options**(추가 옵션), **Model for this chat**(이 채팅의 모델), **All models**(모든 모델), **Behind the scenes**(무대 뒤), **Pictures & sound**(그림 및 사운드), **Decision**(판단), **HTML Artifacts**(HTML 아티팩트), **Max Parallel Agent Jobs**(최대 병렬 에이전트 작업 수), **Documents**(문서).
- **Coined glosses**: **Add account**(계정 추가), **Start chatting**(채팅 시작), **Jobs**(작업), **Follow Main**(메인 따르기), **Follows Main**(메인 따름), **Make … my Main**(내 메인으로 설정) with each file's English ellipsis (`...` in `FAQ.md` and `chats/managing-chats.md`), **Make it my Main model**(내 메인 모델로 설정), **Shuffle**(셔플), **Add to Shuffle**(셔플에 추가), **Model for**(용도별 모델) for the `Model for {{job}}` window, **Starred**(별표) and **Star**(별표), **Address**(주소), **Endpoint**(엔드포인트), **Usage and balance**(사용량 및 잔액), **Usage and limits**(사용량 및 한도), **Show the usage meter on the card**(카드에 사용량 미터 표시), **On your computer**(내 컴퓨터), **Search models and accounts**(모델 및 계정 검색), **If it fails**(실패하면), **Edit account**(계정 편집), **Export all accounts**(모든 계정 내보내기), and **Voice (Text to Speech)**(음성, TTS) on the 2026-10-03 (TTS) rule.
- **Three glosses disagree with other `ko.json` strings**, so check them first when the keys ship. **Browse**(찾아보기) follows the "X 찾아보기" strings such as `ui.panels.backgroundpicker.browseLibrary` (라이브러리 찾아보기); the bare `Browse` key `ui.modals.stbulkimportmodal.browse` is 찾기. **Built-in model**(내장 모델) matches the pack's prose 내장 로컬 모델; `ko.json`'s other "Built-in model" keys say 로컬 모델 or 로컬 AI 모델. **Import account**(연결 가져오기) is byte-exact `ui.panels.connectionspanel.importConnection`, a value from before the account rename, so it still says 연결 beside **Export all accounts**(모든 계정 내보내기).
- **account → 계정; connection stays 연결.** A 계정 is one key, sign-in or address for a provider, with its saved models listed under it (`connections/connecting-to-a-provider.md:7`). Where the English still says *connection*, the pack keeps 연결, now defined as one API key, account or endpoint (`FAQ.md:83`). The sentence §6.4 quotes from `FAQ.md:65` is gone. 계정 keeps its older senses: an account with the provider, and a Noodle account. Where the English now says *service* (the **Add account** window's step-1 buttons), the pack says 서비스; *provider* stays 제공자.
- **job → 작업; the Jobs box replaces Defaults.** A job is a role in the **Jobs** box, heading `## 작업별 모델 고르기`, as in the shipped 최대 병렬 에이전트 작업 수. **More actions**(추가 작업) is a separate shipped string, not a job. Files whose English still says **Defaults** (`agents/memory.md`, `lorebooks/semantic-search.md`, `connections/providers-reference.md`, `media/image-providers.md` and others) keep **Defaults**(기본값).
- **Main and Shuffle stay Latin in prose** as role names, with particles by reading: Main이, Main으로, Main을 (메인, ㄴ) and Shuffle을, Shuffle에, Shuffle에서 (셔플, ㄹ). Shuffle replaces the connection **Random** pool, so 랜덤 풀, **🎲 Random** and Quick Connection Switcher(빠른 연결 전환기) are retired from the connection guides. 연결 전환기 survives at `settings/settings-overview.md:133`, where the English still says "connection switchers". Other **Random** labels (Noodle, table games, group chats) are unrelated.
- **Anchors.** `## Shuffle` stays Latin so `#shuffle` resolves; `chats/chat-settings.md` links it. The Korean headings 작업별 모델 고르기, 한 채팅에 쓸 모델 고르기 and 요청형 아티팩트 carry `<a id="choosing-the-model-for-each-job">`, `<a id="choosing-a-model-for-one-chat">` and `<a id="artifacts-on-demand">`. The old `#the-random-pool-and-quick-connection-switcher` anchor is gone, and no ko file links to it.
- **API key and API Key.** Casing follows the English at each site: the new account fields say **API key**, and older editor text still says **API Key**. `connections/local-self-hosted.md` (`:25`, `:31`) and `connections/providers-reference.md` (`:11`, `:50`) gloss each casing once. `media/image-providers.md` glosses only **API key** (`:9`) and leaves **API Key** bare at `:133` and `:153`. Settle one reading of §5 rule 5 in a consistency pass.
- **A deleted first mention passes its gloss on.** When the English removed a label's only glossed mention, the gloss moved to the next one: **API Key** (`connections/local-self-hosted.md:31`, `connections/providers-reference.md:50`), **Connections** (`connections/providers-reference.md:238`), and **Model**, **Save** and **Send Test Message** (`connections/subscription-clis.md:96,130,142`).
- **Artifacts.** 아티팩트 now has two senses, as in English: a package or download artifact (`TROUBLESHOOTING.md`, `development/optional-agent-packages.md`) and an in-story HTML artifact (`roleplay/getting-started.md`, `chats/slash-commands.md`). Artifacts on demand is **요청형 아티팩트**. A spellbook page is 마법서 한 페이지, never 주문서, which reads as "order form". The `a spellbook page` example in the `/html` table row and the "used html command" marker stay English.
- **Picker.** The package API's picker is 선택기, as in `### 공유 연결 선택기` (Shared connection picker) and the existing 채팅 연결 선택기 (`connections/providers-reference.md`). A picker window in the UI is 선택 창 (**Model for** 선택 창, 모든 모델 선택 창).
- **⋯을** (`connections/organizing-connections.md:17,42`, `connections/providers-reference.md:99,160`) is the pack's first particle after a bare symbol. No native reader has checked it, so confirm it before reusing it.

§A-2 applies to the new labels: **Connect**(연결)를 (커넥트), **Done**(완료)을 (던), **Follow Main**(메인 따르기)은 (메인). These are translation choices, not a new native-reader review.

## Faceted sprites, GLB/FBX avatars and profile pickers (2026-11-01)

Cycle precedent for #8654 (`characters/sprites.md`), #8657 (`agents/avatars.md`, `agents/built-in-agents.md`) and the #8646 profile-builder bullets in `chats/settings-profiles.md`, caught up against Engine `staging` `7450d4e70`. `ko.json` has no `avatars.glbFbx.*`, `avatars.setup.kind.glbFbx`, `chat.settingsProfile.builder.clear` or `chat.settingsProfile.builder.none` value yet, so the coined glosses below follow the nearest shipped strings. Re-check them once `ko.json` ships the keys.

- **Shipped glosses**, byte-exact `ko.json`: **Tools**(도구) (`chat.settingsProfile.builder.slot.tool`). **Clear selection**(선택 해제) and **None**(없음) come from sibling keys with the same English (`ui.*.clearSelection`, `avatars.vrm.expressions.none`); one `clearSelection` key says 선택 지우기, so check it first. This **None**(없음) clears a single-item field, a different control from **None**(없음, 익명 유지) (2026-10-11).
- **Coined glosses**: **GLB or FBX model**(GLB 또는 FBX 모델), glossed once at its first mention (setup step 2) and bare after that, and **Import GLB or FBX**(GLB 또는 FBX 가져오기), after **Import PMX or ZIP**(PMX 또는 ZIP 가져오기) and `avatars.vrm.import` (VRM 가져오기). **Avatar type**, **VRM model** and **Faces and mouth shapes** stay bare, as everywhere else in `agents/avatars.md`. **Embed Media** and **Embed Textures** are FBX exporter options in other 3D apps, so they stay unglossed, like Blender's **Preferences**.
- **Faceted sprite names.** The extra words after the expression are 옷차림이나 상태; a sprite's full name is 전체 이름; "the last word is dropped first" is 마지막 단어부터 뺍니다. A trailing `_01` is still a 변형, as in the existing variant sentence.
- **Rigged models.** rigged / to rig is 리깅된 / 리깅하다, after 리깅 in the mesh-avatar sections; a rig is 리그. Heading `## GLB와 FBX 아바타: 리깅된 모델` with `<a id="glb-and-fbx-avatars-rigged-models">`; link text `[GLB와 FBX 아바타]`. A bone is 본, as in "VRM이 요구하는 본" in the same file; matched by name is 이름으로 연결. Waiting poses are 대기 자세, as in the performance section. Body parts: 엉덩이, 척추, 위팔, 아래팔. A-pose is A 포즈, spaced like the existing T 포즈.
- **Blend shapes.** blend shape / shape key / morph target is 블렌드 셰이프 / 셰이프 키 / 모프 타깃. 타깃 is the standard spelling; the pack's only 타겟 is the `ko.json` gloss **Select Target**(타겟 선택) in `roleplay/combat-encounters.md`.
- **Files.** binary / ASCII is 바이너리 / ASCII 형식; the model's own physics is 물리 시뮬레이션, as in the MMD section; the author's terms are 이용 조건.
- **Profile builder.** multi-select is Ctrl(macOS에서는 Command)을 누른 채로 여러 항목을 고르다 (particle by the reading 컨트롤); the phone's selection controls are 선택 컨트롤; a library sidebar is 라이브러리 사이드바; a single-item field is 항목 하나만 받는 필드. 슬롯 stays the builder slot and 필드 is the drop target, after the shipped `chat.settingsProfile.builder.libraryHint` (항목을 필드로 끌어다 놓으세요).

§A-2 applies to the new labels: **GLB or FBX model**이 / 을 / 로 (모델), **Import GLB or FBX**(GLB 또는 FBX 가져오기)를 (에프비엑스), **Clear selection**(선택 해제)을 (셀렉션), **None**(없음)을 (논). These are translation choices, not a new native-reader review.

## Scoped regex in favorite layouts, embedding test and the Termux upgrade (2026-11-02, #8681)

Cycle precedent for #8681 (`lorebooks/semantic-search.md`, `chats/chat-settings.md`, `chats/settings-profiles.md`, `extending/regex-scripts.md`, `installation/android-termux.md`, `TROUBLESHOOTING.md`), caught up against Engine `staging` `db2d6ead7`.

- **Shipped glosses**, byte-exact `ui/ko.json`: **Use preset default**(프리셋 기본값 사용) (`chat.settings.regex.usePreset`), **Scoped regex default**(범위 정규식 기본값) (`presets.regex.defaultMode`, as in `prompts/presets.md`) and **Reset View**(보기 초기화) (`chat.settings.resetView`). **Advanced**(고급) and **More**(더보기) come from sibling keys with the same English (`settings.tabs.advanced.label`, `navigation.topbar.more`), because the editor's `connections.editor.section.advanced` and `connections.editor.more` have no value yet. **Built-in model**(내장 모델) reuses the 2026-11-01 coined gloss.
- **Stale shipped glosses, kept byte-exact.** **Embedding provider**(임베딩 연결) and **Same as this provider**(이 연결과 동일) are the current values of `ui.connections.connectioneditor.embeddingConnection` and `sameAsThisConnection`, written for the English before the rename (Embedding Connection, Same as this connection). They are what the Korean UI shows today, as with **Import account**(연결 가져오기) (2026-11-01). Re-check them when the keys are retranslated; 임베딩 제공자 and 이 제공자와 동일 would follow the pack's 제공자. `lorebooks/semantic-search.md` glosses **Embedding provider** at its first mention, which the old **Embedding Connection** never had in that file.
- **Coined**: **Test embedding**(임베딩 테스트), on the pattern of **Test Image**(이미지 테스트) and **Test Video**(동영상 테스트), because `connections.embeddingTest.*` has no ko value. The result string "1536 dimensions" stays English in ASCII quotes.
- **Semantic search (embeddings)** keeps the pack's shortened gloss (시맨틱 검색), as in `agents/memory.md`, `agents/knowledge-sources.md` and `lorebooks/overview.md`. The heading `## Semantic search (embeddings) 패널` keeps the Latin label.
- **Scoped Regex Scripts mode** in prose is `Scoped Regex Scripts 방식`, after the file's 방식 for the three modes. The per-script switch is global: 이 스위치는 스크립트 자체의 설정이므로…모든 채팅에서 그 스크립트가 바뀝니다. The favorite layout star is 즐겨찾는 배치 별; the link text for the default settings profile is 기본 설정 프로필.
- **Anchors.** `<a id="the-per-chat-scoped-regex-scripts-setting">` sits above `### 채팅별 Scoped Regex Scripts 설정` and `<a id="choosing-the-default-profile">` above `## 기본 프로필 정하기`, because new English links in `chats/chat-settings.md` and `extending/regex-scripts.md` target those fragments.
- **Termux upgrade.** `pkg upgrade` is 업그레이드; the `android-termux.md` colon ("…only some packages: a newer Node.js cannot start…") is joined as 지원하지 않으며, 새 Node.js는…시작할 수 없습니다, not as a 때문입니다 reason clause, which would make the Node.js failure the cause of Termux's policy; 업데이트 stays for the updated launcher (업데이트된 Termux 런처). Termux libraries are Termux 라이브러리; a configuration file is 설정 파일; "press Enter to keep your current one" is Enter를 눌러 현재 파일을 유지하세요. The new heading is `### Termux: CANNOT LINK EXECUTABLE "node" 오류`, after the file's `'pnpm' is not recognized` 오류 heading; nothing links to it, so it has no `<a id>`. **Could not verify that this Marinara Android build can safely read your stored data** is a status string and stays unglossed.
- **Reset View drift.** `chats/chat-settings.md`, `chats/settings-profiles.md` and `roleplay/hud-and-trackers.md` still gloss **Reset View**(화면 배치 초기화), against the shipped 보기 초기화 used in `extending/regex-scripts.md`. Align them in a consistency pass, not in a mirror commit.

§A-2 applies to the new labels: **Advanced**(고급)를 (어드밴스드), **More**(더보기)를 (모어), **Test embedding**(임베딩 테스트)을 (임베딩), **Embedding provider**(임베딩 연결)를 and **Embedding provider**가 (프로바이더), **Use preset default**(프리셋 기본값 사용)는 / 로 (디폴트), **Scoped regex default**(범위 정규식 기본값)를, **Install / Start Marinara**(Marinara 설치/시작)를 (마리나라). `TROUBLESHOOTING.md` glosses **Install / Start Marinara** at the new section, its first mention in the file; the later Android localhost mention stays bare. These are translation choices, not a new native-reader review.

## ComfyUI authenticated proxy (2026-11-06, #8854)

Precedents from the #8854 mirror of #8844 (`media/comfyui.md`), drafted against #8844 head `fbd9ca8821`:

- **Shipped glosses**, byte-exact `ui/ko.json`: **Custom Request Headers**(사용자 지정 요청 헤더) (`settings.connection.customHeaders.label`), **Video defaults**(동영상 기본값) and **Test video**(영상 테스트), as in `media/scene-video.md`, and **API key**(API 키). `media/comfyui.md` glosses each once at its first mention in the new section; **Connections**, **Local image defaults** and **Test image** stay bare there because the file already glosses them in `## Marinara 연결 만들기`.
- **Test video drift.** The 2026-11-02 entry above cites **Test Video**(동영상 테스트). The pack (`media/scene-video.md:17`) and `ko.json` `ui.connections.connectioneditor.testVideo` both say 영상 테스트, so new glosses use (영상 테스트). Correct that entry in a consistency pass.
- **Heading** `## 인증 프록시 사용하기`, under `<a id="use-an-authenticated-proxy"></a>`. The step 2 link and the Troubleshooting row reuse it as link text: `([인증 프록시 사용하기](#use-an-authenticated-proxy) 참고)` and `…를 참고하세요`.
- **New terms.** A proxy in front of ComfyUI is ComfyUI 앞에 있는 프록시; credentials are 인증 정보; an auth scheme such as `Basic ...` is 인증 방식, kept apart from the URL 스킴 in `connections/decision-models.md`; "secrets" are 비밀 값 (`FAQ.md`, `TROUBLESHOOTING.md`), not 시크릿, which stays the admin secret. "Account exports leave the key out" follows `FAQ.md`'s 내보낼 때는 비밀 값이 빠지므로: 계정을 내보낼 때는 키가 빠집니다. The request list is 대기열 등록, 기록 조회, 이미지 다운로드, 참조 이미지 업로드, 모델 목록 조회.

§A-2 applies to the new labels: **Connections**를 (커넥션스), **Local image defaults**나 and **Video defaults**(동영상 기본값)를 (디폴츠), **Test image**나 / 를 (이미지) and **Test video**(영상 테스트)를 (비디오). 401이나 and 403으로 follow the Korean readings 사백일 and 사백삼. These are translation choices, not a new native-reader review.

## Music DJ folders per chat and character (2026-11-07, #8913, #8931)

Precedents from the #8913 and #8931 mirror (`media/music.md`, `game/game-assets.md`, `connections/decision-models.md`), against Engine `d055e94915`:

- **Shipped glosses**, byte-exact `ui/ko.json`: **Chat Settings**(채팅 설정), **Choose Folder**(폴더 선택), **Music folder on this device**(이 기기의 음악 폴더), **Export Profile**(프로필 내보내기), **Apply to**(적용 대상) (`spriteLayoutApplyTo`), **This chat**(이 채팅) (`generationParameters.source.chat`), **Default**(기본값) and **Not set up**(설정되지 않음) (`avatars.setup.kind.notSetUp`). The old first mentions of **Choose Folder** and **Music folder on this device** in `media/music.md` were deleted, so their glosses moved to step 3 of the new section.
- **Coined**, because `ui/ko.json` has no value for the new keys yet (recheck when they ship): **Default music folder on this device**(이 기기의 기본 음악 폴더), **All chats (default)**(모든 채팅, 기본값) (a comma, not nested parentheses), **In use:**(사용 중), **Use default**(기본값 사용), **Unlink from**(연결 해제), **Reinstall**(다시 설치), after `ui.modals.modeldownloadmodal.reinstallRuntime` 런타임 다시 설치, and **Needs reinstall**(다시 설치 필요). Status strings take glosses here, as **Needs key**(키 필요) and **Follows Main**(메인 따름) already do. **From** stays bare: the shipped "From" values (시작일, 시작) are another sense.
- **Heading** `### 채팅이나 캐릭터마다 다른 폴더 쓰기`, a `-기` heading like `## 직접 가진 음악 파일 쓰기`, under `<a id="use-a-different-folder-for-a-chat-or-character"></a>`. The `game/game-assets.md` link reuses it as link text: `[채팅이나 캐릭터마다 다른 폴더 쓰기](…)를 참고하세요`.
- **Terms.** 분기, 그룹 채팅, 설정 프로필, 런타임, Python 패키지, 사운드트랙. Where a folder comes from is 출처, the `ko.json` word in `출처: {{value1}}`. A chat plays a folder (이 채팅이 재생하는 폴더); the new row is 채팅에서 잘못된 폴더가 재생됨. **Use default** and **Unlink from** 해제합니다 the folder setting, so no one reads them as deleting files; the **Unlink from** item says 버튼, as `AgentAddSetupFields.tsx` confirms.

§A-2 applies to the new labels: **Apply to**(적용 대상)를 / 가 (투), **Chat Settings**(채팅 설정)를 (세팅스), **Choose Folder**(폴더 선택)를 (폴더), **From**과 and **Unlink from**(연결 해제)과 (프롬), **This chat**이 (챗), **Needs reinstall**(다시 설치 필요)이 and **Reinstall**(다시 설치)은 (리인스톨), **Not set up**(설정되지 않음)이 (셋업), **Use default**(기본값 사용)는 / 를 (디폴트), **In use:**를 (유즈). These are translation choices, not a new native-reader review.

## Chat Settings card link, per-chat Game Assets folder, local voice servers (2026-11-07, #8938, #8940, #8942)

Precedents from the #8938, #8940 and #8942 mirror (`chats/group-chats.md`, `media/music.md`, `media/tts-setup.md`), against Engine `9650a8e6f0`:

- **Shipped glosses**, byte-exact `ui/ko.json`: **Open character card**(캐릭터 카드 열기) (`ui.chat.chatsettingsdrawer.openCharacterCard`), glossed in the Characters table like its other tooltip labels, and **Game Assets Music Folder**(게임 에셋 음악 폴더) (`ui.chat.musicdjsetupfields.gameAssetsMusicFolder`), glossed once in the new `media/music.md` paragraph. **Add Character** and **Chat Settings** stay bare in the table (glossed in its first row and in the section intro); **This chat** stays bare in `media/music.md`, glossed in the **Apply to** table.
- **On this device** keeps the pack's coined (이 기기) in `media/tts-setup.md`; `ui/ko.json` still has no value for `connections.accounts.section.device` or `connections.add.tag.device` (recheck when they ship). The field's hint (`gameAssetsMusicFolderForThisChatOnly`) has no `ui/ko.json` value either; the guide paraphrases it, so it takes no gloss.
- **Terms.** Members already in the chat 체크되어 있습니다, as in `conversation/table-games.md`; add or remove = 넣거나 뺄 수 있습니다, with the table's 빼기; a member's full card = 멤버의 전체 카드; 하위 폴더 and `music/combat`, as in the `media/music.md` **On** bullet; a voice server on your computer or private network = 내 컴퓨터나 사설 네트워크에 있는 … 음성 서버, with 사설 네트워크 from `REMOTE_ACCESS.md` and `TROUBLESHOOTING.md`. "**This chat** also shows" is **This chat**을 고르면 …도 표시됩니다, because the field appears when **Apply to** is **This chat** (`AgentAddSetupFields.tsx`). A chat's own folder stays 채팅 자체의 폴더.

§A-2 applies to the new labels: **Add Character**를 (캐릭터), **Open character card**(캐릭터 카드 열기)를 (카드), **Chat Settings**가 (세팅스), **This chat**을 (챗), and the unglossed PocketTTS나 (에스). These are translation choices, not a new native-reader review.

## Notices DNS and Capability API 1.817 (2026-11-07, #8954)

Precedents from the #8954 mirror (`CONFIGURATION.md`) and the #8951 developer-doc catch-up (`development/optional-agent-packages.md`), against Engine `dd85f7b40d`:

- **Name lookup**, coined here (no `ui/ko.json` string covers it): hosts file = hosts 파일, Latin without a code span as in English (`TROUBLESHOOTING.md` keeps `/etc/hosts` as code); DNS server = DNS 서버; "asks the DNS servers directly" = DNS 서버에 직접 조회합니다, with 조회, the usual word for a DNS lookup. "Names that only your local network knows" = 내 로컬 네트워크에서만 통하는 이름, with 로컬 네트워크 from `installation/macos-linux.md` and `media/image-providers.md` and 내 for "your" as in the 2026-11-07 voice-server entry; "short names without a domain other than `localhost`" = 도메인 없는 짧은 이름(`localhost` 제외), a parenthetical as in `development/localization.md`, because `localhost`를 제외한 도메인 can read as "domains other than `localhost`".
- **resolv.conf.** The Termux colon is split into two sentences: `$PREFIX/etc/resolv.conf`에 적힌 DNS 서버를 씁니다. 이 파일을 수정하지 않았다면 Google의 `8.8.8.8`과 `8.8.4.4`입니다. The `#outbound-http-proxy` link text is 아웃바운드 프록시, after the heading 아웃바운드 HTTP 프록시. The `MARINARA_NOTICES_URL` row adds 이 URL의 호스트는 hosts 파일이나 DNS에 있어야 합니다 ("its host" made explicit as the URL's host).
- **Capability API 1.817.** Heading `### Capability API 1.817: 채팅 분기가 만들어졌음을 패키지에 알리기`, a `-기` heading like the 1.814 and 1.815 siblings, under `<a id="capability-api-1817-telling-a-package-that-a-chat-was-branched"></a>`, since every Capability API heading in the file has one (nothing links to it yet). A branched chat is 채팅 분기가 만들어지다, chat-sense 분기 after `chats/branches.md` 분기 만들기; the copy is 사본, as there. "awaits it once" = 한 번 호출하고 끝날 때까지 기다립니다, after the file's `ensureMarinaraHost()`를 기다리므로; branch route = 분기 라우트, after 생성 라우트 and 장면 라우트; "logged and ignored" = 로그에 기록하고 무시하며; soft seam = 소프트 인터페이스 and optional method = 선택적 메서드, as in 1.391.

§A-2 has nothing new to check: no glossed labels were added. Particles after Latin and code follow their Korean readings: `chatBranched({ chatId, parentChatId })`를 (아이디), `8.8.8.8`과 (팔), [아웃바운드 프록시](#outbound-http-proxy)가. These are translation choices, not a new native-reader review.

- The UI Editor steps for the app background (#8927): **UI Editor** is glossed once as (UI 편집기), **Whole app** as (앱 전체) and **Choose what to change…** as (변경할 대상 선택); the heading is "앱 배경과 강조 색상". New label references take "항목" instead of a particle so none has to follow the Latin reading, while "**Save**(저장)를" keeps the pack's 21 existing uses.

## Card field alternative names and the Chat Settings picker (2026-11-10, #9012)

Precedents from the #9011 mirror (`characters/creating-and-editing-characters.md`, `characters/personas.md`), against Engine `ee5bc8e080`:

- **Card Field Alternatives**(카드 대체 필드) is glossed at its first bold use in `creating-and-editing-characters.md` and again in the personas bullet, inside the combined **Chat Settings → Card Field Alternatives**(채팅 설정 → 카드 대체 필드) pair. The first rule never names the label; it writes **Chat Settings** bare. The pack's term for an alternative field is **대체 필드** (`ui.cardFields.alternativeTitle` = **{{field}} 대체 필드 {{index}}**), so the section label is 카드 대체 필드, not a new coinage for "card field alternatives".
- **Original**(원본) is glossed once, in the paragraph, matching `ui.ui.spritegenerationmodal.useOriginal` (원본 사용); the pack otherwise uses 원본 for "the original" of a card or copy.
- Step 2's example title, **Backstory alternative 1**, expands the app's string with `chat.settings.inlineEditor.fields.backstory` = 배경 이야기: **Backstory alternative 1**(배경 이야기 대체 필드 1). *Optional* opens the step as **선택 사항:** with the pack's colon (`agents/custom-agents.md:184`, `agents/hierarchical-maps.md:61`). *Up to 60 characters* is **최대 60자입니다**; *leave the name empty to keep the numbered title* is **이름을 비워 두면 번호가 붙은 제목이 유지됩니다**, with **유지됩니다** for a value that stays.
- *Its title* is **대체 필드의 제목**: the component renders `ui.cardFields.alternativeTitle` as the title, and the pack calls the numbered string a 제목. *Applies from the next reply* is **다음 답변부터 적용됩니다**, after 다음 답변 in `home/professor-mari.md:262`. *The section is hidden* is **이 섹션은 표시되지 않습니다**, the pack's **표시되지 않습니다** for something that does not appear.
- The first rule keeps **한 채팅은 필드마다 대체 필드를 하나만 쓸 수 있습니다** and adds the parallel **또는 Chat Settings에서 다른 대체 필드를 고르면**; **Chat Settings** runs bare after its gloss in the paragraph.
- In the personas bullet, *name each alternative* is **각 대체 필드에 이름을 붙일 수 있고** and *switch between them* is **서로 전환할 수 있습니다**; the path is **Chat Settings → Card Field Alternatives**(채팅 설정 → 카드 대체 필드), one gloss pair for the bold span.

§A-2 applies to the new labels: **Chat Settings**(채팅 설정)를 (세팅스), **Card Field Alternatives**(카드 대체 필드)를 (얼터너티브스), **Original**(원본)을 (오리지널), **Backstory alternative 1**(배경 이야기 대체 필드 1)을 (원), and `Young`을 (영). The first rule writes Chat Settings bare before 에서. These are translation choices, not a new native-reader review.
## Rulesets in Roleplay (2026-11-11, #8999)

Precedents from the #8999 sync of `roleplay/rulesets.md` (new), `game/rulesets.md`, `chats/chat-settings.md` and `roleplay/getting-started.md`, plus the 22 `chat.settings.ruleset.*` UI strings, against Engine `dcbaa4b9b8` (merge of #8998):

- The new page reuses the Game Mode words: *ruleset* 규칙 집합, *sheet* 시트, *check* 판정, *skill* 기술, *difficulty* 난이도, *turn* 턴, *swipe* 스와이프, *branch* 분기. *Dice card* is 주사위 카드 (`game/dice-and-skill-checks.md`); *tracker panel* keeps Latin **Tracker Panel**, as `roleplay/hud-and-trackers.md` writes it; a sheet *resource* is 자원, the word `game/rulesets.md` uses.
- Its labels use the pack's gloss form (English bold, Korean in half-width parentheses, no space): **Chat Settings**(채팅 설정), **Ruleset**(규칙 집합), **Build sheet**(시트 만들기), **Open sheet**(시트 열기), **Remove sheet**(시트 제거), **Add missing sheets**(빠진 시트 추가), **Edit ruleset sheet**(규칙 집합 시트 편집), **Save sheet**(시트 저장), **Rest**(휴식), **Success**(성공), **Failure**(실패). **No sheet:** is glossed (시트 없음) after the colon, and **None**(없음) matches `chat.settings.ruleset.none`.
- UI cross-references quote the pack's own translated label in straight ASCII double quotes, as the pack's 1,500 straight and 0 curly quotes require, and point with **→**: `chat.settings.ruleset.noMembers` says "빠진 시트 추가" and `removeMessage` says 채팅 설정 → 규칙 집합. Key names stay English.
- `game/rulesets.md` gains the Roleplay sentence after the Official/Community bullets and, with it, `<a id="get-a-ruleset"></a>` above 규칙 집합 구하기: the new page links `#get-a-ruleset`, and a translated heading yields no English slug.
- **Scroll button** is **두루마리 버튼**, not 스크롤 버튼: *Use the character sheets* in `roleplay/rulesets.md` describes the parchment-scroll control (`ScrollText` in `TrackerDataSidebar.tsx`) that opens your persona's sheet, and the pack's word for a parchment scroll is 두루마리 at `chats/guided-and-impersonate.md:42` (아이콘(두루마리)). 스크롤 is reserved for actual scrolling.

## Roleplay message box opacity (2026-11-11, #9063)

Precedents from the #9063 sync of `characters/colors-and-stats.md`, "세 가지 색상", against Engine `ced9558565` (merge of #9091): the old sentence saying the slider *replaces* saved transparency is gone. The construction is multiplication, **슬라이더 값을 곱합니다**, and a color's own alpha follows the same verb (**그 알파 값에 슬라이더의 값을 곱한 만큼의 투명도**). *Alpha* is **알파 값**. *Fill* is **채우기** (the noun the pack uses for a filled area), after **Background Color**(배경 색상)는 … 채웁니다 in `appearance/custom-css-themes.md`; *chat widget* is **채팅 위젯**, matching **Chat widget style**(채팅 위젯 스타일). The new paragraph reuses **Apply preset colors**(프리셋 색상 적용) with half-width, tightly attached parentheses and runs the label bare afterwards.

## ntfy push notifications (2026-11-24, #9755)

`ui/ko.json` has no `settings.notifications.push.*` value yet, so the new `settings/settings-overview.md` glosses are coined (recheck when they ship). An ntfy **topic** is **주제** and subscribing is **구독**, the words the ntfy Android app's Korean strings use; ntfy stays Latin and takes 를/는 (vowel-final reading). The server-sent "Marinara test notification" and "Open Marinara to read it." are English-only, so they stay unglossed (§5 rule 7) with a carrier noun (알림, 문구).

**Jobs summary and page (2026-11-24, #9760).** The Jobs box is now **Jobs**(작업) 요약 at the top of the panel and **Jobs** 페이지, opened with **All jobs**(모든 작업); rows are named by the job alone (**Voice** 옆의 톱니바퀴, **Jobs** 페이지에서 **Decision**을 클릭). Coined until `ui/ko.json` ships the keys: **Own model**(자체 모델), **Follow Agents**(에이전트 따르기), **Low balance**(잔액 부족), **No credit left**(크레딧 없음), **Browse all N models**(모델 N개 모두 찾아보기) and **Sort: Custom**(정렬: 사용자 지정) with the shipped option values; **Pick**(선택), **Saved**(저장됨), **All**(전체) and the page section **Off**(꺼짐) come from sibling keys.

**NovelAI V5 references and automatic defaults (2026-11-25, #9772, `media/image-providers.md`):** **Steps**(단계) and **Prompt guidance**(프롬프트 가이던스) are the shipped `ui/ko.json` strings, and **Automatic**(자동) repeats the file's gloss on the English label (§5) for the empty fields' placeholder *Automatic (23)*, which `ui/ko.json` renders *자동(23)*; the defaults-table cell is 자동. Prose uses 스텝 수 and 가이던스. The pack has no 자동 값 or 자동값, so the old values now use 자동으로 정해지는 값. **Style fidelity (V4.5 only)** takes the carrier noun 설정, which keeps a particle off the closing parenthesis, and runs bare because the sentence names 스타일 충실도 (`ui/ko.json`). `nai-diffusion-5-full`이나 follows the ㄹ-final reading; NovelAI's currency **Anlas** stays Latin and takes 가 (안라스, vowel-final).

## v2.5.3 catch-up (2026-11-28, Engine `f9fdcdb48d`)

- **Otome Hearth** (`agents/built-in-agents.md`): *love interest* is **공략 대상**, the Korean otome community's word; *otome game* is 오토메 게임. Package-only labels with no `ui/ko.json` key (**Starlight**, **Lines & Veils**, **Remind Me**, and Saucelings' **Nook**, **Journal**, **Album**, **Menagerie**) run bare (§5 rule 6). *Caretaker* is 돌보미.
- **Edit ruleset sheet** keeps the byte-exact `game.ruleset.sheet.edit` gloss (시트 편집) in `appearance/custom-css-themes.md`, as `game/rulesets.md` does. `roleplay/rulesets.md` still says (규칙 집합 시트 편집) from the #8999 cycle; align it in a consistency pass.
- Labels added in this cycle with no `ui/ko.json` value run bare: **View source**, **Show older versions**, **Show fewer versions**, **Float Prof. Mari**, **Dock Prof. Mari back**, **Revert to card portrait**, **Rewrite portrait prompts with AI**, **Show ranks on the sheet as** and its five options. Re-check them once the keys ship.
- Rank display (`extending/ruleset-sheets.md`, `appearance/custom-css-themes.md`): *check value* is 판정 값, *proficiency tier* 숙련 단계, *trained* 훈련된, *roll-under* 목표 이하 굴림 (as `development/ruleset-creators-guide.md`). A numeric range in prose uses `~` (`1,000~16,000`), not an en dash.
- New headings that other pages link to get the English slug as an anchor above them: `<a id="storage"></a>` (CONFIGURATION.md) and `<a id="cannot-access-a-network-or-external-folder"></a>` (TROUBLESHOOTING.md).

## v2.5.3 security guides (2026-11-28, #9918, #9920, #9924)

- `REMOTE_ACCESS.md` gains `### 전달 헤더 추가하기` under `<a id="add-a-forwarding-header"></a>`. English now links three older headings by fragment, so `<a id="option-2-ip-allowlist"></a>`, `<a id="private-network-bypass-reference"></a>` and `<a id="set-the-admin-secret-in-env"></a>` sit above them. *Forwarding header* stays 전달 헤더, *single-label name* is 점이 없는 이름 (after the existing 점이 없는 LAN 이름), *this computer's own name* is 이 컴퓨터 자신의 이름.
- `ui/ko.json` glosses: **These can open Marinara without a password:**(다음 대상은 비밀번호 없이 Marinara를 열 수 있습니다:) and **Permissions mode**(권한 모드). **Too many wrong admin secrets.** is a server error string and stays English, like **Too many wrong passwords.**
- Professor Mari's limits (`home/professor-mari.md`): *dependency patches* 의존성 패치, *background jobs* 백그라운드 작업, *symbolic links* 심볼릭 링크 (new to the pack).

## Card ID macro selectors and Individual turns (2026-11-28, #9931)

- `prompts/macros.md` gains `### ID로 다른 카드 참조하기` under `<a id="reference-another-card-by-its-id"></a>`, because the macro table and `chats/group-chats.md` link that fragment.
- *Reference* is 참조 / 참조하다, as in the file's earlier paragraph. The suffixes after the ID are 단어, a *field word* is 필드 단어, and the *card added* column is 추가되는 카드 with 없음. Particles follow the Korean reading of the suffix: `.name`과, `.all`은.
- **ID Macro Cards**(ID 매크로 카드) 마커 and **Author's Notes**(작가노트) take the `ui/ko.json` strings, glossed once in `prompts/macros.md`. The unbolded *Author's Note* in `chats/group-chats.md` is Author's Note(작가노트). *Tracker defaults* is 트래커 기본값 and *RPG attributes* RPG 속성, as in `chats/guided-and-impersonate.md`.
- Group modes run bare in prose: Merged 그룹, Individual 그룹, Roleplay의 Individual 모드. A character's *turn* is 턴, a group *member* 멤버, an *impersonated reply* Impersonate로 쓴 답장, and *knowledge range* 지식 범위 (`agents/memory.md`).

These are translation choices, not a new native-reader review.

## World Maps 1.8.1 travel, Chat Settings search and the narrator source (2026-11-30, #9971, #9958, #9957, #9973, #9975)

- `agents/hierarchical-maps.md` gains `### 모델이 읽는 장소 텍스트` under `<a id="which-location-text-the-model-reads"></a>` and `### 목적지와 이동 방식 고르기` under `<a id="choose-a-destination-and-how-to-travel"></a>`, because the file links both fragments. The renamed troubleshooting headings (`### 예약된 이동이 Needs review로 표시됩니다`, `### 한 단계씩 가는 이동이 진행되지 않습니다`, `### 장소에 No available route from here가 표시됩니다`) and `chats/chat-settings.md`'s `## 설정 찾기` and `## Quick Access에 섹션 고정하기` take no anchor; nothing links them. `development/frontend.md` already had `<a id="panel-system-componentspanels"></a>`.
- Labels with no `ui/ko.json` value run bare (§5 rule 6), as in the 2026-11-28 catch-up: the World Maps package labels **Step by step**, **Travel now**, **Shortest route**, **No available route from here**, **Next stop**, **Replace move**, **Leave**, **Enter**, **Nearby**, **Explore inside**, **Show in bar** and its four options; the field names **Public description**, **Private model memory** and **Awareness summary**; and **Search settings…**, **Pin Translation to Quick Access** and **Quick Access**. The old **Set destination**(목적지 설정) gloss left with its label.
- **Story location**(스토리 위치), the `ui/ko.json` string, moved its gloss to the new first mention in 목적지와 이동 방식 고르기. **Set current story location**(현재 이야기 위치 설정) and **Hierarchical world map**(계층형 세계 지도) keep theirs. **Talk to Party**(파티에게 말하기) and **Talk to GM**(GM에게 말하기) reuse `game/getting-started.md`. **Edit**(편집) and **Done**(완료) take the sibling-key strings, as in the 2026-11-01 section.
- *Stop* is 경유지, *step-by-step travel* 한 단계씩 가는 이동, *queued travel* 예약된 이동, *one move away* 한 번에 갈 수 있는 곳. The location bar is **Story location** 막대, replacing 컨트롤, like the existing 상단 막대; the phone's map pin and the section pin are 핀. *Awareness summary* in prose is 인지 요약.
- `development/frontend.md` (#9957): *upright phone* is 세로 화면의 휴대전화, the *Home browser tab strip* Home 브라우저의 탭 줄, the *pasta logo* 파스타 로고; *every device* is 모든 기기.
- `media/tts-setup.md`: **Narrator source** and **Same as character voices** run bare (no `tts.narratorSource.*` value). Shipped glosses: **This device**(이 기기), the same wording as **On this device**(이 기기), and **Local PocketTTS**(로컬 PocketTTS). **Built-in model (TTS)**(내장 모델, TTS) takes the comma form of the 2026-10-03 (TTS) rule; `ui/ko.json` says 내장 모델(TTS). **Default voice** and **Voice settings** stay bare, as elsewhere in the file. *Source* is 소스, *main voice model* 주 음성 모델, *auto-play* 자동 재생.
- **Roleplay speaker extractor**(롤플레이 화자 추출기) moved its gloss from the emotion-indicators paragraph to the new first mention in 내레이터 목소리, following the 2026-10-31 rule (a new earlier mention takes the gloss from the later one), not the 2026-10-11 note that left such mentions bare.
- §A-2 applies to the new labels: **Edit**(편집)를 (에디트), **Done**(완료)을 (던), **Replace move**로 (무브), **No available route from here**가 (히어), **Narrator source**는 (소스), **Same as character voices**로 (보이시스), **This device**(이 기기)로 (디바이스), **Built-in model (TTS)**(내장 모델, TTS)가 (티티에스), **Roleplay speaker extractor**(롤플레이 화자 추출기)가 (익스트랙터).
- Residual: the new fallback paragraph says 내레이터 목소리, the pack's prose spelling (60 uses); 나레이터 survives only in the `ui/ko.json` strings **Narrator voice**(나레이터 음성) and **Use separate narrator voice**(별도 나레이터 음성 사용), and in **Merged (Narrator)**(병합, 나레이터).

These are translation choices, not a new native-reader review.

## Floating panels (2026-12-01, #10041)

- The `omnibar.float.*` keys have shipped, so the 2026-11-28 "run bare" note for **Float Prof. Mari** and **Dock Prof. Mari back** is reversed: they take the byte-exact `ui/ko.json` glosses (Mari 교수님을 떠 있는 창으로 열기), (Mari 교수님을 원래 위치로 돌려놓기), as **Ask Professor Mari**(Mari 교수님에게 묻기) and the Search and Professor Mari settings gloss already do. 화면 속 화면 버튼 describes the picture-in-picture icon and stays as the separate parenthesis after the label.
- The #10041 panels follow that pattern, coined: **Float Settings**(Settings를 떠 있는 창으로 열기), and likewise for Characters, Personas, Lorebooks and Presets; **Dock Settings back into the sidebar**(Settings를 사이드바로 되돌리기). *Float* is 띄우다 / 떠 있는 창, *dock* 고정, *reduced motion* 모션 줄이기 (as in `appearance/appearance-settings.md`).

## Weighted Shuffle (2026-12-03, #10150)

- *weight* is **가중치** (가중치를 주다, 가중치가 높은); the input is **입력란**. A *share* is **비율**, the figure **백분율**.
- **Weighted Shuffle** is glossed(가중치 셔플) and takes 을 by its reading (셔플, ㄹ); **Skipped** takes 가 / 에 (스킵트). The switch heading is `### 가중치 셔플` and the guide heading `### 일부 모델을 더 자주 고르기`.
- **Skipped** is a status string: bold English, no gloss.
- *Waiting for review* is **검토를 기다리는**; *untick* is **체크를 해제하다**; *the nearest limit* is **가장 가까운 한계값**. Ranges up to 1000 keep the English `1000` (§4: a thousands comma only where the English has one).
- `ui/ko.json` has no `settings.features.weightedShuffle.*` or `connections.switcher.shuffle*` value yet, so the **Weighted Shuffle** gloss is coined; recheck it when the UI pack ships those keys.
- Both new headings carry English anchors: `<a id="weighted-shuffle"></a>` in `configuration/features.md` and `<a id="pick-some-models-more-often"></a>` in `connections/organizing-connections.md`, which `features.md` links.

These are translation choices, checked by one review agent per script family, not a new native-reader review.

## Music & Sound Effects accounts and Own speech server (2026-12-03, #10198, #10205, #10204)

- `ui/ko.json` has no `connections.add.speechServer` or `connections.add.musicServer` value yet, so **Own speech server**(자체 음성 서버) and **Own music server**(자체 음악 서버) are coined after the pack's **Own decision server**(자체 판단 서버). Recheck them when the UI pack ships those keys.
- The three new headings carry English anchors: `<a id="adding-a-music--sound-effects-account"></a>` in `connections/connecting-to-a-provider.md`, `<a id="your-own-speech-server"></a>` in `media/tts-setup.md` and `<a id="generate-music-and-sound-effects"></a>` in `media/music.md`.

These are translation choices, checked by one review agent per language, not a new native-reader review.

## Floating Windows step, Drag and drop it, whole-chat memory (2026-12-03, #10234, #10235, #10236)

- `ui/ko.json` has no `ui.layout.panelFloat.*` or `onboarding.floatPanels.*` value yet. **Float Chats**(Chats를 떠 있는 창으로 열기) follows **Float Settings**; **Drag and drop it**(끌어다 놓으세요) and the card title **Floating Windows**(떠 있는 창) are coined. Recheck them when the UI pack ships those keys.
- `chats/export-import.md`: *search vectors* are 검색 벡터; a *range export* is 범위 지정 내보내기, after **Export a range**(범위 지정 내보내기); *this install* is 이 설치, as in `chats/settings-profiles.md`.

These are translation choices, not a new native-reader review.

## World State hover, deleting messages in memory, Character fields, API 1.847 (2026-12-06, #10300, #10301, #10304, #10311)

- `ui/ko.json` has no `ui.agents.agenteditor.characterFields` or `ui.agents.agenteditor.defaultCustomFields` value yet. **Character fields**(캐릭터 필드) and **Default custom fields**(기본 사용자 지정 필드) are coined; recheck them when the UI pack ships those keys.
- New headings carry English anchors: `<a id="deleting-messages"></a>` in `agents/memory.md` and `<a id="capability-api-1847-switched-off-lorebook-folders"></a>` in `development/optional-agent-packages.md`.

These are translation choices, not a new native-reader review.

## Capability API 1.848–1.851 (2026-12-06, #10311)

- `development/optional-agent-packages.md` gains four Capability API headings, each preceded by its English anchor: `<a id="capability-api-1851-help-icon"></a>`, `<a id="capability-api-1850-runtime-lorebook-placement-and-grouping"></a>`, `<a id="capability-api-1849-lorebook-management-for-packages"></a>`, and `<a id="capability-api-1848-host-pickers-floating-window-and-editor-deep-links"></a>`.
- *Lorebook claim* is coined as **점유** (`점유하다`, `점유된 로어북`, `점유 목록`). *Picker* keeps **선택기**, *floating window* keeps **떠 있는 창**, *lorebook provider* uses **로어북 제공자** (never 프로바이더), *dry run* keeps **드라이런**, and *breadcrumb* keeps **브레드크럼**. Quoted UI text `"Handled by <package name>"` stays byte-exact in straight ASCII quotes.

These are translation choices, not a new native-reader review.

## Nested folders (2026-12-07, #10403, #10404)

Precedents from the #10404 sync of `characters/library-organization.md` and the seven guides that link its new section, against Engine `3ed8ddba25` (manifest source commit stays `beee9caf28`):

- `ui/ko.json` has no `ui.folders.*` value yet, so these glosses are coined after shipped strings for the same words (recheck when the UI pack ships those keys): **New subfolder**(새 하위 폴더), after **New Folder**(새 폴더) and **Create subfolder**(하위 폴더 만들기) in `game/game-assets.md`; **Move folder**(폴더 이동), after `ui.panels.backgroundpicker.moveToFolder` (폴더로 이동); **Top level**(최상위), after **No folder (top level)**(폴더 없음, 최상위). **Delete folder**(폴더 삭제) is the shipped `connections.folders.delete` string, the gloss `lorebooks/entries.md` uses and the one `chats/managing-chats.md` already had for **Delete Folder**.
- Heading `### 폴더 안의 폴더`, a noun phrase like the English, under `<a id="folders-inside-folders"></a>`. The linking guides reuse it as link text: `[폴더 안의 폴더](…)를 참고하세요`.
- *subfolder* is 하위 폴더, *nest* 중첩되다, *level* 단계 (6단계까지, as 계층 20단계 in `agents/hierarchical-maps.md`), *the folder above it* 바로 위 폴더. *Picker* is 선택기 (2026-11-01). The drop position *above or below a folder* is 폴더의 위쪽이나 아래쪽, kept apart from 이름 위로 끌어다 놓다 (onto it).

§A-2 applies to the new labels: **New subfolder**(새 하위 폴더)를 / 와 (서브폴더), **Move folder**(폴더 이동)가 / 를 (폴더), **Top level**(최상위)을 (레벨). These are translation choices, not a new native-reader review.

## Panels, wardrobe, shared cards and device-local avatars (2026-12-09, #10070, #10079, #10086, #10191, #10284, #10410)

- **Shipped wardrobe glosses:** **Wardrobe**(옷장), **Outfit**(의상), **Transformation**(변신), **Form**(모습), **Only the outfit**(의상만), **Wardrobe instruction**(옷장 지시사항), and **Change outfits and forms from the story**(이야기에 따라 의상과 모습 변경). See `characters/creating-and-editing-characters.md`, `chats/chat-settings.md` and `agents/built-in-agents.md`; these match the corresponding `ui.cards.wardrobe.*`, `ui.chatSettings.wardrobe.*` and `ui.agents.agenteditor.*` values in `ui/ko.json`. The tracker field **Outfit** still uses its separate 복장 string.
- **Other shipped glosses:** **Reference pictures per image**(이미지당 참조 이미지 수), **Character references without their art style**(그림체를 제외한 캐릭터 참조), **Edit in card**(카드에서 편집), **Move to Characters**(캐릭터로 이동), **Move to Personas**(페르소나로 이동), and **Undo**(되돌리기). Evidence: `media/image-providers.md`, `chats/chat-settings.md` and `characters/personas.md`, matching the NovelAI, wardrobe and card-move keys in `ui/ko.json`.
- **Browse agents** keeps (에이전트 둘러보기), matching `home/welcome.md` and `home.discovery.browse`. **Expression Avatars** keeps (감정 아바타), as in `characters/sprites.md`; **Use expression sprites for tracker portraits** uses the shipped (트래커 초상화에 얼굴 표정 스프라이트 사용). Connection-dialog labels in `connections/organizing-connections.md` use **Keep editing**(계속 편집), **Discard**(변경 취소), **Save & close**(저장 & 닫기). Earlier glossary notes about absent UI keys are historical; the labels listed here have shipped Korean values in this cycle.
- **Current Wardrobe**(현재 옷장) is a documentation marker gloss in `prompts/presets.md` and `characters/creating-and-editing-characters.md`, coined after **Current Scene Summary**(현재 장면 요약) and **Wardrobe**(옷장). `ui.presets.sectionstab.currentWardrobe` has no Korean value yet; recheck when it ships. **Keyword tags**(키워드 태그) is a section-reference gloss, not a claimed shipped control label; the UI's keyword hints use 키워드. Gloss each once per file, then use bare English.
- **Default (name)**(기본값, name) expands shipped `ui.chatSettings.wardrobe.defaultOutfit` (`기본값({{name}})`) using §5 rule 8's comma form, like **Built-in model (TTS)**. **Outfit 1**(의상 1), **Outfit · White Raven**(의상 · White Raven), and **Show White Raven in Sprites**(스프라이트에서 White Raven 표시) expand `defaultOutfitName`, `sprites.library.wardrobeBadge` and `spritesShowFolder`, preserving the example name. Evidence: `characters/creating-and-editing-characters.md` and `chats/chat-settings.md`.
- **Avatar while worn**, **Reference for image generation** and **Prefer same outfit** remain bare. The wardrobe `imageAsAvatar` and `imageAsReference` keys have no Korean values yet; the NovelAI option has no shipped Korean label. **Float Chats**(Chats를 떠 있는 창으로 열기) and **Drag and drop it**(끌어다 놓으세요) retain the earlier coined precedents in `home/tutorial.md` and `settings/settings-overview.md`.
- Prose terms: timing 타이밍, regeneration 재생성, swipe 스와이프, outfit 의상, transformation 변신 or 모습 by context, keyword tag 키워드 태그, reminder 상기 문구, card library 카드 라이브러리, queue 대기열. A Promise that resolves stored tags is described as `저장된 태그를 반환합니다`, not `태그로 이행됩니다` (`development/optional-agent-packages.md`). Negative wardrobe tags join the card's 네거티브 태그, not its general tags. Keyword caps are 턴당, not 답변당.
- §A-2 continues to follow the English label's reading: **Character references without their art style**(그림체를 제외한 캐릭터 참조)은 (스타일, ㄹ), and **Message avatar scale**은 (스케일, ㄹ). **Roleplay Avatars**(롤플레이 아바타) and **Message avatar scale**(메시지 아바타 크기) reuse shipped field glosses in `appearance/appearance-settings.md` and `settings/settings-overview.md`; this device-local update introduces no replacement terminology.
- New linked sections keep `dress-a-character-with-the-wardrobe` and `move-a-card-between-characters-and-personas` as English anchors. A new earlier occurrence of Chat Settings, Original or Delete takes the file's existing gloss, and later occurrences remain bare, following the 2026-10-31 placement rule.

These are translation choices checked by an independent AI-assisted reviewer, not a native-human review.

## End Scene window, Content Security Policy and cleanSpeechText (2026-12-15, #10837, #10859, #10860, #10839)

- `roleplay/scenes.md` (#10859): the **End Scene** window reads new `chat.sceneSummary.*` keys that have no `ui/ko.json` value, so a Korean UI shows them in English and they run bare (§5 rule 6): **Scene Summary Prompt**, **Save as template**, **Maximum words**, **Delete template**, **Restore defaults**. The last two stay bare although other controls ship 템플릿 삭제 and 기본값 복원 (`chats/guided-and-impersonate.md`, `prompts/presets.md`): unlike the 2026-11-01 sibling-key glosses, the gloss follows the control's own key. **Built-in default** takes (내장된 기본값 사용), the `ui.chat.summarypopover.builtInDefault` string the window reuses, not the impersonate (내장된 기본값). Recheck when the keys ship.
- `development/optional-agent-packages.md` (#10860): Content Security Policy(콘텐츠 보안 정책), unbolded like `Text to Speech(음성 합성)` in prose, then 이 정책; WebAssembly stays Latin, as in `TROUBLESHOOTING.md`. "older Engines refuse it" is read as refusing WebAssembly: 이전 엔진은 WebAssembly를 거부하기 때문입니다.
- Capability API 1.858 (#10839): *clean* (speech text) is 정리하다, Speak's *cleanup* 정리 과정 and a package's own 자체 정리 방식; the heading's *speech text* is 음성 텍스트. Speak stays unbolded and unglossed, as in the English.

§A-2 applies to the new labels: **Scene Summary Prompt**를 (프롬프트), **Save as template**을 and **Delete template**은 (템플릿), **Restore defaults**는 (디폴츠), **Built-in default**(내장된 기본값 사용)를 (디폴트). These are translation choices, not a new native-reader review.

## Game Mode NPC looks, voices and card sprites (2026-12-16, #10911, #10914, #10918)

- `ui/ko.json` has no `ui.game.npcsview.*` image-appearance or `ui.game.npcvoicepicker.*` value yet, so under §5 rule 6 (as the 2026-12-15 **End Scene** labels) **Edit image appearance**, **Image appearance**, **Voice:**, **Automatic**, **Use automatic voice** and the status line run bare; recheck them when the UI pack ships those keys. **Preview**(미리 듣기) is the shipped `settings.notifications.customSound.actions.preview` string the voice picker reuses, and **Random NPC voices**(랜덤 NPC 음성) the shipped `ui.panels.ttsconfigcard.randomNpcVoices`. **Save** runs bare after the file's earlier gloss.
- The portrait stays 초상화; *scene illustrations* are 장면 그림 (`game/getting-started.md`), an NPC's *look* 외모, *voice* 목소리 in prose, a *voice model* 음성 모델, *narration* 서술, *lines* 대사.
- §A-2 applies to the new labels: **Voice:**와 / 를 (보이스), **Automatic**은 (매틱, ㄱ), **Use automatic voice**를 (보이스), **Preview**(미리 듣기)를 (프리뷰), and the status line takes 라는 (플레이즈).
- New anchors, because the new links point at translated headings: `<a id="npc-voices"></a>` and `<a id="recruit-and-remove-party-members"></a>` in `game/party-and-npcs.md`, `<a id="random-npc-voices-game-mode-only"></a>` in `media/tts-setup.md`. The new image-appearance heading takes none; nothing links it.

These are translation choices, not a new native-reader review.

## Texts that join the story (#11157)

Terms in `chats/connected-chats.md`:

- A *round* of texts (your message and the replies to it) is **라운드**.
- Two chats *tied together* for a while are **하나로 묶여 있는**, never the word for *linked*: the link stays, the tie ends after at most 8 rounds.
- Card titles (**Texts with Raven**, **Private texts with Raven**, **Texts in**, **Private text from Raven**) stay unglossed, like **Text from Raven**.

These are translation choices, not a new native-reader review.

## Styling menus and the renamed switches (#11166)

Terms in `appearance/custom-css-themes.md` and `appearance/appearance-settings.md`:

- **Pulse accent colors**(강조 효과) keeps the shipped gloss (`settings.controls.accentPulse.label`, §5 rule 1). The **Use widget font / shape / colors in chat** glosses (채팅에서 위젯 폰트 / 모양 / 색상 사용) are coined, because `ui/ko.json` still translates the old names (프리셋 … 적용); **Tint menus with the accent color**(강조 색상으로 메뉴 색 입히기) has no value there yet. Recheck them when the UI pack is updated.
- A *wash* of color is **얇고 반투명한 막**; a phone *sheet* is **화면 아래에서 올라오는 시트**, as in `chats/sending-and-streaming.md`. The *answer buttons* of an incoming call are both buttons: **받기 버튼과 거절 버튼**.

## Claude Code download (#11285)

Terms in `connections/subscription-clis.md` and `CONFIGURATION.md`:

- The *desktop app* (Marinara's packaged app) is **데스크톱 앱**; the *npm registry* is **npm 레지스트리**.
- Glosses: **Provider tests** (연결 테스트), which follows the shipped UI pack string, and **Try again** (다시 시도).
- `CONFIGURATION.md` has `<a id="integrations-and-extras"></a>` above the translated heading, so the guide's link to `#integrations-and-extras` lands there.

These are translation choices, not a new native-reader review.

## Narrated battle system (2026-12-25, #11591)

- The battle system name **Narrated** stays English beside **Turn-Based** and **Tactical**, glossed (서술) at first use. The section in `game/combat.md` is **Narrated 전투**, under `<a id="narrated-battles"></a>`.
- Gloss for the setting **Battle narration**: (전투 서술).

These are translation choices, not a new native-reader review.

## Desktop app and Android app guides (2026-12-25, #11588)

Precedents from the two new guides (`installation/desktop-app.md`, `installation/android-app.md`) and the nine guides changed with them. The manifest source commit stays as it was.

- **The desktop app's own text is translated.** `ui/ko.json` ships the `desktop.*` keys, so the tray menu, the dialogs and the messages can show in Korean. These labels, dialog questions and message titles therefore take the shipped string as their gloss, also in `TROUBLESHOOTING.md`, as an exception to §5 rule 7. The connect screen of the Android app is English only: its buttons are glossed, its error messages stay bare and the fix column explains them.
- Shipped glosses, byte-exact: **Start fresh**(새로 시작), **Bring my data**(내 데이터 가져오기), **Your data is in the app**(데이터를 앱으로 가져왔습니다), **Install and restart**(설치하고 재시작), **Later**(나중에), **Open the download page**(다운로드 페이지 열기), **Check for updates now**(지금 업데이트 확인), **Check for updates automatically**(업데이트 자동 확인), **Keep running when the window is closed**(창을 닫아도 계속 실행), **Hardware acceleration**(하드웨어 가속), **Move data folder…**(데이터 폴더 이동…, with the label's U+2026), **Make the folder**(폴더 만들기), **Choose where it is now**(지금 위치 선택), **Use the default folder**(기본 폴더 사용), **Open Marinara Engine**(Marinara Engine 열기), **Quit Marinara Engine**(Marinara Engine 종료), **Restart Server**(서버 재시작). **Update to Marinara Engine**(Marinara Engine 업데이트) shortens the shipped string, which holds the version number.
- **Speech-to-text** keeps the pack's gloss (음성-텍스트 변환), as in `settings/settings-overview.md`; the shipped key adds 마이크. In prose, dictating is 음성으로 입력하다, the local model's *speech to text* 음성 인식, *voices* 음성 합성, and the *mood reader* 감정 판독기, as in `agents/avatars.md`.

| English | Translation |
| --- | --- |
| desktop app / Android app | 데스크톱 앱 / Android 앱. The H1s are 데스크톱 앱 설치 가이드 and Android 앱 설치 가이드 |
| Termux APK | Termux APK, Latin, particles 는/를 (에이피케이). Since #11588 "the Android app" is `marinara-engine-android-app.apk`; the Termux shell is never called Android 앱 in new text |
| tray icon / notification area / menu bar / system tray | 트레이 아이콘 / 알림 영역 / 메뉴 막대 / 시스템 트레이 |
| earlier install / existing install | 이전 설치 (the shipped word for *old install*) / 기존 설치 |
| earlier ways to install / other installs | 이전 설치 방법 / 다른 방식으로 설치했다면 |
| a later release removes it | 이후 릴리스에서 제거됩니다 |
| to bring data / to move data into an app | 데이터 가져오기 / 앱으로 옮기기, 옮겨 오기 |
| let other devices connect (heading) | 다른 기기의 접속 허용하기 |
| Applications folder (macOS) | 응용 프로그램 폴더 |
| separate windows | 별도 창 |
| comes over switched off | 꺼진 상태로 옮겨지다 |
| **Server & Updates** | (서버 및 업데이트), as in `settings/settings-overview.md`. `settings.sections.updates.title` still ships 업데이트 for the older label; recheck |
| **Settings → Data → Backup & Restore** | (설정 → 데이터 → 백업 및 복원), as in `settings/settings-overview.md`. `ui/ko.json` still ships the older 가져오기 and 백업 및 내보내기 for these keys |

Coined, because `ui/ko.json` has no value or the text is not in a catalog (recheck when it ships): **Start Marinara Engine**(Marinara Engine 시작), **Click here to connect to it**(여기를 눌러 연결), **Connect to your Engine**(내 Engine에 연결), **Scan**(스캔), **Change server**(서버 변경), **Open the app's settings**(앱 설정 열기), **Engine in This App**(이 앱의 Engine), **Connect to another device**(다른 기기에 연결), **Switch Engine**(Engine 전환), **App Version**(앱 버전), **Finishing your reply**(답변을 마무리하는 중). **No phone version yet** is a status and stays bare. System labels are glossed with the words of the Korean system: **Nearby devices**(근처 기기), **Restricted**(제한됨), **Clear storage**(저장 공간 비우기), **Stop**(중지), **Installed apps**(설치된 앱).

- §A-2 applies to the new labels: **Bring my data**를 (데이터), **Start fresh**를 (프레시), **Install and restart**를 (리스타트), **Move**(이동)를 (무브), **Scan**(스캔)을 (스캔), **Click here to connect to it**을 (잇), **Engine in This App**으로 (앱), **App Version**을 (버전), **Restricted**로 (리스트릭티드), **No phone version yet**이 (옛). A label that ends in a mark takes a carrier noun, so that the bold also renders on GitHub: **Move data folder…** 항목을, **Claude (Subscription)** 계정에는.
- `TROUBLESHOOTING.md` glosses **Open in browser** twice: in the new desktop table and in the older Termux paragraph, which the English change does not touch.
- New anchors, because the new links point at translated headings: `find-the-data-folder` and `copy-your-data-from-android` in `data/where-data-is-stored.md`, `manual-setup-without-the-launcher` in `installation/windows.md` and `installation/macos-linux.md`, `when-marinara-downloads-claude-code` in `connections/subscription-clis.md`, `android-problems` in `TROUBLESHOOTING.md`, and one on each new heading that a link targets.
- *Spell-check* (`installation/desktop-app.md`, #11624) is **맞춤법 검사**, always spaced that way.
- The right-click menu (`installation/desktop-app.md`, #11633, #11636): *Right-click* is **마우스 오른쪽 버튼으로 클릭**, and an *underlined word* is **밑줄이 그어진 단어**. Glosses: **Add to dictionary**(사전에 추가), **Cut**(잘라내기), **Paste**(붙여넣기). **Copy** stays bare there, because the guide glosses it earlier.

These are translation choices, not a new native-reader review.

## Termux APK wording and missing anchors (2026-12-25, #11610, #11611)

- Two headings now name the Termux APK: "Termux APK로 설치하기" (`installation/android-termux.md`) and "Termux APK가 Connecting이나 Waiting for Server에서 멈출 때" (`TROUBLESHOOTING.md`). Each keeps its old English slug and its old translated slug as `<a id>` anchors on one line above it, so links to either still land there. Do the same when an English heading is renamed.
- The old **Settings → Advanced → Backup & Export** and **Settings → Imports** are gone from the guides. Glosses: **Data**(데이터), **Backup & Restore**(백업 및 복원).
- "There is no replacement" was already "대신할 방법이 없습니다." (`installation/android-app.md`, Professor Mari's work on program files).
- 21 English anchors were added above translated headings that English links by fragment, plus `<a id="timeouts"></a>` in `CONFIGURATION.md`. `validate-pack.mjs` now fails on a link whose `#fragment` has no heading or anchor in the pack.

These are translation choices, not a new native-reader review.

## The phone apps' two switches (2026-12-25, #11607, #11620)

- `CONFIGURATION.md` names a new section, **Settings → Advanced → Background Requests**(백그라운드 요청), with the switches **Marinara notices**(Marinara 공지) and **Background model list refresh**(백그라운드 모델 목록 새로고침). The glosses follow the pack's headings for the same two features.
- "The phone app" is "휴대폰 앱" in both sentences.

These are translation choices, not a new native-reader review.

## Source mode of the desktop app (2026-12-26, #11632)

- *Source mode* is **소스 모드** in prose, and the bold **Source mode** takes the gloss (소스 모드). *The source* is **소스 코드**, *the built-in version* is **내장 버전**, *to build* and *a build* are **빌드하다, 빌드**, and *the npm registry* is **npm 레지스트리**.
- **Build again** is glossed (다시 빌드).
- `installation/desktop-app.md` has `<a id="let-professor-mari-change-marinaras-own-code"></a>` above the new section, because its own list and `home/professor-mari.md` link there.

These are translation choices, not a new native-reader review.

## Source mode after an update of the app (2026-12-26, #11632)

- *The changes come along* is **새 버전으로 옮겨지다**, *a change fits* is **새 버전에 맞다**, and *the old copy* is **이전 사본**.
- `installation/desktop-app.md` has `<a id="if-a-build-fails"></a>` above "빌드가 실패할 때", because the new section "If a change does not fit the new version" links there.

These are translation choices, not a new native-reader review.

## What a tracker agent may return (2026-12-26, #11694)

- `agents/custom-agents.md`: a *tracker agent* is **트래커 에이전트**, *the short form* of a reply is **짧은 형식**, *a whole list* is **목록 전체**, and a JSON *key* is **키**.
- **Tracker data**(트래커 데이터), **All**(전체) and **Custom fields**(사용자 정의 필드) under **Context Sources** take their glosses from the UI pack.
- `agents/custom-agents.md` has `<a id="what-a-tracker-agent-may-return"></a>` above the new section, because its own list and `roleplay/hud-and-trackers.md` link there.

These are translation choices, not a new native-reader review.

## Read what an agent thought (2026-12-26, #11685)

- `agents/agents-overview.md`: **Agent thoughts**(에이전트의 생각) is the heading in the app's **Injections** tab. The UI pack has no value for it yet. An agent's *thoughts* are **생각**, and one *call* of an agent to its model is **호출**.
- `UPGRADING.md`, `INSTALLATION.md` and the Windows and macOS / Linux guides: *running Marinara headless* is **창 없이(헤드리스)**. A *headless server* in `REMOTE_ACCESS.md` stays **헤드리스 서버**.

These are translation choices, not a new native-reader review.

## Changing a speaker, whispers read aloud and long tracker texts (2026-12-28)

- `chats/messages.md` and `chats/group-chats.md`: **Change speaker**(발언자 변경) has no value in the UI pack yet. A *speaker* in a group chat is **발언자**.
- `media/tts-setup.md`: **Voice script & takes**(음성 대본 및 테이크) takes its gloss from the UI pack. A *whisper* that is read aloud is **귓속말**, as in `roleplay/commands.md`.
- `roleplay/hud-and-trackers.md`: **Expand editor**(편집기 펼치기), as in `prompts/macros.md`.
- `chats/sending-and-streaming.md`: **Rate limited. Retrying in 12s (3/6)…** and **Pacing requests. Continuing in 4s…** are status strings and take no gloss.
- `<a id="change-who-said-a-message"></a>` and `<a id="whispers-to-your-persona"></a>` stand above the new sections, because other guides link there.

These are translation choices, not a new native-reader review.

## Options and ranges of a persona's status bars (2026-12-28, #11937)

- `characters/colors-and-stats.md`: a *range* of a status bar is **구간**, its *effect* **영향** and its *label* **라벨**. **More options** (추가 옵션), **Bad end** (나쁜 쪽) and **Tracking note** (추적 메모) have no value in the UI pack yet.
- `<a id="say-what-a-status-bar-means"></a>` stands above the new section, because its own guide, `roleplay/hud-and-trackers.md` and the JSON section link there.

These are translation choices, not a new native-reader review.

## The mask command (2026-12-28, #11981)

- `roleplay/commands.md`: a *mask* is **가면**, the *phrase* it shows is **문구**, and the *truth* behind it is **진실**. **Masks**, **Masked phrases**, **Hidden**, **Spoiler**, **Truth** and **Who else knows the truth** have no value in the UI pack yet.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0 (2026-12-29)

Terms chosen for the interface texts that had no translation yet:

- Server & Updates = 서버 및 업데이트
- Data = 데이터
- Backup & Restore = 백업 및 복원
- Debug & Support = 디버그 및 지원
- Image/Video prompt templates = 이미지/동영상 프롬프트 템플릿
- Reduce motion and effects = 동작 및 효과 줄이기
- Marinara's host device = Marinara를 실행하는 기기
- Professor Mari presets = Mari 교수님 프리셋
- Classic / Golden Chad / After-Party / Party / Feral Raccoon / Safari / Office Mari = 클래식 / 골든 채드 / 파티 다음 날 / 파티 / 야생 너구리 / 사파리 / 오피스 Mari
- Backfill = 백필
- Scene Summary = 장면 요약
- Masks = 가면
- masked phrase = 가려진 문구
- truth (behind a mask) = 진실
- Change speaker = 발언자 변경
- Agent thoughts = 에이전트의 생각
- reasoning = 추론
- Reply Checkup = 응답 점검
- Impersonate = 유저 사칭
- Text (to a character) = 문자
- private chat / private text = 개인 채팅 / 개인 문자
- Private notes = 비공개 메모
- Guide reply = 방향 지시
- Reminder = 미리 알림
- critical success / critical failure = 대성공 / 대실패
- recovery check = 회복 판정
- Influence = 영향
- Story phone = 이야기 속 휴대폰
- Shared time = 함께하는 시간
- Follows / Leads / Together = 맞추기 / 이끌기 / 함께
- Out of date = 오래된 상태
- Redraft = 다시 짜기
- Icon pack = 아이콘 팩
- Party minigames = 파티 미니게임
- Shared scene = 공유 장면
- Offer (gear) = 건네기
- Bind / Unbind = 귀속 / 귀속 해제
- Equip / Unequip = 장착 / 장착 해제
- Terms of use = 이용 약관
- Report a problem = 문제 신고
- Background Requests = 백그라운드 요청
- Marinara notices = Marinara 공지
- Custom Script Tools = 사용자 지정 스크립트 도구
- Engine in This App = 이 앱의 엔진
- Switch Engine = 엔진 전환
- Source mode = 소스 모드
- Beetroot / Carbonara / Midnight / Pesto / Squid Ink = 비트 / 카르보나라 / 미드나이트 / 페스토 / 오징어 먹물
- Re-summarize = 다시 요약
- Messages changed = 메시지 변경됨
- Keep as is = 그대로 두기
- Summary headers & present range = 요약 머리글 및 현재 범위
- Timeframe = 시간대
- New take = 새 테이크
- Image appearance (NPC) = 이미지용 외모
- Tracking note = 추적 메모
- Ranges = 구간
- Bad end = 나쁜 쪽
- Older Summaries = 이전 요약
- Get reply now = 지금 답장 받기
- automatic reply = 자동 답장
- right-click context menus = 오른쪽 클릭 메뉴
- Float X = X 떠 있는 창으로 열기
- Narrated (combat) = 서술
- GM voice = GM 음성

Places that a native reader should look at first:

- ruleset: 룰셋 in some areas and 규칙 집합 in others of the existing interface (the glossary says 규칙 집합); new texts follow their neighbours.
- Mari 교수님 / 롤플레이 / 대화 / 게임 모드: the interface uses these, the docs glossary keeps the Latin names. I followed the interface.
- editor.tabs.appearance: the existing tab says 모양 (look of a thing); for a character it should be 외모. Not in the changed list, so texts follow it.
- editor.tabs.conversation: the existing tab is still the English word Conversation.
- ui.panels.trackerpanelappearancedrawer.thoughtDisplayMode: existing 추론 표시 모드 means model reasoning, but the setting is about characters' thoughts (생각).
- Agent Organizer: two existing places still call it 에이전트 다운로드 (old name); new texts follow the button.
- settings.controls.accentPulse.label: left as 강조 효과, a loose name for 'Pulse accent colors'.
- game.combat.ruleset.screen.stepHint: existing text spells the keys 엔터/이스케이프 while other texts say Enter/Esc.
- Impersonate = 유저 사칭: existing term, sounds negative (like fraud) in Korean.
- mari.appearancePacks.*: 골든 채드 Mari and the seasonal lines (raccoon, hungover) need a native ear.
- 자동 답장 (automatic reply) and 자율 메시지 (autonomous messages): two names for closely related things, as in English.
- Narration: 나레이션 in the Game and voice areas, 내레이션 in Settings, and narrator is 나레이터/내레이터/서술자 in the existing interface. I kept each area's spelling; 내레이션 is the standard one.
- Schedule: 일정 in the schedule manager window, 스케줄 elsewhere (both existing).
- multiplayer.guest.fight* short labels (먼 쪽 / 가까운 쪽 / 고리 모양 / 제외 / 효과를 강화할 대상 / {{name}} 불러오기 for Channel / {{name}} 끊기 for Cut): written from very short English, should be seen on the combat screen.
- schedule.links.kind.*: 맞추기 / 이끌기 / 함께, check that the three read well side by side.
- multiplayer.persona.disclosureGame: 'Classic choices' was guessed as 클래식 선택 사항.
- Pass: 패스 for multiplayer rounds, 넘기기 in combat.
- desktop.channel.*: existing texts say 복사본 and 업데이트 where new texts use 사본 and 서버 및 업데이트.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, second round (2026-12-29)

Buttons, messages and option names that were written in the code until now, and older translations that still used an English or a former name for them. Where this list differs from an earlier section, this list counts.

Chosen terms:

- Trigger Cadence = 트리거 빈도
- Retry Failed Agents = 실패한 에이전트 재시도
- backfill batch = 배치
- encounter = 인카운터
- Keep scene / Discard scene = 장면 유지 / 장면 삭제
- session conclusion = 결론
- plot arc = 플롯 아크
- segment = 구간
- Skill Check = 스킬 판정
- Game badges Direction / State / Status / Element / modifier = 연출 / 상황 / 상태 변화 / 속성 / 수정치
- concurrency limit = 동시 요청 한도
- rate limit = 요청 한도
- advanced parameters = 고급 매개변수
- Pre-Generation / Parallel / Post-Processing = 생성 전 / 병렬 / 후처리
- writer agents = 작가 에이전트
- Talkativeness Rare / Quiet / Balanced / Social / Very frequent = 드묾 / 조용함 / 균형 / 사교적 / 매우 잦음
- Cross-Post = 크로스포스트
- Chess / Poker / 8-Ball Pool / Tic-Tac-Toe / Rock-Paper-Scissors = 체스 / 포커 / 에이트볼 / 틱택토 / 가위바위보 (Last Card stays)
- Image Appearance Override = 이미지용 외모 재정의
- Latest Stable = 최신 안정 버전
- Glued Side Panel = 고정형 사이드 패널
- History Above Dialogue Box = 대화 상자 위에 기록
- Classic Dialogue Box = 클래식 대화 상자
- Active & Hovered = 활성 및 가리킨 채팅
- Docked / Floating = 고정 / 플로팅
- Compact / Standard / Expanded = 컴팩트 / 표준 / 확장
- Bubbles / Linear = 말풍선 / 직선형
- Straight / Typographic (quotes) = 직선형 / 둥근형
- AND All / AND Any / NOT All / NOT Any = AND 모두 / AND 하나라도 / NOT 모두 / NOT 하나라도
- Chat Summary / Recent History / Memory Recall (markers) = 채팅 요약 / 최근 기록 / 기억 회상
- Popular NSFW = 인기 NSFW
- Lore + AI / Strict lore = 로어 + AI / 로어에 충실
- Casual / Normal / Hard / Brutal = 캐주얼 / 일반 / 어려움 / 가혹함
- Surface / Material / Glow / Contrast / Accent / Display = 표면 / 재질 / 광채 / 대비 / 강조 / 표시
- Finish = 마감
- Ambient / Haze / Plain / Spotlight = 앰비언트 / 안개 / 단순 / 스포트라이트
- Wand / Erase / Clean / Blur = 마술봉 / 지우기 / 정리 / 흐림
- Allied / Devoted / Enemy / Friendly / Hostile / Neutral / Unfriendly = 동맹 / 헌신적 / 적 / 우호적 / 적대적 / 중립 / 비우호적
- Archer / Fighter / Healer / Knight / Mage / Rogue = 궁수 / 전사 / 치유사 / 기사 / 마법사 / 도적
- Agent Organizer = Agent Organizer (stays English, as the window title does)
- Built-in model = 내장 모델
- Decision model (built-in) = 내장 결정 모델
- card Appearance = 외모 (Settings > Appearance stays 모양)
- Thought display mode = 생각 표시 모드
- chat branch = 분기

Places that a native reader should look at first:

- Agent names are mixed in the older texts (일러스트레이터, 음악 DJ, 로어북 키퍼, 에코 챔버 beside Illustrator, Music DJ and so on); the new texts use the English names
- Result-type labels (캐릭터 트래커, 페르소나 스탯) stand beside English agent names
- Catalog headings say 추적 에이전트 / 작성 에이전트, while other texts say 트래커 / 작가 에이전트
- Decision model: 결정 모델 and 판단 모델 (17 older uses) both occur
- Lorebook drawer labels say 주요 키워드 / 보조 키워드, other places 기본 키 / 보조 키
- World: 월드 and 세계 are mixed in the older texts
- ui.chat.compactmarimessage.you, ui.game.gameinventory.you, ui.chat.partycard.you, ui.chat.conversationquicksetup.yourPersona: still use 당신, the new texts use 나 / 내
- ui.game.gamesurfacecomponent.interruptChoices: quotes the present buttons 강제 개입 and 중단 시도, which use two different words for interrupt; a native speaker may want one word for both buttons
- ui.ui.trackercardcolorcontrols.*: 표면 / 재질 / 광채 / 안개 and Finish 마감 need to be seen on the screen
- Genre tones: Campy = 과장된 유머 and Gritty = 거칠고 현실적 are descriptions
- Constant = 항상 포함 in the conversation profile, 상시 in lorebooks
- Cross-Post = 크로스포스트 and its description (함께 있는 다른 채팅으로 돌려 보낼 수 있게): check that this is what the command does
- ui.game.gamesurfacecomponent.openLocalAiModel: names the window by its new title 내장 모델, although the English still says Local AI Model
- ui.chat.homefaq.*: one older text still says 로컬 사이드카, left as it is
- ui.presets.overviewtab.controlsHowPromptSectionsAreFormattedWhenSentTo: keeps None in English, because the button shows raw NONE
- Experiences: 경험 and 익스피리언스 both occur in the older texts

These are translation choices, not a native-reader review.

## ElevenLabs voice IDs (2026-12-29, #12042)

- `media/tts-setup.md`: a *voice ID* is **음성 ID** and ElevenLabs' *Default voices* are **기본 목소리**, with the English name once in brackets. **Add voice ID**(음성 ID 추가) follows the app's own label.
- **My Voices**(내 음성) and **Copy voice ID**(음성 ID 복사) are labels on the ElevenLabs website. The link text **What are Default voices?** is the title of an English page and stays English.
- `<a id="one-voice-for-all"></a>` stands above its section, because the troubleshooting list links there.

These are translation choices, not a new native-reader review.

## Interface texts for 3.0.0, third round (2026-12-29)

The FAQ on Home, renamed buttons and the ElevenLabs voice IDs. Chosen terms:

- Model override = 모델 재정의 (both labels still said 연결 재정의)
- Image model override = 이미지 모델 재정의
- Game Master model = 게임 마스터 모델
- Hidden from AI (mark on a message) = AI에게서 숨김 (was the same as the button AI에게서 숨기기)
- Embedding model = 임베딩 모델
- ElevenLabs voice ID = ElevenLabs 음성 ID
- Voice settings (Jobs tab) = 음성(음성 합성) 설정 (built from the job's label on screen)
- Decision settings (Jobs tab) = 판단 설정 (same reason)
- Top issue (FAQ category) = 흔한 문제
- Setup (FAQ category) = 설치 (its entries are about installing and updating)
- Game Mode (FAQ category and mentions) = 게임 모드
- World map source = 세계 지도 생성 기준 (keeps the older wording)
- fire / ice / lightning / poison / holy / shadow = 화염 / 냉기 / 번개 / 독 / 신성 / 암흑
- Markdown / None (wrap format) = 마크다운 / 없음
- antivirus = 백신
- false positive = 오탐지
- private window = 시크릿 창
- instruct and context templates = 인스트럭트 및 컨텍스트 템플릿
- message box = 메시지 입력란
- art style = 그림체
- attribution of a message = 발언자
- fast mode = 빠른 모드

Places that a native reader should look at first:

- connections.star.stays: the old sentence joined a full sentence with '때문에', which is not grammatical. I rewrote it so that the four reasons fit; check it with each reason.
- Decision: the job row says 판단 and the setting 턴당 판단문 수, while the model is called 결정 모델 and the statements 결정문. The texts quote each label as shown, so both words meet in one sentence (ui.chat.peekpromptmodal.decisions*, ui.lib.decisionimportnotice.*, ui.lorebooks.expandeddrawer.decisionModelMissing).
- 'counted as no': 아니오 and 아니요 are both in the older interface. I kept the spelling of the neighbouring texts, so both remain.
- reply: 답변 in the new texts, 응답 in ui.agents.contextinjectionpanel.injectionsHelp and in the presets help, as in the older texts there.
- ui.lorebooks.expandeddrawer.secondaryKeysHelp: says 주요 키워드 / 보조 키워드 like the labels in that drawer; other places say 기본 키 / 보조 키.
- ui.agents.agenteditor.holdMessageUntilRewrite and ui.chat.agentaddsetupfields.holdMessageUntilRewrite have two Korean names (재작성 완료까지 / 리라이트까지 메시지 보류). The FAQ quotes the one in the agent editor.
- ui.panels.functionssection.functions: the English tab is now 'Tools', the Korean tab says 기능. The texts quote 기능 and call the content 도구.
- ui.panels.agentspanel.rulesetMixedSkipped_*: 규칙 집합 as in the older text there; 룰셋 is used in other areas and in ui.faq.attributes.game.
- connections.defaults.role.voice: 음성(음성 합성) repeats the word 음성, and the FAQ has to repeat it too.
- ui.game.gamesurfacecomponent.elements.*: game words (암흑, 냉기) instead of the literal 그림자 and 얼음; see them in '{{element}} 타격'.
- ui.faq.gameSetup.repair, ui.faq.audioCalls.turnOn, ui.faq.audioCalls.input, ui.faq.pictureModes.default: names stay in English because the app shows them in English.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, older texts read again and number forms (2026-12-29)

About 1,450 older translations were compared with the present English, and about 80 messages with a number became whole sentences with real number forms. Where an older section names something differently, this one counts.

One name per thing:

- Tools (Presets tab) = 도구 (was 함수, 기능)
- provider = 제공자 (was 연결, also 프로바이더, 공급자, 제공업체); account = 계정 (was 연결)
- Decision model = 결정 모델 (was also 판단 모델, Decision 모델); built-in decision model = 내장 결정 모델
- Decision (job) = 판단, Decision settings = 판단 설정, Decision provider / source = 판단 제공자 / 판단 소스 (was also 결정 제공자 / 결정 소스)
- Built-in model = 내장 모델 (was also 내장 로컬 모델)
- Voice (job) = 음성 (was 음성(음성 합성)); Voice settings = 음성 설정
- Dictation = 받아쓰기 (was 받아쓰기(음성을 텍스트로))
- Image reading = 이미지 읽기 (was also 이미지 판독)
- Provider tests = 제공자 테스트 (was 연결 테스트)
- Image / Video / Selfie / Captioning / Generation / Audio / Scene effects model = 이미지 / 동영상 / 셀카 / 캡션 / 생성 / 오디오 / 장면 효과 모델 (was …연결)
- Main = 메인, Follow Main = 메인 따르기 (was also Main, Main 따르기)
- Mode names = 대화, 롤플레이, 게임 (was also Conversation, Roleplay, Game)
- Professor Mari = Mari 교수님 (was also Professor Mari in 26 texts)
- Impersonate = 유저 사칭 (was also Impersonate)
- Function calling (Chat Settings) = 기능 호출 (was also 함수 호출)
- Parameters = 매개변수 (was also 파라미터)
- Constant = 상시 (was also 상수); Pre-Generation = 생성 전 (was also 사전 생성)
- Classic (Professor Mari's runtime) = 클래식 (was also Classic); top bar = 상단 바 (was also 상단 막대)
- Combat Preference = 전투 방식 설정 (was also 전투 선호도, 전투 설정)
- Already the same everywhere: Model override = 모델 재정의, Game Master model = 게임 마스터 모델, Embedding model = 임베딩 모델, Agent Organizer = Agent Organizer (not translated)

Messages with a number, and the last new texts:

- Counters: 개 for almost everything, 명 for characters whose schedules are meant, 대 for haptic devices, 줄 for lines, 회 for calls
- Characters in the library = 캐릭터 {{count}}개, as in the current library texts
- Short toasts without a full stop keep the old short style (내보냄 / 삭제됨 / 삭제 실패); texts with a full stop are whole sentences (내보냈습니다 / 가져오지 못했습니다)
- days scheduled = {{count}}일 계획됨 (the old 예정됨 could be read as 'planned for the Nth')
- inventory item = 아이템 (the old piece said 항목)
- X proposed N changes = X의 변경 제안 N개, which avoids 이(가)
- entries in the summaries editor = 요약 {{count}}개
- agent jobs = 한 번에 에이전트 작업 {{count}}개, right for 1 and for more
- ~N tokens = 약 N 토큰
- Shuffle = 'Shuffle' and Shuffle 풀, Follow Main = '메인 따르기', exactly as the labels
- Tools = 도구 (the present name of the tab)
- field = 입력란

Places that a native reader should look at first:

- connections.defaults.feature.impersonateConnectionId and the other Impersonate texts: 유저 사칭 follows the glossary but sounds like fraud; a native speaker should decide
- ui.chat.chatarea.chooseASceneVideoConnectionInChatSettingsFirst: 비디오 and 동영상 are mixed in the app. I used 동영상 모델 for Video model and kept 장면 비디오 for the Scene Video setting
- game.style.overworld.title: Overworld here, but 월드 맵 on game.overworld.region, which is also World map
- game.combat.ruleset.* and game.ruleset.*: 룰셋 (about 105 texts) and 규칙 집합 (about 48) are mixed. Left
- ui.chat.chatsettingsdrawer.youtubeModeUsesTheMusicDjAgentSYoutube: 'YouTube 제공자' sounds odd, follows English
- ui.chatSettings.functioncallingsection.*: the section is called 기능 호출 but its texts say 함수; English still says functions there, so I left them
- ui.modals.whatsnewmodal.release254.intro keeps 'Professor Mari입니다', because she speaks about herself and 교수님 would be wrong there
- ui.chat.chatgallery.baseIllustrator and others: agent names are half English, half Korean (Illustrator / 일러스트레이터); known in the glossary, left
- ui.panels.backgroundpicker.addValue1ToFavorites and a few more: I corrected particles only where I came across them; ui.modals.import.zipError.* still uses 이 and 은 after a file name
- All *_one keys: Korean has only the category 'other', so the app always shows the _other form, also for 1. The _one texts are written, but should never be seen.
- ui.panels.characterspanel.*: 캐릭터 N개 in the library, while chats and schedules count characters with 명. Both are in the present interface; a native speaker may want one counter.
- ui.chat.chatsettingsdrawer.daysScheduled: {{count}}일 계획됨 is very short; check it on the character's row.
- ui.chat.memoryrecallmemoriesmodal.chunksHeading: 메모리 청크 as in the current count text, while the rest of that window says 기억.
- ui.tokens.estimate: 약 N 토큰 with a space; the present interface writes it with and without the space about equally often.
- ui.agents.customagentrepositoriesmodal.contentChangesToReview: 콘텐츠 변경 사항 kept from the old text; 내용 변경 would be more Korean.

These are translation choices, not a native-reader review.

## Interface texts for 3.0.0, numbers and forgotten English words (2026-12-29)

About 200 messages with a number got a form for each number, and words that were still English in the middle of a translation were translated. Where an older section names something differently, this one counts.

Names that were settled:

- Shuffle pool = Shuffle 풀; Decision model 결정 모델; account 계정; provider 제공자
- Archetypes: Blade 검사, Channeler 원소술사, Guard 수호자, Herald 전령, Hexer 주술사, Marksman 명사수 (as in game.combat.ai.role.marksman), Mender 치유사, Scout 정찰병
- Stats, same word for the long and the short form: 힘, 마법, 기량, 속도, 방어, 저항, 행운; Stamina 스태미나; Pure 순수
- Turn-Based 턴제, Overworld (game style) 월드 맵, Omnibar 옴니바 (since 2026-12-30), Echo Chamber (panel title) 에코 챔버, Lorebook Assistant 로어북 어시스턴트
- Counters: 개 as the default, 명 for persons and combat targets, 회 for charges, uses and requests, 칸 for squares, 자 for text characters, 곡 for tracks
- critical success is 대성공 in game.ruleset.rules.highestCritical, like the texts around it (the old one said 치명적 성공)
- 'All N' is written as 모든 …({{count}}개), which also reads right for 1

Places that a native reader should look at first:

- game.combat.marinara.archetype.blade: 검사 (swordsman) can also mean 'inspection'; the context of a class tree should make it clear
- game.combat.marinara.archetype.*: the class names in the engine data stay English and stand beside the Korean tree names
- game.combat.marinara.card.statName.magic: 마법 and not 마력, because game.combat.director.mpCost calls MP 마력; ui.game.gamecombatui calls it 마나, so MP itself has two names
- game.style.overworld.title: 월드 맵 is also the name of World map
- ui.lorebooks.contextfilters.triggerLorebookAssistant: 로어북 어시스턴트, while Marinara's helpers are sometimes 도우미
- connections.defaults.featureOption.random (무작위 선택) and settings.features.weightedShuffle.label (가중치 셔플) still differ from the button Shuffle
- 규칙 집합 and 룰셋 are both used for ruleset in older texts; I followed the wording of each place
- Token spacing ({{tokens}}토큰 and {{tokens}} 토큰) is mixed in the older texts; I followed each old piece

These are translation choices, not a native-reader review.

## The omnibar by name (2026-12-30)

- The app's search has a name of its own now: **옴니바**, as `development/localization.md` already had it, in the interface texts and the guides (`onboarding.omnibar.*`, `home.browser.omnibar*`, `home/tutorial.md`, `home/welcome.md`). The first mention explains it: Marinara의 검색창, or 검색 기능 on phones and tablets, where there is no bar to click. The welcome guide adds the Latin word once: 옴니바(omnibar). The region of the UI Editor (`settings.appearance.uiStyles.regions.omnibar`) uses it too, instead of 검색창.
- *Pull down from the top bar* = 상단 바에서 아래로 당기다; *drag down from an empty spot on the bar* = 상단 바의 빈 곳에서 아래로 드래그하다 in the interface.
