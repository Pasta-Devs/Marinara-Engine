// node:string_decoder for the phone build (#11270): UTF-8, on the web's TextDecoder, which holds back the bytes of a
// character cut between two chunks until the rest arrives. end() gives U+FFFD for a character cut short, as Node does,
// and a byte order mark stays in the text. Other encodings throw by name: the code reads only UTF-8.
import type * as NodeStringDecoder from "node:string_decoder";
import type { StandsInFor } from "../shape.js";
import type * as Web from "./string_decoder.js";

export type Shape = StandsInFor<typeof Web, typeof NodeStringDecoder>;

const decoders = new WeakMap<StringDecoder, InstanceType<typeof TextDecoder>>();

function invalidBuffer(value: unknown) {
  const received = value === null || value === undefined ? String(value) : `type ${typeof value}`;
  return Object.assign(
    new TypeError(`The "buf" argument must be an instance of Buffer, TypedArray, or DataView. Received ${received}`),
    { code: "ERR_INVALID_ARG_TYPE" },
  );
}

export class StringDecoder {
  constructor(encoding?: BufferEncoding) {
    if (encoding !== undefined && !/^utf-?8$/iu.test(encoding)) {
      throw new Error(`node:string_decoder ${encoding} is not available in the phone build: it decodes UTF-8 only`);
    }
    decoders.set(this, new TextDecoder("utf-8", { ignoreBOM: true }));
  }

  /** The text of the complete characters so far; a string is given back as it is, as Node does. */
  write(buffer: string | NodeJS.ArrayBufferView): string {
    if (typeof buffer === "string") return buffer;
    if (!ArrayBuffer.isView(buffer)) throw invalidBuffer(buffer);
    return decoders.get(this)!.decode(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength), {
      stream: true,
    });
  }

  /** The rest of the text, with U+FFFD for a character cut short; the decoder then starts afresh. */
  end(buffer?: string | NodeJS.ArrayBufferView): string {
    const text = buffer === undefined ? "" : this.write(buffer);
    return text + decoders.get(this)!.decode();
  }
}
