// Runs the Engine's image work on the test pictures: node stress.cjs <folder with node_modules> <pictures> <op> <mode> [rounds]
// op: meta | thumb | png | all; mode: seq | par (four at once, as the Engine's preview slots allow).
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const sharp = createRequire(path.join(process.argv[2], "x.js"))("sharp");
sharp.cache({ files: 0 });
const pictures = fs
  .readdirSync(process.argv[3])
  .map((name) => [name, fs.readFileSync(path.join(process.argv[3], name))]);
const op = process.argv[4] ?? "all";
const mode = process.argv[5] ?? "par";
const rounds = Number(process.argv[6] ?? 3);
const log = (line) => fs.writeSync(1, line + "\n");
async function work(name, input, width) {
  const image = sharp(input);
  const meta = await image.metadata();
  if (op === "meta") return `${name} ${meta.format} ${meta.width}x${meta.height}`;
  if (op === "png") return `${name} png ${(await sharp(input).png().toBuffer()).length}`;
  const out = await image
    .rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
  let line = `${name} thumb${width} ${out.length}`;
  if (op === "all") line += ` png ${(await sharp(input).png().toBuffer()).length}`;
  return line;
}
(async () => {
  const jobs = [];
  for (let round = 0; round < rounds; round++)
    for (const [name, input] of pictures) for (const width of [320, 1024]) jobs.push([name, input, width]);
  const started = performance.now();
  if (mode === "seq") for (const job of jobs) log(await work(...job));
  else
    for (let i = 0; i < jobs.length; i += 4)
      for (const line of await Promise.all(jobs.slice(i, i + 4).map((job) => work(...job)))) log(line);
  log(
    `done ${jobs.length} in ${(performance.now() - started).toFixed(0)} ms, rss ${(process.memoryUsage().rss / 2 ** 20).toFixed(0)} MiB`,
  );
})().catch((error) => {
  log("FAIL " + error.message);
  process.exitCode = 1;
});
