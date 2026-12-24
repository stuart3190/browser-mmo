import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { getGameData, questView } from '@mmo/game-data';
import { QuestMap } from './QuestMap';

const gd = getGameData();
const first = gd.quest('quest.greenvale.wolves_at_the_edge');
const offer = questView(first, 1, new Map(), () => 0);
vi.mock('./context', () => ({
  useGame: () => ({
    gameData: gd,
    controls: { zoneId: () => 'zone.greenvale.meadows' },
    state: { quests: [offer], character: { level: 1 } },
  }),
}));

it('previews the route and local branches but only guides to unlocked offers', () => {
  const html = renderToStaticMarkup(<QuestMap track={() => {}} />);
  expect(html).toContain('0 / 35 chapters');
  expect(html).toContain('Optional work');
  expect(html).toContain('After ' + first.name);
  expect(html).toContain('Elder Maren');
  expect(html).toContain('The Letter in the Fish');
  expect(html.match(/Guide to giver/g)).toHaveLength(1);
  expect(html).not.toContain('Track quest');
});
