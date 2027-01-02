// The phone app's connect screen (mobile/connect/): the address a user types becomes the origin the app checks,
// saves and keeps its web view on.
import assert from "node:assert/strict";
import { normalizeAddress, scannedAddress } from "../../../mobile/connect/address.mjs";

const accepted = [
  // No scheme: http, since an Engine on a home network has no certificate.
  ["192.168.1.50:7860", "http://192.168.1.50:7860"],
  ["  192.168.1.50:7860  ", "http://192.168.1.50:7860"],
  ["localhost:7860", "http://localhost:7860"],
  ["my-pc:7860/", "http://my-pc:7860"],
  ["marinara.example.com", "http://marinara.example.com"],
  ["[::1]:7860", "http://[::1]:7860"],
  ["100.101.102.103:7860", "http://100.101.102.103:7860"],
  // A scheme the user typed stays; the host is lower-cased and a default port dropped.
  ["https://Marinara.Example.com", "https://marinara.example.com"],
  ["HTTP://192.168.1.50:7860", "http://192.168.1.50:7860"],
  ["http://192.168.1.50:80", "http://192.168.1.50"],
  ["https://marinara.example.com:443/", "https://marinara.example.com"],
  // Only the origin: the Engine is served from its root, so a pasted page link opens the Engine.
  ["http://192.168.1.50:7860/chat/abc?x=1#top", "http://192.168.1.50:7860"],
];
for (const [input, origin] of accepted) {
  assert.deepEqual(normalizeAddress(input), { ok: true, origin }, `"${input}" should open ${origin}`);
}

const refused = [
  ["", "empty"],
  ["   ", "empty"],
  [undefined, "empty"],
  ["ftp://192.168.1.50", "scheme"],
  ["file:///sdcard/index.html", "scheme"],
  ["javascript:alert(1)", "scheme"],
  ["mailto:someone@example.com", "scheme"],
  ["intent://scan/#Intent;scheme=zxing;end", "scheme"],
  ["http://", "invalid"],
  ["192.168.1.50 :7860", "invalid"],
  ["http://exa mple.com", "invalid"],
  ["192.168.1.50:99999", "invalid"],
  // A password in the address would be saved in plain text; the app asks for it instead.
  ["http://alice:secret@192.168.1.50:7860", "credentials"],
  ["alice@192.168.1.50:7860", "credentials"],
];
for (const [input, reason] of refused) {
  assert.deepEqual(normalizeAddress(input), { ok: false, reason }, `"${input}" should be refused as ${reason}`);
}

// The connect box's scanner: a code holds an address only with its scheme, and by the rules above.
const codes = [
  ["http://192.168.1.50:7860", "http://192.168.1.50:7860"],
  ["HTTPS://Marinara.Example.com/chat/abc?x=1#top", "https://marinara.example.com"],
  [" http://192.168.1.50:7860\n", "http://192.168.1.50:7860"],
  ["", ""],
  ["192.168.1.50:7860", ""],
  ["marinara", ""],
  ["WIFI:T:WPA;S:Kitchen;P:secret;;", ""],
  ["javascript:alert(1)//http://192.168.1.50:7860", ""],
  ["intent://192.168.1.50:7860/#Intent;scheme=http;end", ""],
  ["http://alice:secret@192.168.1.50:7860", ""],
  ["http://192.168.1.50:99999", ""],
  ["Open http://192.168.1.50:7860", ""],
];
for (const [text, address] of codes) {
  assert.equal(scannedAddress(text), address, `a code with "${text}" should give "${address}"`);
}
