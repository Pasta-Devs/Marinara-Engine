# Plain-wording catch-up (#11787, #11792)

English sources: `en.json` at 76afa7ea6 (#11787) and `docs/` at c90ec3280c (#11792). Translated with Codex (gpt-6-astra).

## UI packs (#11788): done

The 825 keys whose English #11787 reworded, retranslated in all eleven packs. Keys are unchanged, and no key outside those 825 changed except one: `game.combat.marinara.levelUp` lost the `{{from}}` token in every pack when its English changed earlier, which made the validator fail, so it was fixed by hand. About 40% of the reworded keys kept their translation, because it already said the new English plainly.

## Docs packs (#11793): partly done

Updated in all ten packs: 127 of the 145 guides, from the diff between c90ec3280c^1 and c90ec3280c, with the renamed headings given `<a id>` anchors for the new English slugs. The old anchors stay too.

Still to do, because Codex reached its usage limit (it resets on 2027-01-03):

- These 15 guides in every pack:
  - `agents/avatars.md`
  - `characters/bot-browser.md`
  - `characters/interactive-onboarding.md`
  - `characters/wardrobe.md`
  - `development/file-storage.md`
  - `development/game-combat-ai.md`
  - `game/combat.md`
  - `home/welcome.md`
  - `integrations/discord-mirror.md`
  - `lorebooks/overview.md`
  - `media/illustrator-agent.md`
  - `media/ltx-2-3-storyboards.md`
  - `media/music.md`
  - `roleplay/combat-encounters.md`
  - `settings/settings-overview.md`
- `pl`: `roleplay/backgrounds.md`, `extending/writing-creature-packs.md`
- `pt-br`: `characters/colors-and-stats.md`, `chats/connected-chats.md`, `conversation/schedules.md`

Left alone on purpose: `home/tutorial.md`, `roleplay/hud-and-trackers.md` and `agents/custom-agents.md`. The packs already carry text from English PRs that are not on `staging` yet (#11744, #11745, #11761), and a pass against the `staging` English removes it. Update them by hand, or after those PRs merge.

## Validation

- `validate-packs.mjs` (UI): passes, manifest rewritten.
- `validate-pack.mjs` (docs), every pack: 4 findings each, all from the English PRs above that are not merged yet. Before this change each pack had 5.
