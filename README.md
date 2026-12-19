# Storybook Ears

Read a story aloud to your phone and it adds the sounds: a bark after "the dog barked", a splash after "a nice swim in the pond".

**Open it:** https://patrick-hanley.github.io/storybook-ears/

It hears on the phone itself. Your voice is not sent anywhere, and nothing it hears is kept.

The sounds and the words that call for them come from three talking toys, Dyno, Sage and Penny
([github.com/patrick-hanley/sentient](https://github.com/patrick-hanley/sentient)). Every recording was picked by ear
([sound-picker](https://github.com/patrick-hanley/sound-picker)) and is free for anyone to use (CC0); `docs/credits.html` lists them.

## How it fits together

| Part | File | What it does |
|---|---|---|
| Hearing | `docs/hear.js`, `docs/hear-worker.js`, `docs/mic-worklet.js`, `docs/asr/` | Microphone to words, on the phone |
| Choosing | `docs/rules.js`, `docs/rules.json` | Which sounds fit the words: the toys' rules |
| Playing | `docs/player.js`, `docs/snd/` | The toys' timing, on a phone speaker |
| Copying from the toys | `tools/sync.py` | Recordings, word table, and the toys' own answers to 600 sentences |

Sounds and words are edited only in the toys' repo. To bring changes over:

```bash
.venv/bin/python tools/sync.py ~/Downloads/sentient    # needs numpy and lameenc in .venv, and node
```

It ends by checking that the page chooses the same sounds as the toys for every sentence in `tests/parity.json`, and fails if one differs.
Running it twice changes nothing the second time. A push to `main` publishes the page.

## Checks

```bash
node --test                                   # rules and timing
.venv/bin/python -m unittest tests/test_sync.py
```

## Known differences from the toys

- The phone's recogniser writes no commas, so a "not" silences what follows it up to "and", "but", "so" or "then". The toys also stop at a comma.
- The phone needs a tap on Start. The toys start on "I'm going to read you a story".
- No toy voices: the phone only plays sounds.

## The listening model

`docs/asr/` is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) v2.0.4 (Apache-2.0) built for the browser on one thread, with the
`sherpa-onnx-streaming-zipformer-en-20M-2023-02-17` model (Apache-2.0), the same one the toys' word table was first written against.
It is a 60 MB download the first time. Built with emsdk 4.0.23 and `build-wasm-simd-asr.sh`, starting memory lowered to 256 MB.

## Measured

| Where | Speed (1.0 = as slow as speech) | Notes |
|---|---|---|
| Intel Mac, Chrome, Dec 18 2026 | 0.13 | One spoken clip of 11 s; "swim in the deep pond in the meadow" played the splash and the grass |

| iPhone, iOS 27.2.1, Chrome (WebKit), Dec 18 2026 | 0.13 | Check page for 2.3 minutes, 11 sentences. Last word to words: 579 ms in the middle. Rooster loud and clean from the loudspeaker, heard with the silent switch on, screen stayed on, no reload. Echo cancellation on, sound mode left alone. |

On that iPhone the page heard "what" once while the rooster crowed (about seven crows), so a sound can now and then be heard as a word.

Not measured yet: ten minutes without a reload, Safari itself, any Android phone, and the wait from the last word to the sound on the main page.

`docs/proof/` is the check to open on a real phone. On the main page, `?type=1` adds a box to type a sentence and shows the wait from the last word to the sound; `?type=only` does the same with no microphone; `?ec=0` turns echo cancellation off; `?show=paused` draws one state.

## Working with no connection

`docs/sw.js` keeps the page, the listening model and every sound on the phone after the first visit. It reads `docs/version.js`, which `tools/sync.py` rewrites, so run the sync after changing anything in `docs/` or phones keep the old page.
