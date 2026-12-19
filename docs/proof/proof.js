// The phone check: can this phone hear by itself for ten minutes, fast enough, while it plays sounds?
import { loadEars, makeAudio } from '../hear.js';

const $ = (id) => document.getElementById(id);
const answers = {}, lags = [], leaks = [];
let ears, audio, began = 0, n = 0, speed = null, crowAt = 0, crowWords = [], lock = null, micSettings = null;

$('ua').textContent = navigator.userAgent.replace(/^Mozilla\/5.0 /, '');
if (sessionStorage.getItem('listening')) $('reloaded').hidden = false;
sessionStorage.removeItem('listening');

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);

function results() {
  const lines = [
    `phone: ${$('ua').textContent}`,
    `settings: echo cancellation ${$('ec').checked ? 'on' : 'off'}, quick handover ${$('flush').checked ? 'on' : 'off'}, sound mode ${$('session').value || 'left alone'}`,
    `minutes listening: ${$('mins').textContent}`,
    `speed: ${$('rtf').textContent}`,
    `last word to words, median ms: ${median(lags) ?? '-'} (${lags.length} sentences)`,
    `words heard while the rooster crowed: ${leaks.length ? leaks.join(' | ') : 'none'}`,
    `microphone: ${JSON.stringify(micSettings)}`,
    `sound output: ${audio ? audio.ctx.state : '-'}, ${audio ? audio.ctx.sampleRate : '-'} Hz`,
    `reloaded while listening before this run: ${$('reloaded').hidden ? 'no' : 'YES'}`,
    ...['clean', 'silent', 'awake'].map((q) => `${q}: ${answers[q] || 'not answered'}`),
  ];
  $('results').textContent = lines.join('\n');
  return lines.join('\n');
}

function on(m) {
  if (m.type === 'progress') $('status').textContent = `Fetching the listening model: ${(m.loaded / 1e6).toFixed(0)} of ${(m.total / 1e6).toFixed(0)} MB`;
  else if (m.type === 'failed') $('status').textContent = `Could not listen: ${m.why}`;
  else if (m.type === 'ready') listen();
  else if (m.type === 'speed') {
    speed = m.audioS ? m.workS / m.audioS : null;
    $('rtf').textContent = speed === null ? '-' : speed.toFixed(2);
  } else if (m.type === 'words') {
    $('heard').textContent = m.text;
    if (!m.final) return;
    n++;
    $('n').textContent = n;
    if (Date.now() - crowAt < 3500) crowWords.push(m.text);
    else if (m.sinceSpeechMs !== null) lags.push(m.sinceSpeechMs);
    $('lag').textContent = median(lags) ?? '-';
  }
  results();
}

async function listen() {
  try {
    micSettings = await audio.listen({ echoCancellation: $('ec').checked, onSamples: (s) => ears.feed(s), onEnded: () => { $('status').textContent = 'The microphone was taken away.'; } });
  } catch (e) {
    $('status').textContent = `No microphone: ${e.message}`;
    return;
  }
  $('mic').textContent = JSON.stringify(micSettings);
  began = Date.now();
  sessionStorage.setItem('listening', '1');
  $('status').textContent = 'Listening. Read aloud.';
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* the screen question covers it */ }
  setInterval(() => {
    $('mins').textContent = ((Date.now() - began) / 60000).toFixed(1);
    $('ctx').textContent = `${audio.ctx.state}, ${audio.ctx.sampleRate} Hz`;
    ears.speed();
  }, 2000);
  setInterval(() => {
    if (crowWords.length) leaks.push(crowWords.join(' '));
    $('leak').textContent = leaks.length ? leaks.slice(-3).join(' | ') : 'none so far';
    crowWords = [];
    crowAt = Date.now();
    audio.out.start('rooster', { seconds: 2.5, fade: 0.5, twice: false });
  }, 20000);
}

$('start').onclick = async () => {
  $('start').hidden = true;
  $('stop').hidden = false;
  if ($('session').value && navigator.audioSession) navigator.audioSession.type = $('session').value;
  audio = makeAudio();
  await audio.ctx.resume();
  audio.warm(['rooster']);
  $('status').textContent = 'Starting the listening model (44 MB the first time).';
  ears = loadEars({ timing: {}, flush: $('flush').checked, on });
};

$('stop').onclick = () => {
  sessionStorage.removeItem('listening');
  if (lock) lock.release();
  location.reload();
};

for (const b of document.querySelectorAll('[data-q]')) {
  b.onclick = () => {
    answers[b.dataset.q] = b.dataset.a;
    for (const o of document.querySelectorAll(`[data-q="${b.dataset.q}"]`)) o.classList.toggle('go', o === b);
    results();
  };
}

$('copy').onclick = async () => {
  const text = results();
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Select the text below and copy it';
  }
};
results();
