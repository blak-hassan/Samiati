import { spawn } from 'node:child_process';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const port = 9333;
const profile = process.env.TEMP + '\\samiati-cdp-measure';
const url = 'http://localhost:3000/dashboard';

const child = spawn(edge, [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--remote-debugging-port=' + port,
  '--user-data-dir=' + profile,
  '--window-size=390,844',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 40; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    targets = await res.json();
    if (targets.some((t) => t.type === 'page')) break;
  } catch {}
  await sleep(500);
}
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no CDP page target');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 1, mobile: true,
});
await send('Page.navigate', { url });
await sleep(7000);

const expr = `(() => {
  const rect = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return {l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width),h:Math.round(r.height),t:Math.round(r.top)}; };
  return JSON.stringify({
    innerWidth,
    docScroll: document.documentElement.scrollWidth,
    bodyScroll: document.body.scrollWidth,
    h1: rect('h1'),
    h1text: document.querySelector('h1')?.textContent,
    main: rect('main'),
    form: rect('form[aria-label="Message Samiati"]'),
    formParent: rect('form[aria-label="Message Samiati"]')?.parentElement ? (() => { const r = document.querySelector('form[aria-label="Message Samiati"]').parentElement.getBoundingClientRect(); return {l:Math.round(r.left),r:Math.round(r.right),w:Math.round(r.width)}; })() : null,
    suggestions: rect('section[aria-label="Ideas for your first question"]'),
  });
})()`;
const result = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(result.result?.result?.value ?? JSON.stringify(result));
ws.close();
child.kill();
