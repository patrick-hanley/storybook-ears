// What plays, and when: the toys' timing (brain/director.py in the toys' repo), with a phone speaker where the toys were.
//
// One sound at a time, in the order asked for. A sound still playing gives way to the next one once it has had its
// 1.2 s; several sounds for one sentence get 1.3 s each; a very short one plays twice ("woof woof").
// `out.start(recording, {seconds, fade, twice})` starts the sound and returns {stop()}; `clock` is {now(), after(s, fn)
// -> cancel()}. Both are handed in so the timing can be checked without a browser.

export function makePlayer({ rules, timing, sounds, out, clock, onSound = () => {} }) {
  const available = new Set(Object.keys(sounds));
  let last = new Map(), turn = new Map(), told = [], pieces = [];
  let queue = [], current = null;

  const lately = (s) => [...last].filter(([, t]) => clock.now() - t < s).map(([n]) => n);

  function next() {
    current = null;
    const item = queue.shift();
    if (!item) return;
    const limit = item.several || queue.length ? timing.severalS : timing.soundMaxS;
    const full = sounds[item.recording].seconds;
    const twice = full < timing.twiceUnderS;
    const seconds = Math.min(full, limit);
    const handle = out.start(item.recording, { seconds, fade: full > limit ? Math.min(timing.fadeS, limit / 3) : 0, twice });
    const me = { handle, started: clock.now(), cancel: null };
    me.cancel = clock.after(twice ? seconds * 2 + 0.12 : seconds, () => current === me && next());
    current = me;
    onSound(item.name, item.recording);
  }

  function cut(me) {
    if (current !== me) return;
    me.cancel();
    me.handle.stop();
    next();
  }

  function play(names) {
    for (const name of names) {
      last.set(name, clock.now());       // a repeat is judged by the sound, not by which recording of it played
      turn.set(name, (turn.get(name) ?? -1) + 1);
      queue.push({ name, recording: rules.variant(name, turn.get(name), available), several: names.length > 1 });
    }
    if (!current) return next();
    const me = current;                  // "barked" must not wait for the whole bray
    clock.after(Math.max(0, me.started + timing.cutAfterS - clock.now()), () => cut(me));
  }

  // The words of one sentence, as the reader paused. Returns the sounds it started.
  function heard(text) {
    told.push(text);
    const now = clock.now();
    const opts = { available, skip: lately(timing.repeatS), rest: lately(timing.mentionRepeatS) };
    let names = rules.pickAll(text, opts);
    // A reader's commas cut one sentence into pieces ("Trip," / "trap,"), and a sound's words can straddle the cut:
    // the pieces of the last few seconds are also read as one.
    pieces = pieces.filter((p) => now - p.at < timing.joinS);
    if (!names.length && pieces.length) {
      names = rules.pickAll([...pieces.map((p) => p.text), text].join(' '), { ...opts, skip: [...opts.skip, ...pieces.flatMap((p) => p.names)] });
    }
    pieces = [...pieces.slice(-6), { at: now, text, names }];
    names = rules.trollStory(names, told.join(' '));
    if (names.length) play(names);
    return names;
  }

  function quiet() {
    queue = [];
    if (current) {
      current.cancel();
      current.handle.stop();
      current = null;
    }
  }

  // A new story: nothing has been played lately and no troll has been named.
  function fresh() {
    quiet();
    last = new Map();
    turn = new Map();
    told = [];
    pieces = [];
  }

  return { heard, quiet, fresh };
}
