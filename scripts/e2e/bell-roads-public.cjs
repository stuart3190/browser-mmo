/* eslint-disable @typescript-eslint/no-require-imports */
// Read-only smoke against the password-gated preview. Never send the reserved password to another origin.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const host = 'https://brokenodyssey.com';
const secret = fs.readFileSync('/etc/brokenodyssey/check-password', 'utf8').trim();
const expected = process.argv[2];
assert.match(expected, /^[a-f0-9]{40}$/);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const failures = [];
    for (const [width, height] of [
      [1200, 760],
      [390, 844],
    ]) {
      const touch = width < 500;
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        deviceScaleFactor: 0.75,
        serviceWorkers: 'block',
      });
      const p = await context.newPage();
      p.setDefaultTimeout(90000);
      const frames = new Set();
      p.on('websocket', (s) =>
        s.on('framereceived', ({ payload }) => {
          const kind = JSON.parse(payload.toString()).t;
          if (kind === 'error') failures.push('protocol');
          frames.add(kind);
        }),
      );
      p.on('pageerror', () => failures.push('page'));
      p.on('response', (res) => {
        if (res.status() >= 400)
          failures.push('HTTP ' + res.status() + ' ' + new URL(res.url()).pathname);
      });
      await p.route('**/*', (route) =>
        new URL(route.request().url()).origin === host ? route.continue() : route.abort(),
      );
      const release = await (await context.request.get(host + '/release.json')).json();
      assert.equal(release.commit, expected);
      await p.goto(host);
      assert.equal(new URL(p.url()).origin, host);
      await p.locator('[name=password]').waitFor();
      assert.equal(await p.evaluate(() => typeof globalThis.__mmo), 'undefined');
      assert.match(await p.locator('.game-title').innerText(), /Broken\s+Odyssey/);
      await p.fill('[name=username]', 'preview_check');
      await p.fill('[name=password]', secret);
      await p.click('#login-form button');
      assert.equal(await p.locator('[name=classId] option').count(), 4);
      await p.locator('#char-list button').first().waitFor();
      assert.equal(await p.locator('#class-cards .hero-art').count(), 4);
      await p.locator('[data-class="class.ranger"]').click();
      assert.equal(await p.locator('[name=classId]').inputValue(), 'class.ranger');
      await p.locator('#char-list button').first().click();
      await p.locator('[data-testid=continue-browser],[data-testid=player-hp]').first().waitFor();
      if (await p.locator('[data-testid=continue-browser]').isVisible())
        await p.locator('[data-testid=continue-browser]').click();
      await p.locator('[data-testid=player-hp]').waitFor();
      await p.locator('.compass-reset').click();
      const visuals = await p.evaluate(async () => {
        const doc = globalThis.document;
        await doc.fonts.ready;
        const menus = doc.querySelectorAll('[data-open] .emblem');
        const bar = doc.querySelector('.action-bar');
        const spell = doc.querySelector('.ability-bar .glyph');
        return {
          art: await Promise.all(
            ['class-portraits', 'instruments', 'spellbook', 'relics'].map(async (sheet) => {
              const image = doc.createElement('img');
              image.src = '/' + sheet + '.webp';
              await image.decode();
              return image.naturalWidth === image.naturalHeight && image.naturalWidth >= 600;
            }),
          ),
          count: menus.length,
          within: bar.scrollWidth <= bar.clientWidth + 1,
          painted: spell.getBoundingClientRect().width > 40,
          hero: doc.querySelector('.hero-roundel .hero-art')?.dataset.hero,
        };
      });
      assert.deepEqual(visuals.art, [true, true, true, true]);
      assert.equal(visuals.count, 8);
      assert.ok(visuals.within && visuals.painted && visuals.hero);
      await p.locator('[data-open=character]').click();
      assert.equal(
        await p.locator('.window-character .hero-art').getAttribute('data-hero'),
        visuals.hero,
      );
      await p.keyboard.press('Escape');
      await p.locator('[data-open=quests]').click();
      await p.getByRole('tab', { name: 'Offers', exact: true }).click();
      await p.getByRole('tab', { name: 'Map', exact: true }).click();
      await p.locator('[data-chapter]').first().waitFor({ state: 'attached' });
      assert.equal(await p.locator('[data-chapter]').count(), 86);
      await p.keyboard.press('Escape');
      await p.locator('[data-open=world]').click();
      await p.getByLabel('Zoom map in').click();
      await p.getByLabel('Zoom map out').click();
      await p.locator('.bell-event summary').click();
      await p.locator('.bell-event button[aria-label^=Show]').first().click();
      await p.locator('.atlas-chart-surface[data-map-zone]').waitFor();
      await p.waitForFunction(() => {
        const pin = globalThis.document.querySelector('.atlas-pin[aria-pressed=true]');
        const area = pin?.closest('.window-body');
        if (!pin || !area) return false;
        const r = pin.getBoundingClientRect();
        const b = area.getBoundingClientRect();
        return r.top >= b.top && r.bottom <= b.bottom;
      });
      assert.ok(
        await p
          .locator('.window-world .window-body')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await p.keyboard.press('Escape');
      await p.locator('[data-open=inventory]').click();
      await p.getByRole('tab', { name: 'Trade', exact: true }).click();
      await p.getByRole('tab', { name: 'Offers', exact: true }).click();
      await p.locator('.trading-post button.secondary').first().waitFor();
      await p.keyboard.press('Escape');
      await p.locator('[data-open=social]').click();
      await p.getByRole('tab', { name: 'Guild', exact: true }).click();
      await p.waitForTimeout(1200);
      for (const t of ['auth.ok', 'zone.snapshot', 'inventory.snapshot', 'systems.state'])
        assert.ok(frames.has(t), t);
      assert.deepEqual(failures, []);
      await context.close();
      console.log(
        'PASS',
        width,
        height,
        'reserved login, class picker, four art sheets, hero equipment, action bar, real zone/inventory/systems snapshots, camera reset, 86 quests, atlas zoom, bell map, offers, Guild, no debug or errors',
      );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(String(e).replaceAll(secret, '[redacted]'));
  process.exitCode = 1;
});
