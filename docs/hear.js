// Hearing and sounding on the phone: the microphone into the recogniser, and recordings out of the speaker.
// Everything stays on the phone. Nothing heard is stored, logged or sent anywhere.

// The recogniser in its worker. `on` gets {type: 'progress' | 'ready' | 'failed' | 'words' | 'speed', ...}.
export function loadEars({ timing, flush = true, hot = 0, lift = true, model = null, on }) {
  const worker = new Worker(new URL('./hear-worker.js', import.meta.url));
  worker.onmessage = ({ data }) => on(data);
  worker.onerror = (e) => on({ type: 'failed', why: e.message || 'the recogniser stopped' });
  worker.postMessage({ type: 'load', timing, flush, hot, lift, model });
  return {
    feed: (samples) => worker.postMessage({ type: 'audio', samples, at: Date.now() }, [samples.buffer]),
    fresh: () => worker.postMessage({ type: 'fresh' }),
    speed: () => worker.postMessage({ type: 'speed' }),
    close: () => worker.terminate(),
  };
}

// One audio context for the microphone and the sounds, made inside the reader's tap.
export function makeAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  const buffers = new Map();
  let mic = null;

  async function listen({ echoCancellation = true, onSamples, onEnded }) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    try {
      await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'mic');
      node.port.onmessage = ({ data }) => onSamples(data);
      const mute = ctx.createGain();      // Safari only runs a node that leads to the speaker; this lead is silent
      mute.gain.value = 0;
      source.connect(node).connect(mute).connect(ctx.destination);
      stream.getAudioTracks()[0].addEventListener('ended', () => onEnded && onEnded());
      mic = { stream, source, node, mute };
    } catch (e) {                         // never leave the microphone open behind an error
      stream.getTracks().forEach((t) => t.stop());
      throw e;
    }
    return stream.getAudioTracks()[0].getSettings();
  }

  function deaf() {
    if (!mic) return;
    mic.source.disconnect();
    mic.mute.disconnect();
    mic.node.port.onmessage = null;
    mic.stream.getTracks().forEach((t) => t.stop());
    mic = null;
  }

  async function fetchSound(name) {
    if (!buffers.has(name)) {
      buffers.set(name, fetch(new URL(`./snd/${name}.mp3`, import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`${name}: ${r.status}`);
        return r.arrayBuffer();
      }).then((b) => ctx.decodeAudioData(b)).catch((e) => {
        buffers.delete(name);
        throw e;
      }));
    }
    return buffers.get(name);
  }

  // The player's way out: start a recording for `seconds`, fading over its last `fade`, twice if it is very short.
  const out = {
    start(name, { seconds, fade, twice }) {
      let stopped = false, nodes = [];
      fetchSound(name).then((buffer) => {
        if (stopped) return;
        const gain = ctx.createGain();
        gain.connect(ctx.destination);
        const t0 = ctx.currentTime + 0.02;
        for (const at of twice ? [t0, t0 + seconds + 0.12] : [t0]) {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(gain);
          src.start(at, 0, seconds);
          nodes.push(src);
        }
        if (fade) {
          gain.gain.setValueAtTime(1, t0 + seconds - fade);
          gain.gain.linearRampToValueAtTime(0, t0 + seconds);
        }
        nodes.push(gain);
      }).catch(() => {});
      return {
        stop() {
          stopped = true;
          for (const n of nodes) {
            if (n.stop) {
              try { n.stop(); } catch { /* not started yet */ }
            }
            n.disconnect();
          }
        },
      };
    },
  };

  const clock = {
    now: () => performance.now() / 1000,
    after(s, fn) {
      const id = setTimeout(fn, s * 1000);
      return () => clearTimeout(id);
    },
  };

  return { ctx, listen, deaf, out, clock, warm: (names) => Promise.allSettled(names.map(fetchSound)) };
}
