// The regex script editor names a syntax error, and only that keeps a script from being saved. A valid pattern the
// safety check turns down may be saved: it runs under a time limit. The editor used to call a typo "unsafe" too,
// because isPatternSafe also turns down an unclosed "(" or "[".
import assert from "node:assert/strict";
import { describeRegexPatternProblem, isPatternSafe } from "../../../packages/shared/src/utils/regex-safety.js";

for (const typo of ["(unclosed", "[abc", "a{2,1}"]) {
  assert.match(describeRegexPatternProblem(typo, "gi") ?? "", /Invalid regular expression/u, `${typo} has a problem`);
}
assert.equal(isPatternSafe("(unclosed"), false, "the safety check alone turns the typo down");

assert.equal(isPatternSafe("(a+)+$"), false);
assert.equal(describeRegexPatternProblem("(a+)+$", "g"), null, "a valid but risky pattern may be saved");
assert.match(describeRegexPatternProblem("abc", "zz") ?? "", /Invalid flags/u, "bad flags are a syntax error too");
assert.equal(describeRegexPatternProblem("\\bhello\\b", "gi"), null);
assert.equal(describeRegexPatternProblem("", "gi"), null);

console.log("regex editor pattern problem: ok");
