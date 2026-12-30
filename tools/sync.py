"""Copy the toys' approved sounds and story words into the page.

The toys' repo (github.com/patrick-hanley/sentient) is the only place sounds and words are edited. This reads a checkout
of it and writes:
  docs/snd/<name>.mp3   every approved recording, quiet lead cut, mono MP3
  docs/sounds.json      name -> seconds and credits
  docs/credits.html     the credits, from tools/credits.html
  docs/rules.json       the toys' word table and timing rules, as data
  docs/version.js       a hash of all of the above: the page's cache name
  tests/parity.json     sentences with the toys' own answers; the page's rules must give the same

Usage: .venv/bin/python tools/sync.py [path to the toys' checkout]      (default ~/Downloads/sentient)
Running it twice changes nothing the second time. It ends by running the parity test.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KBPS = 48                 # 16 kHz mono speech-band recordings: 48 kbit/s is past the point of hearing a difference
MP3_DELAY = 1105          # samples of silence the encoder and a decoder put in front: taken off the stated length

# camera.wants_stop keeps these in its body, not in a name: copied here, and the stop sentences in parity.json catch a change
STOP_NOT = r"\bstop (?:sign|light|watch)\b|\bbus stop\b|\bquiet game\b"
STOP_MAX_WORDS = 8
COMMAND_MAX_WORDS = 4


def write(path: Path, data: bytes, said: list[str]) -> None:
    """Write only what changed, so a second run touches nothing."""
    if not path.exists() or path.read_bytes() != data:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        said.append(f"wrote {path.relative_to(ROOT)}")


def mp3(pcm: bytes, rate: int) -> bytes:
    import lameenc
    enc = lameenc.Encoder()
    enc.set_bit_rate(KBPS)
    enc.set_in_sample_rate(rate)
    enc.set_channels(1)
    enc.set_quality(2)
    enc.silence()
    return bytes(enc.encode(pcm) + enc.flush())


def sounds(toys: Path, story, said: list[str]) -> dict:
    src = toys / "offline" / "sfx"
    if not (src / "index.json").exists():
        sys.exit(f"No approved sounds here: {src / 'index.json'} is missing. Give the path to the toys' checkout.")
    index = json.loads((src / "index.json").read_text())
    out = {}
    for name in sorted(index):
        with wave.open(str(src / f"{name}.wav")) as w:
            if (w.getnchannels(), w.getsampwidth()) != (1, 2):
                sys.exit(f"{name}.wav is not 16-bit mono")
            rate, pcm = w.getframerate(), w.readframes(w.getnframes())
        pcm = story.trim_lead(pcm, rate)
        write(ROOT / "docs" / "snd" / f"{name}.mp3", mp3(pcm, rate), said)
        r = index[name]
        out[name] = {"seconds": round(len(pcm) / 2 / rate, 2), "title": r.get("title", ""), "author": r.get("author", ""),
                     "license": r.get("license", ""), "url": r.get("url", "")}
    for old in sorted((ROOT / "docs" / "snd").glob("*.mp3")):
        if old.stem not in out:
            old.unlink()
            said.append(f"removed {old.relative_to(ROOT)}")
    return out


def rules(story, camera, config) -> dict:
    return {
        "cues": [[name, act, thing] for name, (act, thing) in story.CUES.items()],
        "borrows": {k: list(v) for k, v in story.BORROWS.items()},
        "not": story._NOT.pattern, "notClause": story._NOT_CLAUSE.pattern, "like": story._LIKE.pattern,
        "clauseWord": story._CLAUSE_WORD.pattern, "clauseMark": story._CLAUSE_MARK.pattern,
        "troll": story._TROLL.pattern, "dino": story._DINO.pattern,
        "end": story._END.pattern, "endSaid": story._END_N.pattern, "endAlone": story._END_FAST.pattern,
        "endAloneNot": ["in", "at", "to", "by", "near", "until", "till", "from", "before", "is", "was"],
        "reported": story._REPORTED.pattern,
        "stop": camera._STOP.pattern, "stopNot": STOP_NOT, "stopMaxWords": STOP_MAX_WORDS, "commandMaxWords": COMMAND_MAX_WORDS,
        "timing": {"repeatS": config.STORY_REPEAT_S, "mentionRepeatS": config.STORY_MENTION_REPEAT_S, "joinS": config.STORY_JOIN_S,
                   "cutAfterS": config.STORY_CUT_AFTER_S, "soundMaxS": config.STORY_SOUND_MAX_S, "fadeS": config.STORY_FADE_S,
                   "most": config.STORY_CHORUS_MAX, "severalS": config.STORY_CHORUS_S, "twiceUnderS": config.STORY_TWICE_UNDER_S,
                   "quietS": config.STORY_EARS_QUIET_S, "restartS": config.STORY_EARS_PAUSE_S, "idleS": config.STORY_IDLE_S},
    }


def bare(text: str) -> str:
    """As a recogniser that writes no punctuation hands it over."""
    return " ".join(re.sub(r"[^a-z0-9' ]", " ", text.lower().replace("’", "'")).split())


def parity(toys: Path, story, camera) -> dict:
    sys.path.insert(0, str(toys / "tools"))
    import story_lines
    lines = [text for story_ in story_lines.STORIES.values() for text, _wait, _want in story_]
    lines += [x for x in (ROOT / "tests" / "sentences.txt").read_text().splitlines() if x.strip() and not x.startswith("#")]
    seen, picks, says = set(), [], []
    for text in lines:
        for t in (text, bare(text)):
            if t in seen:
                continue
            seen.add(t)
            named = story.pick_all(t)
            picks.append({"text": t, "skip": [], "rest": [], "want": named})
            if named:      # the same words a moment later: played lately, and only its sound word brings it back
                picks.append({"text": t, "skip": named[:1], "rest": [], "want": story.pick_all(t, skip=set(named[:1]))})
                picks.append({"text": t, "skip": [], "rest": named, "want": story.pick_all(t, rest=set(named))})
            says.append({"text": t, "end": bool(story.ends(t) or story.fast_end(t)),
                         "stop": bool(camera.wants_stop(t) and story.is_command(t))})
    have = ["owl", "owl2", "owl3", "troll", "dino_roar", "dino_growl", "bridge_creak", "bridge_creak2", "bee"]
    turns = [{"name": n, "n": i, "have": have, "want": story.variant(n, i, set(have))} for n in ("owl", "troll", "bee", "frog") for i in range(4)]
    trolls = [{"names": ["dino_roar", "dog"], "story": s, "want": story.troll_story(["dino_roar", "dog"], s)}
              for s in ("a terrible troll lived under the bridge", "a dinosaur met a troll", "once there was a giant", "the dog sat down")]
    return {"picks": picks, "says": says, "turns": turns, "trolls": trolls}


def credits(names: dict) -> str:
    rows = "\n".join(
        f'      <li><a href="{html.escape(r["url"])}">{html.escape(r["title"] or name)}</a> by {html.escape(r["author"])} '
        f'<span>for {html.escape(re.sub(r"[0-9]+$", "", name).replace("_", " "))}, {html.escape(r["license"])}</span></li>'
        for name, r in names.items())
    return (ROOT / "tools" / "credits.html").read_text().replace("<!-- recordings -->", rows).replace("<!-- count -->", str(len(names)))


COMMON = set("""after all and another away back came down for forth four her him his into let little off one own ran the them
three through two under was went well five six seven eight nine ten eleven twelve half whole small tiny fast slowly took
turned pulled pushed led drew play played fair own sound sounded people town city school dad father key pen ing ens ies ves""".split())


def hotwords(rules: dict) -> str:
    """The plain words in the sound rules, one a line in capitals: the recogniser leans toward these when unsure."""
    dictionary = set(Path("/usr/share/dict/words").read_text().lower().split())
    words = {"the end"}
    for _, *patterns in rules["cues"]:
        for pattern in patterns:
            flat = re.sub(r"\\[wsbd][*+?]?|\[[^\]]*\][*+?]?|\{[^}]*\}", " ", pattern)
            for w in re.findall(r"[a-z]+\??", flat):
                w = w[:-2] if w.endswith("?") else w          # "hens?" names the hen
                if len(w) >= 3 and w in dictionary and w not in COMMON:
                    words.add(w)
    return "".join(w.upper() + "\n" for w in sorted(words))


def version(docs: Path) -> str:
    """What docs/version.js must say: phones keep the old page until this changes."""
    h = hashlib.sha256()
    for p in sorted(docs.rglob("*")):
        if p.is_file() and p.name != "version.js" and not p.name.startswith("."):
            h.update(p.relative_to(docs.parent).as_posix().encode() + b"\0" + p.read_bytes())
    return f'self.VERSION = "{h.hexdigest()[:12]}";\n'


def name_rows(names: dict, said: list[str], picker: Path = Path.home() / "sound-picker") -> None:
    """A sound the toys gained from the sound picker gets its screen name from there (sounds.json and site/i18n), added as a
    new row of docs/sound-names.js. Rows already written are never changed."""
    path = ROOT / "docs" / "sound-names.js"
    text = path.read_text()
    order = re.search(r"ORDER = \[(.*?)\]", text).group(1).replace("'", "").split(", ")
    have = set(re.findall(r"^  (\w+): '", text, re.M))
    new = sorted({re.sub(r"[0-9]+$", "", n) for n in names} - have)
    if not new or not (picker / "sounds.json").exists():
        return
    labels = json.loads((picker / "sounds.json").read_text())
    theirs = {c: json.loads((picker / "site" / "i18n" / f"{c}.json").read_text())["noises"] for c in order if c != "en"}
    rows = []
    for n in new:
        if n not in labels:
            continue
        en = re.sub(r"^(?:a|an|the) ", "", labels[n]["label"])
        cells = [en] + [theirs[c].get(n, en) for c in order[1:]]
        rows.append(f"  {n}: '" + "|".join((c[:1].upper() + c[1:]).replace("\\", "").replace("'", "’").replace("|", " ") for c in cells) + "',\n")
    at = text.index("};", text.index("const ROWS = {"))
    path.write_text(text[:at] + "".join(rows) + text[at:])
    said.append(f"named {len(rows)} new sounds from the sound picker")


def main() -> None:
    toys = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / "Downloads" / "sentient").expanduser().resolve()
    sys.path.insert(0, str(toys))
    try:
        from brain import camera, config, story
    except ImportError as e:
        sys.exit(f"Cannot read the toys' story rules from {toys}: {e}")
    said: list[str] = []
    names = sounds(toys, story, said)
    data = rules(story, camera, config)
    check = ("for (const [n, a, t] of JSON.parse(require('fs').readFileSync(0))) for (const p of [a, t]) "
             "try { new RegExp(p) } catch (e) { console.log(n + ': ' + p); process.exit(1) }")
    bad = subprocess.run(["node", "-e", check], input=json.dumps(data["cues"]), capture_output=True, text=True)
    if bad.returncode:      # the page's regex engine must read every pattern
        sys.exit(f"The page cannot read the words for '{bad.stdout.strip().split(': ')[0]}': {bad.stdout.strip()}")
    dump = lambda x: (json.dumps(x, indent=1, ensure_ascii=False) + "\n").encode()     # noqa: E731
    write(ROOT / "docs" / "sounds.json", dump(names), said)
    write(ROOT / "docs" / "rules.json", dump(data), said)
    name_rows(names, said)
    write(ROOT / "docs" / "credits.html", credits(names).encode(), said)
    write(ROOT / "docs" / "hotwords.txt", hotwords(data).encode(), said)
    write(ROOT / "tests" / "parity.json", dump(parity(toys, story, camera)), said)
    write(ROOT / "docs" / "version.js", version(ROOT / "docs").encode(), said)
    print("\n".join(said) if said else "nothing changed")
    print(f"{len(names)} recordings of {len({re.sub(r'[0-9]+$', '', n) for n in names})} sounds, "
          f"{sum(p.stat().st_size for p in (ROOT / 'docs' / 'snd').glob('*.mp3')) / 1e6:.1f} MB")
    sys.exit(subprocess.run(["node", "--test"], cwd=ROOT).returncode)


if __name__ == "__main__":
    main()
