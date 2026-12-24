import type { WorldCatalog } from '@mmo/schemas';

type Point = readonly [number, number];
const square: Point = [256, 400];
const meadow: Point = [512, 512];
const camp: Point = [1400, 900];
const fork: Point = [332, 500];

// The atlas repeats the same settlement and field layout in each region. Split its
// straight spokes at shared junctions, leaving each strip of road on the map just
// once. Paths bend around retained homes, trees and the Marches vault approach.
const departures: Record<string, readonly Point[]> = {
  '512,512': [square, [320, 400]],
  '900,640': [meadow, [700, 600]],
  '1400,900': [meadow],
  '1536,1024': [camp, [1400, 955], [1470, 970]],
  '4080,2048': [camp, [1500, 900]],
  '2000,1700': [square, [256, 448], fork],
  '2200,1800': [fork],
  '768,1000': [fork, [570, 655], [700, 800]],
  '2048,4080': [fork, [520, 800]],
  '2048,3056': [fork],
  '2560,4080': [fork],
};

export function shapeOverlandRoads(roads: WorldCatalog['roads']) {
  for (const road of roads) {
    if (road.id === 'road.marches.herb_hollow') {
      // The first section now follows the meadow road out of the town.
      road.points = road.points.slice(2);
      continue;
    }
    const start = road.points[0]!,
      end = road.points[1]!;
    if (road.points.length !== 2 || start.x !== square[0] || start.z !== square[1]) continue;
    const approach = departures[end.x + ',' + end.z];
    if (approach) road.points = [...approach.map(([x, z]) => ({ x, y: 0, z })), end];
  }
}
