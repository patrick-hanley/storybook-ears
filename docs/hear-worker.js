// The recogniser, off the page's own thread: 16 kHz mono in, the words of each pause out.
// This is the toys' brain/storyears.py: the recogniser shows a word about half a second late and then wants its own
// pause on top, so when the microphone goes quiet after words, the room's quiet is fed in at once and the words so far
// are handed over. Nothing here leaves the phone, and nothing is kept.

/* global importScripts, createOnlineRecognizer */
let recognizer = null, stream = null, timing = { quietS: 0.45, restartS: 2 }, flushOn = true;
let peak = 0, quietFor = 0, flushed = false, tail = [];
let last = '', done = 0, seen = 0, lastFlushed = '';
let lastLoud = 0, audioS = 0, workS = 0;
const LOUD = 0.01, FAIR = 0.06;     // FAIR: the loudest tenth of a second of speech should reach about this
let liftOn = true;
let lastText = '';
let pack = null;     // another language's model: { 'encoder.onnx': bytes, ... }; null is the built-in English
let hot = 0, words = '', vocab = null;     // the story words the recogniser leans toward, and the word pieces to spell them

self.Module = {
  locateFile: (path) => 'asr/' + path,
  setStatus(status) {
    const m = status.match(/\((\d+)\/(\d+)\)/);
    if (m) self.postMessage({ type: 'progress', loaded: +m[1], total: +m[2] });
  },
  onRuntimeInitialized() {
    try {
      // Another language's model arrives as plain files and is put beside the built-in English one under its own names.
      const at = (name) => (pack ? './lang-' : './') + name;
      for (const [name, bytes] of Object.entries(pack || {})) self.Module.FS_createDataFile('/', 'lang-' + name, bytes, true, false, true);
      const make = (lean) => createOnlineRecognizer(self.Module, {
        featConfig: { sampleRate: 16000, featureDim: 80 },
        modelConfig: {
          transducer: { encoder: at('encoder.onnx'), decoder: at('decoder.onnx'), joiner: at('joiner.onnx') },
          paraformer: { encoder: '', decoder: '' }, zipformer2Ctc: { model: '' }, nemoCtc: { model: '' }, toneCtc: { model: '' },
          tokens: at('tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0, modelType: '',
          modelingUnit: lean ? 'bpe' : '', bpeVocab: lean ? './bpe.vocab' : '',
        },
        decodingMethod: lean ? 'modified_beam_search' : 'greedy_search', maxActivePaths: 4, enableEndpoint: 1,
        rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: timing.restartS, rule3MinUtteranceLength: 30,
        hotwordsFile: '', hotwordsScore: lean ? hot : 1.5, hotwordsBuf: lean ? words : '', hotwordsBufSize: lean ? new TextEncoder().encode(words).length : 0,
        ctcFstDecoderConfig: { graph: '', maxActive: 3000 }, ruleFsts: '', ruleFars: '',
      });
      let leaning = false;
      if (hot && words && vocab) {
        try {
          self.Module.FS_createDataFile('/', 'bpe.vocab', vocab, true, false);
          recognizer = make(true);
          leaning = true;
        } catch (e) {
          recognizer = null;     // the plain recogniser still hears
        }
      }
      if (!recognizer) recognizer = make(false);
      self.postMessage({ type: 'leaning', on: leaning });
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'failed', why: String(e) });
    }
  },
};

const rms = (x) => {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return x.length ? Math.sqrt(s / x.length) : 0;
};

// What is fed in when the microphone goes quiet: the room's own quiet from the last moments, repeated. Pure zeros are
// nothing the model ever heard.
function pad(x) {
  const n = Math.round(0.8 * 16000), out = new Float32Array(n), q = tail.length ? tail : [x];
  let at = 0;
  while (at < n) {
    for (const piece of q) {
      if (at >= n) break;
      const take = Math.min(piece.length, n - at);
      out.set(piece.subarray(0, take), at);
      at += take;
    }
    if (!q.some((p) => p.length)) break;
  }
  return out;
}

function step(x, at) {
  const began = performance.now();
  if (!stream) stream = recognizer.createStream();
  let flush = false;
  const r = rms(x);
  peak = Math.max(peak * 0.999, r);
  // The recogniser was taught on speech at a fair level and loses words when it comes in faint (a room recording at an
  // eighth of its level: 37 of 61 sounds instead of 45, Dec 19). Speech that peaks low is turned up before it listens.
  const lift = liftOn && peak > 0.0025 ? Math.min(20, Math.max(1, FAIR / peak)) : 1;
  if (lift > 1) for (let i = 0; i < x.length; i++) x[i] *= lift;
  stream.acceptWaveform(16000, x);
  // Quiet is well under the loudest speech so far, but never above LOUD: a phone turns its own microphone up and down,
  // so one sentence arrives at 0.5 and the next at 0.03 (iPhone, Dec 19), and the soft one is still speech.
  if (r < Math.max(0.0025, Math.min(LOUD, 0.12 * peak))) {
    quietFor += x.length / 16000;
    tail = [...tail.slice(-14), x];
    if (flushOn && quietFor >= timing.quietS && !flushed) {
      flushed = flush = true;
      stream.acceptWaveform(16000, pad(x));
    }
  } else {
    // A word or two the recogniser added in the quiet was not speech ("laughed if", live Dec 18). More than that was.
    if (flushed && lastText.slice(done, seen).trim().split(/\s+/).length <= 2) done = seen;
    quietFor = 0;
    flushed = false;
    lastLoud = at;
  }
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  const text = recognizer.getResult(stream).text.toLowerCase();
  const end = recognizer.isEndpoint(stream);
  // A short pause hands over the words since the last pause, but the recogniser keeps its stream: restarted at every
  // comma it lost the clause after it.
  const part = text.slice(done), final = end || flush;
  const stale = text === lastFlushed;
  const idle = flushed && !flush;       // still quiet after the words were handed over: nothing new is the reader's
  seen = end ? 0 : text.length;
  lastText = end ? '' : text;
  if (flush) lastFlushed = text;
  if (!idle && part.trim() && !stale && (final || text !== last)) {
    last = text;
    self.postMessage({ type: 'words', text: part.trim(), final, sinceSpeechMs: final ? Date.now() - lastLoud : null, by: end ? 'recogniser' : 'quiet' });
  }
  if (flush) done = end ? text.length : text.lastIndexOf(' ') + 1;     // the last word may still grow ("bark" -> "barked")
  if (end) {
    recognizer.reset(stream);
    last = '';
    done = 0;
    lastFlushed = '';
  }
  audioS += x.length / 16000;
  workS += (performance.now() - began) / 1000;
}

// A language's model, fetched as its files (a big one comes in parts), reporting how far along it is.
async function fetchPack(model) {
  const out = {};
  let loaded = 0, told = 0;
  for (const [name, parts] of Object.entries(model.files)) {
    const chunks = [];
    for (const part of parts) {
      const r = await fetch(model.base + part);
      if (!r.ok) throw new Error(`${part}: ${r.status}`);
      const reader = r.body.getReader();
      for (;;) {
        const { done: over, value } = await reader.read();
        if (over) break;
        chunks.push(value);
        loaded += value.length;
        if (performance.now() - told > 150) {
          told = performance.now();
          self.postMessage({ type: 'progress', loaded, total: model.bytes });
        }
      }
    }
    const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let to = 0;
    for (const c of chunks) {
      all.set(c, to);
      to += c.length;
    }
    out[name] = all;
  }
  return out;
}

self.onmessage = ({ data }) => {
  if (data.type === 'load') {
    timing = { ...timing, ...data.timing };
    flushOn = data.flush !== false;
    liftOn = data.lift !== false;
    hot = +data.hot || 0;
    const lists = hot ? Promise.all([fetch('hotwords.txt').then((r) => r.text()), fetch('asr/bpe.vocab').then((r) => r.arrayBuffer())])
      .then(([w, v]) => { words = w; vocab = new Uint8Array(v); }).catch(() => {}) : Promise.resolve();
    const model = data.model ? fetchPack(data.model).then((p) => {
      pack = p;
      self.Module.getPreloadedPackage = () => new ArrayBuffer(8);     // and the English model is not fetched at all
    }) : Promise.resolve();
    Promise.all([lists, model]).then(() => {
      try {
        importScripts('asr/sherpa-onnx-asr.js', 'asr/sherpa-onnx-wasm-main-asr.js');
      } catch (e) {
        self.postMessage({ type: 'failed', why: String(e) });
      }
    }).catch((e) => self.postMessage({ type: 'failed', why: String(e) }));
  } else if (data.type === 'audio' && recognizer) {
    try {
      step(data.samples, data.at);
    } catch (e) {
      self.postMessage({ type: 'failed', why: String(e) });
    }
  } else if (data.type === 'fresh' && recognizer) {
    if (stream) recognizer.reset(stream);
    peak = quietFor = done = seen = 0;
    flushed = false;
    tail = [];
    last = lastFlushed = lastText = '';
  } else if (data.type === 'speed') {
    self.postMessage({ type: 'speed', audioS, workS });
  }
};
