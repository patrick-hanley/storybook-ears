"""Spoken clips of the toys' six test stories (tools/story_lines.py in the toys' repo), for tools/story_check.mjs.
Run: python3 tools/story_clips.py <folder> [toys checkout]      (macOS: uses say and afconvert)"""
import sys, json, subprocess, wave, os
sys.path.insert(0, os.path.join(os.path.expanduser(sys.argv[2] if len(sys.argv) > 2 else '~/Downloads/sentient'), 'tools'))
from story_lines import STORIES
out = sys.argv[1]
for name, lines in STORIES.items():
    frames = bytearray(b'\0' * 2 * 48000 * 5); marks = []
    for i, (text, pause, want) in enumerate(list(lines) + [("The end.", 4, [])]):
        start = len(frames) / 96000
        subprocess.run(['say', '-o', f'{out}/t.aiff', text], check=True)
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@48000', '-c', '1', f'{out}/t.aiff', f'{out}/t.wav'], check=True)
        r = wave.open(f'{out}/t.wav'); frames += r.readframes(r.getnframes()); r.close()
        marks.append({'text': text, 'start': start, 'end': len(frames) / 96000, 'want': want})
        frames += b'\0' * 2 * 48000 * pause
    w = wave.open(f'{out}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); w.writeframes(bytes(frames)); w.close()
    json.dump(marks, open(f'{out}/{name}.json', 'w'))
    print(name, len(lines), 'lines', round(len(frames) / 96000), 's')
