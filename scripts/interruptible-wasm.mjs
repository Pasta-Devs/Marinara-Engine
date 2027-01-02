// @ts-check
// Makes the loops of a WebAssembly file ones that a web view can stop (#11602). scripts/build-web-core.mjs gives it the
// interpreter that runs custom tools' scripts on a phone.
//
// Chromium ends a worker in the middle of a WebAssembly loop with worker.terminate(). WebKit does not: the loop goes on
// with a processor core to itself. The interpreter asks its deadline every so often, but not inside one long step of its
// own, such as Array(2 ** 32 - 1).join(""). So every loop here counts its turns down in one counter of the file's, and at
// zero asks for the time and drops the answer. The clock is an import that the interpreter has anyway, and the worker
// (platform-web/custom-tool-script.worker.ts) gives it one that throws once the script's time is over, which ends the
// loop. Nothing else in the file changes.

/** Turns of loops from one call of the clock to the next: a few milliseconds of an empty loop. */
const TURNS = 10_000_000;

const SECTION = { type: 1, import: 2, global: 6, code: 10 };
const I32 = 0x7f;
const F64 = 0x7c;

/** An integer as WebAssembly writes it: LEB128, signed or not. @param {number} value @param {boolean} [signed] */
function leb(value, signed = false) {
  const bytes = [];
  for (;;) {
    const byte = value & 0x7f;
    value = Math.floor(value / 128);
    if (value === 0 && !(signed && byte & 0x40)) return [...bytes, byte];
    bytes.push(byte | 0x80);
  }
}

/** @param {Uint8Array} bytes a WebAssembly file that imports a clock, () => number @returns {Buffer} */
export function interruptibleWasm(bytes) {
  let at = 8;
  const number = () => {
    let value = 0;
    for (let place = 1; ; place *= 128) {
      const byte = bytes[at++];
      value += (byte & 0x7f) * place;
      if (!(byte & 0x80)) return value;
    }
  };
  const numbers = (count = number()) => Array.from({ length: count }, number);
  const skip = (/** @type {number} */ count) => void (at += count);

  /** What comes after an instruction's code. @param {number} code */
  const operands = (code) => {
    if (code >= 0x02 && code <= 0x04) return number(); // block, loop, if
    if (code === 0x0c || code === 0x0d || code === 0x10) return number(); // br, br_if, call
    if (code === 0x0e) return void (numbers(), number()); // br_table
    if (code === 0x11) return numbers(2); // call_indirect
    if (code === 0x1c) return numbers(); // select with its types
    if (code >= 0x20 && code <= 0x26) return number(); // variables and tables
    if (code >= 0x28 && code <= 0x3e) return numbers(2); // loads and stores
    if (code === 0x3f || code === 0x40 || code === 0x41 || code === 0x42) return number(); // memory, i32 and i64.const
    if (code === 0x43) return skip(4); // f32.const
    if (code === 0x44) return skip(8); // f64.const
    if (code === 0xfc) {
      const more = number();
      if (more <= 7) return; // conversions
      if (more === 8 || more === 10) return numbers(2); // memory.init, memory.copy
      if (more === 9 || more === 11) return number(); // data.drop, memory.fill
    }
    const plain = code <= 0x01 || code === 0x05 || code === 0x0b || code === 0x0f || code === 0x1a || code === 0x1b;
    if (!plain && !(code >= 0x45 && code <= 0xc4))
      throw new Error(`No rule for the instruction 0x${code.toString(16)}`);
  };

  /** @type {Array<{ id: number, start: number, body: number, end: number }>} */
  const sections = [];
  while (at < bytes.length) {
    const start = at;
    const id = bytes[at++];
    const size = number();
    sections.push({ id, start, body: at, end: at + size });
    skip(size);
  }
  const open = (/** @type {number} */ id) => {
    const section = sections.find((one) => one.id === id);
    if (!section) throw new Error(`The WebAssembly file has no section ${id}`);
    at = section.body;
    return section;
  };

  open(SECTION.type);
  const clocks = Array.from({ length: number() }, () => {
    if (bytes[at++] !== 0x60) throw new Error("A type of the WebAssembly file is no function's");
    const [takes, gives] = [numbers(), numbers()];
    return takes.length === 0 && gives.length === 1 && gives[0] === F64;
  });
  open(SECTION.import);
  /** @type {number[]} the types of the functions it imports, whose numbers come before its own */
  const functions = [];
  for (let left = number(); left > 0; left -= 1) {
    for (let name = 0; name < 2; name += 1) skip(number());
    const kind = bytes[at++];
    if (kind === 0) functions.push(number());
    else if (kind === 2) numbers(bytes[at++] & 1 ? 2 : 1);
    else throw new Error(`No rule for an import of kind ${kind}`);
  }
  const clock = functions.findIndex((type) => clocks[type]);
  if (clock < 0) throw new Error("The WebAssembly file imports no clock");

  const globals = open(SECTION.global);
  const counter = number();
  const first = at;
  const turns = leb(TURNS, true);
  const added = [I32, 1, 0x41, ...turns, 0x0b];
  const get = [0x23, ...leb(counter)];
  const set = [0x24, ...leb(counter)];
  // counter = counter - 1; if (counter === 0) { counter = TURNS; clock(); }
  const less = [...get, 0x41, 1, 0x6b, ...set];
  const count = Buffer.from([
    ...[...less, ...get, 0x45, 0x04, 0x40],
    ...[0x41, ...turns, ...set, 0x10, ...leb(clock), 0x1a, 0x0b],
  ]);

  const code = open(SECTION.code);
  const bodies = number();
  /** @type {Uint8Array[]} */
  const written = [Buffer.from(leb(bodies))];
  for (let left = bodies; left > 0; left -= 1) {
    const size = number();
    const end = at + size;
    let kept = at;
    /** @type {Uint8Array[]} */
    const parts = [];
    for (let locals = number(); locals > 0; locals -= 1) numbers(2);
    while (at < end) {
      const instruction = bytes[at++];
      operands(instruction);
      if (instruction !== 0x03) continue;
      parts.push(bytes.subarray(kept, at), count);
      kept = at;
    }
    if (at !== end) throw new Error("A function of the WebAssembly file was read past its end");
    parts.push(bytes.subarray(kept, end));
    const body = Buffer.concat(parts);
    written.push(Buffer.from(leb(body.byteLength)), body);
  }

  const section = (/** @type {number} */ id, /** @type {Uint8Array} */ body) =>
    Buffer.concat([Buffer.from([id, ...leb(body.byteLength)]), body]);
  const out = Buffer.concat([
    bytes.subarray(0, 8),
    ...sections.map((one) => {
      if (one === globals) {
        const body = [Buffer.from(leb(counter + 1)), bytes.subarray(first, one.end), Buffer.from(added)];
        return section(one.id, Buffer.concat(body));
      }
      return one === code ? section(one.id, Buffer.concat(written)) : bytes.subarray(one.start, one.end);
    }),
  ]);
  if (!WebAssembly.validate(out)) throw new Error("The WebAssembly file with its loops counted is not valid");
  return out;
}
