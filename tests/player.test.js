// The toys' timing, on a clock the test moves by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeRules } from '../docs/rules.js';
import { makePlayer } from '../docs/player.js';

const data = JSON.parse(readFileSync(new URL('../docs/rules.json', import.meta.url)));

function rig(sounds) {
  let now = 0, timers = [];
  const log = [];        // [time, 'start' | 'stop', recording, options]
  const clock = {
    now: () => now,
    after(s, fn) {
      const t = { at: now + s, fn };
      timers.push(t);
      return () => { timers = timers.filter((x) => x !== t); };
    },
  };
  const out = { start: (rec, o) => (log.push([now, 'start', rec, o]), { stop: () => log.push([now, 'stop', rec]) }) };
  const player = makePlayer({ rules: makeRules(data), timing: data.timing, sounds, out, clock });
  const pass = (s) => {
    const until = now + s;
    for (;;) {
      const due = timers.filter((t) => t.at <= until + 1e-9).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter((t) => t !== due);
      now = due.at;
      due.fn();
    }
    now = until;
  };
  const started = () => log.filter((e) => e[1] === 'start').map((e) => [Math.round(e[0] * 100) / 100, e[2]]);
  return { player, pass, log, started };
}

const S = (o) => Object.fromEntries(Object.entries(o).map(([k, seconds]) => [k, { seconds }]));

test('the same sentence twice within ten seconds plays its sound once', () => {
  const r = rig(S({ dog: 2 }));
  r.player.heard('The dog barked.');
  r.pass(5);
  r.player.heard('The dog barked.');
  r.pass(6);
  r.player.heard('The dog barked.');
  assert.deepEqual(r.started(), [[0, 'dog'], [11, 'dog']]);
});

test('a sound played lately comes back on its sound word, not on its name', () => {
  const r = rig(S({ goat: 2 }));
  r.player.heard('The goat bleated loudly.');
  r.pass(20);
  assert.deepEqual(r.player.heard('The little Billy Goat reached the bridge.'), []);
  assert.deepEqual(r.player.heard('The goat bleated again.'), ['goat']);
});

test('recordings take turns', () => {
  const r = rig(S({ owl: 2, owl2: 2, owl3: 2 }));
  for (let i = 0; i < 4; i++) {
    r.player.heard('The owl hooted.');
    r.pass(11);
  }
  assert.deepEqual(r.started().map((e) => e[1]), ['owl', 'owl2', 'owl3', 'owl']);
});

test('the troll takes turns with the dinosaur\'s roar', () => {
  const r = rig(S({ troll: 2, dino_roar: 2 }));
  r.player.heard('A troll lived under the bridge.');
  r.pass(50);
  r.player.heard('The troll roared.');
  assert.deepEqual(r.started().map((e) => e[1]), ['troll', 'dino_roar']);
});

test('a roar is the troll\'s once the story has a troll', () => {
  const r = rig(S({ troll: 2, dino_roar: 2, bridge_creak: 2 }));
  r.player.heard('A troll lived under the rickety bridge.', {});
  r.pass(50);
  assert.deepEqual(r.player.heard('Suddenly there was a huge roar.'), ['troll']);
});

test('a playing sound gives way to the next once it has had 1.2 s', () => {
  const r = rig(S({ donkey: 3, dog: 3 }));
  r.player.heard('The donkey brayed.');
  r.pass(0.5);
  r.player.heard('The dog barked.');
  r.pass(5);
  assert.deepEqual(r.started(), [[0, 'donkey'], [1.2, 'dog']]);
  assert.deepEqual(r.log.find((e) => e[1] === 'stop'), [1.2, 'stop', 'donkey']);
});

test('several sounds for one sentence get 1.3 s each, in order, with a fade', () => {
  const r = rig(S({ donkey: 3, dog: 3, cat: 1 }));
  r.player.heard('The donkey brayed, the dog barked and the cat mewed.');
  r.pass(10);
  assert.deepEqual(r.started(), [[0, 'donkey'], [1.3, 'dog'], [2.6, 'cat']]);
  assert.equal(r.log[0][3].seconds, 1.3);
  assert.ok(Math.abs(r.log[0][3].fade - 1.3 / 3) < 1e-9);
  assert.equal(r.log.at(-1)[3].fade, 0);
});

test('a sound alone plays whole, and a long one fades out at ten seconds', () => {
  const r = rig(S({ rain: 14, dog: 2 }));
  r.player.heard('The rain fell.');
  assert.deepEqual([r.log[0][3].seconds, r.log[0][3].fade], [10, 0.8]);
  r.pass(60);
  r.player.heard('The dog barked.');
  assert.deepEqual([r.log.at(-1)[3].seconds, r.log.at(-1)[3].fade], [2, 0]);
});

test('a very short sound plays twice', () => {
  const r = rig(S({ dog: 0.5, cat: 2 }));
  r.player.heard('The dog barked.');
  assert.equal(r.log[0][3].twice, true);
  r.pass(60);
  r.player.heard('The cat mewed.');
  assert.equal(r.log.at(-1)[3].twice, false);
});

test('pieces of one sentence that arrive apart are read together', () => {
  const r = rig(S({ big_splash: 2 }));
  assert.deepEqual(r.player.heard('and tossed him'), []);
  r.pass(1);
  assert.deepEqual(r.player.heard('into the river'), ['big_splash']);
});

test('quiet stops the sound and empties the queue; a fresh story forgets what was played', () => {
  const r = rig(S({ donkey: 3, dog: 3 }));
  r.player.heard('The donkey brayed and the dog barked.');
  r.player.quiet();
  r.pass(5);
  assert.deepEqual(r.started(), [[0, 'donkey']]);
  assert.deepEqual(r.player.heard('The dog barked.'), []);        // still within its ten seconds
  r.player.fresh();
  assert.deepEqual(r.player.heard('The dog barked.'), ['dog']);
});
