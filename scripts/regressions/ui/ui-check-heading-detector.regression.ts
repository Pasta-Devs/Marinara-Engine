import assert from "node:assert/strict";
import { createRequire } from "node:module";

// ui:check's "heading" rule: a Library table's column heading sits with its column's values. Text columns start at
// the left and counts end at the right, so a heading centred over left-aligned names, or a count's heading left at
// the start of right-aligned numbers, is caught; headings that line up with their values pass.

const { detectLayoutProblems } = await import("../../ui-check/detectors.mjs");
const regressionRequire = createRequire(import.meta.url);
const { chromium } = regressionRequire("@playwright/test") as typeof import("@playwright/test");

const table = (headingStyle: string, countHeadingStyle: string, countStyle = "text-align:right", block = false) => `
  <table class="ov-table" style="width:600px;border-collapse:collapse;font:14px sans-serif">
    <thead><tr>
      <th style="padding:0 12px;${headingStyle}">Name</th>
      <th style="padding:0 12px;${countHeadingStyle}">Entries</th>
    </tr></thead>
    <tbody>
      <tr><td style="padding:6px 12px">Saltmarsh</td><td style="padding:6px 12px;${countStyle}">${value("12", block)}</td></tr>
      <tr><td style="padding:6px 12px">Harbour</td><td style="padding:6px 12px;${countStyle}">${value("3", block)}</td></tr>
    </tbody>
  </table>`;

// Library cells hold their text in a cut-off box as wide as the cell (.ov-table__clip): the value is the text in it.
function value(text: string, block: boolean) {
  return block ? `<span style="display:block">${text}</span>` : text;
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 400 } });
  const headingFindings = async (html: string) => {
    await page.setContent(`<!doctype html><body style="margin:0">${html}</body>`);
    const findings = (await page.evaluate(detectLayoutProblems, {})) as Array<{ check: string; detail: string }>;
    return findings.filter((finding) => finding.check === "heading");
  };

  assert.deepEqual(
    await headingFindings(table("text-align:left", "text-align:right")),
    [],
    "a text heading at the left and a count heading at the right line up with their values",
  );

  const centred = await headingFindings(table("text-align:center", "text-align:center"));
  assert.equal(centred.length, 2, "headings centred over left-aligned names and right-aligned counts are caught");
  assert.match(centred[0]!.detail, /start at the left/);
  assert.match(centred[1]!.detail, /end at the right/);

  assert.deepEqual(
    await headingFindings(table("text-align:left", "text-align:right", "text-align:right", true)),
    [],
    "a count inside a cell-wide box still ends at the right, under its heading",
  );
  assert.equal(
    (await headingFindings(table("text-align:left", "text-align:left", "text-align:right", true))).length,
    1,
    "a count's heading at the left over counts at the right of a cell-wide box is caught",
  );

  const countAtLeft = await headingFindings(table("text-align:left", "text-align:left"));
  assert.equal(countAtLeft.length, 1, "a count's heading left at the start of right-aligned numbers is caught");

  assert.deepEqual(
    await headingFindings(table("text-align:left", "text-align:center", "text-align:center")),
    [],
    "a centred column with a centred heading passes",
  );
} finally {
  await browser.close();
}
