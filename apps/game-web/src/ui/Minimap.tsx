import { useEffect, useRef, useState } from 'react';
import { useGame } from './context';
import { questBearing, questDestination } from '../state/quest-navigation';
import { worldDestination } from '@mmo/game-data';
import { starterRoads } from '../game/starter-roads';

/** Metres from the player to the minimap edge. */
const RANGE = 60;
const COLORS: Record<string, string> = {
  enemy: '#e0544a',
  npc: '#f2d16b',
  pickup: '#5fd3e8',
  resource_node: '#79c96b',
  player: '#5fe07a',
};

/**
 * North-up minimap centred on the player: safe zones, landmarks and the entities the server has
 * replicated to us (so it reveals nothing the client was not already sent). Drawn on a canvas at
 * ~10 Hz, independent of React renders.
 */
export function Minimap() {
  const { controls, gameData, state } = useGame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState<string | null>(null);

  const [guide, setGuide] = useState<{
    name: string;
    label: string;
    detail: string;
    radians: number | null;
  } | null>(null);

  useEffect(() => {
    const draw = () => {
      const c = canvas.current;
      const zoneId = controls.zoneId();
      const me = controls.position();
      if (!c || !zoneId || !me) return;
      const zone = gameData.zone(zoneId);
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const size = c.clientWidth;
      if (size < 3) return; // A hidden or resizing map has no drawable radius.
      const dpr = window.devicePixelRatio || 1;
      if (c.width !== Math.round(size * dpr)) {
        c.width = Math.round(size * dpr);
        c.height = Math.round(size * dpr);
      }
      const half = size / 2;
      const k = half / RANGE;
      const sx = (x: number) => half + (x - me.x) * k;
      const sy = (z: number) => half - (z - me.z) * k;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, half - 1, 0, Math.PI * 2);
      ctx.clip();
      const wash = ctx.createRadialGradient(half, half, 1, half, half, half);
      wash.addColorStop(0, '#314336');
      wash.addColorStop(0.78, '#22312b');
      wash.addColorStop(1, '#0a1317');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, size, size);
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = '#b398652c';
      const grid = 20 * k;
      for (let n = 0; n <= size; n += grid) {
        const x = n + (sx(0) % grid),
          y = n + (sy(0) % grid);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, size);
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      // zone edge
      const b = zone.bounds;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.strokeRect(
        sx(b.minCx * zone.chunkSize),
        sy((b.maxCz + 1) * zone.chunkSize),
        (b.maxCx - b.minCx + 1) * zone.chunkSize * k,
        (b.maxCz - b.minCz + 1) * zone.chunkSize * k,
      );
      for (const sz of zone.safeZones) {
        ctx.strokeStyle = 'rgba(201, 180, 106, 0.8)';
        ctx.beginPath();
        ctx.arc(sx(sz.center.x), sy(sz.center.z), sz.radius * k, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#caa973ac';
      const roads =
        zoneId === 'zone.greenvale.meadows'
          ? starterRoads
          : (gameData.raw.worldCatalog?.roads
              .filter((r) => r.zoneId === zoneId)
              .flatMap((r) =>
                r.points
                  .slice(1)
                  .map((p, i) => [r.points[i]!.x, r.points[i]!.z, p.x, p.z, r.width] as const),
              ) ?? []);
      for (const [ax, az, bx, bz, width] of roads) {
        ctx.lineWidth = Math.max(1, width * k);
        ctx.beginPath();
        ctx.moveTo(sx(ax), sy(az));
        ctx.lineTo(sx(bx), sy(bz));
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.font = '9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const l of zone.landmarks) {
        const x = sx(l.position.x);
        const y = sy(l.position.z);
        ctx.fillStyle = '#d9c27a';
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x + 4, y);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 4, y);
        ctx.fill();
        // Nearest landmark is named below the map; avoid clipped/overlapping in-map labels.
      }
      for (const m of controls.markers()) {
        ctx.fillStyle = m.dead ? '#777' : (COLORS[m.kind] ?? '#fff');
        ctx.beginPath();
        ctx.arc(sx(m.x), sy(m.z), m.kind === 'enemy' ? 3 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const place = worldDestination(
        gameData.raw.worldCatalog,
        state.worldDestinationId,
        zoneId,
        me,
      );
      const destination = place
        ? {
            questName: place.destination.name,
            label:
              place.location.id === place.destination.id
                ? `Go to ${place.location.name}`
                : `Travel to ${place.passage?.to.name}`,
            zoneId: place.location.zoneId,
            position: place.location.position,
          }
        : questDestination(
            gameData,
            state.quests,
            state.trackedQuestId,
            zoneId,
            me,
            controls.markers().map((m) => ({ ...m, refId: state.world.get(m.id)?.refId })),
          );
      const bearing =
        destination?.position && destination.zoneId === zoneId
          ? questBearing(me, destination.position)
          : null;
      const next = destination
        ? {
            name: destination.questName,
            label: destination.label,
            detail: bearing
              ? `${bearing.compass} · ${bearing.distance} m`
              : destination.zoneId
                ? gameData.zone(destination.zoneId).name
                : 'See quest log',
            radians: bearing?.radians ?? null,
          }
        : null;
      setGuide((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      if (bearing) {
        const radius = Math.min(half - 9, bearing.distance * k);
        const x = half + Math.sin(bearing.radians) * radius,
          y = half - Math.cos(bearing.radians) * radius;
        ctx.fillStyle = '#ffe39a';
        ctx.strokeStyle = '#342815';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 6);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // me: heading arrow (rotationY 0 = +z = up)
      const hx = Math.sin(me.rotationY);
      const hy = -Math.cos(me.rotationY);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(half + hx * 7, half + hy * 7);
      ctx.lineTo(half - hx * 4 + hy * 4, half - hy * 4 - hx * 4);
      ctx.lineTo(half - hx * 4 - hy * 4, half - hy * 4 + hx * 4);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(half, half, half - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffdc90';
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30;
        ctx.strokeStyle = i % 5 ? '#d6b56a77' : '#fae1a7';
        const r = half - (i % 5 ? 4 : 7);
        ctx.beginPath();
        ctx.moveTo(half + Math.cos(a) * (half - 1), half + Math.sin(a) * (half - 1));
        ctx.lineTo(half + Math.cos(a) * r, half + Math.sin(a) * r);
        ctx.stroke();
      }

      let best: { name: string; d: number } | null = null;
      for (const l of zone.landmarks) {
        const d = Math.hypot(l.position.x - me.x, l.position.z - me.z);
        if (d < 45 && (!best || d < best.d)) best = { name: l.name, d };
      }
      setNear(best?.name ?? zone.name);
    };
    const t = setInterval(draw, 100);
    return () => clearInterval(t);
  }, [controls, gameData, state]);

  return (
    <>
      {guide && (
        <button
          className="quest-guide"
          data-testid="quest-guide"
          title={`${guide.name}: ${guide.label} (${guide.detail})`}
          onClick={() => state.toggle(state.worldDestinationId ? 'world' : 'quests')}
          aria-label={`${state.worldDestinationId ? 'World' : 'Quest'} guidance: ${guide.name}. ${guide.label}. ${guide.detail}. Open ${state.worldDestinationId ? 'atlas' : 'quest log'}`}
        >
          <span
            className="guide-arrow"
            aria-hidden="true"
            style={{ transform: `rotate(${guide.radians ?? 0}rad)` }}
          >
            {guide.radians === null ? (
              '◇'
            ) : (
              <svg viewBox="0 0 32 32" width="32" height="32" fill="currentColor">
                <path d="M16 1 26 27 16 21 6 27Z" />
                <path d="M16 6V19L9 24Z" fill="#946134" />
              </svg>
            )}
          </span>
          <span className="guide-copy">
            <strong>{guide.name}</strong>
            <span>{guide.label}</span>
          </span>
          <span className="guide-distance" data-testid="quest-distance">
            {guide.detail}
          </span>
        </button>
      )}
      <div className="minimap" data-testid="minimap">
        <button
          className="compass-reset"
          aria-label="Reset camera facing north"
          title="Reset view and zoom"
          onClick={() => controls.resetCamera()}
        >
          <canvas ref={canvas} aria-label="Minimap" />
          <span aria-hidden="true" className="north">
            N
          </span>
        </button>
        <div className="minimap-label" data-testid="minimap-area">
          {near}
        </div>
      </div>
    </>
  );
}
