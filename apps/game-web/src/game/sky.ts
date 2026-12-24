import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { worldConditions } from '@mmo/game-data';

/** A single local weather volume. Fixed world origins prevent flakes from following the camera. */
export function createSky(scene: Scene, sky: HemisphericLight, sun: DirectionalLight) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mesh = new Mesh('precipitation', scene),
    m = new StandardMaterial('sky particles', scene);
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  m.disableLighting = true;
  m.backFaceCulling = false;
  m.alpha = 0.52;
  mesh.material = m;
  const points = new Float32Array(9 * 140);
  mesh.setVerticesData(VertexBuffer.PositionKind, points, true);
  mesh.setIndices(Array.from({ length: points.length / 3 }, (_, i) => i));
  let last = '',
    refreshAt = 0,
    weather = '';
  const wrap = (n: number, span: number) => n - Math.floor(n / span) * span;
  return (zone: string, time: number, pos: { x: number; z: number }) => {
    if (zone !== last || time >= refreshAt) {
      last = zone;
      refreshAt = time + 900;
      const c = worldConditions(zone, time);
      weather = c.weather;
      const mist = weather === 'Mist',
        d = weather === 'Still' ? 0.42 : c.daylight;
      const wet = weather === 'Rain' || weather === 'Snow';
      sky.intensity = 0.64 + 0.13 * d;
      sky.diffuse.set(0.78 + 0.22 * d, 0.86 + 0.14 * d, 1);
      sun.intensity = (0.22 + 0.27 * d) * (wet ? 0.72 : 1);
      sun.diffuse.set(0.65 + d * 0.35, 0.73 + 0.19 * d, 0.99 - 0.23 * d);
      sun.direction.set(Math.cos((time * Math.PI) / 1800000), -1, 0.34);
      scene.fogStart = mist ? 21 : wet ? 32 : 40;
      scene.fogEnd = mist ? 70 : wet ? 88 : 111;
      scene.fogColor.set(0.24 + 0.46 * d, 0.37 + 0.43 * d, 0.46 + 0.29 * d);
      scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
      mesh.isVisible = !reduced && (wet || weather === 'Ash' || weather === 'Dust');
      if (weather === 'Dust' || weather === 'Ash') m.emissiveColor.set(1, 0.68, 0.34);
      else m.emissiveColor.set(0.86, 0.94, 1);
    }
    if (!mesh.isVisible) return;
    const rain = weather === 'Rain',
      s = time * 0.001,
      wind = rain ? 1.5 : 0.77;
    for (let i = 0; i < points.length; i += 9) {
      const x = pos.x + wrap(i * 41.131 + s * wind - pos.x, 24) - 12;
      const z = pos.z + wrap(i * 11.721 + 0.31 * s - pos.z, 24) - 12;
      const y = wrap(i * 2.112 - s * (rain ? 10 : 1.25), 11);
      const w = rain ? 0.016 : 0.045;
      points[i] = x - w;
      points[i + 1] = y;
      points[i + 2] = z;
      points[i + 3] = x + w;
      points[i + 4] = y;
      points[i + 5] = z + w;
      points[i + 6] = x - (rain ? 0.066 : 0.01);
      points[i + 7] = y + (rain ? 0.41 : 0.09);
      points[i + 8] = z;
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind, points);
  };
}
