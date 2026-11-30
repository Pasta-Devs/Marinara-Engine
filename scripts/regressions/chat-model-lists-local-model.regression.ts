import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The composer's "Model for this chat" and Chat settings' Connection chooser list the on-device model by
// one rule (useChatOffersLocalModel: downloaded, not a game, not Lite), so the two lists agree (mobile QC m2 M11).
const read = (path: string) => readFileSync(new URL(`../../packages/client/src/${path}`, import.meta.url), "utf8");

for (const path of [
  "components/chat/QuickConnectionSwitcher.tsx",
  "components/chat/QuickSwitcherMobile.tsx",
  "features/chat-settings/ChatSettingsDrawer.tsx",
]) {
  const source = read(path);
  assert.match(source, /useChatOffersLocalModel\(/, `${path} must use the shared on-device model rule`);
  assert.doesNotMatch(
    source,
    /useSidecarStore\(\(state\) => state\.modelDownloaded\)/,
    `${path} must not keep its own rule`,
  );
}

const drawer = read("features/chat-settings/ChatSettingsDrawer.tsx");
assert.match(
  drawer,
  /appendLocalSidecarConnectionOption\(\s*textConnectionsList,\s*offersLocalModel,/,
  "Chat settings builds its Connection list with the shared rule",
);

console.log("chat-model-lists-local-model: ok");
