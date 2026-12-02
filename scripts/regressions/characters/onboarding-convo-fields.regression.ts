// #10001: the Conversation prompt resolves a card's Convo tab fields (About me and
// the Conversation behavior) like its Card tab fields. A character question used
// only there has to be read, asked, and not flagged as unused.
import assert from "node:assert/strict";
import {
  getRelevantCardVariables,
  readCardOnboarding,
  readConvoBehaviorInstruction,
  validateOnboarding,
} from "../../../packages/shared/src/utils/onboarding.js";
import { resolveMacros } from "../../../packages/shared/src/utils/macro-engine.js";

const question = (variableName: string) => ({
  id: variableName,
  variableName,
  question: `Pick ${variableName}`,
  options: [],
  allowCustom: false,
  multiSelect: false,
  separator: ", ",
});

const card = {
  name: "Raven",
  description: "A quiet witch.",
  extensions: {
    aboutMe: "texting {{bond}} at 3am again",
    convoBehavior: { instruction: "Call them {{nickname}}.", insertionStrategy: "constant_after" },
    onboarding: {
      enabled: true,
      variables: [],
      cardVariables: [question("bond"), question("nickname"), question("unused")],
      fields: {},
    },
  },
};

const read = readCardOnboarding(card);
assert.ok(read, "the card reads");
assert.equal(read.cardFields.aboutMe, "texting {{bond}} at 3am again", "About me is read from extensions");
assert.equal(read.cardFields.convoBehavior, "Call them {{nickname}}.", "the behavior instruction is read");

const asked = getRelevantCardVariables(read.onboarding, read.cardFields, Object.create(null)).map(
  (variable) => variable.variableName,
);
assert.deepEqual(asked, ["bond", "nickname"], "questions used only in the Convo tab are asked");

const unused = validateOnboarding(read.onboarding, read.cardFields)
  .filter((issue) => issue.code === "unused")
  .map((issue) => ("name" in issue ? issue.name : ""));
assert.ok(!unused.includes("bond") && !unused.includes("nickname"), "Convo tab uses are not flagged unused");

assert.equal(readConvoBehaviorInstruction(undefined), undefined);
assert.equal(readConvoBehaviorInstruction("text"), undefined, "a non-object behavior is not read");
assert.equal(readConvoBehaviorInstruction({ instruction: 3 }), undefined);

// The "macro" behavior strategy places the raw instruction through {{convo_behavior}};
// the saved answer must still resolve there (the other strategies resolve in buildConversationProfileBlocks).
assert.equal(
  resolveMacros("{{convo_behavior}}", {
    user: "Ylli",
    char: "Raven",
    characters: ["Raven"],
    localVariables: { nickname: "Captain" },
    convoFields: { convoBehavior: "Call them {{nickname}}." },
  }),
  "Call them Captain.",
  "a saved answer resolves inside {{convo_behavior}}",
);

console.log("onboarding-convo-fields: all assertions passed");
