import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Geometry } from '@babylonjs/core/Meshes/geometry';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';

type Point = [number, number, number];
type Ring = [number, number, number, number?, number?]; // height, two radii, optional x and z
const sides = [-1, 1] as const;
const ink = '#1d2230',
  hide = '#54342d',
  saddle = '#955838',
  gold = '#e8ad59',
  brass = '#a96632',
  silver = '#d4e1d9',
  steel = '#697889',
  bone = '#f3dfb1';

/** Batch the facets of each animated part in a single vertex-coloured draw. */
class Facets {
  private vertices: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  private face(color: Color3, a: Point, b: Point, c: Point, d?: Point) {
    const j = this.vertices.length / 3;
    this.vertices.push(...a, ...b, ...c);
    this.indices.push(j, j + 1, j + 2);
    if (d) {
      this.vertices.push(...d);
      this.indices.push(j, j + 2, j + 3);
    }
    for (let i = 0; i < (d ? 4 : 3); i++) this.colors.push(color.r, color.g, color.b, 1);
  }

  private shape(
    hex: string,
    rings: Ring[],
    n: number,
    origin?: Vector3,
    axis?: Vector3,
    u?: Vector3,
    v?: Vector3,
  ) {
    const c = Color3.FromHexString(hex);
    let previous: Point[] | undefined;
    const map = (x: number, y: number, z: number): Point =>
      origin && axis && u && v
        ? [
            origin.x + axis.x * y + u.x * x + v.x * z,
            origin.y + axis.y * y + u.y * x + v.y * z,
            origin.z + axis.z * y + u.z * x + v.z * z,
          ]
        : [x, y, z];
    for (const [y, rx, rz, x = 0, z = 0] of rings) {
      const row = Array.from({ length: n }, (_, j) => {
        const theta = ((j + 0.5) * Math.PI * 2) / n;
        return map(x + Math.cos(theta) * rx, y, z + Math.sin(theta) * rz);
      });
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        if (previous) this.face(c, previous[j]!, previous[k]!, row[k]!, row[j]!);
        else this.face(c, map(x, y, z), row[k]!, row[j]!);
        if (y === rings[rings.length - 1]![0]) this.face(c, map(x, y, z), row[j]!, row[k]!);
      }
      previous = row;
    }
  }

  loft(hex: string, rings: Ring[], n = 8) {
    this.shape(hex, rings, n);
  }
  oval(hex: string, [x, y, z]: Point, w: number, h = w, d = w, n = 7) {
    this.loft(
      hex,
      [
        [y - h, w * 0.42, d * 0.42, x, z],
        [y - h * 0.16, w, d, x, z],
        [y + h * 0.48, w * 0.9, d * 0.9, x, z],
        [y + h, w * 0.4, d * 0.4, x, z],
      ],
      n,
    );
  }
  bar(hex: string, a: Point, b: Point, r: number, s = r, n = 6) {
    const origin = new Vector3(...a),
      axis = new Vector3(...b).subtract(origin);
    const height = axis.length();
    if (height < 0.0001) return;
    axis.normalize();
    const u = Vector3.Cross(
      axis,
      Math.abs(axis.z) > 0.96 ? Vector3.Up() : Vector3.Forward(),
    ).normalize();
    const v = Vector3.Cross(u, axis);
    this.shape(
      hex,
      [
        [0, r, r],
        [height, s, s],
      ],
      n,
      origin,
      axis,
      u,
      v,
    );
  }
  finish(mesh: Mesh) {
    const data = new VertexData();
    data.positions = this.vertices;
    data.indices = this.indices;
    data.colors = this.colors;
    const normals: number[] = [];
    VertexData.ComputeNormals(this.vertices, this.indices, normals);
    data.normals = normals;
    data.applyToMesh(mesh);
  }
}

// Instances share buffers, but each actor has its own material for death and combat flashes.
// Babylon releases the geometry when the last owner disappears from the interest area.
const models = new WeakMap<Scene, Map<string, Geometry>>();
function build(mesh: Mesh, key: string, draw: (f: Facets) => void) {
  const scene = mesh.getScene();
  let library = models.get(scene);
  if (!library) models.set(scene, (library = new Map()));
  const existing = library.get(key);
  if (existing && !existing.isDisposed()) existing.applyToMesh(mesh);
  else {
    const f = new Facets();
    draw(f);
    f.finish(mesh);
    library.set(key, mesh.geometry!);
  }
}

export type Rig =
  'hero' | 'wolf' | 'hart' | 'boar' | 'lurker' | 'scorpion' | 'strider' | 'lantern' | 'warden';
export type Costume =
  | 'warrior'
  | 'mage'
  | 'ranger'
  | 'cleric'
  | 'sentinel'
  | 'outlaw'
  | 'merchant'
  | 'guard'
  | 'elder'
  | 'villager'
  | 'survey';
const dyes: Record<Costume, string> = {
  warrior: '#9c3744',
  mage: '#65499d',
  ranger: '#287060',
  cleric: '#efdcaf',
  sentinel: '#78372c',
  outlaw: '#842e28',
  merchant: '#a36229',
  guard: '#38638c',
  elder: '#374777',
  villager: '#497360',
  survey: '#49848b',
};
const glow: Partial<Record<Costume, string>> = {
  mage: '#93deff',
  cleric: '#ffffac',
  elder: '#8adbd6',
  sentinel: '#ffd456',
};

function garb(f: Facets, c: Costume) {
  const cloth = dyes[c],
    hood = ['mage', 'cleric', 'ranger', 'outlaw', 'villager'].includes(c),
    armour = ['warrior', 'guard', 'sentinel'].includes(c),
    robe = ['cleric', 'mage', 'elder'].includes(c),
    trim = armour || robe ? gold : saddle,
    isAster = c === 'sentinel';
  // Tunic, leather bandolier, flared skirt and double brass edging.
  const hem = robe ? -0.83 : -0.46;
  f.loft(cloth, [
    [hem, 0.4, 0.28],
    [-0.26, 0.29, 0.195],
    [0.19, 0.37, 0.23],
    [0.31, 0.24, 0.19],
  ]);
  f.loft(trim, [
    [hem + 0.025, 0.409, 0.288],
    [hem + 0.06, 0.402, 0.286],
  ]);
  if (armour) {
    f.loft(isAster ? brass : steel, [
      [-0.23, 0.26, 0.23],
      [0.09, 0.37, 0.276],
      [0.25, 0.36, 0.25],
      [0.31, 0.19, 0.2],
    ]);
    for (const x of sides) f.bar(trim, [x * 0.25, 0.24, 0.19], [0, 0.04, 0.26], 0.032, 0.019);
  } else f.bar(hide, [-0.23, -0.2, 0.145], [0.26, 0.29, 0.145], 0.058, 0.079);
  f.loft(hide, [
    [-0.302, 0.345, 0.24],
    [-0.17, 0.332, 0.236],
  ]);
  f.oval(gold, [0, -0.23, 0.236], 0.1, 0.075, 0.025, 5);
  f.oval(ink, [0, -0.23, 0.259], 0.055, 0.035, 0.011, 5);
  f.oval(saddle, [-0.285, -0.293, 0.113], 0.108, 0.127, 0.106, 5);
  f.oval(gold, [-0.285, -0.273, 0.213], 0.026);
  // Hood, exposed eyes and layered cowl. Aster's crest fans out behind its mask.
  const skin = ink;
  f.oval(hood ? cloth : armour ? steel : '#5a372d', [0, 0.585, -0.037], 0.262, 0.313, 0.247, 9);
  f.oval(hood || armour ? skin : '#c88662', [0, 0.552, 0.113], 0.196, 0.201, 0.18);
  if (!hood && !armour) {
    f.oval(c === 'elder' ? '#d7cab0' : '#673d2c', [0, 0.734, 0.044], 0.244, 0.152, 0.237);
    if (c === 'elder' || c === 'merchant')
      f.loft(
        c === 'elder' ? silver : hide,
        [
          [0.265, 0.05, 0.056, 0, 0.26],
          [0.51, 0.19, 0.121, 0, 0.18],
        ],
        7,
      );
    if (c === 'survey' || c === 'merchant') {
      f.loft(
        hide,
        [
          [0.684, 0.38, 0.36],
          [0.737, 0.402, 0.374],
          [0.756, 0.239, 0.216],
          [0.92, 0.175, 0.177],
        ],
        10,
      );
      f.loft(gold, [
        [0.75, 0.239, 0.235],
        [0.8, 0.232, 0.229],
      ]);
    }
  } else {
    f.loft(armour ? (isAster ? gold : steel) : cloth, [
      [0.634, 0.262, 0.302],
      [0.78, 0.227, 0.241, 0, -0.008],
      [0.917, 0.075, 0.114, 0, -0.065],
      [c === 'mage' ? 1.145 : 0.94, 0.008, 0.008, 0, c === 'mage' ? -0.31 : -0.087],
    ]);
    if (armour || c === 'cleric')
      f.loft(trim, [
        [0.635, 0.274, 0.316],
        [0.689, 0.27, 0.309],
      ]);
    if (armour) f.bar(gold, [0, 0.6, 0.298], [0, 0.477, 0.294], 0.035, 0.027);
    if (isAster || c === 'warrior') {
      for (let i = -2; i <= 2; i++)
        f.bar(
          isAster ? gold : '#be4554',
          [0, 0.73, -0.135],
          [i * (isAster ? 0.163 : 0.03), 1.18 - Math.abs(i) * 0.055, -0.23],
          0.079,
          0.019,
          5,
        );
    }
  }
  for (const x of sides)
    f.oval(
      hood || armour ? (glow[c] ?? bone) : ink,
      [x * 0.082, 0.566, 0.276],
      0.042,
      0.021,
      0.022,
      4,
    );
  f.loft(robe ? gold : armour ? cloth : hide, [
    [0.212, 0.316, 0.253],
    [0.32, 0.351, 0.269],
    [0.422, 0.256, 0.24],
  ]);
  f.oval(glow[c] ?? gold, [0, 0.248, 0.272], 0.071, 0.095, 0.037, 5);
  if (c === 'ranger') {
    f.bar(hide, [-0.205, -0.24, -0.36], [0.255, 0.418, -0.36], 0.094, 0.139);
    for (let j = 0; j < 3; j++) {
      const x = 0.345 + j * 0.062;
      f.bar(bone, [0.215 + j * 0.064, 0.41, -0.36], [x, 0.65 - j * 0.03, -0.36], 0.014);
      f.bar(
        '#c76a39',
        [x - 0.041, 0.573 - j * 0.03, -0.36],
        [x, 0.68 - j * 0.03, -0.36],
        0.041,
        0.021,
        4,
      );
    }
  }
}
function cloak(f: Facets, cloth: string) {
  // Overlapping folds give the rear view a moving split hem.
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.137,
      length = 1.13 - Math.abs(i) * 0.075,
      z = -0.14 - (i % 2 === 0 ? 0.054 : 0);
    f.loft(
      cloth,
      [
        [-length, 0.117, 0.054, x * 1.31, z],
        [-0.54, 0.111, 0.063, x, -0.121],
        [0, 0.093, 0.076, x * 0.78, -0.056],
      ],
      6,
    );
    f.bar(
      gold,
      [x * 1.31 - 0.088, -length + 0.057, z - 0.045],
      [x * 1.31 + 0.088, -length + 0.057, z - 0.045],
      0.014,
    );
  }
  for (const x of sides) {
    f.bar(gold, [0, -0.55, -0.216], [x * 0.156, -0.315, -0.202], 0.021);
    f.bar(gold, [x * 0.156, -0.315, -0.202], [0, -0.159, -0.173], 0.021);
  }
}
function heroLimb(f: Facets, c: Costume, arm: boolean) {
  const armoured = ['warrior', 'guard', 'sentinel'].includes(c),
    edge = armoured ? gold : saddle;
  if (arm) {
    f.bar(dyes[c], [0, 0.01, 0], [0, -0.366, 0.045], 0.126, 0.1);
    f.oval(armoured ? steel : dyes[c], [0, 0.012, 0], 0.185, 0.162, 0.2, 6);
    f.loft(
      edge,
      [
        [-0.082, 0.193, 0.2],
        [-0.023, 0.192, 0.212],
      ],
      6,
    );
    f.bar(armoured ? steel : hide, [0, -0.281, 0.02], [0, -0.55, 0.194], 0.125, 0.084);
    f.bar(edge, [0, -0.47, 0.141], [0, -0.515, 0.173], 0.106, 0.103);
    f.oval(hide, [0, -0.578, 0.21], 0.1, 0.108, 0.113);
  } else {
    f.bar(ink, [0, 0, 0], [0, -0.437, 0.016], 0.135, 0.102);
    f.bar(hide, [0, -0.327, 0.004], [0, -0.678, 0], 0.126, 0.105);
    f.bar(edge, [0, -0.315, 0.02], [0, -0.376, 0.021], 0.139, 0.132);
    f.oval(armoured ? steel : hide, [0, -0.356, 0.096], 0.103, 0.124, 0.064);
    f.oval(hide, [0, -0.684, 0.057], 0.134, 0.105, 0.199);
    f.loft(
      ink,
      [
        [-0.773, 0.145, 0.198, 0, 0.067],
        [-0.719, 0.14, 0.2, 0, 0.067],
      ],
      7,
    );
  }
}
function arms(f: Facets, c: Costume, armed: boolean) {
  if (c === 'ranger') {
    if (!armed) {
      for (const x of sides)
        f.bar(saddle, [0, 0.006, 0.015], [x * 0.084, 0.291, 0.14], 0.021, 0.014, 5);
      f.oval(hide, [0, 0.297, 0.141], 0.109, 0.051, 0.063);
      f.oval(silver, [0, 0.34, 0.155], 0.051);
    } else
      for (const x of sides) {
        f.bar(brass, [0, 0, 0], [0, x * 0.35, 0.11], 0.044, 0.036);
        f.bar(gold, [0, x * 0.35, 0.11], [0, x * 0.66, -0.13], 0.039, 0.017);
        f.bar(bone, [0, x * 0.66, -0.13], [0, 0, -0.185], 0.009);
      }
  } else if ((glow[c] && c !== 'sentinel') || c === 'survey') {
    const rune = glow[c] ?? gold;
    f.bar(hide, [0, -0.568, -0.032], [0, 0.926, 0.185], 0.043, 0.051);
    f.bar(gold, [0, 0.791, 0.162], [0, 0.951, 0.2], 0.056, 0.091);
    f.oval(rune, [0, 1.09, 0.22], 0.121, 0.19, 0.111, 5);
    for (const x of sides)
      f.bar(gold, [0, 0.896, 0.179], [x * 0.157, 1.142, 0.24], 0.047, 0.014, 5);
    if (c === 'cleric') f.bar(bone, [-0.241, 1.067, 0.23], [0.241, 1.067, 0.23], 0.039);
  } else if (c === 'merchant' || c === 'villager') {
    f.oval(saddle, [0, -0.173, 0], 0.155, 0.21, 0.17);
    f.bar(gold, [0, -0.047, 0], [0, -0.086, 0], 0.118);
  } else if (armed || c !== 'warrior') {
    f.bar(hide, [0, -0.049, -0.15], [0, 0.088, 0.185], 0.046);
    f.bar(gold, [-0.204, 0.088, 0.185], [0.204, 0.088, 0.185], 0.039);
    const tip = c === 'sentinel' ? 1.355 : 0.97;
    f.bar(silver, [0, 0.088, 0.185], [0, tip * 0.4, tip], 0.104, 0.058, 4);
    f.bar(bone, [0, tip * 0.4, tip], [0, tip * 0.43, tip + 0.189], 0.059, 0.004, 4);
  } else f.oval(steel, [0, 0, 0], 0.115, 0.123, 0.113);
}

type BeastPalette = [fur: string, dark: string, pale: string, eye: string];
function palette(kind: Rig, theme: string): BeastPalette {
  if (theme === 'bracken') return ['#664438', '#392829', '#d18e53', '#ffd557'];
  if (theme === 'frost') return ['#759da6', '#2d465e', '#d2f0ef', '#78fafa'];
  if (kind === 'hart') return ['#ad6637', '#4c2e25', '#f4d396', ink];
  if (kind === 'boar') return ['#794a39', '#382834', '#d5a278', '#ffbc59'];
  if (kind === 'strider') return ['#cf975c', '#824e37', '#fbe2b7', '#bd4922'];
  if (kind === 'scorpion') return ['#864137', '#382835', '#db7541', '#ffd45f'];
  if (kind === 'lurker') return ['#59836b', '#293d42', '#acd271', '#ffce47'];
  return ['#78848f', '#344056', '#c6c9c4', '#ffc864'];
}

function beastBody(f: Facets, k: Rig, theme: string) {
  const [fur, dark, pale] = palette(k, theme);
  if (k === 'scorpion') {
    for (let i = 0; i < 4; i++) {
      f.oval(i % 2 === 0 ? fur : dark, [0, 0, 0.31 - i * 0.23], 0.45 - i * 0.038, 0.195, 0.22, 6);
    }
    // Segmented barb curves up above its back and then over the carapace.
    const sting: Point[] = [
      [0, 0, -0.49],
      [0, 0.185, -0.855],
      [0, 0.51, -0.92],
      [0, 0.78, -0.785],
      [0, 0.846, -0.448],
      [0, 0.762, -0.259],
    ];
    sting.slice(1).forEach((p, i) => {
      f.bar(dark, sting[i]!, p, 0.134 - i * 0.008, 0.092);
      f.oval(fur, p, 0.13, 0.132, 0.138, 5);
    });
    f.bar(pale, [0, 0.78, -0.26], [0, 0.53, -0.14], 0.093, 0.004, 5);
    return;
  }
  const low = k === 'lurker',
    heavy = k === 'boar',
    h = low ? 0.24 : heavy ? 0.407 : 0.335;
  f.oval(fur, [0, 0, -0.311], 0.312, h * 0.94, 0.436);
  f.oval(fur, [0, 0.025, 0.213], heavy ? 0.424 : 0.34, h, 0.539);
  f.oval(pale, [0, -0.11, 0.431], 0.253, h * 0.787, 0.27);
  f.bar(
    fur,
    [0, 0.02, 0.33],
    [0, neckHeight(k), 0.654],
    heavy ? 0.34 : 0.282,
    k === 'hart' ? 0.14 : 0.235,
    8,
  );
  for (let i = 0; i < 5; i++) {
    const z = 0.476 - i * 0.22;
    if (heavy || low || theme === 'bracken')
      f.bar(
        i % 2 === 1 ? dark : theme === 'bracken' ? pale : dark,
        [0, h * 0.76, z],
        [0, h + 0.12 + (theme === 'bracken' ? 0.123 : 0), z - 0.167],
        0.11,
        0.004,
        5,
      );
    if (k === 'hart')
      for (const x of sides)
        f.oval(pale, [x * (i < 3 ? 0.29 : 0.243), 0.143, z - 0.086], 0.03, 0.04, 0.046, 5);
  }
  if (heavy || k === 'hart') f.oval(pale, [0, 0.065, -0.682], 0.12, 0.16, 0.133);
  else {
    f.bar(fur, [0, 0.048, -0.501], [0.09, -0.175, -0.985], 0.163, 0.125);
    f.bar(
      low ? fur : pale,
      [0.09, -0.175, -0.985],
      [0.193, -0.297, low ? -1.637 : -1.343],
      0.131,
      0.012,
    );
  }
}

function neckHeight(k: Rig) {
  return k === 'hart'
    ? 0.495
    : k === 'strider'
      ? 0.364
      : k === 'wolf'
        ? 0.266
        : k === 'scorpion'
          ? 0.045
          : 0.107;
}
function beastHead(f: Facets, k: Rig, theme: string) {
  const [fur, dark, pale, eye] = palette(k, theme);
  if (k === 'scorpion') {
    f.oval(dark, [0, 0, 0], 0.33, 0.165, 0.236);
    for (const x of sides) {
      f.oval(eye, [x * 0.135, 0.054, 0.186], 0.048);
      f.bar(fur, [x * 0.15, 0, 0], [x * 0.556, 0, 0.315], 0.086, 0.11);
      f.oval(fur, [x * 0.569, 0, 0.411], 0.211, 0.142, 0.231);
      for (const j of sides)
        f.bar(
          pale,
          [x * 0.563 + j * 0.145, 0.03, 0.473],
          [x * 0.565 + j * 0.052, 0.066, 0.79],
          0.107,
          0.005,
          5,
        );
    }
    return;
  }
  const long = k === 'lurker',
    hart = k === 'hart',
    boar = k === 'boar',
    w = boar ? 0.302 : long ? 0.35 : hart ? 0.189 : 0.243;
  const reach = long ? 0.565 : hart ? 0.362 : 0.467;
  f.oval(fur, [0, 0.013, 0], w, long ? 0.18 : boar ? 0.279 : 0.224, 0.288);
  f.oval(pale, [0, -0.084, 0.236], w * 0.767, 0.119, reach - 0.15);
  f.oval(boar ? '#ac6454' : dark, [0, -0.057, reach - 0.015], w * 0.579, 0.073, 0.087);
  for (const x of sides) {
    if (!long) {
      f.bar(
        dark,
        [x * w * 0.61, 0.119, 0],
        [x * w * 1.23, boar ? 0.265 : 0.422, -0.061],
        0.127,
        0.008,
        5,
      );
      f.bar(
        pale,
        [x * w * 0.718, 0.149, 0.063],
        [x * w * 1.135, boar ? 0.251 : 0.372, -0.026],
        0.062,
        0.008,
        5,
      );
    }
    f.oval(dark, [x * w * 0.737, 0.068, 0.154], 0.067, 0.052, 0.051);
    f.oval(eye, [x * w * 0.776, 0.079, 0.192], 0.047, 0.033, 0.035, 5);
    if (hart || theme === 'bracken') {
      f.bar(bone, [x * 0.065, 0.15, 0], [x * 0.276, 0.495, -0.114], 0.046, 0.034);
      f.bar(bone, [x * 0.276, 0.495, -0.114], [x * 0.328, 0.776, -0.065], 0.038, 0.005);
      f.bar(bone, [x * 0.261, 0.456, -0.104], [x * 0.506, 0.642, -0.043], 0.038, 0.004);
      f.bar(bone, [x * 0.17, 0.341, -0.058], [x * 0.149, 0.562, 0.082], 0.026, 0.003);
    } else if (boar) {
      f.bar(bone, [x * 0.134, -0.168, 0.311], [x * 0.307, -0.048, 0.377], 0.071, 0.048);
      f.bar(bone, [x * 0.307, -0.048, 0.377], [x * 0.332, 0.098, 0.35], 0.048, 0.005);
    } else if (long) {
      for (let i = 0; i < 3; i++)
        f.bar(
          bone,
          [x * 0.211, -0.097, 0.21 + 0.09 * i],
          [x * 0.231, -0.188, 0.258 + 0.09 * i],
          0.03,
          0.003,
          4,
        );
    } else {
      f.bar(bone, [x * 0.117, -0.121, 0.334], [x * 0.127, -0.229, 0.364], 0.036, 0.004, 5);
      f.bar(fur, [x * 0.149, 0.118, 0], [x * 0.314, -0.173, -0.159], 0.122, 0.006);
    }
  }
}

function paw(f: Facets, k: Rig, theme: string, side: number, back: boolean, height: number) {
  const [fur, dark] = palette(k, theme);
  if (k === 'scorpion') {
    for (const z of sides) {
      const tip: Point = [side * 0.485, -height, z * 0.138],
        joint: Point = [side * 0.245, 0.122, z * 0.093];
      f.bar(fur, [0, 0, 0], joint, 0.062, 0.088, 5);
      f.bar(dark, joint, tip, 0.086, 0.016, 5);
    }
    return;
  }
  const knee: Point = [side * 0.035, -height * 0.49, back ? 0.117 : -0.043],
    ankle: Point = [side * 0.053, -height * 0.827, back ? -0.122 : -0.035];
  f.bar(fur, [0, 0.053, 0], knee, k === 'hart' ? 0.11 : 0.154, 0.093);
  f.bar(dark, knee, ankle, 0.087, 0.063);
  f.bar(dark, ankle, [side * 0.058, -height * 0.937, 0.022], 0.076, 0.053);
  f.oval(
    dark,
    [side * 0.062, -height + 0.063, 0.062],
    k === 'hart' ? 0.067 : 0.1,
    0.075,
    k === 'hart' ? 0.083 : 0.135,
    5,
  );
}

function relic(theme: string) {
  if (theme === 'ember')
    return { rune: '#ffbe58', metal: '#5e3436', edge: '#bd5832', shade: '#311e31' };
  if (theme === 'veil')
    return { rune: '#d2baff', metal: '#735994', edge: '#bea2da', shade: '#2e2549' };
  if (theme === 'gold')
    return { rune: '#fff18c', metal: '#94664f', edge: '#e69c54', shade: '#493645' };
  return { rune: '#81ffff', metal: '#53727d', edge: '#a1c2b9', shade: '#2a3e4e' };
}
function idol(f: Facets, theme: string, floating: boolean) {
  const { rune, metal, edge, shade } = relic(theme);
  if (floating) {
    f.loft(
      rune,
      [
        [-0.659, 0.014, 0.014],
        [-0.216, 0.353, 0.353],
        [0.155, 0.393, 0.393],
        [0.656, 0.012, 0.012],
      ],
      7,
    );
    for (const y of sides) {
      f.bar(shade, [0, 0.356 * y, 0], [0, 0.562 * y, 0], 0.486, 0.395, 8);
      f.bar(edge, [0, 0.414 * y, 0], [0, 0.469 * y, 0], 0.494, 0.464, 8);
      f.bar(metal, [0, 0.535 * y, 0], [0, 0.849 * y, 0], 0.399, 0.009, 8);
    }
    for (let i = 0; i < 6; i++) {
      const x = 0.425 * Math.cos((i * Math.PI) / 3),
        z = 0.425 * Math.sin((i * Math.PI) / 3);
      f.bar(shade, [x, 0.361, z], [x, -0.362, z], 0.035, 0.047);
      f.oval(edge, [x, 0, z], 0.062, 0.115, 0.067, 5);
    }
  } else {
    f.loft(
      metal,
      [
        [-0.534, 0.257, 0.214],
        [-0.463, 0.334, 0.328],
        [-0.29, 0.279, 0.26],
        [0.17, 0.495, 0.404],
        [0.39, 0.421, 0.305],
      ],
      7,
    );
    f.bar(shade, [0, -0.429, 0], [0, -0.295, 0], 0.366, 0.289, 8);
    f.oval(shade, [0, 0.568, 0], 0.306, 0.315, 0.304, 6);
    f.loft(
      edge,
      [
        [0.645, 0.354, 0.337],
        [0.715, 0.311, 0.336],
        [0.877, 0.222, 0.229],
      ],
      6,
    );
    for (const x of sides) {
      f.bar(edge, [x * 0.332, 0.207, 0.156], [0, -0.265, 0.294], 0.079, 0.035);
      f.bar(metal, [x * 0.205, 0.725, 0], [x * 0.294, 1.141, -0.07], 0.091, 0.005);
      f.oval(rune, [x * 0.102, 0.548, 0.269], 0.066, 0.042, 0.035, 5);
    }
    f.oval(rune, [0, 0.014, 0.373], 0.135, 0.229, 0.083, 4);
  }
}

function stoneLimb(f: Facets, theme: string, arm: boolean) {
  const { rune, metal, edge, shade } = relic(theme);
  if (arm) {
    f.oval(metal, [0, 0.068, 0], 0.265, 0.248, 0.326, 6);
    f.bar(edge, [0, 0.159, 0], [0, 0.233, 0], 0.267, 0.227);
    f.bar(shade, [0, -0.068, 0], [0, -0.566, 0.173], 0.13, 0.163);
    f.bar(metal, [0, -0.313, 0.074], [0, -0.683, 0.234], 0.221, 0.276);
    f.bar(rune, [0, -0.565, 0.186], [0, -0.615, 0.21], 0.273, 0.286);
    f.oval(shade, [0, -0.781, 0.261], 0.233, 0.184, 0.25, 6);
    for (let i = -1; i <= 1; i++)
      f.bar(edge, [i * 0.127, -0.755, 0.424], [i * 0.128, -0.9, 0.41], 0.067, 0.063, 5);
  } else {
    f.bar(shade, [0, 0.095, 0], [0, -0.418, 0.026], 0.135, 0.147);
    f.bar(metal, [0, -0.228, 0.022], [0, -0.58, 0.033], 0.179, 0.209);
    f.bar(rune, [0, -0.283, 0.022], [0, -0.316, 0.022], 0.202);
    f.oval(shade, [0, -0.587, 0.076], 0.224, 0.118, 0.297, 6);
  }
}

export function classCostume(classId?: string | null): Costume {
  switch (classId) {
    case 'class.mage':
      return 'mage';
    case 'class.cleric':
      return 'cleric';
    case 'class.ranger':
      return 'ranger';
    default:
      return 'warrior';
  }
}
export interface Appearance {
  kind: Rig;
  costume?: Costume;
  theme?: string;
  scale?: number;
}
const heightOf: Record<Rig, number> = {
  hero: 1.05,
  warden: 1.05,
  lantern: 1.05,
  hart: 0.91,
  wolf: 0.65,
  boar: 0.611,
  lurker: 0.43,
  strider: 0.81,
  scorpion: 0.354,
};

/** Animation is cosmetic. Server events drive hits, targets, movement and death. */
export class ActorModel {
  readonly mesh: Mesh;
  readonly standingY: number;
  private readonly shadow: Mesh;
  private readonly shade: StandardMaterial;
  private readonly paint: StandardMaterial;
  private readonly limbs: Mesh[] = [];
  private readonly kind: Rig;
  private readonly scale: number;
  private readonly theme: string;
  private head?: Mesh;
  private cape?: Mesh;
  private costume?: Costume;
  private weapon?: Mesh;
  private armed = false;
  private walk = 0;
  private breath = 0;
  private stride = 0;
  private strike = 0;
  private dead = false;

  constructor(scene: Scene, id: string, appearance: Appearance | 'hero', _legacyCoat?: string) {
    const spec: Appearance = typeof appearance === 'string' ? { kind: appearance } : appearance;
    this.kind = spec.kind;
    this.scale = spec.scale ?? 1;
    this.theme = spec.theme ?? '';
    this.standingY = heightOf[this.kind] * this.scale;
    this.breath = (id.charCodeAt(id.length - 1) || 0) * 0.937;

    this.mesh = new Mesh(id, scene);
    this.paint = new StandardMaterial(id + '_facets', scene);
    this.paint.specularColor = new Color3(0.036, 0.032, 0.031);
    this.mesh.material = this.paint;
    this.mesh.position.y = this.standingY;
    this.mesh.scaling.setAll(this.scale);
    if (this.kind === 'warden') this.mesh.scaling.x *= 1.65;
    const quadruped = !['hero', 'warden', 'lantern'].includes(this.kind);
    this.shadow = MeshBuilder.CreateDisc(
      id + '_shadow',
      { radius: (quadruped ? 0.72 : 0.56) * this.scale, tessellation: 16 },
      scene,
    );
    this.shadow.rotation.x = Math.PI / 2;
    this.shadow.scaling.x = quadruped ? 0.727 : this.kind === 'warden' ? 1.42 : 1;
    this.shadow.isPickable = false;
    this.shade = new StandardMaterial(id + '_shade', scene);
    this.shade.alpha = 0.33;
    this.shade.disableLighting = true;
    this.shade.emissiveColor = Color3.FromHexString('#12131c');
    this.shadow.material = this.shade;

    // Keep the former central picking shapes, including at long camera distances.
    const pick =
      this.kind === 'lantern'
        ? MeshBuilder.CreateIcoSphere(id + '_pick', { radius: 0.65, subdivisions: 1 }, scene)
        : MeshBuilder.CreateBox(
            id + '_pick',
            quadruped
              ? { width: 0.65, height: 0.55, depth: 1.25 }
              : { width: 0.65, height: 0.7, depth: 0.38 },
            scene,
          );
    pick.parent = this.mesh;
    pick.visibility = 0;
    pick.material = this.paint;
    if (this.kind === 'hero') {
      // The local class is supplied immediately after the player controller is created.
      if (spec.costume) this.dress(spec.costume);
    } else if (this.kind === 'warden' || this.kind === 'lantern')
      this.construct(this.kind === 'lantern');
    else this.animal();
  }

  private part(
    name: string,
    position: Point,
    key: string,
    draw: (f: Facets) => void,
    parent = this.mesh,
  ) {
    const mesh = new Mesh(this.mesh.name + '_' + name, this.mesh.getScene());
    mesh.material = this.paint;
    mesh.parent = parent;
    mesh.position.set(...position);
    build(mesh, key, draw);
    return mesh;
  }
  private animal() {
    const k = this.kind,
      theme = this.theme,
      key = k + '/' + theme;
    build(this.mesh, key, (f) => beastBody(f, k, theme));
    this.head = this.part(
      'muzzle',
      [0, neckHeight(k), k === 'scorpion' ? 0.392 : 0.674],
      key + '/head',
      (f) => beastHead(f, k, theme),
    );
    for (const back of [false, true])
      for (const x of sides) {
        const z = back ? -0.386 : 0.343;
        this.limbs.push(
          this.part(
            'leg',
            [x * (k === 'boar' ? 0.243 : 0.201), 0, z],
            key + '/paw' + x + back,
            (f) => paw(f, k, theme, x, back, heightOf[k]),
          ),
        );
      }
  }
  private construct(floating: boolean) {
    const t = this.theme,
      key = this.kind + '/' + t;
    build(this.mesh, key, (f) => idol(f, t, floating));
    if (floating) {
      const { metal, rune, edge } = relic(t);
      this.paint.emissiveColor = Color3.FromHexString('#241939');
      for (const x of sides)
        this.limbs.push(
          this.part('ward_shard', [x * 0.736, 0, 0], key + '/shard', (f) => {
            f.loft(
              metal,
              [
                [-0.65, 0.008, 0.008],
                [-0.12, 0.17, 0.176],
                [0.231, 0.157, 0.148],
                [0.703, 0.01, 0.012],
              ],
              5,
            );
            f.loft(
              edge,
              [
                [-0.104, 0.184, 0.185],
                [0.091, 0.173, 0.178],
              ],
              5,
            );
            f.oval(rune, [0, 0.028, 0.163], 0.064, 0.167, 0.054, 5);
          }),
        );
    } else
      for (const arm of [false, true])
        for (const x of sides) {
          this.limbs.push(
            this.part(
              arm ? 'stone_arm' : 'stone_foot',
              [x * (arm ? 0.565 : 0.212), arm ? 0.152 : -0.345, 0],
              key + '/' + (arm ? 'arm' : 'foot'),
              (f) => stoneLimb(f, t, arm),
            ),
          );
        }
  }
  private dress(c: Costume) {
    if (this.costume) return;
    this.costume = c;
    const key = 'hero/' + c;
    build(this.mesh, key, (f) => garb(f, c));
    for (const arm of [false, true])
      for (const x of sides) {
        this.limbs.push(
          this.part(
            arm ? 'arm' : 'boot',
            [x * (arm ? 0.372 : 0.152), arm ? 0.179 : -0.277, 0],
            key + '/' + (arm ? 'arm' : 'leg'),
            (f) => heroLimb(f, c, arm),
          ),
        );
      }
    this.cape = this.part('mantle', [0, 0.262, -0.17], key + '/cape', (f) => cloak(f, dyes[c]));
    this.setArmed(this.mesh.name !== 'local_player');
  }
  setClass(id: string): void {
    this.dress(classCostume(id));
  }
  setArmed(armed: boolean): void {
    const c = this.costume;
    if (!c || (this.weapon && armed === this.armed)) return;
    this.armed = armed;
    this.weapon?.dispose();
    this.weapon = this.part(
      'weapon',
      [0, -0.578, 0.21],
      'gear/' + c + armed,
      (f) => arms(f, c, armed),
      this.limbs[3]!,
    );
  }
  attack(): void {
    this.strike = 0.39;
  }
  setDead(dead: boolean): void {
    this.dead = dead;
    this.mesh.rotation.z = dead ? Math.PI / 2 : 0;
    const tint = dead ? 0.385 : 1;
    this.paint.diffuseColor.set(tint, tint, tint);
    if (dead) this.strike = 0;
  }
  update(dt: number, speed: number): void {
    const step = Math.min(Math.max(dt, 0), 0.1);
    this.shadow.position.set(this.mesh.position.x, 0.054, this.mesh.position.z);
    this.shadow.rotation.y = this.mesh.rotation.y;
    this.breath += step * 2.325;
    this.stride +=
      ((speed > 0.1 && !this.dead ? Math.min(1, speed / 2.7) : 0) - this.stride) *
      Math.min(1, step * 13);
    this.walk += step * (4.1 + Math.min(7, speed)) * this.stride;
    this.strike = Math.max(0, this.strike - step);
    const hit = Math.sin((this.strike / 0.39) * Math.PI),
      breathe = this.dead ? 0 : Math.sin(this.breath);
    const swing = this.dead ? 0 : Math.sin(this.walk) * this.stride;
    this.mesh.scaling.y = this.scale * (1 + breathe * 0.014 + Math.abs(swing) * 0.019);
    this.mesh.rotation.x = this.dead ? 0 : hit * 0.102;
    if (this.kind === 'lantern') {
      this.mesh.rotation.z = this.dead ? Math.PI / 2 : breathe * 0.125;
      this.limbs.forEach((m, i) => {
        const x = i ? 1 : -1;
        m.rotation.z = x * (0.33 + 0.15 * breathe + hit * 0.42);
        m.rotation.y = x * this.breath * 0.646;
        m.position.y = 0.105 * breathe;
      });
      return;
    }
    if (this.head) {
      this.head.rotation.x = 0.053 * breathe - 0.423 * hit + Math.abs(swing) * 0.074;
      this.head.rotation.y = 0.106 * Math.sin(this.breath * 0.525) * (1 - this.stride);
    }
    if (this.cape)
      this.cape.rotation.x = 0.036 + breathe * 0.037 + this.stride * 0.327 + swing * 0.072;
    for (let i = 0; i < this.limbs.length; i++) {
      const limb = this.limbs[i]!,
        side = i % 2 === 0 ? 1 : -1;
      const front = i >= 2;
      let angle = side * (front ? -1 : 1) * swing * (this.head ? 0.46 : 0.574);
      if (!this.head && front) {
        const cast =
          this.costume === 'ranger' || this.costume === 'mage' || this.costume === 'cleric';
        angle =
          angle * 0.648 -
          0.119 +
          (side < 0 ? -(cast ? 1.01 : 1.415) * hit : cast ? -0.714 * hit : 0.36 * hit);
        limb.rotation.z = side * (0.047 + 0.097 * hit);
      }
      limb.rotation.x = this.dead ? 0 : angle;
    }
  }
  dispose(): void {
    this.shadow.dispose();
    this.mesh.dispose();
    this.shade.dispose();
    this.paint.dispose();
  }
}
