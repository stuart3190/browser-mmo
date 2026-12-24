/* eslint-disable @typescript-eslint/no-require-imports */
// Two independent, new dev users. No admin actions, database access or debug hooks.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const url = process.env.WEB_URL || 'http://127.0.0.1:5178';
assert(
  ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname),
  'Use the isolated development stack.',
);
const dir = process.argv[2] || '/tmp/odyssey-social';
fs.mkdirSync(dir, { recursive: true });
const suffix = randomBytes(5)
  .toString('hex')
  .replace(/[0-9]/g, (n) => 'abcdefghij'[Number(n)]);
const names = ['Kestrel' + suffix, 'Tern' + suffix];
const guild = 'The Far Road ' + suffix;
const checks = [];
const errors = [];
const mark = (text) => {
  checks.push(text);
  console.log('PASS', text);
};
const button = (p, name) => p.getByRole('button', { name, exact: true });
const tab = (p, name) => p.getByRole('tab', { name }).click();
const panel = (p) => p.locator('[data-window=social]');
const input = (p, label) => panel(p).getByRole('textbox', { name: label, exact: true });
const send = async (p, label, text, buttonText = 'Send') => {
  await input(p, label).fill(text);
  await button(panel(p), buttonText).click();
};
async function menu(p, id) {
  const ctl = p.locator('[data-open=' + id + ']');
  if (!(await ctl.isVisible())) {
    const more = p.getByRole('button', { name: /^More|^Menu/ }).first();
    if (await more.isVisible()) await more.click();
  }
  await ctl.click();
}
async function enter(p, idx, create = true) {
  console.log('Opening', idx, create ? 'fresh' : 'return');
  await p.goto(url);
  await p.locator('[name=username]').fill(names[idx]);
  await p.locator('#login-form button').click();
  if (create) {
    await p.locator('#create-form [name=name]').fill(names[idx]);
    await p
      .locator('#create-form [name=classId]')
      .selectOption(idx ? 'class.mage' : 'class.warrior');
    await p.locator('#create-form button').click();
  } else await p.locator('#char-list button').first().click();
  await p.locator('[data-testid=continue-browser], [data-testid=player-frame]').first().waitFor();
  if (await p.locator('[data-testid=continue-browser]').isVisible())
    await p.locator('[data-testid=continue-browser]').click();
  await p.locator('[data-testid=player-frame]').waitFor();
  if (await p.locator('.guide-close').isVisible()) await p.locator('.guide-close').click();
}
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const a = await browser.newPage({ viewport: { width: 1100, height: 740 } });
  const b = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  for (const p of [a, b]) {
    p.setDefaultTimeout(45000);
    p.on('requestfailed', (req) =>
      console.warn('Request failed', new URL(req.url()).pathname, req.failure()?.errorText),
    );
    p.on('console', (m) => {
      if (m.type() === 'error') console.warn('Browser error', m.text().slice(0, 300));
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) console.warn('HTTP', r.status(), new URL(r.url()).pathname);
      if (r.status() >= 400 && r.url().includes('/social'))
        errors.push(String(r.status()) + ' social API');
    });
  }
  try {
    await enter(a, 0);
    await enter(b, 1);
    mark('Desktop and portrait touch clients enter the world');
    await menu(a, 'social');
    await send(a, 'Character name', names[1], 'Add friend');
    await b.locator('[data-open=social]').filter({ hasText: '•' }).waitFor({ state: 'attached' });
    mark('Incoming friend activity shows on the closed Social menu');
    await menu(b, 'social');
    await button(panel(b), 'Accept').click();
    await button(panel(a), 'Message').click();
    await button(panel(b), 'Message').click();
    mark('Contact acceptance updates the open sender window');
    await send(a, 'Message ' + names[1], 'Meet at the forge.');
    await panel(b).getByText('Meet at the forge.', { exact: false }).waitFor();
    await send(b, 'Message ' + names[0], 'Bring the sword.');
    await panel(a).getByText('Bring the sword.', { exact: false }).waitFor();
    mark('Private messages delivered in both directions');
    await b.screenshot({ path: dir + '/whisper.png' });
    await tab(a, 'Guild');
    await tab(b, 'Guild');
    await send(a, 'Guild name', guild, 'Create guild');
    await send(a, 'Character name', names[1], 'Invite');
    await button(panel(b), 'Join').click();
    await input(b, 'Guild message').waitFor();
    await send(b, 'Guild message', 'For the Marches.');
    await panel(a).getByText('For the Marches.', { exact: false }).waitFor();
    mark('Guild invite, join and guild history update');
    await a.screenshot({ path: dir + '/guild.png' });
    await enter(b, 1, false);
    await menu(b, 'social');
    await button(panel(b), 'Message').click();
    await panel(b).getByText('Bring the sword.', { exact: false }).waitFor();
    await tab(b, 'Guild');
    await panel(b).getByText('For the Marches.', { exact: false }).waitFor();
    mark('Friend, guild and both histories persist after a fresh login');
    for (const p of [a, b]) await button(panel(p), 'Close Social').click();
    await menu(a, 'party');
    await button(a, 'Invite ' + names[1]).click();
    await button(b, 'Accept party').click();
    await button(a, 'Party chat').click();
    await send(a, 'Party message', 'Stay near the road.');
    await b.locator('[data-open=social]').filter({ hasText: '•' }).waitFor({ state: 'attached' });
    mark('Party message shows activity while the chat window is closed');
    await menu(b, 'social');
    await input(b, 'Party message').waitFor();
    await panel(b).getByText('Stay near the road.', { exact: false }).waitFor();
    mark('Party-only chat through game controls');
    await b.screenshot({ path: dir + '/party.png' });
    await tab(b, 'Friends');
    await button(panel(b), 'Block').click();
    await button(panel(b), 'Confirm').click();
    await panel(b).getByText('Blocked players (1)', { exact: true }).click();
    await button(panel(b), 'Unblock').click();
    await panel(b).getByText('Blocked players (0)', { exact: true }).waitFor();
    await panel(b)
      .getByText(/No contacts yet/)
      .waitFor();
    mark('Blocking and unblocking remove the old contact on touch');
    assert.deepEqual(errors, []);
    mark('No page errors or failed social requests');
  } catch (err) {
    for (const [index, p] of [a, b].entries()) {
      console.warn(
        index,
        await p
          .locator('body')
          .innerText()
          .catch(() => ''),
      );
      await p.screenshot({ path: dir + '/error-' + index + '.png' }).catch(() => {});
    }
    throw err;
  } finally {
    fs.writeFileSync(dir + '/checks.json', JSON.stringify({ checks, errors }, null, 2));
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
