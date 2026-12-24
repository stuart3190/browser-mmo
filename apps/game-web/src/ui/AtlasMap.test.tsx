import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { bellsRinging, getGameData } from '@mmo/game-data';
import { AtlasMap } from './AtlasMap';
import { WorldWindow } from './WorldWindow';
const gd = getGameData();
const world = gd.raw.worldCatalog!;
const zone = world.enclave.zoneId;
vi.mock('./context', () => ({
  useGame: () => ({
    gameData: gd,
    controls: { zoneId: () => zone, position: () => gd.zone(zone).defaultSpawn },
    state: {
      quests: [],
      character: { zoneId: zone },
      open: new Set(['world']),
      discoveries: [],
      serverOffsetMs: 0,
    },
  }),
}));
it('renders the live player, Greenvale area selector and current departures together', () => {
  const html = renderToStaticMarkup(<WorldWindow />);
  expect(html).toContain('data-map-zone="' + zone + '"');
  expect(html).toContain('aria-label="Map area"');
  expect(html).toContain('data-testid="atlas-player"');
  expect(html).toContain('data-travel=');
  expect(html).toContain('Ringing bells');
});
it('charts a remote ringing guardian and updates its bonus without creating a travel command', () => {
  const entry = gd.raw.dungeonEntries!.find((d) => d.enemyIds.some((id) => bellsRinging(id, 0)))!;
  const place = world.locations.find((l) => l.id === entry.locationId)!;
  const render = (ringing: boolean) =>
    renderToStaticMarkup(
      <AtlasMap
        places={world.locations.filter((l) => l.regionId === place.regionId)}
        initialZone={place.zoneId}
        focusId={place.id}
        guide={() => {}}
        departure={undefined}
        ringing={new Set(ringing ? [place.id] : [])}
      />,
    );
  const active = render(true);
  expect(active).toContain('data-ringing="true"');
  expect(active).toContain('+50% guardian XP');
  expect(active).toContain('data-map-guide="' + place.id + '"');
  expect(active).not.toContain('atlas-player');
  expect(active).not.toContain('data-travel=');
  expect(render(false)).not.toContain('+50% guardian XP');
});
