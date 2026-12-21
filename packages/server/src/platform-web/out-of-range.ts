// Node's ERR_OUT_OF_RANGE in Node's words (lib/internal/errors.js), for the web versions that check a number argument
// as the Node module they replace does (#11270), so a caller that reads the error sees the same one.

/** Node's addNumericalSeparator: an underscore before every third character from the end. */
function grouped(text: string): string {
  let end = text.length;
  let groups = "";
  for (const start = text.startsWith("-") ? 1 : 0; end >= start + 4; end -= 3) {
    groups = `_${text.slice(end - 3, end)}${groups}`;
  }
  return text.slice(0, end) + groups;
}

/** The RangeError Node throws when the number `value` given as `name` breaks `rule` (">= 1", "an integer"). */
export function outOfRange(name: string, rule: string, value: number): RangeError {
  const received =
    Number.isInteger(value) && Math.abs(value) > 2 ** 32 ? grouped(String(value)) : Object.is(value, -0) ? "-0" : value;
  return Object.assign(
    new RangeError(`The value of "${name}" is out of range. It must be ${rule}. Received ${received}`),
    { code: "ERR_OUT_OF_RANGE" },
  );
}
