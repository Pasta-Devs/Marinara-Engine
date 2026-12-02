import assert from "node:assert/strict";
import { matchesAllCardSearchTags, parseCardTagSearchTerms } from "../../../packages/shared/src/utils/text-matching.js";
import {
  formatCardLibraryMeta,
  getCardLibrarySummary,
  matchesCardLibrarySearch,
  parseCardLibrarySearchQuery,
} from "../../../packages/client/src/lib/card-library-search.js";
import {
  characterMatchesSearch,
  formatCharacterNameWithTitle,
  parseCharacterDisplayData,
} from "../../../packages/client/src/lib/character-display.js";

const characterLibrarySearchDocument = {
  name: "Il Dottore",
  title: "Modern AU version",
  meta: formatCardLibraryMeta("Pasta Devs", "3.0"),
  summary: getCardLibrarySummary(["A meticulous creator note.", "A Fatui researcher."]),
  creatorNotes: "A hidden character provenance note.",
  tags: ["scientist", "villain"],
  sections: [
    { content: "A Fatui researcher." },
    { content: "Clinical and exacting." },
    { content: "A laboratory in Snezhnaya." },
    { content: "You are late." },
  ],
};

assert.equal(matchesCardLibrarySearch(characterLibrarySearchDocument, parseCardLibrarySearchQuery("pasta devs")), true);
assert.equal(matchesCardLibrarySearch(characterLibrarySearchDocument, parseCardLibrarySearchQuery("snezhnaya")), true);
assert.equal(
  matchesCardLibrarySearch(characterLibrarySearchDocument, parseCardLibrarySearchQuery("character provenance")),
  true,
  "creator notes remain searchable when another summary is displayed",
);
assert.equal(
  matchesCardLibrarySearch(characterLibrarySearchDocument, parseCardLibrarySearchQuery("-tag:villain dottore")),
  false,
);

const personaLibrarySearchDocument = {
  name: "Mari",
  title: "Research partner",
  meta: formatCardLibraryMeta("SpicyMarinara", "2.0"),
  summary: getCardLibrarySummary(["A precise persona card.", "An AI engineer."]),
  creatorNotes: "A hidden persona provenance note.",
  tags: ["engineer"],
  sections: [
    { content: "An AI engineer." },
    { content: "Curious and formidable." },
    { content: "Working beside Dottore." },
    { content: "A shared laboratory history." },
    { content: "White coat and crimson accents." },
  ],
};

assert.equal(
  matchesCardLibrarySearch(personaLibrarySearchDocument, parseCardLibrarySearchQuery("spicymarinara")),
  true,
);
assert.equal(matchesCardLibrarySearch(personaLibrarySearchDocument, parseCardLibrarySearchQuery("formidable")), true);
assert.equal(
  matchesCardLibrarySearch(personaLibrarySearchDocument, parseCardLibrarySearchQuery("persona provenance")),
  true,
  "persona creator notes remain searchable beside an explicit summary",
);
assert.equal(
  matchesCardLibrarySearch(personaLibrarySearchDocument, parseCardLibrarySearchQuery("precise persona card")),
  true,
  "the explicit summary remains searchable too",
);

const taggedDocument = { name: "Il Dottore", tags: ["male", "Genshin", "Modern AU", "fatui, harbinger"] };
for (const query of [
  "male genshin",
  "genshin,male",
  "ＭＡＬＥ Genshin",
  "male，genshin",
  "male ＂Modern AU＂",
  'male "Modern AU"',
  'male "fatui, harbinger"',
]) {
  assert.equal(matchesCardLibrarySearch(taggedDocument, parseCardLibrarySearchQuery(query)), true, query);
}
for (const query of ["male romance", "female genshin", ",,,", "-male genshin", "genshin -tag:male"]) {
  assert.equal(matchesCardLibrarySearch(taggedDocument, parseCardLibrarySearchQuery(query)), false, query);
}
assert.equal(
  matchesCardLibrarySearch({ tags: ["female", "genshin"] }, parseCardLibrarySearchQuery("male genshin")),
  false,
  "AND tags use exact membership, not substrings",
);
assert.equal(matchesCardLibrarySearch(taggedDocument, parseCardLibrarySearchQuery("Il Dottore")), true);
assert.equal(matchesCardLibrarySearch(taggedDocument, parseCardLibrarySearchQuery("modern au")), true);
assert.deepEqual(parseCardTagSearchTerms('male, MALE "Modern AU"'), ["male", "modern au"]);
assert.deepEqual(parseCardTagSearchTerms("male，genshin"), ["male", "genshin"]);
assert.deepEqual(parseCardTagSearchTerms("male ＂Modern AU＂"), ["male", "modern au"]);
assert.equal(matchesAllCardSearchTags(["male"], []), false, "empty terms do not match every card");
assert.equal(matchesAllCardSearchTags([null, 12, "Male"], ["male"]), true);
assert.equal(matchesAllCardSearchTags("male", ["male"]), false);

// #9040: other names match like the name, in any case and in part.
const aliasedLibrarySearchDocument = { name: "Clark Kent", aliases: ["Kal-El", "Superman"], tags: [] };
assert.equal(matchesCardLibrarySearch(aliasedLibrarySearchDocument, parseCardLibrarySearchQuery("kal-el")), true);
assert.equal(matchesCardLibrarySearch(aliasedLibrarySearchDocument, parseCardLibrarySearchQuery("SUPER")), true);
assert.equal(
  matchesCardLibrarySearch({ ...aliasedLibrarySearchDocument, aliases: [] }, parseCardLibrarySearchQuery("kal-el")),
  false,
);

const searchableCharacter = parseCharacterDisplayData({
  data: JSON.stringify({
    name: "Il Dottore",
    description: "A Fatui researcher from Snezhnaya.",
    creator: "Pasta Devs",
    tags: ["scientist", "villain"],
  }),
  comment: "Modern AU version",
});
assert.equal(characterMatchesSearch(searchableCharacter, "scientist"), true);
assert.equal(characterMatchesSearch(searchableCharacter, "modern au"), true);
assert.equal(characterMatchesSearch(searchableCharacter, "snezhnaya"), true);
assert.equal(characterMatchesSearch(searchableCharacter, "friendly bard"), false);
// A light list row (useCharacterListRows) has the catalog summary and no description; it still matches.
const summaryRowCharacter = parseCharacterDisplayData({
  data: { name: "Il Dottore", summary: "A Fatui researcher from Snezhnaya.", tags: [] },
  comment: "",
});
assert.equal(characterMatchesSearch(summaryRowCharacter, "snezhnaya"), true);
assert.equal(characterMatchesSearch(summaryRowCharacter, "friendly bard"), false);

// #10085: one-line lists (the lorebook entry's character filter chips) tell same-named cards apart by title.
assert.equal(formatCharacterNameWithTitle(searchableCharacter), "Il Dottore - Modern AU version");
assert.equal(formatCharacterNameWithTitle({ name: "Faust", comment: "  Doctor  " }), "Faust - Doctor");
assert.equal(formatCharacterNameWithTitle(summaryRowCharacter), "Il Dottore");
assert.equal(formatCharacterNameWithTitle({ name: "Faust", comment: "   " }), "Faust");
assert.equal(formatCharacterNameWithTitle({ name: "Faust" }), "Faust");

console.info("Card library search regression checks passed.");
