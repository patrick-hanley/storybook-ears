// Storybook Ears: tap once, read aloud, and the phone adds the sounds.
// Nothing heard is stored, logged or sent anywhere, unless the reader agrees to the phone's own dictation.
import { makeRules } from './rules.js';
import { makePlayer } from './player.js';
import { loadEars, makeAudio } from './hear.js';
import { LANGS, LISTENS, pick, dirOf, t, soundName, saved, save } from './i18n.js';

const MODEL_CACHE = 'ears-model-1', LANG_CACHE = 'ears-lang-1';          // the same names as in sw.js
const BIG_MB = 152;                          // the larger English recogniser and the 15 MB engine
const ask = new URLSearchParams(location.search);
const typing = ask.has('type');              // the check mode: type a sentence, see how long the sound took
const $ = (id) => document.getElementById(id);
const stage = $('stage'), say = $('say'), more = $('more'), heard = $('heard'), go = $('go'), other = $('other');
const Dictation = window.SpeechRecognition || window.webkitSpeechRecognition;

// What each state says, as ids in i18n.js, and what its one big action is. `wide` lets a tap anywhere on the stage do it.
// `more: null` is the line that depends on whether the listening understands this language yet (see `ready`).
const STATES = {
  first: { say: 'readMe', more: null, go: 'fetchGo', wide: true },
  ready: { say: 'readMe', more: null, go: 'start', wide: true },
  waking: { say: 'waking', more: 'wakingMore' },
  fetching: { say: 'fetching', more: 'fetchingMore', busy: true },
  listening: { say: 'listening', more: 'listeningMore', go: 'stop' },
  paused: { say: 'paused', more: 'pausedMore', go: 'carryOn', wide: true },
  silent: { say: 'silent', more: 'silentMore', go: 'soundOn', wide: true },
  refused: { say: 'refused', more: 'refusedMore', go: 'again' },
  nomic: { say: 'nomic', more: 'nomicMore', go: 'again' },
  offline: { say: 'offline', more: 'offlineMore', go: 'again' },
  offer: { say: 'noEars', more: 'offerMore', go: 'useDictation', other: 'keepVoice' },
  swap: { say: 'phoneEars', more: 'swapMore', go: 'useDictation', other: 'keepVoice' },     // the reader asked to try the phone's own dictation
  declined: { say: 'declined', more: 'declinedMore', other: 'dictationAfter' },
  cannot: { say: 'noEars', more: 'cannotMore' },
  end: { say: 'end', more: 'endMore', go: 'again', wide: true },
  stopped: { say: 'stopped', more: 'stoppedMore', go: 'again', wide: true },
  idle: { say: 'stopped', more: 'idleMore', go: 'again', wide: true },
};

// The page's words. Which language, and the one place it is looked up.
let lang = pick(location.search, saved(), navigator.languages || [navigator.language]);
// The language the listening works in: the page's own where its stories are understood, English anywhere else.
// English's model is built in (docs/asr); another language's is its own files (docs/lang/<code>), fetched instead.
const hears = (code) => (LISTENS[code] ? code : 'en');
// ?model=big tries a larger English recogniser (docs/lang/big), fetched as files the way another language's is.
const big = ask.get('model') === 'big' && hears(lang) === 'en';
const pack = () => (big ? 'big' : hears(lang) === 'en' ? null : hears(lang));     // the folder of the model to fetch; null is the built-in English
const modelMb = () => (big ? BIG_MB : LISTENS[hears(lang)]);
const modelFile = () => (pack() ? `lang/${pack()}/tokens.txt` : 'asr/sherpa-onnx-wasm-main-asr.data');     // the last one fetched
let model = null;                            // { base, files, bytes } for loadEars; null is the built-in English
const T = (id, vars) => t(lang, id, { mb: modelMb(), ...vars });
const joined = (a, b) => (lang === 'zh' || lang === 'ja' ? a + b : `${a} ${b}`);
// "Say the end" is only true where the listening understands the language; elsewhere the page says what it does understand.
const readyMore = () => joined(T('moreReady'), LISTENS[lang] ? T('sayEnd') : T('listensIn'));
const moreFirst = () => (LISTENS[lang] ? T('moreFirst') : joined(T('moreFirst'), T('listensIn')));
const moreOf = (name, id) => (id ? T(id) : STATES[name].more ? T(STATES[name].more) : name === 'first' ? moreFirst() : readyMore());

let shown = false, state = 'ready', rules, timing, sounds, player, audio, ears, earsReady = false, dictation = null;
let moreId = null, lagLine = () => T('lagNone');      // what the line under the moon and the timing line say, kept to be said again in another language
const OPEN = ['listening', 'waking', 'fetching'];      // the states with the microphone open
let lock = null, lastWords = 0, idleTimer = null, sayTimer = null, played = false, agreed = false, pending = null;
let home = 'ready';                          // where the page rests before it listens: 'first' until the model is kept
const RESTING = ['first', 'ready', 'end', 'stopped', 'idle'];
// The switch under the big button: try the phone's own dictation, or go back to this page's listening.
const swapId = (name) => (RESTING.includes(name) && Dictation && !typing ? (agreed ? 'usePage' : 'tryPhone') : null);
const lags = [];

// The big line is sized so its longest word fits the screen: --words is that word's width in half-ems (a Chinese or Japanese character is two; Indian scripts count their marks).
function setSay(text) {
  const width = (w) => (/[\u3000-\u9fff\uac00-\ud7af]/.test(w) ? 2 : /[\u0900-\u0dff]/.test(w) ? w.length : w.replace(/\p{M}/gu, '').length);
  say.textContent = text;
  say.style.setProperty('--words', Math.max(1, ...text.split(/\s+/).map(width)));
}

function show(name, override) {
  const s = STATES[name];
  state = name;
  shown = true;
  moreId = override ?? null;
  stage.dataset.state = name;
  stage.classList.toggle('wide', !!s.wide);
  stage.classList.remove('sounding');
  clearTimeout(sayTimer);
  setSay(T(s.say));
  more.textContent = moreOf(name, override);
  go.hidden = !s.go && !s.busy;
  go.disabled = !!s.busy;
  go.style.setProperty('--done', 0);
  $('golabel').textContent = s.busy ? T('mbOf', { done: 0, total: modelMb() }) : s.go ? T(s.go) : '';
  const otherId = s.other || swapId(name);
  other.hidden = !otherId;
  other.textContent = otherId ? T(otherId) : '';
  $('promise').textContent = T(name === 'offer' || name === 'swap' || agreed ? 'away' : 'here');
  $('recordings').hidden = OPEN.includes(name) || name === 'offer' || name === 'swap';
  $('langbtn').hidden = OPEN.includes(name);          // never while the microphone is open
  if (name !== 'listening') {
    heard.textContent = '';
    stage.style.setProperty('--level', 0);
  }
}

// A sound started: its name takes the screen for as long as it plays.
function sounded(name, recording) {
  if (pending) {                           // check mode: the wait from the reader's last word to this sound
    const p = pending;
    pending = null;
    audio.warm([recording]).then(() => timed(p.sinceMs + Date.now() - p.at + 20));
  }
  if (state !== 'listening') return;
  played = true;
  more.textContent = '';
  setSay(soundName(lang, name));
  $('say').dataset.sound = name.replace(/\d+$/, '');     // the sound itself, whatever language its name is shown in (the checks read this)
  stage.classList.remove('sounding');
  void stage.offsetWidth;                  // so the swell starts again for a second sound
  stage.classList.add('sounding');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => {
    if (state !== 'listening') return;
    stage.classList.remove('sounding');
    setSay(T('listening'));
  }, Math.max(1300, Math.min(sounds[recording].seconds, timing.soundMaxS) * 1000));
}

// One sentence, as the reader paused. `sinceMs` is how long ago their last word was, when that is known.
const END_WAIT_MS = 2500;     // how long nothing may follow "at the end" before it was the end
let ending = null;

function sentence(text, sinceMs) {
  lastWords = Date.now();
  clearTimeout(ending);
  if (rules.isStop(text)) {
    stop('stopped');
    return [];
  }
  if (!pending && sinceMs !== null) pending = { sinceMs, at: Date.now() };
  const names = player.heard(text);
  if (!names.length) pending = null;
  if (rules.isEnd(text)) stop('end');
  else if (rules.mightEnd(text)) ending = setTimeout(() => state === 'listening' && stop('end'), END_WAIT_MS);
  return names;
}

function timed(ms) {
  lags.push(ms);
  const mid = [...lags].sort((a, b) => a - b)[Math.floor(lags.length / 2)];
  lagLine = () => T('lag', { ms: Math.round(ms), n: lags.length, mid: Math.round(mid) });
  $('lag').textContent = lagLine();
}

function onEars(m) {
  if (m.type === 'progress') {
    if (state === 'waking') show('fetching');
    if (state !== 'fetching') return;
    $('golabel').textContent = T('mbOf', { done: Math.round(m.loaded / 1e6), total: Math.round(m.total / 1e6) });
    go.style.setProperty('--done', m.total ? m.loaded / m.total : 0);
  } else if (m.type === 'ready') {
    earsReady = true;
    home = 'ready';
    if (state === 'fetching' || state === 'waking') listening();     // away from the page, pause() has already closed the microphone
    if (navigator.serviceWorker?.controller) navigator.serviceWorker.controller.postMessage({ type: 'sounds', names: Object.keys(sounds) });
  } else if (m.type === 'leaning') {
    stage.dataset.leaning = m.on ? 'yes' : 'no';     // for the checks: is the story word list in use
  } else if (m.type === 'failed') {
    ears?.close();
    ears = null;
    earsReady = false;
    if (!OPEN.includes(state)) return;     // a late failure must not replace "Stopped"
    hush();
    cannotHear();
  } else if (m.type === 'words' && state === 'listening') {
    lastWords = Date.now();
    clearTimeout(ending);
    heard.textContent = m.text;
    if (m.final) sentence(m.text, m.sinceSpeechMs);
  }
}

// The recogniser did not start. No connection, or a phone that cannot run it?
async function cannotHear() {
  let online = navigator.onLine;
  if (online) online = await fetch(`version.js?${Date.now()}`, { cache: 'no-store' }).then((r) => r.ok, () => false);
  show(!online ? 'offline' : Dictation ? 'offer' : 'cannot');
}

function level(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 4) sum += samples[i] * samples[i];
  stage.style.setProperty('--level', Math.min(1, Math.sqrt(Math.sqrt(sum / (samples.length / 4)) * 12)).toFixed(2));     // speech sits near 0.05, so the root lifts it into sight
}

function hush() {
  clearInterval(idleTimer);
  clearTimeout(ending);
  if (audio) audio.deaf();
  if (dictation) {
    const d = dictation;
    dictation = null;
    d.onend = null;
    d.stop();
  }
  if (lock) lock.release().catch(() => {});
  lock = null;
}

function stop(why) {
  hush();
  if (why !== 'end' && player) player.quiet();       // after "the end" the last sound plays out
  show(why);
}

function pause(why = 'paused') {
  if (!OPEN.includes(state)) return;
  hush();
  player.quiet();
  show(why);
}

async function listening() {
  show('listening');
  if (played) more.textContent = '';
  lastWords = Date.now();
  idleTimer = setInterval(() => Date.now() - lastWords > timing.idleS * 1000 && stop('idle'), 5000);
  try {
    const l = await navigator.wakeLock.request('screen');
    if (state === 'listening') lock = l;
    else l.release().catch(() => {});
  } catch { /* the screen may sleep; the idle minute still applies */ }
}

// The reader tapped: open the sound and the microphone inside the tap, then the recogniser.
async function start({ again = false } = {}) {
  if (!audio) {
    audio = makeAudio();
    audio.ctx.onstatechange = () => audio.ctx.state !== 'running' && pause('silent');
    player = makePlayer({ rules, timing, sounds, out: audio.out, clock: audio.clock, onSound: sounded });
  }
  if (ask.get('session') && navigator.audioSession) navigator.audioSession.type = ask.get('session');
  await audio.ctx.resume().catch(() => {});
  if (audio.ctx.state !== 'running') return show('silent');     // a phone call can hold the sound
  if (!again) {
    player.fresh();
    if (ears) ears.fresh();
  }
  if (typing && ask.get('type') === 'only') return listening();     // check mode with no microphone at all
  if (agreed) return dictate();                                       // agreed to earlier in this visit
  if (!window.WebAssembly || !window.AudioWorkletNode || !navigator.mediaDevices?.getUserMedia) return show(Dictation ? 'offer' : 'cannot');
  show('waking');
  try {
    await audio.listen({
      echoCancellation: ask.get('ec') !== '0',
      onSamples: (s) => {
        if (state !== 'listening' || !earsReady) return;
        level(s);
        ears.feed(s);
      },
      onEnded: () => pause(),
    });
  } catch (e) {
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return show('refused');
    if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return show('nomic');
    return cannotHear();
  }
  if (state !== 'waking') return audio.deaf();     // the reader left while the phone was asking
  if (earsReady) return listening();
  if (!ears) {
    await controlled();
    ears = loadEars({ timing, flush: ask.get('flush') !== '0', hot: model ? 0 : +ask.get('hot') || 0, lift: ask.get('lift') !== '0', model, on: onEars });
  }
}

// The first visit: wait a moment for the page's keeper, so the 60 MB it fetches are kept for next time.
function controlled() {
  if (!navigator.serviceWorker || navigator.serviceWorker.controller) return Promise.resolve();
  return Promise.race([
    new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true })),
    new Promise((done) => setTimeout(done, 20000)),
  ]);
}

// The phone's own dictation, only after the reader has agreed to their voice leaving the phone.
function dictate() {
  const d = new Dictation();
  d.continuous = true;
  d.interimResults = true;
  d.lang = { en: 'en-US', es: 'es', fr: 'fr-FR', de: 'de-DE', ru: 'ru-RU', zh: 'zh-CN' }[hears(lang)];
  d.onresult = (e) => {
    if (state !== 'listening') return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      heard.textContent = e.results[i][0].transcript;
      lastWords = Date.now();
      if (e.results[i].isFinal) sentence(e.results[i][0].transcript, null);
    }
  };
  d.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;      // quiet, or the phone's own restart
    stop(e.error === 'network' ? 'offline' : e.error === 'audio-capture' ? 'nomic' : 'refused');
  };
  d.onend = () => {                        // dictation stops itself every so often
    if (dictation !== d) return;
    try { d.start(); } catch { pause(); }
  };
  dictation = d;
  agreed = true;
  try { d.start(); } catch { return show('cannot'); }
  listening();
  more.textContent = T('dictationNow');
}

go.onclick = () => {
  if (!rules) location.reload();
  else if (state === 'listening') stop('stopped');
  else if (state === 'offer') dictate();
  else if (state === 'swap') {
    agreed = true;
    start();
  } else if (!STATES[state].busy) start({ again: state === 'paused' || state === 'silent' });
};
other.onclick = () => {
  if (state === 'offer') show('declined');
  else if (state === 'declined') dictate();
  else if (state === 'swap' || agreed) {   // no after all, or back to this page's own listening
    agreed = false;
    show(home);
  } else show('swap');
};
document.addEventListener('visibilitychange', () => document.hidden && pause());
// Before it listens, a tap anywhere on the stage starts it: nobody should have to aim.
stage.onclick = (e) => stage.classList.contains('wide') && !e.target.closest('button, a, form') && go.click();

$('typed').onsubmit = (e) => {
  e.preventDefault();
  const text = $('line').value.trim();
  if (!text || !player) return;
  if (state !== 'listening') return;
  heard.textContent = text;
  $('line').value = '';
  if (sentence(text, 0).length === 0 && state === 'listening') $('lag').textContent = (lagLine = () => T('noSound'))();
};

// Saying it all again in the chosen language: the fixed words, then the current state.
function apply() {
  const root = document.documentElement, mine = LANGS.find((l) => l.code === lang);
  root.lang = lang;
  root.dir = dirOf(lang);
  document.title = T('name');
  document.querySelector('meta[name="description"]').content = T('description');
  $('name').textContent = T('name');
  $('recordings').textContent = T('recordings');
  $('typelabel').textContent = T('typeLabel');
  $('hearit').textContent = T('hearIt');
  $('lag').textContent = lagLine();
  $('langname').textContent = mine.name;
  $('langname').lang = lang;
  $('langbtn').setAttribute('aria-label', `${T('language')}: ${mine.name}`);
  $('langtitle').textContent = T('chooseLanguage');
  $('langclose').textContent = T('close');
  for (const b of $('langlist').querySelectorAll('button')) b.setAttribute('aria-current', String(b.lang === lang));
  if (shown) show(state, moreId);
}

// The language picker: a globe and the language's own name; it opens a list of every language in its own script.
const PAGE_PARTS = ['header', 'main', 'footer'].map((x) => document.querySelector(x));
const sheet = $('langsheet'), langbtn = $('langbtn');
for (const l of LANGS) {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button';
  b.lang = l.code;
  b.textContent = l.name;
  b.onclick = () => choose(l.code);
  li.append(b);
  $('langlist').append(li);
}
function openSheet() {
  sheet.hidden = false;
  langbtn.setAttribute('aria-expanded', 'true');
  for (const x of PAGE_PARTS) x.inert = true;          // the page behind it is not reachable by keyboard or screen reader
  sheet.querySelector(`button[lang="${lang}"]`).focus();
}
function closeSheet() {
  sheet.hidden = true;
  langbtn.setAttribute('aria-expanded', 'false');
  for (const x of PAGE_PARTS) x.inert = false;
  if (!langbtn.hidden) langbtn.focus();
}
function choose(code) {
  if (code !== lang) {
    const fresh = hears(code) !== hears(lang);          // other words to listen for, and another model: start the page again
    lang = code;
    save(code);
    const url = new URL(location.href);                // a ?lang= in the address would win over this choice next time
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    if (fresh) return location.reload();
    apply();
  }
  closeSheet();
}
langbtn.onclick = () => (OPEN.includes(state) ? null : openSheet());
$('langclose').onclick = closeSheet;
sheet.onkeydown = (e) => e.key === 'Escape' && closeSheet();
apply();

async function begin() {
  try {
    const code = hears(lang), own = big ? ['rules.json', 'lang/big/model.json'] : code === 'en' ? [] : [`lang/${code}/rules.json`, `lang/${code}/model.json`];
    const [r, s, words, files] = await Promise.all(['rules.json', 'sounds.json', ...own].map((f) => fetch(f).then((x) => x.json())));
    sounds = s;
    timing = r.timing;
    // Another language brings its own words; how long sounds last and how often they come back are the toys' own.
    rules = makeRules(words && !big ? { ...words, timing: r.timing, borrows: r.borrows } : r);     // throws on a phone too old for the sound words (before iOS 16.4)
    if (files) model = { base: `lang/${pack()}/`, files: files.files, bytes: files.bytes };
  } catch (e) {
    return show(e instanceof SyntaxError ? 'cannot' : 'offline', e instanceof SyntaxError ? 'oldPhone' : 'loadFail');
  }
  if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  $('typed').hidden = !typing;
  const kept = window.caches && await caches.open(model ? LANG_CACHE : MODEL_CACHE).then((c) => c.match(new URL(modelFile(), location.href)), () => null);
  home = kept ? 'ready' : 'first';
  show(STATES[ask.get('show')] ? ask.get('show') : home);     // ?show=paused draws one state, for checking the look
  if (ask.get('heard')) heard.textContent = ask.get('heard');
  if (ask.get('level')) stage.style.setProperty('--level', ask.get('level'));
  if (ask.get('sound')) {
    setSay(soundName(lang, ask.get('sound')));
    more.textContent = '';
    stage.classList.add('sounding');
  }
}
begin();
