import { useEffect, useState } from 'react';
import { questDestination } from '../state/quest-navigation';
import {
  distance2D,
  worldDestination,
  bellsRinging,
  BELL_WINDOW_MS,
  worldConditions,
} from '@mmo/game-data';
import { AtlasMap } from './AtlasMap';
import { Window } from './Window';
import { useGame } from './context';

export function WorldWindow() {
  const { state, gameData, controls } = useGame();
  const world = gameData.raw.worldCatalog;
  const zoneId = controls.zoneId() ?? state.character.zoneId;
  const current = world?.regions.find(
    (r) =>
      r.zoneId === zoneId || (zoneId === world.enclave.zoneId && r.id === world.enclave.regionId),
  );
  const [regionId, setRegion] = useState(current?.id ?? '');
  const [focus, setFocus] = useState<{ id: string; click: number } | null>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!state.open.has('world')) {
      setFocus(null);
      return;
    }
    const timer = setInterval(() => refresh((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [state.open.has('world')]);
  useEffect(() => {
    setRegion(current?.id ?? '');
    setFocus(null);
  }, [current?.id, zoneId]);
  if (!world || !state.open.has('world')) return null;
  const region = world.regions.find((r) => r.id === regionId) ?? current;
  const pos = controls.position();
  const now = Date.now() + state.serverOffsetMs;
  const sky = worldConditions(zoneId, now);
  const active = (gameData.raw.dungeonEntries ?? []).filter((d) =>
    d.enemyIds.some((id) => bellsRinging(id, now)),
  );
  const remaining = Math.ceil((BELL_WINDOW_MS - (now % BELL_WINDOW_MS)) / 60000);
  const recommended =
    pos &&
    (state.worldDestinationId
      ? worldDestination(world, state.worldDestinationId, zoneId, pos)?.passage?.travel.id
      : questDestination(gameData, state.quests, state.trackedQuestId, zoneId, pos)?.travelId);
  const focused = world.locations.find((l) => l.id === focus?.id && l.regionId === region?.id);
  const ringing = new Set(active.map((d) => d.locationId));
  const show = (id: string) => {
    const target = world.locations.find((l) => l.id === id);
    if (!target) return;
    setRegion(target.regionId);
    setFocus((prev) => ({ id, click: (prev?.click ?? 0) + 1 }));
  };
  const guide = (id: string) =>
    state.update((s) => {
      s.worldDestinationId = id;
      s.open.delete('world');
    });
  return (
    <Window id="world" title="World / Travel">
      <p className="small">
        {current?.name ?? state.zoneName} · {sky.period} · {sky.weather} ·{' '}
        {current
          ? `recommended ${current.levelBand.min}–${current.levelBand.max} · ${current.danger}`
          : ''}
      </p>
      <label>
        Explore the atlas{' '}
        <select
          aria-label="Atlas region"
          value={region?.id ?? ''}
          onChange={(e) => {
            setFocus(null);
            setRegion(e.target.value);
          }}
        >
          {world.landmasses.map((l) => (
            <optgroup key={l.id} label={l.name}>
              {world.regions
                .filter((r) => r.landmassId === l.id)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.levelBand.min}–{r.levelBand.max}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="small">{region?.transitionIntent} Level bands suggest when to visit.</p>
      {region && (
        <AtlasMap
          key={region.id + '-' + (focus?.click ?? 0)}
          places={world.locations.filter((l) => l.regionId === region.id)}
          initialZone={focused?.zoneId ?? (current?.id === region.id ? zoneId : region.zoneId)}
          guide={guide}
          focusId={focused?.id}
          ringing={ringing}
          departure={world.travel.find((t) => t.id === recommended)?.fromLocationId}
        />
      )}
      {active.length > 0 && (
        <details className="bell-event">
          <summary>
            <span className="emblem" data-emblem="bell" aria-hidden="true" />
            Ringing bells · +50% guardian XP · {remaining} min
          </summary>
          <p className="small">
            The bells move every 20 minutes. Defeat a listed guardian before the next toll to earn
            extra combat XP.
          </p>
          {active.map((d) => (
            <div className="world-departure" key={d.id}>
              <span>
                {d.name}
                <small>
                  Level {d.recommendedLevel} · {gameData.enemies.get(d.enemyIds[0]!)?.name}
                </small>
              </span>
              <button aria-label={'Show ' + d.name + ' on map'} onClick={() => show(d.locationId)}>
                Map
              </button>
              <button onClick={() => guide(d.locationId)}>Guide</button>
            </div>
          ))}
        </details>
      )}
      <h3>Departures in this zone</h3>
      <p className="small">
        Stand within 5 m of the named node. Travel leaves your zone party and preserves health,
        cooldowns, equipment and progress.
      </p>
      {world.travel
        .filter(
          (t) =>
            world.locations.find((l) => l.id === t.fromLocationId)?.zoneId === controls.zoneId(),
        )
        .sort((a, b) => Number(b.id === recommended) - Number(a.id === recommended))
        .map((t) => {
          const from = world.locations.find((l) => l.id === t.fromLocationId)!,
            to = world.locations.find((l) => l.id === t.toLocationId)!;
          const distance = pos ? distance2D(pos, from.position) : Infinity;
          return (
            <div className="world-departure" key={t.id}>
              <span>
                {recommended === t.id && <strong>◆ Next passage · </strong>}
                {from.name} → {to.name}
                <small>
                  {t.mode} · {Math.round(distance)} m to departure
                </small>
              </span>
              <button onClick={() => guide(from.id)}>Guide</button>
              <button
                data-travel={t.id}
                disabled={
                  !t.enabled || distance > 5 || state.vitals?.dead || state.vitals?.inCombat
                }
                onClick={() => {
                  controls.travel(t.id);
                  state.update((s) => {
                    s.open.delete('world');
                    // Keep a distant atlas destination across intermediate travel legs.
                    if (s.worldDestinationId === from.id) s.worldDestinationId = null;
                  });
                }}
              >
                Travel
              </button>
            </div>
          );
        })}
      <h3>Places and routes</h3>
      <div className="world-locations">
        {world.locations
          .filter((l) => l.regionId === region?.id)
          .map((l) => (
            <div key={l.id}>
              <span>
                {l.name}
                <small>
                  {state.discoveries.includes(l.id) ? '✓ Discovered · ' : 'Unvisited · '}
                  {l.kind.replace('_', ' ')}
                  {gameData.raw.dungeonEntries?.some(
                    (d) => d.locationId === l.id && d.mode === 'private_instance',
                  )
                    ? ' · private dungeon'
                    : ''}
                  {l.zoneId === controls.zoneId() && pos
                    ? ` · ${Math.round(distance2D(pos, l.position))} m`
                    : ''}
                </small>
                {gameData.raw.dungeonEntries
                  ?.filter((d) => d.locationId === l.id)
                  .map((d) => (
                    <small key={d.id}>
                      {d.name} · recommended level {d.recommendedLevel}.{' '}
                      {d.mode === 'private_instance'
                        ? 'Private solo or party run · level 4 required. Clear two guardians and the Bell Keeper. Each admitted player receives personal completion supplies.'
                        : d.description}
                    </small>
                  ))}
              </span>
              <button aria-label={'Show ' + l.name + ' on map'} onClick={() => show(l.id)}>
                Map
              </button>
              <button data-guide-location={l.id} onClick={() => guide(l.id)}>
                Guide
              </button>
            </div>
          ))}
      </div>
      <button
        onClick={() =>
          state.update((s) => {
            s.worldDestinationId = null;
            s.open.delete('world');
          })
        }
      >
        Resume quest guidance
      </button>
      <p className="small">
        Speak to the host for local work or the warden for a daily bounty. The Broken Vault in
        Greenvale offers private runs. Other ruins are shared hunts.
      </p>
    </Window>
  );
}
