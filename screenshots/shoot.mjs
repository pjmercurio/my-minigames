// Retakes the README screenshots: drives headless Chrome as a phone (390x844, touch), opens each live game,
// starts its solo mode (see plan.json), saves a screenshot, then shrinks it to 390 wide with sips.
// Run from the repo root:  node screenshots/shoot.mjs
import { spawn, execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = process.argv[2] || HERE, CH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', PORT = 9333;
const chrome = spawn(CH, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'shoot-')), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (ver.length) break; } catch (e) {} await sleep(200); }
const page = ver.find(t => t.type === 'page'); const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait[d.id]) { wait[d.id](d); delete wait[d.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const js = async code => (await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); const f = `${OUT}/${name}.png`; fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); execFileSync('sips', ['-Z', '844', f], { stdio: 'ignore' }); console.log('saved', name); };
// steps per game: [js to run, ms to wait after], then a screenshot name
const plan = JSON.parse(fs.readFileSync(process.argv[3] || path.join(HERE, 'plan.json'), 'utf8'));
for (const g of plan) { await send('Page.navigate', { url: g.url }); await sleep(g.load || 3500);
  for (const [code, ms, name] of g.steps) { if (code) { try { console.log(g.url.split('/')[3], '->', await js(code)); } catch (e) { console.log('err', e.message); } } await sleep(ms || 0); if (name) await shot(name); } }
ws.close(); chrome.kill();
