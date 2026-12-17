// Compares secrets with Node's timingSafeEqual (#10605), so the time taken does not tell where two equal-length
// strings first differ. utils/security.ts re-exports it for the routes that compare tokens and paths.
import { timingSafeEqual } from "node:crypto";

export function safeCompareString(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
