// ──────────────────────────────────────────────
// @marinara-engine/shared — Public API
// ──────────────────────────────────────────────

// Types
export * from "./types/multiplayer.js";
export * from "./types/tts.js";
export * from "./types/chat.js";
export * from "./types/advanced-memory.js";
export * from "./types/semantic-summary-retrieval.js";
export * from "./types/roleplay-command.js";
export * from "./types/spotify.js";
export * from "./types/character.js";
export * from "./types/card-field.js";
export * from "./schemas/card-field-alternative.schema.js";
export * from "./utils/card-field-alternatives.js";
export * from "./schemas/wardrobe.schema.js";
export * from "./utils/wardrobe.js";
export * from "./utils/wardrobe-json.js";
export * from "./utils/wardrobe-sprites.js";
export * from "./utils/local-server-address.js";
export * from "./utils/connection-account-name.js";
export * from "./utils/model-address.js";
export * from "./utils/mari-editor-fields.js";
export * from "./utils/game-character-name-match.js";
export * from "./utils/game-setup-required.js";
export * from "./types/character-catalog.js";
export * from "./types/lorebook.js";
export * from "./types/prompt.js";
export * from "./types/connection.js";
export * from "./types/connection-picker.js";
export * from "./utils/openai-image.js";
export * from "./utils/image-reference-roles.js";
export * from "./utils/readable-json.js";
export * from "./utils/shuffle-weights.js";
export * from "./types/agent.js";
export * from "./types/game-state.js";
export * from "./types/combat-encounter.js";
export * from "./types/scene.js";
export * from "./types/persona.js";
export * from "./types/avatar-crop.js";
export * from "./types/avatars.js";
export * from "./types/regex.js";
export * from "./types/export.js";
export * from "./types/haptic.js";
export * from "./types/theme.js";
export * from "./types/chat-preset.js";
export * from "./types/game.js";
export * from "./types/sidecar.js";
export * from "./types/sidecar-footprint.js";
export * from "./types/utility-sidecar.js";
export * from "./types/builtin-embedding.js";
export * from "./types/local-models.js";
export * from "./types/builtin-tts.js";
export * from "./types/decision.js";
export * from "./types/decision-debug.js";
export * from "./types/decision-catalog.js";
export * from "./types/image-generation-defaults.js";
export * from "./types/video-generation-defaults.js";
export * from "./types/video-generation-settings.js";
export * from "./types/image-style-profile.js";
export * from "./types/professor-mari-workspace.js";
export * from "./types/achievement.js";
export * from "./types/conversation-call.js";
export * from "./types/noodle.js";
export * from "./types/spatial-context.js";
export * from "./types/capability-runtime.js";
export * from "./types/generation-integration.js";
export * from "./types/localization.js";
export * from "./types/personal-extension.js";
export * from "./types/home-feed.js";
export * from "./types/chat-insights.js";
export * from "./types/storage-health.js";

// Schemas
export * from "./schemas/multiplayer.schema.js";
export * from "./schemas/professor-mari-workspace.schema.js";
export * from "./schemas/game-routes.schema.js";
export * from "./schemas/combat-director.schema.js";
export * from "./schemas/chat.schema.js";
export * from "./schemas/chat-preset.schema.js";
export * from "./schemas/character.schema.js";
export * from "./schemas/persona.schema.js";
export * from "./schemas/persona-stats.schema.js";
export * from "./schemas/lorebook.schema.js";
export * from "./schemas/prompt.schema.js";
export * from "./schemas/connection.schema.js";
export * from "./schemas/connection-account.schema.js";
export * from "./schemas/agent.schema.js";
export * from "./schemas/custom-tool.schema.js";
export * from "./schemas/regex.schema.js";
export * from "./schemas/custom-emoji.schema.js";
export * from "./schemas/custom-sticker.schema.js";
export * from "./schemas/theme.schema.js";
export { MAX_USER_CSS_BYTES, utf8ByteLength } from "./schemas/css-size.js";
export * from "./schemas/app-settings.schema.js";
export * from "./schemas/impersonate-prompt-templates.schema.js";
export * from "./schemas/feature-settings.schema.js";
export * from "./schemas/push-notifications.schema.js";
export * from "./schemas/conversation-call.schema.js";
export * from "./schemas/noodle.schema.js";
export * from "./schemas/avatar-crop.schema.js";
export * from "./schemas/avatars.schema.js";
export * from "./schemas/spatial-context.schema.js";
export * from "./schemas/world-kit.schema.js";
export * from "./features/world/starter-kits.js";
export * from "./features/world/world-kit-prompt.js";
export * from "./schemas/world-brief.schema.js";
export * from "./features/world/compile.js";
export * from "./features/world/game-world.js";
export * from "./features/world/game-intro.js";
export * from "./features/world/people.js";
export * from "./features/world/history.js";
export * from "./features/world/ledger.js";
export * from "./features/world/engine.js";
export * from "./features/world/loot.js";
export * from "./features/world/kit-items.js";
export * from "./features/world/elements.js";
export * from "./features/world/battlefields.js";
export * from "./features/world/art-family.js";
export * from "./features/world/journal.js";
export * from "./features/world/atlas.js";
export * from "./features/world/overworld.js";
export * from "./features/world/climate.js";
export * from "./features/world/environment.js";
export * from "./features/world/town.js";
export * from "./features/world/interior.js";
export * from "./features/world/edges.js";
export * from "./features/world/place-maps.js";
export * from "./features/world/snapshot.js";
export * from "./features/world/tile-pack.js";
export * from "./features/world/creature-pack.js";
export * from "./features/world/board-pack.js";
export * from "./features/world/edits.js";
export * from "./features/world/battlefield-maps.js";
export * from "./features/world/share-files.js";
export * from "./features/world/experience-file.js";
export * from "./features/world/story.js";
export * from "./features/world/experience-people.js";
export * from "./features/world/experience-rulesets.js";
export * from "./features/world/dungeon-map.js";
export * from "./features/world/dungeon-spawns.js";
export * from "./features/world/site-plans.js";
export * from "./features/world/sites.js";
export * from "./features/world/spawns.js";
export * from "./features/world/overused-names.js";
export * from "./schemas/capability-package.schema.js";
export * from "./schemas/gm-verb-table.schema.js";
export * from "./schemas/ruleset.schema.js";
export * from "./schemas/personal-extension.schema.js";
export * from "./schemas/folder.schema.js";
export * from "./schemas/scene-analysis.schema.js";
export * from "./schemas/library-folder.schema.js";
export * from "./schemas/lorebook-enabled.schema.js";
export * from "./schemas/home-widget.schema.js";

// Constants
export * from "./constants/providers.js";
export * from "./constants/defaults.js";
export * from "./constants/chat-mode-agent-policy.js";
export * from "./constants/model-lists.js"; // also exports IMAGE_GENERATION_SOURCES
export * from "./constants/connection-balance.js";
export * from "./constants/generation-parameter-relevance.js";
export * from "./constants/agent-prompts.js";
export * from "./constants/agent-activation.js";
export * from "./constants/impersonate.js";
export * from "./constants/image-generation-defaults.js";
export * from "./constants/video-generation-defaults.js";
export * from "./constants/storage-migration-notice.js";
export * from "./constants/video-generation-settings.js";
export * from "./constants/image-style-profiles.js";
export * from "./constants/security.js";
export * from "./constants/stored-secrets.js";
export * from "./constants/game-assets.js";
export * from "./constants/game-storyboard-prompts.js";
export * from "./constants/game-storyboard-image-prompts.js";
export * from "./constants/game-video-prompts.js";
export * from "./constants/conversation-prompt.js";
export * from "./constants/image-captioning-prompt.js";
export * from "./constants/game-prompt.js";
export * from "./constants/game-rating-guidelines.js";
export * from "./constants/game-story-style.js";
export * from "./constants/achievements.js";
export * from "./constants/discovery-trails.js";
export * from "./constants/tracker-custom-field-icons.js";
export * from "./constants/stat-icons.js";
export * from "./constants/docs-languages.js";
export * from "./constants/mari-permissions-mode.js";
export * from "./constants/mari-runtime.js";
export * from "./constants/feature-model-connections.js";
export * from "./constants/settings-registry.js";

// Feature registries
export * from "./features/agents/agent-manifest.types.js";
export * from "./features/agents/storyboard-agent-settings.js";
export * from "./features/agents/tracker-portrait-rewrite-settings.js";
export * from "./features/agents/tracker-character-fields.js";
export * from "./features/agents/tracker-persona-fields.js";
export * from "./features/agents/tracker-wardrobe-settings.js";
export * from "./features/agents/writer-reference-settings.js";
export {
  BUILT_IN_AGENT_MANIFESTS,
  isBuiltInAgentHostManaged,
  isBuiltInAgentRuntimeDisabled,
} from "./features/agents/agent-registry.js";
export * from "./features/function-calls/tool-definitions.js";
export * from "./features/folder-packages/manifest-package.js";

// Turn-game framework (UNO and future turn-based games)
export * from "./features/turn-games/engine.types.js";
export {
  registerTurnGameEngine,
  resetTurnGameRegistry,
  getTurnGameEngine,
  listTurnGames,
  type TurnGameSummary,
} from "./features/turn-games/registry.js";

// Tactical (grid) combat for Game Mode (classic combat's alternative style)
export * from "./features/tactical-combat/index.js";

// Utils
export * from "./utils/macro-engine.js";
export * from "./utils/chat-variables.js";
export * from "./utils/lorebook-timing-changes.js";
export * from "./utils/onboarding.js";
export * from "./utils/ui-locales.js";
export * from "./utils/xml-wrapper.js";
export * from "./utils/scene-weather.js";
export * from "./utils/gallery-descriptions.js";
export * from "./utils/location-backgrounds.js";
export * from "./utils/music-score.js";
export * from "./utils/music-dj-folder.js";
export * from "./utils/game-inventory-stacks.js";
export * from "./utils/game-inventory-coins.js";
export * from "./utils/game-inventory-ops.js";
export * from "./utils/game-data-edit.js";
export * from "./utils/game-inventory-tags.js";
export * from "./utils/game-inventory-turns.js";
export * from "./utils/inventory-command-tag.js";
export * from "./utils/game-place-tag.js";
export * from "./utils/game-background-fallback.js";
export * from "./utils/agent-cost.js";
export * from "./utils/token-estimator.js";
export * from "./utils/character-token-estimator.js";
export * from "./utils/token-sort.js";
export * from "./utils/preset-section-tokens.js";
export * from "./utils/empty-response-reason.js";
export * from "./utils/proxy-error-reply.js";
export * from "./utils/diagnose-reply.js";
export * from "./utils/mari-review-session.js";
export * from "./utils/mari-change-receipt.js";
export * from "./utils/character-lookup-name.js";
export * from "./utils/regex-replacement.js";
export * from "./utils/skill-check-format.js";
export * from "./utils/skill-check-tag.js";
export * from "./utils/clock-command-tag.js";
export * from "./utils/sheet-command-tag.js";
export * from "./utils/agent-output.js";
export * from "./utils/generation-guide.js";
export * from "./utils/lorebook-keyword-matching.js";
export * from "./utils/lorebook-lint.js";
export * from "./utils/lorebook-prompt-order.js";
export * from "./utils/lorebook-bulk-edit.js";
export * from "./utils/lorebook-text-format.js";
export * from "./utils/regex-safety.js";
export * from "./utils/regex-scoping.js";
export * from "./utils/sillytavern-regex-export.js";
export * from "./utils/game-state-text.js";
export * from "./utils/custom-tracker-fields.js";
export * from "./utils/illustrator-generation-count.js";
export * from "./utils/tracker-field-locks.js";
export * from "./utils/chat-summary-entries.js";
export * from "./utils/chat-summary-prompt-settings.js";
export * from "./utils/chat-window-defaults.js";
export * from "./utils/translator-defaults.js";
export * from "./utils/authored-card.js";
export * from "./utils/import-tags.js";
export * from "./utils/card-fields.js";
export * from "./utils/chat-persona.js";
export * from "./utils/message-continuation.js";
export * from "./utils/scene-breaks.js";
export * from "./utils/quest-state.js";
export * from "./utils/quote-format.js";
export * from "./utils/image-prompt-compiler.js";
export * from "./utils/image-appearance.js";
export * from "./utils/comfy-workflow-check.js";
export * from "./utils/conversation-selfie-model.js";
export * from "./utils/chat-image-generation.js";
export * from "./utils/novelai.js";
export * from "./utils/game-art-style.js";
export * from "./utils/thinking-tags.js";
export * from "./utils/combat-icon.js";
export * from "./utils/rpg-stats.js";
export * from "./utils/lorebook-folder-tree.js";
export * from "./utils/folder-tree.js";
export * from "./utils/entity-ref.js";
export * from "./utils/character-description-split.js";
export * from "./utils/character-duplicates.js";
export * from "./utils/character-tag-edits.js";
export * from "./utils/greeting-image-bake.js";
export * from "./utils/card-greetings.js";
export * from "./utils/text-matching.js";
export * from "./utils/chat-search-query.js";
export * from "./utils/chat-stats.js";
export * from "./utils/english-text-check.js";
export * from "./utils/character-cast.js";
export * from "./utils/speaker-segments.js";
export * from "./utils/sprite-labels.js";
export * from "./utils/expression-keywords.js";
export * from "./utils/managed-generation-parameters.js";
export * from "./utils/conversation-presence.js";
export * from "./utils/conversation-schedule-links.js";
export * from "./utils/merged-avatar-roster.js";
export * from "./utils/avatar-crop.js";
export * from "./utils/avatar-humanoid-bones.js";
export * from "./utils/persona-normalization.js";
export * from "./utils/persona-flat-view.js";
export * from "./utils/noodle-mentions.js";
export * from "./utils/noodle-polls.js";
export * from "./utils/noodle-post-images.js";
export * from "./utils/noodler-onboarding.js";
export * from "./utils/noodle-interactions.js";
export * from "./utils/noodle-unseen.js";
export * from "./utils/spatial-context.js";
export * from "./utils/inventory-tracker-rows.js";
export * from "./utils/tracker-updates.js";
export * from "./utils/dice-branch.js";
export * from "./utils/dice-notation.js";
export * from "./utils/dice-placeholder.js";
export * from "./utils/dice-pool.js";

export {
  LEGACY_CHOICE_VALUE_ALIASES,
  matchChoiceValue,
  parseChoiceOptions,
  resolveChoiceVariableValue,
  type ChoiceOptionValue,
} from "./utils/preset-choices.js";

export * from "./features/combat-ai.js";
export * from "./features/marinara-classes.js";
export * from "./features/marinara-combat.js";
export * from "./features/marinara-ai.js";
export * from "./features/marinara-items.js";
export * from "./features/marinara-bestiary.js";
export * from "./features/marinara-bestiary-threat.js";
export * from "./features/marinara-party.js";
export * from "./features/marinara-loot.js";
export * from "./features/combat-director.js";
export * from "./features/combat-narration.js";

export * from "./features/combat-conditions.js";
export * from "./features/rulesets/builder-draft.js";
export * from "./features/rulesets/sheet-math.js";
export * from "./features/rulesets/symbol-dice-notation.js";
export * from "./features/rulesets/clocks.js";
export * from "./features/rulesets/live-state.js";
export * from "./features/rulesets/sheet-commands.js";
export * from "./features/rulesets/prepare.js";
export * from "./features/rulesets/sheet-prompt.js";
export * from "./features/rulesets/scaled-rows.js";
export * from "./features/rulesets/art-icons.js";
export * from "./features/rulesets/combat-bridge.js";
export * from "./features/rulesets/layers.js";
export * from "./features/rulesets/item-book.js";
export * from "./features/rulesets/plan-memo.js";
export * from "./features/rulesets/combat-styles.js";
export * from "./features/rulesets/item-fight.js";
export * from "./features/rulesets/check-effects.js";
export * from "./features/rulesets/package-file.js";
export * from "./features/rulesets/invented-items.js";
export * from "./features/rulesets/item-use.js";
export * from "./features/rulesets/loot.js";
export * from "./features/rulesets/market.js";
export * from "./features/rulesets/fake-spotting.js";
export * from "./features/rulesets/starting-gear.js";
export * from "./features/rulesets/material.js";
export * from "./features/rulesets/sheet-builder.js";
export * from "./features/ruleset-combat/index.js";

export * from "./constants/request-timeouts.js";

export * from "./utils/game-narration-text.js";
export * from "./utils/message-marks.js";
export * from "./utils/chat-branch-numbers.js";
export * from "./utils/character-card-updates.js";

export * from "./utils/game-tag-parser.js";
export * from "./utils/asset-tag-resolver.js";
export * from "./utils/game-widget-update.js";
export * from "./utils/gallery-tags.js";
export * from "./utils/chat-image-variants.js";
export * from "./utils/gallery-descriptions.js";

export * from "./utils/zod-input.js";
export * from "./utils/image-edit.js";
export * from "./schemas/sprite-catalog.js";
export * from "./schemas/package-documentation.schema.js";
