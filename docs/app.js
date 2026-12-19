// Storybook Ears: tap once, read aloud, and the phone adds the sounds.
// Nothing heard is stored, logged or sent anywhere, unless the reader agrees to the phone's own dictation.
import { makeRules } from './rules.js';
import { makePlayer } from './player.js';
import { loadEars, makeAudio } from './hear.js';

const MODEL_MB = 60;
const MODEL_CACHE = 'ears-model-1';          // the same name as in sw.js
const MODEL_FILE = 'asr/sherpa-onnx-wasm-main-asr.data';
const ask = new URLSearchParams(location.search);
const typing = ask.has('type');              // the check mode: type a sentence, see how long the sound took
const $ = (id) => document.getElementById(id);
const stage = $('stage'), say = $('say'), more = $('more'), heard = $('heard'), go = $('go'), other = $('other');
const Dictation = window.SpeechRecognition || window.webkitSpeechRecognition;

// What each state says, and what its one big action is. `wide` lets a tap anywhere on the stage do it.
const STATES = {
  first: { say: 'Read me a story', more: `First I fetch my ears: ${MODEL_MB} MB, once, so use wifi. After that I work with no connection.`, go: 'Fetch my ears and start', wide: true },
  ready: { say: 'Read me a story', more: 'Read aloud and I will add the sounds. Say “the end” when you are done.', go: 'Start listening', wide: true },
  waking: { say: 'Waking up', more: 'Say yes if the phone asks about the microphone.' },
  fetching: { say: 'Fetching my ears', more: 'Keep this page open. This happens once.', go: `0 of ${MODEL_MB} MB`, busy: true },
  listening: { say: 'Listening', more: 'No sound? Turn the volume up.', go: 'Stop' },
  paused: { say: 'Paused', more: 'I stop listening when the phone goes to something else.', go: 'Carry on', wide: true },
  silent: { say: 'Sound is off', more: 'The phone stopped my sound. Tap to turn it back on.', go: 'Turn the sound on', wide: true },
  refused: { say: 'Microphone is off', more: 'The microphone is turned off for this page. Turn it on in the browser’s settings for this site, then try again.', go: 'Start again' },
  nomic: { say: 'No microphone', more: 'I could not find a microphone on this phone.', go: 'Start again' },
  offline: { say: 'No connection', more: `The first visit has to fetch ${MODEL_MB} MB. After that I work with no connection.`, go: 'Start again' },
  offer: { say: 'No ears here', more: 'This browser cannot listen by itself. It can use the phone’s dictation instead. Your voice then goes to Apple or Google, who make the dictation.', go: 'Use dictation', other: 'No, keep my voice here' },
  declined: { say: 'Not listening', more: 'Nothing was sent anywhere. On an iPhone with iOS 16.4 or later, or in Chrome on Android, I can listen by myself.', other: 'Use dictation after all' },
  cannot: { say: 'No ears here', more: 'This browser cannot listen. Try Safari on an iPhone with iOS 16.4 or later, or Chrome on Android.' },
  end: { say: 'The end', more: 'I have stopped listening. Read me another?', go: 'Start again', wide: true },
  stopped: { say: 'Stopped', more: 'I am not listening now.', go: 'Start again', wide: true },
  idle: { say: 'Stopped', more: 'A minute went by with no reading, so I stopped listening.', go: 'Start again', wide: true },
};

let state = 'ready', rules, timing, sounds, player, audio, ears, earsReady = false, dictation = null;
const HERE = 'Your voice stays on this phone.', AWAY = 'Dictation sends your voice to Apple or Google.';
const OPEN = ['listening', 'waking', 'fetching'];      // the states with the microphone open
let lock = null, lastWords = 0, idleTimer = null, sayTimer = null, played = false, agreed = false, pending = null;
const lags = [];

function show(name, moreText) {
  const s = STATES[name];
  state = name;
  stage.dataset.state = name;
  stage.classList.toggle('wide', !!s.wide);
  stage.classList.remove('sounding');
  clearTimeout(sayTimer);
  say.textContent = s.say;
  more.textContent = moreText ?? s.more ?? '';
  go.hidden = !s.go;
  go.disabled = !!s.busy;
  go.style.setProperty('--done', 0);
  $('golabel').textContent = s.go || '';
  other.hidden = !s.other;
  other.textContent = s.other || '';
  $('promise').textContent = name === 'offer' || dictation ? AWAY : HERE;
  $('recordings').hidden = OPEN.includes(name) || name === 'offer';
  if (name !== 'listening') {
    heard.textContent = '';
    stage.style.setProperty('--level', 0);
  }
}

const title = (name) => name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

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
  say.textContent = title(name);
  stage.classList.remove('sounding');
  void stage.offsetWidth;                  // so the swell starts again for a second sound
  stage.classList.add('sounding');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => {
    if (state !== 'listening') return;
    stage.classList.remove('sounding');
    say.textContent = STATES.listening.say;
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
  $('lag').textContent = `Last word to sound: ${Math.round(ms)} ms. Middle of ${lags.length}: ${Math.round(mid)} ms.`;
}

function onEars(m) {
  if (m.type === 'progress') {
    if (state === 'waking') show('fetching');
    if (state !== 'fetching') return;
    $('golabel').textContent = `${Math.round(m.loaded / 1e6)} of ${Math.round(m.total / 1e6)} MB`;
    go.style.setProperty('--done', m.total ? m.loaded / m.total : 0);
  } else if (m.type === 'ready') {
    earsReady = true;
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
    ears = loadEars({ timing, flush: ask.get('flush') !== '0', hot: +ask.get('hot') || 0, lift: ask.get('lift') !== '0', on: onEars });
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
  d.lang = 'en-US';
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
  more.textContent = 'Using the phone’s dictation.';
}

go.onclick = () => {
  if (!rules) location.reload();
  else if (state === 'listening') stop('stopped');
  else if (state === 'offer') dictate();
  else if (!STATES[state].busy) start({ again: state === 'paused' || state === 'silent' });
};
other.onclick = () => (state === 'offer' ? show('declined') : dictate());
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
  if (sentence(text, 0).length === 0 && state === 'listening') $('lag').textContent = 'No sound for that sentence.';
};

async function begin() {
  try {
    const [r, s] = await Promise.all([fetch('rules.json'), fetch('sounds.json')].map((f) => f.then((x) => x.json())));
    sounds = s;
    timing = r.timing;
    rules = makeRules(r);                  // throws on a phone too old for the sound words (before iOS 16.4)
  } catch (e) {
    return show(e instanceof SyntaxError ? 'cannot' : 'offline', e instanceof SyntaxError ? 'This phone’s software is too old for me. I need iOS 16.4 or later, or a current Chrome on Android.' : 'I could not load. Check the connection and open the page again.');
  }
  if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  $('typed').hidden = !typing;
  const kept = window.caches && await caches.open(MODEL_CACHE).then((c) => c.match(new URL(MODEL_FILE, location.href)), () => null);
  show(STATES[ask.get('show')] ? ask.get('show') : kept ? 'ready' : 'first');     // ?show=paused draws one state, for checking the look
  if (ask.get('heard')) heard.textContent = ask.get('heard');
  if (ask.get('level')) stage.style.setProperty('--level', ask.get('level'));
  if (ask.get('sound')) {
    say.textContent = title(ask.get('sound'));
    more.textContent = '';
    stage.classList.add('sounding');
  }
}
begin();
