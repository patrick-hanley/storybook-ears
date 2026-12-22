// Read one story into the page's real microphone path, in a hidden Chrome, and score the sounds it plays against the
// toys' expected list. Run: node tools/story_check.mjs <page url> <clips folder> <story> [query] [port]
// e.g. node tools/story_check.mjs http://localhost:8791/ /tmp/clips bremen      (serve docs/ first; DUMP=1 lists what it heard)
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
const [base, dir, name, query = '', port = '9333'] = process.argv.slice(2);
const marks = JSON.parse(readFileSync(`${dir}/${name}.json`));
const total = marks.at(-1).end + 5;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(tmpdir() + '/story-check-')}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${dir}/${name}.wav%noloop`, '--disable-features=AudioServiceSandbox,AudioServiceOutOfProcess', '--autoplay-policy=no-user-gesture-required', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs = null;
for (let i = 0; i < 40 && !tabs; i++) {     // Chrome can take a while to open its port
  await sleep(500);
  tabs = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => null);
}
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiters = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && waiters.has(m.id)) waiters.get(m.id)(m); };
const send = (method, params = {}) => new Promise((r) => { waiters.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Page.navigate', { url: `${base}?type=1${query}` });
await sleep(name === 'warm' ? 1 : 2000);
// The stream opens at the click; the clip's clock starts there.
await ev(`window.__log = []; window.__t0 = 0;
  const say = document.getElementById('say'), stage = document.getElementById('stage'), heard = document.getElementById('heard');
  let was = false, lastSay = '';
  new MutationObserver(() => { const on = stage.classList.contains('sounding'); const s = say.textContent;
    if (on && (!was || s !== lastSay)) __log.push({ t: (performance.now() - __t0) / 1000, sound: say.dataset.sound || s });
    if (stage.dataset.state !== 'listening' && stage.dataset.state !== __state) __log.push({ t: (performance.now() - __t0) / 1000, state: stage.dataset.state });
    window.__state = stage.dataset.state; was = on; lastSay = s; }).observe(stage, { subtree: true, childList: true, attributes: true, characterData: true });
  let lastHeard = '';
  new MutationObserver(() => { if (heard.textContent !== lastHeard) { lastHeard = heard.textContent; __log.push({ t: (performance.now() - __t0) / 1000, heard: lastHeard }); } }).observe(heard, { subtree: true, childList: true, characterData: true });
  __t0 = performance.now(); document.getElementById('go').click(); 1`);
await sleep(total * 1000);
const log = JSON.parse(await ev('JSON.stringify(__log)'));
const lag = await ev(`document.getElementById('lag').textContent`);
chrome.kill();
const key = (s) => s.toLowerCase().replace(/ /g, '_');
let hit = 0, want = 0, extra = 0; const rows = [];
marks.forEach((m, i) => {
  const from = m.start + 0.3, to = i + 1 < marks.length ? marks[i + 1].start + 0.3 : 1e9;
  const got = log.filter((e) => e.sound && e.t >= from && e.t < to).map((e) => key(e.sound));
  const left = [...got]; let h = 0;
  for (const w of m.want) { const j = left.indexOf(w); if (j >= 0) { left.splice(j, 1); h++; } }
  hit += h; want += m.want.length; extra += left.length;
  const said = log.filter((e) => e.heard !== undefined && e.t >= from - 12 && e.t < to).map((e) => e.heard).at(-1) || '';
  const first = log.find((e) => e.sound && e.t >= from && e.t < to);
  rows.push(`${h === m.want.length && !left.length ? 'ok  ' : 'MISS'} want [${m.want}] got [${got}]${first ? ' +' + (first.t - m.end).toFixed(2) + 's' : ''} | ${m.text.slice(0, 60)} | heard: ${said.slice(-70)}`);
});
const end = log.find((e) => e.state);
if (process.env.DUMP) { const h = log.filter((e) => e.heard !== undefined || e.sound); h.forEach((e, i) => { const n = h[i + 1]; if (e.sound) console.log(`   ${e.t.toFixed(1)} >> ${e.sound}`); else if (e.heard && !(n && n.heard && n.heard.startsWith(e.heard.slice(0, Math.max(4, e.heard.length - 12))))) console.log(`   ${e.t.toFixed(1)} ${e.heard}`); }); }
console.log(rows.join('\n'));
console.log(`RESULT ${name}: ${hit} of ${want} expected, ${extra} extra, ended: ${end ? end.state + ' at ' + end.t.toFixed(1) + ' s (clip "The end." at ' + marks.at(-1).end.toFixed(1) + ')' : 'never'} | ${lag}`);
process.exit(0);
