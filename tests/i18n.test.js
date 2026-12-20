// The page's words: every language has every id, and the language is chosen the way the page says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { STRINGS, LANGS, LISTENS, pick, t, dirOf, soundName } from '../docs/i18n.js';
import { SOUND_NAMES } from '../docs/sound-names.js';

const ids = Object.keys(STRINGS.en);
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort();

test('there are 16 languages, each with its own name', () => {
  assert.equal(LANGS.length, 16);
  assert.deepEqual(LANGS.map((l) => l.code).sort(), Object.keys(STRINGS).sort());
  assert.ok(LANGS.every((l) => l.name.trim()));
});

for (const { code } of LANGS) {
  test(`${code}: same ids as English, none empty, same {placeholders}`, () => {
    const mine = STRINGS[code];
    assert.deepEqual(ids.filter((k) => !(k in mine)), [], 'missing');
    assert.deepEqual(Object.keys(mine).filter((k) => !(k in STRINGS.en)), [], 'extra');
    for (const k of ids) {
      assert.ok(typeof mine[k] === 'string' && mine[k].trim(), `${code}.${k} is empty`);
      assert.deepEqual(holes(mine[k]), holes(STRINGS.en[k]), `${code}.${k} placeholders`);
    }
  });
}

test('every sound has a name in every language', () => {
  const sounds = Object.keys(JSON.parse(readFileSync(new URL('../docs/sounds.json', import.meta.url))));
  const base = [...new Set(sounds.map((s) => s.replace(/\d+$/, '')))];
  for (const { code } of LANGS) {
    for (const b of base) assert.ok(SOUND_NAMES[code][b]?.trim(), `${code}.${b}`);
    assert.deepEqual(Object.keys(SOUND_NAMES[code]).sort(), Object.keys(SOUND_NAMES.en).sort());
  }
  assert.equal(soundName('es', 'rooster3'), 'Gallo');
  assert.equal(soundName('de', 'nothing_here2'), 'Nothing here');
});

test('pick: ?lang= wins, then saved, then the phone, then English', () => {
  assert.equal(pick('?lang=de', 'fr', ['es']), 'de');
  assert.equal(pick('?lang=xx', 'fr', ['es']), 'fr');
  assert.equal(pick('', 'fr', ['es']), 'fr');
  assert.equal(pick('', null, ['pt-BR', 'en']), 'pt');
  assert.equal(pick('', null, ['zh-TW']), 'zh');
  assert.equal(pick('', null, ['tlh', 'sw-KE']), 'sw');
  assert.equal(pick('', 'xx', ['tlh']), 'en');
  assert.equal(pick('', null, []), 'en');
  assert.equal(pick('?lang=AR', null, []), 'ar');
});

test('t fills {name}, falls back to English, and dirOf mirrors Arabic only', () => {
  assert.equal(t('en', 'mbOf', { done: 3, total: 60 }), '3 of 60\u00a0MB');
  assert.equal(t('xx', 'stop'), 'Stop');
  assert.equal(t('en', 'nothing'), 'nothing');
  assert.equal(dirOf('ar'), 'rtl');
  assert.ok(LANGS.filter((l) => l.code !== 'ar').every((l) => dirOf(l.code) === 'ltr'));
});

test('a language is listened to only where its words, its recogniser and its checked sentences all exist', () => {
  assert.equal(LISTENS.en, 60);
  for (const [code, mb] of Object.entries(LISTENS)) {
    if (code === 'en') continue;
    const dir = new URL(`../docs/lang/${code}/`, import.meta.url);
    const model = JSON.parse(readFileSync(new URL('model.json', dir)));
    assert.ok(existsSync(new URL('rules.json', dir)) && existsSync(new URL(`lang/${code}.json`, import.meta.url)), code);
    if (!existsSync(new URL('tokens.txt', dir))) continue;     // a copy of the page without the models (tests/test_sync.py)
    for (const part of Object.values(model.files).flat()) assert.ok(statSync(new URL(part, dir)).size < 100e6, `${code}/${part}: under GitHub's 100 MB a file`);
    assert.equal(Object.values(model.files).flat().reduce((n, part) => n + statSync(new URL(part, dir)).size, 0), model.bytes);
    assert.equal(mb, Math.round((model.bytes + 14.8e6) / 1e6), `${code}: the megabytes the page says it fetches (model and the 15 MB engine)`);
  }
});
