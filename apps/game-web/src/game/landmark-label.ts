import { Constants } from '@babylonjs/core/Engines/constants';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

const clamp = (x: number) => Math.min(1, Math.max(x, 0));

/** A single texture and single draw per location, kept readable as the camera orbits. */
export function landmarkLabel(
  scene: Scene,
  x: number,
  z: number,
  title: string,
  subtitle?: string,
): Mesh {
  const id = (subtitle ? 'sign_' : 'label_') + title;
  const board = MeshBuilder.CreatePlane(id, { width: 4, height: 1 }, scene);
  board.position.set(x, subtitle ? 3.86 : 3.72, z);
  board.billboardMode = Mesh.BILLBOARDMODE_ALL;
  board.isPickable = false;
  board.applyFog = false;

  const tex = new DynamicTexture(id, { width: 512, height: 128 }, scene, true);
  tex.hasAlpha = true;
  const ctx = tex.getContext() as CanvasRenderingContext2D;
  const mid = subtitle ? 47 : 62;
  ctx.font = 'bold 39px Georgia, "Times New Roman", serif';
  const extent = Math.min(201, ctx.measureText(title).width / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const wash = ctx.createLinearGradient(0, 0, 512, 0);
  if (wash) {
    for (const [at, col] of [
      [0, '#0a161900'],
      [0.15, '#0b161cc4'],
      [0.5, '#0b161cea'],
      [0.85, '#0b161cc4'],
      [1, '#0a161900'],
    ] as const)
      wash.addColorStop(at, col);
    ctx.fillStyle = wash;
    ctx.fillRect(0, mid - 27, 512, subtitle ? 92 : 57);
  }
  ctx.shadowColor = '#071318';
  ctx.shadowBlur = 6;
  ctx.strokeStyle = '#101519ed';
  ctx.lineWidth = 5;
  ctx.strokeText(title, 256, mid, 402);
  ctx.fillStyle = '#ffedba';
  ctx.fillText(title, 256, mid, 402);
  ctx.shadowBlur = 0;
  for (const side of [-1, 1]) {
    const centre = 256 + side * (extent + 21);
    ctx.beginPath();
    ctx.moveTo(centre, mid - 10);
    ctx.lineTo(centre + 6, mid);
    ctx.lineTo(centre, mid + 10);
    ctx.lineTo(centre - 6, mid);
    ctx.closePath();
    ctx.fillStyle = '#e5b872';
    ctx.fill();
    ctx.fillStyle = '#c99f66';
    ctx.fillRect(side < 0 ? 8 : centre + 9, mid - 1, 227 - extent - 9, 2);
  }
  if (subtitle) {
    ctx.font = '27px Arial, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeText(subtitle, 256, 91, 457);
    ctx.fillStyle = '#fff7e1';
    ctx.fillText(subtitle, 256, 91, 457);
  }
  ctx.fillStyle = '#f4cc83';
  ctx.beginPath();
  const base = subtitle ? 111 : 87;
  ctx.moveTo(245, base);
  ctx.lineTo(267, base);
  ctx.lineTo(256, base + 10);
  ctx.closePath();
  ctx.fill();
  tex.update();
  const mat = new StandardMaterial(id, scene);
  mat.diffuseTexture = tex;
  mat.disableLighting = true;
  mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  // Lamps and gate beams can stand between the player and the text.
  // Composite transparent lettering after the scenery, without writing to depth.
  mat.depthFunction = Constants.ALWAYS;
  mat.disableDepthWrite = true;
  board.alphaIndex = 20;
  board.material = mat;
  const pos = Vector3.Zero();
  const observer = scene.onBeforeCameraRenderObservable.add((cam) => {
    Vector3.TransformCoordinatesToRef(board.position, cam.getViewMatrix(), pos);
    if (pos.z < 0.5 || pos.z > 57) {
      board.isVisible = false;
      return;
    }
    const engine = scene.getEngine();
    const height = engine.getRenderHeight() * engine.getHardwareScalingLevel();
    const width = engine.getRenderWidth() * engine.getHardwareScalingLevel();
    const focal = height * cam.getProjectionMatrix().m[5]! * 0.5;
    const centreX = width / 2 + (pos.x * focal) / pos.z;
    const centreY = height / 2 - (pos.y * focal) / pos.z;
    const w = Math.min(width * 0.54, (subtitle ? 202 : 182) - clamp((pos.z - 16) / 25) * 37);
    const edge = Math.min(
      centreX - w * 0.46,
      width - centreX - w * 0.46,
      centreY - w * 0.1,
      height - centreY - w * 0.1,
    );
    const fades = clamp(edge / 28) * clamp((57 - pos.z) / 20);
    board.isVisible = fades > 0.02;
    if (!board.isVisible || !focal) return;
    mat.alpha = fades;
    board.scaling.setAll((w * 0.25 * pos.z) / focal);
  });
  board.onDisposeObservable.addOnce(() => scene.onBeforeCameraRenderObservable.remove(observer));
  return board;
}
