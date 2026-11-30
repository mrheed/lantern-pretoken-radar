// Takes the dashboard's three screenshots with headless Chromium over the DevTools protocol (Node 22, no packages).
// usage: node tools/shoot.mjs <chrome binary> <output dir with dashboard/ and data.js> <screenshots dir>
// Each view is 1024 CSS px wide at device scale 1.40625, so the image is 1440 px wide; JPEG quality is searched
// so each file lands inside 300 to 350 KB, as the dossier asks.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [chrome, outDir, shotDir] = process.argv.slice(2);
const page = 'file://' + resolve(outDir, 'dashboard', 'index.html');
const VIEWS = [
  ['1-board.jpg', '', 1024, 1024],
  ['2-detail.jpg', 'p=PICK', 1024, 1024],
  ['3-filtered.jpg', 'ev=0&tier=early&sort=hour', 1024, 1024],
];
const port = 9300 + Math.floor(Math.random() * 500);
const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0;
const pending = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((ok, no) => { const i = ++id; pending.set(i, { ok, no }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
}
try {
  let info;
  for (let t = 0; t < 50 && !info; t++) { try { info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); } });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S('Page.enable'); await S('Runtime.enable');
  const pick = process.env.PICK || '';
  mkdirSync(shotDir, { recursive: true });
  for (const [name, hash0, w, h] of VIEWS) {
    const hash = hash0.replace('PICK', pick);
    await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1440 / w, mobile: false });
    await S('Page.navigate', { url: 'about:blank' }); await sleep(200);
    await S('Page.navigate', { url: page + (hash ? '#' + hash : '') });
    for (let t = 0; t < 300; t++) {
      const r = await S('Runtime.evaluate', { expression: 'document.body && document.body.dataset.ready === "1"', returnByValue: true });
      if (r.result.value) break; await sleep(100);
    }
    await sleep(300);
    let lo = 30, hi = 95, best = null;
    while (lo <= hi) { // the highest quality that stays under 350 KB
      const q = (lo + hi) >> 1, { data } = await S('Page.captureScreenshot', { format: 'jpeg', quality: q, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
      const buf = Buffer.from(data, 'base64');
      if (buf.length <= 350 * 1024) { best = { q, buf }; lo = q + 1; } else hi = q - 1;
    }
    writeFileSync(resolve(shotDir, name), best.buf);
    console.log(`${name}: quality ${best.q}, ${(best.buf.length / 1024).toFixed(0)} KB`);
  }
} finally { try { ws && ws.close(); } catch {} proc.kill('SIGKILL'); }
