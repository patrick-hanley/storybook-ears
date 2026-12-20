"""The sync, run for real on a small copy of the toys: three recordings and the toys' own story rules.

Run: .venv/bin/python -m unittest tests/test_sync.py      (needs the toys' checkout: TOYS=<path>, default ~/Downloads/sentient)
"""
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOYS = Path(os.environ.get("TOYS", Path.home() / "Downloads" / "sentient"))


def wav(path: Path, seconds: float, quiet_first: float = 0.0, rate: int = 16000) -> None:
    n, q = int(seconds * rate), int(quiet_first * rate)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(struct.pack(f"<{q + n}h", *([0] * q + [8000 if i // 20 % 2 else -8000 for i in range(n)])))


@unittest.skipUnless((TOYS / "brain" / "story.py").exists(), f"no toys' checkout at {TOYS}")
class SyncTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.page, self.toys = self.tmp / "page", self.tmp / "toys"
        for d in ("tools", "tests"):
            shutil.copytree(ROOT / d, self.page / d, ignore=shutil.ignore_patterns("__pycache__", "parity.json"))
        (self.page / "docs").mkdir()
        for f in ("rules.js", "player.js", "i18n.js", "sound-names.js"):
            shutil.copy(ROOT / "docs" / f, self.page / "docs" / f)
        for words in (ROOT / "docs" / "lang").glob("*/*.json"):      # each language's words and file list, not its 30 to 160 MB model
            (self.page / "docs" / "lang" / words.parent.name).mkdir(parents=True, exist_ok=True)
            shutil.copy(words, self.page / "docs" / "lang" / words.parent.name)
        shutil.copy(ROOT / "package.json", self.page)
        (self.toys / "brain").mkdir(parents=True)
        (self.toys / "tools").mkdir()
        (self.toys / "offline" / "sfx").mkdir(parents=True)
        for f in ("__init__.py", "story.py", "camera.py", "config.py"):
            shutil.copy(TOYS / "brain" / f, self.toys / "brain" / f)
        shutil.copy(TOYS / "tools" / "story_lines.py", self.toys / "tools")
        self.index = {n: {"title": f"A {n}", "author": "someone", "license": "CC0 1.0", "url": f"https://example.org/{n}", "seconds": 1.0}
                      for n in ("dog", "cat", "owl")}
        wav(self.toys / "offline" / "sfx" / "dog.wav", 1.0)
        wav(self.toys / "offline" / "sfx" / "cat.wav", 1.0, quiet_first=0.5)
        wav(self.toys / "offline" / "sfx" / "owl.wav", 2.0)
        self.save_index()

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def save_index(self):
        (self.toys / "offline" / "sfx" / "index.json").write_text(json.dumps(self.index))

    def sync(self):
        return subprocess.run([sys.executable, str(self.page / "tools" / "sync.py"), str(self.toys)], capture_output=True, text=True)

    def files(self):
        return {p.relative_to(self.page).as_posix(): p.read_bytes() for p in (self.page / "docs").rglob("*") if p.is_file()}

    def test_writes_the_recordings_their_credits_and_the_rules(self):
        r = self.sync()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        sounds = json.loads((self.page / "docs" / "sounds.json").read_text())
        self.assertEqual(sorted(sounds), ["cat", "dog", "owl"])
        self.assertEqual(sounds["owl"]["author"], "someone")
        for n in sounds:
            self.assertGreater((self.page / "docs" / "snd" / f"{n}.mp3").stat().st_size, 1000)
        rules = json.loads((self.page / "docs" / "rules.json").read_text())
        self.assertIn("dog", [c[0] for c in rules["cues"]])
        self.assertEqual(rules["timing"]["most"], 4)
        self.assertIn("https://example.org/owl", (self.page / "docs" / "credits.html").read_text())
        self.assertIn("3 recordings", (self.page / "docs" / "credits.html").read_text())

    def test_the_quiet_before_a_sound_is_cut(self):
        self.sync()
        sounds = json.loads((self.page / "docs" / "sounds.json").read_text())
        self.assertAlmostEqual(sounds["dog"]["seconds"], 1.0, delta=0.03)
        self.assertAlmostEqual(sounds["cat"]["seconds"], 1.0, delta=0.05)      # 1.5 s in the file, half a second of it quiet

    def test_a_second_run_changes_nothing(self):
        self.sync()
        before = self.files()
        r = self.sync()
        self.assertIn("nothing changed", r.stdout)
        self.assertEqual(self.files(), before)

    def test_a_recording_taken_out_of_the_toys_leaves_the_page(self):
        self.sync()
        version = (self.page / "docs" / "version.js").read_text()
        del self.index["owl"]
        self.save_index()
        self.sync()
        self.assertFalse((self.page / "docs" / "snd" / "owl.mp3").exists())
        self.assertNotIn("owl", json.loads((self.page / "docs" / "sounds.json").read_text()))
        self.assertNotIn("example.org/owl", (self.page / "docs" / "credits.html").read_text())
        self.assertNotEqual((self.page / "docs" / "version.js").read_text(), version)      # phones fetch the new set

    def test_no_approved_sounds_says_which_file_is_missing(self):
        (self.toys / "offline" / "sfx" / "index.json").unlink()
        r = self.sync()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("index.json is missing", r.stderr)

    def test_words_the_page_cannot_read_stop_the_sync(self):
        story = self.toys / "brain" / "story.py"
        story.write_text(story.read_text().replace('"thunder": (r"thunder\\w*|lightning", r""),', '"thunder": (r"thunder(?P<x>a)", r""),'))
        r = self.sync()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("cannot read the words for 'thunder'", r.stderr)

    def test_a_rule_the_page_gets_wrong_fails_the_sync(self):
        rules = self.page / "docs" / "rules.js"
        rules.write_text(rules.read_text().replace("if (LIKE.test(before)) continue;", ""))
        r = self.sync()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("rainy days", r.stdout)



class PublishedVersion(unittest.TestCase):
    def test_version_file_matches_the_page(self):
        """Phones keep the old page until docs/version.js changes: run tools/sync.py after any edit in docs/."""
        import importlib.util
        root = Path(__file__).resolve().parent.parent
        spec = importlib.util.spec_from_file_location("sync", root / "tools" / "sync.py")
        sync = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(sync)
        self.assertEqual((root / "docs" / "version.js").read_text(), sync.version(root / "docs"))


if __name__ == "__main__":
    unittest.main()
