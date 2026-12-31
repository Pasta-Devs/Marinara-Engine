// The World State tracker's display: the temperature gauge in either unit, the floating bar's
// temperature reading, the weather class of a description, and the date picker's reading and writing of the date.
// Also the part of the day a game's map shows.
import assert from "node:assert/strict";
import { resolveMacros } from "../../../packages/shared/src/utils/macro-engine.js";
import {
  classifyWorldWeather,
  formatWorldDate,
  getTemperatureGaugeDisplay,
  getWorldDateDisplay,
  getWorldDatePickerDay,
  normalizeTimePhase,
} from "../../../packages/client/src/lib/world-state-helpers.js";

assert.equal(getTemperatureGaugeDisplay("15°C", "celsius").label, "15°C");
assert.equal(getTemperatureGaugeDisplay("59 Fahrenheit", "celsius").label, "15°C");
assert.equal(
  getTemperatureGaugeDisplay("Around 15°C, windy skies ahead", "celsius").label,
  "Around 15°C, windy skies ahead",
);

// The floating bar shows a number in the chosen unit, even with words around it (#10264).
const barReading = (temperature: string | null, unit: "celsius" | "fahrenheit" = "celsius") =>
  getTemperatureGaugeDisplay(temperature, unit).compactLabel;
assert.equal(barReading("72°F"), "22°C");
assert.equal(barReading("Cool (58°F)"), "14°C");
assert.equal(barReading("Cool (58°F)", "fahrenheit"), "58°F");
assert.equal(barReading("~20°C", "fahrenheit"), "68°F");
assert.equal(barReading("72°F, breezy"), "22°C");
assert.equal(barReading("Around 15°C, windy skies ahead"), "15°C");
// A range or "degrees" before the unit still reads the unit.
assert.equal(barReading("68-72°F"), "20°C");
assert.equal(barReading("68-72°F", "fahrenheit"), "68°F");
assert.equal(barReading("-5 to +3°F"), "-21°C");
// A number with a unit wins over an unrelated one before it; a bare number still reads as Celsius.
assert.equal(barReading("Down 5 degrees to 59°F"), "15°C");
assert.equal(barReading("22"), "22°C");
assert.equal(barReading("-5 to 3°C", "fahrenheit"), "23°F");
assert.equal(barReading("68 degrees Fahrenheit"), "20°C");
// Words with no number show as they are; an empty value shows nothing.
assert.equal(barReading("Chilly"), "Chilly");
assert.equal(barReading("  Bitterly cold  "), "Bitterly cold");
assert.equal(barReading(""), "");
assert.equal(barReading("   "), "");
assert.equal(barReading(null), "");
// The gauge reads the range's unit too, so 68-72°F is mild, not scorching.
assert.equal(Math.round(getTemperatureGaugeDisplay("68-72°F").value ?? NaN), 20);

assert.equal(classifyWorldWeather("snowstorm"), "snow");
assert.equal(classifyWorldWeather("sandstorm"), "sand");
assert.equal(classifyWorldWeather("firestorm"), "fire");
assert.equal(classifyWorldWeather("windstorm"), "wind");
assert.equal(classifyWorldWeather("storm"), "heavy-rain");

// On a game's map, "afternoon" is not noon though it contains the word (#12011).
assert.equal(normalizeTimePhase("Late afternoon"), "afternoon");
assert.equal(normalizeTimePhase("High noon"), "noon");
assert.equal(normalizeTimePhase("midday"), "noon");
assert.equal(normalizeTimePhase("midnight"), "midnight");
assert.equal(normalizeTimePhase("Night"), "night");
assert.equal(normalizeTimePhase("4:30 PM"), "afternoon");

// The date picker opens on the story's Gregorian date, with the icon's reading of numeric dates (#12049).
const TODAY = new Date(2026, 11, 29, 23, 30);
const pickerDay = (date: string | null) => getWorldDatePickerDay(date, TODAY);
for (const [date, day] of [
  ["2026-10-14", "2026-10-14"],
  ["1203/4/9", "1203-04-09"],
  ["0099-10-14", "0099-10-14"],
  ["10/14/2026", "2026-10-14"],
  ["14.10.2026", "2026-10-14"],
  ["5/6/2026", "2026-05-06"],
  ["10/14/26", "2026-10-14"],
  ["10/14/99", "1999-10-14"],
  ["October 14, 2026", "2026-10-14"],
  ["Thursday, October 14, 2026", "2026-10-14"],
  ["Wed, Oct. 14th 2026", "2026-10-14"],
  ["sept 3rd, 1888", "1888-09-03"],
  ["May the 1st, 812", "0812-05-01"],
  ["the 22nd of March 1203", "1203-03-22"],
  ["14-Oct-2026", "2026-10-14"],
  ["March 15-2026", "2026-03-15"],
  ["Friday 2 October, 2026, late evening", "2026-10-02"],
  ["February 29, 2028", "2028-02-29"],
] as const) {
  assert.equal(pickerDay(date), day, date);
  assert.equal(Number(getWorldDateDisplay(date).day), Number(day.slice(-2)), `the icon's day for ${date}`);
}

// Anything else opens on the person's own today, 23:30 included.
for (const date of [
  null,
  "",
  "Late autumn",
  "Unknown",
  "October 14",
  "October 14-16",
  "October 14-16, 2026",
  "14-16 October 2026",
  "14th – 16th October 2026",
  "October 14, 10:30",
  "October 2026",
  "14th of Frostfall 1203",
  "3rd of Maytide, 1203",
  "31 February 2026",
  "February 29, 2026",
  "2026-02-31",
  "31/02/2026",
  "2026-13-01",
  "0000-01-01",
  "March 15, 44 BC",
  "March 15, 344 B.C.",
  "15/03/0344 B.C.",
  "March 15, -344",
  "-0344-03-15",
]) {
  assert.equal(pickerDay(date), "2026-12-29", String(date));
}

// It writes the weekday in English whatever the time zone, for early years too, and reads its own text back.
const timeZone = process.env.TZ;
for (const zone of ["Pacific/Honolulu", "Pacific/Kiritimati"]) {
  process.env.TZ = zone;
  for (const [day, text] of [
    ["2026-10-14", "Wednesday, October 14, 2026"],
    ["2026-01-01", "Thursday, January 1, 2026"],
    ["1203-03-22", "Saturday, March 22, 1203"],
    ["0812-05-01", "Tuesday, May 1, 812"],
    ["0099-10-14", "Wednesday, October 14, 99"],
    ["0001-01-01", "Monday, January 1, 1"],
  ] as const) {
    assert.equal(formatWorldDate(day), text);
    assert.equal(pickerDay(text), day, text);
    assert.equal(getWorldDateDisplay(text).day, String(Number(day.slice(-2))));
    assert.equal(
      resolveMacros("{{weekday.world_state}}", { worldState: { date: text } } as Parameters<typeof resolveMacros>[1]),
      text.split(",")[0],
    );
  }
}
if (timeZone === undefined) delete process.env.TZ;
else process.env.TZ = timeZone;
// An emptied field, or a year past 9999, gives no text to save.
assert.equal(formatWorldDate(""), "");
assert.equal(formatWorldDate("12026-10-14"), "");
