// node:string_decoder for the phone build (#11270): UTF-8 only. A character cut between two chunks is held back until
// the rest arrives, by the rules of Node's own decoder (src/string_decoder.cc; its licence notice is in ./LICENSE), and
// what is complete is decoded by the web's TextDecoder, so each write() gives the text Node gives, damaged bytes too.
// end() gives U+FFFD for a character cut short, as Node does, and a byte order mark stays in the text. Other encodings
// throw by name: the code reads only UTF-8.
// Ported code: Node.js (see scripts/ported-sources.json)
import type * as NodeStringDecoder from "node:string_decoder";
import { invalidArgType } from "../out-of-range.js";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./string_decoder.js";

export type Shape = StandsInFor<typeof Web, typeof NodeStringDecoder>;

/** The bytes of a character not yet complete (at most four), and how many more it needs. */
type Held = { bytes: Uint8Array; buffered: number; missing: number };

const held = new WeakMap<StringDecoder, Held>();
const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });
const decoded = (bytes: Uint8Array) => (bytes.length === 0 ? "" : utf8.decode(bytes));
const continues = (byte: number) => (byte & 0xc0) === 0x80;
/** How long a character that starts with `byte` should be; 0 when no character starts with it. */
const sizeOf = (byte: number) =>
  (byte & 0xe0) === 0xc0 ? 2 : (byte & 0xf0) === 0xe0 ? 3 : (byte & 0xf8) === 0xf0 ? 4 : 0;

export class StringDecoder {
  constructor(encoding?: BufferEncoding) {
    if (encoding !== undefined && !/^utf-?8$/iu.test(encoding)) {
      throw new Error(`node:string_decoder ${encoding} is not available in the phone build: it decodes UTF-8 only`);
    }
    held.set(this, { bytes: new Uint8Array(4), buffered: 0, missing: 0 });
  }

  /** The text of the complete characters so far; a string is given back as it is, as Node does. */
  write(buffer: string | NodeJS.ArrayBufferView): string {
    if (typeof buffer === "string") return buffer;
    if (!ArrayBuffer.isView(buffer))
      throw invalidArgType("buf", "an instance of Buffer, TypedArray, or DataView", buffer);
    const state = held.get(this)!;
    let data = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    let first = "";
    if (state.missing > 0) {
      // The rest of the held character; a byte that does not continue it ends it there and starts the next one.
      const wanted = Math.min(data.length, state.missing);
      const broken = data.subarray(0, wanted).findIndex((byte) => !continues(byte));
      const found = broken === -1 ? wanted : broken;
      state.bytes.set(data.subarray(0, found), state.buffered);
      state.buffered += found;
      state.missing = broken === -1 ? state.missing - found : 0;
      data = data.subarray(found);
      if (state.missing > 0) return "";
      first = decoded(state.bytes.subarray(0, state.buffered));
      state.buffered = 0;
    }
    if (data.length === 0) return first;
    // A character the chunk ends inside is held back: the bytes from its first one, when there are fewer than it needs.
    let kept = 0;
    if (data[data.length - 1]! & 0x80) {
      for (let at = data.length - 1; ; at -= 1) {
        kept += 1;
        if (continues(data[at]!)) {
          if (kept >= 4 || at === 0) {
            kept = 0;
            break;
          }
          continue;
        }
        const size = sizeOf(data[at]!);
        if (size === 0 || kept >= size) kept = 0;
        else state.missing = size - kept;
        break;
      }
    }
    state.bytes.set(data.subarray(data.length - kept), 0);
    state.buffered = kept;
    return first + decoded(data.subarray(0, data.length - kept));
  }

  /** The rest of the text, with U+FFFD for a character cut short; the decoder then starts afresh. */
  end(buffer?: string | NodeJS.ArrayBufferView): string {
    const text = buffer === undefined ? "" : this.write(buffer);
    const state = held.get(this)!;
    if (state.buffered === 0) return text;
    const rest = decoded(state.bytes.subarray(0, state.buffered));
    state.buffered = 0;
    state.missing = 0;
    return text + rest;
  }
}
