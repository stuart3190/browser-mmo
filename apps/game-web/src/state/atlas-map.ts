/** North-up map projection. Coordinates always belong to one simulation zone. */
export const MAP_WIDTH = 520;
export const MAP_HEIGHT = 320;
export type MapPoint = { x: number; z: number };
export function mapProject(point: MapPoint, centre: MapPoint, span: number) {
  const scale = MAP_WIDTH / span;
  return {
    x: MAP_WIDTH / 2 + (point.x - centre.x) * scale,
    y: MAP_HEIGHT / 2 - (point.z - centre.z) * scale,
  };
}
export function mapClusters<T extends { id: string; position: MapPoint }>(
  locations: T[],
  centre: MapPoint,
  span: number,
  width: number,
) {
  const spacing = (46 * MAP_WIDTH) / Math.max(240, width);
  const clusters: { x: number; y: number; places: T[] }[] = [];
  for (const place of locations) {
    const p = mapProject(place.position, centre, span);
    // Leave a full touch-target margin; off-map places remain in the atlas list.
    const margin = spacing / 2;
    if (p.x < margin || p.x > MAP_WIDTH - margin || p.y < margin || p.y > MAP_HEIGHT - margin)
      continue;
    const group = clusters.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < spacing);
    if (group) group.places.push(place);
    else clusters.push({ ...p, places: [place] });
  }
  return clusters;
}

/** Fit every authored place with room on each side for a full touch target. */
export function mapOverview(places: readonly { position: MapPoint }[], width: number) {
  if (!places.length) return { centre: { x: 0, z: 0 }, span: 360 };
  const xs = places.map((p) => p.position.x),
    zs = places.map((p) => p.position.z);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    south = Math.min(...zs),
    north = Math.max(...zs);
  const pad = 52 / Math.max(240, width);
  return {
    centre: { x: (left + right) / 2, z: (south + north) / 2 },
    span: Math.max(
      90,
      (right - left) / (1 - pad),
      (north - south) / (MAP_HEIGHT / MAP_WIDTH - pad),
    ),
  };
}
