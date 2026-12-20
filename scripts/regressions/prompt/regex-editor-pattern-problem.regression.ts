// The regex script editor names a syntax error before the safety check: an unclosed "(" or "[" is also turned down
// by isPatternSafe, so the editor used to call a typo "unsafe" and hide the real mistake.
import assert from "node:assert/strict";
import {
  describeRegexPatternProblem,
  isPatternSafe,
  UNSAFE_REGEX_PATTERN_MESSAGE,
} from "../../../packages/shared/src/utils/regex-safety.js";

for (const typo of ["(unclosed", "[abc", "a{2,1}"]) {
  const problem = describeRegexPatternProblem(typo, "gi");
  assert.ok(problem, `${typo} has a problem`);
  assert.notEqual(problem, UNSAFE_REGEX_PATTERN_MESSAGE, `${typo} reports its syntax error, not "unsafe"`);
  assert.match(problem!, /Invalid regular expression/u);
}
assert.equal(isPatternSafe("(unclosed"), false, "the safety check alone turns the typo down");

assert.equal(describeRegexPatternProblem("(a+)+$", "g"), UNSAFE_REGEX_PATTERN_MESSAGE, "a valid but risky pattern");
assert.match(describeRegexPatternProblem("abc", "zz") ?? "", /Invalid flags/u, "bad flags are a syntax error too");
assert.equal(describeRegexPatternProblem("\\bhello\\b", "gi"), null);
assert.equal(describeRegexPatternProblem("", "gi"), null);

console.log("regex editor pattern problem: ok");
