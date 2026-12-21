// platform/safe-compare.ts for the phone build (#11270), with the node:crypto stand-in's timingSafeEqual, which reads
// every byte whatever it finds, as Node's does. TextEncoder writes the UTF-8 that Buffer.from writes, a lone
// surrogate included (as U+FFFD).
import type * as Platform from "../platform/safe-compare.js";
import { timingSafeEqual } from "./node/crypto.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./safe-compare.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const utf8 = new TextEncoder();

export const safeCompareString: typeof Platform.safeCompareString = (left, right) => {
  const a = utf8.encode(left);
  const b = utf8.encode(right);
  return a.length === b.length && timingSafeEqual(a, b);
};
