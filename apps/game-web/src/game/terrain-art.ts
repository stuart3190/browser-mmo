import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';

type GroundFinish = 'meadow' | 'rock' | 'lane' | 'paving' | 'brush' | 'water' | 'masonry';

/** Small seeded tiles are painted once on zone entry. No texture requests,
 * canvas reads, shader loops or per-frame uploads. Coordinates are in texels. */
export function terrainTile(scene: Scene, finish: GroundFinish) {
  const size = finish === 'brush' ? 256 : 512;
  const tex = new DynamicTexture('painted_' + finish, { width: size, height: size }, scene, true);
  const c = tex.getContext() as CanvasRenderingContext2D;
  let seed = 872519;
  const rnd = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dab = (x: number, y: number, r: number, h: number, angle: number) => {
    c.beginPath();
    c.ellipse(x, y, r, h, angle, 0, Math.PI * 2);
    c.fill();
  };
  const patch = (x: number, y: number, r: number, h: number, angle: number) => {
    dab(x, y, r, h, angle);
    const dx = x < r ? size : x > size - r ? -size : 0;
    const dy = y < r ? size : y > size - r ? -size : 0;
    if (dx) dab(x + dx, y, r, h, angle);
    if (dy) dab(x, y + dy, r, h, angle);
    if (dx && dy) dab(x + dx, y + dy, r, h, angle);
  };
  const polygon = (v: number[][], dx = 0, dy = 0) => {
    c.beginPath();
    for (const p of v) c.lineTo(p[0]! + dx, p[1]! + dy);
    c.closePath();
    c.fill();
  };
  if (finish === 'paving' || finish === 'lane' || finish === 'masonry') {
    // Varied cut corners, worn centres, lichen and slim lit bevels on the setts.
    const lane = finish === 'lane',
      road = lane || finish === 'paving';
    c.fillStyle = '#40413b';
    c.fillRect(0, 0, size, size);
    const rows = lane ? 10 : road ? 20 : 12,
      step = size / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * step;
      let x = road ? 24 : -24 * (row % 2);
      while (x < (road ? size - 24 : size)) {
        let w = lane ? 60 + rnd() * 48 : road ? 31 + rnd() * 26 : 64 + rnd() * 30;
        if (road && size - 24 - x < w + 26) w = size - 24 - x;
        const pad = lane ? 1.8 + rnd() : rnd() * 1.2 + 0.8;
        const r = Math.min(step / 3, 2 + rnd() * 4);
        const v = [
          [x + pad, y + pad + r],
          [x + pad + r, y + pad],
          [x + w - r, y + pad + rnd()],
          [x + w - pad, y + pad + rnd() * 5],
          [x + w - pad, y + step - r],
          [x + w - pad - r, y + step - pad],
          [x + r, y + step - pad - rnd()],
          [x + pad, y + step - r],
        ];
        const tone = road ? 41 + rnd() * 18 : 45 + rnd() * 23;
        const hue = road ? (rnd() < 0.76 ? 32 : 162) : 32;
        const sat = hue === 32 ? 9 + rnd() * 12 : 5;
        c.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + (tone - 18) + '%)';
        polygon(v, 0, 1);
        c.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + (tone + 18) + '%)';
        polygon(v);
        c.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + tone + '%)';
        polygon(
          v.map((p) => [
            p[0]! + (x + w * 0.5 - p[0]!) * 0.06,
            p[1]! + (y + step * 0.65 - p[1]!) * 0.14,
          ]),
        );
        if (rnd() > 0.55) {
          c.fillStyle = '#343b3340';
          polygon([
            [x + w * 0.2, y],
            [x + w * 0.29, y + step * 0.37],
            [x + w * 0.21, y + step * 0.57],
            [x + w * 0.42, y + step * 0.85],
            [x + w * 0.27, y + step * 0.57],
            [x + w * 0.34, y + step * 0.39],
            [x + w * 0.25, y],
          ]);
        }
        for (let i = 0; i < 7; i++) {
          c.fillStyle = rnd() < 0.5 ? '#ffa76729' : '#142b3236';
          dab(
            x + 2 + rnd() * (w - 4),
            y + 1 + rnd() * (step - 1),
            1 + rnd() * 6,
            1 + rnd() * 2,
            rnd() * 0.6,
          );
        }
        x += w;
      }
    }
    if (road) {
      // The border runs along the local Z axis. Lichen and moss soften the outer edge.
      for (const side of [0, 1]) {
        c.save();
        if (side) {
          c.translate(size, size);
          c.rotate(Math.PI);
        }
        for (let i = 0; i < 16; i++) {
          const y = i * 32;
          c.fillStyle = i % 2 ? '#c5a874' : '#a58e69';
          c.fillRect(3, y + 1, 19, 30);
          c.fillStyle = i % 3 ? '#968364' : '#827762';
          c.fillRect(4, y + 4, 18, 27);
          c.fillStyle = '#504936';
          c.fillRect(19, y + 2, 3, 29);
        }
        for (let i = 0; i < 550; i++) {
          c.fillStyle = rnd() < 0.5 ? '#6063358c' : '#4d534799';
          dab(rnd() ** 3 * 53, rnd() * size, 2 + rnd() * 10, 2 + rnd() * 6, rnd() * 3);
        }
        c.restore();
      }
    }
  } else {
    c.fillStyle = finish === 'water' ? '#276973' : finish === 'meadow' ? '#6e9355' : '#efefed';
    c.fillRect(0, 0, size, size);
    // Wrapped broad stains prevent a visible grid across streamed chunk edges.
    const palette =
      finish === 'meadow'
        ? ['#14383033', '#18363544', '#33594648', '#c9ab4d3b', '#aec66e38']
        : finish === 'water'
          ? ['#94cec436', '#2f4a5d40', '#7baea439']
          : ['#66757122', '#6d695517', '#fffbad1a', '#82727c1f'];
    const flat = finish === 'water';
    for (let layer = 0; layer < 3; layer++) {
      const r = size / (6 * 4 ** layer);
      for (let i = 0; i < 160 * 5 ** layer; i++) {
        c.fillStyle = palette[Math.floor(rnd() * palette.length)]!;
        const a = r * (0.3 + 0.8 * rnd());
        patch(
          rnd() * size,
          rnd() * size,
          a,
          a * (flat ? 0.08 : 0.31 + rnd() * 0.4),
          flat ? rnd() * 0.17 : rnd() * Math.PI,
        );
      }
    }
    if (finish === 'meadow') {
      for (let j = 0; j < 780; j++) {
        const x = rnd() * size,
          y = rnd() * size;
        const gold = rnd() < 0.27;
        for (let k = 0; k < 5; k++) {
          const u = x + (rnd() - 0.5) * 13,
            v = y + (rnd() - 0.5) * 10;
          const a = rnd() * 7 + 2;
          c.fillStyle = k < 2 ? '#1029247a' : gold ? '#c5b55789' : '#aadc7581';
          polygon([
            [u, v],
            [u + 1.9, v + 0.8],
            [u + 3 + rnd() * 3, v - a],
          ]);
        }
      }
    }
    if (flat)
      for (let i = 0; i < 180; i++) {
        c.fillStyle = '#bdfff7a6';
        dab(rnd() * size, rnd() * size, rnd() * 12 + 1, 0.4 + rnd() * 0.7, rnd() * 0.1);
      }
  }
  const brush = finish === 'brush';
  for (let i = 0; i < (brush ? 2400 : 7000); i++) {
    c.fillStyle = i % 2 ? '#fff2b83b' : brush ? '#333c4629' : '#13282940';
    c.fillRect(rnd() * size, rnd() * size, 0.8 + rnd() * 2, 0.4 + rnd() * 2);
  }
  if (finish === 'paving' || finish === 'lane') {
    for (let i = 0; i < 270; i++) {
      c.fillStyle = rnd() < 0.5 ? '#75834e' : '#424b32';
      dab(i % 2 ? size : 0, rnd() * size, 0.5 + rnd() * 6, rnd() * 3 + 1, rnd() * 3);
    }
  }
  tex.wrapU = tex.wrapV = 1;
  tex.anisotropicFilteringLevel = 1;
  tex.update();
  return tex;
}
