// Temporary (#11346). Compares the pictures two builds made: node compare.cjs <sharp's folder> <dir A> <dir B>.
const { createRequire } = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const sharp = createRequire(path.join(process.argv[2], "x.js"))("sharp");
const [a, b] = process.argv.slice(3);
(async () => {
  for (const name of fs.readdirSync(a).sort()) {
    const x = fs.readFileSync(path.join(a, name));
    const y = fs.readFileSync(path.join(b, name));
    const [mx, my] = await Promise.all([sharp(x).metadata(), sharp(y).metadata()]);
    let line = `${name}: ${mx.format} ${mx.width}x${mx.height} ${x.length} B against ${my.format} ${my.width}x${my.height} ${y.length} B`;
    if (x.equals(y)) line += ", the same bytes";
    else if (mx.width === my.width && mx.height === my.height) {
      const [rx, ry] = await Promise.all([
        sharp(x).removeAlpha().raw().toBuffer(),
        sharp(y).removeAlpha().raw().toBuffer(),
      ]);
      let max = 0,
        sum = 0,
        differ = 0;
      for (let i = 0; i < rx.length; i++) {
        const d = Math.abs(rx[i] - ry[i]);
        if (d > max) max = d;
        if (d) differ++;
        sum += d;
      }
      line += `, other bytes; decoded: ${((differ / rx.length) * 100).toFixed(2)}% of samples differ, by at most ${max} and ${(sum / rx.length).toFixed(3)} on average (0 to 255)`;
    }
    console.log(line);
  }
})();
