// Node's ERR_OUT_OF_RANGE and ERR_INVALID_ARG_TYPE in Node's words (lib/internal/errors.js), for the web versions and
// stand-ins that check an argument as the Node module they replace does (#11270), so a caller that reads the error sees
// the same one. Node's licence notice for the code ported from it is in ./node/LICENSE.
// Ported code: Node.js (see scripts/ported-sources.json)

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

/** Node's determineSpecificType: how ERR_INVALID_ARG_TYPE names the value it got. */
function received(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  switch (typeof value) {
    case "bigint":
      return `type bigint (${value}n)`;
    case "number":
      return `type number (${Object.is(value, -0) ? "-0" : String(value)})`;
    case "boolean":
    case "symbol":
      return `type ${typeof value} (${String(value)})`;
    case "function":
      return `function ${value.name}`;
    case "string": {
      const shown = value.length > 28 ? `${value.slice(0, 25)}...` : value;
      return `type string (${shown.includes("'") ? JSON.stringify(shown) : `'${shown}'`})`;
    }
    default: {
      // The constructor is the caller's: its name is used only when it is a name.
      const name = (value as { constructor?: { name?: unknown } }).constructor?.name;
      if (typeof name === "string" && name !== "") return `an instance of ${name}`;
      // What Node's inspect(value, { depth: -1 }) gives a plain object.
      const empty = Object.keys(value as object).length === 0;
      if (Object.getPrototypeOf(value) === null) return `[Object: null prototype]${empty ? " {}" : ""}`;
      return empty ? "{}" : "[Object]";
    }
  }
}

/**
 * The TypeError Node throws when the argument `name` is not what it takes (`expected`, as "of type function"). A name
 * with a dot in it, as "options.maxOutputLength", is a property, as Node words it.
 */
export function invalidArgType(name: string, expected: string, value: unknown): TypeError {
  const what = name.includes(".") ? "property" : "argument";
  return Object.assign(new TypeError(`The "${name}" ${what} must be ${expected}. Received ${received(value)}`), {
    code: "ERR_INVALID_ARG_TYPE",
  });
}
