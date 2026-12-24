import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { WorldChunk } from '@mmo/schemas';
import { starterRoads } from './starter-roads';
import { SceneryLight } from './scenery-light';

type Point = [number, number, number];
const tau = Math.PI * 2;
const { cos, sin } = Math;

/** Vertex-coloured scenery. Each streamed chunk owns one geometry buffer, even in a forest.
 * All decoration is non-interactive. The world catalogue still owns every footprint. */
export class Landscape {
  readonly lights = new SceneryLight();
  private readonly uv: number[] = [];
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly normal: number[] = [];
  private readonly indices: number[] = [];
  private seed = 0;
  private x = 0;
  private z = 0;
  private yaw = 0;
  private scale = 1;
  private readonly frost: boolean;
  private readonly ember: boolean;
  private readonly sand: boolean;
  constructor(private chunk: WorldChunk) {
    this.frost = chunk.zoneId.includes('frostmere');
    this.ember = chunk.zoneId.includes('cinderwake');
    this.sand = chunk.zoneId.includes('duneshara');
    this.seed = (chunk.coord.cx * 3491 + chunk.coord.cz * 997 + 257) >>> 0;
  }
  private random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  private origin(x: number, z: number, yaw = 0, scale = 1) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.scale = scale;
  }
  private face(ink: number, v: Point[], shade = 1) {
    const k = this.xyz.length / 3;
    const a = cos(this.yaw),
      b = sin(this.yaw);
    // Preserve carved edges in moonlight and keep fire-lit surfaces warm after dusk.
    const luminous = ink === 0xffbd5f || ink === 0xffda79 || ink === 0xffc55e;
    const tone = (luminous ? 2.05 : shade * 1.05) / 255;
    for (const [x, y, z] of v) {
      this.xyz.push(
        this.x + this.scale * (a * x + b * z),
        y * this.scale,
        this.z + this.scale * (a * z - b * x),
      );
      // Oblique local projection avoids long texture streaks on walls and trunks.
      this.uv.push((x + 0.52 * y + 0.17 * z) * 0.49, (z - 0.61 * y) * 0.49);
      this.normal.push(0, 1, 0);
      this.rgb.push((ink >> 16) * tone, ((ink >> 8) & 255) * tone, (ink & 255) * tone, 1);
    }
    this.indices.push(k, k + 1, k + 2);
    if (v.length === 4) this.indices.push(k, k + 2, k + 3);
  }
  private box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ink: number,
    angle = 0,
  ) {
    const v = (u: number, t: number, q: number): Point => [
      x + ((u * w) / 2) * cos(angle) - ((t * h) / 2) * sin(angle),
      y + ((u * w) / 2) * sin(angle) + ((t * h) / 2) * cos(angle),
      z + (q * d) / 2,
    ];
    const a = v(-1, -1, -1),
      b = v(1, -1, -1),
      c = v(1, 1, -1),
      d1 = v(-1, 1, -1);
    const e = v(-1, -1, 1),
      f = v(1, -1, 1),
      g = v(1, 1, 1),
      j = v(-1, 1, 1);
    this.face(ink, [a, b, c, d1], 0.87);
    this.face(ink, [e, j, g, f], 0.75);
    this.face(ink, [b, f, g, c], 0.64);
    this.face(ink, [e, a, d1, j], 0.97);
    this.face(ink, [d1, c, g, j], 1.08);
    this.face(ink, [e, f, b, a], 0.5);
  }
  private stem(a: Point, b: Point, r: number, t: number, ink: number, n = 6) {
    for (let j = 0; j < n; j++) {
      const p = (tau * j) / n,
        q = (tau * (j + 1)) / n;
      const rim = (c: Point, w: number, f: number): Point => [
        c[0] + cos(f) * w,
        c[1],
        c[2] + sin(f) * w,
      ];
      this.face(
        ink,
        [rim(a, r, p), rim(a, r, q), rim(b, t, q), rim(b, t, p)],
        0.83 - 0.16 * cos(p),
      );
      this.face(ink, [b, rim(b, t, p), rim(b, t, q)]);
    }
  }
  private crown(x: number, y: number, z: number, r: number, h: number, ink: number, pine = false) {
    // Wildflowers and scattered stones need only a few facets at the game camera distance.
    if (r < 0.26) {
      const a: Point = [x - r, y, z],
        b: Point = [x, y, z - r],
        c: Point = [x + r, y, z],
        d: Point = [x, y, z + r];
      const tip: Point = [x, y + h, z],
        base: Point = [x, y - h * 0.72, z];
      this.face(ink, [a, b, tip], 1.28);
      this.face(ink, [b, c, tip], 0.91);
      this.face(ink, [c, d, tip], 0.81);
      this.face(ink, [d, a, tip], 1.04);
      this.face(ink, [a, b, base], 0.77);
      this.face(ink, [b, c, base], 0.59);
      this.face(ink, [c, d, base], 0.69);
      this.face(ink, [d, a, base], 0.83);
      return;
    }
    const n = pine ? 12 : r < 0.7 ? 5 : 7,
      offset = this.random() * tau;
    const ring: Point[] = [],
      top: Point[] = [];
    for (let i = 0; i < n; i++) {
      const a = offset + (i * tau) / n;
      const w = r * (pine && i % 2 ? 0.48 : 0.81 + this.random() * 0.36);
      ring.push([
        x + cos(a) * w,
        y + h * ((this.random() - 0.5) * 0.39 - (pine && i % 2 === 0 ? 0.28 : 0)),
        z + sin(a) * w,
      ]);
      top.push([
        x + cos(a + 0.13) * w * (pine ? 0.3 : 0.75),
        y + h * (0.46 + this.random() * 0.26),
        z + sin(a + 0.13) * w * (pine ? 0.3 : 0.75),
      ]);
    }
    const peak: Point = [x + 0.1 * r, y + h, z - 0.11 * r];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = ring[i]!,
        b = ring[j]!,
        c = top[i]!,
        d = top[j]!;
      const tone = 0.8 + 0.15 * this.random() - 0.14 * cos(offset + (tau * i) / n);
      this.face(ink, [a, b, c], tone);
      this.face(ink, [c, b, d], tone + 0.06);
      this.face(this.frost ? 0xc2d3d7 : ink, [c, d, peak], tone + 0.17);
      this.face(ink, [a, b, [x, y - h * 0.52, z]], 0.56);
    }
  }
  private tree() {
    const bark = 0x503635,
      lean = this.random() * 0.54 - 0.27;
    const evergreen = this.frost || this.random() < 0.45;
    const deep = this.ember ? 0x703d36 : this.frost ? 0x315665 : 0x1c4940;
    const leaf = this.ember
      ? 0xbf592e
      : this.sand
        ? 0x99913e
        : this.random() < 0.25
          ? 0xd67831
          : 0x698437;
    const height = 5.4 + this.random() * 1.28;
    this.lights.shade(this.x, this.z, this.scale * 1.97, this.scale * 1.9, 0.76);
    this.lights.shade(
      this.x + this.scale * 1.31,
      this.z + this.scale * 0.82,
      3.32 * this.scale,
      1.84 * this.scale,
      0.45,
      -0.64,
    );
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9;
      this.stem(
        [cos(a) * 0.39, 0, sin(a) * 0.39],
        [lean * 0.72 + cos(a) * 0.22, 2.3, sin(a) * 0.22],
        0.053,
        0.01,
        i % 2 ? 0x976549 : 0x39292b,
        3,
      );
    }
    this.stem([0, 0, 0], [lean, 3.3, 0], 0.38, 0.17, bark, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      this.stem([cos(a) * 0.63, 0, sin(a) * 0.63], [0, 0.84, 0], 0.12, 0.16, bark, 4);
    }
    if (evergreen) {
      this.stem([lean, 3.3, 0], [lean * 1.3, height - 0.2, 0], 0.17, 0.06, bark);
      for (let i = 0; i < 5; i++) {
        this.crown(
          lean * (1 + i * 0.1),
          1.65 + (i * (height - 2.95)) / 4,
          0,
          1.62 - i * 0.25,
          1.84 - i * 0.1,
          i < 2 ? deep : this.ember ? 0xa54832 : this.frost ? 0x487175 : 0x39694d,
          true,
        );
      }
      // Fringed boughs with staggered tips, lit upper edges and low needle sprays.
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39996;
        const t = i / 34,
          h = 1.58 + t * (height - 2),
          r = (1 - t * 0.84) * (1.37 + this.random() * 0.4);
        const point = (q: number, turn: number, dy: number): Point => [
          lean + cos(a + turn) * r * q,
          h + dy,
          sin(a + turn) * r * q,
        ];
        const tip = point(1.16, 0, -0.38);
        const ridge = point(0.73, 0, 0.13);
        for (const side of [-1, 1]) {
          const edge = point(0.83, side * 0.28, -0.18);
          this.face(
            this.frost ? 0xbacfc8 : this.ember ? 0xbc5b31 : 0x60905c,
            [tip, ridge, edge],
            side > 0 ? 0.84 : 1.02,
          );
          this.face(deep, [point(0.21, 0, 0.73), ridge, edge], 0.89);
        }
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4,
          x = cos(a) * (0.84 + this.random() * 0.45),
          z = sin(a) * 1.04,
          y = 2.88 + i * 0.31;
        this.stem([lean, 1.6 + i * 0.26, 0], [x, y, z], 0.16, 0.08, bark, 5);
        this.crown(x, y + 0.18, z, 1.12 + this.random() * 0.28, 1.16, i < 2 ? deep : leaf);
      }
      this.crown(lean, height - 1.43, 0, 1.37, 1.43, leaf);
      for (let i = 0; i < 20; i++) {
        const a = i * 2.39996,
          w = 1.32 + this.random() * 0.7;
        const h = 2.9 + this.random() * 1.39 + i * 0.019;
        this.spray(cos(a) * w, h, sin(a) * w, 0.47, leaf);
      }
    }
  }
  private spray(x: number, y: number, z: number, size: number, ink: number) {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4;
      const r = size * (0.48 + this.random() * 0.7),
        h = size * (0.11 + this.random() * 0.77);
      const base: Point = [x, y, z],
        tip: Point = [x + cos(a) * r, y + h, z + sin(a) * r];
      for (const side of [-1, 1])
        this.face(
          ink,
          [
            base,
            [
              x + cos(a + 0.56 * side) * r * 0.53,
              y + h * 0.72,
              z + sin(a + 0.56 * side) * r * 0.53,
            ],
            tip,
          ],
          side === -1 ? 1.18 : 0.79,
        );
    }
  }

  private fence() {
    const wood = 0x744b30;
    for (const x of [-4.82, -2.4, 0, 2.4, 4.82]) {
      this.box(x, 0.69, 0, 0.23, 1.38, 0.26, wood);
      this.box(x, 1.29, 0, 0.29, 0.105, 0.3, 0x343235);
      this.box(x, 1.4, 0, 0.27, 0.09, 0.31, 0xa1754b);
      this.spray(x, 0.08, 0.15, 0.51, 0x607238);
      this.spray(x - 0.23, 0.01, -0.21, 0.36, 0x8f9a41);
    }
    for (const x of [-3.6, -1.2, 1.2, 3.6]) {
      for (const y of [0.37, 1.07])
        this.box(
          x,
          y,
          -0.115,
          2.37,
          0.17,
          0.12,
          wood + (x > 0 ? 0x090705 : 0),
          0.04 * (this.random() - 0.5),
        );
      this.box(x, 0.68, 0.058, 2.34, 0.11, 0.1, 0x935f3b, x < 0 ? 0.28 : -0.28);
    }
    this.lights.shade(this.x, this.z, 5.4 * this.scale, 0.62 * this.scale, 0.62, this.yaw);
  }

  private granite() {
    const color = this.ember ? 0x554245 : this.frost ? 0x81939e : 0x817f7a;
    this.lights.shade(this.x, this.z, 1.64 * this.scale, 1.48 * this.scale, 0.82);
    this.crown(0, 0.36, 0, 1, 0.82, color);
    this.crown(-0.42, 0.38, 0.1, 0.69, 1.01, color + 0x111011);
    this.crown(0.65, 0.19, -0.37, 0.51, 0.56, color - 0x101010);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      this.crown(0.97 * cos(a), 0.08, 0.97 * sin(a), 0.13 + this.random() * 0.18, 0.22, color);
      if (i % 2 === 0)
        this.spray(0.73 * cos(a), 0.19, 0.7 * sin(a), 0.37, this.ember ? 0xac6530 : 0x67713c);
    }
  }

  private cottage() {
    const slant = this.yaw;
    const glow = (x: number, z: number, y: number, r: number) =>
      this.lights.lamp(
        this.x + this.scale * (x * cos(slant) + z * sin(slant)),
        y * this.scale,
        this.z + this.scale * (z * cos(slant) - x * sin(slant)),
        this.scale * r,
      );
    this.lights.shade(this.x, this.z, this.scale * 6.8, this.scale * 5.4, 0.87, this.yaw);
    this.lights.shade(
      this.x + 2.3,
      this.z + 1.42,
      this.scale * 6.6,
      this.scale * 5,
      0.59,
      this.yaw,
    );
    glow(-1.15, -3.56, 2.3, 1);
    const timber = 0x472d28,
      edge = 0x784e36,
      slate = this.frost ? 0x94a9ac : this.random() < 0.54 ? 0x42505b : 0x964f3c,
      plaster = 0xd0b283;
    this.box(0, 2.22, 0, 7.98, 4.44, 5.98, plaster);
    this.box(0, 0.44, 0, 8.08, 0.88, 6.08, 0x756960);
    for (const side of [-1, 1]) {
      const z = 3.025 * side;
      this.face(
        plaster,
        [
          [-4, 4.4, z],
          [4, 4.4, z],
          [0, 7, z],
        ],
        0.88,
      );
      for (const x of [-3.9, -1, 1, 3.9]) this.box(x, 2.6, z, 0.2, 4.1, 0.2, timber);
      for (const y of [0.9, 3.08, 4.44]) this.box(0, y, z, 8.16, 0.21, 0.2, timber);
      this.box(0, 5.55, z, 0.19, 2.3, 0.18, timber);
      for (const s of [-1, 1]) {
        this.box(1.07 * s, 5.13, z, 2.5, 0.16, 0.18, timber, -s * 0.54);
        this.box(2.5 * s, 3.77, z, 3.1, 0.15, 0.14, timber, s * 0.4);
        const x = s * 2.43;
        this.box(x, 1.98, z, 1.46, 1.87, 0.18, timber);
        this.box(x, 1.99, z + side * 0.12, 1.2, 1.56, 0.1, 0xffbd5f);
        this.box(x, 1.99, z + side * 0.18, 0.12, 1.56, 0.09, timber);
        this.box(x, 2.2, z + side * 0.18, 1.3, 0.11, 0.1, timber);
        this.box(x, 1.13, z + side * 0.14, 1.74, 0.17, 0.48, edge);
        for (const k of [-1, 1])
          this.box(x + k * 0.92, 2, z + side * 0.04, 0.34, 1.62, 0.14, 0x436461);
      }
      // Half-timber returns, amber mullions and flowering boxes on the long walls.
      for (const y of [0.86, 3.03, 4.38]) this.box(side * 3.98, y, 0, 0.21, 0.16, 6.14, timber);
      for (const z of [-2.75, 0, 2.75])
        this.box(side * 4, z === 0 ? 2.34 : 2.45, z, 0.19, 4.02, 0.18, timber);
      for (const z of [-1.42, 1.42]) {
        this.box(side * 4.05, 1.98, z, 0.11, 1.59, 1.44, timber);
        this.box(side * 4.107, 1.98, z, 0.08, 1.31, 1.12, 0xffbd5f);
        this.box(side * 4.16, 1.98, z, 0.08, 1.38, 0.1, timber);
        this.box(side * 4.16, 2.13, z, 0.08, 0.1, 1.13, timber);
        this.box(side * 4.22, 1.14, z, 0.51, 0.24, 1.55, edge);
        for (let i = 0; i < 6; i++) {
          const q = z + (i - 2.5) * 0.21;
          this.spray(side * 4.24, 1.21, q, 0.28, i % 2 ? 0x537640 : 0x849431);
          this.crown(
            side * 4.28,
            1.42 + this.random() * 0.07,
            q,
            0.102,
            0.112,
            i % 3 ? 0xbc4f38 : 0xe4b743,
          );
        }
      }
      glow(2.43, -side * 3.26, 1.95, 0.76);
      glow(-2.43, -side * 3.26, 1.95, 0.76);
      for (const sideX of [-1, 1]) {
        const x = sideX * 2.43;
        for (let j = 0; j < 2; j++) {
          for (let i = 0; i < 5; i++)
            this.box(
              x + (i - 2) * 0.56 + (j % 2) * 0.12,
              0.25 + j * 0.4,
              side * 3.095,
              0.52,
              0.37,
              0.13,
              i % 2 ? 0x806f5f : 0x897e71,
            );
        }
        for (let i = 0; i < 8; i++) {
          const u = x + (i - 3.5) * 0.2;
          this.spray(u, 1.19, side * 3.32, 0.23, 0x709250);
          this.crown(
            u,
            1.32 + this.random() * 0.12,
            side * 3.37,
            0.1,
            0.11,
            i % 3 ? 0xe3bb48 : 0xad3730,
          );
        }
      }
      this.box(0, 3.76, side * 3.106, 1.19, 1.18, 0.17, timber);
      this.box(0, 3.76, side * 3.202, 0.89, 0.93, 0.13, 0xffbd5f);
      for (const a of [-1, 1]) this.box(0, 3.76, side * 3.28, 1.46, 0.08, 0.055, timber, a * 0.73);
      this.box(side * 2.13, 5.67, 0, 5.22, 0.29, 7.12, slate, -side * 0.58);
      for (let i = 0; i < 8; i++) {
        const x = side * (i + 0.48) * 0.55;
        this.box(
          x,
          7.22 - Math.abs(x) * 0.657,
          0,
          0.71,
          0.13,
          7.19,
          slate + (i % 3) * 0x050405,
          -side * 0.58,
        );
        for (let j = 0; j < 10; j++) {
          const z = -3.54 + j * 0.71;
          const a = side * (i * 0.55 + 0.16),
            b = side * ((i + 1) * 0.55 + 0.19);
          const point = (u: number, t: number): Point => [u, 7.321 - Math.abs(u) * 0.657, t];
          this.face(
            slate,
            [point(a, z), point(b, z - 0.026), point(b, z + 0.697), point(a, z + 0.68)],
            (0.84 + this.random() * 0.31) * (side < 0 ? 1 : 0.83),
          );
        }
      }
      this.box(side * 2.18, 5.75, -3.64, 5.35, 0.21, 0.2, edge, -side * 0.58);
      this.box(side * 2.18, 5.75, 3.64, 5.35, 0.21, 0.2, edge, -side * 0.58);
      this.box(side * 4.18, 4.27, 0, 0.22, 0.27, 7.1, timber);
    }
    this.box(0, 7.23, 0, 0.31, 0.3, 7.3, timber);
    this.box(2.4, 6.24, 1.7, 0.84, 3.05, 0.84, 0x705459);
    this.box(2.4, 7.78, 1.7, 1.07, 0.23, 1.07, 0x483537);
    for (let i = 0; i < 5; i++) this.box(2.4, 6.38 + i * 0.296, 1.7, 0.874, 0.066, 0.874, 0xb98c6a);
    this.box(0, 1.46, -3.1, 1.89, 2.92, 0.21, timber);
    for (let i = -2; i <= 2; i++) this.box(0.31 * i, 1.38, -3.25, 0.28, 2.53, 0.17, edge);
    for (const h of [0.62, 2.05]) this.box(0, h, -3.34, 1.54, 0.12, 0.12, 0x352a29);
    this.box(0.5, 1.32, -3.44, 0.13, 0.13, 0.13, 0xffbd60);
    this.box(0, 0.12, -3.47, 2, 0.25, 0.92, 0x82786c);
    this.box(0, 2.99, -3.57, 2.66, 0.18, 1.35, slate);
    this.box(-1.15, 2.28, -3.27, 0.36, 0.56, 0.4, 0xffc55e);
    for (const y of [1.96, 2.59]) this.box(-1.15, y, -3.27, 0.46, 0.1, 0.44, timber);
  }
  private garden() {
    // Break up the verge with low, non-blocking clusters outside the square.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i++) {
        const z = 10 + i * 0.86;
        const x = side * (5.3 + this.random() * 1.4);
        if (side === 1 && z < 14) continue;
        this.crown(
          x,
          0.25,
          z,
          0.55 + this.random() * 0.54,
          0.52 + this.random() * 0.6,
          i % 3 === 0 ? 0x7b863c : 0x365f41,
        );
        for (let j = 0; j < 4; j++)
          this.crown(
            x - side * 0.56,
            0.47 + this.random() * 0.34,
            z + 0.39 * this.random(),
            0.119,
            0.119,
            j % 2 ? 0xe1b340 : 0xffe2b9,
          );
      }
      for (const z of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          this.crown(
            side * (10 + i),
            0.16,
            z * (4.22 + this.random() * 0.62),
            0.49 + this.random() * 0.4,
            0.18 + this.random() * 0.32,
            i % 4 === 0 ? 0x938565 : 0x647b37,
          );
        }
      }
    }
  }

  private lamp() {
    const brass = 0xe5ae52,
      iron = 0x293235;
    const px = this.x - 0.62 * cos(this.yaw),
      pz = this.z + 0.62 * sin(this.yaw);
    this.lights.shade(this.x, this.z, 1.63, 1.74, 0.7);
    this.lights.lamp(px, 2.64, pz, 1.42);
    this.stem([0, 0, 0], [0, 3.6, 0], 0.17, 0.112, 0x543326, 8);
    for (let i = 0; i < 3; i++)
      this.stem(
        [0, i * 0.23, 0],
        [0, (i + 1) * 0.23, 0],
        0.49 - i * 0.061,
        0.44 - i * 0.061,
        0x817368 + i * 0x070605,
        8,
      );
    for (const y of [0.71, 0.86, 2.58, 3.36, 3.54])
      this.stem([0, y, 0], [0, y + 0.09, 0], 0.205, 0.205, brass, 8);
    this.box(-0.07, 3.3, 0, 1.75, 0.14, 0.2, iron);
    for (const side of [-1, 1]) {
      this.box(0.32 * side, 2.94, 0, 0.93, 0.095, 0.105, iron, 0.87 * side);
      this.box(0.81 * side, 3.3, 0, 0.087, 0.21, 0.24, brass);
    }
    this.stem([0, 3.56, 0], [0, 4, 0], 0.178, 0.012, brass, 8);
    const x = -0.62;
    this.stem([x, 2.34, 0], [x, 2.98, 0], 0.247, 0.293, 0xffda79, 8);
    for (const y of [2.3, 2.99]) {
      this.stem([x, y - 0.1, 0], [x, y, 0], 0.347, 0.34, iron, 8);
      this.stem([x, y, 0], [x, y + 0.046, 0], 0.351, 0.351, brass, 8);
    }
    for (const s of [-1, 1])
      for (const k of [-1, 1]) this.box(x + 0.192 * s, 2.64, 0.19 * k, 0.044, 0.64, 0.046, iron);
    this.stem([x, 3.04, 0], [x, 3.31, 0], 0.386, 0.072, iron, 8);
    this.stem([x, 1.98, 0], [x, 2.22, 0], 0.021, 0.173, brass, 8);
    // Two-tone swallowtail with a gilded North Star.
    this.box(0.54, 2.45, 0.02, 0.64, 1.46, 0.035, 0x732832);
    for (const side of [-1, 1]) {
      const x = 0.54 + side * 0.32;
      this.box(x, 2.45, 0.02, 0.048, 1.46, 0.055, brass);
      this.face(0x982f33, [
        [x, 1.39, 0.02],
        [x, 1.732, 0.02],
        [0.54, 1.732, 0.02],
      ]);
      const z = side * 0.041 + 0.02;
      for (let j = 0; j < 4; j++) {
        const pt = (a: number, r: number): Point => [
          0.54 + cos(a) * r,
          2.47 + sin(a) * r * 1.82,
          z,
        ];
        this.face(brass, [
          pt(j * 1.57 - 0.79, 0.088),
          pt(j * 1.57, 0.253),
          pt(j * 1.57 + 0.79, 0.088),
          pt(0, 0),
        ]);
      }
    }
  }

  private northGate() {
    // The two pennant stanchions sit outside the road, well beyond its clear edges.
    this.origin(0, 19.5);
    for (const side of [-1, 1]) {
      const x = side * 5.35;
      this.lights.shade(x, 19.5, 1.57, 1.42, 0.7);
      this.stem([x, 0, 0], [x, 5.28, 0], 0.22, 0.15, 0x563a2b, 8);
      this.stem([x, 0, 0], [x, 1.14, 0], 0.66, 0.43, 0x73675b, 8);
      for (const y of [0.96, 1.14, 3.56, 4.88])
        this.stem([x, y, 0], [x, y + 0.13, 0], 0.32, 0.29, 0xc09557, 8);
      this.stem([x, 5.27, 0], [x, 5.94, 0], 0.28, 0.015, 0xe1af61, 8);
      this.box(x + side * 0.75, 4.76, 0, 2.15, 0.155, 0.21, 0x42312f);
      this.box(x + side * 0.68, 3.09, 0, 1.06, 3.21, 0.055, 0x246466);
      for (const u of [-1, 1]) {
        this.box(x + side * 0.68, 3.06, u * 0.073, 0.56, 0.56, 0.071, 0xe5bd5d, 0.786);
        this.box(x + side * 0.68, 3.06, u * 0.101, 0.37, 0.37, 0.071, 0x24464d, 0.786);
        this.box(x + side * 0.68 + u * 0.495, 3.09, 0, 0.067, 3.21, 0.071, 0xe3ae5a);
      }
    }
    const y = (x: number) => 3.69 + 0.044 * x * x;
    for (let i = 0; i < 22; i++) {
      const x = (i - 10.5) * 0.486;
      this.box(x, y(x), 0, 0.563, 0.064, 0.064, 0x3d3229, Math.atan(0.088 * x));
      if (i % 4 === 1) {
        this.stem([x, y(x) - 0.45, 0], [x, y(x) - 0.06, 0], 0.145, 0.147, 0xffda79, 6);
        for (const h of [-0.48, -0.11]) this.box(x, y(x) + h, 0, 0.32, 0.083, 0.31, 0x614126);
        this.lights.lamp(x, y(x) - 0.26, 19.5, 0.6);
      } else
        this.face(i % 2 ? 0x9c3b3b : 0xddd09a, [
          [x - 0.23, y(x - 0.23), 0],
          [x + 0.23, y(x + 0.23), 0],
          [x + 0.02, y(x) - 0.59 + 0.19 * this.random(), -0.1],
        ]);
    }
  }

  private flowerBeds() {
    for (let i = 0; i < 300; i++) {
      const a = (i * tau) / 300;
      const r = 10.12 + this.random() * 2.6,
        x = cos(a) * r,
        z = sin(a) * r;
      if (
        Math.abs(x) < 3.94 ||
        Math.abs(z) < 3.93 ||
        (x < 0 && z < -10 && Math.abs(z - 0.27 * x + 28) < 3) ||
        (x > 0 && z < 0 && Math.abs(z + 0.5 * x + 10) < 2.17)
      )
        continue;
      const dark = i % 3 === 1;
      if (i % 6 === 0) this.lights.shade(x, z, 1.4, 1.15, 0.54);
      if (i % 3 === 0) this.crown(x, 0.13, z, 0.52, 0.36, dark ? 0x40593b : 0x7b853d);
      const h = 0.24 + this.random() * 0.41;
      this.spray(x, 0.19, z, h, dark ? 0x3a7143 : 0x97a23a);
      if (i % 2 === 1) {
        const tint = [0xe65828, 0xeab031, 0xc5482c, 0xd5c0fb, 0xf1d29a][i % 5]!;
        for (let j = 0; j < 4; j++) {
          this.crown(
            x + cos(j * 2.4) * 0.15,
            h + 0.15 + this.random() * 0.31,
            z + sin(j * 2.4) * 0.13,
            0.109,
            0.158,
            tint,
          );
        }
      }
    }
    for (let i = 0; i < 550; i++) {
      const a = this.random() * tau,
        r = 7.8 + this.random() * 7,
        x = cos(a) * r,
        z = sin(a) * r;
      if (Math.abs(x) < 1.35 || Math.abs(z) < 1.55) continue;
      const tip = x + 0.075 + 0.126 * this.random();
      this.face(i % 2 ? 0xcea644 : 0xb65e2d, [
        [x, 0.084, z],
        [x + 0.05, 0.089, z - 0.046],
        [tip, 0.09, z + 0.05],
        [tip - 0.066, 0.086, z + 0.116],
      ]);
    }
  }

  // Brass inlays share a compass motif with the main square. All stonework stays
  // below pickups and actors. One paint batch also owns the local waystones.
  private crest(x: number, z: number, r: number, ink: number) {
    this.origin(x, z);
    const v = (i: number, q: number, y = 0.047): Point => [
      r * q * cos((i * tau) / 24),
      y,
      r * q * sin((i * tau) / 24),
    ];
    for (let i = 0; i < 24; i++) {
      this.face(i % 2 ? 0x968878 : 0x857e72, [
        v(i, 0.79),
        v(i, 1),
        v(i + 0.97, 1),
        v(i + 0.97, 0.79),
      ]);
      this.face(0xd9b26d, [v(i, 0.7), v(i, 0.79), v(i + 1, 0.79), v(i + 1, 0.7)]);
      this.face(ink, [v(i, 0.7), v(i + 1, 0.7), [0, 0.047, 0]], 0.86 + (i % 3) * 0.065);
      if (i % 3 === 0) {
        const peak = v(i, i % 2 ? 0.43 : 0.62, 0.061);
        this.face(0xf7d694, [v(i - 2, 0.162, 0.061), peak, [0, 0.061, 0]]);
        this.face(0xb0884e, [v(i + 2, 0.162, 0.061), peak, [0, 0.061, 0]]);
      }
    }
  }

  private readonly squares: { x: number; z: number }[] = [];
  private readonly roads: (readonly [number, number, number, number, number])[] = [];
  road(ax: number, az: number, bx: number, bz: number, width: number) {
    this.roads.push([ax, az, bx, bz, width]);
  }
  private paved(x: number, z: number) {
    for (const [ax, az, bx, bz, w] of this.roads) {
      const dx = bx - ax,
        dz = bz - az;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
      );
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < (w * 0.5 + 0.23) ** 2) return true;
    }
    return false;
  }
  market(x: number, z: number) {
    this.squares.push({ x, z });
    this.road(x - 24, z, x + 24, z, 2.8);
    for (const side of [-1, 1]) this.road(x + side * 24, z - 20, x + side * 24, z + 20, 2.8);
    this.crest(x, z, 6.81, this.ember ? 0x873a31 : 0x28474a);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const u = x + side * 6.2,
          v = z + end * 6.2;
        this.origin(u, v, side === 1 ? 0 : Math.PI);
        this.lamp();
        for (let i = 0; i < 22; i++) {
          const t = i * 2.4,
            a = cos(t) * (1 + this.random() * 1.76),
            b = sin(t) * (1 + this.random() * 1.32);
          this.crown(
            a,
            0.17,
            b,
            0.55,
            0.42,
            this.ember ? 0x9b5736 : this.frost ? 0x436268 : i % 2 ? 0x526638 : 0x737a38,
          );
          this.spray(a, 0.31, b, 0.57, this.frost ? 0x7c9294 : 0x778341);
          this.crown(a, 0.57, b, 0.18, 0.27, i % 3 ? 0xb34737 : 0xeec478);
        }
      }
  }

  private village() {
    this.origin(0, 0);
    this.garden();
    this.flowerBeds();
    this.northGate();
    this.origin(0, 0);
    const stones = [0x95968b, 0xadb1a6, 0x858e8d, 0xb09e82, 0x9a9989];
    for (let j = 0; j < 16; j++) {
      const radius = j * 0.62,
        count = 6 + 4 * j,
        angle = j * 2.4;
      const point = (r: number, i: number): Point => [
        cos(angle + (i * tau) / count) * r,
        0.055,
        sin(angle + (i * tau) / count) * r,
      ];
      for (let k = 0; k < count; k++) {
        const a = k + 0.019,
          b = k + 0.981,
          r = radius + 0.014,
          s = radius + 0.6;
        const rim = j === 4 || j === 15;
        const ink = rim
          ? 0xe3b566
          : j < 4 || j === 5 || j === 14
            ? 0x425658
            : stones[Math.floor(this.random() * stones.length)]!;
        const light = 0.88 + this.random() * 0.18;
        this.face(ink, [point(r, a), point(s, a), point(s, b), point(r, b)], light);
        const inset = (v: number, u: number): Point => {
          const p = point(v, u);
          p[1] = 0.061;
          return p;
        };
        this.face(
          ink,
          [
            inset(r + 0.025, a + 0.031),
            inset(s - 0.025, a + 0.031),
            inset(s - 0.025, b - 0.031),
            inset(r + 0.025, b - 0.031),
          ],
          light * 1.072,
        );
        this.face(
          ink,
          [point(r, a), inset(r + 0.025, a + 0.031), inset(r + 0.025, b - 0.031), point(r, b)],
          light * 1.38,
        );
        this.face(
          ink,
          [point(s, a), inset(s - 0.025, a + 0.031), inset(s - 0.025, b - 0.031), point(s, b)],
          light * 0.54,
        );
        if (rim || j === 5 || j === 14) {
          const sigil = (rho: number, t: number): Point => {
            const p = point(rho, k + t);
            p[1] = 0.067;
            return p;
          };
          this.face(rim ? 0x4c4a3e : 0xe3bd73, [
            sigil(r + 0.3, 0.14),
            sigil(r + 0.479, 0.5),
            sigil(r + 0.3, 0.86),
            sigil(r + 0.114, 0.5),
          ]);
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      this.origin(0, 0, (i * tau) / 8);
      const tip: Point = [0, 0.07, i % 2 ? 1.54 : 2.42];
      this.face(0x614d33, [[0, 0.07, 0], [0.4, 0.07, 0.75], tip]);
      this.face(0xffda81, [[0, 0.07, 0], [-0.4, 0.07, 0.75], tip]);
    }
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        this.origin(x * 7.7, z * 7.7, x > 0 ? 0 : Math.PI);
        this.lamp();
        this.crown(0.55, 0.13, 0.42, 0.63, 0.56, 0x526939);
        this.crown(-0.4, 0.11, 0.6, 0.41, 0.4, 0x889340);
      }
    this.origin(8, 12);
    this.lights.shade(8, 12, 2.54, 2.43, 0.77);
    this.lights.lamp(7.01, 2, 12, 0.81);
    this.box(-0.98, 1.98, 0, 0.29, 0.38, 0.29, 0xffbd5f);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 16; i++) {
        const a = ((i + j * 0.5) * tau) / 16,
          b = a + tau / 16 - 0.012;
        const y = 0.34 * j;
        const p = (angle: number, r: number, t: number): Point => [
          cos(angle) * r,
          y + t,
          sin(angle) * r,
        ];
        this.face(
          0x847a66,
          [p(a, 1.58, 0), p(b, 1.58, 0), p(b, 1.58, 0.335), p(a, 1.58, 0.335)],
          0.85 + 0.22 * cos(a) + 0.08 * this.random(),
        );
        this.face(0x493f37, [p(a, 1.16, 0), p(b, 1.16, 0), p(b, 1.16, 0.335), p(a, 1.16, 0.335)]);
        this.face(0xbfb097, [
          p(a, 1.16, 0.335),
          p(b, 1.16, 0.335),
          p(b, 1.58, 0.335),
          p(a, 1.58, 0.335),
        ]);
      }
    for (const side of [-1, 1]) {
      this.box(side * 1.34, 1.95, 0, 0.22, 2.39, 0.26, 0x573c30);
      this.box(side * 0.88, 3.45, 0, 2.18, 0.18, 2.35, 0x485664, -side * 0.5);
    }
    this.box(0, 2.25, 0, 3.36, 0.16, 0.16, 0x785539);
    this.box(0, 1.7, 0, 0.06, 1.12, 0.06, 0xc0a670);
    this.stem([0, 0.85, 0], [0, 1.31, 0], 0.23, 0.28, 0x855a35);
  }
  build(scene: Scene, material: StandardMaterial, size: number): Mesh | null {
    const starter = this.chunk.zoneId === 'zone.greenvale.meadows';
    const { cx, cz } = this.chunk.coord;
    if (starter) {
      this.roads.push(...starterRoads);
      if (cx === 0 && cz === 0) this.village();
      if (cx === 0 && cz === -1) this.crest(8, -14, 2.07, 0x733337);
    }
    for (const p of this.chunk.props) {
      if (p.kind === 'marker') {
        const { x, z } = p.position;
        if (p.id !== 'marker_square' && !this.squares.some((s) => s.x === x && s.z === z))
          this.crest(x, z, 1.5 * p.scale, 0x254343);
        continue;
      }
      const flip = p.id === 'house_c' || p.id.endsWith('_-24');
      this.origin(p.position.x, p.position.z, p.rotationY + (flip ? Math.PI : 0), p.scale);
      if (p.kind === 'rock') {
        this.granite();
        continue;
      }
      if (p.kind === 'fence') {
        this.fence();
        continue;
      }
      if (p.kind === 'tree') {
        this.tree();
        this.crown(
          0.62,
          0.16,
          0.42,
          0.49,
          0.46,
          this.frost ? 0x91aaa8 : this.ember ? 0x8c4534 : 0x4b6934,
        );
      } else {
        this.cottage();
        for (const side of [-1, 1]) {
          this.crown(side * 3.44, 0.36, -3.38, 0.94, 0.74, 0x506039);
          this.crown(side * 2.28, 0.16, -3.42, 0.55, 0.62, 0x798344);
        }
      }
    }
    if (!this.chunk.zoneId.includes('vault')) {
      for (let i = 0; i < Math.min(160, (size * size) / 8); i++) {
        const x = (cx + this.random()) * size,
          z = (cz + this.random()) * size;
        if (
          this.paved(x, z) ||
          (starter && Math.hypot(x, z) < 10.4) ||
          this.squares.some((s) => Math.hypot(x - s.x, z - s.z) < 7)
        )
          continue;
        this.origin(x, z, this.random() * tau, 0.54 + this.random() * 0.65);
        const grass = this.frost
          ? 0x738b89
          : this.ember
            ? 0x90533b
            : this.sand
              ? 0xc5a951
              : this.random() < 0.48
                ? 0x8d9d4a
                : 0x435d37;
        for (let j = -2; j <= 2; j++) {
          const q = j * 0.099,
            d = this.random() * 0.21;
          this.face(
            grass,
            [
              [q, 0, d],
              [q + 0.13, 0, d],
              [q * 1.65, 0.17 + this.random() * 0.31, d + 0.04],
            ],
            0.8 + 0.35 * this.random(),
          );
        }
        if (this.random() < 0.16)
          this.crown(0, 0.25, 0, 0.12, 0.1, this.random() < 0.5 ? 0xf3c658 : 0xe3ded3);
      }
    }
    if (!this.indices.length) return null;
    const mesh = new Mesh('landscape_' + this.chunk.zoneId + '_' + cx + '_' + cz, scene);
    const data = new VertexData();
    data.positions = this.xyz;
    data.normals = this.normal;
    data.uvs = this.uv;
    data.colors = this.rgb;
    data.indices = this.indices;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}
