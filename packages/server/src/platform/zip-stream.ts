// Export streams in Node's stream and zlib (#10605): a byte stream with backpressure for a reply, and a ZIP whose
// entries are DEFLATE-compressed one at a time. utils/export-stream.ts builds the JSON and the file names they carry.
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createDeflateRaw } from "node:zlib";

/** A byte stream that pulls the next chunk only after the previous one drained (backpressure). */
export function toByteStream(chunks: AsyncIterable<string | Buffer>): Readable {
  return Readable.from(chunks, { objectMode: false });
}

function dosDateTime(date: Date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = date.getDate() | ((date.getMonth() + 1) << 5) | ((Math.max(1980, date.getFullYear()) - 1980) << 9);
  return { time, day };
}

const ZIP32_LIMIT = 0xffffffff;
// Bit 3: CRC and sizes follow the data; bit 11: UTF-8 names. Entries are DEFLATE-compressed, like the
// adm-zip archives these exports used to build in memory.
const ZIP_FLAGS = 0x0808;
const ZIP_DEFLATE = 8;

/**
 * Stream a ZIP whose entries are generated and compressed one at a time.
 * ponytail: ZIP32 only, so an archive past 4 GB fails; reuse the backup writer's ZIP64 support if that is reached.
 */
export async function* streamZip(
  entries: AsyncIterable<{ name: string; content: AsyncIterable<string | Buffer> }>,
): AsyncGenerator<Buffer> {
  const { time, day } = dosDateTime(new Date());
  const records: Array<{ name: Buffer; crc: number; size: number; compressedSize: number; offset: number }> = [];
  let offset = 0;
  for await (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(ZIP_FLAGS, 6);
    header.writeUInt16LE(ZIP_DEFLATE, 8);
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(day, 12);
    header.writeUInt16LE(name.length, 26);
    const record = { name, crc: 0, size: 0, compressedSize: 0, offset };
    yield Buffer.concat([header, name]);

    const deflate = createDeflateRaw();
    const compressing = pipeline(
      Readable.from(
        (async function* () {
          for await (const chunk of entry.content) {
            const bytes = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
            record.crc = crc32(bytes, record.crc);
            record.size += bytes.length;
            yield bytes;
          }
        })(),
        { objectMode: false },
      ),
      deflate,
    );
    // A failure ends the loop below by destroying the deflate stream; it is rethrown after it.
    compressing.catch(() => undefined);
    for await (const compressed of deflate as AsyncIterable<Buffer>) {
      record.compressedSize += compressed.length;
      yield compressed;
    }
    await compressing;

    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(record.crc, 4);
    descriptor.writeUInt32LE(record.compressedSize, 8);
    descriptor.writeUInt32LE(record.size, 12);
    yield descriptor;
    offset += header.length + name.length + record.compressedSize + descriptor.length;
    if (offset > ZIP32_LIMIT || record.size > ZIP32_LIMIT) throw new Error("Export archive is larger than 4 GB");
    records.push(record);
  }
  const directoryOffset = offset;
  for (const record of records) {
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(ZIP_FLAGS, 8);
    header.writeUInt16LE(ZIP_DEFLATE, 10);
    header.writeUInt16LE(time, 12);
    header.writeUInt16LE(day, 14);
    header.writeUInt32LE(record.crc, 16);
    header.writeUInt32LE(record.compressedSize, 20);
    header.writeUInt32LE(record.size, 24);
    header.writeUInt16LE(record.name.length, 28);
    header.writeUInt32LE(record.offset, 42);
    offset += header.length + record.name.length;
    yield Buffer.concat([header, record.name]);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(records.length, 8);
  end.writeUInt16LE(records.length, 10);
  end.writeUInt32LE(offset - directoryOffset, 12);
  end.writeUInt32LE(directoryOffset, 16);
  yield end;
}
