import type { ChunkCoord, Vec3, WorldZone } from '@mmo/schemas';

export function chunkCoordFor(
  zone: Pick<WorldZone, 'chunkSize'>,
  pos: Pick<Vec3, 'x' | 'z'>,
): ChunkCoord {
  return { cx: Math.floor(pos.x / zone.chunkSize), cz: Math.floor(pos.z / zone.chunkSize) };
}

export function chunkKey(c: ChunkCoord): string {
  return `${c.cx},${c.cz}`;
}

export function isInsideZone(zone: WorldZone, pos: Pick<Vec3, 'x' | 'z'>): boolean {
  const c = chunkCoordFor(zone, pos);
  return (
    c.cx >= zone.bounds.minCx &&
    c.cx <= zone.bounds.maxCx &&
    c.cz >= zone.bounds.minCz &&
    c.cz <= zone.bounds.maxCz
  );
}

/** Chunks within `radius` chunks of `center` (square), clipped to zone bounds. Used for streaming + AOI. */
export function chunksInRadius(zone: WorldZone, center: ChunkCoord, radius: number): ChunkCoord[] {
  const out: ChunkCoord[] = [];
  for (let cx = center.cx - radius; cx <= center.cx + radius; cx++) {
    for (let cz = center.cz - radius; cz <= center.cz + radius; cz++) {
      if (
        cx >= zone.bounds.minCx &&
        cx <= zone.bounds.maxCx &&
        cz >= zone.bounds.minCz &&
        cz <= zone.bounds.maxCz
      ) {
        out.push({ cx, cz });
      }
    }
  }
  return out;
}

export function distance2D(a: Pick<Vec3, 'x' | 'z'>, b: Pick<Vec3, 'x' | 'z'>): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Keep precision in towns and instances. On the continental maps outside combat,
 * use the same travelling pace for server distance credit and client prediction. */
export function travelPace(base: number, overland: boolean, inCombat: boolean): number {
  return overland && !inCombat ? base * 1.5 : base;
}

/** Synchronized to the server's time. Weather never disables travel or blocks a quest. */
export const BELL_WINDOW_MS = 20 * 60_000;
const dayMs = 3 * BELL_WINDOW_MS;
function offsetFor(region: string) {
  let n = 0;
  for (const c of region) n = (Math.imul(31, n) + c.charCodeAt(0)) >>> 0;
  return n;
}
export function worldConditions(zoneId: string, now: number) {
  const hours = 24 * ((now % dayMs) / dayMs);
  const daylight = (1 - Math.cos((Math.PI * hours) / 12)) * 0.5;
  const window = Math.floor(now / (BELL_WINDOW_MS / 2));
  const roll = (offsetFor(zoneId) + window * 3 + Math.floor(window / 6)) % 7;
  const weather = zoneId.includes('vault')
    ? 'Still'
    : roll < 2
      ? zoneId.includes('frostmere')
        ? 'Snow'
        : zoneId.includes('cinderwake')
          ? 'Ash'
          : zoneId.includes('duneshara')
            ? 'Dust'
            : 'Rain'
      : roll === 3
        ? 'Mist'
        : 'Clear';
  return {
    daylight,
    weather,
    period: hours < 5 || hours >= 20 ? 'Night' : hours < 8 ? 'Dawn' : hours >= 17 ? 'Dusk' : 'Day',
  };
}

/** A rotating bonus, computed from the committed death time even during crash recovery. */
export function bellsRinging(enemyId: string, now: number) {
  return (
    enemyId.startsWith('enemy.bell.') &&
    (offsetFor(enemyId) + Math.floor(now / BELL_WINDOW_MS)) % 4 === 0
  );
}
