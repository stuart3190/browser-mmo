/* eslint-disable */
// Real two-account exchange. Run against a disposable dev stack, never a public release.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { enter, walk } = require('./vertical-slice.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = process.argv[2] || '/tmp/odyssey-offers';
fs.mkdirSync(out, { recursive: true });
const key = Date.now()
  .toString(36)
  .replace(/[0-9]/g, (d) => 'abcdefghij'[+d]);
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const snap = async (p, name) => p.screenshot({ path: out + '/' + name + '.png', timeout: 16000 });
const first = process.env.WEB_URL || 'http://127.0.0.1:5178';
if (!['127.0.0.1', 'localhost'].includes(new URL(first).hostname))
  throw Error('Disposable dev stack only');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const errors = [];
  const a = await browser.newPage({ viewport: { width: 1260, height: 760 } });
  const b = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  for (const page of [a, b]) {
    page.setDefaultTimeout(25000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().includes('/v1/')) errors.push([r.status(), r.url()]);
    });
  }
  try {
    await a.goto(first);
    await a.locator('#login-form button:enabled').waitFor();
    await snap(a, 'login');
    await enter(a, 'River' + key, true, 'class.ranger');
    console.log('Ranger joined');
    await a.waitForTimeout(700);
    await snap(a, 'ranger');
    await walk(a, 8, -14);
    await a.keyboard.press('KeyE');
    await a.waitForFunction(() =>
      window.__mmo.items.some((i) => i.templateId === 'weapon.sword.iron_longsword'),
    );
    const id = await a.evaluate(
      () => window.__mmo.items.find((i) => i.templateId === 'weapon.sword.iron_longsword').id,
    );
    await a.keyboard.press('KeyB');
    await a.locator('[data-item-id="' + id + '"]').click();
    await a.getByRole('button', { name: 'Favourite', exact: true }).click();
    await a.getByRole('button', { name: 'Unfavourite', exact: true }).waitFor();
    await a.getByRole('button', { name: 'Mark junk', exact: true }).click();
    await a.getByRole('button', { name: 'Keep', exact: true }).click();
    await a.locator('[data-action=close]').click();
    console.log('Ranger picked up the sword and changed inventory flags');
    await enter(b, 'Vale' + key, true, 'class.cleric');
    await b.waitForTimeout(650);
    await snap(b, 'cleric');
    await a.bringToFront();
    await tab(a, 'Trade');
    await tab(a, 'Sell');
    await a.getByLabel('Stack to sell').selectOption(id);
    await a.getByPlaceholder('Leave blank for public market').fill('Vale' + key);
    await snap(a, 'offer');
    await a.getByRole('button', { name: /^Offer to Vale/ }).click();
    await a.getByRole('button', { name: /^Confirm .*Offer to Vale/ }).click();
    await a.getByRole('button', { name: /^Cancel listing/ }).waitFor();
    await a.waitForFunction((id) => !window.__mmo.items.some((i) => i.id === id), id);
    console.log('Escrow confirmed');
    await b.bringToFront();
    await b.getByRole('button', { name: /^Bag/ }).click();
    await tab(b, 'Trade');
    await tab(b, 'Offers');
    await b.getByRole('button', { name: /^Buy .*100 copper/ }).waitFor();
    await snap(b, 'inbox');
    await b.getByRole('button', { name: /^Buy .*100 copper/ }).tap();
    await b.getByRole('button', { name: /^Confirm .*Buy/ }).tap();
    await b.waitForFunction((id) => window.__mmo.items.some((i) => i.id === id), id);
    await tab(b, 'Backpack');
    await b.locator('[data-item-id="' + id + '"]').waitFor();
    await snap(b, 'bought');
    console.log('Cleric bought exact sword on touch');
    await b.reload();
    await enter(b, 'Vale' + key, false);
    await b.waitForFunction((id) => window.__mmo.items.some((i) => i.id === id), id);
    assert.deepEqual(errors, []);
    console.log('PASS same item after relog, no browser or HTTP errors');
  } catch (e) {
    console.log('Failure', String(e), errors);
    for (const [p, n] of [
      [a, 'seller'],
      [b, 'buyer'],
    ]) {
      console.log(n, (await p.locator('body').innerText()).slice(-900));
      await snap(p, n).catch(() => {});
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
