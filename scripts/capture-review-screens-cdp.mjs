import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const outDir = 'C:\\Users\\pc\\Documents\\samiati-1.0\\docs\\reviews\\screenshots';
const port = 9444;
const profile = process.env.TEMP + '\\samiati-cdp-capture';
await mkdir(outDir, { recursive: true });

const child = spawn(edge, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
  '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank',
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
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const mid = ++id;
  pending.set(mid, resolve);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
await send('Page.enable');

const routes = [
  ['dashboard-chat', '/dashboard'],
  ['discover', '/dashboard/discover'],
  ['saved-conversations', '/dashboard/saved-conversations'],
  ['communities', '/dashboard/communities'],
  ['messages', '/dashboard/messages'],
  ['changa', '/dashboard/changa'],
  ['profile', '/dashboard/profile'],
  ['settings-account', '/dashboard/settings/account'],
  ['settings-appearance', '/dashboard/settings/appearance'],
  ['billing', '/settings/billing'],
  ['pricing', '/pricing'],
  ['sign-in', '/sign-in'],
  ['onboarding', '/onboarding'],
  ['waitlist', '/waitlist'],
  ['languages', '/languages'],
];
const viewports = [
  ['desktop', 1280, 800, false],
  ['mobile', 390, 844, true],
];

for (const [vpName, width, height, mobile] of viewports) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  for (const [name, routePath] of routes) {
    await send('Page.navigate', { url: 'http://localhost:3000' + routePath });
    await sleep(mobile ? 3500 : 3000);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const data = shot.result?.data;
    if (data) {
      await writeFile(`${outDir}\\${name}-${vpName}.png`, Buffer.from(data, 'base64'));
      console.log('OK ' + vpName + ' ' + name);
    } else {
      console.log('FAIL ' + vpName + ' ' + name + ' ' + JSON.stringify(shot).slice(0, 200));
    }
  }
}
ws.close();
child.kill();
