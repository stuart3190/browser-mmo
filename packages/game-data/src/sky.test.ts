import { expect, it } from 'vitest';
import { BELL_WINDOW_MS, bellsRinging, getGameData, worldConditions } from './index';
it('keeps weather and guardian events shared across clients at window edges', () => {
  const guardians = [...getGameData().enemies.keys()].filter((id) => id.startsWith('enemy.bell.'));
  expect(guardians).toHaveLength(23);
  for (const id of guardians)
    expect([0, 1, 2, 3].filter((w) => bellsRinging(id, w * BELL_WINDOW_MS))).toHaveLength(1);
  for (let w = 0; w < 4; w++) {
    const t = w * BELL_WINDOW_MS;
    const events = (at: number) => guardians.filter((id) => bellsRinging(id, at));
    expect(events(t).length).toBeGreaterThan(0);
    expect(events(t)).toEqual(events(t + BELL_WINDOW_MS - 1));
    expect(events(t)).not.toEqual(events(t + BELL_WINDOW_MS));
  }
  expect(bellsRinging('enemy.wolf', 0)).toBe(false);
  expect(worldConditions('zone.greenvale.meadows', 0).daylight).toBe(0);
  expect(worldConditions('zone.greenvale.meadows', 1800000).daylight).toBe(1);
  expect(
    Array.from(
      { length: 12 },
      (_, i) => worldConditions('zone.frostmere.brinebreak', i * 600000).weather,
    ),
  ).toContain('Snow');
});
