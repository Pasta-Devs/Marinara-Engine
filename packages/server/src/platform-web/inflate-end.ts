// Where a raw DEFLATE stream ends, for the phone build's inflates (#11270): ./zlib.ts's synchronous one and the
// streamed one in ./node/zlib.ts. Both run fflate, whose API does not say.
import type { Inflate } from "fflate";

/**
 * Whether `engine` has read the end of the data: the end of its last block. Before that, the end of the input is a
 * stream cut short, even where a block ends; after it, more input is ignored, as Node ignores it, and must not reach
 * fflate, which would keep all of it and copy it again at every push.
 * ponytail: this reads fflate 0.8's private state: `s.f` is set once the last block has begun, and `s.l` holds the
 * codes of a Huffman block still being read. Should a later fflate keep them elsewhere, this stays false: the
 * streamed inflate then fails with Z_BUF_ERROR at every end and the synchronous one goes back to feeding fflate what
 * follows the data, which the stream stand-ins' regression shows at once. Upgrade path: a decoder that reports where
 * the data ended.
 */
export function inflateEnded(engine: Inflate): boolean {
  const state = (engine as unknown as { s?: { f?: number; l?: unknown } }).s;
  return Boolean(state?.f) && !state?.l;
}
