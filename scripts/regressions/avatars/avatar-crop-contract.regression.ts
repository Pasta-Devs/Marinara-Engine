// ─────────────────────────────────────────────────────────────
// Avatar crop contract regression
// ─────────────────────────────────────────────────────────────
// Guards the neutral shared avatar-crop contract:
//  - shared SourceRectAvatarCrop / LegacyAvatarCrop / AvatarCrop union exports
//  - avatarCropSchema strict request semantics (rejects extra keys + bad numerics)
//  - normalizeAvatarCrop tolerant stored parsing (both formats, null on malformed)
//  - Noodle request strictness + tolerant stored reads
//  - Noodle's stored crop parsing (both formats, null on an empty rect) and the style it produces
//  - parseCharacterDisplayData owning character crop normalization
//  - editor/widget output limited to SourceRectAvatarCrop
//  - rectangle frames fit a crop to their shape instead of dropping it
//  - removed alias names stay gone from packages and regression scripts
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { normalizeAvatarCrop } from "../../../packages/shared/src/utils/avatar-crop.js";
import { avatarCropSchema } from "../../../packages/shared/src/schemas/avatar-crop.schema.js";
import {
  noodleAccountProfileSettingsSchema,
  noodleAccountProfileUpdateSchema,
} from "../../../packages/shared/src/schemas/noodle.schema.js";
import {
  normalizeNoodleAccountSettings,
  parseNoodleAvatarCrop,
} from "../../../packages/server/src/services/storage/noodle.storage.js";
import {
  fitAvatarCropToAspect,
  getAvatarCropStyle,
  isLegacyAvatarCrop,
} from "../../../packages/client/src/lib/utils.js";
import { parseCharacterDisplayData } from "../../../packages/client/src/lib/character-display.js";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

// ── 1. Shared export surface (built .d.ts) ──
const typesDts = readFileSync(join(repoRoot, "packages/shared/dist/types/avatar-crop.d.ts"), "utf8");
assert.match(typesDts, /export interface SourceRectAvatarCrop/u, "shared must export SourceRectAvatarCrop");
assert.match(typesDts, /export interface LegacyAvatarCrop/u, "shared must export LegacyAvatarCrop");
assert.match(
  typesDts,
  /export type AvatarCrop = SourceRectAvatarCrop \| LegacyAvatarCrop/u,
  "shared AvatarCrop must be the neutral union of both shapes",
);
const schemaDts = readFileSync(join(repoRoot, "packages/shared/dist/schemas/avatar-crop.schema.d.ts"), "utf8");
assert.match(schemaDts, /export declare const avatarCropSchema/u, "shared must export avatarCropSchema");
const utilsDts = readFileSync(join(repoRoot, "packages/shared/dist/utils/avatar-crop.d.ts"), "utf8");
assert.match(utilsDts, /export declare function normalizeAvatarCrop/u, "shared must export normalizeAvatarCrop");
const indexDts = readFileSync(join(repoRoot, "packages/shared/dist/index.d.ts"), "utf8");
assert.match(indexDts, /types\/avatar-crop\.js/u, "shared barrel must re-export the crop types");
assert.match(indexDts, /schemas\/avatar-crop\.schema\.js/u, "shared barrel must re-export avatarCropSchema");
assert.match(indexDts, /utils\/avatar-crop\.js/u, "shared barrel must re-export normalizeAvatarCrop");

// ── 2. normalizeAvatarCrop — supported shapes ──
const currentCrop = { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 };
const toleranceCrop = { srcX: 0.001, srcY: 0.001, srcWidth: 1, srcHeight: 1 };
const legacyCrop = { zoom: 2, offsetX: -10, offsetY: 5, fullImage: true };
const legacyCropWithoutFullImage = { zoom: 1.5, offsetX: 2, offsetY: -3 };
for (const [input, expected] of [
  [currentCrop, currentCrop],
  ['{"srcX":0.25,"srcY":0.1,"srcWidth":0.5,"srcHeight":0.5}', currentCrop],
  [legacyCrop, legacyCrop],
  [legacyCropWithoutFullImage, legacyCropWithoutFullImage],
  ['{"zoom":1.5,"offsetX":2,"offsetY":-3}', legacyCropWithoutFullImage],
  [
    { zoom: 1.2, offsetX: 0, offsetY: 0, fullImage: false },
    { zoom: 1.2, offsetX: 0, offsetY: 0 },
  ],
] as const) {
  assert.deepEqual(normalizeAvatarCrop(input), expected);
}

// ── 3. normalizeAvatarCrop — malformed input returns null without throwing ──
const malformedCrops = [
  null,
  undefined,
  "",
  "not json",
  "{broken",
  "42",
  "null",
  42,
  true,
  [],
  "[]",
  {},
  { srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 },
  { srcX: 0, srcY: 0, srcWidth: 0.5, srcHeight: 0 },
  { srcX: -0.5, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: 0.9, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: 0, srcY: 0.9, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: "0.25", srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: NaN, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: Infinity, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
  { zoom: 0, offsetX: 0, offsetY: 0 },
  { zoom: -1, offsetX: 0, offsetY: 0 },
  { zoom: 1, offsetX: "0", offsetY: 0 },
  { zoom: Infinity, offsetX: 0, offsetY: 0 },
  { zoom: 1, offsetX: 0, offsetY: 0, fullImage: "yes" },
  { srcX: 0, srcY: 0, srcWidth: 0.5, srcHeight: 0.5, zoom: 1, offsetX: 0, offsetY: 0 },
];
for (const value of malformedCrops) {
  assert.equal(normalizeAvatarCrop(value), null, `malformed crop ${JSON.stringify(value)} must normalize to null`);
}
// ── 4. avatarCropSchema — strict request semantics ──
for (const crop of [currentCrop, toleranceCrop, legacyCrop]) {
  assert.deepEqual(avatarCropSchema.parse(crop), crop);
}
for (const crop of [
  { ...currentCrop, extra: 1 },
  { ...legacyCropWithoutFullImage, extra: 1 },
  { ...currentCrop, fullImage: true },
  { srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 },
  { zoom: 0, offsetX: 0, offsetY: 0 },
  { zoom: 1.5, offsetX: 0, offsetY: 0, fullImage: "yes" },
  { ...currentCrop, srcX: "0.25" },
  { ...currentCrop, srcX: NaN },
  { srcX: -2, srcY: 0, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: 0, srcY: -2, srcWidth: 0.5, srcHeight: 0.5 },
  { srcX: 0.9, srcY: 0, srcWidth: 0.2, srcHeight: 0.5 },
  { srcX: 0, srcY: 0.9, srcWidth: 0.5, srcHeight: 0.2 },
]) {
  assert.equal(avatarCropSchema.safeParse(crop).success, false, `schema must reject ${JSON.stringify(crop)}`);
}

// ── 5. Noodle request schemas use the strict shared crop schema ──
assert.equal(
  noodleAccountProfileSettingsSchema.safeParse({ avatarCrop: { srcX: -2, srcY: 3, srcWidth: 2, srcHeight: 4 } })
    .success,
  false,
  "Noodle requests must reject source rectangles outside normalized bounds",
);
assert.equal(
  noodleAccountProfileSettingsSchema.safeParse({
    avatarCrop: { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5, bogus: true },
  }).success,
  false,
  "Noodle requests must reject extra crop keys",
);
assert.equal(
  noodleAccountProfileSettingsSchema.safeParse({
    avatarCrop: { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 },
    extra: 1,
  }).success,
  false,
  "Noodle profile settings object itself must stay strict",
);
assert.equal(
  noodleAccountProfileUpdateSchema.safeParse({ profile: { avatarCrop: legacyCropWithoutFullImage } }).success,
  true,
  "Noodle profile update must accept a valid legacy crop",
);

// ── 6. Noodle tolerant stored reads (both formats, null on malformed) ──
for (const [input, expected] of [
  [currentCrop, currentCrop],
  [toleranceCrop, toleranceCrop],
  ['{"srcX":0.25,"srcY":0.1,"srcWidth":0.5,"srcHeight":0.5}', currentCrop],
  [legacyCrop, legacyCrop],
] as const) {
  assert.deepEqual(parseNoodleAvatarCrop(input), expected);
}
for (const value of [
  null,
  undefined,
  "",
  "garbage",
  "{broken",
  42,
  [],
  { srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 },
]) {
  assert.equal(parseNoodleAvatarCrop(value), null, "Noodle stored reads must fall back to null on malformed values");
}
assert.deepEqual(
  normalizeNoodleAccountSettings({ profile: { avatarCrop: currentCrop } }).profile.avatarCrop,
  currentCrop,
  "Noodle settings normalization must keep valid current stored crops",
);
assert.deepEqual(
  normalizeNoodleAccountSettings({ profile: { avatarCrop: legacyCrop } }).profile.avatarCrop,
  legacyCrop,
  "Noodle settings normalization must keep valid legacy stored crops",
);
for (const avatarCrop of [
  { srcX: -2, srcY: 3, srcWidth: 2, srcHeight: 4, extra: true },
  { srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 },
]) {
  assert.equal(
    "avatarCrop" in normalizeNoodleAccountSettings({ profile: { avatarCrop } }).profile,
    false,
    "Noodle settings normalization must omit malformed stored crops",
  );
}
assert.equal(
  normalizeNoodleAccountSettings({ profile: { avatarCrop: null } }).profile.avatarCrop,
  null,
  "Noodle settings normalization must preserve explicit null crops",
);

// ── 7. Rendering contract unchanged ──
assert.deepEqual(getAvatarCropStyle(currentCrop), {
  position: "absolute",
  width: "200%",
  height: "200%",
  left: "-50%",
  top: "-20%",
  maxWidth: "none",
  maxHeight: "none",
  objectFit: "fill",
});
assert.deepEqual(getAvatarCropStyle({ zoom: 2, offsetX: -10, offsetY: 5 }), {
  transform: "scale(2) translate(-10%, 5%)",
});
assert.equal(getAvatarCropStyle({ zoom: 1.5, offsetX: 2, offsetY: -3, fullImage: true }).objectFit, "contain");
assert.deepEqual(getAvatarCropStyle(null), {});
assert.deepEqual(getAvatarCropStyle(undefined), {});
assert.equal(isLegacyAvatarCrop({ zoom: 1.5, offsetX: 2, offsetY: -3 }), true);
assert.equal(isLegacyAvatarCrop({ srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 }), false);

// ── 7b. Rectangle frames fit a crop instead of dropping it ──
// Roleplay's rectangle avatars and Glued Side Panel are taller than wide. They showed the whole picture
// whatever the card's crop was; now the square crop grows to the frame's shape, from its top and
// within the picture, so nothing stretches.
const closeTo = (actual: number, expected: number, message: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: expected ${expected}, got ${actual}`);
const assertFitted = (
  crop: Parameters<typeof fitAvatarCropToAspect>[0],
  aspect: number,
  expected: { srcX: number; srcY: number; srcWidth: number; srcHeight: number },
  message: string,
) => {
  const fitted = fitAvatarCropToAspect(crop, aspect);
  assert.ok(fitted && !isLegacyAvatarCrop(fitted), `${message}: a current-format crop stays one`);
  for (const key of ["srcX", "srcY", "srcWidth", "srcHeight"] as const) {
    closeTo(fitted[key], expected[key], `${message} (${key})`);
  }
};
// A face on a 1000 × 2000 portrait: 500 px square, so half the width and a quarter of the height.
const portraitFace = { srcX: 0.25, srcY: 0.05, srcWidth: 0.5, srcHeight: 0.25 };
assertFitted(portraitFace, 6 / 11, { srcX: 0.25, srcY: 0.05, srcWidth: 0.5, srcHeight: 0.25 / (6 / 11) }, "panel");
assertFitted(
  portraitFace,
  2.75 / 3.5,
  { srcX: 0.25, srcY: 0.05, srcWidth: 0.5, srcHeight: 0.25 / (2.75 / 3.5) },
  "rectangles",
);
const panelStyle = getAvatarCropStyle(fitAvatarCropToAspect(portraitFace, 0.5));
assert.equal(panelStyle.width, "200%", "the frame is as wide as the face");
assert.equal(panelStyle.height, "200%", "the frame shows half the portrait's height, face first");
assert.equal(panelStyle.top, "-10%");
// Near the bottom the region moves up to stay inside the picture and still holds the crop.
assertFitted(
  { srcX: 0.25, srcY: 0.7, srcWidth: 0.5, srcHeight: 0.25 },
  0.5,
  { srcX: 0.25, srcY: 0.5, srcWidth: 0.5, srcHeight: 0.5 },
  "bottom",
);
// A picture too short for the shape gives the largest region of it, centered on the crop.
assertFitted(
  { srcX: 0, srcY: 0, srcWidth: 1, srcHeight: 1 },
  0.5,
  { srcX: 0.25, srcY: 0, srcWidth: 0.5, srcHeight: 1 },
  "short",
);
// A wide frame keeps the crop's height and shows more on both sides.
assertFitted(
  { srcX: 0.4, srcY: 0.4, srcWidth: 0.2, srcHeight: 0.2 },
  2,
  { srcX: 0.3, srcY: 0.4, srcWidth: 0.4, srcHeight: 0.2 },
  "wide",
);
assert.deepEqual(fitAvatarCropToAspect({ zoom: 2, offsetX: -10, offsetY: 5 }, 0.5), {
  zoom: 2,
  offsetX: -10,
  offsetY: 5,
});
assert.equal(fitAvatarCropToAspect(null, 0.5), null);
assert.equal(fitAvatarCropToAspect(undefined, 0.5), null);

// ── 8. parseCharacterDisplayData owns crop normalization ──
const display = parseCharacterDisplayData({
  data: JSON.stringify({
    name: "Aria",
    extensions: { avatarCrop: { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 } },
  }),
  comment: "  Title  ",
});
assert.equal(display.name, "Aria");
assert.equal(display.comment, "Title");
assert.deepEqual(display.avatarCrop, currentCrop, "display parsing must expose the normalized current crop");
assert.deepEqual(
  parseCharacterDisplayData({ data: { name: "B", extensions: { avatarCrop: { zoom: 1.5, offsetX: 2, offsetY: -3 } } } })
    .avatarCrop,
  { zoom: 1.5, offsetX: 2, offsetY: -3 },
  "display parsing must expose the normalized legacy crop",
);
assert.deepEqual(
  parseCharacterDisplayData({
    data: JSON.stringify({ name: "C", extensions: { avatarCrop: '{"zoom":1.2,"offsetX":0,"offsetY":0}' } }),
  }).avatarCrop,
  { zoom: 1.2, offsetX: 0, offsetY: 0 },
  "display parsing must normalize JSON-encoded crop strings",
);
assert.equal(parseCharacterDisplayData({ data: "not-json" }).avatarCrop, null);
assert.equal(parseCharacterDisplayData({ data: "{}" }).avatarCrop, null);
assert.equal(
  parseCharacterDisplayData({ data: JSON.stringify({ name: "D", extensions: { avatarCrop: "broken" } }) }).avatarCrop,
  null,
  "display parsing must drop malformed crops without throwing",
);
assert.equal(parseCharacterDisplayData({ data: { name: "E", extensions: "nope" } }).avatarCrop, null);
assert.equal(
  parseCharacterDisplayData({
    data: JSON.stringify({ name: "F", extensions: { avatarCrop: { srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 } } }),
  }).name,
  "F",
  "a malformed crop must not prevent the display fields from parsing",
);

// ── 9. Widget/editors emit SourceRectAvatarCrop ──
// The stage reads and writes the crop; the widget and the card editors' picture band put it on screen.
const stageSource = readFileSync(join(repoRoot, "packages/client/src/components/ui/AvatarCropStage.tsx"), "utf8");
assert.match(
  stageSource,
  /onChange: \(next: SourceRectAvatarCrop\) => void/u,
  "AvatarCropStage must emit SourceRectAvatarCrop",
);
assert.match(
  stageSource,
  /const previewCrop: SourceRectAvatarCrop \| null/u,
  "AvatarCropStage preview must be typed as SourceRectAvatarCrop",
);

// Both editors render the one Basics section (cards/CardMetadataSection.tsx), which writes the crop to the card's
// `extensions.avatarCrop` through the editor's setter; the shared picture band hands the change to its crop tool.
const metadataSectionSource = readFileSync(
  join(repoRoot, "packages/client/src/components/cards/CardMetadataSection.tsx"),
  "utf8",
);
for (const [path, pattern] of [
  ["components/characters/use-character-card-actions.tsx", /<CardMetadataSection\b/u],
  ["components/personas/use-persona-card-actions.tsx", /<CardMetadataSection\b/u],
  ["components/cards/CardPictureBand.tsx", /<AvatarCropTool\b[^>]*onChange=\{onCropChange\}/u],
] as const) {
  assert.match(readFileSync(join(repoRoot, "packages/client/src", path), "utf8"), pattern);
}

// ── 9b. Persona crop interaction follows the editor's live mutation-busy state ──
// The card editor screen (the spine both libraries share) and the persona's handlers (#10015).
const personaEditorSource = ["cards/CardEditorScreen.tsx", "personas/use-persona-card-actions.tsx"]
  .map((name) => readFileSync(join(repoRoot, "packages/client/src/components", name), "utf8"))
  .join("\n");
assert.match(
  personaEditorSource,
  /const writeLock = useCardWriteLock\(id\);/u,
  "the card editor screen must own the card's one write lock",
);
assert.match(
  personaEditorSource,
  // Scoped to the Basics section's avatar prop: the gallery's own avatarControl passes the same busy state.
  /<CardMetadataSection\b(?:(?!<[A-Z])[\s\S])*?\bavatar=\{\{(?:(?!<[A-Z]|\}\})[\s\S])*?\bbusy: writeLock\.busy,/u,
  "PersonaEditor must pass its live mutation state to the metadata crop owner",
);
assert.match(
  metadataSectionSource,
  /<fieldset\b(?=[^>]*disabled=\{avatar\.busy\})[^>]*>(?:(?!<\/fieldset>)[\s\S])*?<CardPictureBand\b/u,
  "the crop fieldset must be disabled by the passed mutation state",
);
assert.match(
  metadataSectionSource,
  /onCropChange=\{\(next\) => \{\s*if \(avatar\.busy\) return;\s*updateExtension\("avatarCrop", next\);/u,
  "the crop change handler must reject writes while a mutation is busy",
);

// ── 10. Drawer/wizard reuse decoded crop boundaries ──
// Chat Settings' sections live beside the drawer, so these checks read the drawer, every section and the
// Roleplay/Game Agents code that lists Expression Engine sprite owners.
const chatSettingsDir = join(repoRoot, "packages/client/src/features/chat-settings");
const drawerSource = [
  join(chatSettingsDir, "ChatSettingsDrawer.tsx"),
  join(chatSettingsDir, "agents/RoleplayAgentsSection.tsx"),
  join(chatSettingsDir, "agents/GameAgentsSection.tsx"),
  join(chatSettingsDir, "agents/agents-section-parts.tsx"),
  join(chatSettingsDir, "agents/agent-settings-renderers.tsx"),
  ...readdirSync(join(chatSettingsDir, "sections")).map((name) => join(chatSettingsDir, "sections", name)),
]
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
// The wizards pick through the shared CharacterSelect list, so its rows carry the decoded crops.
const wizardSource = readFileSync(
  join(repoRoot, "packages/client/src/components/characters/CharacterPickerList.tsx"),
  "utf8",
);
assert.doesNotMatch(drawerSource, /charAvatarCrop/u);
assert.match(drawerSource, /getCharacterInfo\([^)]*\)\.avatarCrop/u);
assert.match(wizardSource, /crop=\{data\.avatarCrop\}/u);
// Drawer and wizard avatars now hand the decoded crop to the one shared Avatar, which applies it.
assert.match(drawerSource, /crop=\{persona\.avatarCrop\}/u, "Drawer persona pickers must render decoded crops");
// The shared Avatar applies the crop to its picture, never to the frame: render one and read the markup.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { Avatar } = (await import("../../../packages/client/src/components/ui/Avatar.js")) as {
  Avatar: (props: Record<string, unknown>) => unknown;
};
const croppedAvatar = renderToStaticMarkup(
  React.createElement(Avatar, {
    src: "/api/avatars/cropped.png",
    alt: "Cropped",
    crop: { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 },
  }),
);
const croppedImg = /<img\b[^>]*>/u.exec(croppedAvatar)?.[0] ?? "";
assert.match(
  croppedImg,
  /style="[^"]*position:absolute[^"]*width:200%[^"]*height:200%[^"]*left:-50%[^"]*top:-20%[^"]*"/u,
  "The shared Avatar must apply the saved crop to its image",
);
assert.doesNotMatch(
  croppedAvatar.slice(0, croppedAvatar.indexOf("<img")),
  /style=|200%/u,
  "the crop must not move onto the frame",
);
assert.doesNotMatch(drawerSource, /avatarCrop: isPersona \? null/u, "Drawer must not discard persona crops");
assert.match(wizardSource, /crop=\{persona\.avatarCrop\}/u, "Wizard persona pickers must render decoded crops");

// ── 11. Removed names stay gone from packages and regression scripts ──
function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectSourceFiles(full));
    else if (/\.(?:[jt]sx?)$/u.test(entry.name)) results.push(full);
  }
  return results;
}
const sourceFiles: string[] = [];
for (const pkg of readdirSync(join(repoRoot, "packages"), { withFileTypes: true })) {
  if (!pkg.isDirectory()) continue;
  const srcDir = join(repoRoot, "packages", pkg.name, "src");
  if (existsSync(srcDir)) sourceFiles.push(...collectSourceFiles(srcDir));
}
sourceFiles.push(...collectSourceFiles(join(repoRoot, "scripts", "regressions")));
// This regression itself must name the banned identifiers to ban them, so the
// running file is exempt from the scan; every other package/script source is not.
const thisFile = fileURLToPath(import.meta.url);
const avatarCropTypesFile = join(repoRoot, "packages", "shared", "src", "types", "avatar-crop.ts");
const removedNames = [
  "PersonaAvatarCrop",
  "LegacyPersonaAvatarCrop",
  "type NoodleAvatarCrop =",
  "export type NoodleAvatarCrop",
  "AvatarCropValue",
  "parseAvatarCropJson",
  "AvatarCrop | LegacyAvatarCrop",
  "LegacyAvatarCrop | AvatarCrop",
];
const offenders: string[] = [];
for (const file of sourceFiles) {
  if (file === thisFile) continue;
  const source = readFileSync(file, "utf8");
  for (const name of removedNames) {
    if (
      file === avatarCropTypesFile &&
      (name === "AvatarCrop | LegacyAvatarCrop" || name === "LegacyAvatarCrop | AvatarCrop")
    ) {
      continue;
    }
    if (source.includes(name)) offenders.push(`${file}: ${name}`);
  }
}
assert.deepEqual(
  offenders,
  [],
  "Removed avatar-crop aliases and explicit current-or-legacy unions must not remain in packages or regression scripts",
);

const noodleAvatarCrop = parseNoodleAvatarCrop(
  JSON.stringify({ srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 }),
);
assert.deepEqual(noodleAvatarCrop, { srcX: 0.25, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 });
assert.equal(getAvatarCropStyle(noodleAvatarCrop).width, "200%");
assert.deepEqual(parseNoodleAvatarCrop({ zoom: 2, offsetX: -10, offsetY: 5, fullImage: true }), {
  zoom: 2,
  offsetX: -10,
  offsetY: 5,
  fullImage: true,
});
assert.equal(parseNoodleAvatarCrop({ srcX: 0, srcY: 0, srcWidth: 0, srcHeight: 0 }), null);

process.stdout.write("Avatar crop contract regression passed.\n");
