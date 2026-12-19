---
name: "Storybook Ears"
description: "One moon over one strip of red book cloth: tap once, read aloud, and the moon's light follows your voice."
colors:
  lamp: "#ffd77a"
  cloth: "#8a2f16"
  cloth-lit: "#a8431f"
  night: "#2a2347"
  deep: "#1d1736"
  moon: "#e4ebf6"
  pale: "#d8d0ea"
  lilac: "#c3b9de"
  cream: "#fff3d6"
typography:
  display:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(3rem, 15.5vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.92
    letterSpacing: "-0.01em"
  sound-name:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(3.6rem, 21vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.86
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(2.6rem, 7vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.95
  cloth-label:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(1.7rem, 7.4vw, 2.1rem)"
    fontWeight: 700
    lineHeight: 1
  heard-line:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "1.45rem"
    fontWeight: 500
    lineHeight: 1.3
  name:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "1.45rem"
    fontWeight: 600
    lineHeight: 1
  count:
    fontFamily: "Grenze, serif"
    fontSize: "1.45rem"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Grenze, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.45
  text-action:
    fontFamily: "Grenze, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  aside:
    fontFamily: "Grenze, serif"
    fontSize: "1.1rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  cloth: "14px 5px 16px 6px / 6px 15px 5px 13px"
  field: "3px 5px 4px 6px"
  moon: "50%"
spacing:
  edge: "clamp(1.25rem, 5vw, 5rem)"
components:
  cloth:
    backgroundColor: "{colors.cloth}"
    textColor: "{colors.cream}"
    typography: "{typography.cloth-label}"
    rounded: "{rounded.cloth}"
    padding: "0.62em 1.15em 0.72em"
    height: "5.25rem"
    width: "100%"
  cloth-fetching:
    backgroundColor: "{colors.cloth-lit}"
    textColor: "{colors.cream}"
    typography: "{typography.count}"
  text-action:
    textColor: "{colors.moon}"
    typography: "{typography.text-action}"
    padding: "0.85em 0.6em"
  text-action-hover:
    textColor: "{colors.lamp}"
  moon:
    backgroundColor: "{colors.moon}"
    rounded: "{rounded.moon}"
    size: "clamp(7rem, 34vw, 11rem)"
  page-line:
    textColor: "{colors.moon}"
    typography: "{typography.display}"
  sound-name:
    textColor: "{colors.cream}"
    typography: "{typography.sound-name}"
  heard-line:
    textColor: "{colors.lilac}"
    typography: "{typography.heard-line}"
  check-field:
    backgroundColor: "{colors.deep}"
    textColor: "{colors.moon}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0.7em 0.8em"
  check-button:
    textColor: "{colors.moon}"
    typography: "{typography.text-action}"
    rounded: "{rounded.field}"
    padding: "0.7em 1em"
  check-button-hover:
    textColor: "{colors.lamp}"
  credit-row:
    textColor: "{colors.pale}"
    typography: "{typography.aside}"
    padding: "0.65rem 0"
---

# Design System: Storybook Ears

Scope: the listening page and the list of recordings in `docs/` (`index.html`, `credits.html`, `app.css`, `app.js`). The test rig in `docs/proof/` is plain on purpose and does not follow this system.

## Overview

**Creative North Star: "The Moon That Listens"**

The page is a night sky with one moon in it and one thing to tap. The moon is the only picture. Its lamp-yellow light is the page's way of saying "I can hear you": it grows and brightens with the measured loudness of the reader's voice, swells once when a sound plays, and sits still in silence. Under the moon, one line in large carved type says what is happening, and it reads from arm's length. At the bottom, one strip of red book cloth does the single thing the state allows: start, stop, carry on, try again.

It is a sibling of "Who's That on My Bridge?": the same violet night, the same moon white words, the same pair of Grenze Gotisch and Grenze. Where that page is made of paintings and bark, this one is made of a moon and a book cover. There are no paintings here, no bark texture and no morning section. The whole page stays in the night.

The page is quiet by design. It is used in a dim room by someone looking at a book, so nothing moves unless the reader speaks or a sound plays, the ground is dark from edge to edge, and each state shows one line, one sentence of explanation and one action.

**Key Characteristics:**
- One moon, drawn flat, dim when asleep and full white when listening.
- Lamp yellow only as light: the moon's glow, focus, hover, the text cursor and selected text.
- One strip of red book cloth as the single main action, with soft uneven corners and a slight tilt.
- One line of display type per state; a sound's name takes its place, in cream, while the sound plays.
- Two related typefaces: a carved one for what the page says, a plain one for explanation.
- Stillness in silence. Movement is driven by the reader's voice or by a sound starting.

## Colors

A violet night, moon white words, one yellow light and one piece of red cloth.

### Primary
- **Lamp Yellow** (lamp): the moon's light. It is the ring of glow around the moon, the focus outline, the hover colour of links and text actions, the text cursor in the check field, and the ground of selected text. It never fills a control.

### Secondary
- **Book Cloth Red** (cloth): the ground of the main action strip, and nothing else.
- **Lit Cloth** (cloth-lit): the part of the strip that has filled while the listening model downloads. It grows from the left edge as a hard line, not a blend.

### Neutral
- **Night Violet** (night): the page ground, the top 45% of the body gradient, the browser theme colour, the scrollbar track, and the colour the sleeping moon is mixed toward.
- **Deep Violet** (deep): the bottom of the body gradient, the ground of the check field, and the text colour on selected text.
- **Moon White** (moon): the moon's disc, the page's line, text actions, links in the credits, and the credits heading.
- **Pale Lilac** (pale): quieter text on the night: the page name, the explanation under the line, the footer, field labels and credit rows.
- **Lilac** (lilac): the words just heard, the moon's seas (at 55% opacity), field borders, the scrollbar thumb, and the hairlines between credits (at 28% opacity).
- **Cream** (cream): lettering on the cloth, and the name of a sound while it plays.

### Named Rules
**The One Lamp Rule.** Yellow is light, never paint. It shows what is lit or being pointed at (the moon's glow, focus, a hovered link, the cursor, a selection) and never fills a button, a strip or a panel.

**The Cloth Is Red Rule.** Red belongs to the cloth strip alone. No text, line or mark elsewhere is red, so the one thing to tap is the one warm object on the page.

**The Cream Means Sound Rule.** On the night ground, cream is kept for the name of a sound that is playing. Every other word on the night is moon white, pale lilac or lilac.

## Typography

**Display Font:** Grenze Gotisch (with serif), self-hosted variable file, weights 100 to 900
**Body Font:** Grenze (with serif), self-hosted, weights 400 to 600

**Character:** Two cuts of one family idea. Grenze Gotisch is heavy and hooked, like lettering on an old book cover, and carries everything the page says in its own voice. Grenze keeps the same angular bones and reads easily at small sizes for explanation.

### Hierarchy
- **Display** (700, 48 to 96px at 15.5vw, 0.92, tightened 0.01em): the page's line, one per state: "Read me a story", "Listening", "Paused", "The end". Balanced over lines and held to 9em wide.
- **Sound name** (800, 57.6 to 96px at 21vw, 0.86): the same line while a sound plays, in cream. Heavier and larger on a phone so it reads from across a bed.
- **Headline** (700, 41.6 to 80px, 0.95): the heading of the recordings page.
- **Cloth label** (700, 27.2 to 33.6px at 7.4vw, 1): the command on the cloth strip.
- **Heard line** (500, 1.45rem, 1.3): the words just heard, in lilac, at most two lines and 22em wide.
- **Name** (600, 1.45rem, 1): "Storybook Ears", small, at the top left, in pale lilac.
- **Count** (600, 1.45rem, 1, tabular figures): the megabytes fetched, shown on the cloth in plain Grenze while it is busy.
- **Body** (400, 1.25rem, 1.45): the sentence of explanation under the line, held to 24em and wrapped evenly.
- **Text action** (600, 1.25rem, 1.2): the second choice under the cloth, and the check mode button.
- **Aside** (400, 1.1rem, 1.45): the footer promise, field labels, timings and credit rows.

### Named Rules
**The Two Voices Rule.** Grenze Gotisch is for what the page itself says or does: its name, its line, the sound's name, the words it heard, the command on the cloth. Grenze is for explaining: the sentence under the line, the promise, labels, credits, text actions, and numbers.

**The Sentence Case Rule.** Every label is written as a person would say it: "Start listening", "Carry on", "No, keep my voice here". No all-caps and no tracked-out lettering; the display size is tightened slightly instead.

**The Arm's Length Rule.** The page's line is never smaller than 48px (38.4px on a screen 560px high or less), and a sound's name never smaller than 57.6px.

## Layout

The listening page is one screen high (at least 100svh) and one column, centred. From the top: the name at the left edge, the moon, the line, the explanation, then free space, then the words just heard, the cloth strip and the footer promise. The free space is the flexible part, so the moon and line stay in the upper half and the cloth stays under the thumb.

The moon is between 7 and 11rem wide (34vw between) and sits 1.5 to 4.5rem (7svh) below the name. The line follows 1.25 to 3rem (5svh) below the moon. The cloth strip fills the column up to 30rem wide and is at least 5.25rem tall. Side padding is the shared edge (1.25 to 5rem at 5vw), and the body pads for the device's safe areas.

Nothing changes shape with width: on a wide screen the same column sits in the middle with the type at its largest. The one breakpoint is height. At 560px high and below, the moon drops to 5.5rem, the line to 38.4 to 54.4px, the cloth to 4rem tall and the explanation to the aside size.

In states where the reader is not yet being heard (first visit, ready, paused, sound off, the end, stopped), a tap anywhere on the stage does what the cloth does. Buttons, links and the check form keep their own taps.

The recordings page is a plain reading column, left aligned, up to 44rem wide: a link back, the headline, one paragraph, then a list with a hairline above each row.

## Elevation & Depth

The page is flat. The ground is a single vertical gradient from night violet to deep violet, with no layers on it. Light, not shadow, is what gives the page depth: the glow around the moon is a ring of lamp yellow that begins at the moon's edge and fades outward.

The cloth strip is the only thing that casts a shadow, because it is the only thing meant to feel like an object lying on the page.

### Shadow Vocabulary
- **Cloth** (`box-shadow: 0 6px 14px -4px rgba(14,8,30,.6)`): one soft fall under the strip.

### Named Rules
**The One Object Rule.** Only the cloth strip has a shadow. Words, the moon, fields and list rows sit directly on the night.

## Shapes

Three shapes make the page. The moon is a circle, with oval seas drawn flat inside it. The cloth strip has soft, deliberately unequal corners (14, 5, 16 and 6px across, 6, 15, 5 and 13px down) and rests tilted 0.6 degrees to the left, like fabric cut by hand rather than a drawn button. The check mode's field and button borrow the small uneven corners of the sibling page's planks (3, 5, 4 and 6px) with a 1px lilac border.

Everything else is unboxed text. The only lines are 1px hairlines between credit rows and the thin underline on links and text actions (1px, set 0.2em below).

## Components

### Cloth Strip
The single main action, like the cover of a book you put your hand on.
- **Shape:** soft uneven corners (14px 5px 16px 6px / 6px 15px 5px 13px), tilted 0.6 degrees left, full column width up to 30rem, at least 5.25rem tall.
- **Primary:** cream Grenze Gotisch on book cloth red, with the cloth shadow. One strip per state, and some states have none.
- **Hover:** brightens (1.14) and lifts 2px over 0.35s.
- **Pressed:** darkens (0.92) and sinks 2px.
- **Focus:** a 3px lamp yellow outline set 3px away.
- **Fetching:** the strip cannot be pressed. Its label becomes a count in plain Grenze ("12 of 60 MB") and lit cloth fills it from the left as the download goes.

### Text Action
The second choice under the cloth, used when a state has a real alternative: "No, keep my voice here", "Use dictation after all".
- **Style:** semibold Grenze in moon white with a thin underline, no ground or border, padded to a full touch target (0.85em by 0.6em).
- **Hover:** turns lamp yellow.

### The Moon
The page's one picture and its listening light.
- **Asleep:** the disc is moon white mixed 58% into night violet, with no glow. This is every state where the microphone is closed.
- **Waking and fetching:** the disc lifts to about 77% and a faint glow appears.
- **Listening:** the disc is full moon white. The glow's size (62% to 100%) and strength (42% to 100%) follow the loudness of the reader's voice, eased over 0.18s.
- **A sound plays:** the glow swells once from 70% to full over 1.1s.
- **Seas:** six flat ovals in lilac at 55% opacity. They do not move.

### The Page's Line
One short line in display type that names the state. It is a live status for screen readers. When a sound starts, the sound's name replaces it in cream at the sound name size, landing over 0.45s from 72% size and out of focus; it stays for the length of the sound (at least 1.3 seconds), then "Listening" returns.

### Heard Line
The words just heard, in lilac Grenze Gotisch, sitting directly above the cloth while listening. Two lines at most; hidden when empty and hidden from screen readers.

### Footer Promise
One aside line in pale lilac under the cloth, saying where the voice goes: "Your voice stays on this phone." It changes to name Apple or Google when dictation is offered or in use. The link to the recordings sits beside it and is hidden while the microphone is open.

### Check Field (check mode only, at `?type=1`)
A field and a button for typing a sentence instead of reading it.
- **Field:** moon white Grenze on deep violet, 1px lilac border, small uneven corners, lamp yellow cursor.
- **Button:** outlined to match, no fill; text and border turn lamp yellow on hover.
- **Timing line:** an aside under the field with tabular figures.

### Credit Rows
On the recordings page, each row is an aside in pale lilac with the recording's title as a moon white link, the sound it is used for on its own line, and a lilac hairline (28% opacity) above.

### Named Rules
**The Sound Moves Light Rule.** The moon's light moves because something is heard. Its size and strength are scaled by the measured loudness of the reader's voice, and it swells when a sound plays. In silence it is still, and with the microphone closed it is out.

**The One Strip Rule.** A state has at most one cloth strip. A second choice is a text action, never a second strip.

**The Quiet Rule.** When reduced motion is asked for, the glow keeps a fixed size and a steady strength, a playing sound shows it at full strength without the swell, the sound's name appears without landing, and the cloth does not lift or sink. Nothing is lost but the movement.

State changes share one settling curve, `cubic-bezier(.16,1,.3,1)`. Only the glow's following of the voice is linear.

## Do's and Don'ts

### Do:
- **Do** keep the whole page in the night: night violet to deep violet, with moon white, pale lilac and lilac for words.
- **Do** give each state one line in display type, one sentence of explanation and at most one cloth strip.
- **Do** write the cloth's label as a short spoken command in sentence case.
- **Do** tie any movement of the moon's light to the loudness of the voice or to a sound starting.
- **Do** keep the line readable from arm's length: 48px or more, and a sound's name 57.6px or more.
- **Do** use the 3px lamp yellow outline, set 3px away, for focus on everything.
- **Do** say in the footer promise where the voice goes, in plain words, in every state.

### Don't:
- **Don't** fill a button, strip or panel with lamp yellow.
- **Don't** use book cloth red for anything but the cloth strip.
- **Don't** put a second cloth strip in a state; use a text action.
- **Don't** light the moon fully or show its full glow while the microphone is closed.
- **Don't** make anything move on its own in silence. There are no loops and no idle animation.
- **Don't** add a shadow to anything but the cloth strip.
- **Don't** set labels in all-caps or tracked-out lettering.
- **Don't** use cream on the night for anything but the name of a sound that is playing.
