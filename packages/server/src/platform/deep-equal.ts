// Deep equality as Node's util.isDeepStrictEqual decides it (#10605): primitives by Object.is, objects by prototype and
// own enumerable keys, Maps and Sets by their entries. Logic compares stored and patched values with it.
export { isDeepStrictEqual } from "node:util";
