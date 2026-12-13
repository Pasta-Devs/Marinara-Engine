import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildInlineNameColorMap,
  buildSpeakerColorMap,
  nameColorStyle,
  resolvePersonaInlineNames,
  speakerTagColor,
} from "../../../packages/client/src/lib/inline-name-colors.ts";

const kate = { name: "Kate", convoDisplayName: "Katie", nameAliases: ["Kitty", "  "], nameColor: "#ff0000" };
const persona = { name: "Clark", convoDisplayName: "CK", nameAliases: ["Kal-El", "Mr. Kent"], nameColor: "#0000ff" };

const entries = (map: Map<string, string> | null) => (map ? Object.fromEntries(map) : null);

// Characters only: unchanged from before the persona switch.
assert.deepEqual(
  entries(buildInlineNameColorMap({ characters: [kate], persona, colorCharacters: true, colorPersona: false })),
  {
    kate: "#ff0000",
    katie: "#ff0000",
    kitty: "#ff0000",
  },
);

// Persona on: its name, display name and other names, lowercased and trimmed.
assert.deepEqual(
  entries(buildInlineNameColorMap({ characters: [kate], persona, colorCharacters: true, colorPersona: true })),
  {
    kate: "#ff0000",
    katie: "#ff0000",
    kitty: "#ff0000",
    clark: "#0000ff",
    ck: "#0000ff",
    "kal-el": "#0000ff",
    "mr. kent": "#0000ff",
  },
);

// Persona alone (character coloring off) still colors the persona.
assert.deepEqual(
  entries(buildInlineNameColorMap({ characters: [kate], persona, colorCharacters: false, colorPersona: true })),
  {
    clark: "#0000ff",
    ck: "#0000ff",
    "kal-el": "#0000ff",
    "mr. kent": "#0000ff",
  },
);

// A character with the same name wins, even when character coloring is off or it has no color.
const clashing = { ...persona, nameAliases: ["kitty", "Kal-El"] };
assert.equal(
  buildInlineNameColorMap({ characters: [kate], persona: clashing, colorCharacters: true, colorPersona: true })?.get(
    "kitty",
  ),
  "#ff0000",
);
assert.equal(
  buildInlineNameColorMap({ characters: [kate], persona: clashing, colorCharacters: false, colorPersona: true })?.has(
    "kitty",
  ),
  false,
);
assert.equal(
  buildInlineNameColorMap({ characters: [{ name: "Clark" }], persona, colorCharacters: true, colorPersona: true })?.has(
    "clark",
  ),
  false,
);

// No persona, a persona without a name color, or both switches off: nothing for the persona.
assert.equal(
  buildInlineNameColorMap({ characters: [], persona: null, colorCharacters: true, colorPersona: true }),
  null,
);
assert.equal(
  buildInlineNameColorMap({
    characters: [],
    persona: { ...persona, nameColor: "" },
    colorCharacters: true,
    colorPersona: true,
  }),
  null,
);
assert.equal(
  buildInlineNameColorMap({ characters: [kate], persona, colorCharacters: false, colorPersona: false }),
  null,
);

// toColor flattens every color it paints.
assert.deepEqual(
  [
    ...new Set(
      buildInlineNameColorMap({
        characters: [kate],
        persona,
        colorCharacters: true,
        colorPersona: true,
        toColor: () => "#111",
      })!.values(),
    ),
  ],
  ["#111"],
);

// #10593: a speaker tag takes the dialogue color of any name the card goes by, in any case.
const gon = { name: "Gon Freecss", nameAliases: ["Gon"], dialogueColor: "#00aa00" };
const killua = { name: "Killua Zoldyck", convoDisplayName: "Kil", dialogueColor: "#aaaaff" };
const speakerMap = buildSpeakerColorMap([gon, killua], { name: "Gon", dialogueColor: "#ff00ff" });
assert.equal(speakerTagColor(speakerMap, "Gon Freecss"), "#00aa00");
assert.equal(speakerTagColor(speakerMap, "Gon"), "#00aa00", "an other name matches, and the character keeps it");
assert.equal(speakerTagColor(speakerMap, " gon "), "#00aa00", "case and spacing do not matter");
assert.equal(speakerTagColor(speakerMap, "Kil"), "#aaaaff", "the conversation display name matches");
assert.equal(speakerTagColor(speakerMap, "Leorio"), undefined);
assert.equal(buildSpeakerColorMap([{ name: "Leorio" }]), undefined, "no dialogue colors, no map");
// A character without a dialogue color still keeps its names from the persona's other names.
const plainGon = buildSpeakerColorMap([{ name: "Gon" }, killua], {
  name: "Mari",
  nameAliases: ["Gon"],
  dialogueColor: "#ff00ff",
});
assert.equal(speakerTagColor(plainGon, "Gon"), undefined);
assert.equal(speakerTagColor(plainGon, "Mari"), "#ff00ff");

// The persona switch: its own value when set, otherwise whatever the character switch resolved to.
assert.equal(resolvePersonaInlineNames(undefined, true), true);
assert.equal(resolvePersonaInlineNames(undefined, false), false);
assert.equal(resolvePersonaInlineNames(false, true), false);
assert.equal(resolvePersonaInlineNames(true, false), true);
assert.equal(resolvePersonaInlineNames("yes", false), false);

// A speaker name's style, shared by Conversation messages and Game narration: a plain color as it is, a gradient
// painted through the text, and nothing without a color.
assert.equal(nameColorStyle(undefined), undefined);
assert.equal(nameColorStyle(""), undefined);
assert.deepEqual(nameColorStyle("#ff0000"), { color: "#ff0000" });
assert.deepEqual(nameColorStyle("linear-gradient(90deg, #f00, #00f)"), {
  backgroundImage: "linear-gradient(90deg, #f00, #00f)",
  backgroundRepeat: "no-repeat",
  backgroundSize: "100% 100%",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  backgroundClip: "text",
  color: "transparent",
  display: "inline-block",
});

// Wiring: both the message renderer and the settings switch resolve the persona setting the same way.
for (const file of ["components/chat/ChatMessage.tsx", "features/chat-settings/ChatSettingsDrawer.tsx"]) {
  const source = readFileSync(new URL("../../../packages/client/src/" + file, import.meta.url), "utf8");
  assert.match(source, /resolvePersonaInlineNames\(/, file);
}
const chatMessage = readFileSync(
  new URL("../../../packages/client/src/components/chat/ChatMessage.tsx", import.meta.url),
  "utf8",
);
assert.match(chatMessage, /buildInlineNameColorMap\(\{[\s\S]*?persona: personaInfo,/);

console.log("inline-name-colors regression passed");
