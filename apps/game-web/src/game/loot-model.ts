import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Scene } from '@babylonjs/core/scene';
import type { WorldEntity } from '@mmo/schemas';

/** One pickable mesh, one material, and the same identity throughout harvesting. */
export function lootModel(scene: Scene, e: WorldEntity, material: StandardMaterial) {
  const parts: Mesh[] = [];
  function put(mesh: Mesh, x: number, y: number, z: number, color: string, roll = 0) {
    const c = Color3.FromHexString(color);
    const colors = new Float32Array(4 * mesh.getTotalVertices());
    for (let i = 0; i < colors.length; i += 4) colors.set([c.r, c.g, c.b, 1], i);
    mesh.setVerticesData(VertexBuffer.ColorKind, colors);
    mesh.position.set(x, y, z);
    mesh.rotation.z = roll;
    mesh.material = material;
    parts.push(mesh);
    return mesh;
  }
  const box = (
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    roll = 0,
  ) => put(MeshBuilder.CreateBox('part', { width, height, depth }, scene), x, y, z, color, roll);
  const cone = (
    x: number,
    y: number,
    z: number,
    height: number,
    diameterBottom: number,
    diameterTop: number,
    color: string,
    roll = 0,
  ) =>
    put(
      MeshBuilder.CreateCylinder(
        'part',
        { height, diameterBottom, diameterTop, tessellation: 7 },
        scene,
      ),
      x,
      y,
      z,
      color,
      roll,
    );
  const name = e.refId + ' ' + e.name;
  if (e.kind === 'resource_node') {
    if (/iron|ore|shard/i.test(name)) {
      for (let i = -1; i < 2; i++) {
        const a = put(
          MeshBuilder.CreateIcoSphere('ore', { radius: 0.43, subdivisions: 1 }, scene),
          i * 0.42,
          0.24,
          i === 0 ? 0.3 : 0,
          i === 0 ? '#656775' : '#81868d',
        );
        a.scaling.y = 0.75;
        cone(
          i * 0.31,
          0.56,
          0.08,
          0.89 - Math.abs(i) * 0.26,
          0.31,
          0.06,
          i ? '#89b8c2' : '#b6dbe3',
          -i * 0.35,
        );
      }
    } else if (/wood|timber/i.test(name)) {
      for (const [y, z] of [
        [0.19, 0.24],
        [0.19, -0.24],
        [0.51, 0],
      ] as const) {
        cone(0, y, z, 1.33, 0.39, 0.39, '#653d24', Math.PI / 2);
        cone(0, y, z, 1.36, 0.29, 0.29, '#d5a45c', Math.PI / 2);
      }
      for (const x of [-0.4, 0.4]) box(x, 0.55, 0, 0.08, 0.15, 0.82, '#d6aa65');
    } else {
      for (let i = -3; i <= 3; i++) {
        box(
          i * 0.09,
          0.25,
          (i % 2) * 0.16,
          0.15,
          0.54,
          0.21,
          i % 2 ? '#569346' : '#8eaf4c',
          -i * 0.36,
        );
        if (i % 2 === 0)
          cone(i * 0.16, 0.56 - Math.abs(i) * 0.08, 0, 0.22, 0.13, 0.22, '#d2a0db', -i * 0.19);
      }
    }
  } else if (/sword|blade/i.test(name)) {
    box(0, 0.28, 0, 0.085, 0.48, 0.085, '#6f3523');
    box(0, 0.09, 0, 0.16, 0.12, 0.16, '#dba849');
    box(0, 0.51, 0, 0.62, 0.1, 0.16, '#dba849');
    box(0, 1, 0, 0.15, 0.93, 0.075, '#cce6ef');
    cone(0, 1.54, 0, 0.19, 0.16, 0, '#daeefa');
    box(0, 0.51, -0.11, 0.13, 0.13, 0.1, '#4ccacc', Math.PI / 4);
  } else {
    box(0, 0.23, 0, 0.7, 0.46, 0.42, '#8a552e');
    cone(0, 0.46, 0, 0.7, 0.45, 0.45, '#996434', Math.PI / 2);
    for (const x of [-0.24, 0.24]) box(x, 0.36, 0, 0.066, 0.61, 0.46, '#d9ad68');
    box(0, 0.33, -0.23, 0.13, 0.17, 0.05, '#efc366');
  }
  const model = Mesh.MergeMeshes(parts, true, true)!;
  model.name = model.id = e.id;
  model.material = material;
  material.specularColor = Color3.Black();
  material.emissiveColor = new Color3(0.08, 0.065, 0.03);
  model.position.y = e.kind === 'pickup' ? 0.18 : 0.01;
  return model;
}
