import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { WorldChunk } from '@mmo/schemas';

type Point = [number, number, number];
const tau = Math.PI * 2;
const { cos, sin } = Math;

/** Vertex-coloured scenery. Each streamed chunk owns one geometry buffer, even in a forest.
 * All decoration is non-interactive. The world catalogue still owns every footprint. */
export class Landscape {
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
    const tone = shade / 255;
    for (const [x, y, z] of v) {
      this.xyz.push(
        this.x + this.scale * (a * x + b * z),
        y * this.scale,
        this.z + this.scale * (a * z - b * x),
      );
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
    const n = pine ? 12 : 7,
      offset = this.random() * tau;
    const ring: Point[] = [],
      top: Point[] = [];
    for (let i = 0; i < n; i++) {
      const a = offset + (i * tau) / n;
      const w = r * (pine && i % 2 ? 0.62 : 0.9 + this.random() * 0.2);
      ring.push([
        x + cos(a) * w,
        y + h * ((this.random() - 0.5) * 0.3 - (pine && i % 2 === 0 ? 0.17 : 0)),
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
    const bark = 0x604431,
      lean = this.random() * 0.54 - 0.27;
    const evergreen = this.frost || this.random() < 0.52;
    const deep = this.ember ? 0x703d36 : this.frost ? 0x315665 : 0x235248;
    const leaf = this.ember
      ? 0xbf592e
      : this.sand
        ? 0x99913e
        : this.random() < 0.25
          ? 0xb58a39
          : 0x648244;
    const height = 5.1 + this.random() * 1.2;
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
          i < 2 ? deep : this.ember ? 0xa54832 : this.frost ? 0x487175 : 0x387056,
          true,
        );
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
    }
  }
  private cottage() {
    const timber = 0x483531,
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
      this.box(side * 3.98, 3, 0, 0.15, 0.19, 6.1, timber);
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
      }
      this.box(side * 2.18, 5.75, -3.64, 5.35, 0.21, 0.2, edge, -side * 0.58);
      this.box(side * 2.18, 5.75, 3.64, 5.35, 0.21, 0.2, edge, -side * 0.58);
      this.box(side * 4.18, 4.27, 0, 0.22, 0.27, 7.1, timber);
    }
    this.box(0, 7.23, 0, 0.31, 0.3, 7.3, timber);
    this.box(2.4, 6.24, 1.7, 0.84, 3.05, 0.84, 0x705459);
    this.box(2.4, 7.78, 1.7, 1.07, 0.23, 1.07, 0x483537);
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
    const iron = 0x453b31;
    this.stem([0, 0, 0], [0, 3, 0], 0.17, 0.09, 0x664632);
    this.stem([0, 0, 0], [0, 0.65, 0], 0.36, 0.23, 0x746956);
    this.box(0, 2.86, 0, 1.3, 0.13, 0.14, iron);
    this.box(0.33, 2.54, 0, 0.87, 0.1, 0.1, iron, 0.8);
    this.box(-0.48, 2.43, 0, 0.37, 0.56, 0.37, 0xffda79);
    for (const y of [2.12, 2.76]) this.box(-0.48, y, 0, 0.52, 0.1, 0.52, iron);
    this.box(0, 1.98, 0, 0.21, 0.12, 0.21, 0xe7b663);
  }
  private village() {
    this.origin(0, 0);
    this.garden();
    const stones = [0xafa287, 0xb5a988, 0x9f947f, 0x998d78, 0xa79980];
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
        this.face(
          rim ? 0xc2ab75 : stones[Math.floor(this.random() * stones.length)]!,
          [point(r, a), point(s, a), point(s, b), point(r, b)],
          0.93 + this.random() * 0.1,
        );
      }
    }
    for (let i = 0; i < 8; i++) {
      this.origin(0, 0, (i * tau) / 8);
      const tip: Point = [0, 0.07, i % 2 ? 1.54 : 2.42];
      this.face(0x614d33, [[0, 0.07, 0], [0.4, 0.07, 0.75], tip]);
      this.face(0xe3ca86, [[0, 0.07, 0], [-0.4, 0.07, 0.75], tip]);
    }
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        this.origin(x * 7.7, z * 7.7, x > 0 ? 0 : Math.PI);
        this.lamp();
        this.crown(0.55, 0.13, 0.42, 0.63, 0.56, 0x526939);
        this.crown(-0.4, 0.11, 0.6, 0.41, 0.4, 0x889340);
      }
    this.origin(8, 12);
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
    if (starter && cx === 0 && cz === 0) this.village();
    for (const p of this.chunk.props) {
      if (p.kind !== 'building' && p.kind !== 'tree') continue;
      const flip = p.id === 'house_c' || p.id.endsWith('_-24');
      this.origin(p.position.x, p.position.z, p.rotationY + (flip ? Math.PI : 0), p.scale);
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
        if (!starter)
          for (let i = 0; i < 20; i++) {
            const z = -4.5 - i;
            this.face(
              0xae9976,
              [
                [-1, 0.028, z - 0.49],
                [1, 0.028, z - 0.49],
                [1, 0.028, z + 0.49],
                [-1, 0.028, z + 0.49],
              ],
              0.94 + 0.13 * this.random(),
            );
          }
      }
    }
    if (!this.chunk.zoneId.includes('vault')) {
      for (let i = 0; i < Math.min(160, (size * size) / 8); i++) {
        const x = (cx + this.random()) * size,
          z = (cz + this.random()) * size;
        if (
          starter &&
          (Math.hypot(x, z) < 10.4 ||
            Math.abs(x) < 3.6 ||
            Math.abs(z) < 3.6 ||
            (Math.abs(Math.abs(x) - 20) < 1.6 && Math.abs(z) < 20))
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
    data.colors = this.rgb;
    data.indices = this.indices;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}
