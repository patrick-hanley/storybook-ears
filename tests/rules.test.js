// The page chooses the same sounds as the toys: tests/parity.json holds the toys' own answers (tools/sync.py asks their code).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeRules } from '../docs/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const rules = makeRules(read('../docs/rules.json'));
const parity = read('./parity.json');

test('every checked sentence gets the sounds the toys give it', () => {
  assert.ok(parity.picks.length > 300, 'the sync wrote the sentences');
  for (const { text, skip, rest, want } of parity.picks) {
    assert.deepEqual(rules.pickAll(text, { skip, rest }), want, `${text} (skip ${skip}, rest ${rest})`);
  }
});

test('"the end" and "stop" are heard as the toys hear them', () => {
  for (const { text, end, stop } of parity.says) {
    assert.equal(rules.isEnd(text), end, `end: ${text}`);
    assert.equal(rules.isStop(text), stop, `stop: ${text}`);
  }
  assert.ok(parity.says.some((s) => s.end) && parity.says.some((s) => s.stop));
});

test('"at the end" alone might be the end, and only that', () => {
  for (const text of ['at the end', 'At the end.', 's at the end']) assert.ok(rules.mightEnd(text) && !rules.isEnd(text), text);
  for (const text of ['the end', 'at the end of the lane', 'he sat at the end', 'the dog barked']) assert.ok(!rules.mightEnd(text), text);
});

test('recordings of one sound take turns, and the troll borrows the dinosaur', () => {
  for (const { name, n, have, want } of parity.turns) assert.equal(rules.variant(name, n, new Set(have)), want, `${name} ${n}`);
});

test('a roar is the troll\'s in a story with a troll and no dinosaur', () => {
  for (const { names, story, want } of parity.trolls) assert.deepEqual(rules.trollStory(names, story), want, story);
});

test('a recording that does not exist is not chosen', () => {
  assert.deepEqual(rules.pickAll('The rain fell and the dog barked.', { available: new Set(['dog']) }), ['dog']);
});
