// The World State tracker's display: the temperature gauge in either unit, the floating bar's
// temperature reading, and the weather class of a description. Also the part of the day a game's map shows.
import assert from "node:assert/strict";
import {
  classifyWorldWeather,
  getTemperatureGaugeDisplay,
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
