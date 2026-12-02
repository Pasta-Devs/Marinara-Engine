// Game mode's own SFW rating text reads as safe for work, like the chat preset's: no claim about the players'
// age, no charged proximity or touching, affection kept to hand-holding, hugs and kisses, and sex fades to
// black. A game that stored the old wording word for word follows the new text rather than keeping it as the
// player's own; a text the player really wrote is kept.
import assert from "node:assert/strict";
import {
  DEFAULT_GAME_NSFW_RATING_GUIDELINES,
  DEFAULT_GAME_SFW_RATING_GUIDELINES,
  defaultGameRatingGuidelines,
  isBuiltInGameRatingText,
  resolveGameRatingGuidelines,
  storedGameRatingGuidelines,
} from "../../../packages/shared/src/constants/game-rating-guidelines.js";

const OLD_SFW = `This is mature fiction for adult players, rated SFW. Profanity, dark themes, danger, and death are allowed; explicit sex is not:
- Romance, flirtation, longing, jealousy, possessiveness, tenderness, handholding, charged proximity, touches, kisses, and embraces are allowed. Do not refuse or over-explain ordinary affection; read willingness from context, then portray the emotional reaction.
- Sexual content fades to black and resumes in the aftermath. Treat boundaries as part of characterization and scene dynamics, not as repeated disclaimers.
- Violence may be serious and consequential, but not gory or gratuitous. Injury, death, intimidation, cruelty, exploitation, addiction, trauma, corruption, betrayal, and moral compromise may be central to the story when they fit.
- Profanity, menace, fear, grief, ugly motives, and uncomfortable choices are allowed. Keep stakes, fallout, and character behavior real; do not soften danger or rush to reassure the player.`;

const variants = [
  DEFAULT_GAME_SFW_RATING_GUIDELINES,
  defaultGameRatingGuidelines("sfw", { violence: "mild" }),
  defaultGameRatingGuidelines("sfw", { violence: "graphic" }),
  defaultGameRatingGuidelines("sfw", { storyStyle: "gentle" }),
];
for (const text of variants) {
  for (const forbidden of [/adult/i, /mature/i, /do not sanitize/i, /grop/i, /charged proximity/i, /touches/i]) {
    assert.doesNotMatch(text, forbidden, `SFW game text must not contain ${forbidden}`);
  }
  assert.match(text, /safe-for-work/i);
  assert.match(text, /fade to black/i);
  assert.match(text, /hand-holding, hugs, and kisses/i);
}
assert.match(DEFAULT_GAME_SFW_RATING_GUIDELINES, /not gory/i);
assert.match(DEFAULT_GAME_NSFW_RATING_GUIDELINES, /^Anything goes in this mature NSFW fiction\./, "NSFW unchanged");

// The old default, stored word for word, is the built-in text: the game reads the new one, and saving it stores null.
assert.equal(isBuiltInGameRatingText(OLD_SFW, "sfw"), true);
assert.equal(
  resolveGameRatingGuidelines({ rating: "sfw", ratingGuidelines: OLD_SFW }),
  DEFAULT_GAME_SFW_RATING_GUIDELINES,
);
assert.equal(storedGameRatingGuidelines(OLD_SFW, "sfw"), null);
assert.equal(storedGameRatingGuidelines(DEFAULT_GAME_SFW_RATING_GUIDELINES, "sfw"), null);

// The old mild-violence variant too.
const OLD_MILD_INTRO = "This is fiction for adult players, rated SFW: explicit sex is not part of it.";
const oldMild = defaultGameRatingGuidelines("sfw", { violence: "mild" })
  .replace("This is a safe-for-work story: explicit sexual content is not part of it.", OLD_MILD_INTRO)
  .replace(
    /^- Romance, flirtation, affection.*$/mu,
    "- Romance, flirtation, longing, jealousy, tenderness, handholding, charged proximity, touches, kisses, and embraces are allowed. Do not refuse or over-explain ordinary affection; read willingness from context, then portray the emotional reaction.",
  )
  .replace(/^- Sex is never shown.*$/mu, "- Sexual content fades to black and resumes in the aftermath.")
  .replace(/^- Menace, fear, grief/mu, "- Profanity, menace, fear, grief");
assert.equal(isBuiltInGameRatingText(oldMild, "sfw", { violence: "mild" }), true);

// The old text is not built in for NSFW, and a player's own text stays theirs.
assert.equal(isBuiltInGameRatingText(OLD_SFW, "nsfw"), false);
const own = "Keep it cosy. No blood.";
assert.equal(resolveGameRatingGuidelines({ rating: "sfw", ratingGuidelines: own }), own);
assert.equal(storedGameRatingGuidelines(own, "sfw"), own);

console.log("game SFW rating text: ok");
