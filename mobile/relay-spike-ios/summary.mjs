// @ts-check
// MEASUREMENT ONLY (#11270, not for merge). Prints the relay spike's results (results-*.json in a folder) as Markdown
// for the workflow's step summary: one line a case, cut short. The whole results are in the uploaded logs.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2] ?? "/tmp/relay-spike-ios";
/** @param {unknown} value */
const short = (value) => {
  const text = JSON.stringify(value) ?? String(value);
  return (text.length > 700 ? `${text.slice(0, 700)}…` : text).replace(/\|/g, "\\|");
};

for (const file of readdirSync(folder)
  .filter((name) => /^results-.*\.json$/.test(name))
  .sort()) {
  /** @type {Record<string, any>} */
  let results;
  try {
    results = JSON.parse(readFileSync(join(folder, file), "utf8"));
  } catch (error) {
    console.log(`### ${file}\n\nunreadable: ${error}\n`);
    continue;
  }
  console.log(`### Relay spike: ${results.part}\n`);
  console.log(`Simulator: \`${short(results.simulator)}\`\n`);
  if (results.stopped) console.log(`**Stopped early:** ${results.stopped}\n`);
  for (const [section, value] of Object.entries(results)) {
    if (["part", "started", "finished", "simulator", "stopped", "assets", "hand"].includes(section)) continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      console.log(`- **${section}**: ${short(value)}`);
      continue;
    }
    console.log(`\n#### ${section}\n`);
    for (const [name, entry] of Object.entries(value)) console.log(`- **${name}**: \`${short(entry)}\``);
  }
  console.log("");
}
