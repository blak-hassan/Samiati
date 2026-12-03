import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const port = 9445;
const profile = process.env.TEMP + '\\samiati-cdp-e2e-' + Date.now();
const reportPath = 'C:\\Users\\pc\\Documents\\samiati-1.0\\docs\\demo-testing\\ROUND5-E2E-CHECKS.md';
await mkdir('C:\\Users\\pc\\Documents\\samiati-1.0\\docs\\demo-testing', { recursive: true });

const child = spawn(edge, [
  '--headless=new', '--disable-gpu', '--no-first-run',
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
  await sleep(300);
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
const evalJs = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return res.result?.result?.value;
};
const nav = async (path, waitMs = 2000) => {
  await send('Page.navigate', { url: 'http://localhost:3000' + path });
  await sleep(waitMs);
};

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });

const results = [];
const check = (name, pass, detail) => {
  results.push({ name, pass, detail });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail);
};

try {
  // 1. Onboarding multi-select + Kikuyu payoff -> Chat personalized starters + Kikuyu reply
  await nav('/onboarding', 2000);
  const onboardingDone = await evalJs(`(() => {
    const select = document.querySelector('select');
    if (select) {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, 'ki');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const btns = [...document.querySelectorAll('fieldset button')];
    const toggle = (label) => {
      const b = btns.find((el) => el.textContent?.trim() === label);
      if (b && b.getAttribute('aria-pressed') === 'false') b.click();
    };
    toggle('Community');
    toggle('Language practice');
    const submit = document.querySelector('button[type="submit"]');
    submit?.click();
    return Boolean(select && submit);
  })()`);
  await sleep(2500);
  const chatCheck = await evalJs(`(() => {
    const text = document.body.innerText;
    const textarea = document.querySelector('textarea');
    const placeholder = textarea?.getAttribute('placeholder') || '';
    const tailored = /Tailored for/i.test(text);
    const kiPrompts = /Prompts in Kikuyu/i.test(text);
    const firstCard = document.querySelector('section[aria-label="Ideas for your first question"] button');
    firstCard?.click();
    return { placeholder, tailored, kiPrompts, firstCardText: firstCard?.innerText?.replace(/\\s+/g, ' ') };
  })()`);
  await sleep(500);
  await evalJs(`(() => {
    const sendBtn = document.querySelector('button[aria-label*="Send"], button[type="submit"]');
    sendBtn?.click();
  })()`);
  await sleep(2000);
  const replyText = await evalJs(`document.body.innerText`);
  const kiReplyOk = /Macokio ma kĩonereria/.test(replyText) && !/grandmother/i.test(replyText);
  check(
    '1. Onboarding multi-select + Kikuyu end-to-end reply',
    Boolean(onboardingDone && chatCheck?.tailored && chatCheck?.kiPrompts && chatCheck?.placeholder?.includes('Ũrenda') && kiReplyOk),
    `tailored=${chatCheck?.tailored}, kiPrompts=${chatCheck?.kiPrompts}, placeholder="${chatCheck?.placeholder}", kiReply=${kiReplyOk}`
  );

  // 2. Rada all 5 category SVGs render with naturalWidth > 0
  await nav('/dashboard/discover', 2500);
  const radaCats = ['Kenya', 'Africa', 'Culture & ideas', 'Technology', 'World'];
  const loadedSvgs = [];
  for (const tab of radaCats) {
    const src = await evalJs(`(async () => {
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === ${JSON.stringify(tab)});
      btn?.click();
      await new Promise((r) => setTimeout(r, 600));
      const imgs = [...document.querySelectorAll('img')].filter((i) => i.src.includes('/demo/') && i.complete && i.naturalWidth > 0);
      return imgs.map((i) => new URL(i.src).pathname);
    })()`);
    if (Array.isArray(src)) loadedSvgs.push(...src);
  }
  const uniqueSvgs = [...new Set(loadedSvgs)].sort();
  check(
    '2. Rada renders all 5 category-specific SVGs',
    uniqueSvgs.length === 5,
    `loaded=${uniqueSvgs.join(', ')}`
  );

  // 3. Community detail binding isolates Kiswahili learners from Nairobi reading circle
  await nav('/dashboard/group-view?community=demo-community-2', 2000);
  const commState = await evalJs(`(() => {
    const text = document.body.innerText;
    return {
      hasHeading: text.includes('Kiswahili learners'),
      leakedNairobi: text.includes('Welcome to our reading circle'),
      hasEmptyPrompt: text.includes('No messages in Kiswahili learners yet'),
    };
  })()`);
  check(
    '3. Community thread binding (Kiswahili learners isolated)',
    Boolean(commState?.hasHeading && !commState?.leakedNairobi && commState?.hasEmptyPrompt),
    JSON.stringify(commState)
  );

  // 4. Settings mobile scroll button + Privacy Blocked/Muted + Data toggles + Notifications icons
  await nav('/dashboard/settings/account', 2000);
  const settingsMobile = await evalJs(`(() => {
    const btn = document.querySelector('button[aria-label="Scroll to more settings sections"]');
    const navEl = document.querySelector('nav[aria-label="Settings sections"]');
    const before = navEl?.scrollLeft ?? 0;
    btn?.click();
    return { hasScrollBtn: Boolean(btn), hasAccountControls: document.body.innerText.includes('Edit profile') && document.body.innerText.includes('Change password') && document.body.innerText.includes('Manage billing'), before };
  })()`);
  await nav('/dashboard/settings/privacy', 1500);
  const privacyText = await evalJs(`document.body.innerText`);
  await nav('/dashboard/settings/data', 1500);
  const dataText = await evalJs(`document.body.innerText`);
  check(
    '4. Settings mobile scroll affordance + Account/Privacy/Data controls',
    Boolean(
      settingsMobile?.hasScrollBtn &&
      settingsMobile?.hasAccountControls &&
      privacyText.includes('Blocked accounts') &&
      privacyText.includes('Muted accounts') &&
      dataText.includes('Data saver') &&
      dataText.includes('Auto-download media')
    ),
    `scrollBtn=${settingsMobile?.hasScrollBtn}, accountControls=${settingsMobile?.hasAccountControls}, privacyLinks=${privacyText.includes('Blocked accounts') && privacyText.includes('Muted accounts')}, dataToggles=${dataText.includes('Data saver') && dataText.includes('Auto-download media')}`
  );

  // 5. Billing 1-click plan switch
  await nav('/settings/billing', 2000);
  const billingRes = await evalJs(`(async () => {
    const switchTeam = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Switch to Team');
    switchTeam?.click();
    await new Promise((r) => setTimeout(r, 400));
    return {
      clicked: Boolean(switchTeam),
      noticeShown: document.body.innerText.includes('Team plan activated locally'),
    };
  })()`);
  check(
    '5. Billing 1-click plan switch',
    Boolean(billingRes?.clicked && billingRes?.noticeShown),
    JSON.stringify(billingRes)
  );

  // 6. Recovery flow preserves validated redirect_url to sign-in
  await nav('/forgot-password?return_url=%2Fdashboard%2Fsettings%2Ffeedback', 2000);
  const recoveryRes = await evalJs(`(async () => {
    const submit = document.querySelector('button[type="submit"]');
    submit?.click();
    await new Promise((r) => setTimeout(r, 400));
    const link = [...document.querySelectorAll('a')].find((a) => a.textContent?.includes('Continue to sign in'));
    return { href: link?.getAttribute('href') || null };
  })()`);
  check(
    '6. Account recovery preserves validated redirect_url to sign-in',
    recoveryRes?.href === '/sign-in?redirect_url=%2Fdashboard%2Fsettings%2Ffeedback',
    `href=${recoveryRes?.href}`
  );

  // 7. Reset demo state so captures stay clean
  await nav('/dashboard', 1500);
  await evalJs(`(() => {
    const resetBtn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Reset');
    resetBtn?.click();
  })()`);
  await sleep(1000);
} finally {
  ws.close();
  child.kill();
}

const passed = results.filter((r) => r.pass).length;
const md = [
  '# Round 5 Live Production-Build E2E Browser Checks',
  '',
  `Executed against \`NEXT_PUBLIC_APP_MODE=demo next start\` at \`390×844\` mobile viewport via headless Edge CDP.`,
  '',
  `**Summary:** ${passed} / ${results.length} live interactive checks passed.`,
  '',
  '| Check | Result | Observed Evidence |',
  '| --- | :---: | --- |',
  ...results.map((r) => `| ${r.name} | ${r.pass ? 'PASS' : 'FAIL'} | \`${r.detail.replace(/\|/g, '\\|')}\` |`),
  '',
].join('\n');
await writeFile(reportPath, md, 'utf8');
if (passed !== results.length) process.exit(1);
