---
name: Characters and personas
description: Read before creating or editing a character or persona card (its fields and aliases, its Wardrobe outfits and Forms), or when a card write reports success but saved the wrong thing.
---

# Characters and personas

Purpose: create or change a character card or a persona — a field, the About Me, a Wardrobe item, an avatar, a folder — and have it land where the app reads it. A character and a persona are the same card, read and written the same way; a `verified` read-back alone does not prove a value went where the app displays it, so read `validation.notices` too.

## Actions

Reads: `character.list|get|search|folder.list|onboarding.get|wardrobe.get|alternatives.get`, `persona.list|get|search|folder.list|wardrobe.get|alternatives.get`. Writes: `character.create|update|moveToFolder|wardrobe.update|alternatives.update`, `persona.create|update|moveToFolder|wardrobe.update|alternatives.update`, values in `data` on a create and `patch` on an update.

**Listing everything.** `character.list` and `persona.list` return one page as `{items, total, offset, nextOffset}` (newest first; limit 50, max 100, and a page also stops early to stay under the output limit). While `nextOffset` is not null, call again with `offset` set to it; `total` says how many exist. To find one card, `character.search` by name beats paging. Always send the `nextOffset` the last page returned, never `offset + limit`: a page that stopped early would skip rows. The next page: `{"action":"character.list","offset":<nextOffset>}`.

- **A new character is one `character.create` with the full card in `data`** — every field the user gave or you wrote, split as below. Only a non-empty `name` is enforced, so a name-only placeholder saves and verifies; never make one to fill with updates, each of which is another change card. If the request is bare — a role or a vibe, no name, situation or voice — ask what the card cannot invent about them (who they are, what the scene is), then build with your best defaults; never interrogate.
- When the output limit is small (your workspace rules say so, or a reply was cut at it), the full card may not fit one reply: create with `name`, `description` and `personality`, then add the other fields with one `character.update` per reply. The extra change cards are the price of a card that saves.
- `character.create` and `persona.create` write by default; `character.update`, `persona.update` and both `moveToFolder` actions need `apply:true` (sent without `apply` they are refused; `apply:false` previews). `apply` is read from the top level only — `data.apply` and `patch.apply` are ignored.
- A dry run has no `readBack`; a no-op write returns `No changes: every row already has these values, so nothing was written and no review card was made.` and makes no card.
- `character.get` keeps the card's attached `lorebooks`; `mari characters get` drops them. Read-back is otherwise equivalent on both paths, so use the CLI only when you want it. Attaching or detaching one is `lorebook.linkCharacter` / `lorebook.unlinkCharacter` with `lorebookId` and `characterId`, never a `lorebooks` field on `character.update`; `builtin-lorebook` owns that workflow.
- When you made a character for a lorebook — built from its lore, or the user named the book — offer to link them once the card is verified: ask in your reply, and link only on a yes. Skip the offer when `character.get` already lists the book.
- `character.delete` is not an `app_data` action (it answers `Unknown character action "<name>".` with the valid list): `mari characters delete <id> --apply`. No folder create, rename or delete action exists either.

## What a patch replaces

**Each field you send replaces that whole field; omitted fields stay.** Read, splice, resend the whole value — never append. Arrays replace whole too (`tags`, `alternateGreetings`), and `builtin-onboarding` states the same rule for its card patch.

`"status": "verified"` is row equality, not intent: `summary` is truncated to 500 characters when the row is built, so a 600-character summary verifies at 500, and `app_data` does not zod-parse (`characterDataSchema` is the REST/import contract), so a misplaced key stores as sent and verifies. On `mismatch` or `unavailable`, read again and compare the stored value.

## The fields

A character and a persona are the same card: JSON in `data`, snake_case, with Marinara's own values under `data.extensions`. `character.get` and `persona.get` both return `{id, data, comment, avatarPath, createdAt, updatedAt}`, and the same patch works on either. Keep the meanings apart: `description` identity and role, `personality` traits, temperament, voice and mannerisms, `backstory` history, `appearance` physical features and clothing. Nothing validates the split, so history in `description` saves and never reaches the Backstory box.

- `data.extensions.backstory`, `data.extensions.appearance`, `data.extensions.aboutMe` (aliases `about_me`, `about-me`), `data.extensions.publicFace` (alias `public_face`): every create and update moves those four there.
- `data.first_mes` from `firstMes`, `firstMessage`, `first_mes` or `greeting` — input aliases, deleted after mapping; the response shows `first_mes`. Likewise `creatorNotes` → `creator_notes`.
- Every other card scalar (`description`, `personality`, `scenario`, `creator`, `tags`, `summary`, …) at `data.<snake_case>`; clears `""` and `[]`; `tags` must be an array.
- Any other extension is `patch.extensions.<key>` (`data.extensions.<key>` on a create): `nameColor`, `convoBehavior`, `imageAppearance`, `imageNegativeTags`, `imageAppearanceEnabled` (a boolean), `phoneticName`, `convoDisplayName`, `nameAliases`, `wardrobe` (`{"items":[{"id":"pyjamas","name":"Pyjamas","mode":"outfit","description":"striped flannel pyjamas, bare feet","prose":"Striped flannel pyjamas.","imageTags":"striped pajamas","imageNegativeTags":"armor","imageTagsEnabled":true,"tags":["sleepwear"],"default":true}]}`, where `mode` is `outfit` or `transformation`: outfits add to Appearance, transformations replace it; `"default": true` on one outfit makes it what a chat with no outfit picked wears, quietly (no post-history reminder), so a card can ship its usual clothes as an outfit; a worn transformation with prose takes it off (it brings its own look), unless the chat picks an outfit to wear over it; optional `tags` (up to 20 labels such as `date` or `sportswear`) label the item so agents can pick it by tag, and are never sent to a model; optional `triggerTags` (a subset of `tags`, on outfits and transformations) make those tags keywords: when a recent message names one, the narrator is reminded the character owns that outfit or can take that form, so set them only when the user asks for keywords; `description` is one line (up to 120 characters, longer is cut) shown in Chat Settings › Wardrobe and read by the Character Tracker to pick the item, and sent into the story as the short reminder after the chat history while the item is worn or a keyword brings it up, so write one for every item you add: a short summary of a few words (`grey hoodie, jeans`), never a copy of the prose; an optional `spriteFolderId` names a folder from the card's sprite catalog, whose sprites show while the item is worn (an outfit's with stand-ins for what the folder lacks, a transformation's only its own); optional `images` (up to 4 `{"path","caption"}` from the lorebook picture store, `/api/lorebooks/entry-images/<uuid>.png`) are reference pictures sent with the avatar for an outfit and instead of it for a transformation; `"asAvatar": true` on one picture (with an optional `avatarCrop`, the avatar crop shape) shows it in place of the avatar in chats that wear the item, display only; `"notReference": true` keeps a picture out of image generation (an avatar-only picture), so a transformation's first _reference_ picture is the one that replaces the avatar there; you can't upload them, so keep the ones the card has; which one a chat wears is chat state, not card data, so a sent `wardrobeActive` is not saved; a top-level `patch.wardrobe`, or a bare item list, is moved into `extensions.wardrobe`; the list replaces the stored one, so send every item to keep, and the result's `validation.notices` names any item it removed or dropped for a missing `id`/`name`/`mode`; to change, add or remove items on a card that already has some, use `character.wardrobe.update` instead, see **Wardrobe items**), `cardFieldAlternatives` (see **Card Field Alternatives**), `trackerCustomFieldDefaults` (`[{"name","value"}]`: the tracker fields a chat starts with, a persona's only with Custom fields on in the Persona Stats agent; a persona's field takes an optional `trackingNote`, read only by that agent: how to track it, up to 2000 characters), and the persona's status bars `personaStats` (`{"enabled":true,"bars":[{"name":"Warmth","value":0,"max":100,"color":"#22c55e"}]}`; optional per bar: `min` (default 0, below `max`), `direction` (`low_bad` by default, `high_bad` or `neutral`: which end is the bad one), `trackingNote` (read only by the Persona Stats agent: what the ends mean, how fast the bar changes; up to 2000 characters) and `ranges` (up to 20 `{"min":0,"max":25,"label":"Cold","color":"#3b82f6","effect":"Shivers and fumbles."}`, `color` and `effect` optional: the first range holding the value gives the bar its label and color, and its `effect`, macros included, goes into the story's prompt)). Each extension you send replaces its value and the others stay, but an object value merges key by key into the stored one, so send every key you want kept or cleared. A `nameColor` inside `patch` lands at `data.nameColor`, which the client never reads, and the result says so in `validation.notices`, as for any key outside the card's fields; at the envelope's top level it is ignored outright. `onboarding` is the exception: write it with `character.onboarding.update`, because a raw `patch.extensions.onboarding` bypasses `buildOnboardingUpdate` and its validation.
- A persona still takes its older flat keys (`imageNegativeTags`, `image_appearance`, `phoneticName`, `personaVersion`, …) at the top of `patch` and moves them into the card; prefer the card path. A plain-string `convoBehavior` becomes `{instruction, insertionStrategy: "constant_after"}`, and `""` removes it.
- A persona ignores the greetings (`first_mes`, `alternate_greetings`), `system_prompt` and `post_history_instructions`: they save, but no prompt reads them. Its version is `character_version` like a character's.
- `comment` is the row column, accepted at top level and stripped from `data`. `""` clears it on both.
- `avatarPath`, `spriteFolderPath`, `folderId`, ids, timestamps are row columns — a patch value sits in `data` unread.

## About Me

`aboutMe` is the self-written Conversation profile, never read in Roleplay or Game: rendered into the prompt as a participant profile (an empty or whitespace one is skipped; macros `{{char_about}}`/`{{persona_about}}`). No length limit in code.

Read the entity first, then write it in its own first-person voice into `aboutMe` — a line or two is the usual shape, but the documented range includes a single emoji, a joke, or nothing at all, and empty is valid. Match what the card already does; do not overwrite an intentional bio with a generic one. `aboutMe` is its only home — no separate bio field or About Me connection exists.

- Write it with `character.update` or `persona.update`, `apply:true`, `patch.aboutMe` → `data.extensions.aboutMe`; read it with `character.get` / `persona.get`.
- **Clearing:** `""` clears (e.g. `{"aboutMe": ""}`); `null` is dropped.

`builtin-onboarding` fills the five template fields and sets no About Me — write it on the finished persona.

## Public Face

`publicFace` is the card minus its private parts: what the rest of the cast could see or know about this character or persona — looks, manner, voice, role, reputation, relationships that are no secret. Prompts never send it as part of the entity's own card; other characters' prompts read it through `{{publicFace}}` and `{{personaPublicFace}}`. Empty changes nothing.

Write it when the user asks. Read the entity first, then write it in third person from what the card states: keep every detail others could know, and leave out secrets, inner thoughts and feelings kept hidden, private history, and instructions on how to write or play them, even when the card holds them. Invent nothing and do not pad: its length follows the card. Anything the user calls private stays out.

- Write it with `character.update` or `persona.update`, `apply:true`, `patch.publicFace` → `data.extensions.publicFace`; read it with `character.get` / `persona.get`.
- Clear with `""`, alone or beside other fields; `null` is dropped.

## Wardrobe items

Read the card first. Unless the user asks for another style, the card's `extensions.appearance` is the item's template: a `- Hair:` sheet gives a sheet with the same labels in the same order, a prose paragraph gives prose. The template sets the layout, not the content. Its image tags follow `extensions.imageAppearance` the same way.

- A **transformation** (Form) replaces Appearance while a chat wears it, and its ticked image tags replace the card's. So it is a whole appearance, not the change alone: carry over everything the Form does not change (body, build, height, hair, eyes, colours, clothes, marks) and rewrite only what it changes. Rewrite each line or sentence as far as the Form needs: a werewolf rewrites nearly all of them (body, fur, eyes), while a small Form (a blush, a mess after a fumble, a mood) changes one or two and copies the rest unchanged. It is still the full look either way. Its `imageTags` likewise start from the card's tags with the changed ones swapped.
- An **outfit** is added after whatever Appearance is active, so write only the clothes and what they show or hide; leave body, hair and eyes to the card. Its tags are clothing tags only.
- Before the write, check a transformation's text alone: read without the card's Appearance, it must still describe this character in full.

**Edit items one by one.** `character.wardrobe.get` (`characterId`) reads just the wardrobe: every item with its fields, and `pictures` as a count. `character.wardrobe.update` (`characterId`, `itemOps`, `reason`, `apply: true`) changes only the items you name; every other item stays exactly as stored, pictures and sprite links included. On a persona, `persona.wardrobe.get|update` with `personaId` work the same way. Use it for every change to a wardrobe that has items, and `character.update` with a whole `extensions.wardrobe` only for a first write or when the user asks to rewrite them all. `itemOps` is required, always an object, never left out:

- `update`: partial items, each with its `id` (or `name` when you don't have the id). Fields you leave out stay; `null` clears one; a sent `tags`, `triggerTags` or `images` replaces that list. Matched by `id`, a sent `name` renames the item.
- `add`: whole items. Leave `id` out and one is made from the name. `after` (an id or name) puts the batch after that item; otherwise it goes at the end.
- `remove`: ids or names.
- `"default": true` on one outfit takes it off the others.

An unknown or ambiguous name is refused with the list of items, and nothing is saved: fix it and resend. The result's `itemCounts` says how many were added, updated and removed; `validation.notices` says what was cut or dropped (a long description, keywords that aren't tags).

The worked example below ends with both: two outfits added, then one changed by name.

**An avatar is not a card field**: creates and updates ignore it, and a patch `avatarPath` sits in the card JSON unread. `mari images generate --prompt <text>` makes an unassigned preview asset (show it with the result's `show` line; prompts, `--kind` and `--style` are in the images handbook); `mari images assign --asset <id> --target character-avatar --character <id> --apply` copies it into `DATA_DIR/avatars/` and writes `/api/avatars/file/<file>` onto the row (`--target persona-avatar --persona <id>` for a persona). Without `--apply` nothing is saved. Clear with `mari images delete --target character-avatar --character <id> [--delete-file] --apply`; without `--delete-file` the file stays.

**Folders have no create action.** `character.folder.list` returns `{id, name, description, characterIds}`; creation is UI-only, and an unknown name is an error. `character.moveToFolder` takes `characterId` plus `folderId` or `folderName`, removes the character from every other folder and adds it once. Personas have their own folders: `persona.folder.list` returns `{id, name, description, personaIds}`, and `persona.moveToFolder` takes `personaId` the same way. A card only joins a folder of its own library.

## Card Field Alternatives

A card field (`summary`, `description`, `personality`, `backstory`, `appearance`, `scenario`, `publicFace`, `mes_example`) can have alternatives: other text for that field, used only in the chats it is assigned to ("Add Alternative Field" in the editor; Chat Settings picks one per chat). They live in `extensions.cardFieldAlternatives` as `{id, field, label?, value, chatIds, imageAppearance?, imageNegativeTags?, imageAppearanceEnabled?}`; the image keys matter only on an `appearance` alternative. The app reads the list all or nothing, so one broken item hides every alternative.

`character.alternatives.get` (`characterId`, a persona's id too) returns the alternatives and `chats`, the chats this card is in (`{id, name}`): only those can be assigned. `character.alternatives.update` (`characterId`, `alternativeOps`, `reason`, `apply: true`) changes only the alternatives you name. `alternativeOps`:

- `add`: `{field, value}` with optional `label` and `chatIds`; an id is made.
- `update`: partial alternatives with their `id` (or `label`). Keys you leave out stay; `null` clears `label` or an image key. The field can't change: add a new one instead.
- `remove`: ids or labels.
- A sent `chatIds` replaces that alternative's chats. A field has one alternative per chat, so a chat it takes leaves the same field's other alternatives (a notice says which); `[]` sends every chat back to the original field.

An unknown chat, label or key is refused, and nothing is saved. A whole `patch.extensions.cardFieldAlternatives` on `character.update` or `persona.update` replaces the list and is refused if the app couldn't read it (the stored list sent back unchanged is ignored); use it only to repair a list `character.alternatives.get` reports as a `problem`. A create clears every `chatIds`: a new card is in no chat yet.

The worked example's last call adds one, assigned to no chat yet.

## Errors and silent failures

| Message                                                                                                                                                                                | Cause                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `character.update needs a patch field such as name, summary, description, personality, scenario, firstMes, creatorNotes, backstory, appearance, aboutMe, publicFace, tags, or comment` | the patch came out empty: no fields, or only dropped ones (`aboutMe: null`). `persona.update` says the same with its own field list. |
| `No character has the id "<id>". …`                                                                                                                                                    | a name or slug sent as the id, or the card is gone; take the `id` from `character.search` (or `character.list`).                     |
| `Unknown character action "<name>".`                                                                                                                                                   | no such sub-action; `character.delete` is CLI-only.                                                                                  |

These save or skip with no error:

1. A `null` (or any non-string) on a text field is dropped, on both: the old text stays. `""` is the clear. A persona also trims its text fields.
2. `summary` over 500 characters — stored at 500, `verified`.
3. A misspelled or misplaced key (`backstoy`, `nameColor` inside the patch) — stored as sent and never read, `verified`.

## Worked example

Six calls against a temp DATA_DIR: the whole card in one create, a requested About Me rewrite, a read-back, two Wardrobe edits (two outfits added, one of them changed by name), then an Appearance alternative. Creates write by default; updates need `apply:true`.

```
{"action":"character.create","characterId":"note-luna","data":{"name":"Luna Vale","description":"Keeper of the Lantern Coast light; wary of strangers.","personality":"Dry, watchful, kinder than she sounds; answers questions with questions.","firstMes":"*She lifts the lamp without turning around.* You picked a poor night for a walk.","backstory":"Took the light at nineteen after her father's boat never came back.","appearance":"Salt-stiff dark coat, copper hair pinned up.","aboutMe":"Fog chaser. Keeper of the light.","comment":"demo card"},"reason":"Creates the lighthouse keeper the user described"}
{"action":"character.update","characterId":"note-luna","patch":{"aboutMe":"Keeper of the light. Fog chaser. If the lamp is lit, I am awake — knock anyway."},"reason":"Rewrite the bio in her voice","apply":true}
{"action":"character.get","characterId":"note-luna"}
{"action":"character.wardrobe.update","characterId":"note-luna","itemOps":{"add":[{"name":"Oilskin coat","mode":"outfit","description":"yellow oilskin, rubber boots","prose":"A yellow oilskin coat buttoned to the chin, rubber boots.","tags":["storm"]},{"name":"Market day","mode":"outfit","description":"wool skirt, knit shawl","prose":"A grey wool skirt and a knit shawl.","tags":["town"]}]},"reason":"Adds her storm and market outfits","apply":true}
{"action":"character.wardrobe.update","characterId":"note-luna","itemOps":{"update":[{"name":"Market day","description":"wool skirt, green knit shawl"}]},"reason":"Fixes the market outfit's line","apply":true}
{"action":"character.alternatives.update","characterId":"note-luna","alternativeOps":{"add":[{"field":"appearance","label":"Storm watch","value":"Hair soaked flat, oilskin hood up, lantern in hand."}]},"reason":"Adds her storm-night look for chats that want it","apply":true}
```

The create returns `ok:true` with `"readBack": {"status": "verified"}`: `firstMes` becomes `data.first_mes`, `backstory`, `appearance` and `aboutMe` sit under `data.extensions`, `comment` on the row. The patch replaces the whole field and verifies, and the get shows the new bio. To clear it, send `{"aboutMe": ""}`: a `{"aboutMe": null}` patch fails with `character.update needs a patch field such as …`, because `null` is dropped before the patch is built.

## Where the detail lives

`docs_read docs/characters/creating-and-editing-characters.md` at `Personality & story`, `Add an avatar`; `docs_read docs/conversation/profiles.md` at `Write an About Me`, `Let a character change its own About Me`.
