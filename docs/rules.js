// Which sounds fit which words: the toys' rules (brain/story.py in the toys' repo), read from rules.json.
// The word table is copied as data by tools/sync.py; this file is the choosing, and tests/parity.json holds the toys' own
// answers for every checked sentence, so a difference fails the sync.

export function norm(text) {
  return (text || '').toLowerCase().replace(/’/g, "'").replace(/'/g, '').replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean).join(' ');
}

// Other languages (docs/lang/<code>/rules.json says which): `plain` is Latin letters with the accents taken off, so the
// same patterns work ("cantó" is "canto"); `unicode` keeps the letters of any script; `cjk` is a script written
// without spaces. In these an apostrophe parts two words ("l'histoire").
const LETTER = '[\\p{L}\\p{M}\\p{N}]';
export function normFor(script, fold = []) {
  if (!script) return norm;
  return (text) => {
    let t = (text || '').toLowerCase().normalize(script === 'plain' ? 'NFD' : 'NFC');
    for (const [a, b] of fold) t = t.split(a).join(b);
    if (script === 'plain') t = t.replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9 ]/g, ' ');
    else t = t.replace(/[^\p{L}\p{M}\p{N} ]/gu, ' ');
    if (script === 'cjk') return t.replace(/ /g, '');
    return t.split(' ').filter(Boolean).join(' ');
  };
}
// A pattern written with \b and \w, made to mean the same for any script's letters.
function widen(p, script) {
  if (!script || script === 'plain') return p;
  const edge = script === 'cjk' ? '' : `(?:(?<!${LETTER})(?=${LETTER})|(?<=${LETTER})(?!${LETTER}))`;
  return p.replace(/\\b/g, edge).replace(/\\w/g, LETTER);
}

export function makeRules(data) {
  const script = data.script || '', wide = script && script !== 'plain' ? 'u' : '';
  const norm = normFor(script, data.fold);
  const rx = (p, flags = '') => new RegExp(widen(p, script), flags + wide);
  const cues = data.cues.map(([name, act, thing]) => [name, act ? rx(`\\b(?:${act})\\b`, 'g') : null, thing ? rx(`\\b(?:${thing})\\b`, 'g') : null]);
  const NOT = rx(data.not), NOT_CLAUSE = rx(data.notClause), LIKE = rx(data.like);
  const CLAUSE_WORD = rx(data.clauseWord, 'g'), CLAUSE_MARK = rx(data.clauseMark);
  const TROLL = rx(data.troll), DINO = rx(data.dino);
  const END = rx(data.end, 'i'), END_SAID = rx(data.endSaid), END_ALONE = rx(data.endAlone);
  const REPORTED = rx(data.reported), STOP = rx(data.stop), STOP_NOT = rx(data.stopNot);

  // The words, and where each clause starts in them. The marks are found before the punctuation goes; a recogniser that
  // writes no commas leaves only the clause words.
  function clauses(text) {
    let t = '';
    const starts = [0];
    for (const piece of (text || '').split(CLAUSE_MARK)) {
      const p = norm(piece);
      if (p) {
        t += (t ? ' ' : '') + p;
        starts.push(t.length);
      }
    }
    for (const m of t.matchAll(CLAUSE_WORD)) starts.push(m.index + m[0].length);
    return [t, starts];
  }

  const silenced = (t, starts, at) => NOT_CLAUSE.test(t.slice(Math.max(...starts.filter((s) => s <= at)), at));

  // Every sound the words call for, in the order they are read, `most` at the most. A sound word ("barked") or a named
  // thing ("the meadow") counts; one word makes one sound and one name makes one sound; a "not" silences what follows it
  // to the end of its clause. `available`: the recordings that exist; `skip`: played a moment ago; `rest`: played lately,
  // so only the sound word brings it back.
  function pickAll(text, { available = null, skip = [], rest = [], most = data.timing.most } = {}) {
    const [t, starts] = clauses(text);
    const found = new Map(), acts = new Map(), things = new Map(), named = new Set();
    for (const [name, act, thing] of cues) {
      if ((available && !available.has(name)) || skip.includes(name)) continue;
      let quiet = false;
      for (const [strong, re] of [[true, act], [false, thing]]) {
        if (!re || quiet) continue;
        for (const m of t.matchAll(re)) {
          const at = m.index, end = at + m[0].length, before = t.slice(0, at).trimEnd();
          if (LIKE.test(before)) continue;
          if (silenced(t, starts, at) || (strong && NOT.test(before))) {
            quiet = quiet || strong;
            continue;
          }
          if (!strong && rest.includes(name)) {
            named.add(name);
            break;
          }
          found.set(name, Math.min(found.has(name) ? found.get(name) : at, at));
          if (strong) {
            if (!acts.has(at)) acts.set(at, []);
            acts.get(at).push(name);
          } else {
            named.add(name);
            if (!things.has(end)) things.set(end, []);
            things.get(end).push([at, name]);
          }
          break;
        }
      }
    }
    for (const same of acts.values()) {
      const keep = same.find((n) => named.has(n)) ?? same[0];
      for (const n of same) if (n !== keep) found.delete(n);
    }
    const did = new Set([...acts.values()].flat().filter((n) => found.has(n)));
    for (const same of things.values()) {
      const first = [...same].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))[0][1];
      const keep = (same.find(([, n]) => did.has(n)) || [0, first])[1];
      for (const [, n] of same) if (n !== keep && !did.has(n)) found.delete(n);
    }
    return [...found.keys()].sort((a, b) => found.get(a) - found.get(b)).slice(0, most);
  }

  // The n-th recording of this sound that exists: owl, owl2, owl3 take turns, and the troll borrows the dinosaur's roar.
  function variant(name, n, available) {
    const all = [...(available || [])].sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    const have = [name, ...(data.borrows[name] || [])].flatMap((root) => all.filter((v) => new RegExp(`^${root}\\d*$`).test(v)));
    return have.length ? have[n % have.length] : name;
  }

  // In a story with a troll and no dinosaur, a roar is the troll's.
  function trollStory(names, storySoFar) {
    const t = norm(storySoFar);
    return names.includes('dino_roar') && TROLL.test(t) && !DINO.test(t) ? names.map((n) => (n === 'dino_roar' ? 'troll' : n)) : names;
  }

  function isEnd(text) {
    const t = norm(text);
    if (END.test((text || '').replace(/’/g, "'").trim()) || END_SAID.test(t)) return true;
    return END_ALONE.test(t) && !data.endAloneNot.includes(t.split(' ')[0]);
  }

  // "At the end." on its own: the toys take that for the story going on ("at the end of the lane"), but a phone across the
  // room hears a plain "The end." this way (iPhone, Dec 19). The page ends only if nothing follows it.
  function mightEnd(text) {
    // A stray letter in front is the tail of the sentence before ("s at the end", iPhone, Dec 26).
    const t = norm(text).replace(/^[b-hj-z] (?=\w+ \w+ \w+$)/, ''), words = t.split(' ');
    return !isEnd(text) && words.length === 3 && END_ALONE.test(t) && data.endAloneNot.includes(words[0]);
  }

  // "Stop!" is the reader talking to the page; '"Stop!" cried the wolf' and "the bus stop" are the story.
  function isStop(text) {
    const t = norm(text), words = t ? t.split(' ').length : 0;
    return words > 0 && words <= data.commandMaxWords && !REPORTED.test(t) && words <= data.stopMaxWords && STOP.test(t) && !STOP_NOT.test(t);
  }

  return { pickAll, variant, trollStory, isEnd, mightEnd, isStop };
}
