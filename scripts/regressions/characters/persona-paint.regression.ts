// One colour per persona (fix round 3, D): a persona with no picture is painted with its name colour when it has one,
// otherwise with the gradient its Library card has, picked from its id. Chat messages, Chat settings and the Library
// card all use personaPaint, so the colour is the same on each.
import assert from "node:assert/strict";
import { personaPaint } from "../../../packages/client/src/lib/persona-paint.js";
import { cardArt } from "../../../packages/client/src/lib/placeholder-art.js";

// No name colour: the Library card's own gradient for that id, the same every time.
assert.equal(personaPaint({ id: "7Rg5-eBCKT11Gzm5cIiQR", name: "Sam" }), cardArt("7Rg5-eBCKT11Gzm5cIiQR"));
assert.equal(
  personaPaint({ id: "7Rg5-eBCKT11Gzm5cIiQR", name: "Sam", nameColor: "  " }),
  cardArt("7Rg5-eBCKT11Gzm5cIiQR"),
);
assert.equal(
  personaPaint({ id: "7Rg5-eBCKT11Gzm5cIiQR", name: "Sam" }),
  personaPaint({ id: "7Rg5-eBCKT11Gzm5cIiQR", name: "Someone else" }),
  "the colour follows the persona, not its name",
);
// Two personas get different colours.
assert.notEqual(personaPaint({ id: "persona-a" }), personaPaint({ id: "persona-b" }));

// A name colour wins, a plain colour or a gradient.
assert.equal(personaPaint({ id: "p1", nameColor: "#ff6699" }), "#ff6699");
assert.equal(
  personaPaint({ id: "p1", nameColor: "linear-gradient(90deg, #f0f, #0ff)" }),
  "linear-gradient(90deg, #f0f, #0ff)",
);

// With no id (no persona picked) the name stands in, so the colour still holds still.
assert.equal(personaPaint({ name: "You" }), cardArt("You"));

console.log("persona paint regression passed");
