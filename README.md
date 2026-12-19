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

### Six whole stories through the main page (Dec 18 2026)

The toys' six test stories, spoken by the Mac's voice into the page's real microphone path in a hidden Chrome on the Intel Mac (`tools/story_clips.py`, then `tools/story_check.mjs`):

| Story | Expected sounds played | Extra | "The end" caught | Last word to sound, middle |
|---|---|---|---|---|
| Bremen | 9 of 9 | 0 | yes | 622 ms |
| Billy Goats Gruff | 10 of 13 | 0 | yes | 624 ms |
| Three Little Pigs | 8 of 14 | 2 | yes | 620 ms |
| Three Bears | 10 of 13 | 0 | yes | 614 ms |
| Henny Penny | 6 of 8 | 0 | yes | 610 ms |
| Emperor | 3 of 4 | 0 | yes | 616 ms |
| All | 46 of 61 | 2 | 6 of 6 | about 620 ms |

The toys scored 44 of 58 on the same stories. Most of the misses are a named animal not repeated within 45 seconds, which is the toys' rule too.

Two things were tried and settled here:

- Quick handover at a pause (`?flush=0` turns it off): on, 0.62 s from last word to sound; off, 2.6 s. It stays on.
- The recogniser sometimes adds words during the quiet after a pause ("laughed if", "trolluch"). The page now drops anything added while it is still quiet. Extras on three stories went from 4 to 2 with the same sounds found, bar one. The toys do not have this guard.

### The same six stories on a real iPhone (Dec 19 2026)

An iPhone on iOS 27.2.1 in Safari, on a USB cable. The Mac taps Start through Safari's Web Inspector, reads each story aloud from its own speakers, and reads back what the page heard and played (`tools/phone_check.py`, which needs `pip install pymobiledevice3`; on the phone, Safari's Web Inspector on and its Microphone setting on Allow). So this is the Mac's voice crossing a room into the phone's own microphone.

| Story | Expected sounds played | Extra | "The end" caught | Last word to sound, middle |
|---|---|---|---|---|
| Bremen | 8 of 9 | 0 | yes | 600 ms |
| Billy Goats Gruff | 9 of 13 | 0 | yes | 606 ms |
| Three Little Pigs | 8 of 14 | 1 | yes | 611 ms |
| Three Bears | 9 of 13 | 0 | yes | 609 ms |
| Henny Penny | 3 of 8 | 2 | yes | 605 ms |
| Emperor | 3 of 4 | 0 | yes | 600 ms |
| All | 40 of 61 | 3 | 6 of 6 | about 605 ms |

The first pass on the phone gave 39 of 61 with "The end" caught 4 of 6. One story read twice differs by a sound or two, so only the endings are a clear gain. What the phone showed and what changed:

- The phone turns its own microphone up and down: one sentence arrives at 0.5 and the next at 0.03. The page judged quiet against the loudest speech so far, took the soft sentence for silence and dropped its words. Quiet is now never set above 0.01, and only a word or two added in the quiet is dropped as junk.
- The phone's own sounds barely reach its microphone (0.015 at most with echo cancellation on), so they are not what it mishears.
- "The end." was heard as "at the end", which the toys' rule takes for the story going on. On the page a lone "at the end" ends the story if nothing follows for 2.5 seconds.
- Tried and left off: leaning the recogniser toward the 317 plain words in the sound rules (`?hot=2`). Three stories, same sitting: 20 of 35 with it and 3 extra, 19 of 35 without and 1 extra.
- Tried: the Mac at 30 instead of 54 volume. No better (9 of 21 against 12 of 21 on two stories), so loudness is not the cause.

What is left is the small model mishearing the Mac voice's made-up names across a room ("Henny Penny" as "hanny penny", "Turkey Lurkey" as "hercular colonel", "rooster" as "bruces"), and the toys' own repeat rules.

Not measured yet: ten minutes without a reload, any Android phone, and a person's voice through the main page on a phone.

`docs/proof/` is the check to open on a real phone. On the main page, `?type=1` adds a box to type a sentence and shows the wait from the last word to the sound; `?type=only` does the same with no microphone; `?ec=0` turns echo cancellation off; `?show=paused` draws one state.

## Working with no connection

`docs/sw.js` keeps the page, the listening model and every sound on the phone after the first visit. It reads `docs/version.js`, which `tools/sync.py` rewrites, so run the sync after changing anything in `docs/` or phones keep the old page.
