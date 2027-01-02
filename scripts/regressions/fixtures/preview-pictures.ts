// The pictures the preview checks ask for small copies of (#11270): scripts/regressions/image/phone-image-preview.regression.ts
// in Node and e2e/web-core-bed/image-previews.bed.ts in browser engines. All are drawn here, and all but `small` are
// larger than the widest preview, so one that comes back whole was kept on purpose.
import { createRequire } from "node:module";
import { crc32 } from "node:zlib";

const requireFromServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const sharp: any = requireFromServer("sharp");

const drawn = (width: number, height: number, shapes: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`));

export function pngChunk(type: string, data: Buffer) {
  const chunk = Buffer.alloc(data.length + 12);
  chunk.writeUInt32BE(data.length);
  chunk.write(type, 4, "ascii");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}

/** Red over blue, and the corner the metadata's turn moves: red at the stored top left. */
const corner = '<rect width="1600" height="800" fill="#0000ff"/><rect width="400" height="400" fill="#ff0000"/>';

export async function previewPictures() {
  const photo: Buffer = await drawn(
    1600,
    1200,
    '<linearGradient id="g"><stop stop-color="#d04020"/><stop offset="1" stop-color="#2040d0"/></linearGradient>' +
      '<rect width="1600" height="1200" fill="url(#g)"/>',
  )
    .removeAlpha()
    .png()
    .toBuffer();
  // An APNG's frame count and first frame, before the pixels.
  const frames = Buffer.alloc(8);
  frames.writeUInt32BE(1);
  const frame = Buffer.alloc(26);
  frame.writeUInt32BE(1600, 4);
  frame.writeUInt32BE(1200, 8);
  frame.writeUInt16BE(1, 20);
  frame.writeUInt16BE(10, 22);
  const afterHeader = photo.subarray(33);
  const still: Buffer = await drawn(1600, 800, corner).withMetadata({ orientation: 6 }).avif({ effort: 0 }).toBuffer();
  const twoFrames = Buffer.alloc(1100 * 2200 * 3, 120);
  twoFrames.fill(200, 1100 * 1100 * 3);
  return {
    /** 1,600 by 1,200, opaque: red on the left, blue on the right. */
    photo,
    /** The same, 1,200 by 1,600. */
    tall: (await sharp(photo).rotate(90).png().toBuffer()) as Buffer,
    /** 1,200 by 1,200: a disc in the middle, transparent around it. */
    avatar: (await drawn(1200, 1200, '<circle cx="600" cy="600" r="400" fill="#20a060"/>').png().toBuffer()) as Buffer,
    /** Stored as 1,600 by 800 with its red corner at the top left, shown as 800 by 1,600 with it at the top right. */
    turned: (await drawn(1600, 800, corner)
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 92 })
      .toBuffer()) as Buffer,
    /** The same picture and turn as an AVIF. */
    turnedAvif: still,
    /** The same AVIF, whose list of brands says it is an image sequence. */
    animatedAvif: Buffer.from(still.toString("latin1").replace("mif1", "avis"), "latin1"),
    /** The same turn, in a PNG's EXIF block. */
    turnedPng: (await drawn(1600, 800, corner).withMetadata({ orientation: 6 }).png().toBuffer()) as Buffer,
    animatedPng: Buffer.concat([photo.subarray(0, 33), pngChunk("acTL", frames), pngChunk("fcTL", frame), afterHeader]),
    animatedWebp: (await sharp(twoFrames, { raw: { width: 1100, height: 2200, channels: 3, pageHeight: 1100 } })
      .webp({ loop: 0, delay: [100, 200] })
      .toBuffer()) as Buffer,
    /** 200 by 120. */
    small: (await drawn(200, 120, '<rect width="200" height="120" fill="#164e63"/>').png().toBuffer()) as Buffer,
    /** A PNG's header, and pixels that do not inflate. */
    broken: Buffer.concat([photo.subarray(0, 33), pngChunk("IDAT", Buffer.alloc(4096, 0xff)), photo.subarray(-12)]),
  };
}
