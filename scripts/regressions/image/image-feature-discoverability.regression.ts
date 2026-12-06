// Feature discoverability panel (Dec 2026): image features that were out of reach or unexplained.
// m-01 a started game with no downloaded agents still shows its Illustrator card (Game Illustrator switch), and
//      Game Assets says why Generate background is greyed out, with a link to that card.
// m-02 the chat Gallery shows Illustrate and Background greyed out with "Get Illustrator" instead of hiding them,
//      and an Installed search with no match offers the matches on Available.
// m-04 Gallery → Background ends with "Background generated.", not "Agent retry completed".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;

// m-01
const drawer = read("packages/client/src/features/chat-settings/ChatSettingsDrawer.tsx");
assert.match(
  drawer,
  /availableAgents\.length === 0 && !isGame \?/u,
  "a game never swaps its agent cards for the empty state",
);
const surface = read("packages/client/src/components/game/GameSurface.tsx");
const hint = surface.slice(surface.indexOf("data-game-assets-illustrator-hint") - 400);
assert.match(hint, /\{!gameImageGenerationEnabled && \(/u);
assert.match(hint, /requestChatSettingsSectionOpen\(activeChatId, "agent:illustrator"\)/u);
for (const key of [
  "ui.game.gamesurfacecomponent.backgroundsNeedGameIllustrator",
  "ui.game.gamesurfacecomponent.backgroundsNeedAnImageModel",
  "ui.game.gamesurfacecomponent.openIllustratorSettings",
])
  assert.ok(en[key], `${key} has English text`);

// m-02
const gallery = read("packages/client/src/components/chat/ChatGallery.tsx");
assert.match(
  gallery,
  /const illustratorMissing = Boolean\(onGetIllustrator\) && !canIllustrate && !onGenerateBackground;/u,
);
assert.equal((gallery.match(/\{illustratorMissing && \(/gu) ?? []).length, 3, "Illustrate, Background and the hint");
const panel = read("packages/client/src/features/chat-settings/ChatGalleryPanel.tsx");
assert.match(
  panel,
  /capabilitiesLoaded && !illustratorInstalled && chat\.mode !== "conversation" \? onGetIllustrator/u,
);
assert.match(drawer, /openAgentCatalog\("illustrator"\)/u, "Get Illustrator opens the catalog at Illustrator");
const organizer = read("packages/client/src/components/overhaul/OvAgentOrganizer.tsx");
assert.match(organizer, /needle && tab === "installed" && availableMatchCount > 0/u);
assert.ok(en["ui.agents.organizer.searchAvailableCount_other"]?.includes("{{count}}"));

// m-04
const generate = read("packages/client/src/hooks/use-generate.ts");
assert.match(generate, /\} else if \(generatedBackground\) \{\s*notifyGeneratedBackground\(generatedBackground\);/u);
assert.match(generate, /toast\.success\("Agent retry completed"\)/u, "other agents keep their retry notice");
assert.equal(en["ui.game.gamesurfacecomponent.backgroundGenerated"], "Background generated.");

console.log("image-feature-discoverability: ok");
