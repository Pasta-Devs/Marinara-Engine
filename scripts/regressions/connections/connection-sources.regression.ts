// QC panel 6 (p1-02, p4-07): New connection opens with an Online service / Proxy / On this computer selector.
// - a pasted key picks its service from an unambiguous prefix only (a bare `sk-` is many services' prefix);
// - an existing account opens the tab it belongs to;
// - the last chosen tab is remembered on this device.
import assert from "node:assert/strict";
import {
  readConnectionSource,
  serviceOfKey,
  sourceOfAccount,
  storeConnectionSource,
} from "../../../packages/client/src/lib/connection-sources.js";

const pad = "abcdefghijklmnopqrstuvwxyz0123456789";
assert.equal(serviceOfKey(`sk-ant-api03-${pad}`), "anthropic");
assert.equal(serviceOfKey(`sk-or-v1-${pad}`), "openrouter");
assert.equal(serviceOfKey(`sk-proj-${pad}`), "openai");
assert.equal(serviceOfKey(`AIzaSy${pad}`), "google");
assert.equal(serviceOfKey(`pst-${pad}`), "media:novelai");
assert.equal(serviceOfKey(`  sk-ant-api03-${pad}  `), "anthropic", "surrounding spaces from a paste are ignored");
// Ambiguous or not a key: no guess.
assert.equal(serviceOfKey(`sk-${pad}`), null, "a bare sk- key is also DeepSeek's and most proxies'");
assert.equal(serviceOfKey("sk-ant"), null, "a short search is not a key");
assert.equal(serviceOfKey(`sk-ant- ${pad}`), null, "a key has no spaces");
assert.equal(serviceOfKey(`openrouter ${pad}`), null);

assert.equal(sourceOfAccount("custom", "https://proxy.example.com/v1"), "proxy");
assert.equal(sourceOfAccount("custom", ""), "proxy");
assert.equal(sourceOfAccount("custom", "http://localhost:11434/v1"), "local");
assert.equal(sourceOfAccount("custom", "http://127.0.0.1:1234/v1"), "local");
assert.equal(sourceOfAccount("custom", "http://192.168.1.20:5001/v1"), "local", "a server on the home network");
assert.equal(sourceOfAccount("image_generation", "http://127.0.0.1:8188"), "local", "ComfyUI on this computer");
assert.equal(sourceOfAccount("custom", "https://oai.aihorde.net/v1", true), "service", "AI Horde is an online service");
assert.equal(sourceOfAccount("anthropic", "https://api.anthropic.com/v1"), "service");
assert.equal(sourceOfAccount("openai", ""), "service");

// Remembered per device, in localStorage.
const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  },
};
assert.equal(readConnectionSource(), null, "a device that never chose has no stored tab");
storeConnectionSource("local");
assert.equal(readConnectionSource(), "local");
store.set([...store.keys()][0]!, "nonsense");
assert.equal(readConnectionSource(), null, "an unknown stored value is ignored");

console.log("connection-sources: ok");
