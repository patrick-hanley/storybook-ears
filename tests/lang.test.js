// Other languages' sound rules (docs/lang/<code>/rules.json), checked against sentences written for each (tests/lang/<code>.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { makeRules } from '../docs/rules.js';
import { STRINGS, LISTENS } from '../docs/i18n.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const english = read('../docs/rules.json'), names = new Set(english.cues.map((c) => c[0]));
const dir = new URL('../docs/lang/', import.meta.url);
const codes = existsSync(dir) ? readdirSync(dir).filter((c) => existsSync(new URL(`${c}/rules.json`, dir))) : [];

for (const code of codes) {
  const data = { ...read(`../docs/lang/${code}/rules.json`), timing: english.timing, borrows: english.borrows };
  const rules = makeRules(data), cases = read(`lang/${code}.json`);
  test(`${code}: every sound is one the page has, and each is named once`, () => {
    const seen = data.cues.map((c) => c[0]);
    assert.deepEqual(seen.filter((n) => !names.has(n)), []);
    assert.deepEqual(seen.filter((n, i) => seen.indexOf(n) !== i), []);
    assert.ok(seen.length >= 60, `${seen.length} sounds have words; 60 at least`);
  });
  test(`${code}: the right sounds for ${cases.cases.length} sentences`, () => {
    assert.ok(cases.cases.length >= 80);
    const wrong = cases.cases.map(([said, want]) => [said, want, rules.pickAll(said)]).filter(([, want, got]) => JSON.stringify(want) !== JSON.stringify(got));
    assert.deepEqual(wrong, []);
  });
  test(`${code}: the story's end, and "stop", are heard only when meant`, () => {
    assert.deepEqual(cases.ends.filter((s) => !rules.isEnd(s)), []);
    assert.deepEqual(cases.notEnds.filter((s) => rules.isEnd(s)), []);
    assert.deepEqual(cases.stops.filter((s) => !rules.isStop(s)), []);
    assert.deepEqual(cases.notStops.filter((s) => rules.isStop(s)), []);
  });
  test(`${code}: the page listens in it, and the word it tells the reader to say does end the story`, () => {
    assert.ok(LISTENS[code]);
    const said = STRINGS[code].sayEnd.match(/[“«„「"]\s*([^”»“」"]+?)\s*[”»“」"]/);
    assert.ok(said && rules.isEnd(said[1]), STRINGS[code].sayEnd);
  });
  test(`${code}: six stories written out, with the sounds each line should make`, () => {
    assert.equal(Object.keys(cases.stories).length, 6);
    for (const lines of Object.values(cases.stories)) for (const [said, pause, want] of lines) {
      assert.equal(typeof said, 'string'); assert.ok(pause > 0); assert.ok(Array.isArray(want));
    }
  });
}
