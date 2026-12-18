// Offline human evaluation. No provider calls. Keep the input and both files private.
// node scripts/mari-voice-eval.mjs prepare trials.json cards.json key.json
// A trial has task (opaque scenario ID), runtime, model, preset, repeat (1..N),
// question, firstReply, stateVerified and firstPass. Include failed attempts with
// an empty reply. Get stateVerified from independent fixture checks, never Mari.
// Give the reviewer only cards.json. Fill guess, goal, accurate and natural.
// node scripts/mari-voice-eval.mjs score reviewed.json key.json
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { MARI_PRESET_IDS } from "../packages/shared/src/types/professor-mari-workspace.ts";

export function prepare(trials) {
  assert.ok(Array.isArray(trials) && trials.length, "No trials");
  const key = [];
  const cards = [];
  const seen = new Set();
  const groups = new Map();
  for (const row of trials) {
    const { task, runtime, model, preset, repeat, question, firstReply, stateVerified, firstPass } = row;
    for (const value of [task, runtime, model, question]) assert.ok(typeof value === "string" && value.trim());
    assert.ok(MARI_PRESET_IDS.includes(preset));
    assert.ok(Number.isInteger(repeat) && repeat > 0);
    assert.equal(typeof firstReply, "string");
    assert.equal(typeof stateVerified, "boolean");
    assert.equal(typeof firstPass, "boolean");
    const scenario = JSON.stringify([task, runtime, model]);
    const instance = JSON.stringify([scenario, preset, repeat]);
    assert.ok(!seen.has(instance), "Duplicate trial");
    seen.add(instance);
    const group = groups.get(scenario) ?? { question, count: 0, repeats: 0 };
    assert.equal(group.question, question, "Question changed within scenario");
    group.count++;
    group.repeats = Math.max(group.repeats, repeat);
    groups.set(scenario, group);
    const id = randomUUID();
    key.push({ id, task, runtime, model, preset, repeat, stateVerified, firstPass, answered: !!firstReply.trim() });
    cards.push({ id, question, answer: firstReply, guess: null, goal: null, accurate: null, natural: null });
  }
  for (const { count, repeats } of groups.values()) {
    assert.ok(repeats >= 2, "Use independent repeats for every persona");
    assert.equal(count, repeats * MARI_PRESET_IDS.length, "Missing persona or repeat. Include failed attempts.");
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return { key, review: { choices: [...MARI_PRESET_IDS, "generic", "unclear"], cards } };
}

export function score({ cards }, key) {
  const byId = new Map(cards.map((card) => [card.id, card]));
  assert.ok(
    key.length &&
      cards.length === key.length &&
      byId.size === cards.length &&
      new Set(key.map((k) => k.id)).size === key.length,
  );
  const results = new Map();
  for (const { id, task, runtime, model, preset, stateVerified, firstPass, answered } of key) {
    const card = byId.get(id);
    assert.ok(card, "Unknown or missing review");
    if (answered) {
      assert.ok([...MARI_PRESET_IDS, "generic", "unclear"].includes(card.guess), "Unscored voice");
      for (const value of [card.goal, card.accurate, card.natural])
        assert.equal(typeof value, "boolean", "Missing task, accuracy or naturalness grade");
    }
    const cell = JSON.stringify([runtime, model, preset]);
    const group = results.get(cell) ?? {
      runtime,
      model,
      preset,
      total: 0,
      identified: 0,
      taskPassed: 0,
      joint: 0,
      guesses: {},
      tasks: new Map(),
    };
    const guess = answered ? card.guess : "unanswered";
    const taskPassed = answered && firstPass && stateVerified && card.goal && card.accurate;
    const joint = taskPassed && guess === preset && card.natural;
    group.total++;
    group.guesses[guess] = (group.guesses[guess] ?? 0) + 1;
    if (guess === preset) group.identified++;
    if (taskPassed) group.taskPassed++;
    if (joint) group.joint++;
    group.tasks.set(task, (group.tasks.get(task) ?? true) && joint);
    results.set(cell, group);
  }
  return [...results.values()].map(({ tasks, ...counts }) => ({
    ...counts,
    scenarios: tasks.size,
    allRepeatsPassed: [...tasks.values()].filter(Boolean).length,
    failedScenarios: [...tasks].filter(([, ok]) => !ok).map(([id]) => id),
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , command, input, output, privateKey] = process.argv;
  const read = (file) => JSON.parse(readFileSync(file, "utf8"));
  const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  if (command === "prepare") {
    assert.ok(input && output && privateKey, "Specify trials, cards and key paths");
    const { key, review } = prepare(read(input));
    save(privateKey, key);
    save(output, review);
  } else if (command === "score") {
    console.log(JSON.stringify(score(read(input), read(output)), null, 2));
  } else throw Error("Use prepare or score. See the header for the input format.");
}
