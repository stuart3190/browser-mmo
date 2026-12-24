import { expect, it } from 'vitest';
import { getGameData } from '@mmo/game-data';
import { questMap } from './quest-map';
it('shows the played story order and optional branches once at each local destination', () => {
  const gd = getGameData(),
    stops = questMap(gd);
  const stories = stops.flatMap((s) => s.story);
  const local = stops.flatMap((s) => s.local);
  expect(stories.length).toBe(35);
  expect(stories[0]?.id).toBe('quest.greenvale.wolves_at_the_edge');
  const seen = new Set<string>();
  for (const q of stories) {
    for (const id of q.prerequisites) expect(seen.has(id)).toBe(true);
    seen.add(q.id);
  }
  for (const q of local) seen.add(q.id);
  expect(seen.size).toBe(stories.length + local.length);
  expect(seen.size).toBe(gd.raw.quests.filter((q) => !q.placeholder).length);
  const amber = stops.find((s) => s.zoneId === 'zone.aurelian.amber_coast')!;
  expect(amber.story.map((q) => q.id)).toEqual(['quest.bell.amber_coast']);
  expect(amber.local.map((q) => q.id).sort()).toEqual([
    'quest.bounty.amber_coast',
    'quest.side.amber_coast',
  ]);
});
