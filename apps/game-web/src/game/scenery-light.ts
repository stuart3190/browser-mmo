import type { Scene } from '@babylonjs/core/scene';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';

/** Soft occlusion under scenery and pools of amber under lamps. A single translucent
 * vertex-colour batch per occupied chunk avoids shadow-map passes, point lights and
 * persistent observers. All arrays die with the chunk. */
export class SceneryLight {
  private readonly points: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly normals: number[] = [];
  private pool(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    ink: number,
    alpha: number,
    vertical = false,
    turn = 0,
    gain = 1,
  ) {
    const first = this.points.length / 3;
    const rgb = [ink >> 16, (ink >> 8) & 255, ink & 255].map((n) => (n * gain) / 255);
    const add = (u: number, v: number, a: number) => {
      this.points.push(
        x + u * Math.cos(turn) + (vertical ? 0 : v * Math.sin(turn)),
        y + (vertical ? v : 0),
        z - u * Math.sin(turn) + (vertical ? 0 : v * Math.cos(turn)),
      );
      this.colors.push(...rgb, a);
      this.normals.push(0, 1, 0);
    };
    add(0, 0, alpha);
    const sides = 14;
    for (let j = 0; j < sides; j++) {
      const angle = (j * Math.PI * 2) / sides;
      const dx = w * Math.cos(angle),
        dz = d * Math.sin(angle);
      add(dx * 0.46, dz * 0.46, alpha * 0.55);
      add(dx, dz, 0);
      const a = first + 1 + 2 * j,
        b = first + 1 + 2 * ((j + 1) % sides);
      this.indices.push(first, a, b, a, a + 1, b, b, a + 1, b + 1);
    }
  }
  shade(x: number, z: number, w: number, d: number, strength = 0.62, turn = 0) {
    this.pool(x, 0.081, z, w, d, 0x071922, strength, false, turn);
  }
  lamp(x: number, y: number, z: number, r: number) {
    this.pool(x, 0.085, z, 2.68 * r, 2.68 * r, 0xff9d31, 0.45, false, 0, 1.57);
    for (const a of [0, 1.57]) {
      this.pool(x, y, z, 1.27 * r, 1.24 * r, 0xff972d, 0.45, true, a, 1.8);
      this.pool(x, y, z, 0.46 * r, 0.48 * r, 0xffdb76, 0.74, true, a, 2.3);
    }
  }
  build(scene: Scene, material: StandardMaterial) {
    if (!this.indices.length) return null;
    const mesh = new Mesh('contact-light', scene);
    const data = new VertexData();
    data.positions = this.points;
    data.colors = this.colors;
    data.indices = this.indices;
    data.normals = this.normals;
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.hasVertexAlpha = true;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}
