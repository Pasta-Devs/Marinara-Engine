// The agent editor: a custom lorebook writer saves Read Behind, the folder picker goes through the api client, and
// custom Image Prompt agents show the shared Illustrator image settings, and Feature agent editors use the shared
// editor shell, each result type's response example, and Lorebook Update for create-only agents. Reads component
// source until a test can drive these.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
  isCustomTrackerPortraitRewritePrompt,
  serializeTrackerPortraitRewriteSettings,
  shouldClearTrackerPortraitRewriteDraftAfterSave,
  shouldShowTrackerPortraitRewriteEditor,
} from "../../../packages/shared/dist/index.js";
import {
  CUSTOM_AGENT_RESULT_EXAMPLES,
  CUSTOM_AGENT_RESULT_TYPE_IDS,
} from "../../../packages/client/src/lib/custom-agent-result-examples.js";
import { rebaseUntouchedKeys } from "../../../packages/client/src/lib/mari-editor-fields.js";
import { rebaseAgentSettings } from "../../../packages/client/src/lib/agent-settings-rebase.js";

const agentEditorSource = readFileSync(
  new URL("../../../packages/client/src/components/agents/AgentEditor.tsx", import.meta.url),
  "utf8",
);
assert.match(
  agentEditorSource,
  /lorebookReadBehindMessages:\s*localLorebookReadBehindMessages/u,
  "Custom lorebook writer settings must persist Read Behind",
);
assert.match(agentEditorSource, /api\.post<[^>]+>\(["']\/game-assets\/pick-local-music-folder["']\)/u);
assert.match(
  agentEditorSource,
  /isCustomImagePromptAgent[\s\S]{0,180}supportsImagePromptSettings/u,
  "Custom Image Prompt agents must expose the shared Illustrator image settings",
);

const featureAgentDetailHostSource = readFileSync(
  new URL("../../../packages/client/src/components/agents/FeatureAgentDetailHost.tsx", import.meta.url),
  "utf8",
);
assert.match(featureAgentDetailHostSource, /mari-editor-shell mari-editor-legacy-bridge/u);
assert.match(featureAgentDetailHostSource, /<AgentDetailHeader\b/u);
assert.doesNotMatch(featureAgentDetailHostSource, /\bPuzzle\b/u);
assert.doesNotMatch(featureAgentDetailHostSource, /featureagentdetailhost\.feature"/u);

// #5225: every custom-agent result type has a response example, and the editor's prompt preview and placeholder follow the chosen type. Lorebook Update is offered to agents that may only create lorebooks.
{
  for (const resultType of CUSTOM_AGENT_RESULT_TYPE_IDS) {
    const example = CUSTOM_AGENT_RESULT_EXAMPLES[resultType];
    assert.ok(example.value.trim(), `${resultType} must expose a non-empty custom-agent response example`);
    if (example.format === "json") {
      const parsed = JSON.parse(example.value);
      assert.ok(parsed && typeof parsed === "object" && !Array.isArray(parsed));
    }
  }
  const lorebookResultExample = JSON.parse(CUSTOM_AGENT_RESULT_EXAMPLES.lorebook_update.value);
  assert.equal(lorebookResultExample.updates[0]?.order, 200);
  const customResultInitializer =
    /const customResultExample =[^;]{0,400}CUSTOM_AGENT_RESULT_EXAMPLES\[localResultType\]/u;
  assert.doesNotMatch(
    "const customResultExample = null; const unrelated = CUSTOM_AGENT_RESULT_EXAMPLES[localResultType];",
    customResultInitializer,
    "A later unrelated lookup must not satisfy the initializer check",
  );
  assert.match(
    agentEditorSource,
    customResultInitializer,
    "The prompt preview must select the response example for the active result type",
  );
  assert.match(
    agentEditorSource,
    /isCustomAgent \|\| isNewCustomAgent[\s\S]{0,160}customPromptPlaceholder/u,
    "The custom-agent prompt placeholder must follow the selected result type's response example",
  );
  assert.match(
    agentEditorSource,
    /requiredAnyCapability:\s*\["edit_lorebooks",\s*"create_lorebooks"\]/u,
    "Lorebook Update must be configurable by create-only custom lorebook agents",
  );
}

// #4237-#4240: Add as Prompt Section saves and exports for every agent, Narrative Director included.
{
  assert.doesNotMatch(
    agentEditorSource,
    /!isDirectorAgent && localInjectAsSection/u,
    "Narrative Director must be allowed to save and export Add as Prompt Section",
  );
  assert.ok(
    (agentEditorSource.match(/\.\.\.\(localInjectAsSection \? \{ injectAsSection: true \} : \{\}\)/gu)?.length ?? 0) >=
      2,
    "Agent save and export paths must preserve Add as Prompt Section",
  );
}

// #9748: Character Tracker portrait rewrite switch sits outside the autoGenerateAvatars gate,
// keeps stored custom prompts visible for editing/resetting, omits unmodified defaults, and clears cleanly through rebaseUntouchedKeys.
{
  const fieldGroupMatch = agentEditorSource.match(
    /\{\/\* ── NPC Avatar Generation \(Character Tracker only\) ── \*\/\}[\s\S]*?<\/FieldGroup>/u,
  );
  assert.ok(fieldGroupMatch, "Character Tracker NPC Avatar FieldGroup must exist");
  const fieldGroup = fieldGroupMatch[0];
  assert.match(
    fieldGroup,
    /\{localAutoGenerateAvatars && \(\s*<EditorSwitchRow[\s\S]*?localUseCardReferenceInPortraits[\s\S]*?\)\}\s*<div className="grid gap-2">\s*<EditorSwitchRow[\s\S]*?localRewritePortraitPrompts/u,
    "rewritePortraitPrompts switch must render outside the localAutoGenerateAvatars conditional block",
  );
  assert.ok(
    (agentEditorSource.match(/\.\.\.serializeTrackerPortraitRewriteSettings\(/gu)?.length ?? 0) >= 2,
    "Agent save and export paths must serialize portrait rewrite settings consistently",
  );

  // An unmodified copy of the default is not pinned, while modified text persists.
  assert.equal(isCustomTrackerPortraitRewritePrompt(DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT), false);
  assert.deepEqual(
    serializeTrackerPortraitRewriteSettings({
      enabled: true,
      prompt: `  ${DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT}  `,
    }),
    { rewritePortraitPrompts: true },
  );
  assert.deepEqual(serializeTrackerPortraitRewriteSettings({ enabled: true, prompt: "  Use watercolor tags.  " }), {
    rewritePortraitPrompts: true,
    portraitRewritePrompt: "Use watercolor tags.",
  });

  // Turning rewritePortraitPrompts off clears it via rebaseUntouchedKeys while preserving untouched server updates.
  const loadedSettings = {
    autoGenerateAvatars: false,
    rewritePortraitPrompts: true,
    portraitRewritePrompt: "Use watercolor tags.",
  };
  const updatedServerSettings = { ...loadedSettings, imageConnectionId: "img-conn-new" };
  const toggledOffSent = {
    ...serializeTrackerPortraitRewriteSettings({ enabled: false, prompt: "Use watercolor tags." }),
  };
  const rebasedOff = rebaseUntouchedKeys(toggledOffSent, loadedSettings, loadedSettings, updatedServerSettings);
  assert.equal("rewritePortraitPrompts" in rebasedOff, false, "disabling rewrite removes rewritePortraitPrompts");
  assert.equal(rebasedOff.portraitRewritePrompt, "Use watercolor tags.");
  assert.equal(rebasedOff.imageConnectionId, "img-conn-new", "untouched concurrent settings survive rebase");

  // Stored custom prompt stays visible while the switch and auto-generate avatars are both off.
  assert.equal(
    shouldShowTrackerPortraitRewriteEditor({ enabled: false, editing: false, prompt: "Use watercolor tags." }),
    true,
  );

  // Post-save cleanup clears unmodified defaults only when agent identity and prompt revision are unchanged.
  assert.equal(
    shouldClearTrackerPortraitRewriteDraftAfterSave({
      savedPrompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
      startedAgentId: "character-tracker",
      currentAgentId: "character-tracker",
      startedRevision: 2,
      currentRevision: 2,
    }),
    true,
  );
  assert.equal(
    shouldClearTrackerPortraitRewriteDraftAfterSave({
      savedPrompt: "",
      startedAgentId: "character-tracker",
      currentAgentId: "character-tracker",
      startedRevision: 1,
      currentRevision: 1,
    }),
    true,
  );
  assert.equal(
    shouldClearTrackerPortraitRewriteDraftAfterSave({
      savedPrompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
      startedAgentId: "character-tracker",
      currentAgentId: "character-tracker",
      startedRevision: 2,
      currentRevision: 3,
    }),
    false,
    "concurrent edit while Save is in flight must not be cleared",
  );
  assert.equal(
    shouldClearTrackerPortraitRewriteDraftAfterSave({
      savedPrompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
      startedAgentId: "character-tracker",
      currentAgentId: "illustrator",
      startedRevision: 2,
      currentRevision: 2,
    }),
    false,
    "switching agents while Save is in flight must not clear the new view",
  );
  assert.equal(
    shouldClearTrackerPortraitRewriteDraftAfterSave({
      savedPrompt: "Custom prompt override",
      startedAgentId: "character-tracker",
      currentAgentId: "character-tracker",
      startedRevision: 2,
      currentRevision: 2,
    }),
    false,
  );

  assert.doesNotMatch(
    fieldGroup,
    /\b(?:amber|emerald)-\d+/u,
    "Character Tracker portrait rewrite badges must use theme tokens rather than palette colors",
  );
  assert.match(
    agentEditorSource,
    /shouldClearTrackerPortraitRewriteDraftAfterSave\(/u,
    "AgentEditor handleSave must guard post-save portrait rewrite cleanup",
  );
  assert.match(
    agentEditorSource,
    /const saveSnapshotCurrent =\s*activeAgentDetailIdRef\.current === saveAgentDetailId &&\s*portraitRewritePromptRevRef\.current === savePortraitRewritePromptRev &&\s*editRevisionRef\.current === saveEditRevision;[\s\S]*?if \(saveSnapshotCurrent\) \{\s*setDirty\(false\);[\s\S]*?return saveSnapshotCurrent;/u,
    "AgentEditor handleSave must clear dirty and return saveSnapshotCurrent only when agent identity and edit revisions still match",
  );
}

// #9745: the Tracker Data mode (Off / All / Pick) spans contextSources.trackerData and trackerDataSections,
// and rebases as one unit over a concurrent edit.
{
  const sources = (trackerData: boolean, extra: Record<string, boolean> = {}) => ({
    chatHistory: true,
    lorebook: true,
    trackerData,
    ...extra,
  });
  const pick = (sections: string[], extra?: Record<string, boolean>) => ({
    contextSources: sources(true, extra),
    trackerDataSections: sections,
  });
  const all = (extra?: Record<string, boolean>) => ({ contextSources: sources(true, extra) });
  const off = (extra?: Record<string, boolean>) => ({ contextSources: sources(false, extra) });

  // Local Pick change while another editor turned Tracker Data off: the local Pick is saved, enabled.
  assert.deepEqual(rebaseAgentSettings(pick(["world"]), pick(["scene"]), pick(["scene"]), off()), pick(["world"]));
  // Local All while another editor turned it off: All is saved, not Off.
  assert.deepEqual(rebaseAgentSettings(all(), pick(["scene"]), pick(["scene"]), off()), all());
  // Local All while another editor saved a Pick: All is saved, not their Pick.
  assert.deepEqual(rebaseAgentSettings(all(), off(), off(), pick(["scene"])), all());
  // Local edit to another source while another editor switched Pick -> Off: their Off is kept with the local edit.
  assert.deepEqual(
    rebaseAgentSettings(pick(["scene"], { lorebook: false }), pick(["scene"]), pick(["scene"]), off()),
    off({ lorebook: false }),
  );
  // Neither side changed the mode: nothing beyond the plain rebase.
  assert.deepEqual(
    rebaseAgentSettings(pick(["scene"]), pick(["scene"]), pick(["scene"]), { ...pick(["scene"]), author: "x" }),
    { ...pick(["scene"]), author: "x" },
  );
}

// The agent header shows a downloaded agent's store banner at the top of the page and fades it out, with its styling,
// when the page scrolls (compact), so the compact header reads as the plain editor header, on one row as before.
// The banner stays mounted, so the header shrinks smoothly and scrolling back up does not reload the image.
{
  const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
  const React = requireClient("react");
  const { renderToStaticMarkup } = requireClient("react-dom/server");
  const { I18nextProvider, initReactI18next } =
    await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
  const i18n = requireClient("i18next").createInstance();
  await i18n.use(initReactI18next).init({ lng: "en", keySeparator: false, resources: { en: { translation: {} } } });
  Object.assign(globalThis, { React });
  const { AgentDetailHeader } = await import("../../../packages/client/src/components/agents/AgentDetailHeader.js");
  const storeEntry = {
    store: { bannerSmallUrl: "/banner-small.webp", bannerUrl: "/banner.webp", iconUrl: "/icon.webp" },
  } as unknown as Parameters<typeof AgentDetailHeader>[0]["storeEntry"];
  const render = (compact: boolean) =>
    renderToStaticMarkup(
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(AgentDetailHeader, {
          storeEntry,
          compact,
          onBack: () => {},
          title: "Agent name",
          actions: React.createElement("button", null, "Save"),
        }),
      ),
    );

  const full = render(false);
  assert.match(full, /<img[^>]*banner-small\.webp/u, "The full header shows the store banner");
  assert.doesNotMatch(full, /opacity-0/u, "The full header's banner is visible");
  const compact = render(true);
  assert.match(compact, /<img[^>]*banner-small\.webp/u, "The compact header keeps the banner mounted, so it does not reload");
  assert.match(compact, /class="@container[^"]*opacity-0/u, "The compact header fades the store banner out");
  assert.match(compact, /class="[^"]*bg-gradient-to-t[^"]*opacity-0/u, "The compact header fades the banner gradient out");
  assert.doesNotMatch(compact, /bg-transparent!|text-shadow/u, "The compact header drops the banner styling");
  assert.match(compact, /class="mari-editor-header[^"]*max-h-\[4\.5rem\]/u, "The compact header shrinks through its max-height transition");
  assert.match(compact, /Agent name/u, "The compact header keeps the agent's name");
  assert.match(compact, /class="mari-editor-header[^"]*flex-nowrap!/u, "The compact header stays on one row");
  assert.match(
    compact,
    /class="mari-editor-actions[^"]*ml-auto[^"]*(?:@max-3xl|max-md):w-auto!/u,
    "The compact header keeps its actions beside the name, not on a row of their own",
  );
}
