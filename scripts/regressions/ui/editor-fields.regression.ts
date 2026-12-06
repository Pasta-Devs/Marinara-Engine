// Text fields in editors: the expanded macro editor initialises and focuses only when it opens, and the Assistant
// Prefill placeholder shows a literal <thinking> without an indent. Reads component source; replacing these needs
// browser tests.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveActiveEditorSection } from "../../../packages/client/src/hooks/use-editor-sections.js";

const macroTextareaSource = readFileSync(
  new URL("../../../packages/client/src/components/ui/MacroTextarea.tsx", import.meta.url),
  "utf8",
);
assert.match(
  macroTextareaSource,
  /const valueRef = useRef\(value\);[\s\S]{0,500}\}, \[open\]\);/u,
  "Expanded macro editors must only initialize and focus when opened, not after every parent value update",
);
const generationParametersEditorSource = readFileSync(
  new URL("../../../packages/client/src/components/ui/GenerationParametersEditor.tsx", import.meta.url),
  "utf8",
);
assert.match(
  generationParametersEditorSource,
  /placeholder=\{localizeUi\("ui\.ui\.generationparametersfields\.thinking", \{\s*value1: "<",\s*value2: ">",\s*\}\)\.trimStart\(\)\}/u,
  "Assistant Prefill must render literal angle brackets without unbalanced localization markup",
);
assert.match(generationParametersEditorSource, /placeholder:\[text-indent:0\]/u);

// Continuous editor scroll-spy resolves the visible section across desktop and mobile viewport heights.
{
  const sections = [
    { id: "metadata", top: 100 },
    { id: "card", top: 620 },
    { id: "appearance", top: 1300 },
    { id: "details", top: 1900 },
  ] as const;

  assert.equal(resolveActiveEditorSection([], 80, 0, 600, 2400), null, "empty section list resolves to null");
  assert.equal(
    resolveActiveEditorSection(sections, 80, 0, 600, 2400),
    "metadata",
    "at the top of the editor, the first section is active",
  );
  assert.equal(
    resolveActiveEditorSection(
      [
        { id: "metadata", top: -480 },
        { id: "card", top: 40 },
        { id: "appearance", top: 720 },
        { id: "details", top: 1320 },
      ],
      80,
      580,
      600,
      2400,
    ),
    "card",
    "scrolling past a section header advances the active section",
  );
  assert.equal(
    resolveActiveEditorSection(
      [
        { id: "metadata", top: -1700 },
        { id: "card", top: -1180 },
        { id: "appearance", top: -500 },
        { id: "details", top: 320 },
      ],
      80,
      1800,
      600,
      2400,
    ),
    "details",
    "reaching the bottom of the scroll container activates the final section even if it is short",
  );
}
