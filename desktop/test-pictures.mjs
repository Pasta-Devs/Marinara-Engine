// @ts-check
// Pictures for the packaged app's checks of the server's image work (smoke.mjs, native-modules.mjs): colour fields
// with fine noise, which compress like photographs, so a picture of ordinary size takes a few MB.

/**
 * A photo-like picture as a sharp pipeline, for any encoding sharp offers (.png(), .jpeg(), .webp(), .avif()).
 * @param {any} sharp the sharp factory that makes it
 * @param {number} width
 * @param {number} height
 * @param {number} seed a different seed gives a different picture
 * @param {number} noise how strong the grain is (0 to 255): more grain, larger files
 */
export function photo(sharp, width, height, seed, noise) {
  const raw = Buffer.alloc(width * height * 3);
  let state = seed;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const grain = noise * ((state >>> 24) / 255 - 0.5);
      const at = (y * width + x) * 3;
      raw[at] = 128 + 100 * Math.sin(x / 97 + seed) + grain;
      raw[at + 1] = 128 + 100 * Math.cos(y / 61 + x / 211) + grain;
      raw[at + 2] = 128 + 100 * Math.sin((x + y) / 151) + grain;
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}
