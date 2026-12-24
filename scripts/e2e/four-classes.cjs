/* eslint-disable @typescript-eslint/no-require-imports */
// Dedicated local database only. Prepare two fresh L10 characters near Northwood,
// wounded Ranger first. Every class choice, party action and cast then uses the normal UI.
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { enter } = require('./vertical-slice.cjs');
const out = process.argv[2] || '/tmp/odyssey-classes';
const api = process.env.VITE_API_URL;
const db = new URL(process.env.DATABASE_URL);
for (const url of [api, process.env.WEB_URL, process.env.VITE_REALTIME_URL, db])
  assert(['127.0.0.1', 'localhost'].includes(new URL(url).hostname), 'Require loopback stack');
assert.equal(db.pathname, '/odyssey_combat');
fs.mkdirSync(out, { recursive: true });
const suffix = randomBytes(5)
  .toString('hex')
  .replace(/[0-9]/g, (n) => 'abcdefghij'[Number(n)]);
const cleric = 'Rowan' + suffix;
const ranger = 'Elm' + suffix;
const button = (p, name) => p.getByRole('button', { name, exact: true });
const mark = (note) => console.log('PASS', note);
const snap = (p, name) => p.screenshot({ path: out + '/' + name + '.png', timeout: 20000 });
async function fresh(name, classId, x, hp) {
  const post = async (path, body, token) => {
    const response = await fetch(api + '/v1/' + path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    });
    assert(response.ok, path + ' ' + response.status);
    return response.json();
  };
  const { token } = await post('auth/dev-login', { username: name, client: 'game_web' });
  const { character } = await post('characters', { name, classId }, token);
  assert.match(character.id, /^[a-f0-9-]{36}$/);
  const query = `update characters set level=10,pos_x=${x},pos_z=44,current_health=${hp} where id='${character.id}' returning id`;
  const env = {
    ...process.env,
    PGHOST: db.hostname,
    PGPORT: db.port || '5432',
    PGDATABASE: 'odyssey_combat',
    PGUSER: decodeURIComponent(db.username),
    PGPASSWORD: decodeURIComponent(db.password),
  };
  assert.equal(
    execFileSync('psql', ['-XqtA', '-v', 'ON_ERROR_STOP=1', '-c', query], {
      env,
      encoding: 'utf8',
    }).trim(),
    character.id,
  );
}
async function run() {
  await fresh(cleric, 'class.cleric', 2, 180);
  await fresh(ranger, 'class.ranger', 4, 7);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const a = await browser.newPage({
    viewport: { width: 1180, height: 780 },
    deviceScaleFactor: 0.65,
  });
  const b = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 0.65,
  });
  const errors = [];
  const hits = [];
  const heals = [];
  for (const page of [a, b]) {
    page.setDefaultTimeout(45000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        const m = JSON.parse(String(payload));
        if (m.t === 'error') errors.push(m.d.message);
        if (m.t === 'combat.damage' && m.d.abilityId) hits.push(m.d.abilityId);
        if (m.t === 'entity.health' && m.d.heal) heals.push(m.d.heal.amount);
      }),
    );
  }
  try {
    await enter(a, cleric, false);
    await a.getByTestId('player-resource').waitFor();
    if (await a.locator('.guide-close').isVisible()) await a.locator('.guide-close').click();
    await a.keyboard.press('KeyC');
    await a.locator('.specialisations summary').click();
    await a.getByTestId('path-spec.cleric.healer').click();
    await a.locator('.specialisations summary').filter({ hasText: 'Healer' }).waitFor();
    assert.equal(await a.getByTestId('player-resource').getAttribute('aria-valuemax'), '262');
    await snap(a, 'healer');
    mark('Healer path selected and mana cap increased');
    await a.keyboard.press('Escape');
    await enter(b, ranger, false);
    if (await b.locator('.guide-close').isVisible()) await b.locator('.guide-close').click();
    await a.bringToFront();
    await a.keyboard.press('KeyP');
    await button(a, 'Invite ' + ranger).click();
    await a.keyboard.press('Escape');
    await button(b, 'Accept party').tap();
    await button(a, 'Select ' + ranger + ' for Mend').click();
    await a.getByTestId('target-frame').filter({ hasText: ranger }).waitFor();
    await a.getByTestId('ability-ability.cleric.mend').click();
    await a.waitForFunction(() =>
      globalThis.__mmo.abilities.list.some(
        (s) => s.abilityId === 'ability.cleric.mend' && s.readyAtLocal > Date.now(),
      ),
    );
    assert(heals.length > 0 && heals[0] > 0);
    mark('Mend healed a wounded Ranger for ' + heals[0] + ' in real party play');
    await snap(a, 'party-heal');
    await b.bringToFront();
    await b.getByTestId('touch-target').tap();
    await b.getByTestId('touch-attack').waitFor();
    await b.getByTestId('ability-ability.ranger.aimed_shot').tap();
    await b.waitForFunction(() =>
      globalThis.__mmo.abilities.list.some(
        (s) => s.abilityId === 'ability.ranger.aimed_shot' && s.readyAtLocal > Date.now(),
      ),
    );
    await b.getByTestId('touch-attack').tap();
    await b.waitForFunction(() => globalThis.__mmo.target.attacking);
    await snap(b, 'ranger');
    assert(
      hits.includes('ability.ranger.aimed_shot') && hits.includes('ability.ranger.quick_shot'),
    );
    mark('Portrait touch targeting, Aimed Shot, focus and automatic projectiles');
    await enter(a, cleric, false);
    await a.keyboard.press('KeyC');
    await a.locator('.specialisations summary').filter({ hasText: 'Healer' }).waitFor();
    assert.deepEqual(errors, []);
    mark(
      'Specialisation survives fresh login and both sessions have zero browser or server errors',
    );
  } catch (err) {
    console.log(errors, hits, heals);
    for (const [i, p] of [a, b].entries()) {
      console.log(i, (await p.locator('body').innerText()).slice(-1100));
      await snap(p, 'error-' + i).catch(() => {});
    }
    throw err;
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
