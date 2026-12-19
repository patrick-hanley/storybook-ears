# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML, CSS and JavaScript modules in `docs/`, served by GitHub Pages, with no framework and no build step for the page. A push to `main` publishes it. (Decided in the plan of Dec 18 2026, to match the sound picker.)

## Users

- **A grown-up reading to a child**, with the phone lying beside the book. They tap Start once and then look at the book, not the screen.
- **A child reading alone**, who holds or props the phone and may watch the screen between sentences.

Both about equally (Patrick, Dec 18 2026): it must work with nobody looking at it, and still be fun for a child who does look.

## Product Purpose

Read a story aloud and the phone adds the sounds the words call for: a bark after "the dog barked", a splash after "a nice swim in the pond". Success is a reader who never has to touch the phone after Start and hears the right sound within about a second of the sentence.

It is its own thing (Patrick, Dec 18 2026), not a showcase for the toys it borrows from. The toys get a small credit line at most.

## Positioning

The page hears on the phone itself: the reader's voice is not sent anywhere and nothing heard is kept. Every recording was picked by ear, one at a time, and the words that call for each sound were tuned on real read-aloud sessions with three talking toys.

## Operating Context

- Bedtime and story time: a book in the hands, the phone on a bed, sofa or table, often in a dim room.
- One tap starts it. "The end", "stop", the Stop button, or a minute with no reading stops it.
- The first visit downloads 60 MB (the listening model), so it wants wifi once. After that it works with no connection.
- Sounds and the words for them are edited only in the toys' repo and copied here by `tools/sync.py`.

## Capabilities and Constraints

- Plays up to four sounds for one sentence, in reading order. A "not" silences the sound ("the dog did not bark").
- 219 recordings of 104 sounds on Dec 18 2026. The count changes when the toys' list changes.
- Sounds only: no voices, no chat, no accounts, no tracking.
- A phone plays no sound and opens no microphone before a tap.
- On a phone that cannot hear on its own, the page may offer the phone's dictation, and must say plainly that the voice then goes to Apple or Google, and use it only after the reader agrees.
- Needs iOS 16.4 or later, or a current Android Chrome.
- Undecided: whether an Android phone has been checked on real hardware.

## Brand Commitments

- The name is "Storybook Ears" (Patrick, Dec 18 2026).
- The look starts as a sibling of "Who's That on My Bridge?" (the sound picker's public game), not a copy of it.

## Evidence on Hand

- The recordings and their credits: `docs/snd/`, `docs/sounds.json`, `docs/credits.html`. All CC0, from Freesound.
- Parity with the toys: `tests/parity.json`, 615 sentences with the toys' own answers.
- Measured on the toys, not on phones: 44 of 58 expected sounds played across six stories, about 0.85 s after the sentence (`docs/story-mode.md` in the toys' repo).
- No phone measurements yet. Do not state a phone speed or delay until `README.md` records one.
- No testimonials, no user counts.

## Product Principles

1. The book is the screen. The phone should need nothing from the reader after Start.
2. Say what is happening in plain words: listening, not listening, and why it stopped.
3. The voice stays on the phone. Any path where it would not is offered, never assumed.
4. One list of sounds. This page never grows its own.

## Accessibility & Inclusion

- Start, Stop and Resume are the largest things on the screen and easy to hit without looking.
- The name of the sound playing reads from arm's length.
- Screen readers are told about state changes and the sound playing, not the running words.
- Motion respects the reduced-motion setting.
- Readable in a dim room without lighting it up.
