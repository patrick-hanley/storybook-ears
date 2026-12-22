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

### Other recognisers, other voices, on the Mac (Dec 19 2026)

Each recogniser run over the six stories off the page, with the page's own rules and player scoring it. Two voices: the Mac's `say`, and Kokoro (a natural-sounding voice). "Room" is the clip played from the Mac's speakers and recorded back through the Mac's microphone.

| Recogniser | Size | Mac voice, clean | Natural voice, clean | Mac voice, room | Natural voice, room | Speed on the Mac |
|---|---|---|---|---|---|---|
| zipformer 20M int8 (the page's) | 44 MB | 45 | 45 | 45 | 45 | 0.05 |
| zipformer 20M, not shrunk | 92 MB | 45 | 46 | 45 | 45 | 0.05 |
| zipformer 2023-06-26 int8 | 72 MB | 46 | 46 | 41 | 44 | 0.09 |
| kroko 2025-08-06 | 71 MB | 40 | 39 | 36 | 40 | 0.05 |
| NeMo fast-conformer 480 ms int8 | 137 MB | 43 | 44 | 44 | 45 | 0.13 |
| NeMo fast-conformer 80 ms int8 | 137 MB | 43 | 44 | not run | not run | 0.34 |

All out of 61. None beats the one the page has, which is also the smallest. The voice makes no difference, and neither does a room through the Mac's microphone. So the recogniser and the voice are not what holds the phone at 40 of 61.

The same room recording changed three ways, for the page's recogniser: an eighth of the level, 37; turned up until it clips, 43; loudness jumping from sentence to sentence, 43. Faint speech costs the most, so the page now turns speech up before the recogniser hears it when its loudest tenth of a second is under 0.06 (`?lift=0` turns that off). That brings the faint recording back to 45. It matters for a microphone with no gain of its own, which is what an iPhone gives with echo cancellation off (`?ec=0`); the next section ran that pairing on the phone.

### The phone with echo cancellation on and off, and the most these stories can score (Dec 19 2026)

The six stories in the natural voice (Kokoro), read from the Mac's speakers to the iPhone on the cable, each story once with echo cancellation on and once with `?ec=0` (level lift on in both):

| Story | Echo cancellation on | Off, with the level lift |
|---|---|---|
| Emperor | 3 of 4 | 3 of 4 |
| Bremen | 8 of 9, 1 extra | 8 of 9 |
| Henny Penny | 3 of 8 | 5 of 8 |
| Billy Goats Gruff | 10 of 13 | 10 of 13 |
| Three Bears | 10 of 13 | 10 of 13 |
| Three Little Pigs | 8 of 14, 1 extra | 8 of 14, 1 extra |
| All | 42 of 61, 2 extra | 44 of 61, 1 extra |

"The end" was caught in all 12 runs, and the sound came about 0.6 s after the word in both. The difference is one story, which is inside the run-to-run spread, so echo cancellation stays on by default.

With the words of every sentence handed to the rules exactly as written, the six stories score 47 of 61. The other 14 are sounds the rules hold back by design, mostly a named animal not repeated within 45 seconds. So 47 is the most any recogniser can score here, and the phone is 3 to 5 short of it.

`REC=<file.wav>` on `tools/phone_check.py` keeps the audio the phone's microphone gave the page. With echo cancellation on, the phone turns speech up until some of it clips and cuts the gaps to digital silence. With it off, the audio is clean and about a twentieth of the level. Those recordings scored on the Mac, out of 61:

| Recogniser | Echo cancellation on | Off, with the level lift |
|---|---|---|
| zipformer 20M int8 (the page's) | 41 | 43 |
| zipformer 20M, not shrunk | 41 | 43 |
| zipformer 2023-06-26 int8 | 41 | 42 |
| kroko 2025-08-06 | 38 | 40 |
| NeMo fast-conformer 480 ms int8 | 43 | 44 |

The page's recogniser scores the same here as it did live on the phone, give or take one. NeMo is one or two ahead at three times the download and three times the work, which is not worth it. Seven other ways of treating the phone's audio first (fixed gain of 15 and 30, a low cut, a stronger lift, added noise in the silent gaps, turning the clipped audio down) scored 43 or fewer.

Not measured yet: ten minutes without a reload, any Android phone, and a person's voice through the main page on a phone.

`docs/proof/` is the check to open on a real phone. On the main page, `?type=1` adds a box to type a sentence and shows the wait from the last word to the sound; `?type=only` does the same with no microphone; `?ec=0` turns echo cancellation off; `?show=paused` draws one state.

### The phone's own dictation, and a larger model to try (Dec 22 2026)

On an iPhone the small model writes non-words where it is unsure ("hanny penny"). Two things to try against it, both on the page:

- **The phone's own dictation.** Under the big button, "Try the phone's own listening" asks first (the voice then goes to Apple or Google), then listens with the browser's dictation instead of the page's model. "Use this page's listening" goes back. The choice lasts for the visit. Not yet measured on a phone, and whether an iPhone plays the sounds out loud while it dictates is not known.
- **A larger English model**, NVIDIA's streaming FastConformer (80 ms, int8, 137 MB in `docs/lang/big`, 152 MB with the engine), at `?model=big`. It is fetched as files, the way another language's model is.

The six stories as recorded by the iPhone's microphone (echo cancellation on), played into the main page in a hidden Chrome on the Intel Mac:

| Model | Sounds, of 61 | Extra | "The end" | Last word to sound |
|---|---|---|---|---|
| Small (the default) | 43 | 3 | 6 of 6 | about 0.6 s |
| Larger (`?model=big`) | 41 | 0 | 6 of 6 | about 1.1 s |

So through the page the larger model is no better at the sounds and twice as slow to answer; it does write cleaner words. Not tried on a phone: 137 MB may be too much for Safari there.

## Other languages (Dec 19 2026)

The screens are in 16 languages (`docs/i18n.js`, sound names in `docs/sound-names.js`): English, Spanish, Chinese, Hindi, Arabic, French, Portuguese, Bengali, Russian, Japanese, German, Korean, Indonesian, Swahili, Turkish and Vietnamese. The page takes `?lang=xx`, then the choice saved on the phone, then the phone's own language, then English; a globe button changes it.

It listens in six of them. Each has its own recogniser (`docs/lang/<code>/`, fetched in place of the English one, kept on the phone after) and its own words for the same sounds (`docs/lang/<code>/rules.json`, run by the same `docs/rules.js`). In the other ten the page says it understands English stories for now.

The six test stories, retold in each language (`tests/lang/<code>.json`), spoken by this Mac's own voice for the language into a file, heard by that language's recogniser, then put through the rules and the player's timing:

| Language | First visit fetches | Sounds, words typed exactly | Sounds, as heard | Endings heard |
|---|---|---|---|---|
| Spanish | 171 MB | 47 of 61 | 47 | 6 of 6 |
| German | 86 MB | 48 of 62 | 47 | 6 of 6 |
| Russian | 43 MB | 47 of 61 | 44 | 6 of 6 |
| Chinese (Mandarin, Simplified) | 91 MB | 49 of 62 | 40 | 6 of 6 |
| French | 86 MB | 48 of 62 | 31 | 6 of 6 |

The typed column is the most each can score; the rest are held back by the repeat rules, as in English (47 of 61). French hears about half: its recogniser mis-heard this voice often ("troll" as "toile", "frappa" as "ne repas").

One Spanish story (Bremen) through the main page's real microphone path in a hidden Chrome (`tools/story_check.mjs` with `&lang=es`): 8 of 9 sounds, the ending caught at "colorín colorado", 765 ms from last word to sound.

Not done: no native speaker has read the translations or the word rules; no language but English has run on a real phone, and the 171 MB Spanish model may be too much for an older one; no person's voice in any of them. Hindi, Arabic, Portuguese, Bengali, Japanese, Korean, Indonesian, Swahili, Turkish and Vietnamese have no listening yet (for some there is no small on-phone recogniser to use).

Adding a language: put its recogniser's files and a `model.json` in `docs/lang/<code>/`, write `rules.json` beside it and `tests/lang/<code>.json`, and add it to `LISTENS` in `docs/i18n.js`. `node --test` checks the rest.

## Working with no connection

`docs/sw.js` keeps the page, the listening model and every sound on the phone after the first visit. It reads `docs/version.js`, which `tools/sync.py` rewrites, so run the sync after changing anything in `docs/` or phones keep the old page.
