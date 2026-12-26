"""Read one story aloud from this Mac's speakers to a real iPhone on a USB cable, and score the sounds the page plays.
The phone runs the page in Safari with its own microphone; this only taps Start, plays the clip and reads the page.
Phone: Settings, Apps, Safari, Advanced, Web Inspector on. Leave it unlocked beside the speakers with Safari in front.
Run: python3 tools/phone_check.py <page url> <clips folder> <story> [query]     (needs: pip install pymobiledevice3)
     python3 tools/phone_check.py <page url> - look                              (only report what the page shows)
DUMP=1 lists everything it heard. DICT=1 uses the phone's own dictation."""
import asyncio, json, os, subprocess, sys
from contextlib import asynccontextmanager
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService

WATCH = """window.__log = []; window.__t0 = performance.now(); window.__state = '';
  const say = document.getElementById('say'), stage = document.getElementById('stage'), heard = document.getElementById('heard');
  let was = false, lastSay = '', lastHeard = '';
  const at = () => (performance.now() - __t0) / 1000;
  new MutationObserver(() => { const on = stage.classList.contains('sounding'); const s = say.textContent;
    if (on && (!was || s !== lastSay)) __log.push({ t: at(), sound: say.dataset.sound || s });
    if (stage.dataset.state !== __state) __log.push({ t: at(), state: stage.dataset.state });
    window.__state = stage.dataset.state; was = on; lastSay = s; }).observe(stage, { subtree: true, childList: true, attributes: true, characterData: true });
  new MutationObserver(() => { if (heard.textContent !== lastHeard) { lastHeard = heard.textContent; __log.push({ t: at(), heard: lastHeard }); } }).observe(heard, { subtree: true, childList: true, characterData: true });
  window.addEventListener('pagehide', () => { try { localStorage.__left = String(Date.now()); } catch (e) {} });
  1"""
# REC=<file.wav> keeps what the phone's microphone gave the recogniser (16 kHz), to try other recognisers on later.
TAPE = """window.__tape = []; const Node = window.AudioWorkletNode;
  window.AudioWorkletNode = function (ctx, name, o) { const n = new Node(ctx, name, o);
    n.port.addEventListener('message', (e) => { const x = e.data, y = new Int16Array(x.length);
      for (let i = 0; i < x.length; i++) y[i] = Math.max(-32768, Math.min(32767, x[i] * 32768)); __tape.push(y); });
    return n; }; 1"""
REEL = """(() => { const n = __tape.reduce((a, c) => a + c.length, 0), all = new Uint8Array(n * 2); let at = 0;
  for (const c of __tape) { all.set(new Uint8Array(c.buffer), at); at += c.length * 2; }
  window.__reel = ''; for (let i = 0; i < all.length; i += 30000) __reel += btoa(String.fromCharCode.apply(null, all.subarray(i, i + 30000)));
  return __reel.length; })()"""
SHOWS = """JSON.stringify({ state: document.getElementById('stage')?.dataset.state, say: document.getElementById('say')?.textContent,
  more: document.getElementById('more')?.textContent, lag: document.getElementById('lag')?.textContent, url: location.href,
  watching: !!window.__log, leaning: document.getElementById('stage')?.dataset.leaning, seen: document.visibilityState })"""


@asynccontextmanager
async def tab(want, timeout=20):
    """An inspector session on the phone's first Safari tab whose address contains one of `want`."""
    lockdown = await create_using_usbmux()
    inspector = WebinspectorService(lockdown=lockdown)
    await inspector.connect()
    try:
        async with inspector:
            for _ in range(timeout):
                pages = [p for p in await inspector.get_open_application_pages(timeout=1) if any(w in p.page.web_url for w in want)]
                if pages: break
                await asyncio.sleep(1)
            else:
                raise SystemExit(f'no Safari tab on the phone with "{want}" in its address (is the phone unlocked, Safari in front?)')
            session = await inspector.inspector_session(pages[0].application, pages[0].page)
            await session.runtime_enable()
            yield session
    finally:
        await inspector.close()


async def ev(session, js):
    return await session.runtime_evaluate(js, return_by_value=True)


async def shows(session):
    return json.loads(await ev(session, SHOWS))


async def main(base, clips, name, query=''):
    site = base.split('//')[1].split('?')[0]
    if name != 'look' and not os.environ.get('STAY'):      # a fresh page each run, in the tab that already has it or a blank one
        async with tab([site, 'about:blank']) as s:
            await ev(s, f'window.location = "{base}?type=1{query}&run={os.getpid()}"')
        await asyncio.sleep(5)
    async with tab([site]) as s:
        if name == 'look':
            return print(await shows(s))
        marks = json.load(open(f'{clips}/{name}.json'))
        if not (await shows(s))['watching']: await ev(s, WATCH)
        if os.environ.get('REC'): await ev(s, TAPE)
        if os.environ.get('DICT') and (await shows(s))['state'] in ('first', 'ready'):      # DICT=1: the phone's own dictation, through the page's switch
            await s.send_and_receive({'method': 'Runtime.evaluate', 'params': {'expression': "document.getElementById('other').click()", 'emulateUserGesture': True}})
            await asyncio.sleep(1)
        if (await shows(s))['state'] in ('first', 'ready', 'swap'):      # a tap the phone counts as a finger; the plain call does not unlock its sound
            await s.send_and_receive({'method': 'Runtime.evaluate', 'params': {'expression': "document.getElementById('go').click()", 'emulateUserGesture': True}})
        for i in range(240):          # the first visit fetches 60 MB before it can listen
            now = await shows(s)
            if now['state'] == 'listening': break
            if i % 5 == 0: print('  waiting:', now['state'], '|', now['say'], '|', now['more'], flush=True)
            await asyncio.sleep(1)
        else:
            raise SystemExit(f'never started listening: {now}')
        await ev(s, 'window.__log = []; window.__t0 = performance.now(); if (window.__tape) __tape.length = 0; 1')
        play = subprocess.Popen(['afplay', f'{clips}/{name}.wav'])
        total = marks[-1]['end'] + 6
        for _ in range(int(total // 5)):
            await asyncio.sleep(5)
            await ev(s, '1')          # keeps the cable session alive
        await asyncio.sleep(total % 5)
        play.terminate()
        log = json.loads(await ev(s, 'JSON.stringify(__log)'))
        end = await shows(s)
        if os.environ.get('REC'):
            import base64, wave
            n, got = await ev(s, REEL), ''
            while len(got) < n: got += await ev(s, f'__reel.slice({len(got)}, {len(got) + 400000})')
            w = wave.open(os.environ['REC'], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
            w.writeframes(base64.b64decode(got)); w.close()
    key = lambda x: x.lower().replace(' ', '_')
    hit = want = extra = 0
    for i, m in enumerate(marks):
        a, b = m['start'] + 0.3, marks[i + 1]['start'] + 0.3 if i + 1 < len(marks) else 1e9
        got = [key(e['sound']) for e in log if 'sound' in e and a <= e['t'] < b]
        left, h = list(got), 0
        for w in m['want']:
            if w in left: left.remove(w); h += 1
        hit += h; want += len(m['want']); extra += len(left)
        said = ([e['heard'] for e in log if 'heard' in e and a - 12 <= e['t'] < b] or [''])[-1]
        first = next((e for e in log if 'sound' in e and a <= e['t'] < b), None)
        print(('ok  ' if h == len(m['want']) and not left else 'MISS'), f"want {m['want']} got {got}",
              f"+{first['t'] - m['end']:.2f}s" if first else '', '|', m['text'][:60], '| heard:', said[-70:])
    if os.environ.get('DUMP'):
        for e in log:
            print('  ', f"{e['t']:.1f}", '>> ' + e['sound'] if 'sound' in e else e.get('heard', e.get('state')))
    ended = next((e for e in log if e.get('state') and e['state'] != 'listening'), None)
    print(f"RESULT {name}: {hit} of {want} expected, {extra} extra, ended: "
          + (f"{ended['state']} at {ended['t']:.1f} s (clip \"The end.\" at {marks[-1]['end']:.1f})" if ended else 'never')
          + f" | {end['lag']} | now {end['state']} | word list {end.get('leaning') or 'no'}")


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:]))
