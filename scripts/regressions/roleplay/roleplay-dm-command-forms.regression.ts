// The Roleplay `dm` command in its tag forms (#10820). Some models write `<dm: … />` instead of `[dm: …]`; the
// tag has to send the DM and leave the Roleplay text, finished and while it streams, like the bracket form.
import assert from "node:assert/strict";
import { parseDirectMessageCommands } from "../../../packages/server/src/services/conversation/character-commands.js";
import { RoleplayCommandStreamFilter } from "../../../packages/server/src/services/generation/roleplay-commands.js";
import { parseRoleplayDmReplyCommands } from "../../../packages/server/src/routes/generate/reply-commands.js";

const dm = (text: string) => {
  const parsed = parseDirectMessageCommands(text);
  return { text: parsed.cleanContent, dms: parsed.commands.map(({ character, message }) => ({ character, message })) };
};

// The bracket form is unchanged.
assert.deepEqual(dm('She texts you. [dm: character="Raven" message="Hi \\"you\\"."] Done.'), {
  text: "She texts you.  Done.",
  dms: [{ character: "Raven", message: 'Hi "you".' }],
});

// xiaomi/mimo-v2.6-pro's two replies from the report, verbatim.
const mimoOne =
  "*Raven stares at you for a long, unreadable moment, then pulls out her phone, taps the screen a few times, and sets it face-down on the table.* There. Now you have no excuse for leaving me alone.\n\n" +
  '<dm: character="Raven" message="You\'re annoying. But the hot chocolate was decent. Don\'t read into that." />';
assert.deepEqual(dm(mimoOne), {
  text: "*Raven stares at you for a long, unreadable moment, then pulls out her phone, taps the screen a few times, and sets it face-down on the table.* There. Now you have no excuse for leaving me alone.",
  dms: [{ character: "Raven", message: "You're annoying. But the hot chocolate was decent. Don't read into that." }],
});
const mimoTwo =
  "*A moment later, your phone buzzes.*\n\n" +
  '<dm: character="Raven" message="You could just say hello like a normal person instead of lurking in doorways. It\'s unsettling."\n/>\n\n' +
  "*I tuck the phone away without looking up from my book.* There.";
assert.deepEqual(dm(mimoTwo), {
  text: "*A moment later, your phone buzzes.*\n\n*I tuck the phone away without looking up from my book.* There.",
  dms: [
    {
      character: "Raven",
      message: "You could just say hello like a normal person instead of lurking in doorways. It's unsettling.",
    },
  ],
});

// The other tag shapes: no colon, no self-close, the message as the tag's body, `>` inside a value, curly quotes.
assert.deepEqual(dm('A <dm character="Raven" message="hi" /> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: "hi" }],
});
assert.deepEqual(dm('A <dm: character="Raven" message="8 > 7, \\"right\\"?"> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: '8 > 7, "right"?' }],
});
assert.deepEqual(dm('A <dm character="Raven">See you at 8.\nBring snacks.</dm> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: "See you at 8.\nBring snacks." }],
});
assert.deepEqual(dm("A <dm: character=“Raven” message=“quiet > loud”/> B"), {
  text: "A  B",
  dms: [{ character: "Raven", message: "quiet > loud" }],
});
// Two DMs, one of each form, keep their order.
assert.deepEqual(
  dm('<dm character="Jessica" message="one" />\n[dm: character="Raven" message="two"]').dms.map((d) => d.message),
  ["one", "two"],
);
// A tag without a character or message, and plain `<dm>`, are prose.
assert.equal(dm("Text me <dm me later> or <dm>soon</dm>.").text, "Text me <dm me later> or <dm>soon</dm>.");
assert.deepEqual(dm("Text me <dm me later>.").dms, []);
// An unfinished tag is left as text, like an unfinished bracket.
assert.equal(dm('Hi <dm: character="Raven" message="oops').text, 'Hi <dm: character="Raven" message="oops');

// The reply path resolves the target and strips the tag; a cardless target gets the visible fallback.
{
  const parsed = await parseRoleplayDmReplyCommands(mimoOne, {
    charInfo: [{ id: "raven", name: "Raven" }],
    listCharacters: async () => [],
  });
  assert.equal(parsed.commands.length, 1);
  assert.equal(parsed.commands[0]!.resolvedCharacterId, "raven");
  assert.ok(!parsed.text.includes("<dm"), parsed.text);
  assert.equal(parsed.activity.length, 1);
}

// While streaming, the tag never shows, however the chunks split it, and prose around it does.
const streamed = (text: string, size: number) => {
  const filter = new RoleplayCommandStreamFilter();
  let out = "";
  for (let i = 0; i < text.length; i += size) out += filter.push(text.slice(i, i + size));
  return out + filter.flush();
};
for (const size of [1, 2, 3, 7, 1000]) {
  const out = streamed(mimoTwo, size);
  assert.ok(!out.includes("<dm") && !out.includes("hello like a normal person"), `size ${size}: ${out}`);
  assert.ok(out.startsWith("*A moment later, your phone buzzes.*") && out.endsWith("There."), `size ${size}: ${out}`);
  const body = streamed('A <dm character="Raven">See you\nat 8</dm> B', size);
  assert.equal(body, "A  B", `size ${size}`);
  assert.equal(
    streamed("Text me <dm me later>, a < b, <dm>x</dm> <d", size),
    "Text me <dm me later>, a < b, <dm>x</dm> <d",
  );
  assert.equal(streamed("Ends with <dm", size), "Ends with <dm");
}

console.log("roleplay-dm-command-forms: ok");
