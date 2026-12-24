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
    const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
    const colors = new Float32Array(4 * mesh.getTotalVertices());
    // Shade recesses before batching so small props retain their shape under mist.
    for (let i = 0, j = 0; i < colors.length; i += 4, j += 3) {
      const lift = 0.95 + (normals?.[j + 1] ?? 0) * 0.158;
      colors.set([c.r * lift, c.g * lift, c.b * lift, 1], i);
    }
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
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        cone(
          0.62 * Math.sin(a),
          0.237,
          0.48 * Math.cos(a),
          0.335,
          0.157,
          0.018,
          i % 2 ? '#638896' : '#a6dbd9',
          -0.5 * Math.sin(a),
        );
      }
    } else if (/wood|timber/i.test(name)) {
      for (const [y, z] of [
        [0.19, 0.24],
        [0.19, -0.24],
        [0.51, 0],
      ] as const) {
        for (const x of [-0.4, 0.4]) cone(x, y, z, 0.076, 0.415, 0.415, '#bc8251', Math.PI / 2);
        cone(0, y, z, 1.33, 0.39, 0.39, '#653d24', Math.PI / 2);
        cone(0, y, z, 1.36, 0.32, 0.32, '#d5a45c', Math.PI / 2);
        cone(0, y, z, 1.368, 0.216, 0.216, '#99572e', Math.PI / 2);
        cone(0, y, z, 1.374, 0.15, 0.15, '#ce9550', Math.PI / 2);
      }
      for (const x of [-0.4, 0.4]) {
        for (const z of [-1, 1]) {
          const strap = box(x, 0.472, z * 0.282, 0.07, 0.413, 0.022, '#cf9c64');
          strap.rotation.x = -z * 0.656;
        }
        box(x, 0.013, 0, 0.071, 0.032, 0.51, '#c7925f');
      }
    } else {
      for (let i = 0; i < 11; i++) {
        const angle = i * 2.412;
        const h = 0.355 + 0.098 * (i % 3);
        const leaf = cone(
          Math.sin(angle) * 0.204,
          h * 0.462,
          Math.cos(angle) * 0.204,
          h,
          0.167,
          0.014,
          ['#347750', '#71b654', '#b6d076'][i % 3]!,
          0,
        );
        leaf.rotation.y = angle;
        leaf.rotation.x = 0.81;
        leaf.scaling.x = 0.463;
      }
      for (let i = -1; i <= 1; i++) {
        const h = i === 0 ? 0.832 : 0.658;
        cone(i * 0.093, h * 0.5, 0.03, h, 0.032, 0.018, '#579042', -i * 0.251);
        for (let j = 0; j < 4; j++)
          cone(
            i * 0.182,
            h - 0.046 * j,
            0.03,
            0.112,
            0.116 + j * 0.01,
            0.059,
            j === 0 ? '#f5d4db' : j === 3 ? '#713779' : '#d380c0',
            -i * 0.231,
          );
      }
    }
  } else if (/sword|blade/i.test(name)) {
    box(0, 0.28, 0, 0.085, 0.48, 0.085, '#6f3523');
    box(0, 0.09, 0, 0.16, 0.12, 0.16, '#dba849');
    box(0, 0.51, 0, 0.62, 0.1, 0.16, '#dba849');
    box(0, 1, 0, 0.15, 0.93, 0.075, '#cce6ef');
    cone(0, 1.54, 0, 0.19, 0.16, 0, '#daeefa');
    for (const x of [-1, 1]) {
      box(x * 0.258, 0.566, 0, 0.16, 0.055, 0.081, '#ffda85', x * 0.561);
      box(0, 0.51, x * 0.094, 0.149, 0.149, 0.061, '#995e24', Math.PI / 4);
      box(0, 0.51, x * 0.132, 0.105, 0.105, 0.035, '#5ee9e0', Math.PI / 4);
      box(0, 0.984, x * 0.039, 0.033, 0.726, 0.012, '#668699');
      box(x * 0.066, 1.049, 0, 0.022, 0.788, 0.091, '#f1f6ff');
    }
    for (let i = 0; i < 4; i++) cone(0, 0.198 + i * 0.074, 0, 0.026, 0.127, 0.121, '#bb743e');
  } else {
    box(0, 0.23, 0, 0.7, 0.46, 0.42, '#8a552e');
    cone(0, 0.46, 0, 0.7, 0.45, 0.45, '#996434', Math.PI / 2);
    for (const x of [-0.24, 0.24]) box(x, 0.36, 0, 0.066, 0.61, 0.46, '#d9ad68');
    box(0, 0.095, 0, 0.741, 0.078, 0.471, '#48281d');
    box(0, 0.413, 0, 0.724, 0.042, 0.45, '#efc366');
    for (const z of [-1, 1]) {
      box(0, 0.34, 0.232 * z, 0.152, 0.183, 0.043, '#efc366');
      box(0, 0.338, 0.259 * z, 0.041, 0.083, 0.021, '#3c251e');
      for (const x of [-1, 1]) {
        box(x * 0.145, 0.236, 0.211 * z, 0.117, 0.162, 0.017, '#794624');
        box(x * 0.241, 0.363, 0.239 * z, 0.051, 0.041, 0.028, '#f6d99a');
        box(x * 0.241, 0.151, 0.239 * z, 0.051, 0.041, 0.028, '#f6d99a');
      }
    }
  }
  const model = Mesh.MergeMeshes(parts, true, true)!;
  model.name = model.id = e.id;
  model.material = material;
  material.specularColor = Color3.Black();
  material.emissiveColor = new Color3(0.08, 0.065, 0.03);
  model.position.y = e.kind === 'pickup' ? 0.18 : 0.01;
  return model;
}
