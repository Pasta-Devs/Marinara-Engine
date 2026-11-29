import { getSharp } from "../../utils/sharp.js";

/** The green the gallery keys a sticker sheet against: every cell's own backdrop becomes exactly this. */
const SHEET_GREEN = { r: 0, g: 255, b: 0 };
/** How close (sum of channel differences) a pixel must be to a picture's corner colour to count as its backdrop. */
const BACKDROP_TOLERANCE = 90;

/**
 * The backdrop of one sticker picture, found from its edges like the gallery's own cut (the median corner colour,
 * flood-filled inward within a tolerance), painted exact sheet green. Stickers drawn one by one each come on a
 * slightly different green; on one sheet the gallery would see a backdrop that isn't flat.
 */
function flattenBackdrop(data: Buffer, width: number, height: number, channels: number): void {
  const at = (x: number, y: number) => (y * width + x) * channels;
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)];
  const backdrop = [0, 1, 2].map((channel) => {
    const values = corners.map((offset) => data[offset + channel]!).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)]!;
  });
  const near = (offset: number) =>
    Math.abs(data[offset]! - backdrop[0]!) +
      Math.abs(data[offset + 1]! - backdrop[1]!) +
      Math.abs(data[offset + 2]! - backdrop[2]!) <
    BACKDROP_TOLERANCE;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const index = y * width + x;
    if (seen[index]) return;
    seen[index] = 1;
    if (near(index * channels)) stack.push(index);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const index = stack.pop()!;
    const offset = index * channels;
    data[offset] = SHEET_GREEN.r;
    data[offset + 1] = SHEET_GREEN.g;
    data[offset + 2] = SHEET_GREEN.b;
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
}

/**
 * Lay stickers drawn one by one out on a sheet, in reading order, one per cell of the `cols` x `rows` grid, each
 * fitted into its cell with a margin. A see-through sheet keeps each picture's own alpha on a clear sheet; otherwise
 * the sheet and every sticker's backdrop are flat green, which the gallery keys out and cuts as usual.
 */
export async function composeGallerySheet(
  pictures: readonly Buffer[],
  options: { cols: number; rows: number; width: number; height: number; seeThrough: boolean },
): Promise<Buffer> {
  const sharp = await getSharp();
  if (!sharp) throw new Error("Laying out the stickers needs the image library (sharp), which isn't available here.");
  const cellWidth = Math.floor(options.width / options.cols);
  const cellHeight = Math.floor(options.height / options.rows);
  // A margin keeps neighbouring stickers' outlines apart, so the gallery finds each one.
  const size = Math.max(16, Math.floor(Math.min(cellWidth, cellHeight) * 0.9));
  const background = options.seeThrough ? { r: 0, g: 0, b: 0, alpha: 0 } : { ...SHEET_GREEN, alpha: 1 };
  const layers = await Promise.all(
    pictures.map(async (picture, index) => {
      let image = sharp(picture).resize(size, size, { fit: "contain", background }).ensureAlpha();
      if (!options.seeThrough) {
        const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
        flattenBackdrop(data, info.width, info.height, info.channels);
        image = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
      }
      return {
        input: await image.png().toBuffer(),
        left: (index % options.cols) * cellWidth + Math.floor((cellWidth - size) / 2),
        top: Math.floor(index / options.cols) * cellHeight + Math.floor((cellHeight - size) / 2),
      };
    }),
  );
  return sharp({
    create: { width: cellWidth * options.cols, height: cellHeight * options.rows, channels: 4, background },
  })
    .composite(layers)
    .png()
    .toBuffer();
}
