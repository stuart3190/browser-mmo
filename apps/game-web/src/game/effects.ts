import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';

/** Tiny unlit meshes keep the decorative strokes in one draw, without a particle system. */
class Strokes {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly normals: number[] = [];

  point(x: number, y: number, z: number, tint: Color3, opacity: number): number {
    this.positions.push(x, y, z);
    this.colors.push(tint.r, tint.g, tint.b, opacity);
    this.normals.push(0, 1, 0);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  apply(mesh: Mesh): void {
    const data = new VertexData();
    data.positions = this.positions;
    data.colors = this.colors;
    data.normals = this.normals;
    data.indices = this.indices;
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha = true;
    mesh.isPickable = false;
  }
}

function ink(scene: Scene, name: string): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.emissiveColor = Color3.White();
  return mat;
}

/** A red enamel line and four inward-pointing brass studs mark selection.
 * This never represents a combat radius. Authored enemy warnings render separately. */
export function targetSigil(scene: Scene): Mesh {
  const ring = new Mesh('target_ring', scene);
  const drawing = new Strokes();
  const red = Color3.FromHexString('#ff523a');
  const gold = Color3.FromHexString('#ffdd8e');
  const rim = Color3.FromHexString('#7e1c20');
  function polar(angle: number, radius: number, color: Color3, alpha: number) {
    return drawing.point(Math.sin(angle) * radius, 0, Math.cos(angle) * radius, color, alpha);
  }
  function band(
    start: number,
    end: number,
    steps: number,
    inner: number,
    outer: number,
    color: Color3,
    inside: number,
    outside: number,
  ) {
    let a = polar(start, inner, color, inside);
    let b = polar(start, outer, color, outside);
    for (let i = 1; i <= steps; i++) {
      const angle = start + ((end - start) * i) / steps;
      const c = polar(angle, inner, color, inside);
      const d = polar(angle, outer, color, outside);
      drawing.triangle(a, b, c);
      drawing.triangle(b, d, c);
      a = c;
      b = d;
    }
  }
  band(0, 2 * Math.PI, 48, 0.59, 0.87, rim, 0, 0.64);
  band(0, 2 * Math.PI, 48, 0.87, 0.93, red, 1, 1);
  band(0, 2 * Math.PI, 48, 0.93, 1.07, red, 0.47, 0);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    band(angle - 0.43, angle + 0.43, 8, 0.976, 1.001, gold, 0.93, 0.83);
    const a = polar(angle, 0.775, gold, 1);
    const b = polar(angle - 0.122, 1.016, gold, 1);
    const c = polar(angle + 0.122, 1.016, gold, 1);
    const d = polar(angle, 1.136, red, 1);
    drawing.triangle(a, b, c);
    drawing.triangle(b, c, d);
  }
  drawing.apply(ring);
  ring.material = ink(scene, 'target_ring_mat');
  return ring;
}

/** Faceted head, tapering ribbons and a few detached sparks along local +Z. */
function comet(color: Color3): Strokes {
  const drawing = new Strokes();
  const hot = Color3.Lerp(color, Color3.White(), 0.76);
  const nose = drawing.point(0, 0, 0.26, hot, 1);
  const tail = drawing.point(0, 0, -0.93, color, 0);
  const sides = 8;
  const edge = Array.from({ length: sides }, (_, i) => {
    const a = (i * 2 * Math.PI) / sides;
    return drawing.point(Math.cos(a) * 0.163, Math.sin(a) * 0.163, 0, i % 2 ? color : hot, 1);
  });
  for (let i = 0; i < sides; i++) {
    const angle = (i * 2 * Math.PI) / sides;
    const x = Math.cos(angle),
      y = Math.sin(angle);
    const p = edge[i]!,
      q = edge[(i + 1) % sides]!;
    drawing.triangle(nose, p, q);
    drawing.triangle(tail, p, q);
    const radius = 0.18 + 0.061 * (i % 3);
    const left = drawing.point(x * radius - y * 0.037, y * radius + x * 0.037, -0.15, color, 0.76);
    const right = drawing.point(x * radius + y * 0.037, y * radius - x * 0.037, -0.15, color, 0.76);
    const end = drawing.point(x * 0.056, y * 0.056, -1.35 + 0.19 * (i % 4), color, 0);
    drawing.triangle(nose, left, right);
    drawing.triangle(end, left, right);
    const z = -0.48 - 0.13 * ((i * 3) % 7);
    drawing.triangle(
      drawing.point(x * 0.314, y * 0.314, z, hot, 1),
      drawing.point(x * 0.26, y * 0.26, z, color, 0.87),
      drawing.point(x * 0.287, y * 0.287, z - 0.21, color, 0),
    );
  }
  return drawing;
}

/** Purely cosmetic. The server has already resolved the ability. */
export class Effects {
  private readonly flying: { mesh: Mesh; from: Vector3; to: Vector3; t: number; length: number }[] =
    [];
  private readonly shapes = new Map<string, Strokes>();
  private material?: StandardMaterial;

  constructor(private readonly scene: Scene) {}

  projectile(from: Vector3, to: Vector3, color: string): void {
    const mesh = new Mesh('projectile', this.scene);
    let shape = this.shapes.get(color);
    if (!shape) {
      shape = comet(Color3.FromHexString(color));
      this.shapes.set(color, shape);
    }
    shape.apply(mesh);
    mesh.material = this.material ??= ink(this.scene, 'fx_comet');
    const up = new Vector3(0, 0.6, 0);
    const origin = from.add(up),
      goal = to.add(up);
    mesh.position.copyFrom(origin);
    const length = Math.min(1, Vector3.Distance(from, to) * 0.46);
    if (length > 0) mesh.lookAt(goal);
    mesh.scaling.z = 0.15;
    this.flying.push({ mesh, from: origin, to: goal, t: 0, length });
  }

  update(dt: number): void {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]!;
      f.t = Math.min(1, f.t + dt / 0.25);
      Vector3.LerpToRef(f.from, f.to, f.t, f.mesh.position);
      f.mesh.scaling.z = 0.15 + f.length * Math.sin(Math.PI * f.t);
      if (f.t >= 1) {
        f.mesh.dispose();
        this.flying.splice(i, 1);
      }
    }
  }
}
